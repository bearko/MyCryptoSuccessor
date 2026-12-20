/**
 * 束 Q（W4D）：終章「Successor」とエンディングの決まり（DOM なし・テストつき：tests/island-finale.test.ts）。
 * 場面の順・途中で閉じたときの続き・2 回目の短い版・話す人の選び方・机に出す手札・エンディングの数字。
 * 画面は uix/screens/finale.ts・ending.ts、本体の入口は p1/finaleui.ts、文は p1/scenes-fin.ts（場面の文）と p1/finalelines.ts（偉人の行）。
 *
 * - 進みは会社のもの：`s.finale?`（無くてよい項目。セーブの版は上げない）。場面が 1 つ終わるたびに「次の場面」を覚える。
 *   開き直したら、次の場面の頭から（F3 の途中で閉じたら F3 の頭から）。E4 が始まった時点でクリア（全部とばしても付く）。
 * - 遊び手の物は何も失わない（F6「町に預ける」は物語の上の出来事。資金・店・人・パネルはそのまま）。
 * - 会社にいない偉人の名前は出さない。偉人が 0〜2 人でも通る（足りない分は見習いの 3 人とマインちゃん）。
 */
import { t } from '../../i18n';
import { SECTORS, type Tier } from './data';
import { lessonTypeOf } from './lesson';
import { lessonHand, lessonTotal, longestWith, togetherOrder, type HandCard } from './lessonms';
import type { P1State } from './model';
import { baseId } from './voice';

// ---------------------------------------------------------------- 場面の順

/** 場面（F1〜F8・E1〜E4）。並びは変えない（セーブの part は、この並びの番号） */
export const PARTS = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'e1', 'e2', 'e3', 'e4'] as const;
export type PartId = (typeof PARTS)[number];
/** 2 回目（あゆみから見直す）の短い版で省く場面 */
export const SHORT_SKIP: readonly PartId[] = ['f2', 'f6'];
/** エンディングの頭（あゆみの「エンディング」から見直すとき） */
export const ENDING_FROM: PartId = 'e1';

/** 終章の進み（会社のもの） */
export interface FinaleState {
  /** 次に出す場面（PARTS の番号）。PARTS.length なら全部見た */
  part: number;
  /** F3 で机に置いた教え（手札の key。F4 の題・E3 の記録） */
  picks?: string[];
  /** クリアした（E4 まで来た） */
  done?: boolean;
  /** 始めた日・クリアした日（ゲームの通しの日） */
  day?: number;
  doneDay?: number;
}

/** 出す場面の並び（short：F2 と F6 を省く） */
export const partsOf = (short: boolean): PartId[] => PARTS.filter((p) => !short || !SHORT_SKIP.includes(p));
/** from から後の場面（from が短い版で省く場面なら、その次から） */
export function partsFrom(from: PartId, short: boolean): PartId[] {
  const k = PARTS.indexOf(from);
  return partsOf(short).filter((p) => PARTS.indexOf(p) >= k);
}

/** 終章を始める（まだなら進みを作る）。返り値：出す場面の並び（途中まで見ていれば、その続きから） */
export function finaleBegin(s: P1State): PartId[] {
  if (s.finale?.done) return partsOf(true);
  s.finale ??= { part: 0, day: s.day };
  return PARTS.slice(Math.min(s.finale.part, PARTS.length));
}
/** 続きから始めるか（始めたが、まだクリアしていない） */
export const finaleResumable = (s: Pick<P1State, 'finale'>) => !!s.finale && !s.finale.done && s.finale.part < PARTS.length;
/** 続きの場面（無ければ null） */
export const finaleResumeAt = (s: Pick<P1State, 'finale'>): PartId | null => (finaleResumable(s) ? PARTS[s.finale!.part] : null);
/**
 * 場面が 1 つ終わった（とばしても）：次の場面を覚える。読み返し（replay）のときは呼ばない。
 * 前へは戻さない（同じ場面を 2 回終えても、進みは変わらない）
 */
export function finalePassed(s: P1State, id: PartId) {
  const f = (s.finale ??= { part: 0, day: s.day });
  f.part = Math.max(f.part, PARTS.indexOf(id) + 1);
}
/** E4 が始まった：クリア（全部とばしても付く）。返り値：はじめてのクリアか */
export function finaleClear(s: P1State): boolean {
  const f = (s.finale ??= { part: 0, day: s.day });
  f.part = Math.max(f.part, PARTS.indexOf('e4'));
  if (f.done) return false;
  f.done = true;
  f.doneDay = s.day;
  return true;
}
/** クリアしたか（題の画面の「クリア済み」の印） */
export const finaleDone = (s: Pick<P1State, 'finale'>) => !!s.finale?.done;
/**
 * トロフィー「若き後継者」を終章へ移すときの条件（登録は物語の束 W4S の trophy.ts。ここは判定だけ）：
 * 終章をエンディングの E4 まで通した（とばしてもよい）
 */
export const heirTrophy = (s: Pick<P1State, 'finale'>) => finaleDone(s);

// ---------------------------------------------------------------- 人

/** 見習いの 3 人（ウォーリアー・タクティシャン・アーティスト） */
export const CREW = [10001, 10002, 10003] as const;
/** 都の長（ジョージ・ワシントンの影＝レプリカ）・役人（石田三成の影＝レプリカ） */
export const CAPITAL_CHIEF = 15004;
export const OFFICER = 12012;

/** いま会社にいるか（同じ人物のレプリカも同じ人） */
export function inCompany(s: Pick<P1State, 'staff'>, hero: number): boolean {
  const b = baseId(hero) ?? hero;
  return s.staff.some((x) => (baseId(x.hero) ?? x.hero) === b);
}
/** 偉人か（教えのある人。見習いは入らない） */
const isGreat = (h: number) => lessonTypeOf(h) != null;

/** F4 でハンコを押す人：いっしょに長く働いた偉人 5 人まで → 3 人に足りなければ見習いで補う。more：「ほか N 名」 */
export function stampers(s: P1State): { list: number[]; more: number } {
  const heroes = longestWith(s, 5);
  const all = togetherOrder(s).filter(isGreat).length;
  const list = [...heroes];
  for (const c of CREW) if (list.length < 3) list.push(c);
  return { list, more: Math.max(0, all - heroes.length) };
}
/** F5 で流儀をひと言ずつ言う 3 人（ハンコの人の頭から。見習いで補う） */
export const entrusters = (s: P1State): number[] => stampers(s).list.slice(0, 3);

// ---------------------------------------------------------------- 手札（F3 白紙の提案書）

/** 机に置く枚数 */
export const DESK_N = 3;
/** 手札の 1 枚：教え（hero・town）か、足りないときの見習いの流儀（crew） */
export interface FinCard extends Omit<HandCard, 'kind'> {
  kind: HandCard['kind'] | 'crew';
  /** 話す人が会社にいるか（偉人の教えで、いなければ、名前を出さずにマインちゃんか都の長が代わりに言う） */
  here: boolean;
}
/** 見習いの流儀（教えが 3 枚に足りないときだけ手札に入る。英語も同じ重み） */
export const CREW_WAY: Record<(typeof CREW)[number], { name: () => string; body: () => string }> = {
  10001: { name: () => t('まず手を動かす', 'Hands first'), body: () => t('考えるより先に、手を動かします。答えは手が知っています。', 'Move your hands before you overthink. Your hands know the answer.') },
  10002: { name: () => t('段取りが八分', 'Plan the order'), body: () => t('始める前に、順番を決めておく。段取りが八分と存じます。', 'Decide the order before you start. Good preparation is most of the work.') },
  10003: { name: () => t('作り方は手が覚える', 'Hands remember'), body: () => t('流されても、作り方は手が覚えているんですよねえ。', 'Even when it all washes away, your hands remember how to make it.') },
};
/**
 * F3 の手札：受け継いだ教え（偉人の教え＝受け取った順 → 町の教え＝読んだ順。lessonHand）。
 * 3 枚に足りなければ、見習いの流儀で補う（教えが 0 個でも 3 枚になる）。日本語の文は先に `await loadLessons()`
 */
export function finaleHand(s: P1State): FinCard[] {
  const hand: FinCard[] = lessonHand(s).map((c) => ({ ...c, here: c.kind === 'hero' ? c.who != null && inCompany(s, c.who) : true }));
  for (const who of CREW) {
    if (hand.length >= DESK_N) break;
    const w = CREW_WAY[who];
    hand.push({ kind: 'crew', key: `crew:${who}`, who, type: null, name: w.name(), body: w.body(), day: null, sec: null, here: true });
  }
  return hand;
}
/** 自動で置く 3 枚（とばしたとき）：型がばらけるように（lessonms の handPick と同じ考え）→ 足りなければ手札の頭から */
export function autoPicks(hand: FinCard[], n = DESK_N): string[] {
  const out: FinCard[] = [];
  const types = new Set<string | null>();
  for (const c of hand) if (out.length < n && c.kind === 'hero' && !types.has(c.type)) (out.push(c), types.add(c.type));
  for (const c of hand) if (out.length < n && !out.includes(c)) out.push(c);
  return out.map((c) => c.key);
}

/** F3 で 1 枚置いたとき、だれが言うか（self：その教えの主／mine：マインちゃん／chief：都の長） */
export type F3Voice = { kind: 'self'; who: number } | { kind: 'mine' } | { kind: 'chief'; who: number };
/** k：何枚目か（0 から）。代わりに言う人は、マインちゃんと都の長が交互 */
export function f3Voice(c: Pick<FinCard, 'kind' | 'who' | 'here'>, k: number): F3Voice {
  if ((c.kind === 'hero' || c.kind === 'crew') && c.who != null && c.here) return { kind: 'self', who: c.who };
  return k % 2 === 0 ? { kind: 'mine' } : { kind: 'chief', who: CAPITAL_CHIEF };
}
/** 揺れの段（3 → 0）：置いた枚数ぶん、しずまる */
export const quakeLevel = (placed: number) => Math.max(0, DESK_N - placed);

// ---------------------------------------------------------------- エンディングの数字

const TIER_ORDER: Tier[] = ['C', 'U', 'R', 'E', 'L'];
/** E1 のあゆみの 1 行：制覇した町（Common → Legendary の順）と、その町の暦で制覇した年月・預けた相手 */
export interface AyumiRow {
  sector: string;
  name: string;
  tier: Tier;
  /** その町で過ごした月の数（制覇した月）。分からなければ null */
  months: number | null;
  /** 預けた相手（セクター長。いなければ null） */
  manager: number | null;
}
/** 月の数 → 「N 年目 M 月」の年と月 */
export const ymOf = (months: number) => ({ year: Math.ceil(months / 12), month: ((months - 1) % 12) + 1 });
export function ayumiRows(s: P1State): AyumiRow[] {
  const recs = s.land?.recs ?? {};
  const rows: AyumiRow[] = [];
  for (const sec of SECTORS) {
    const here = sec.id === (s.sector ?? 'c1');
    const rec = recs[sec.id];
    const snap = rec?.snap as { cleared?: boolean; reports?: unknown[] } | undefined;
    const ok = here ? !!s.cleared || !!snap?.cleared : !!snap?.cleared;
    if (!ok) continue;
    const n = here ? s.reports.length : (snap?.reports?.length ?? 0);
    rows.push({ sector: sec.id, name: sec.name, tier: sec.tier, months: n > 0 ? n : null, manager: rec?.manager ?? null });
  }
  return rows.sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
}
/** E3 記録の 1 枚 */
export interface FinRecord {
  store: string;
  /** かかった日（ゲームの通しの日）→ 年と月 */
  days: number;
  years: number;
  months: number;
  towns: number;
  lessons: number;
  tablets: number;
  heroes: number;
  /** いちばん長く働いた 3 人（偉人。足りなければ少なく） */
  top: number[];
}
/** ひと月の日数（model.ts の DAYS と同じ。DOM なしのテストで model を読まないための写し） */
export const MONTH_DAYS = 30;
export function finRecord(s: P1State, store: string): FinRecord {
  const days = Math.max(1, s.day);
  const all = Math.max(1, Math.round(days / MONTH_DAYS));
  const heroes = new Set(s.staff.map((x) => baseId(x.hero) ?? x.hero).filter((h) => !(CREW as readonly number[]).includes(h)));
  return {
    store,
    days,
    years: Math.floor(all / 12),
    months: all % 12,
    towns: ayumiRows(s).length,
    lessons: lessonTotal(s),
    tablets: new Set(s.tablets ?? []).size,
    heroes: heroes.size,
    top: longestWith(s, 3),
  };
}

// ---------------------------------------------------------------- 文の長さ（scenes-fin.ts・finalelines.ts のテストと同じ数え方）

/** 偉人の決まったセリフの上限（字。会話の 1 枚は 60 字まで） */
export const LINE_MAX = 40;
