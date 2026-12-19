/**
 * 束 Q（QA キット）：確かめ用の道具（DOM なし：main.ts の islandDebug・テスト・セーブを作る道具が使う）。ゲームの動きは変えない。
 *
 * 困っていたこと：自動プレイ（scripts/island/sim.ts）の途中の状態を画面に読ませると、手引き・町に着いたときの会話・部門の紹介などが出て、
 * 目当ての画面を開けない（自動プレイは画面を通らないので「見た」の印が立っていない。チュートリアルの段も 0 のまま）。
 *
 * - settle(s)：状態を「ふつうに遊んできた人の状態」にそろえる。いまの状態で**もう出ているはずのもの**だけを「見た」にする
 *   （これから先に開くもの＝次のランクの町の紹介などは、そのまま残る）。
 * - pending(s)：いま画面に読ませると出るもの（空なら、開いたとき静か）。
 * - storageOf(s)：画面に読ませるときに localStorage に入れる値の組（セーブ本体と、セーブの外の印＝トロフィーの記録）。
 *
 * どの印が何を出すかの表は docs/QA_KIT.md。
 */
import { BUILD_CATS, SIDE, type Tier } from './data';
import { boardAuto, boardDue } from './board';
import { nextPop, takeAuto } from './card';
import { deptNews } from './dept';
import { everHead, headTalkDue } from './headtalk';
import { landCleared } from './land';
import { takeFresh } from './lesson';
import { deptTalkNext, freeUi, needsIntro, type DeptTalk } from './mine';
import { buildCatOpen, deserializeP1, digBranchOpen, has, myWorkshop, openRelics, openRing, revivedSites, ringsDue, serializeP1, type Flags, type P1State } from './model';
import { slotNews, slotPending, takePolNews } from './policy';
import { pendingReset, ruinsOf } from './reset';
import { TROPHY_KEY, checkTrophies, emptyBook, type TrophyBook } from './trophy';
import { TUT_DONE, TUT_VERSION, tutOf } from './tut';

/** セーブ本体のキー（localStorage。main.ts も同じ値を使う） */
export const SAVE_KEY = 'mycryptoisland.p1.v2';
/** マインちゃんの地図の吹き出し（手引き）の入・切（'off' で切。無ければ入。セーブの外） */
export const GUIDE_KEY = 'mycryptoisland.p1.guide';

/** ランド制覇のお祝いの印（ランクごと） */
const LAND_FLAGS: [Tier, 'landCommon' | 'landUncommon' | 'landRare' | 'landEpic'][] = [
  ['C', 'landCommon'],
  ['U', 'landUncommon'],
  ['R', 'landRare'],
  ['E', 'landEpic'],
];
/** 部門の紹介の会話と、その印 */
const TALK_FLAG: Record<DeptTalk, keyof Flags> = { foot: 'footTalk', legal: 'legalTalk', sales: 'salesTalk', budget: 'budgetTalk', acct: 'acctTalk', cs: 'csTalk', polKnow: 'polKnowTalk', polSlot: 'polSlotTalk' };

/** 部門の紹介：次に出るもの（「1 日に 1 つ」の決まりは外して調べる。状態は書き換えない） */
function deptTalkDue(s: P1State): DeptTalk | null {
  const probe = { ...s, flags: { ...s.flags, talkDay: undefined } } as P1State;
  return deptTalkNext(probe, freeUi(), { intro: false, reset: false });
}

export interface SettleOpt {
  /** 開くのを待っている経営会議を「推奨」で決める（既定は決めない。自動プレイはいつも決めてある） */
  board?: boolean;
}

/**
 * 「ふつうに遊んできた人の状態」にそろえる（状態を書き換える）。何を「見た」にしたかの一覧を返す。
 * 2 回かけても同じ（2 回目は空の一覧）。
 */
export function settle(s: P1State, opt: SettleOpt = {}): string[] {
  const did: string[] = [];
  const f = s.flags;
  /** 印を立てる（変わったときだけ、印の名前を一覧に足す。何を出す印かは docs/QA_KIT.md の表） */
  const set = <K extends keyof Flags>(k: K, v: Flags[K]) => {
    if (JSON.stringify(f[k]) === JSON.stringify(v)) return;
    f[k] = v;
    did.push(String(k));
  };

  // ---- チュートリアル（1 か月目の見習い期間）：終わりまで見た
  if (tutOf(s) < TUT_DONE || s.tut !== TUT_DONE || s.tutV !== TUT_VERSION) {
    s.tut = TUT_DONE;
    s.tutV = TUT_VERSION;
    did.push('tut');
  }
  set('tour', true);
  set('craftTalk', true);
  s.holdSales = false;
  // 共通基盤へチュートリアルの段を送らない（このセーブは手引きを通っていない）
  if (f.pfTut) {
    delete f.pfTut;
    did.push('pfTut');
  }
  if (s.reports.length) set('ranking', true);
  if (s.skills.length) set('hq', true);
  if (has(s, 'hire')) set('hireUnlocked', true);
  if (s.buildings.some((b) => b.owner === 'me')) set('zoomTip', true);
  {
    const open = BUILD_CATS.filter((c) => buildCatOpen(s, c.id)).map((c) => c.id);
    const next = [...new Set([...(f.buildCats ?? ['base']), ...open])];
    set('buildCats', next);
  }

  // ---- 町に着いたときの会話（到着の案内）・ランクアップの災害の演出
  {
    const here = s.sector ?? 'c1';
    const seen = [...new Set([...(f.sectorIntro ?? []), ...(s.land?.mine ?? []), here])].filter((id) => id !== 'c1');
    if (seen.length || f.sectorIntro) set('sectorIntro', seen);
  }
  for (const r of s.resets ?? [])
    if (!r.seen) {
      r.seen = true;
      did.push(`resets:${r.to}`);
    }
  if (ruinsOf(s).length) set('ruinTalk', true);

  // ---- 制覇・ランド制覇のお祝い
  if (s.cleared || s.land || (s.emblem ?? 0) > 0) set('clearSeen', true);
  for (const [tier, flag] of LAND_FLAGS) if (landCleared(s, tier)) set(flag, true);

  // ---- 発掘との出会い・発掘まわりの一言
  if (f.digMeet && f.digMeet !== 'done') set('digMeet', 'done');
  if (f.digMeet === 'done' && digBranchOpen(s) && !f.digBranch) set('digBranch', 'new');
  if (Object.keys(s.research ?? {}).length) {
    set('digPeekTip', true);
    set('digDeepTip', true);
  }
  const revived = revivedSites(s).length > 0 || !!s.museum?.at || buildCatOpen(s, 'relic');
  if (revived) set('reviveTalk', true);
  if (s.dungeons?.length) set('dungeonTalk', true);
  if (s.museum?.at || buildCatOpen(s, 'relic')) set('museumTalk', true);
  if (openRelics(s).length) set('relicTalk', true);
  for (const tier of ringsDue(s)) if (openRing(s, tier)) did.push(`rings:${tier}`);

  // ---- お金が少ないときのバイトの紹介（工房ができしだい出るので、工房がまだでも見たことに）
  if (s.money <= SIDE.rescue) set('side', true);
  // ---- 経営方針を聞く（はじめて提案書を開くとき）：提案のカードが届く 2 か月目を締めたあとは、聞かれたことに
  if (s.reports.length >= 2) set('policyAsked', true);

  // ---- 部長・部門の紹介
  if (f.roleFix) {
    delete f.roleFix;
    did.push('roleFix');
  }
  if (everHead(s)) {
    set('headTalk', true);
    set('headPick', true);
  } else if (headTalkDue(s)) set('headTalk', true);
  // 新しく開いた部門・理解度の節目のお知らせ（はじめて調べるときは、いまの状態をお知らせ済みにするだけ）
  if (deptNews(s).length) did.push('depts');
  for (let guard = 0; guard < 16; guard++) {
    const k = deptTalkDue(s);
    if (!k) break;
    set(TALK_FLAG[k], true as never);
    if (k === 'polSlot') slotNews(s);
  }
  // 2 つ目からの「全社方針の枠 +1」のトースト
  if (f.polSlotTalk && slotPending(s) > 0 && slotNews(s)) did.push('pol.told');

  // ---- 一度きりのお知らせ（テロップ・トースト）
  if (takePolNews(s).length) did.push('pol.news');
  if (takeFresh(s).length) did.push('lessons.fresh');
  if (takeAuto(s).length) did.push('cards.auto');

  // ---- 提案・報告のカード：時間を止めて出すぶんは、もう見た（受け箱には残る）
  let seen = 0;
  for (const c of s.cards?.inbox ?? []) {
    if (c.duo && !c.duo.told) c.duo.told = true;
    if (!c.pop || c.seen) continue;
    c.seen = true;
    seen++;
  }
  if (seen) did.push(`cards.seen:${seen}`);
  for (const L of s.diplo?.lands ?? [])
    if (!L.told) {
      L.told = true;
      did.push(`diplo.told:${L.id}`);
    }

  // ---- 経営会議（頼まれたときだけ）
  if (opt.board && boardDue(s)) {
    boardAuto(s);
    did.push('board');
  }
  return did;
}

/**
 * いま画面に読ませると出るもの（会話・演出・時間を止める窓）。空なら、開いたとき静か。状態は書き換えない。
 * トロフィーのお知らせはセーブの外の記録（localStorage）で決まるので、ここには入らない（trophiesDue）。
 */
export function pending(s: P1State): string[] {
  const out: string[] = [];
  const f = s.flags;
  if (tutOf(s) < TUT_DONE) out.push(`tut:${tutOf(s)}`);
  if (!s.buildings.some((b) => b.owner === 'me')) out.push('buildSheet');
  if (needsIntro(s)) out.push('intro');
  if (pendingReset(s)) out.push('reset');
  if (tutOf(s) >= TUT_DONE) {
    if (f.roleFix?.length) out.push('roleFix');
    if (headTalkDue(s)) out.push('headTalk');
    const k = deptTalkDue(s);
    if (k) out.push(`dept:${k}`);
    if (!f.side && s.money <= SIDE.rescue && myWorkshop(s)) out.push('side');
    if (has(s, 'hire') && !f.hireUnlocked) out.push('hireUnlock');
    if (s.reports.length && !f.ranking) out.push('ranking');
    if (s.cleared && !f.clearSeen) out.push('clear');
    for (const [tier, flag] of LAND_FLAGS) if (!f[flag] && landCleared(s, tier)) out.push(`land:${tier}`);
    if (f.digMeet && f.digMeet !== 'done') out.push(`digMeet:${f.digMeet}`);
    for (const tier of ringsDue(s)) out.push(`ring:${tier}`);
    if (boardDue(s)) out.push('board');
    const c = nextPop(s);
    if (c) out.push(`card:${c.src}`);
    if (s.lessons?.fresh.length) out.push('lesson');
  }
  return out;
}

/** いまの状態で取れているトロフィーを、もう取った（お知らせ済み・共通基盤へ送らない）ことにした記録 */
export function trophyBookOf(s: P1State, at = new Date(Date.UTC(2026, 0, 1))): TrophyBook {
  const b = emptyBook();
  checkTrophies(s, b, at);
  for (const r of Object.values(b.got)) r.sent = true;
  return b;
}

/** 画面に読ませるときに localStorage に入れる値の組：セーブ本体と、セーブの外の印（トロフィーの記録。読み込んだとたんのお知らせを出さない） */
export function storageOf(s: P1State): Record<string, string> {
  return { [SAVE_KEY]: serializeP1(s), [TROPHY_KEY]: JSON.stringify(trophyBookOf(s)) };
}

/**
 * セーブの文字列を、読み込み（deserializeP1：古い版の移し替え・兼任の直し）を通してからそろえた写しにする。元の状態は書き換えない。
 * 読めなければ null
 */
export function settledCopy(json: string, opt: SettleOpt = {}): { s: P1State; did: string[] } | null {
  const s = deserializeP1(json);
  if (!s) return null;
  const did = settle(s, opt);
  return { s, did };
}
