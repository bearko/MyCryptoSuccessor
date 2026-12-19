/**
 * 束 Q（W1A）：打ち手のデータの層（DOM なし：SCM の「いちばんの改善案」・月次報告の「課題」と「自分で改善する」・地図の印・
 * 上の帯の札・自動プレイの「案内に従う人」（scripts/island/weak.ts）が同じ決め方を使う）。
 *
 * planMoves(s) は、いま打つべき手を最大 3 つ返す。1 つの手（Move）は、何を・どこで（title）／なぜ（why）／費用（いま・毎月・研究ポイント）／
 * 効き目（個数と 大・中・小）／引き換え（trade）／実行すると変わること（moveChanges）／実行できないときの理由と行き先（block・go）を持つ。
 * 決め方（上ほど先）：
 *  1. 工房・お店がまだ無ければ、建てる
 *  2. 1 位を 2 か月守っていて発表がまだなら、発表への手（発表する・掘る・次の荒れ地の許可・深い層の許可）
 *  3. いま実際に止めている理由（stallOf と、その月に止まっていた日数 noteStops）。能力のいちばん細い段ではなく、止まっている段
 *     （人がいない → 手空きの人を置く。作りすぎて買い付けが止まっている → 作る物を分ける・売る手）
 *  4. いちばん細い段（jamOf）の手。販売は moves.ts の sellMoves、ほかは model.ts の whatIf
 *     （棚が空のお店があるあいだは「お店を建てる」を出さない・研究ポイントが余っていれば詰まりの段のパネル・
 *       2 か月続けて効かなかった手は外す・いま払えない手はうしろ）
 *  5. 掘れる荒れ地が無いとき、発掘の次の一歩（許可・深い層）
 * 作る物を替える手は、その商品をただ 1 台で作っている作業台を黙って替える先にしない（safeStock）。作業台を足して作る道を先に出し、
 * 替える道は「〇〇は作らなくなる」と書いた別の案（alts）として並べる。
 * 実行は runMove（plan.ts の applyPlan。知らせは実際に起きたことの文 did）。効き目・値段はいまの手のまま（数字は変えない）。
 * 仕様は docs/ISLAND_PHASE1.md「打ち手の層（束 Q・W1A）」。
 */
import { t } from '../../i18n';
import { DEF } from '../defs';
import { DELEG, INVEST, MATS, P1B, SHOP, SKILL, aptitude, isResearch, rpCost, sku, skuParts, unitsX, type Mat, type Sku, type Task } from './data';
import {
  DAYS,
  LOT,
  adCost,
  batchOf,
  buyersOf,
  canBuild,
  cartCap,
  cartsOf,
  clearGoal,
  clearWaiting,
  craftCheck,
  craftDays,
  goodsRoom,
  has,
  hasRoute,
  heroStats,
  investCost,
  jamOf,
  lvOf,
  myShops,
  myWorkshop,
  permitFee,
  poolCap,
  poolFree,
  presentLock,
  recipeOf,
  sellInfo,
  signFee,
  siteDiggable,
  siteTopic,
  skillLock,
  speed,
  staffOf,
  stallOf,
  stockAll,
  uptime,
  wageMul,
  wageOf,
  wasteName,
  whatIf,
  type P1State,
  type Stage,
  type StageIf,
  type Stall,
} from './model';
import { applyPlan, planCost, planOf, shopNm, type Plan, type PlanRes, type Step } from './plan';
import { goodsName, sellMoves, type SellAct, type SellMove } from './moves';
import { autoDuty, findLot, heroNm, reserveOf, runnerOf, type PropAct } from './deleg';
import { storeFix } from './stock';

// ---------------------------------------------------------------- 型

/** 実行できない・自分で選ぶ手の行き先（画面は scm.ts の moveGo が開く） */
export type MoveGo =
  | { k: 'screen'; id: 'buy' | 'workshop' | 'staff' | 'hire' | 'store' | 'data' | 'ads' }
  | { k: 'shop'; uid: number }
  | { k: 'skill'; id: string }
  /** 荒れ地の吹き出し（掘る・許可を申請する） */
  | { k: 'site'; site: number }
  /** 町の長へ（研究成果の発表） */
  | { k: 'present' }
  /** 置くモード（場所は自分で決める） */
  | { k: 'build'; id: string; at?: [number, number] };

export type MoveSize = 'L' | 'M' | 'S';
export interface Move {
  /** 同じ手かどうかを見る鍵（先月の一手と比べる。「stock:Scissors」「skill:host」「build:general_store」） */
  id: string;
  /** 出どころ：立ち上げ・止まり・発表への道・細い段・研究ポイントの余り */
  src: 'setup' | 'stall' | 'goal' | 'jam' | 'rp';
  /** どの段の手か（札・SCM・月次報告の「課題」。goal＝制覇の 2 つ目の条件） */
  stage: Stage | 'goal';
  /** 何を・どこで */
  title: string;
  /** なぜ（止まっている理由・詰まり。1 行） */
  why: string;
  /** 費用：いま払うお金・研究ポイント・毎月 */
  cost: { money: number; rp: number; monthly: number };
  /** 効き目（個／月。数えられない手は 0）と 大・中・小 */
  units: number;
  size: MoveSize | null;
  /** 引き換え（食い合い・台を 1 つ使う・〇〇は作らなくなる） */
  trade: string[];
  /** その場で実行できる手（plan.ts の applyPlan） */
  plan?: Plan;
  /** 画面・置くモード・地図へ（plan が無い手・実行できない手の行き先） */
  go?: MoveGo;
  /** 実行できない理由（足りない・人がいない）。あれば実行のキーは出さず、行き先を出す */
  block?: string;
  /** お金も研究ポイントも使わず、作る物も替えない（人を置く など）：確かめなしの 1 押し */
  free?: boolean;
  /** 止まる商品がある（確かめの 1 枚で赤く出す） */
  stops?: Sku | null;
  /** 払うと、手元のお金がひと月の固定費（給料と維持費）の半分を切る（確かめの 1 枚に出す。打てる手の中ではうしろ） */
  thin?: boolean;
  /** 同じねらいの別の道（作業台を足して作る／いまの作業台を替える） */
  alts?: Move[];
}

// ---------------------------------------------------------------- 小さな道具

const g = (v: number) => `${Math.round(v).toLocaleString('en-US')} G`;
const STAGE_NM = (k: Stage) => ({ buy: t('① 調達', '① Buy'), craft: t('② 製造', '② Craft'), haul: t('③ 物流', '③ Haul'), sell: t('④ 販売', '④ Sell') })[k];
const TASK_OF: Record<Exclude<Stage, 'sell'>, Task> = { buy: 'buy', craft: 'craft', haul: 'transport' };
const nameOfB = (id: string) => DEF[id]?.name ?? id;
const lastReport = (s: P1State) => s.reports[s.reports.length - 1];
const here = (s: P1State) => s.sector ?? 'c1';
const inTut = (s: Pick<P1State, 'tut'>) => typeof s.tut === 'number' && s.tut < 99;
/** 持ち場の無い人（休んでいる人も：置いておけば、休みが明けたら働く。起きている人を先に） */
const idle = (s: P1State) => s.staff.filter((x) => x.task == null).sort((a, b) => Number(!!a.resting) - Number(!!b.resting));
const canTake = (s: P1State, id: string) => {
  const k = SKILL[id];
  if (!k || has(s, id)) return false;
  const e = skillLock(s, k);
  return e === null || e === 'money' || e === 'rp';
};
/** 効き目の 大・中・小：先月売れた数（無ければ 100 個）に対する増え方（20% 以上＝大・8% 以上＝中） */
export function sizeOf(s: P1State, units: number): MoveSize | null {
  if (!(units > 0)) return null;
  const base = Math.max(unitsX(5), lastReport(s)?.flow?.sold ?? 0);
  const r = units / base;
  return r >= 0.2 ? 'L' : r >= 0.08 ? 'M' : 'S';
}
export const sizeWord = (z: MoveSize | null) => (z === 'L' ? t('大', 'Big') : z === 'M' ? t('中', 'Medium') : z === 'S' ? t('小', 'Small') : t('—', '—'));
/** 払えるか（いまのお金・研究ポイントで） */
export const canPay = (s: P1State, m: Pick<Move, 'cost'>) => s.money >= m.cost.money && (s.rp ?? 0) >= m.cost.rp;

// ---------------------------------------------------------------- 商品ごとの「作れる数」と「売れる見込み」

export interface GoodsBal {
  x: Sku;
  /** ひと月に作れる数（その商品の作業台。替わる予定の台は替わったあとで数える）・売れる見込み・工房の在庫・自社の在庫ぜんぶ */
  make: number;
  sell: number;
  at: number;
  all: number;
  /** その商品を作っている作業台（番号）・棚に並べているか */
  benches: number[];
  shelved: boolean;
}
/** 作業台 k がこれから作る商品（替わる予定があれば、そちら） */
export const benchSku = (s: P1State, k: number): Sku | null => (s.deleg?.pend?.[k] as Sku | undefined) ?? s.slots[k]?.sku ?? null;
/** 商品ごとの釣り合い（棚に並べている商品と、作業台で作っている商品） */
export function goodsBalance(s: P1State): GoodsBal[] {
  const out = new Map<Sku, GoodsBal>();
  const at = (x: Sku) => {
    let r = out.get(x);
    if (!r) out.set(x, (r = { x, make: 0, sell: 0, at: s.stock[x] ?? 0, all: stockAll(s, x), benches: [], shelved: false }));
    return r;
  };
  s.slots.forEach((sl, k) => {
    const x = benchSku(s, k);
    if (!x) return;
    const r = at(x);
    r.benches.push(k);
    const st = sl.worker != null ? staffOf(s, sl.worker) : null;
    if (st) r.make += ((DAYS * speed(st, 'craft', s) * uptime(s, st)) / craftDays(s, x)) * batchOf(x, s);
  });
  for (const b of myShops(s)) for (const x of s.shops[b.uid]?.shelves ?? []) if (x) at(x).shelved = true;
  if (myShops(s).length) for (const gd of sellInfo(s).goods) if (out.has(gd.x)) out.get(gd.x)!.sell = gd.units;
  return [...out.values()];
}
/** 工房で出荷を待つ商品がたまって、調達係が買い付けを控えている（model.ts の step と同じ見方） */
export function backlogOf(s: P1State): { on: boolean; waiting: number; limit: number } {
  const onShelf = new Set(myShops(s).flatMap((b) => s.shops[b.uid]?.shelves ?? []));
  const waiting = (Object.entries(s.stock) as [Sku, number][]).reduce((a, [x, n]) => a + (onShelf.has(x) ? (n ?? 0) : 0), 0);
  const haulers = s.staff.filter((x) => x.task === 'transport').length;
  const limit = Math.max(unitsX(20), 2 * cartCap(s) * cartsOf(s) * Math.max(1, haulers));
  return { on: waiting >= limit, waiting, limit };
}

/**
 * 実際に細い段（軽い見方：在庫と先月の売れた数だけ）。「ひと月に流せる数」（jamOf）は能力の見積もりなので、
 * お店に品が余っているのに「物流が細い」「製造が細い」と出ることがある。品のありかで確かめる：
 * - お店に 1 週間ぶん以上の品があり、会社ぜんたいで半月ぶん以上ある → 売る力が細い（④ 販売）
 * - ほかは能力の見積もりのまま（jamOf）
 */
export function realJam(s: P1State): Stage {
  const bn = jamOf(s);
  if (bn === 'sell') return bn;
  const sold = lastReport(s)?.flow?.sold ?? 0;
  if (sold <= 0) return bn;
  const day = sold / DAYS;
  let inShops = 0;
  for (const b of myShops(s)) {
    const sh = s.shops[b.uid];
    for (const x of sh?.shelves ?? []) if (x) inShops += (sh.shelf[x] ?? 0) + (sh.storage[x] ?? 0);
  }
  const atWs = Object.values(s.stock).reduce<number>((a, n) => a + (n ?? 0), 0);
  return inShops >= day * 7 && inShops + atWs >= day * 15 ? 'sell' : bn;
}

// ---------------------------------------------------------------- 止まっていた日数（毎日。model.ts の step から）

export type StopWhy = 'noworker' | 'nomake' | 'rest' | 'backlog' | 'nobuyer' | 'full' | 'money' | 'mats';
/**
 * その日に止まっていた作業台と理由を数える（今月ぶん。月が替わると先月へ移す）。鍵は「商品|理由|素材」。
 * 素材切れの日は、その元（買い付けを控えている・調達係がいない・置き場所・お金）まで見る（「鉄が足りない」とだけ言わないように）
 */
export function noteStops(s: P1State) {
  if (inTut(s) || !s.slots.length) return;
  const rep = s.reports.length;
  let L = s.flags.stops;
  if (!L || L.rep !== rep || L.at !== here(s)) {
    const last = L && L.at === here(s) && L.rep === rep - 1 ? { days: L.days, all: L.all, by: L.by } : undefined;
    L = s.flags.stops = { at: here(s), rep, days: 0, all: 0, by: {}, ...(last ? { last } : {}) };
  }
  L.days++;
  let run = 0;
  let bk: boolean | null = null;
  s.slots.forEach((sl) => {
    if (sl.running) return void run++;
    const st = sl.worker != null ? staffOf(s, sl.worker) : null;
    let why: StopWhy;
    let mat = '';
    if (!st) why = 'noworker';
    else if (!sl.sku) why = 'nomake';
    else if (st.resting) why = 'rest';
    else {
      const e = craftCheck(s, sl.sku, sl.worker, sl.back !== undefined);
      if (e === 'full') why = 'full';
      else if (e === 'mats') {
        const m = (Object.entries(recipeOf(sl.sku)) as [Mat, number][]).find(([k, q]) => (s.mats[k] ?? 0) < (q ?? 0))?.[0];
        bk ??= backlogOf(s).on;
        if (bk) why = 'backlog';
        else if (!buyersOf(s).length) why = 'nobuyer';
        else if (poolFree(s) <= 0) why = 'full';
        else if (m && s.money < 1) why = 'money';
        else {
          why = 'mats';
          mat = m ?? '';
        }
      } else return;
    }
    const key = `${sl.sku ?? ''}|${why}|${mat}`;
    L!.by[key] = (L!.by[key] ?? 0) + 1;
  });
  if (!run) L.all++;
}
/** 止まっていた理由のうち、いちばん日数の多いもの（先月ぶん。無ければ null）。days：作業台 1 台あたりの日数 */
export function topStop(s: P1State, which: 'last' | 'now' = 'last'): { x: Sku | null; why: StopWhy; mat: Mat | null; days: number; all: number; of: number } | null {
  const L = s.flags.stops;
  if (!L || L.at !== here(s)) return null;
  // 月の締めの直後は、いま数えているぶん（rep が 1 つ前）が「先月」
  const src = which === 'now' ? (L.rep === s.reports.length ? L : null) : L.rep === s.reports.length - 1 ? L : L.rep === s.reports.length ? (L.last ?? null) : null;
  if (!src) return null;
  const top = Object.entries(src.by).sort((a, b) => b[1] - a[1])[0];
  if (!top) return null;
  const [x, why, mat] = top[0].split('|');
  return { x: (x || null) as Sku | null, why: why as StopWhy, mat: (mat || null) as Mat | null, days: top[1], all: src.all, of: src.days };
}
/** 止まっていた理由の 1 行（「鋏の台が 12 日止まった：鉄が足りない」） */
export function stopText(p: NonNullable<ReturnType<typeof topStop>>): string {
  const nm = p.x ? goodsName(p.x) : '';
  const head = p.x ? t(`${nm}の台が ${p.days} 日止まった`, `The ${nm} bench stood idle ${p.days} days`) : t(`作業台が ${p.days} 日止まった`, `A bench stood idle ${p.days} days`);
  const why = {
    noworker: t('職人がいない', 'no crafter'),
    nomake: t('作る物が決まっていない', 'nothing chosen to make'),
    rest: t('職人が休んでいた', 'the crafter was resting'),
    backlog: t('作りすぎて買い付けを控えた', 'buying paused: too many goods waiting'),
    nobuyer: t('調達係がいない', 'no buyer'),
    full: t('置き場所がいっぱい', 'storage was full'),
    money: t('お金が足りず素材を買えない', 'no money for materials'),
    mats: p.mat ? t(`${MATS[p.mat]?.name ?? p.mat}が足りない`, `not enough ${MATS[p.mat]?.name ?? p.mat}`) : t('素材が足りない', 'not enough materials'),
  }[p.why];
  return t(`${head}：${why}`, `${head}: ${why}`);
}

// ---------------------------------------------------------------- 先月の一手と結果

type LogRow = NonNullable<P1State['flags']['planLog']>[number];
/** 実行した手を覚える（新しい順に 4 つ）。sold：実行する前の月に売れた数 */
export function logMove(s: P1State, m: Pick<Move, 'id' | 'title' | 'units'>) {
  const row: LogRow = { id: m.id, title: m.title, at: here(s), rep: s.reports.length, sold: lastReport(s)?.flow?.sold ?? 0, units: Math.round(m.units) };
  s.flags.planLog = [row, ...(s.flags.planLog ?? []).filter((x) => !(x.id === row.id && x.rep === row.rep && x.at === row.at))].slice(0, 4);
}
/** その手を打った月の結果（次の締めが済んでいれば）：売れた数の変わり方。まだなら null */
function resultOf(s: P1State, row: LogRow): number | null {
  if (row.at !== here(s)) return null;
  const r = s.reports[row.rep];
  return r?.flow ? r.flow.sold - row.sold : null;
}
/** 効かなかった：見込みの 2 割にも、+20 個にも届かなかった */
const missed = (row: LogRow, d: number) => d < Math.max(unitsX(1), row.units * 0.2);
/**
 * 先月の一手 → 結果（月次報告の 1 枚目）。先月（いちばん新しい締めの月）のはじめに打った手のうち、いちばん新しいもの。
 * d：売れた数の変わり方（個／月）。hit：見込みに届いた（8 割以上）・miss：効かなかった
 */
export function lastMoveResult(s: P1State): { title: string; units: number; d: number; hit: boolean; miss: boolean } | null {
  const rep = s.reports.length - 1;
  const row = (s.flags.planLog ?? []).find((x) => x.at === here(s) && x.rep === rep);
  if (!row) return null;
  const d = resultOf(s, row);
  if (d == null) return null;
  return { title: row.title, units: row.units, d, hit: row.units > 0 && d >= row.units * 0.8, miss: missed(row, d) };
}
/** 2 か月続けて打って、どちらも効かなかった手（その次の月から 3 か月は出さない） */
export function staleMoves(s: P1State): Set<string> {
  const out = new Set<string>();
  const log = (s.flags.planLog ?? []).filter((x) => x.at === here(s));
  const now = s.reports.length;
  for (const a of log) {
    if (now - a.rep > 4) continue;
    const b = log.find((x) => x.id === a.id && x.rep === a.rep - 1);
    if (!b) continue;
    const da = resultOf(s, a);
    const db = resultOf(s, b);
    if (da != null && db != null && missed(a, da) && missed(b, db)) out.add(a.id);
  }
  return out;
}

// ---------------------------------------------------------------- 手を作る

const mk = (m: Partial<Move> & Pick<Move, 'id' | 'src' | 'stage' | 'title' | 'why'>): Move => ({ cost: { money: 0, rp: 0, monthly: 0 }, units: 0, size: null, trade: [], ...m });
/** Plan から費用を入れる（plan.ts の planCost） */
function withPlan(s: P1State, m: Move, plan: Plan): Move {
  const c = planCost(s, plan);
  const out: Move = { ...m, plan, cost: { money: c.money, rp: c.rp, monthly: Math.max(m.cost.monthly, c.monthly) } };
  if (!canPay(s, out)) out.block = out.cost.rp > (s.rp ?? 0) ? t(`研究ポイントがあと ${out.cost.rp - (s.rp ?? 0)} RP 足りません（発掘で貯まります）`, `${out.cost.rp - (s.rp ?? 0)} RP short (earned by digging)`) : t(`資金があと ${g(out.cost.money - s.money)} 足りません`, `${g(out.cost.money - s.money)} short`);
  return out;
}
const manual = (steps: Step[], acts: PropAct[] = [], extra: Partial<Plan> = {}): Plan => ({ hero: null, q: DELEG.q.lo, dept: null, acts, steps, ...extra });

/** その仕事に置ける手空きの人（適性の高い順） */
function idleFor(s: P1State, task: Task, x?: Sku): number | null {
  const xs = idle(s)
    .filter((st) => !x || task !== 'craft' || [null, 'mats', 'full'].includes(craftCheck(s, x, st.hero)))
    .sort((a, b) => Number(!!a.resting) - Number(!!b.resting) || aptitude(b.stats, task) - aptitude(a.stats, task));
  return xs[0]?.hero ?? null;
}
/** 持ち場の無い人を作業台に置く（休んでいる人も置ける：持ち場の移動） */
const benchHero = (slot: number, hero: number): Step => ({ k: 'act', a: { k: 'assign', hero, task: 'craft', target: slot } });
/** 雇える候補のうち、その仕事にいちばん向いている人（人材の募集が要る） */
function hireFor(s: P1State, task: Task): number | null {
  if (!has(s, 'hire')) return null;
  return [...s.hirePool].sort((a, b) => aptitude(heroStats(b), task) - aptitude(heroStats(a), task))[0] ?? null;
}
/**
 * 作業台の作る物を、仕組み（パネル「製造計画の自動化」）かリーダー・部長が決めている。そのあいだは、作る物を替える手を出さない
 * （替えても、次の見直しで戻される：同じ手を毎月勧めることになる）
 */
export const lineupAuto = (s: P1State) => autoDuty(s, 'craft') || !!runnerOf(s, 'craft');
/** 素材の注文（作り始めに切らさないように。plan.ts の ordersFor と同じ見方：2 ロットぶんに足りない素材を 1 ロットずつ） */
function ordersFor(s: P1State, x: Sku): Step[] {
  const out: Step[] = [];
  for (const [m, q] of Object.entries(recipeOf(x)) as [Mat, number][]) {
    if (!hasRoute(s, m)) continue;
    const have = (s.mats[m] ?? 0) + (s.orders ?? []).filter((o) => o.m === m).reduce((a, o) => a + o.qty, 0);
    if (have >= (q ?? 0) * 2) continue;
    out.push({ k: 'order', m, lots: 1 });
  }
  return out;
}
/** その商品を作れる素材のルートがあるか */
const matsOk = (s: P1State, x: Sku) => Object.entries(recipeOf(x)).every(([m, q]) => hasRoute(s, m as Mat) || (s.mats[m as Mat] ?? 0) >= (q ?? 0) * 3);

export interface Maker {
  /** ok：もう作っている・在庫が 2 ロット以上／dup：同じ商品を 2 台で作っている台（か空いた台）を替える／bench：作業台を足して人を置く／none：道が無い */
  k: 'ok' | 'dup' | 'bench' | 'none';
  steps: Step[];
  /** 替える台（dup）・置く人と雇うか（bench） */
  slot?: number;
  hero?: number;
  hire?: boolean;
  /** ただ 1 台で作っている台を替える道（別の案。止まる商品つき）。無ければ無い */
  swap?: { slot: number; stops: Sku; steps: Step[] };
  /** 道が無い理由 */
  why?: string;
}
/**
 * 商品 x の作り手の決め方（束 Q・W1A の 4：主力を黙って止めない）。
 * - もう作っている・在庫が 2 ロット以上：何もしない
 * - 空いた台（作る物が無い台）か、同じ商品を 2 台以上で作っている台：その 1 台を替える（どの商品も止まらない）
 * - 無ければ、作業台を足して人を置く（手空きの人 → 雇える候補）
 * - ただ 1 台で作っている台を替える道は swap に（黙っては選ばない）
 */
export function makerFor(s: P1State, x: Sku): Maker {
  const key = skuParts(x)[0];
  const makes = (k: string) => s.slots.filter((_sl, i) => (benchSku(s, i) ? skuParts(benchSku(s, i)!)[0] === k : false)).length;
  if (makes(key) > 0) return { k: 'ok', steps: [] };
  if (stockAll(s, x) >= batchOf(x, s) * 2) return { k: 'ok', steps: [] };
  if (!matsOk(s, x)) return { k: 'none', steps: [], why: t('素材のルートがありません', 'No route for its materials') };
  const able = (w: number | null) => [null, 'mats', 'full'].includes(craftCheck(s, x, w));
  // 空いた台・同じ商品を 2 台以上で作っている台（たまっているほうを先に）
  let dup: { k: number; score: number } | null = null;
  let sole: { k: number; score: number; stops: Sku } | null = null;
  s.slots.forEach((sl, k) => {
    if (sl.worker == null || !able(sl.worker)) return;
    const cur = benchSku(s, k);
    if (!cur) {
      if (!dup || dup.score < 1e9) dup = { k, score: 1e9 };
      return;
    }
    if (makes(skuParts(cur)[0]) > 1) {
      const sc = s.stock[cur] ?? 0;
      if (!dup || sc > dup.score) dup = { k, score: sc };
    } else {
      const sc = s.stock[cur] ?? 0;
      if (!sole || sc > sole.score) sole = { k, score: sc, stops: cur };
    }
  });
  // 作る物を仕組み・リーダーが決めているあいだは、いまの台は替えない（戻される）。作業台を足す道だけ
  const auto = lineupAuto(s);
  const swap = sole && !auto ? { slot: (sole as { k: number }).k, stops: (sole as { stops: Sku }).stops, steps: [{ k: 'make', slot: (sole as { k: number }).k, x } as Step, ...ordersFor(s, x)] } : undefined;
  if (dup && !auto) {
    const k = (dup as { k: number }).k;
    return { k: 'dup', slot: k, steps: [{ k: 'make', slot: k, x }, ...ordersFor(s, x)], ...(swap ? { swap } : {}) };
  }
  // 作業台を足して人を置く
  const ws = myWorkshop(s);
  const free = s.slots.findIndex((sl) => sl.worker == null);
  const canBench = !!ws && investCost(ws, 'bench') != null;
  if (free >= 0 || canBench) {
    const slot = free >= 0 ? free : s.slots.length;
    const hero = idleFor(s, 'craft', x);
    const cand = hero == null && able(null) ? hireFor(s, 'craft') : null;
    if (hero != null || cand != null) {
      const steps: Step[] = [];
      if (free < 0) steps.push({ k: 'bench' });
      if (hero != null) steps.push(benchHero(slot, hero));
      else steps.push({ k: 'act', a: { k: 'hire', hero: cand!, task: 'craft', target: slot } });
      steps.push({ k: 'make', slot, x }, ...ordersFor(s, x));
      return { k: 'bench', slot, hero: hero ?? cand!, hire: hero == null, steps, ...(swap ? { swap } : {}) };
    }
    return { k: 'none', steps: [], why: t('作業台に置く人がいません（手空きの人も、雇える候補もいない）', 'Nobody to put on a bench (no idle hero, no candidate)'), ...(swap ? { swap } : {}) };
  }
  return { k: 'none', steps: [], why: t('作業台をこれ以上増やせません', 'No more benches can be added'), ...(swap ? { swap } : {}) };
}

/** 棚に並べる手（棚の増設 ＋ 作り手）。swap：ただ 1 台の作業台を替える道で作る */
function stockPlanOf(s: P1State, a: Extract<SellAct, { k: 'stock' }>, steps: Step[], stops: Sku | null): Plan {
  const x = sku(a.key, a.rar);
  const all: Step[] = [...(a.add ? [{ k: 'shelf', uid: a.uid } as Step] : []), ...steps];
  // 入れ替え（主力の棚）：新しい商品を主力に（plan.ts の stepsOf と同じ）
  const sh = s.shops[a.uid];
  const prev = !a.add && sh ? (sh.shelves[a.idx] ?? null) : null;
  if (prev && sh?.shelves[0] === prev) all.push({ k: 'main', uid: a.uid, x });
  return manual(all, [{ ...a, make: undefined } as PropAct], { goods: [x], drop: stops });
}

/** 販売の手（moves.ts の SellMove）→ 手。棚に並べる手は、作り手を makerFor で決め直す */
function fromSell(s: P1State, m: SellMove, src: Move['src'], why: string): Move | null {
  const shop = m.uid != null ? shopNm(s, m.uid) : '';
  const nm = m.key ? goodsName(m.key) : '';
  const base = { src, stage: 'sell' as const, why, units: m.units, size: sizeOf(s, m.units) };
  const a = m.act;
  switch (m.kind) {
    case 'shelf':
    case 'goods': {
      if (m.uid == null || !m.key || !m.w) return null;
      const sh = s.shops[m.uid];
      const rar = s.dev.includes(m.key) && (s.tier ?? 'C') !== 'C' ? 'U' : 'C';
      const x = sku(m.key, rar);
      const add = m.kind === 'shelf';
      const idx = add ? -1 : m.replace ? (sh?.shelves.indexOf(m.replace) ?? -1) : (sh?.shelves.findIndex((y) => !y) ?? -1);
      if (!add && idx < 0) return null;
      const act: Extract<SellAct, { k: 'stock' }> = { k: 'stock', uid: m.uid, key: m.key, rar, idx, add };
      const title = add ? t(`${shop}に棚を 1 段足して「${nm}」を並べる`, `Add a shelf at ${shop} and stock ${nm}`) : m.replace ? t(`${shop}の「${goodsName(m.replace)}」を「${nm}」に替える`, `Swap ${goodsName(m.replace)} for ${nm} at ${shop}`) : t(`${shop}の空いた棚に「${nm}」を並べる`, `Stock ${nm} on the free shelf at ${shop}`);
      const id = `stock:${m.key}`;
      // 入れ替え：外す商品の台を替える（題で言っている。止まる商品は確かめの 1 枚に出す）。作る物が自動のあいだは出さない
      if (m.replace && lineupAuto(s)) return null;
      if (m.replace) {
        const plan = planOf(s, [act as PropAct]);
        const made = plan.steps.some((st) => st.k === 'make') || makerFor(s, x).k === 'ok';
        if (!made) return mk({ ...base, id, title, block: t('作り手がいません（工房で作ると並びます）', 'Nobody makes it yet (craft it and it gets shelved)'), go: { k: 'screen', id: 'workshop' } });
        return withPlan(s, mk({ ...base, id, title, stops: plan.drop ?? null, trade: plan.drop ? [t(`「${goodsName(plan.drop)}」は作らなくなります`, `${goodsName(plan.drop)} will no longer be made`)] : [] }), plan);
      }
      const mkr = makerFor(s, x);
      const swapMove = mkr.swap
        ? withPlan(
            s,
            mk({ ...base, id, title: t(`いまの作業台 ${mkr.swap.slot + 1} を「${nm}」に替えて並べる`, `Switch bench ${mkr.swap.slot + 1} to ${nm} and stock it`), stops: mkr.swap.stops, trade: [t(`「${goodsName(mkr.swap.stops)}」は作らなくなります（在庫を売り切ったら棚から消えます）`, `${goodsName(mkr.swap.stops)} will no longer be made (it leaves the shelf once sold out)`)] }),
            stockPlanOf(s, act, mkr.swap.steps, mkr.swap.stops),
          )
        : null;
      if (mkr.k === 'none') return mk({ ...base, id, title, block: mkr.why ?? t('作り手がいません', 'Nobody can make it'), go: { k: 'screen', id: has(s, 'hire') && !s.hirePool.length ? 'workshop' : 'hire' }, ...(swapMove ? { alts: [swapMove] } : {}) });
      const trade: string[] = [];
      if (mkr.k === 'bench') trade.push(mkr.hire ? t(`作業台を 1 つ使い、${heroNm(mkr.hero!)}を雇います（月給が増えます）`, `Uses a bench and hires ${heroNm(mkr.hero!)} (adds a salary)`) : t(`作業台を 1 つ使い、${heroNm(mkr.hero!)}を職人に置きます`, `Uses a bench; ${heroNm(mkr.hero!)} becomes its crafter`));
      if (mkr.k === 'dup') trade.push(t(`作業台 ${mkr.slot! + 1} の作る物が替わります（同じ商品はほかの台でも作っています）`, `Bench ${mkr.slot! + 1} changes product (another bench still makes the old one)`));
      return withPlan(s, mk({ ...base, id, title, trade, ...(swapMove ? { alts: [swapMove] } : {}) }), stockPlanOf(s, act, mkr.steps, null));
    }
    case 'shop': {
      const at = m.at;
      const ok = canBuild(s, 'general_store');
      const mv = mk({ ...base, id: 'build:general_store', title: myShops(s).length >= 2 ? t('次のお店を建てる', 'Build another shop') : t('2 軒目のお店を建てる', 'Build a 2nd shop'), cost: { money: m.cost, rp: 0, monthly: m.monthly }, trade: [t('近いお店どうしは、お客さんを取り合います', 'Shops close together share customers'), t(`毎月 ${g(m.monthly)}（維持費と売り場の人）`, `${g(m.monthly)}/mo (upkeep and floor staff)`)], go: { k: 'build', id: 'general_store', ...(at ? { at } : {}) } });
      if (ok !== null && ok !== 'money') mv.block = t('いまは建てられません', 'Can’t build now');
      else if (s.money < m.cost) mv.block = t(`資金があと ${g(m.cost - s.money)} 足りません`, `${g(m.cost - s.money)} short`);
      return mv;
    }
    case 'part':
      if (!a || a.k !== 'part') return null;
      return withPlan(s, mk({ ...base, id: `part:${a.uid}`, title: m.w?.unmanned ? t(`${shop}の売り場にアルバイトを置く`, `Put a part-timer on the floor at ${shop}`) : t(`${shop}のアルバイトを 1 人増やす`, `One more part-timer at ${shop}`), cost: { money: 0, rp: 0, monthly: m.monthly }, trade: [t(`毎月 ${g(m.monthly)}（アルバイト代）`, `${g(m.monthly)}/mo (part-timer pay)`)] }), planOf(s, [a as PropAct]));
    case 'fixtures':
      if (!a || a.k !== 'invest') return null;
      return withPlan(s, mk({ ...base, id: `invest:fixtures:${a.uid}`, title: t(`${shop}に「${INVEST.fixtures.name}」を入れる`, `Install ${INVEST.fixtures.name} at ${shop}`) }), planOf(s, [a as PropAct]));
    case 'famous':
      if (!a || a.k !== 'famous') return null;
      return withPlan(s, mk({ ...base, id: 'famous', title: t(`${shop}に名物店主を置く`, `Celebrity shopkeeper at ${shop}`) }), planOf(s, [a as PropAct]));
    case 'ad':
      if (!a || a.k !== 'ad') return null;
      return withPlan(s, mk({ ...base, id: `ad:${a.id}`, title: t('宣伝を出す', 'Run an ad'), cost: { money: adCost(s, a.id), rp: 0, monthly: 0 }, trade: [t('期間が終わると、効き目も終わります', 'The effect ends with the run')] }), planOf(s, [a as PropAct]));
    default: {
      // パネル（接客の研修・VMD・ゴールデンゾーン）
      if (!a || a.k !== 'skill') return null;
      return skillMove(s, a.id, src, 'sell', why, m.units);
    }
  }
}
/** パネルを取る手 */
function skillMove(s: P1State, id: string, src: Move['src'], stage: Move['stage'], why: string, units: number): Move | null {
  const k = SKILL[id];
  if (!k) return null;
  const mv = withPlan(s, mk({ id: `skill:${id}`, src, stage, why, units, size: sizeOf(s, units), title: isResearch(k) ? t(`パネル「${k.name}」を研究する`, `Research the ${k.name} panel`) : t(`パネル「${k.name}」を開放する`, `Unlock the ${k.name} panel`) }), planOf(s, [{ k: 'skill', id }]));
  mv.go = { k: 'skill', id };
  return mv;
}

/** ①〜③ の打ち手（model.ts の whatIf）→ 手。人を替える手・画面を開くだけの手は入れない */
function fromIf(s: P1State, w: StageIf, src: Move['src'], why: string, bal: () => GoodsBal[]): Move | null {
  const m = w.move;
  const st = w.stage as Exclude<Stage, 'sell'>;
  const base = { src, stage: st, why, units: w.units, size: sizeOf(s, w.units) };
  switch (m.kind) {
    case 'invest': {
      if (m.id === 'bench') return benchMove(s, src, why, w.units, bal());
      const b = s.buildings.find((x) => x.uid === m.uid);
      return withPlan(s, mk({ ...base, id: `invest:${m.id}`, title: t(`${b ? nameOfB(b.id) : ''}に「${INVEST[m.id]?.name ?? m.id}」を入れる`, `Install ${INVEST[m.id]?.name ?? m.id}${b ? ` at ${nameOfB(b.id)}` : ''}`) }), planOf(s, [{ k: 'invest', id: m.id, uid: m.uid }]));
    }
    case 'skill':
      return skillMove(s, m.id, src, st, why, w.units);
    case 'level': {
      const k = SKILL[m.id];
      const mv = withPlan(s, mk({ ...base, id: `level:${m.id}`, title: t(`パネル「${k?.name ?? m.id}」を Lv${m.lv} に上げる`, `Level ${k?.name ?? m.id} to Lv${m.lv}`), cost: { money: m.cost, rp: m.rp ?? 0, monthly: 0 } }), planOf(s, [{ k: 'level', id: m.id }]));
      mv.cost = { money: m.cost, rp: m.rp ?? 0, monthly: 0 };
      mv.block = canPay(s, mv) ? undefined : mv.block ?? t('足りません', 'Not enough');
      mv.go = { k: 'skill', id: m.id };
      return mv;
    }
    case 'person': {
      if (m.replace != null) return null;
      return personMove(s, st, src, why, w.units);
    }
    case 'build': {
      const lot = findLot(s, m.id);
      const mv = mk({ ...base, id: `build:${m.id}`, title: t(`${nameOfB(m.id)}を建てる`, `Build a ${nameOfB(m.id)}`), cost: { money: m.cost, rp: 0, monthly: P1B[m.id]?.upkeep ?? 0 }, trade: P1B[m.id]?.upkeep ? [t(`毎月 ${g(P1B[m.id].upkeep)}（維持費）`, `${g(P1B[m.id].upkeep)}/mo upkeep`)] : [], go: { k: 'build', id: m.id, ...(lot ? { at: [lot[0], lot[1]] as [number, number] } : {}) } });
      if (s.money < m.cost) mv.block = t(`資金があと ${g(m.cost - s.money)} 足りません`, `${g(m.cost - s.money)} short`);
      return mv;
    }
    default:
      return null;
  }
}
/**
 * 人を置く手：手空きの人がいれば置く（費用なし・1 押し）。いなければ雇う（契約金と月給）。雇える候補もいなければ null
 * （「雇う」を指して行き止まりにしない）
 */
function personMove(s: P1State, stage: Exclude<Stage, 'sell'>, src: Move['src'], why: string, units: number, slot?: number): Move | null {
  const task = TASK_OF[stage];
  const free = stage === 'craft' ? (slot ?? s.slots.findIndex((sl) => sl.worker == null)) : null;
  if (stage === 'craft' && (free == null || free < 0)) return null;
  const x = stage === 'craft' ? (benchSku(s, free!) ?? null) : null;
  const hero = idleFor(s, task, x ?? undefined);
  const post = stage === 'buy' ? t('調達係', 'buyer') : stage === 'haul' ? t('運搬係', 'hauler') : t(`作業台 ${free! + 1} の職人`, `crafter at bench ${free! + 1}`);
  const base = { src, stage, why, units, size: sizeOf(s, units) };
  // 作業台に作る物が無ければ、足りていない商品を作る
  const more: Step[] = stage === 'craft' && !x ? makeForFree(s, free!) : [];
  if (hero != null) {
    const step: Step = stage === 'craft' ? benchHero(free!, hero) : { k: 'act', a: { k: 'assign', hero, task, target: null } };
    return { ...withPlan(s, mk({ ...base, id: `assign:${task}`, title: t(`手空きの${heroNm(hero)}を${post}に置く`, `Put idle ${heroNm(hero)} to work as ${post}`) }), manual([step, ...more])), free: true };
  }
  const cand = hireFor(s, task);
  if (cand == null) return null;
  const fee = signFee(s, cand);
  const wage = Math.round(wageOf(cand) * wageMul(s));
  return withPlan(s, mk({ ...base, id: `hire:${task}`, title: t(`${heroNm(cand)}を雇って${post}に置く`, `Hire ${heroNm(cand)} as ${post}`), cost: { money: fee, rp: 0, monthly: wage }, trade: [t(`毎月 ${g(wage)}（月給）`, `${g(wage)}/mo salary`)] }), manual([{ k: 'act', a: { k: 'hire', hero: cand, task, target: stage === 'craft' ? free : null } }, ...more]));
}
/** 空いた台（作る物が無い）に入れる商品：足りていない商品 → ほかの台と同じ商品 */
function makeForFree(s: P1State, slot: number): Step[] {
  const need = needGoods(goodsBalance(s))[0]?.x ?? s.slots.find((sl) => sl.sku)?.sku ?? null;
  return need ? [{ k: 'make', slot, x: need }, ...ordersFor(s, need)] : [];
}
/** 足りていない商品（売れる見込みが、作れる数より多い。差の大きい順。棚に並べている商品だけ） */
const needGoods = (bal: GoodsBal[]) => bal.filter((r) => r.shelved && r.sell - r.make > unitsX(1)).sort((a, b) => b.sell - b.make - (a.sell - a.make));
/**
 * 作業台を足す手：足した台で「足りていない商品」を作る（同じ商品を 2 台で作って余らせない）。
 * 足りていない商品が無ければ null（作業台を足しても売れる数は増えない）
 */
function benchMove(s: P1State, src: Move['src'], why: string, units: number, bal: GoodsBal[]): Move | null {
  const ws = myWorkshop(s);
  const cost = ws ? investCost(ws, 'bench') : null;
  if (!ws || cost == null) return null;
  const need = needGoods(bal)[0];
  if (!need) return null;
  const slot = s.slots.length;
  const hero = idleFor(s, 'craft', need.x);
  const cand = hero == null ? hireFor(s, 'craft') : null;
  const nm = goodsName(need.x);
  const base = { src, stage: 'craft' as const, why, units: Math.min(units, need.sell - need.make), size: sizeOf(s, Math.min(units, need.sell - need.make)), id: 'invest:bench' };
  if (hero == null && cand == null) return mk({ ...base, title: t(`作業台を足して「${nm}」を作る`, `Add a bench for ${nm}`), cost: { money: cost, rp: 0, monthly: 0 }, block: t('作業台に置く人がいません（手空きの人も、雇える候補もいない）', 'Nobody to put on a bench (no idle hero, no candidate)'), go: { k: 'screen', id: 'hire' } });
  const steps: Step[] = [{ k: 'bench' }, hero != null ? benchHero(slot, hero) : { k: 'act', a: { k: 'hire', hero: cand!, task: 'craft', target: slot } }, { k: 'make', slot, x: need.x }, ...ordersFor(s, need.x)];
  const who = hero ?? cand!;
  return withPlan(s, mk({ ...base, title: t(`作業台を足して、${heroNm(who)}が「${nm}」を作る`, `Add a bench; ${heroNm(who)} makes ${nm}`), trade: hero == null ? [t(`${heroNm(who)}を雇います（月給が増えます）`, `Hires ${heroNm(who)} (adds a salary)`)] : [] }), manual(steps));
}

// ---------------------------------------------------------------- 止まりの手

/** 止まりの理由の 1 行（責めない言い方） */
export function stallWhy(st: Stall): string {
  const nm = STAGE_NM(st.stage);
  switch (st.why) {
    case 'none':
      return st.stage === 'buy' ? t(`${nm}が止まっています：調達係がいません`, `${nm} has stopped: no buyer`) : t(`${nm}が止まっています：運ぶ人がいません`, `${nm} has stopped: no hauler`);
    case 'rest':
      return t(`${nm}が止まっています：担当が休んでいて、代わりがいません`, `${nm} has stopped: the one in charge is resting`);
    case 'full':
      return t(`${nm}が止まっています：置き場所がいっぱいで素材を買えません`, `${nm} has stopped: storage is full, no materials come in`);
    case 'money':
      return t(`${nm}が止まっています：お金が足りず素材を買えません`, `${nm} has stopped: no money for materials`);
    case 'cap':
      return t(`${nm}が止まっています：今月の調達の上限に届きました`, `${nm} has stopped: this month’s buying limit is hit`);
    case 'route':
      return t(`${nm}が止まっています：素材のルートがありません`, `${nm} has stopped: no route for a material`);
    case 'backlog':
      return t('作りすぎです：できた品が工房にたまって、買い付けを控えています（売れたぶんだけ、また作ります）', 'Overstocked: goods pile up at the workshop, so buying is paused (crafting resumes as they sell)');
    case 'nomake':
      return t(`${nm}が止まっています：作る物が決まっていません`, `${nm} has stopped: nothing chosen to make`);
    case 'noworker':
      return t(`${nm}が止まっています：作業台に職人がいません`, `${nm} has stopped: no crafter at the bench`);
    case 'noclerk':
      return t(`${nm}が止まっています：売り場に人がいません`, `${nm} has stopped: nobody on the shop floor`);
    default:
      return t(`${nm}が止まっています：棚に並べる品がありません`, `${nm} has stopped: nothing on the shelves`);
  }
}
/** 置き場所を広げる手（stock.ts の storeFix：倉庫の強化・倉庫を建てる） */
function storeMove(s: P1State, src: Move['src'], why: string): Move | null {
  const fx = storeFix(s);
  if (!fx) return null;
  if (fx.k === 'build') {
    const mv = mk({ id: `build:${fx.id}`, src, stage: 'buy', why, title: t(`${nameOfB(fx.id)}を建てる（置き場所 +${fx.room}）`, `Build a ${nameOfB(fx.id)} (storage +${fx.room})`), cost: { money: fx.cost, rp: 0, monthly: fx.monthly }, trade: fx.monthly ? [t(`毎月 ${g(fx.monthly)}（維持費）`, `${g(fx.monthly)}/mo upkeep`)] : [], go: { k: 'build', id: fx.id, at: [fx.lot[0], fx.lot[1]] } });
    if (s.money < fx.cost) mv.block = t(`資金があと ${g(fx.cost - s.money)} 足りません`, `${g(fx.cost - s.money)} short`);
    return mv;
  }
  return withPlan(s, mk({ id: `invest:${fx.k}`, src, stage: 'buy', why, title: fx.k === 'rack' ? t(`倉庫を強化する（置き場所 +${fx.room}）`, `Upgrade the warehouse (storage +${fx.room})`) : t(`物流拠点の保管を強化する（置き場所 +${fx.room}）`, `Upgrade hub storage (+${fx.room})`) }), planOf(s, [{ k: 'invest', id: fx.k, uid: fx.uid }]));
}
/** 品切れ間近の商品（棚に並べていて売れる見込みがあるのに、自社の在庫ぜんぶが 10 日ぶんを切っている。足りない順） */
const starving = (bal: GoodsBal[]) => bal.filter((r) => r.shelved && r.sell > unitsX(1) && r.all < r.sell / 3).sort((a, b) => a.all / a.sell - b.all / b.sell);
/**
 * 作りすぎの手：作りすぎている商品の作業台を、足りない商品（品切れ間近 → 売れる見込みが作れる数より多い）に回す。
 * - 同じ商品を 2 台以上で作っている台を先に（どの商品も止まらない）
 * - ただ 1 台で作っている商品は、在庫が 3 か月ぶん以上あるときだけ（「在庫が約 N か月ぶん」と書いて、止まる商品を赤で出す。黙っては替えない）
 * 買い付けは工房にたまった品ぜんぶで止まるので、売れる数の違う商品を同じ台数で作ると、売れている商品だけが品切れになる。台の数を売れ方に寄せる
 */
function spreadMove(s: P1State, src: Move['src'], why: string, bal: GoodsBal[]): Move | null {
  if (lineupAuto(s)) return null;
  // 足りない商品：作る力が足りていない商品（売れる見込みが作れる数より多い）。品切れ間近でも、作る力が足りていれば台は回さない
  // （買い付けか置き場所が止めているので、台を回しても増えない）
  const need = starving(bal).find((r) => r.make < r.sell * 1.2) ?? needGoods(bal)[0];
  if (!need) return null;
  const months = (r: GoodsBal) => r.all / Math.max(unitsX(1), r.sell);
  const overs = bal
    .filter((r) => r.x !== need.x && r.benches.length > 0 && r.make > r.sell * 1.2 && (r.benches.length > 1 || months(r) >= 3))
    .sort((a, b) => Number(b.benches.length > 1) - Number(a.benches.length > 1) || months(b) - months(a));
  const able = (k: number) => s.slots[k]?.worker != null && [null, 'mats', 'full'].includes(craftCheck(s, need.x, s.slots[k].worker));
  for (const over of overs) {
    const k = [...over.benches].reverse().find(able);
    if (k == null) continue;
    const sole = over.benches.length === 1;
    const u = Math.max(0, Math.min(need.sell - need.make, over.make / over.benches.length));
    const a = goodsName(over.x);
    const b = goodsName(need.x);
    return withPlan(
      s,
      mk({
        id: `make:${skuParts(need.x)[0]}`,
        src,
        stage: 'craft',
        why,
        units: u,
        size: sizeOf(s, u),
        title: t(`作業台 ${k + 1} を「${a}」から「${b}」に替える`, `Switch bench ${k + 1} from ${a} to ${b}`),
        ...(sole ? { stops: over.x } : {}),
        trade: [sole ? t(`「${a}」は在庫が ${over.all} 個（約 ${Math.floor(months(over))} か月ぶん）あります。売り切るまで棚に並びます`, `${a}: ${over.all} in stock (about ${Math.floor(months(over))} months). It stays on shelves until sold out`) : t(`「${a}」は、ほかの台で作り続けます`, `${a} keeps being made on another bench`)],
      }),
      manual([{ k: 'make', slot: k, x: need.x }, ...ordersFor(s, need.x)], [], sole ? { drop: over.x } : {}),
    );
  }
  return null;
}

/**
 * 品切れ間近の商品の素材を、問屋に注文する手。買い付けは「工房にたまった品」で止まるが、問屋への注文は止まらない：
 * ほかの商品の作りすぎで買い付けが止まっているあいだに、売れている商品だけが品切れになるのを防ぐ。
 * 条件：棚に並べていて作業台もあるのに、自社の在庫ぜんぶが売れる見込みの 10 日ぶんを切り、その台が素材待ちで止まっている
 */
function starveMove(s: P1State, bal: GoodsBal[]): Move | null {
  const bk = backlogOf(s);
  if (!bk.on && buyersOf(s).some((x) => !x.resting)) return null;
  const low = starving(bal).filter((r) => r.benches.some((k) => !s.slots[k].running && s.slots[k].worker != null && craftCheck(s, r.x, s.slots[k].worker) === 'mats'))[0];
  if (!low) return null;
  // 3 ロットぶん作れるだけ（手元と注文中を引いて）
  const steps: Step[] = [];
  for (const [m, q] of Object.entries(recipeOf(low.x)) as [Mat, number][]) {
    if (!hasRoute(s, m)) continue;
    const have = (s.mats[m] ?? 0) + (s.orders ?? []).filter((o) => o.m === m).reduce((a, o) => a + o.qty, 0);
    const need = (q ?? 0) * 3 - have;
    if (need > 0) steps.push({ k: 'order', m, lots: Math.max(1, Math.ceil(need / LOT)) });
  }
  if (!steps.length) return null;
  const nm = goodsName(low.x);
  const why = bk.on ? t(`「${nm}」が品切れ間近です（買い付けは、工房にたまった品 ${bk.waiting} 個で止まっています）`, `${nm} is about to sell out (buying is paused by ${bk.waiting} goods waiting at the workshop)`) : t(`「${nm}」が品切れ間近です（調達係が休んでいます）`, `${nm} is about to sell out (the buyer is resting)`);
  return withPlan(s, mk({ id: `order:${skuParts(low.x)[0]}`, src: 'stall', stage: 'buy', why, units: Math.min(low.sell, low.make), size: sizeOf(s, Math.min(low.sell, low.make)), title: t(`「${nm}」の素材を問屋に注文する`, `Order materials for ${nm} from the wholesaler`), trade: [t('問屋への注文は、買い付けが止まっているあいだも届きます', 'Wholesale orders arrive even while buying is paused')] }), manual(steps));
}

/** いま実際に止めている理由からの手（無ければ空）。stage：止まっている段 */
function stallMoves(s: P1State, st: Stall | null, bal: () => GoodsBal[], sells: () => Move[]): Move[] {
  const out: Move[] = [];
  const add = (m: Move | null) => m && out.push(m);
  if (st) {
    const why = stallWhy(st);
    if (st.why === 'none' && (st.stage === 'buy' || st.stage === 'haul')) add(personMove(s, st.stage, 'stall', why, 0));
    else if (st.why === 'noworker') add(personMove(s, 'craft', 'stall', why, 0));
    else if (st.why === 'nomake') {
      const k = s.slots.findIndex((sl) => sl.worker != null && !sl.sku);
      const steps = k >= 0 ? makeForFree(s, k) : [];
      if (steps.length) add(withPlan(s, mk({ id: 'make:first', src: 'stall', stage: 'craft', why, title: t(`作業台 ${k + 1} で「${goodsName((steps[0] as Extract<Step, { k: 'make' }>).x)}」を作る`, `Make ${goodsName((steps[0] as Extract<Step, { k: 'make' }>).x)} on bench ${k + 1}`) }), manual(steps)));
      else add(mk({ id: 'make:first', src: 'stall', stage: 'craft', why, title: t('作業台で作る物を決める', 'Choose what the bench makes'), go: { k: 'screen', id: 'workshop' } }));
    } else if (st.why === 'noclerk') {
      const b = myShops(s).find((x) => s.shops[x.uid] && s.shops[x.uid].staff == null && s.shops[x.uid].part <= 0);
      const hero = b ? idleFor(s, 'shop') : null;
      if (b && hero != null) add({ ...withPlan(s, mk({ id: 'assign:shop', src: 'stall', stage: 'sell', why, title: t(`手空きの${heroNm(hero)}を${shopNm(s, b.uid)}の店員に置く`, `Put idle ${heroNm(hero)} on the floor at ${shopNm(s, b.uid)}`) }), manual([{ k: 'act', a: { k: 'assign', hero, task: 'shop', target: b.uid } }])), free: true });
      else if (b) add(withPlan(s, mk({ id: `part:${b.uid}`, src: 'stall', stage: 'sell', why, title: t(`${shopNm(s, b.uid)}の売り場にアルバイトを置く`, `Put a part-timer on the floor at ${shopNm(s, b.uid)}`), cost: { money: 0, rp: 0, monthly: SHOP.partTimeWage * DAYS }, trade: [t(`毎月 ${g(SHOP.partTimeWage * DAYS)}（アルバイト代）`, `${g(SHOP.partTimeWage * DAYS)}/mo (part-timer pay)`)] }), planOf(s, [{ k: 'part', uid: b.uid }])));
    } else if (st.why === 'backlog') {
      // 作りすぎ：品切れ間近の商品の素材を注文 → 台を分ける → 売る手（販売の手のうち、いま打てるもの）。
      // 運ぶ人を足す手は出さない（たまる数が増えるだけ）
      add(starveMove(s, bal()));
      add(spreadMove(s, 'stall', why, bal()));
      for (const m of sells().slice(0, 2)) add({ ...m, src: 'stall', why });
    } else if (st.why === 'full') {
      // 置き場所がいっぱい：買うことも作ることもできないので、まず置き場所を広げる。商品でいっぱいなら、作りすぎの手（台を回す・売る手）も
      add(storeMove(s, 'stall', why));
      const goods = goodsRoom(Object.values(s.stock).reduce<number>((a, n) => a + (n ?? 0), 0));
      if (goods > poolCap(s) * 0.5) {
        add(spreadMove(s, 'stall', why, bal()));
        for (const m of sells().slice(0, 1)) add({ ...m, src: 'stall', why });
      }
    } else if (st.why === 'money') add(mk({ id: 'cash', src: 'stall', stage: 'buy', why, title: t('手空きの人に、他店でバイトをしてもらう', 'Send an idle hero to work a side job'), block: t('素材を買うお金がありません', 'No money for materials'), go: { k: 'screen', id: 'staff' } }));
    else if (st.why === 'rest') {
      if (st.stage === 'buy' && canTake(s, 'relief')) add(skillMove(s, 'relief', 'stall', 'buy', why, 0));
      else if (st.stage === 'haul' && idle(s).length) add(personMove(s, 'haul', 'stall', why, 0));
    } else if (st.why === 'route' || st.why === 'cap') add(mk({ id: `buy:${st.why}`, src: 'stall', stage: 'buy', why, title: t('調達を見直す', 'Review buying'), go: { k: 'screen', id: 'buy' } }));
    else if (st.why === 'empty') for (const m of sells().filter((x) => x.id.startsWith('stock:')).slice(0, 1)) add({ ...m, src: 'stall', why });
  }
  // 流れは止まっていないが、売れている商品だけが品切れ間近（ほかの商品の作りすぎで買い付けが止まっている）
  if (!out.length && starving(bal()).length) {
    add(starveMove(s, bal()));
    add(spreadMove(s, 'stall', t(`「${goodsName(starving(bal())[0].x)}」が品切れ間近です（作る力が足りません）`, `${goodsName(starving(bal())[0].x)} is about to sell out (not enough crafting for it)`), bal()));
  }
  // 手空きの人がいて、人のいない持ち場がある（着いた月・雇ったあと）：置く（費用なし）
  if (!out.length && idle(s).length) {
    const why = t('手の空いている人がいます', 'Someone is idle');
    if (!buyersOf(s).length) add(personMove(s, 'buy', 'stall', why, 0));
    else if (s.slots.some((sl) => sl.worker == null)) add(personMove(s, 'craft', 'stall', why, 0));
    else if (!s.staff.some((x) => x.task === 'transport') && myShops(s).length) add(personMove(s, 'haul', 'stall', why, 0));
    else {
      const b = myShops(s).find((x) => s.shops[x.uid] && s.shops[x.uid].staff == null);
      const hero = b ? idleFor(s, 'shop') : null;
      if (b && hero != null) add({ ...withPlan(s, mk({ id: 'assign:shop', src: 'stall', stage: 'sell', why, title: t(`手空きの${heroNm(hero)}を${shopNm(s, b.uid)}の店長に置く`, `Make idle ${heroNm(hero)} the manager at ${shopNm(s, b.uid)}`) }), manual([{ k: 'act', a: { k: 'assign', hero, task: 'shop', target: b.uid } }])), free: true });
    }
  }
  return out;
}

// ---------------------------------------------------------------- 発表への手（制覇の 2 つ目の条件）

/** 次に掘る荒れ地（許可があって、いまの許可で掘れる所。お題の眠る所を先に） */
export function digSite(s: P1State): number | null {
  const d = s.dig;
  if (!d) return null;
  const open = d.sites.map((x, k) => ({ x, k })).filter(({ x, k }) => x.permit && !x.done && siteDiggable(s, k)).map(({ k }) => k);
  if (!open.length) return null;
  return open.find((k) => siteTopic(s, k) === 'hidden') ?? (open.includes(d.cur) ? d.cur : open[0]);
}
/** 深い層の許可へ続くパネルのうち、次に取るもの（発掘の追加申請 → ランタン → 深い層の許可） */
const deepNext = (s: P1State) => ['dig_ext', 'dig_lamp', 'dig_deep'].find((id) => lvOf(s, id) === 0 && SKILL[id]) ?? null;
/**
 * 発表への手（出会いのあと・まだ発表していない町）。first：1 位を 2 か月守っている（先頭に出す）。
 * - 発表できる → 町の長へ
 * - 掘れる荒れ地がある → 掘る（first のときだけ出す：ふだんの月は自分で掘る）
 * - 掘れる荒れ地が無い → 深い層の許可へのパネル（取れるとき）／次の荒れ地の発掘許可
 */
export function goalMoves(s: P1State, first: boolean): Move[] {
  const d = s.dig;
  if (!d || !s.flags.digMeet || s.flags.digMeet === 'tap' || s.digRun) return [];
  const gl = clearGoal(s);
  if (gl.present || gl.all <= 0) return [];
  const why = first ? t(`1 位を 2 か月守りました。制覇まで：研究成果の発表（お題 ${gl.got} / ${gl.all}）`, `#1 for 2 months. To conquer: present your findings (${gl.got} / ${gl.all} targets)`) : t(`研究成果の発表まで：お題 ${gl.got} / ${gl.all}`, `Toward presenting: ${gl.got} / ${gl.all} targets`);
  if (presentLock(s) === null) return [mk({ id: 'present', src: 'goal', stage: 'goal', why, title: t('町の長に研究成果を発表する', 'Present your findings to the town head'), go: { k: 'present' }, free: true })];
  const out: Move[] = [];
  const k = digSite(s);
  if (k != null) {
    if (first) out.push(mk({ id: 'dig', src: 'goal', stage: 'goal', why, title: t(`${wasteName(d.sector, k)}を掘る`, `Dig at the ${wasteName(d.sector, k)}`), go: { k: 'site', site: k }, free: true }));
    return out;
  }
  // 掘れる所が無い：許可のある荒れ地が深い層で止まっている → 深い層の許可へ。次の荒れ地の許可
  const blocked = d.sites.some((x, i) => x.permit && !x.done && !siteDiggable(s, i));
  const deep = blocked ? deepNext(s) : null;
  const cand = d.sites.map((x, i) => ({ x, i })).filter(({ x }) => !x.permit);
  const pick = cand.find(({ i }) => siteTopic(s, i) === 'hidden') ?? cand[0];
  const deepMove = deep && canTake(s, deep) ? skillMove(s, deep, 'goal', 'goal', why, 0) : null;
  const fee = permitFee(s);
  const permitMove = pick
    ? withPlan(s, mk({ id: 'permit', src: 'goal', stage: 'goal', why, title: t(`${wasteName(d.sector, pick.i)}の発掘許可を申請する`, `Apply for a dig permit at the ${wasteName(d.sector, pick.i)}`), cost: { money: fee, rp: 0, monthly: 0 }, go: { k: 'site', site: pick.i } }), manual([{ k: 'act', a: { k: 'permit', site: pick.i } }]))
    : null;
  if (permitMove) permitMove.cost.money = fee;
  if (permitMove && s.money < fee) permitMove.block = t(`資金があと ${g(fee - s.money)} 足りません`, `${g(fee - s.money)} short`);
  // 深い層のパネルを払えるならそちら（いまの荒れ地の続きが掘れる）。払えなければ次の荒れ地（浅い層で研究ポイントが貯まる）
  const xs = [deepMove && !deepMove.block ? deepMove : null, permitMove && !permitMove.block ? permitMove : null, deepMove, permitMove].filter((x): x is Move => !!x);
  for (const x of xs) if (!out.some((y) => y.id === x.id)) out.push(x);
  return out;
}

// ---------------------------------------------------------------- まとめ：planMoves

/** 研究ポイントが余っている：いま取れる研究パネルのいちばん安い値段の 3 倍より多い */
export function rpSpare(s: P1State): boolean {
  const cheap = Object.values(SKILL).filter((k) => isResearch(k) && !k.big && !k.train && skillLock(s, k) === null).map((k) => rpCost(k));
  return cheap.length > 0 && (s.rp ?? 0) > Math.min(...cheap) * 3;
}
/** 棚が空のお店がある（人はいるのに、棚に 1 つも品が無い・並べる物が決まっていない棚がある） */
export function emptyShelfShop(s: P1State): boolean {
  return myShops(s).some((b) => {
    const sh = s.shops[b.uid];
    if (!sh || (sh.staff == null && sh.part <= 0)) return false;
    return sh.shelves.some((x) => !x) || !sh.shelves.some((x) => x && (sh.shelf[x] ?? 0) + (sh.storage[x] ?? 0) > 0);
  });
}

let memo: { s: P1State; key: string; all: Move[] } | null = null;
/** 状態の印（同じなら、前に決めた手をそのまま返す。画面の描き直しのたびに計算し直さない） */
function keyOf(s: P1State): string {
  const d = s.dig;
  return [
    s.day,
    Math.round(s.money),
    s.rp ?? 0,
    s.reports.length,
    here(s),
    s.tut ?? '',
    s.skills.length,
    Object.values(s.skillLv ?? {}).reduce((a, n) => a + n, 0),
    s.staff.map((x) => `${x.hero}${x.task ?? '-'}${x.resting ? 'r' : ''}`).join(','),
    s.slots.map((sl, k) => `${sl.sku ?? ''}${sl.worker ?? ''}${sl.running ? 1 : 0}${benchSku(s, k) ?? ''}`).join(','),
    myShops(s).map((b) => `${b.uid}:${s.shops[b.uid]?.shelves.join('/')}:${s.shops[b.uid]?.staff ?? ''}:${s.shops[b.uid]?.part ?? 0}`).join(','),
    s.buildings.length,
    s.buildings.reduce((a, b) => a + (b.owner === 'me' ? Object.values(b.inv ?? {}).reduce<number>((p, n) => p + (n ?? 0), 0) + (b.left > 0 ? 100 : 0) : 0), 0),
    s.hirePool.join(','),
    Object.values(s.ads).reduce<number>((a, n) => a + ((n ?? 0) > 0 ? 1 : 0), 0),
    d ? `${d.sites.map((x) => `${x.permit ? 1 : 0}${x.done ? 1 : 0}`).join('')}:${d.topics.length}:${d.cur}` : '',
    s.presented.length,
    s.topStreak ?? 0,
    s.flags.digMeet ?? '',
    (s.flags.planLog ?? []).map((x) => `${x.id}@${x.rep}`).join(','),
    s.digRun ? 'run' : '',
  ].join('|');
}

/** いま打てる手の候補ぜんぶ（先頭が「いちばんの案」）。純粋関数（s は書き換えない） */
export function planAll(s: P1State): Move[] {
  const key = keyOf(s);
  if (memo && memo.s === s && memo.key === key) return memo.all;
  const all = decide(s);
  memo = { s, key, all };
  return all;
}
/** いま打つべき手（最大 3 つ。先頭が「いちばんの案」） */
export const planMoves = (s: P1State, max = 3): Move[] => planAll(s).slice(0, max);
/** 覚えている手を捨てる（テスト・状態を直接書き換えたあと） */
export const planReset = () => (memo = null);

function decide(s: P1State): Move[] {
  if (inTut(s)) return [];
  const mine = s.buildings.filter((b) => b.owner === 'me');
  // 1. 立ち上げ：工房・お店
  if (!myWorkshop(s)) {
    if (mine.some((b) => b.id === 'workshop')) return [];
    return [mk({ id: 'build:workshop', src: 'setup', stage: 'craft', why: t('まずは工房を建てます', 'Start with a workshop'), title: t('工房を建てる', 'Build a workshop'), cost: { money: P1B.workshop.cost, rp: 0, monthly: P1B.workshop.upkeep ?? 0 }, go: { k: 'build', id: 'workshop' } })];
  }
  if (!myShops(s).length) {
    if (mine.some((b) => P1B[b.id]?.kind === 'shop')) return stallMoves(s, null, () => goodsBalance(s), () => []).slice(0, 3);
    return [mk({ id: 'build:general_store', src: 'setup', stage: 'sell', why: t('作った物を売るお店を建てます', 'Build a shop to sell what you make'), title: t('お店を建てる', 'Build a shop'), cost: { money: P1B.general_store.cost, rp: 0, monthly: P1B.general_store.upkeep ?? 0 }, go: { k: 'build', id: 'general_store' } })];
  }
  let balMemo: GoodsBal[] | null = null;
  const bal = () => (balMemo ??= goodsBalance(s));
  const stale = staleMoves(s);
  const noShop = emptyShelfShop(s);
  // 販売の手（毎月の費用を引いた見込みの大きい順。効く手だけ）
  let sellMemo: Move[] | null = null;
  const sells = (): Move[] => {
    if (sellMemo) return sellMemo;
    const why = t('④ 販売がいちばん細いところです', '④ Sell is the narrowest stage');
    const ok = (m: SellMove) => m.net > 0 && m.units > unitsX(0.5);
    const list = sellMoves(s);
    const xs = [...list.filter((m) => m.fix && ok(m)), ...list.filter((m) => !m.fix && ok(m))];
    return (sellMemo = xs.map((m) => fromSell(s, m, 'jam', why)).filter((m): m is Move => !!m));
  };
  const st = stallOf(s);
  const stalls = stallMoves(s, st, bal, sells);
  const first = clearWaiting(s);
  const goals = goalMoves(s, first);
  // 4. いちばん細い段の手（作りすぎ・品でいっぱいの止まりは、売る力が細い）
  const bn: Stage = st && st.why !== 'backlog' && st.why !== 'full' ? st.stage : realJam(s);
  const jams: Move[] = [];
  const jamWhy = t(`${STAGE_NM(bn)}がいちばん細いところです`, `${STAGE_NM(bn)} is the narrowest stage`);
  if (bn === 'sell') jams.push(...sells());
  else {
    for (const w of whatIf(s, bn).filter((x) => x.ok)) {
      const m = fromIf(s, w, 'jam', jamWhy, bal);
      if (m && !jams.some((y) => y.id === m.id)) jams.push(m);
      if (jams.length >= 4) break;
    }
    // 細い段に手が無ければ、販売の手（どの段でも、売れる数が増えれば流れは太くなる）
    if (!jams.length) jams.push(...sells());
  }
  // 研究ポイントが余っている：詰まりの段に効くパネルを 1 枚
  const rp: Move[] = [];
  if (rpSpare(s)) {
    const why = t(`研究ポイントが ${Math.round(s.rp ?? 0)} RP 余っています`, `${Math.round(s.rp ?? 0)} RP to spare`);
    // いま細い段に効くパネルだけ（販売は販売の手の中のパネル。ほかの段のパネルで月の一手を使わせない）
    const w = bn === 'sell' ? null : whatIf(s, bn).find((x) => x.ok && x.move.kind === 'skill' && x.move.rp != null && x.move.rp <= (s.rp ?? 0));
    const sk = jams.find((m) => m.id.startsWith('skill:') && m.cost.rp > 0 && !m.block) ?? (w && w.move.kind === 'skill' ? skillMove(s, w.move.id, 'rp', w.stage, why, w.units) : null);
    if (sk) rp.push({ ...sk, src: 'rp', why });
  }
  // 並べる：発表への手（1 位を 2 か月）→ 止まり → 細い段（研究ポイントの余りは 2 番目）→ 発表への手
  const pool = [...(first ? goals : []), ...stalls, ...jams.slice(0, 1), ...rp, ...jams.slice(1), ...(first ? [] : goals)];
  const out: Move[] = [];
  for (const m of pool) {
    if (out.some((y) => y.id === m.id)) continue;
    if (stale.has(m.id)) continue;
    if (noShop && m.id === 'build:general_store') continue;
    out.push(m);
  }
  // いま打てる手を先に（払えない手・人がいない手はうしろ。払うと手元が月の固定費の半分を切る手は、その手前）
  const keep = reserveOf(s) * 0.5;
  for (const m of out) if (!m.block && m.cost.money > 0 && s.money - m.cost.money < keep) m.thin = true;
  const rank = (m: Move) => (m.block ? 2 : m.thin ? 1 : 0);
  return out.map((m, k) => ({ m, k })).sort((a, b) => rank(a.m) - rank(b.m) || a.k - b.k).map((x) => x.m);
}

/**
 * 案内が指す段（上の帯の札・SCM の「いまの詰まり」・月次報告の「課題」）。軽い見方だけ（販売の見込みは計算しない）：
 * 1 位を 2 か月守って発表がまだなら goal、流れが止まっていればその段、ほかはいちばん細い段
 */
export function planStage(s: P1State): Stage | 'goal' {
  if (clearWaiting(s) && s.flags.digMeet && s.flags.digMeet !== 'tap') return 'goal';
  const st = stallOf(s);
  return st && st.why !== 'backlog' && st.why !== 'full' ? st.stage : realJam(s);
}

// ---------------------------------------------------------------- 実行すると変わること・実行

export interface MoveChange {
  text: string;
  /** 費用の添え書き（「3,000 G」「毎月 726 G」「40 RP」） */
  cost?: string;
  /** 止まる・減る（赤く出す） */
  warn?: boolean;
}
/** 実行すると変わること（全部）。棚・作業台の切り替え・人の持ち場・素材の注文・毎月の費用 */
export function moveChanges(s: P1State, m: Move): MoveChange[] {
  const out: MoveChange[] = [];
  const p = m.plan;
  if (!p) {
    if (m.go?.k === 'build') out.push({ text: t(`${nameOfB(m.go.id)}を建てる場所を、地図で自分で決めます`, `You pick where the ${nameOfB(m.go.id)} goes on the map`), cost: g(m.cost.money) });
    return out;
  }
  const c = planCost(s, p);
  const costAt = (i: number) => {
    const it = c.items.filter((x) => x.at === i);
    const money = it.reduce((a, x) => a + (x.money ?? 0), 0);
    const rp = it.reduce((a, x) => a + (x.rp ?? 0), 0);
    const mo = it.reduce((a, x) => a + (x.monthly ?? 0), 0);
    return [money ? g(money) : '', rp ? `${rp} RP` : '', mo ? t(`毎月 ${g(mo)}`, `${g(mo)}/mo`) : ''].filter(Boolean).join(t('・', ' · ')) || undefined;
  };
  const x0 = p.goods?.[0];
  p.steps.forEach((st, i) => {
    switch (st.k) {
      case 'shelf': {
        const n = (s.shops[st.uid]?.shelves.length ?? 0) + 1;
        const what = x0 ? t(`（${n} 段目に「${goodsName(x0)}」。できしだい並びます）`, ` (for ${goodsName(x0)}, once made)`) : '';
        out.push({ text: t(`${shopNm(s, st.uid)}の棚を ${n} 段に増やす${what}`, `${shopNm(s, st.uid)} gets shelf ${n}${what}`), cost: costAt(i) });
        break;
      }
      case 'bench':
        out.push({ text: t(`工房に作業台 ${s.slots.length + 1} を足す`, `Add bench ${s.slots.length + 1} to the workshop`), cost: costAt(i) });
        break;
      case 'worker':
        out.push({ text: t(`${heroNm(st.hero)}を作業台 ${st.slot + 1} の職人に置く`, `${heroNm(st.hero)} becomes the crafter at bench ${st.slot + 1}`) });
        break;
      case 'make': {
        const sl = s.slots[st.slot];
        const cur = sl ? benchSku(s, st.slot) : null;
        if (cur && cur !== st.x) {
          const sole = p.drop === cur;
          const later = sl?.running ? t('（いまのロットのあと）', ' (after this lot)') : '';
          out.push({ text: t(`作業台 ${st.slot + 1} を「${goodsName(cur)}」→「${goodsName(st.x)}」に替える${later}`, `Bench ${st.slot + 1}: ${goodsName(cur)} → ${goodsName(st.x)}${later}`), warn: sole });
          if (sole) out.push({ text: t(`「${goodsName(cur)}」は作らなくなる（在庫 ${stockAll(s, cur)} 個を売り切るまで）`, `${goodsName(cur)} stops being made (${stockAll(s, cur)} left to sell)`), warn: true });
        } else if (!cur) out.push({ text: t(`作業台 ${st.slot + 1} で「${goodsName(st.x)}」を作る`, `Bench ${st.slot + 1} makes ${goodsName(st.x)}`) });
        break;
      }
      case 'order':
        out.push({ text: t(`素材「${MATS[st.m]?.name ?? st.m}」を注文する（調達の品目にも入ります）`, `Order ${MATS[st.m]?.name ?? st.m} (also added to regular buying)`), cost: costAt(i) });
        break;
      case 'main':
        out.push({ text: t(`${shopNm(s, st.uid)}の主力を「${goodsName(st.x)}」にする`, `${goodsName(st.x)} becomes the main item at ${shopNm(s, st.uid)}`) });
        break;
      case 'staff':
        out.push({ text: t(`${shopNm(s, st.uid)}の従業員を ${st.n} 人にする`, `${shopNm(s, st.uid)} staff: ${st.n}`), cost: costAt(i) });
        break;
      case 'act': {
        const a = st.a;
        const cost = costAt(i);
        if (a.k === 'hire') {
          const role = a.task === 'craft' && typeof a.target === 'number' ? t(`（作業台 ${a.target + 1} の職人）`, ` (crafter, bench ${a.target + 1})`) : a.task === 'buy' ? t('（調達係）', ' (buyer)') : a.task === 'transport' ? t('（運搬係）', ' (hauler)') : '';
          out.push({ text: t(`${heroNm(a.hero)}を雇う${role}`, `Hire ${heroNm(a.hero)}${role}`), cost });
        }
        else if (a.k === 'assign' && a.task === 'craft' && typeof a.target === 'number') out.push({ text: t(`${heroNm(a.hero)}を作業台 ${a.target + 1} の職人に置く`, `${heroNm(a.hero)} becomes the crafter at bench ${a.target + 1}`) });
        else if (a.k === 'assign') {
          const post = a.task === 'buy' ? t('調達係', 'the buyer') : a.task === 'transport' ? t('運搬係', 'a hauler') : a.task === 'shop' ? t('店員', 'the clerk') : t('持ち場', 'a post');
          out.push({ text: t(`${heroNm(a.hero)}を${post}に置く`, `${heroNm(a.hero)} becomes ${post}`) });
        }
        else if (a.k === 'invest') out.push({ text: t(`「${INVEST[a.id]?.name ?? a.id}」を入れる（${nameOfB(s.buildings.find((b) => b.uid === a.uid)?.id ?? '')}）`, `Install ${INVEST[a.id]?.name ?? a.id}`), cost });
        else if (a.k === 'skill') out.push({ text: t(`パネル「${SKILL[a.id]?.name ?? a.id}」を取る`, `Take the ${SKILL[a.id]?.name ?? a.id} panel`), cost });
        else if (a.k === 'level') out.push({ text: t(`パネル「${SKILL[a.id]?.name ?? a.id}」のレベルを上げる`, `Level up ${SKILL[a.id]?.name ?? a.id}`), cost: [m.cost.money ? g(m.cost.money) : '', m.cost.rp ? `${m.cost.rp} RP` : ''].filter(Boolean).join(t('・', ' · ')) || undefined });
        else if (a.k === 'part') out.push({ text: t(`${shopNm(s, a.uid)}のアルバイトを 1 人増やす`, `One more part-timer at ${shopNm(s, a.uid)}`), cost });
        else if (a.k === 'ad') out.push({ text: t('宣伝を始める', 'Start the ad'), cost });
        else if (a.k === 'famous') out.push({ text: t(`${shopNm(s, a.uid)}に名物店主を置く`, `Celebrity shopkeeper at ${shopNm(s, a.uid)}`), cost });
        else if (a.k === 'permit') out.push({ text: t(`${s.dig ? wasteName(s.dig.sector, a.site) : ''}の発掘許可を申請する`, `Apply for the dig permit${s.dig ? ` at the ${wasteName(s.dig.sector, a.site)}` : ''}`), cost: m.cost.money ? g(m.cost.money) : t('無料', 'free') });
        break;
      }
      default:
        break;
    }
  });
  return out;
}
/** 実行のキーの字に入れる費用（「3,000 G」「40 RP」「費用なし」）。毎月の費用は別に添える */
export function costText(m: Pick<Move, 'cost'>): string {
  const xs = [m.cost.money > 0 ? g(m.cost.money) : '', m.cost.rp > 0 ? `${m.cost.rp} RP` : ''].filter(Boolean);
  return xs.length ? xs.join(t('＋', ' + ')) : t('費用なし', 'free');
}

/** 実行する（その場で打てる手だけ。plan.ts の applyPlan）。did：実際に起きたことの文。打てたら記録する */
export function runMove(s: P1State, m: Move): PlanRes {
  if (!m.plan) return { ok: false, err: 'gone', did: [] };
  const r = applyPlan(s, m.plan);
  if (r.ok) logMove(s, m);
  planReset();
  return r;
}
