/**
 * 下手な人の自動プレイ（束 Q・担当 R2：バランスの点検）。ゲームの数字と動きは変えない。ここは計測の道具だけ。
 *
 * scripts/island/sim.ts の 3 つの方針（最短・通常・100%）は「何でも分かっている人」の動き。ここでは、そうでない人を回す：
 * - idle     ：チュートリアル（タオックスの 1 か月目）のあと、月を進めるだけ（出てきた窓は軽い手で閉じる）
 * - guided   ：画面の案内だけに従う人。月の締めに「いちばんの改善案」（SCM・月次報告と同じ手）を 1 つ、地図の印を 1 つ。
 *              発掘は出会いのあと月 1 回。依頼は受けて、報酬を受け取る。案内に無い判断（品ぞろえの最適化・投資の順・貯金）はしない
 * - clumsy:* ：通常の方針から、手を 1 種類ずつ抜いた・減らした変種（月の半分は投資しない・人を雇わない・発掘が月 1 回・宣伝に使う…）
 * - normal   ：比べる基準（sim.ts の通常そのまま）／ normal-real：チュートリアルの段を終えた状態（s.tut = 99。実際のゲームと同じ）で回す通常
 *
 * 月ごとの記録（資金・売上・順位・詰まりの段・打った手・画面が出していた案内・何も進まない月）を残す。
 * 使い方は tests/island-p1-weak.test.ts の頭と、束 Q の道具の README。
 * - 束 Q（W3H の 2 回目）：お店を建てた手のすぐあとの「店員を雇う」は、建てる手と合わせて 1 手に数える（建てて働かせるまでが 1 つの手。tryGuide）
 */
import { ADS, DIG_BALANCE, MISSIONS, P1B, PRODUCT, SELF_RUN, SIDE, SKILL, aptitude, isResearch, rpCost, sku, skuParts, type Mat, type Sku, type Task } from '../../src/island/p1/data';
import { managerApt, sectorDef } from '../../src/island/p1/company';
import { moveFee, moveTo } from '../../src/island/p1/land';
import { rankUpTier } from '../../src/island/p1/reset';
import { cardInbox, chooseCard, fixAct } from '../../src/island/p1/card';
import { execute, newDeleg, setHead, type PropAct } from '../../src/island/p1/deleg';
import { lightOpt } from '../../src/island/p1/events';
import { boardAuto, boardDue } from '../../src/island/p1/board';
import { marksOf, tipPanels, type MapMark } from '../../src/island/p1/mapmarks';
import { goalMoves, logMove, planAll, runMove, topicSiteToOpen, type Move } from '../../src/island/p1/planmoves';
import { nextStep } from '../../src/island/p1/nextstep';
import { propsOpen } from '../../src/island/p1/stage';
import { FIRSTS_OFF } from '../../src/island/p1/firsts';
// 束 Q（W3C）：「はじめての手」（誘うだけの手）は出さずに読む（計測の結果を変えない）
FIRSTS_OFF.on = true;
import { benchToChange, lowMat } from '../../src/island/p1/orders';
import { storeFix } from '../../src/island/p1/stock';
import { bestReply, reply } from '../../src/island/p1/cs';
import { MEET_IDLE_DAYS } from '../../src/island/p1/digmeet';
import { closeShop, dumpPool, rescueDue, rescueOf, sideTarget } from '../../src/island/p1/rescue';
import { keepMats, TRY_RP } from '../../src/island/p1/tut';
import {
  accept,
  adCost,
  allowedDirs,
  applyPermit,
  assign,
  build,
  claim,
  clearGoal,
  craftCheck,
  develop,
  dig,
  donate,
  donateLock,
  endRun,
  gateToll,
  grantFirst,
  has,
  hasLetter,
  heroStats,
  hire,
  hireClerk,
  jamOf,
  learn,
  lvOf,
  myShops,
  myWorkshop,
  needFor,
  newP1,
  offeredMissions,
  openGate,
  openHQ,
  openRing,
  order,
  clearWaiting,
  permitFee,
  poolFree,
  present,
  presentLock,
  recipeOf,
  recommend,
  ringsDue,
  runAd,
  sessionSec,
  setShelf,
  signFee,
  siteDiggable,
  siteTopic,
  skillLock,
  stallOf,
  startCraft,
  startRun,
  step,
  topicProgress,
  tutSpot,
  type DayResult,
  type P1State,
  type Report,
  type Stage,
  upCheck,
  upSpots,
  startUp,
} from '../../src/island/p1/model';
import { MONTH_CAP, SIM_TIME, routeOf, runOnce, sweepTarget, type Action, type RunOpts, type RunResult } from './sim';

// ---------------------------------------------------------------- 記録

/** 月の締め 1 回ぶん */
export interface WeakMonth {
  sector: string;
  /** その町の月（開店からの締めの回数）・ゲームの日 */
  m: number;
  day: number;
  rank: number;
  rev: number;
  /** 1 位の他社の売上 */
  top: number;
  money: number;
  profit: number;
  /** 詰まりの段（月次報告・SCM と同じ jamOf）・流れが止まっていればその理由 */
  jam: Stage;
  stall: string | null;
  /** 続けて 1 位の月数・お題（掘り出した数 / 全部）・発表済み・制覇済み */
  streak: number;
  topics: [number, number];
  presented: boolean;
  cleared: boolean;
  staff: number;
  idle: number;
  shops: number;
  benches: number;
  skills: number;
  rp: number;
  /** この月に打った手（出どころ:中身）・月の締めに画面が出していた「いちばんの改善案」・気づいたこと（案内切れ・資金不足など） */
  moves: string[];
  shown: string;
  notes: string[];
  /** 何も進まない月（順位・売上の最高・お題・1 位の月数のどれも更新なし） */
  stagnant: boolean;
  /** 打てる手が無かった・資金が足りずに待った月 */
  waited: boolean;
}
export interface WeakTown {
  id: string;
  arrived: number;
  /** 制覇までの月数（開店からの締めの回数）・初めて 1 位になった月・制覇した日 */
  months: number | null;
  first: number | null;
  clearedDay: number | null;
  left: number | null;
}
export interface WeakRun {
  kind: string;
  seed: number;
  months: WeakMonth[];
  towns: WeakTown[];
  /** 終わり方（制覇して完走・打ち切りの理由） */
  done: boolean;
  stop: string;
  days: number;
  /** 資金がマイナスだった月・いちばん低かった資金・辞めた人・他店でバイトに出た回数 */
  redMonths: number;
  minMoney: number;
  quit: number;
  side: number;
  /** guided：案内の出どころごとの打った手の数・案内に無い手（暗黙）の数・案内が画面を開くだけだった回数 */
  bySrc: Record<string, number>;
  /** かかった時間（ms） */
  ms: number;
}

const newRun = (kind: string, seed: number): WeakRun => ({ kind, seed, months: [], towns: [], done: false, stop: '', days: 0, redMonths: 0, minMoney: Infinity, quit: 0, side: 0, bySrc: {}, ms: 0 });

/** 月の締めの記録を作る（s は締めのあと。r はその報告） */
function monthRec(s: P1State, r: Report, moves: string[], shown: string, notes: string[], best: Best): WeakMonth {
  const [got, all] = topicProgress(s);
  const g = clearGoal(s);
  const st = stallOf(s);
  const top = Math.max(0, ...r.area.filter((x) => !x.me).map((x) => x.sales));
  // 進んだ：順位の最高・売上の最高（+2% より上）・お題・続けて 1 位の月数・制覇
  let gain = false;
  if (r.rank < best.rank) gain = true;
  if (r.revenue > best.rev * 1.02 + 1) gain = true;
  if (got > best.topics) gain = true;
  if ((r.streak ?? 0) > best.streak && (r.streak ?? 0) > 0) gain = true;
  if (s.cleared && !best.cleared) gain = true;
  best.rank = Math.min(best.rank, r.rank);
  best.rev = Math.max(best.rev, r.revenue);
  best.topics = Math.max(best.topics, got);
  best.streak = r.streak ?? 0;
  best.cleared = !!s.cleared;
  return {
    sector: s.sector ?? 'c1',
    m: r.month,
    day: s.day,
    rank: r.rank,
    rev: r.revenue,
    top,
    money: Math.round(s.money),
    profit: r.profit,
    jam: r.bottleneck ?? jamOf(s),
    stall: st ? `${st.stage}:${st.why}` : null,
    streak: r.streak ?? 0,
    topics: [got, all],
    presented: g.present,
    cleared: !!s.cleared,
    staff: s.staff.length,
    idle: s.staff.filter((x) => x.task == null).length,
    shops: myShops(s).length,
    benches: s.slots.length,
    skills: s.skills.length,
    rp: Math.round(s.rp ?? 0),
    moves,
    shown,
    notes,
    stagnant: !gain,
    waited: false,
  };
}
interface Best {
  rank: number;
  rev: number;
  topics: number;
  streak: number;
  cleared: boolean;
}
const newBest = (): Best => ({ rank: 99, rev: 0, topics: 0, streak: 0, cleared: false });

// ---------------------------------------------------------------- 共通の手

type Dir = 'rd' | 'ld' | 'lu' | 'ru';
/** 道路に面した最初の空き地 */
function anyLot(s: P1State, id: string): [number, number, Dir] | null {
  for (let j = 0; j < s.n; j++)
    for (let i = 0; i < s.n; i++) {
      const d = allowedDirs(s, id, i, j);
      if (d.length) return [i, j, d[0] as Dir];
    }
  return null;
}
/** その仕事に置ける人：手の空いている人（適性の高い順）。いなければ雇える候補（SCM の「人を置く」の見込みと同じ選び方） */
function bestFor(s: P1State, task: Task): { hero: number; hire: boolean } | null {
  const idle = s.staff.filter((x) => x.task == null && !x.resting).map((x) => ({ hero: x.hero, hire: false, apt: aptitude(x.stats, task) }));
  const pool = has(s, 'hire') ? s.hirePool.map((id) => ({ hero: id, hire: true, apt: aptitude(heroStats(id), task) })) : [];
  const all = [...idle, ...pool].sort((a, b) => b.apt - a.apt || Number(a.hire) - Number(b.hire));
  return all[0] ?? null;
}
/** 人を置く（雇うときは契約金を払う）。作業台なら、作る物を（無ければほかの台と同じ物に）決めて自動製造に */
function putPerson(s: P1State, p: { hero: number; hire: boolean }, task: Task, target: number | string | null, replace: number | null = null): string | null {
  if (p.hire) {
    const e = hire(s, p.hero);
    if (e) return e;
  }
  if (replace != null) assign(s, replace, null);
  const e = assign(s, p.hero, task, target);
  if (e) return e;
  if (task === 'craft' && typeof target === 'number') {
    const sl = s.slots[target];
    const x = sl.sku ?? s.slots.find((y) => y.sku)?.sku ?? null;
    if (x && !sl.running && startCraft(s, target, x) != null) {
      sl.sku = x;
      sl.repeat = true;
    }
  }
  return null;
}
const personCost = (s: P1State, p: { hero: number; hire: boolean } | null) => (p?.hire ? signFee(s, p.hero) : 0);

/** 突発のできごと・組み合わせ・辞めたい・外交・Rare からの提案のカード：出た日に選ぶ。mode：rec＝おすすめ（金色）／light＝軽い手（何もしない側） */
function answerCards(s: P1State, mode: 'rec' | 'light', log?: (x: string) => void) {
  for (const c of [...cardInbox(s)]) {
    let k: number;
    if (mode === 'light') k = c.ev ? lightOpt(c.ev) : c.choices.findIndex((x) => x.act.k === 'skip');
    else k = c.choices.findIndex((x) => x.rec);
    if (k < 0) k = c.choices.length - 1;
    let r = chooseCard(s, c.id, k);
    if (!r.ok && (r.err === 'money' || r.err === 'rp' || r.err === 'stock')) r = chooseCard(s, c.id, c.ev ? lightOpt(c.ev) : c.choices.length - 1);
    if (r.ok) log?.(`card:${c.src}:${c.choices[k]?.act.k ?? ''}`);
  }
}

// ---------------------------------------------------------------- チュートリアル（タオックスの 1 か月目。tut.ts の段のとおり。束 Q・W2A の並び）

/**
 * 案内のとおりに 1 か月目を進める：工房（案内の場所）→ MCHアーティストを作業台に・センス → 素材を 1 ロット → よろず屋（案内の場所）→
 * 主力と店員（MCHタクティシャン）→ 運ぶ人（MCHウォーリアー）→ 初売上 → 本社・人材の募集（30 RP）→ 調達がいちばん得意な人を雇って調達係 → 月の締め。
 * 終わったら s.tut = 99（見習い期間のおしまい。実際のゲームと同じ状態）。onDay：日を進めるたび
 */
export function playTutorial(s: P1State, onDay: (d: DayResult) => void): string | null {
  const wait = (ok: () => boolean, max: number) => {
    for (let k = 0; k < max && !ok(); k++) {
      // 束 Q（W2A）：見習い期間の素材は、マインちゃんが頼み足す（tut.ts の keepMats）
      if (typeof s.tut !== 'number' || s.tut < 99) {
        s.tut = s.tut ?? 0;
        keepMats(s);
      }
      onDay(step(s));
    }
    return ok();
  };
  const w = tutSpot(s, 'workshop');
  if (!w || typeof build(s, 'workshop', ...w) === 'string') return '工房を建てられない';
  if (!wait(() => !!myWorkshop(s), 20)) return '工房ができない';
  if (assign(s, 10003, 'craft', 0)) return '職人を置けない';
  const x: Sku = sku('Sensu', 'C');
  if (startCraft(s, 0, x)) return 'センスを作れない';
  const m = (lowMat(s) ?? (Object.keys(recipeOf(x))[0] as Mat)) as Mat;
  order(s, m, 1);
  const sp = tutSpot(s, 'general_store');
  const shop = sp ? build(s, 'general_store', ...sp) : 'ground';
  if (typeof shop === 'string') return 'お店を建てられない';
  if (!wait(() => myShops(s).length > 0, 20)) return 'お店ができない';
  setShelf(s, shop.uid, 0, x);
  assign(s, 10002, 'shop', shop.uid);
  assign(s, 10001, 'transport');
  // 流れの案内：初売上まで見守る
  wait(() => !!s.flags.firstSale, 25);
  s.flags.tour = true;
  // 束 Q（W2A）：発掘の下見（研究ポイントは 15 を必ず。掘る手は自動プレイでは数えない）・締め・ランキング
  s.flags.digTry = 'done';
  s.rp = (s.rp ?? 0) + TRY_RP;
  if (!wait(() => s.reports.length > 0, 40)) return '1 か月目が締まらない';
  s.flags.ranking = true;
  s.tut = 99;
  s.monthPause = false;
  // 2 か月目のはじめ：「買う人を雇おう」（研究 → 雇う → 置く）。実際は素材が減ってきた日（learnDue）だが、
  // 案内に従う人はすぐ済ませるとみなす（見習い明けの状態を前の並びとそろえ、打ち手の層の計測を比べられるように）
  s.flags.learn = 'go';
  openHQ(s);
  if (learn(s, 'hire')) return '人材の募集を研究できない';
  s.flags.hireUnlocked = true;
  const pick = [...s.hirePool].sort((a, b) => aptitude(heroStats(b), 'buy') - aptitude(heroStats(a), 'buy'))[0];
  if (pick == null || hire(s, pick) || assign(s, pick, 'buy')) return '調達係を雇えない';
  s.flags.learn = 'done';
  return null;
}

// ---------------------------------------------------------------- guided：画面の案内 → 手

/** 案内 1 つ：出どころ・名前・費用・打つ手（null は「画面を開くだけ」で、その先の手は書かれていない） */
export interface Guide {
  src: 'fix' | 'mark' | 'tip' | 'mission' | 'mine' | 'implicit';
  label: string;
  cost: number;
  rp: number;
  run: (() => string | null) | null;
}
const g = (src: Guide['src'], label: string, cost: number, rp: number, run: Guide['run']): Guide => ({ src, label, cost, rp, run });
const exec = (s: P1State, a: PropAct) => () => {
  const e = execute(s, a);
  return e == null ? null : String(e);
};
const skillGuide = (s: P1State, src: Guide['src'], id: string): Guide => {
  const k = SKILL[id];
  return g(src, `パネル「${k?.name ?? id}」`, k && !isResearch(k) ? k.cost : 0, k && isResearch(k) ? rpCost(k) : 0, () => learn(s, id));
};

/**
 * 打ち手の層の手（planmoves.ts の Move）→ 案内。その場で打てる手は runMove（確かめの 1 枚の「この案を実行」と同じ）、
 * 建てる手は案内の場所（無ければ空き地）に建てる。払えない手は費用つき（足りない）、人がいない・画面を開くだけの手は run が null
 */
export function fromPlan(s: P1State, m: Move): Guide {
  const name = `${m.src}:${m.id}`;
  if (m.block && s.money >= m.cost.money && (s.rp ?? 0) >= m.cost.rp) return g('fix', `${name}（${m.block}）`, 0, 0, null);
  // 確かめの 1 枚に「払うと、手元がひと月の給料と維持費の半分を切ります」と出る手：立ち上げ・止まりの手でなければ、貯まるまで待つ
  if (m.thin && m.src !== 'setup' && m.src !== 'stall') return g('fix', `${name}（払うと手元が薄い）`, m.cost.money + s.money, 0, () => 'thin');
  // 束 Q（W3A）：前の町の型で開業（m.tpl）も同じ runMove で打つ
  if (m.plan || m.proc || m.tpl) return g('fix', name, m.cost.money, m.cost.rp, () => { const r = runMove(s, m); return r.ok ? null : (r.err ?? 'gone'); });
  const go = m.go;
  // 束 Q（W3H の 2 回目）：「店員を雇う」は人材登用を開く手（販売に向いている人が先頭）。画面で「雇う」を押すのと同じ：雇って、店員のいない開いたお店があれば置く
  if (m.id === 'hire:shop' && go?.k === 'screen' && go.id === 'hire') {
    return g('fix', name, m.cost.money, 0, () => {
      const c = [...s.hirePool].sort((a, b) => aptitude(heroStats(b), 'shop') - aptitude(heroStats(a), 'shop'))[0];
      if (c == null) return 'none';
      const e = hire(s, c);
      if (e) return e;
      hireClerk(s, c);
      logMove(s, m);
      return null;
    });
  }
  if (go?.k === 'build') {
    const dir = go.at ? (allowedDirs(s, go.id, go.at[0], go.at[1])[0] as Dir | undefined) : undefined;
    const lot: [number, number, Dir] | null = go.at && dir ? [go.at[0], go.at[1], dir] : (tutSpot(s, go.id) ?? anyLot(s, go.id));
    return g('fix', name, m.cost.money, 0, lot ? () => { if (typeof build(s, go.id, ...lot) === 'string') return 'place'; logMove(s, m); return null; } : null);
  }
  if (go?.k === 'present') return g('fix', name, 0, 0, () => (typeof present(s) === 'string' ? 'present' : null));
  // 束 Q（W3H の 6 回目）：工房の建て替え：画面と同じく、その場で広がれる置き方（無ければ近い候補）で始める
  if (go?.k === 'rebuild')
    return g('fix', name, m.cost.money, 0, () => {
      const up = upCheck(s);
      if (!up.lv || up.err) return up.err ?? 'none';
      const sp = upSpots(s, up.lv)[0];
      const e = startUp(s, sp.i, sp.j, sp.dir);
      if (e) return String(e);
      logMove(s, m);
      return null;
    });
  // 束 Q（W7F）：「◯◯を物流の部長にする」は任命の画面で「この人に任せる」を押すのと同じ
  if (go?.k === 'head') return g('fix', name, 0, 0, () => { const e = setHead(s, go.dept, go.hero); if (e) return e; logMove(s, m); return null; });
  return g('fix', `${name}（画面を開くだけ）`, 0, 0, null);
}
/**
 * いま画面が出している「いちばんの案」：打ち手の層（planmoves.ts の planAll。SCM・月次報告・上の帯の札と同じ決め方）の先頭。
 * 「掘る」は発掘の手順（月 1 回）が受け持つので、ここでは次の手を見る
 */
export function fixOf(s: P1State): Guide | null {
  // 「発表する」も発掘の手順が受け持つ（お題がそろったら発表。束 Q：画面は、発表できるならいつでも先頭に出す）
  const all = planAll(s).filter((x) => x.id !== 'dig' && x.id !== 'present');
  // 先頭が「払うと手元が薄い」「いまは打てない」手なら、その下に並ぶ打てる手（画面の「ほかの手」）を見る
  const m = all.find((x) => !x.block && !(x.thin && x.src !== 'setup' && x.src !== 'stall')) ?? all[0];
  return m ? fromPlan(s, m) : null;
}

/** 作業台の作る物（「作る物を変える」の指示）：市場データのおすすめ（recommend）のコモン。作れなければセンス */
function makeGuide(s: P1State): Guide {
  const k = benchToChange(s);
  const sl = s.slots[k];
  const key = recommend(s);
  const cand: Sku[] = [sku(key, 'C'), sku('Sensu', 'C')];
  const x = cand.find((y) => sl?.worker != null && [null, 'mats', 'full'].includes(craftCheck(s, y, sl.worker) as string | null));
  if (!x || !sl) return g('mark', '作る物を決める（作れる物が無い）', 0, 0, null);
  return g('mark', `作る物を決める（${skuParts(x)[0]}）`, 0, 0, () => {
    if (sl.sku === x && sl.repeat) return 'same';
    // いまのロットが終わったら替える（deleg.ts の作るものの選択と同じ）
    if (sl.running) (s.deleg ??= newDeleg()).pend[k] = x;
    else {
      sl.sku = x;
      sl.repeat = true;
      sl.left = 0;
      sl.progress = 0;
    }
    return null;
  });
}

/** 地図の印 1 つ（mapmarks.ts）→ 押した先でする手。画面を開くだけの印は run が null */
export function fromMark(s: P1State, m: MapMark): Guide {
  const name = `印:${m.kind}`;
  const go = m.go;
  const person = (task: Task, target: number | string | null, label: string): Guide => {
    const p = bestFor(s, task);
    return g('mark', `${name}→${label}${p?.hire ? '（雇う）' : ''}`, personCost(s, p), 0, p ? () => putPerson(s, p, task, target) : null);
  };
  if (go.k === 'order') {
    switch (go.order) {
      case 'buyer':
        return person('buy', null, '調達係を置く');
      case 'crafter': {
        const free = s.slots.findIndex((sl) => sl.worker == null);
        return free >= 0 ? person('craft', free, '職人を置く') : g('mark', `${name}→職人（空いた台なし）`, 0, 0, null);
      }
      case 'clerk': {
        // 置ける人（手の空いた人・雇える候補）がいなければ、同じ吹き出しの「従業員を増やす」でお店を開ける
        if (!bestFor(s, 'shop')) return g('mark', `${name}→店員を置けない（雇える人がいない）ので従業員 ${SELF_RUN.min} 人で開ける`, 0, 0, exec(s, { k: 'staff', uid: go.uid, n: SELF_RUN.min }));
        return person('shop', go.uid, '店員を置く');
      }
      case 'make': {
        const x = makeGuide(s);
        return { ...x, label: `${name}→${x.label}` };
      }
      case 'order': {
        const mat = lowMat(s);
        return g('mark', `${name}→素材を 1 ロット注文（${mat ?? '—'}）`, 0, 0, mat ? () => order(s, mat, 1) : null);
      }
      case 'staff':
        return g('mark', `${name}→従業員を ${SELF_RUN.min} 人に`, 0, 0, exec(s, { k: 'staff', uid: go.uid, n: SELF_RUN.min }));
      default:
        return g('mark', `${name}→${go.order}（画面を開くだけ）`, 0, 0, null);
    }
  }
  if (go.k === 'screen') {
    if (go.id === 'staff' && m.kind === 'people') return person('transport', null, '運搬係を置く');
    // サプライチェーンの画面（倉庫がいっぱい・作りすぎ）：その画面の「いちばんの案」を打つ
    if (go.id === 'supply') {
      const fx = fixOf(s);
      return fx ? { ...fx, src: 'mark', label: `${name}→${fx.label}` } : g('mark', `${name}→サプライチェーン（手なし）`, 0, 0, null);
    }
    if (go.id === 'store') {
      const fx = storeFix(s);
      return fx ? g('mark', `${name}→倉庫を強化（${fx.k}）`, fx.cost, 0, exec(s, fixAct(fx))) : g('mark', `${name}→倉庫（手なし）`, 0, 0, null);
    }
    if (go.id === 'cs') {
      const q = s.cs?.inbox[0];
      return q ? g('mark', `${name}→問い合わせに返事`, 0, 0, () => reply(s, q.id, bestReply(s, q))) : g('mark', `${name}→お客さん（画面を開くだけ）`, 0, 0, null);
    }
    return g('mark', `${name}→${go.id}（画面を開くだけ）`, 0, 0, null);
  }
  return g('mark', `${name}→空き店舗（吹き出しを開くだけ）`, 0, 0, null);
}

/** 受けている依頼が名指しする手（宣伝をする・お店を 2 軒に・他社を調べる・パネルを研究する） */
function missionGuides(s: P1State): Guide[] {
  const out: Guide[] = [];
  const on = (id: string) => s.missions[id] === 'accepted';
  if (on('ad')) {
    const ad = [...ADS].sort((a, b) => adCost(s, a.id) - adCost(s, b.id))[0];
    if (ad) out.push(g('mission', `依頼:宣伝（${ad.id}）`, adCost(s, ad.id), 0, () => runAd(s, ad.id)));
  }
  if (on('research')) {
    const st = s.staff.find((x) => x.task == null && !x.resting);
    if (st) out.push(g('mission', '依頼:他社を調べる', 0, 0, () => assign(s, st.hero, 'intel', s.rivals[0].id)));
  }
  const teach: Record<string, string> = { m_edi: 'auto_order', m_relief: 'relief', m_timetable: 'timetable' };
  for (const [mid, id] of Object.entries(teach)) {
    if (!on(mid) || has(s, id)) continue;
    // 先に要るパネルがまだなら、その手前から（スキルツリーで光るのは取れるパネル）
    let cur = id;
    for (let n = 0; n < 6; n++) {
      const miss = (SKILL[cur]?.requires ?? []).find((r) => SKILL[r] && !has(s, r));
      if (!miss) break;
      cur = miss;
    }
    const e = SKILL[cur] ? skillLock(s, SKILL[cur]) : 'none';
    if (e === null || e === 'money' || e === 'rp') out.push({ ...skillGuide(s, 'mission', cur), label: `依頼:パネル「${SKILL[cur].name}」` });
  }
  return out;
}

/**
 * 市場データのいちばん上のキー（uix/screens/biz.ts）：マインちゃんのおすすめ（recommend）の商品の
 * 「準備：技・素材のルート・魔法の釜（スキルツリーへ）」か「工房で作る」。2 つ目からの町の到着の案内（「市場データを開く」）の先。
 * 商品開発が要る（Uncommon からの町）・もう作っている・工房が無いときは null
 */
export function marketGuide(s: P1State, src: Guide['src'] = 'mine'): Guide | null {
  if (!myWorkshop(s)) return null;
  const key = recommend(s);
  const need = needFor(s, key);
  if (need && need.kind !== 'dev') {
    if (s.training?.id === need.skill) return null;
    // 先に要るパネルがまだなら、その手前から
    let cur = need.skill;
    for (let n = 0; n < 6; n++) {
      const miss = (SKILL[cur]?.requires ?? []).find((r) => SKILL[r] && !has(s, r));
      if (!miss) break;
      cur = miss;
    }
    const k = SKILL[cur];
    if (!k) return null;
    const e = skillLock(s, k);
    if (e !== null && e !== 'money' && e !== 'rp') return g(src, `市場データ:「${key}」の準備（${k.name}・いまは取れない：${e}）`, 0, 0, null);
    return { ...skillGuide(s, src, cur), label: `市場データ:「${key}」の準備（${k.name}）` };
  }
  if (need) {
    // 商品開発（Uncommon からの町。到着の案内「魔法の釜で商品開発ができるよ」の先。市場データにキーは無いので、工房の画面で自分で始める）
    if (s.lab) return null;
    const cost = Math.round(PRODUCT[key].price * 4);
    return g('implicit', `商品開発「${key}」`, cost, 0, () => develop(s, key));
  }
  const x = sku(key, (s.tier ?? 'C') !== 'C' && s.dev.includes(key) ? 'U' : 'C');
  if (s.slots.some((sl) => sl.sku === x) || Object.values(s.deleg?.pend ?? {}).includes(x)) return null;
  const k = benchToChange(s);
  const sl = s.slots[k];
  if (!sl || sl.worker == null || ![null, 'mats', 'full'].includes(craftCheck(s, x, sl.worker) as string | null)) return g(src, `市場データ:「${key}」を工房で作る（作れる台が無い）`, 0, 0, null);
  return g(src, `市場データ:「${key}」を工房で作る`, 0, 0, () => {
    if (sl.running) (s.deleg ??= newDeleg()).pend[k] = x;
    else {
      sl.sku = x;
      sl.repeat = true;
      sl.left = 0;
      sl.progress = 0;
    }
    return null;
  });
}

/** 払えるか（資金・研究ポイント）。guided は手元に残すお金を考えない（画面に「残しておこう」という案内は無い） */
const afford = (s: P1State, x: Guide) => s.money >= x.cost && (s.rp ?? 0) >= x.rp;

// ---------------------------------------------------------------- guided の発掘（出会いのあと・月 1 回）

interface DigCtx {
  /** いまの発掘作業の残りの日数・手の端数・今月始めた回数・操作の無い日数（出会い） */
  left: number;
  carry: number;
  runs: number;
  idleDays: number;
}
const runDaysOf = (s: P1State) => sessionSec(s) / (SIM_TIME.normal.month / 30);
/** 次に掘る荒れ地（許可があって、いまの許可で掘れる所。お題の気配のある所を先に） */
function digSiteOf(s: P1State): number | null {
  const d = s.dig;
  if (!d) return null;
  const open = d.sites.map((x, k) => ({ x, k })).filter(({ x, k }) => x.permit && !x.done && siteDiggable(s, k)).map(({ k }) => k);
  if (!open.length) return null;
  return open.find((k) => siteTopic(s, k) === 'hidden') ?? (open.includes(d.cur) ? d.cur : open[0]);
}

/** 他社が始めた追随（真似）を取り消す（noCopy の比べ用） */
export function dropCopies(s: P1State, keep = 0): number {
  let n = 0;
  for (const r of s.rivals) {
    for (const key of Object.keys(r.follow ?? {}).slice(keep)) {
      delete r.sells[key];
      delete r.follow![key];
      if (r.pull0) delete r.pull0[key];
      n++;
    }
  }
  return n;
}

// ---------------------------------------------------------------- 1 回の自動プレイ（idle・guided）

export interface WeakOpts {
  /** 回るセクタ（無ければ通常の方針の道順）・回る数（最初の n 町） */
  route?: string[];
  towns?: number;
  /** 1 セクタの打ち切り（か月。既定 120） */
  monthCap?: number;
  /** idle：この月数だけ何もしないで、そのあと guided に替える（立ち直れるか）。無ければ最後まで何もしない */
  wake?: number;
  /** 立て直しの札（R2-04）に従わない（比べるため） */
  noRescue?: boolean;
  /** guided：ひと月の手の数（既定 2：いちばんの改善案 1・地図の印 1） */
  perMonth?: number;
  /** guided：ひと月の発掘作業の回数（既定 1。0 で掘らない） */
  digs?: number;
  /** guided：案内に無い手（次の荒れ地の発掘許可・深い層の許可）を自分で打たない（案内の切れ目を見る） */
  strict?: boolean;
  /** guided：資金が少ない会話（10,000 G 以下・1 回だけ）のあとも、他店でバイトに出さない */
  noSide?: boolean;
  /**
   * guided：地図の右上の「次の一手」の行だけに従う（束 Q・所見 W5Q1-04：作った担当でない人が、行だけに従って 32 か月遊んでも最初の町を制覇できなかった）。
   * 計画中（月の締め）は行の手を perMonth 回まで（押して「この案を実行」）。月が進んでいるあいだは、行が「掘る」「発表する」のときだけ、そのとおりにする。
   * 地図の印・💡 のパネル・依頼が名指しする手・自分で決める月 1 回の発掘は、しない（行に出た物だけ）
   */
  line?: boolean;
  /**
   * guided：直す案の確かめ（ゲームは変えない。案内がこうなっていたら、と仮に置いた遊び方）。
   * - 立ち上げ（その町の最初の締めの前）から地図の印が出ているものとして、毎日いちばん強い印を 1 つ押す
   * - 月の締めは、流れが止まっている印（人がいない・作る物が無い・倉庫がいっぱい）を「いちばんの改善案」より先に押す
   * - 空いた作業台があって手の空いた人がいれば、職人に置く（工房の吹き出しの「職人を置く」が印になっているものとして）
   */
  plus?: boolean;
  /** 束 Q（W3C）：月の締めのたびに（数える道具・テスト。判断は変えない） */
  onMonth?: (s: P1State) => void;
  /**
   * 仕組みの効きの確かめ（ゲームは変えない。計測の中で状態を戻す）：月の締めのたびに、他社が始めた追随（真似。r.follow に載っている商品）を取り消す。
   * 「他社の追随が無かったら」の比べ用
   */
  noCopy?: boolean;
  /** 数字の案の確かめ：他社 1 社が真似できる商品の数の上限（超えたぶんは、月の締めに新しい物から取り消す）。noCopy は 0 と同じ */
  copyCap?: number;
  /** 調べもの：打ち切りの月の締めの状態を渡す（今月の手を打つ前） */
  dbg?: (s: P1State) => void;
  /** 調べもの：毎日（その日の手を打ったあと・日を進める前） */
  trace?: (s: P1State, moves: string[]) => void;
  /** 調べもの：この状態から始める（チュートリアルを飛ばす。startAt：その状態の町が route の何番目か） */
  start?: P1State;
  startAt?: number;
}

/**
 * 立て直しの札（束 Q・R2-04。p1/rescue.ts。資金が 0 未満の月に、月 1 回出る）に従う：手空きの人をバイトへ（いなければ札のいちばん上の 1 人）・
 * 札に出た売上 0 のお店を閉める・置き場所がいっぱいなら素材と商品を手放す。資金が SIDE.rescue の 2 倍に戻ったらバイトから戻す（札は戻す時を言わないので、ここは道具の判断）
 */
export function followRescue(s: P1State): string[] {
  const out: string[] = [];
  if (s.money > SIDE.rescue * 2) for (const st of s.staff.filter((x) => x.task === 'side')) if (assign(s, st.hero, null) == null) out.push('rescue:バイトから戻す');
  if (!rescueDue(s)) return out;
  const r = rescueOf(s);
  const to = sideTarget(s);
  if (!r) return out;
  const idle = r.side.filter((x) => x.idle);
  for (const x of idle.length ? idle : r.side.slice(0, 1)) if (to && assign(s, x.hero, 'side', to) == null) out.push('rescue:バイト');
  for (const x of r.shops) if (closeShop(s, x.uid) == null) out.push('rescue:閉店');
  if (poolFree(s) <= 0) for (const w of ['mats', 'goods'] as const) if (dumpPool(s, w) > 0) out.push(`rescue:手放す(${w})`);
  return out;
}

export function runWeak(kind: 'idle' | 'guided', seed: number, o: WeakOpts = {}): WeakRun {
  const t0 = performance.now();
  const out = newRun(o.wake != null ? `${kind}→guided(${o.wake})` : o.line ? 'guided-line' : o.strict ? 'guided-strict' : o.plus ? 'guided-plus' : kind, seed);
  if (o.noCopy) out.kind += '+nocopy';
  else if (o.copyCap != null) out.kind += `+copy${o.copyCap}`;
  const s = o.start ?? newP1(seed);
  const route = (o.route ?? routeOf('normal')).slice(0, o.towns ?? 99);
  const cap = o.monthCap ?? MONTH_CAP;
  let at = o.start ? (o.startAt ?? 0) : 0;
  let best = newBest();
  let town: WeakTown = { id: route[at] ?? 'c1', arrived: 0, months: null, first: null, clearedDay: null, left: null };
  out.towns.push(town);
  let moves: string[] = [];
  let notes: string[] = [];
  let shown = '';
  let pending: Report | null = null;
  let waited = false;
  const D: DigCtx = { left: 0, carry: 0, runs: 0, idleDays: 0 };
  let introDone = false;
  const count = (src: string) => (out.bySrc[src] = (out.bySrc[src] ?? 0) + 1);
  const did = (x: Guide) => {
    moves.push(`${x.src}:${x.label}`);
    count(x.src);
  };
  /** 直す案の確かめ：その町の最初の締めの前でも、地図の印を出す（印の中身は同じ marksOf） */
  const marksNow = (): MapMark[] => {
    if (!o.plus || s.reports.length) return marksOf(s);
    const keep = s.reports;
    s.reports = [{} as Report];
    try {
      return marksOf(s);
    } finally {
      s.reports = keep;
    }
  };
  /** 直す案の確かめ：空いた作業台に、手の空いた人を置く */
  const benchGuide = (): Guide | null => {
    const free = s.slots.findIndex((sl) => sl.worker == null);
    const st = s.staff.filter((x) => x.task == null && !x.resting).sort((a, b) => aptitude(b.stats, 'craft') - aptitude(a.stats, 'craft'))[0];
    return free >= 0 && st ? g('mark', '印（案）:空いた作業台に職人を置く', 0, 0, () => putPerson(s, { hero: st.hero, hire: false }, 'craft', free)) : null;
  };
  /** 案内を 1 つ試す：打てたら true。打てない理由は notes に */
  const tryGuide = (x: Guide | null): boolean => {
    if (!x) return false;
    if (!x.run) {
      notes.push(`案内が画面を開くだけ：${x.label}`);
      count('open-only');
      return false;
    }
    if (!afford(s, x)) {
      notes.push(`足りない：${x.label}（${x.cost ? `${x.cost} G` : ''}${x.rp ? `${x.rp} RP` : ''}）`);
      waited = true;
      return false;
    }
    const e = x.run();
    if (e != null) {
      notes.push(`打てない（${e}）：${x.label}`);
      return false;
    }
    did(x);
    // 束 Q（W3H の 2 回目）：お店を建てた手のすぐあとの「店員を雇う」は、建てる手と合わせて 1 手に数える（建てて働かせるまでが 1 つの手）。
    // 月の手の数（n）は呼んだ側が建てる手の 1 つだけ数える
    if (/build:(general_store|import|boutique|department)/.test(x.label)) {
      const h = planAll(s).find((y) => y.id === 'hire:shop');
      const hg = h ? fromPlan(s, h) : null;
      if (hg?.run && afford(s, hg) && hg.run() == null) {
        moves.push(`${hg.src}:${hg.label}（建てる手と 1 手）`);
        count('clerk');
      }
    }
    return true;
  };
  const onDay = (d: DayResult) => {
    if (d.hr?.quit.length) out.quit += d.hr.quit.length;
    out.minMoney = Math.min(out.minMoney, s.money);
    if (d.report) pending = d.report;
  };
  const closeMonth = () => {
    if (!pending) return;
    const r = pending;
    pending = null;
    const rec = monthRec(s, r, moves, shown, notes, best);
    rec.waited = waited || (!moves.some((x) => !x.startsWith('card:')) && kind === 'guided');
    out.months.push(rec);
    o.onMonth?.(s);
    if (s.money < 0) out.redMonths++;
    if (r.rank === 1 && r.revenue > 0 && town.first == null) town.first = r.month;
    if (s.cleared && town.clearedDay == null) {
      town.clearedDay = s.day;
      town.months = r.month;
    }
    moves = [];
    notes = [];
    waited = false;
    D.runs = 0;
  };

  // ---- チュートリアル
  const te = o.start ? null : playTutorial(s, onDay);
  if (te) {
    out.stop = `チュートリアルで止まった（${te}）`;
    out.ms = performance.now() - t0;
    return out;
  }
  moves.push('tut:チュートリアル（工房・センス・素材 1 ロット・よろず屋・店員・運搬係・発掘の下見 → 2 か月目に人材の募集・調達係）');

  let brain: 'idle' | 'guided' = kind;
  const setupTown = () => !s.reports.length;

  for (let guard = 0; guard < 30 * 1300; guard++) {
    const monthEnd = pending as Report | null;
    if (monthEnd) {
      if (o.noCopy || o.copyCap != null) dropCopies(s, o.noCopy ? 0 : o.copyCap);
      // 月の締め（月末ポーズ）：まず記録、そのあと今月の手
      shown = brain === 'guided' ? (fixOf(s)?.label ?? '') : '';
      closeMonth();
      if (brain === 'idle' && o.wake != null && out.months.length >= o.wake) {
        brain = 'guided';
        notes.push('ここから案内に従う');
      }
      if (town.clearedDay == null && monthEnd.month >= cap) {
        o.dbg?.(s);
        out.stop = `${town.id} で ${cap} か月たっても制覇できない`;
        break;
      }
    }
    // ---- 出てきた窓
    answerCards(s, brain === 'guided' ? 'rec' : 'light', (x) => moves.push(x));
    if (boardDue(s)) boardAuto(s);

    if (brain === 'guided') {
      // 資金が少ない会話（10,000 G 以下・1 回だけ）：手の空いた人を他店でバイトに
      if (!s.flags.side && s.money <= SIDE.rescue && myWorkshop(s)) {
        s.flags.side = true;
        const st = s.staff.find((x) => x.task == null && !x.resting);
        if (st && !o.noSide && assign(s, st.hero, 'side', s.rivals[0].id) == null) {
          moves.push('mine:他店でバイト');
          count('mine');
          out.side++;
        } else notes.push('資金が少ない会話：バイトに出せる手の空いた人がいない');
      }
      // バイトから戻す：資金が戻ったら（会話は 1 回だけなので、戻す判断は自分で）
      if (s.money > SIDE.rescue * 2) for (const st of s.staff.filter((x) => x.task === 'side')) assign(s, st.hero, null);
      // 立て直しの札（R2-04。資金が 0 未満の月に 1 回。手の数に入れない：会話のボタンと同じ）
      if (monthEnd && s.flags.side && !o.noRescue)
        for (const x of followRescue(s)) {
          moves.push(x);
          count('rescue');
        }
      for (const tier of ringsDue(s)) openRing(s, tier);
      // 依頼：受ける・受け取る（費用なし。手の数に入れない）
      for (const m of MISSIONS) if (s.missions[m.id] === 'done' && claim(s, m.id) == null) moves.push(`mission:受け取る(${m.id})`);
      for (const m of offeredMissions(s)) if (accept(s, m.id) == null) moves.push(`mission:受ける(${m.id})`);

      const cap2 = o.perMonth ?? 2;
      /** 行の手を 1 つ打つ（「掘る」は月が進んでいるあいだだけ）。打てたら true */
      const lineMove = (): boolean => {
        const st = nextStep(s);
        const go = st?.go;
        if (!st || !go) return false;
        shown = st.title;
        if (go.k === 'move') return go.move.id !== 'dig' && tryGuide(fromPlan(s, go.move));
        if (go.k === 'chief') return presentLock(s) === null && typeof present(s) !== 'string' && (moves.push('line:研究成果を発表'), count('line'), true);
        if (go.k === 'rescue') {
          const xs = followRescue(s);
          for (const x of xs) moves.push(x);
          return xs.length > 0;
        }
        return false;
      };
      if (o.line) {
        if (setupTown()) lineMove();
        else if (monthEnd) {
          // 計画中（月末ポーズ）と同じ目で行を読む：画面では「N 月に進む」を押すまで時間が止まり、行は計画の手を出す（「掘る」は月が始まってから）
          let n = 0;
          const keep = s.monthPause;
          s.monthPause = true;
          try {
            while (n < cap2 && lineMove()) n++;
          } finally {
            s.monthPause = keep;
          }
          if (n === 0) waited = true;
        } else if (!s.digRun) {
          // 月が進んでいるあいだ：行が「掘る」なら掘る（15 秒）。「発表する」なら発表する
          const st = nextStep(s);
          const go = st?.go;
          if (go?.k === 'move' && go.move.id === 'dig' && D.runs < 2) {
            const k = digSiteOf(s);
            if (k != null && typeof startRun(s, k) !== 'string') {
              D.left = runDaysOf(s);
              D.runs++;
              D.carry = 0;
              moves.push('dig:発掘 15 秒（行）');
              count('dig');
            }
          } else if (go?.k === 'chief' || (go?.k === 'move' && go.move.stage === 'goal')) {
            // 「発表する」と、発表への手（次の荒れ地の発掘許可・深い層のパネル）は、月が進んでいるあいだに行に出たら、そのとおりにする
            //（人が押す通しと同じ従い方。束 Q・通しの確かめ 2 回目）
            lineMove();
          }
        }
      } else if (setupTown()) {
        // 立ち上げ（その町の最初の締めの前）：上の帯の札を 1 日 1 手（工房 → お店 → 止まっている段の改善案）
        // （打ち手の層の先頭が「建てる」「止まり」「手空きの人を置く」のあいだ。細い段を太くする手は、月の締めの 1 手で）
        const head = planAll(s).find((x) => x.id !== 'dig');
        const fx = head && (head.src === 'setup' || head.src === 'stall') ? fromPlan(s, head) : null;
        if (fx && (fx.run == null || afford(s, fx))) tryGuide(fx);
        if (o.plus && myWorkshop(s) && myShops(s).length) {
          const mk = marksNow().find((x) => x.pri >= 76);
          if (mk) tryGuide(fromMark(s, mk));
          else tryGuide(benchGuide());
        }
        // 2 つ目からの町：到着の案内の「市場データを開く」→ おすすめの商品の準備（工房ができたら 1 回）
        if (town.id !== 'c1' && !introDone && myWorkshop(s)) {
          introDone = true;
          tryGuide(marketGuide(s));
        }
      } else if (monthEnd) {
        let n = 0;
        if (o.plus) {
          // 直す案の確かめ：流れが止まっている印（倉庫・人・作る物）を先に、次に空いた作業台
          const mk = marksOf(s).find((x) => x.pri >= 62 && x.kind !== 'tired' && x.kind !== 'sell');
          if (mk && tryGuide(fromMark(s, mk))) n++;
          else if (tryGuide(benchGuide())) n++;
        }
        // ① いちばんの改善案（月次報告の 1 行・上の帯の札 → SCM）
        const fx = fixOf(s);
        if (n < cap2 && tryGuide(fx)) n++;
        // いちばんの改善案が「作り手のいない商品を並べる」（工房を開くだけ）のとき：工房で作れない理由（技・素材）を見て、市場データの準備の手を自分で探す
        else if (n < cap2 && fx && !fx.run && /^販売:(shelf|goods)/.test(fx.label) && tryGuide(marketGuide(s, 'implicit'))) n++;
        // ② 地図の印（強い順。打てる手のある最初の 1 つ）
        for (const mk of marksOf(s)) {
          if (n >= cap2) break;
          if (tryGuide(fromMark(s, mk))) n++;
        }
        // ③ 💡 のパネル（同じ困りごとが 2 か月）・依頼が名指しする手
        for (const id of tipPanels(s)) {
          if (n >= cap2) break;
          if (tryGuide({ ...skillGuide(s, 'tip', id), label: `💡 パネル「${SKILL[id]?.name ?? id}」` })) n++;
        }
        for (const x of missionGuides(s)) {
          if (n >= cap2) break;
          if (tryGuide(x)) n++;
        }
        // 束 Q（W3G）：Rare からは地図の印が無い（提案のカードに替わる）。月の 2 手目は、案内の「ほかの手」（打ち手の層の 2 番目から）
        // （前は Rare の町で月 1 手になり、お店 1 軒 = 建てる＋店員の 2 か月で、案内に従う人が 1 位の他社に追いつけなかった）
        if (n < cap2 && propsOpen(s)) {
          for (const m of planAll(s).filter((x) => x.id !== 'dig' && x.id !== 'present' && !x.block && !(x.thin && x.src !== 'setup' && x.src !== 'stall'))) {
            if (n >= cap2) break;
            if (tryGuide(fromPlan(s, m))) n++;
          }
        }
        if (n === 0) waited = true;
      } else if (s.day % 15 === 7) {
        // 月の途中：流れが止まっている印（人がいない・作る物が無い・素材切れ）だけは、見つけたら押す（1 つ）
        const urgent = marksOf(s).find((mk) => mk.pri >= 76);
        if (urgent) tryGuide(fromMark(s, urgent));
      }

      // ---- 発掘：出会い（最初の締めのあと、操作の無い 5 日）→ 1 か所目の許可 → 月 1 回・15 秒
      if (!s.flags.digMeet && s.reports.length >= 1 && s.dig && D.idleDays >= MEET_IDLE_DAYS) {
        s.flags.digMeet = 'done';
        grantFirst(s);
        moves.push('mine:発掘との出会い（1 か所目の許可）');
        count('mine');
      }
      if (!o.line && s.flags.digMeet && s.dig && !clearGoal(s).present) {
        // お題がそろったら町の長に発表
        if (presentLock(s) === null && typeof present(s) !== 'string') {
          moves.push('mine:研究成果を発表');
          count('mine');
        }
        // 画面の「いちばんの案」が「〇〇を掘る」（1 位を 2 か月守って発表がまだ）の月は、その案のとおりにもう 1 回掘る
        // （束 Q：画面は「月に 1 回の発掘」も先頭に出すようになった。もう 1 回掘るのは、前と同じく 1 位を 2 か月守っている月だけ）
        const digs = (o.digs ?? 1) + ((o.digs ?? 1) > 0 && clearWaiting(s) && planAll(s)[0]?.id === 'dig' ? 1 : 0);
        if (!s.digRun && D.runs < digs && !setupTown()) {
          let k = digSiteOf(s);
          // 画面の案内（発表への手：深い層の許可のパネル・次の荒れ地の発掘許可）に従う（パネルは続けて 3 枚まで）
          // 束 Q（W3B）：お題の眠る荒れ地の許可の手が出ていれば、それも（いまの荒れ地にお題が無いとき）
          for (let n = 0; n < 3 && (k == null || topicSiteToOpen(s) != null); n++) {
            const gm = goalMoves(s, false).find((x) => x.plan && !x.block);
            if (!gm || !runMove(s, gm).ok) break;
            moves.push(`fix:${gm.src}:${gm.id}`);
            count('fix');
            k = digSiteOf(s);
          }
          if (k == null && !o.strict) {
            // 案内に無い手：掘れる荒れ地が無い → 深い層の許可（発掘画面の一言）か、次の荒れ地の発掘許可（荒れ地の吹き出し）
            const blocked = s.dig.sites.some((x, i) => x.permit && !x.done && !siteDiggable(s, i));
            const deep = ['dig_ext', 'dig_lamp', 'dig_deep'].find((id) => lvOf(s, id) === 0);
            if (blocked && deep && SKILL[deep] && skillLock(s, SKILL[deep]) === null && learn(s, deep) == null) {
              moves.push(`implicit:深い層の許可へ（${deep}）`);
              count('implicit');
            } else {
              const cand = s.dig.sites.map((x, i) => ({ x, i })).filter(({ x }) => !x.permit);
              const pick = cand.find(({ i }) => siteTopic(s, i) === 'hidden') ?? cand[0];
              if (pick && s.money >= permitFee(s) && typeof applyPermit(s, pick.i) !== 'string') {
                moves.push('implicit:次の荒れ地の発掘許可');
                count('implicit');
              } else if (pick) notes.push('発掘：次の荒れ地の許可のお金が足りない');
            }
            k = digSiteOf(s);
          }
          if (k == null) {
            if (D.runs === 0 && s.day % 30 === 3) notes.push(o.strict ? '発掘：掘れる荒れ地が無い（次の許可・深い層の案内が画面に無い）' : '発掘：掘れる荒れ地が無い');
          } else if (typeof startRun(s, k) !== 'string') {
            D.left = runDaysOf(s);
            D.runs++;
            D.carry = 0;
            moves.push('dig:発掘 15 秒');
            count('dig');
          }
        }
      }
      if (s.digRun) {
        D.carry += (sessionSec(s) * DIG_BALANCE.simTapsPerSec) / runDaysOf(s);
        let n = Math.floor(D.carry);
        D.carry -= n;
        while (n-- > 0 && s.digRun) {
          const tg = sweepTarget(s, 0);
          if (!tg || typeof dig(s, tg[0], tg[1]) === 'string') break;
        }
      }

      // ---- 制覇したら次の町へ（関所 → 出店許可。工房とお店を建てるお金は残す）
      const next = route[at + 1];
      if (s.cleared && town.clearedDay != null && next) {
        const up = s.land ? rankUpTier(s, next) : null;
        const fee = s.land ? moveFee(s, next) : sectorDef(next).fee;
        const start = up ? 0 : P1B.workshop.cost + P1B.general_store.cost + 3000;
        const letter = sectorDef(next).tier === 'C' || hasLetter(s, sectorDef(next).tier);
        if (!letter) {
          if (monthEnd) notes.push('次の町へ：調査依頼状がまだ');
        } else if (!s.land && s.money >= gateToll(s) + fee + start) {
          if (openGate(s)) {
            moves.push('mine:関所を開ける');
            count('mine');
          }
        }
        if (letter && s.land && s.money >= moveFee(s, next) + start) {
          if (s.digRun) endRun(s);
          // ランクアップの進出の前：お金は徴収されるので、研究への寄付（確認の窓のマインちゃんの一言）
          if (up) for (let k = 0; k < 40 && donateLock(s) === null; k++) if (typeof donate(s) === 'string') break;
          const mgr = s.staff.filter((x) => x.task !== 'manager' && x.task !== 'train' && x.task !== 'lead').sort((a, b) => managerApt(b.stats) - managerApt(a.stats))[0];
          const e = moveTo(s, next, mgr?.hero ?? null);
          if (e) {
            out.stop = `${next} へ移れない（${e}）`;
            break;
          }
          closeMonth();
          town.left = s.day;
          at++;
          town = { id: next, arrived: s.day, months: null, first: null, clearedDay: null, left: null };
          out.towns.push(town);
          best = newBest();
          introDone = false;
          moves.push(`mine:${next} へ進出`);
          count('mine');
          D.left = 0;
          D.runs = 0;
          D.idleDays = 0;
        }
      } else if (s.cleared && town.clearedDay != null && !next) {
        out.done = true;
        break;
      }
    } else if (s.cleared && town.clearedDay != null) {
      // idle が何もしないまま制覇した（まず起きない）
      out.done = true;
      break;
    }

    // ---- 1 日
    o.trace?.(s, moves);
    const d = step(s);
    onDay(d);
    D.idleDays = brain === 'guided' && !d.report ? D.idleDays + 1 : 0;
    if (s.digRun) {
      D.left -= 1;
      if (D.left <= 0 || s.dig?.sites[s.digRun.site]?.done) endRun(s);
    }
    // 何もしない人：資金が尽きて 12 か月たったら打ち切る（戻らない）
    if (brain === 'idle' && o.wake == null && out.months.length >= (o.monthCap ?? 36)) {
      out.stop = `${out.months.length} か月、何もしなかった`;
      break;
    }
  }
  if (pending) closeMonth();
  if (!out.done && !out.stop) out.stop = '日数の上限';
  if (out.done) out.stop = '完走';
  town.left ??= s.day;
  out.days = s.day;
  out.side += 0;
  out.ms = performance.now() - t0;
  return out;
}

// ---------------------------------------------------------------- clumsy：通常の方針から手を抜く（sim.ts の runOnce のつなぎ口）

/** 成長の手（投資・建築・研究・宣伝・開発）。運営の手（人の割り当て・素材・棚・作る物）は入れない */
const GROWTH = new Set(['skill', 'invest', 'build', 'dev', 'ad', 'factory', 'feed', 'trade', 'mark', 'approve', 'vacant', 'lead']);
export const CLUMSY: Record<string, { name: string; note: string }> = {
  lazy50: { name: '月の半分は手を打たない', note: '2 か月に 1 回（シードで決まる月）は、投資・建築・研究・宣伝の手を全部見送る' },
  nohire: { name: '人を雇わない', note: 'チュートリアルの調達係のあとは誰も雇わない（配置は今いる人で）' },
  noskill: { name: 'パネルを取らない', note: '人材の募集のほかは、スキルツリーのパネルを 1 枚も取らない（設備投資・お店は打つ）' },
  noinvest: { name: '設備投資をしない', note: '作業台・棚・荷車などの設備投資を打たない（パネル・お店は打つ）' },
  noshop: { name: 'お店を増やさない', note: '2 軒目からのお店を建てない' },
  nostore: { name: '倉庫を建てない', note: '倉庫・物流拠点を建てない（置き場所は工房の物置だけ）' },
  dig1: { name: '発掘は月 1 回', note: '発掘作業はひと月に 1 回まで（発表待ちのあいだも増やさない）' },
  dig0: { name: '発掘をしない', note: '発掘作業をまったくしない（制覇の 2 つ目の条件＝研究成果の発表に届かない）' },
  waste: { name: '宣伝にお金を使う', note: '月の締めに、払える中でいちばん高い宣伝を先に打つ（見込みは見ない）。残りで通常の手' },
};
export type ClumsyId = keyof typeof CLUMSY;

/** 乱数（シードと月から 0〜1。同じシードなら同じ月を見送る） */
const coin = (seed: number, n: number) => {
  let x = (seed * 2654435761 + n * 40503 + 12345) >>> 0;
  x ^= x << 13;
  x >>>= 0;
  x ^= x >>> 17;
  x ^= x << 5;
  x >>>= 0;
  return x / 4294967296;
};

/** 通常（と、その変種）を回して、同じ形の記録にする。variant：null は通常そのまま・'real' はチュートリアルの段を終えた状態で */
export function runNormal(variant: ClumsyId | 'real' | null, seed: number, o: WeakOpts = {}): WeakRun {
  const t0 = performance.now();
  const kind = variant == null ? 'normal' : variant === 'real' ? 'normal-real' : `clumsy:${variant}`;
  const out = newRun(kind, seed);
  const route = (o.route ?? routeOf('normal')).slice(0, o.towns ?? 99);
  let best = newBest();
  let moves: string[] = [];
  let months = 0;
  let cur = '';
  let town: WeakTown | null = null;
  const real = variant !== null;
  const wrap = (a: Action): Action => ({ ...a, run: () => { const r = a.run(); if (r === null || r === true || (typeof r === 'object' && r !== undefined)) moves.push(a.kind); return r; } });
  const opts: RunOpts = {
    route,
    monthCap: o.monthCap,
    onDay: (s, _sector, d) => {
      if (d.hr?.quit.length) out.quit += d.hr.quit.length;
      out.minMoney = Math.min(out.minMoney, s.money);
    },
    onMonth: (s, sector, month) => {
      if (o.noCopy || o.copyCap != null) dropCopies(s, o.noCopy ? 0 : o.copyCap);
      // 変種は、実際のゲームと同じく見習い期間を終えた状態で回す（棚は製造に合わせて自動で並ぶ・地図の印が出る）
      if (real && typeof s.tut === 'number' && s.tut < 99) s.tut = 99;
      // 変種（通常から手を抜いた人）も、実際のゲームと同じく立て直しの札に従う（R2-04）
      if (variant !== null && variant !== 'real' && !o.noRescue) moves.push(...followRescue(s));
      if (sector !== cur) {
        cur = sector;
        best = newBest();
        town = { id: sector, arrived: s.day - 30 * month, months: null, first: null, clearedDay: null, left: null };
        out.towns.push(town);
      }
      const r = s.reports[s.reports.length - 1];
      const kinds: Record<string, number> = {};
      for (const k of moves) kinds[k] = (kinds[k] ?? 0) + 1;
      const rec = monthRec(s, r, Object.entries(kinds).map(([k, n]) => (n > 1 ? `${k}×${n}` : k)), '', [], best);
      rec.waited = !moves.some((k) => GROWTH.has(k));
      out.months.push(rec);
      if (s.money < 0) out.redMonths++;
      if (r.rank === 1 && r.revenue > 0 && town && town.first == null) town.first = r.month;
      if (s.cleared && town && town.clearedDay == null) {
        town.clearedDay = s.day;
        town.months = r.month;
      }
      moves = [];
      months++;
    },
    acts: (acts, s, atPause) => {
      let xs = acts;
      if (variant === 'lazy50' && coin(seed, months) < 0.5) xs = xs.filter((a) => !GROWTH.has(a.kind) || (a.kind === 'build' && (!myWorkshop(s) || !s.buildings.some((b) => b.owner === 'me' && P1B[b.id]?.kind === 'shop'))));
      if (variant === 'nohire') xs = xs.filter((a) => a.kind !== 'hire' || s.staff.length < 4);
      if (variant === 'noskill') xs = xs.filter((a) => a.kind !== 'skill' || !has(s, 'hire'));
      if (variant === 'noinvest') xs = xs.filter((a) => a.kind !== 'invest' && a.kind !== 'factory' && a.kind !== 'mark');
      const isShop = (a: Action) => a.kind === 'build' && P1B[a.what ?? '']?.kind === 'shop';
      if (variant === 'noshop') xs = xs.filter((a) => !isShop(a) || !s.buildings.some((b) => b.owner === 'me' && P1B[b.id]?.kind === 'shop'));
      if (variant === 'nostore') xs = xs.filter((a) => a.kind !== 'build' || (a.what !== 'warehouse' && a.what !== 'logistics'));
      if (variant === 'waste' && atPause && myShops(s).length) {
        const ad = ADS.filter((a) => (s.ads[a.id] ?? 0) <= 0 && adCost(s, a.id) <= s.money - 3000).sort((a, b) => adCost(s, b.id) - adCost(s, a.id))[0];
        if (ad) xs = [{ kind: 'ad', run: () => runAd(s, ad.id) }, ...xs];
      }
      return xs.map(wrap);
    },
    ...(variant === 'dig1' ? { dig: { perMonth: 1, pending: 0, cap: 1 } } : {}),
    ...(variant === 'dig0' ? { dig: { perMonth: 0, pending: 0, cap: 0 } } : {}),
  };
  const r: RunResult = runOnce('normal', seed, opts);
  out.done = r.done;
  out.stop = r.done ? '完走' : (r.stop ?? '');
  out.days = r.days;
  out.bySrc = { ...r.actions };
  out.side = r.actions.side ?? 0;
  r.sectors.forEach((x, k) => {
    if (out.towns[k]) out.towns[k].left = x.left;
  });
  out.ms = performance.now() - t0;
  return out;
}

// ---------------------------------------------------------------- 遊び方の名前から回す

export type WeakKind = 'idle' | 'idle-wake' | 'guided' | 'guided-line' | 'guided-strict' | 'guided-nodig' | 'guided1' | 'guided-plus' | 'guided1-plus' | 'normal' | 'normal-real' | `clumsy:${string}`;
export const WEAK_NAME: Record<string, string> = {
  idle: '何もしない（月を進めるだけ）',
  'idle-wake': '12 か月何もしない → 案内に従う',
  guided: '案内に従う（月 2 手・発掘 月 1 回）',
  guided1: '案内に従う（月 1 手・発掘 月 1 回）',
  'guided-line': '「次の一手」の行だけに従う（月 2 手・行が「掘る」「発表する」と言ったときだけ）',
  'guided-strict': '案内に従う（案内に無い手は打たない）',
  'guided-nodig': '案内に従う（発掘はしない）',
  'guided-plus': '案内に従う（直す案の確かめ：止まりの印を先に・立ち上げから印・空いた作業台）',
  'guided1-plus': '案内に従う（月 1 手。直す案の確かめ）',
  normal: '通常（基準。sim.ts のまま）',
  'normal-real': '通常（見習い期間を終えた状態）',
};
export const weakName = (k: string): string => (/\+copy\d+$/.test(k) ? `${weakName(k.replace(/\+copy\d+$/, ''))}［他社 1 社の追随は ${k.match(/\+copy(\d+)$/)![1]} 品まで］` : k.endsWith('+nocopy') ? `${weakName(k.slice(0, -7))}［他社の追随なし］` : (WEAK_NAME[k] ?? (k.startsWith('clumsy:') ? `通常から：${CLUMSY[k.slice(7)]?.name ?? k}` : k)));

export function runKind(kind: WeakKind, seed: number, o: WeakOpts = {}): WeakRun {
  let r: WeakRun;
  if (kind === 'idle') r = runWeak('idle', seed, { ...o, towns: 1 });
  else if (kind === 'idle-wake') r = runWeak('idle', seed, { ...o, wake: 12 });
  else if (kind === 'guided') r = runWeak('guided', seed, o);
  else if (kind === 'guided1') r = runWeak('guided', seed, { ...o, perMonth: 1 });
  else if (kind === 'guided-line') r = runWeak('guided', seed, { ...o, line: true });
  else if (kind === 'guided-plus') r = runWeak('guided', seed, { ...o, plus: true });
  else if (kind === 'guided1-plus') r = runWeak('guided', seed, { ...o, plus: true, perMonth: 1 });
  else if (kind === 'guided-strict') r = runWeak('guided', seed, { ...o, strict: true });
  else if (kind === 'guided-nodig') r = runWeak('guided', seed, { ...o, digs: 0 });
  else if (kind === 'normal') r = runNormal(null, seed, o);
  else if (kind === 'normal-real') r = runNormal('real', seed, o);
  else r = runNormal(kind.slice(7) as ClumsyId, seed, o);
  r.kind = o.noCopy ? `${kind}+nocopy` : o.copyCap != null ? `${kind}+copy${o.copyCap}` : kind;
  return r;
}

// ---------------------------------------------------------------- まとめ（表）

/** 何も進まない月の、いちばん長い連続 */
export const longestStagnant = (xs: WeakMonth[]) => {
  let best = 0;
  let cur = 0;
  let sector = '';
  for (const x of xs) {
    if (x.sector !== sector) {
      sector = x.sector;
      cur = 0;
    }
    cur = x.stagnant ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return best;
};
const kG = (v: number) => `${Math.round(v / 1000).toLocaleString('en-US')}k`;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const span = (xs: (number | null)[], f = (v: number) => String(v)) => {
  const ok = xs.filter((v): v is number => v != null);
  const miss = xs.length - ok.length;
  if (!ok.length) return `できず（${xs.length}/${xs.length}）`;
  const a = Math.min(...ok);
  const b = Math.max(...ok);
  return `${a === b ? f(a) : `${f(a)}〜${f(b)}`}${miss ? `（できず ${miss}/${xs.length}）` : ''}`;
};

/** 遊び方ごとの結果の表（最初の町）と、町ごとの表 */
export function weakTables(runs: WeakRun[]): string {
  const kinds = [...new Set(runs.map((r) => r.kind))];
  const out: string[] = [];
  out.push('| 遊び方 | シード | 最初の町（タオックス）の制覇までの月数 | 初の 1 位 | 資金がマイナスの月 | いちばん低い資金 | 何も進まない月の最長の連続 | 手を打てなかった月の割合 | 辞めた人 | 終わり方 |');
  out.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const k of kinds) {
    const rs = runs.filter((r) => r.kind === k);
    const c1 = rs.map((r) => r.towns[0]);
    const ms = (r: WeakRun) => r.months.filter((x) => x.sector === 'c1');
    out.push(
      `| ${weakName(k)} | ${rs.map((r) => r.seed).join('・')} | ${span(c1.map((t) => t?.months ?? null))} | ${span(c1.map((t) => t?.first ?? null))} | ${span(rs.map((r) => r.redMonths))}（最長の連続 ${span(rs.map((r) => longestRed(r.months)))}） | ${span(rs.map((r) => Math.round(r.minMoney)), kG)} | ${span(rs.map((r) => longestStagnant(ms(r))))} | ${Math.round(avg(rs.map((r) => (ms(r).length ? ms(r).filter((x) => x.waited).length / ms(r).length : 0))) * 100)}% | ${span(rs.map((r) => r.quit))} | ${[...new Set(rs.map((r) => r.stop))].join(' / ')} |`,
    );
  }
  // 町ごと（2 つ目からの町まで回した遊び方だけ）
  const multi = kinds.filter((k) => runs.some((r) => r.kind === k && r.towns.length > 1));
  if (multi.length) {
    out.push('', '| 遊び方 | 町 | 制覇までの月数 | 初の 1 位 | 着いてから離れるまでの月数 | 何も進まない月の最長の連続 | 制覇できた |', '|---|---|---|---|---|---|---|');
    for (const k of multi) {
      const rs = runs.filter((r) => r.kind === k);
      const ids = [...new Set(rs.flatMap((r) => r.towns.map((t) => t.id)))];
      for (const id of ids) {
        const ts = rs.map((r) => r.towns.find((t) => t.id === id)).filter((t): t is WeakTown => !!t);
        const stay = ts.map((t) => (t.left != null ? Math.round((t.left - t.arrived) / 30) : null));
        const stag = rs.filter((r) => r.towns.some((t) => t.id === id)).map((r) => longestStagnant(r.months.filter((x) => x.sector === id)));
        out.push(`| ${weakName(k)} | ${sectorDef(id).name}（${id}） | ${span(ts.map((t) => t.months))} | ${span(ts.map((t) => t.first))} | ${span(stay)} | ${span(stag)} | ${ts.filter((t) => t.months != null).length}/${rs.length} |`);
      }
    }
  }
  return out.join('\n');
}

/** 月ごとの記録（1 回ぶん。所見に貼る・読む） */
export function monthLog(r: WeakRun, max = 400): string {
  const out: string[] = [`#### ${weakName(r.kind)}・シード ${r.seed}（${r.stop}・${r.days} 日）`, '', '| 町 | 月 | 順位 | 売上 | 1 位の他社 | 資金 | 利益 | 詰まり | 1 位の続き | お題 | 人（手空き） | 店・台 | 打った手 | 画面の「いちばんの改善案」 | 気づき |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const x of r.months.slice(0, max)) {
    out.push(`| ${x.sector} | ${x.m} | ${x.rank}${x.cleared ? ' 👑' : ''} | ${kG(x.rev)} | ${kG(x.top)} | ${kG(x.money)} | ${kG(x.profit)} | ${x.jam}${x.stall ? `（止:${x.stall}）` : ''} | ${x.streak} | ${x.topics[0]}/${x.topics[1]}${x.presented ? '✔' : ''} | ${x.staff}（${x.idle}） | ${x.shops}・${x.benches} | ${x.moves.join(' ／ ') || '—'}${x.stagnant ? ' 〔進まず〕' : ''} | ${x.shown || '—'} | ${x.notes.join(' ／ ') || ''} |`);
  }
  if (r.months.length > max) out.push(`| … | （あと ${r.months.length - max} か月） | | | | | | | | | | | | | |`);
  return out.join('\n');
}

// ---------------------------------------------------------------- まとめて回す（GitHub Actions の Sim。ブランチ名に weak が入っているとき）

export interface WeakJob {
  kind: WeakKind;
  seed: number;
  towns: number;
  cap: number;
  /** 数字の案の確かめ：他社 1 社が真似できる商品の数の上限 */
  copyCap?: number;
}
const seq = (n: number) => Array.from({ length: n }, (_, k) => k + 1);
/**
 * まとめて回す中身：案内に従う人は通常の道順（8 町）を 9 シード、通常からの変種は 3 シード、
 * 最初の町で止まる遊び方（何もしない・発掘しない・倉庫を建てない…）は最初の町だけ
 */
export function weakPlan(ref = ''): WeakJob[] {
  const out: WeakJob[] = [];
  // ブランチ名に copy<N>：直す案の確かめ（他社 1 社の追随は N 品まで）。plus：案内の直す案の確かめ。どちらも、案内に従う人と通常を通しで
  const copy = /copy(\d+)/.exec(ref);
  const copyCap = copy ? Number(copy[1]) : undefined;
  const add = (kind: WeakKind, seeds: number[], towns: number, cap: number) => seeds.forEach((seed) => out.push({ kind, seed, towns, cap, ...(copyCap != null ? { copyCap } : {}) }));
  if (copyCap != null || /plus/.test(ref)) {
    add('guided', seq(9), 8, 36);
    add('guided-plus', seq(9), 8, 36);
    add('guided1-plus', seq(5), 8, 36);
    add('normal-real', seq(5), 8, 60);
    add('normal', seq(3), 8, 60);
    return out;
  }
  // 束 Q（W3G）：案内に従う人は都（10 町目）まで測る（前は Epic の 1 つ目まで：8 町）
  add('guided', seq(9), 10, 36);
  add('guided1', seq(5), 10, 36);
  add('normal-real', seq(5), 8, 60);
  add('normal', seq(3), 8, 60);
  for (const k of ['lazy50', 'nohire', 'noinvest', 'dig1', 'waste', 'noshop']) add(`clumsy:${k}`, seq(3), 8, 48);
  for (const k of ['nostore', 'noskill', 'dig0']) add(`clumsy:${k}`, seq(3), 1, 36);
  add('idle', seq(3), 1, 36);
  add('idle-wake', seq(5), 1, 48);
  add('guided-strict', seq(3), 1, 36);
  add('guided-nodig', seq(3), 1, 36);
  return out;
}
export const runJob = (j: WeakJob): WeakRun => runKind(j.kind, j.seed, { towns: j.towns, monthCap: j.cap, ...(j.copyCap != null ? { copyCap: j.copyCap } : {}) });

/** 1 位の他社の売上の伸び（その町の最初の月 → 最後の月。倍） */
const topGrowth = (ms: WeakMonth[]) => (ms.length > 1 && ms[0].top > 0 ? ms[ms.length - 1].top / ms[0].top : NaN);

export const WEAK_BEGIN = '<!-- island:weak:begin（下手な人の自動プレイ。scripts/island/weak.ts が書き換える。手で直さない） -->';
export const WEAK_END = '<!-- island:weak:end -->';
/** まとめの文（表・町ごとの表・1 位の他社の伸び・月ごとの記録の見本） */
export function weakDoc(runs: WeakRun[], logs: [string, number][] = [['guided', 1], ['guided', 3], ['idle', 1], ['clumsy:nostore', 1], ['guided+copy1', 1], ['guided-plus', 1], ['guided-plus+copy1', 1]]): string {
  const out: string[] = ['## 下手な人の自動プレイ（束 Q・担当 R2）', '', `回した数：${runs.length} 回・計測 ${(runs.reduce((a, r) => a + r.ms, 0) / 1000).toFixed(1)} 秒。遊び方の中身は scripts/island/weak.ts の頭。`, '', '### 表 W1：遊び方ごとの結果（最初の町）と、町ごとの結果', '', weakTables(runs), ''];
  out.push('### 表 W2：1 位の他社の売上の伸び（着いた月 → 離れた月・打ち切りの月。倍）と、いた月数', '', '| 遊び方 | 町 | シードごと（倍・月数） |', '|---|---|---|');
  for (const k of [...new Set(runs.map((r) => r.kind))]) {
    const rs = runs.filter((r) => r.kind === k);
    for (const id of [...new Set(rs.flatMap((r) => r.towns.map((t) => t.id)))]) {
      const cells = rs.map((r) => {
        const ms = r.months.filter((x) => x.sector === id);
        return ms.length ? `${topGrowth(ms).toFixed(2)} 倍・${ms.length} か月${ms[ms.length - 1].cleared ? '' : '（制覇できず）'}` : '—';
      });
      out.push(`| ${weakName(k)} | ${id} | ${cells.join(' ／ ')} |`);
    }
  }
  out.push('', '### 表 W3：案内に従う人の手の出どころ（シードの平均。回）', '', '| 遊び方 | いちばんの改善案 | 地図の印 | 💡 のパネル | 依頼の手 | マインちゃんの会話 | 発掘 | 案内に無い手 | 案内が画面を開くだけ |', '|---|---|---|---|---|---|---|---|---|');
  for (const k of [...new Set(runs.map((r) => r.kind))].filter((x) => x.startsWith('guided'))) {
    const rs = runs.filter((r) => r.kind === k);
    const m = (key: string) => (rs.reduce((a, r) => a + (r.bySrc[key] ?? 0), 0) / Math.max(1, rs.length)).toFixed(1);
    out.push(`| ${weakName(k)} | ${m('fix')} | ${m('mark')} | ${m('tip')} | ${m('mission')} | ${m('mine')} | ${m('dig')} | ${m('implicit')} | ${m('open-only')} |`);
  }
  out.push('', '### 月ごとの記録（見本）', '', '「打った手」はその月のあいだに打った手、「画面のいちばんの改善案」はその月の締めに出ていた案内（次の月の手になる）。', '');
  for (const [k, seed] of logs) {
    const r = runs.find((x) => x.kind === k && x.seed === seed);
    if (r) out.push(monthLog(r, 72), '');
  }
  return out.join('\n');
}
/** docs/ISLAND_BALANCE.md の末尾（印のあいだ）に書く */
export function writeWeakDoc(path: string, runs: WeakRun[], existing: string | null, write: (p: string, x: string) => void) {
  const body = `${WEAK_BEGIN}\n\n${weakDoc(runs)}\n${WEAK_END}`;
  const cur = existing ?? '';
  const a = cur.indexOf(WEAK_BEGIN);
  const b = cur.indexOf(WEAK_END);
  write(path, a >= 0 && b > a ? cur.slice(0, a) + body + cur.slice(b + WEAK_END.length) : `${cur.replace(/\n+$/, '')}\n\n${body}\n`);
}

// ---------------------------------------------------------------- 常設の物差し（束 Q・R2-12）：毎週の Sim に、案内に従う人と見習い明けの通常の列を足す

/** 資金がマイナスの月の、いちばん長い連続（どの町でも。町をまたいでも数える） */
export const longestRed = (xs: WeakMonth[]) => {
  let best = 0;
  let cur = 0;
  for (const x of xs) {
    cur = x.money < 0 ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return best;
};
/**
 * 毎週の Sim（いつもの 3 方針）といっしょに回す物差し：
 * - 案内に従う人（月 2 手・発掘 月 1 回）9 シード・最初の 3 町（1 町 36 か月で打ち切り）
 * - 通常の方針を、見習い期間を終えた状態（実際のゲームと同じ）で 9 シード・Epic の町まで
 * 以後の改修は、この表（docs/ISLAND_BALANCE.md の island:guide の印のあいだ）で前後を比べる
 */
export function guidePlan(): WeakJob[] {
  // 束 Q（所見 W5Q1-04）：「次の一手」の行だけに従う人も、毎週の物差しに（最初の町。行に出ない物は何もしない人が、制覇まで届くか）
  return [
    ...seq(9).map((seed): WeakJob => ({ kind: 'guided', seed, towns: 3, cap: 36 })),
    ...seq(5).map((seed): WeakJob => ({ kind: 'guided-line', seed, towns: 1, cap: 36 })),
    ...seq(9).map((seed): WeakJob => ({ kind: 'normal-real', seed, towns: 8, cap: 60 })),
  ];
}
export const GUIDE_BEGIN = '<!-- island:guide:begin（案内に従う人と見習い明けの通常。毎週の Sim が書き換える。手で直さない） -->';
export const GUIDE_END = '<!-- island:guide:end -->';
/** 物差しの表：遊び方 × 町ごとに、制覇の率・月数・初の 1 位・何も進まない月の最長・資金がマイナスの月 */
export function guideDoc(runs: WeakRun[]): string {
  const out: string[] = [
    '## 物差し：案内に従う人と、見習い明けの通常（束 Q・R2-12）',
    '',
    `回した数：${runs.length} 回・計測 ${(runs.reduce((a, r) => a + r.ms, 0) / 1000).toFixed(1)} 秒。遊び方は scripts/island/weak.ts（guidePlan）。月数はゲームの中の月。案内に従う人は 1 町 36 か月で打ち切り。`,
    '合格の線（R2-12）：案内に従う人が最初の 3 町を 9/9・各 15 か月以内。「次の一手」の行だけに従う人が最初の町を 5/5・15 か月以内。通常（見習い明け）は「通常」の表と月数がそろうこと。',
    '',
    '| 遊び方 | 町 | 制覇できた | 制覇までの月数 | 中央値 | 初の 1 位 | 何も進まない月の最長 | 資金がマイナスの月（最長の連続） |',
    '|---|---|---|---|---|---|---|---|',
  ];
  const med = (xs: number[]) => {
    if (!xs.length) return '—';
    const v = [...xs].sort((a, b) => a - b);
    const m = v.length >> 1;
    return String(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2);
  };
  for (const k of [...new Set(runs.map((r) => r.kind))]) {
    const rs = runs.filter((r) => r.kind === k);
    const ids = [...new Set(rs.flatMap((r) => r.towns.map((t) => t.id)))];
    for (const id of ids) {
      const ts = rs.map((r) => r.towns.find((t) => t.id === id) ?? null);
      const reached = ts.filter((t): t is WeakTown => !!t);
      const ms = rs.map((r) => r.months.filter((x) => x.sector === id)).filter((x) => x.length);
      const red = ms.map((x) => x.filter((m) => m.money < 0).length);
      out.push(
        `| ${weakName(k)} | ${sectorDef(id).name}（${id}） | ${reached.filter((t) => t.months != null).length}/${rs.length} | ${span(reached.map((t) => t.months))} | ${med(reached.flatMap((t) => (t.months != null ? [t.months] : [])))} | ${span(reached.map((t) => t.first))} | ${span(ms.map(longestStagnant))} | ${span(red)}（${span(ms.map(longestRed))}） |`,
      );
    }
  }
  return out.join('\n');
}
/** docs/ISLAND_BALANCE.md の、いつもの計測（island:sim:end）のすぐ後ろに書く（無ければ末尾） */
export function guideDocText(runs: WeakRun[], existing: string | null): string {
  const body = `${GUIDE_BEGIN}\n\n${guideDoc(runs)}\n\n${GUIDE_END}`;
  const cur = existing ?? '';
  const a = cur.indexOf(GUIDE_BEGIN);
  const b = cur.indexOf(GUIDE_END);
  if (a >= 0 && b > a) return cur.slice(0, a) + body + cur.slice(b + GUIDE_END.length);
  const SIM_END = '<!-- island:sim:end -->';
  const e = cur.indexOf(SIM_END);
  if (e >= 0) return `${cur.slice(0, e + SIM_END.length)}\n\n${body}${cur.slice(e + SIM_END.length)}`;
  return `${cur.replace(/\n+$/, '')}\n\n${body}\n`;
}
