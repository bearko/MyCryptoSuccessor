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
import { monthFixed, payThin } from './safepay';
import { firstDrops, firstMove } from './firsts';
import { t } from '../../i18n';
import { DEF } from '../defs';
import { DELEG, FACTORY, INVEST, MATS, P1B, PRODUCT, skuPrice, SHOP, SIDE, SKILL, UNCOMMON, aptitude, isRelic, isResearch, rpCost, sku, skuParts, unitsX, type Mat, type Sku, type Task } from './data';
import {
  DAYS,
  LOT,
  adCost,
  aptOf,
  batchOf,
  devCost,
  devDays,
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
  lotsHave,
  knownOf,
  lvOf,
  market,
  freeRanked,
  stageCaps,
  myShops,
  needFor,
  myWorkshop,
  permitFee,
  poolCap,
  poolFree,
  presentLock,
  procMats,
  procQty,
  recipeOf,
  scoutMul,
  sellEstimate,
  sellInfo,
  sellNow,
  setProcQty,
  signFee,
  siteDiggable,
  siteTopic,
  skillLock,
  speed,
  staffOf,
  stallOf,
  stockAll,
  unsellableHere,
  uptime,
  wageMul,
  wageOf,
  wasteName,
  whatIf,
  type P1State,
  type Report,
  type Stage,
  type StageIf,
  type Stall,
  type StallWhy,
  benchCount,
  fullUse,
  upCheck,
} from './model';
import { applyPlan, planCost, planOf, shopNm, type Plan, type PlanRes, type Step } from './plan';
import { goodsName, sellMoves, type SellAct, type SellMove } from './moves';
import { autoDuty, findLot, heroNm, reserveOf, runnerOf, type PropAct } from './deleg';
import { headMove } from './headmove';
import type { DeptId } from './data';
import { fromStock, storeFix } from './stock';
import { shelfGain } from './orders';
import { sourceOf } from './tariff';
import { tplDue, tplMove, tplRun, type TplPick } from './template';

// ---------------------------------------------------------------- 型

/** 実行できない・自分で選ぶ手の行き先（画面は scm.ts の moveGo が開く） */
export type MoveGo =
  /** task：人材登用で、その仕事に向いている人を先頭に（説明の窓を開いておく） */
  | { k: 'screen'; id: 'buy' | 'workshop' | 'staff' | 'hire' | 'store' | 'data' | 'ads' | 'supply'; task?: Task }
  | { k: 'shop'; uid: number }
  | { k: 'skill'; id: string }
  /** 荒れ地の吹き出し（掘る・許可を申請する） */
  | { k: 'site'; site: number }
  /** 町の長へ（研究成果の発表） */
  | { k: 'present' }
  /** 置くモード（場所は自分で決める） */
  | { k: 'build'; id: string; at?: [number, number] }
  /** 束 Q（W3H の 6 回目）：工房の建て替えの置くモード（その場で広がれる置き方から。main.ts の startRebuild） */
  | { k: 'rebuild' }
  /** 束 Q（W7F）：部長の任命の画面（その部門。おすすめの hero が選ばれた形） */
  | { k: 'head'; dept: DeptId; hero: number };

export type MoveSize = 'L' | 'M' | 'S';
export interface Move {
  /** 同じ手かどうかを見る鍵（先月の一手と比べる。「stock:Scissors」「skill:host」「build:general_store」） */
  id: string;
  /** 出どころ：立ち上げ・止まり・発表への道・細い段・研究ポイントの余り */
  src: 'setup' | 'stall' | 'goal' | 'jam' | 'rp' | 'first';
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
  /** 調達の月の量を替える手（素材 → 月の量。runMove が model.ts の setProcQty で入れる。調達の画面で「自動」に戻せる） */
  proc?: Partial<Record<Mat, number>>;
  /** 画面・置くモード・地図へ（plan が無い手・実行できない手の行き先） */
  go?: MoveGo;
  /** 実行できない理由（足りない・人がいない）。あれば実行のキーは出さず、行き先を出す */
  block?: string;
  /** お金も研究ポイントも使わず、作る物も替えない（人を置く など）：確かめなしの 1 押し */
  free?: boolean;
  /** 止まる商品がある（確かめの 1 枚で赤く出す） */
  stops?: Sku | null;
  /** 払うと、手元のお金がひと月の決まった費用（給料・維持費・予算）を切る（safepay.ts の payThin。確かめの 1 枚に出す。打てる手の中ではうしろ） */
  thin?: boolean;
  /** 同じねらいの別の道（作業台を足して作る／いまの作業台を替える） */
  alts?: Move[];
  /** 先に出す（作りすぎて工房にたまっている商品の、売る棚を増やす手。見込みの数より先に効く） */
  pri?: boolean;
  /** 束 Q（W3H の 5 回目）：束の手（同じ工程の手を、その場で何回か続けて打つ。capgo.ts の都の準備）。plan の代わり */
  run?: (s: P1State) => PlanRes;
  /** 束 Q（W3A）：前の町の型で開業（置き場所 2 つと主力。runMove が template.ts の tplStart で打つ。画面は型で開業の札で選び直せる） */
  tpl?: TplPick;
}

// ---------------------------------------------------------------- 小さな道具

const g = (v: number) => `${Math.round(v).toLocaleString('en-US')} G`;
const STAGE_NM = (k: Stage) => ({ buy: t('① 調達', '① Buy'), craft: t('② 製造', '② Craft'), haul: t('③ 物流', '③ Haul'), sell: t('④ 販売', '④ Sell') })[k];
const TASK_OF: Record<Exclude<Stage, 'sell'>, Task> = { buy: 'buy', craft: 'craft', haul: 'transport' };
const nameOfB = (id: string) => DEF[id]?.name ?? id;
const lastReport = (s: P1State) => s.reports[s.reports.length - 1];
const here = (s: P1State) => s.sector ?? 'c1';
const inTut = (s: Pick<P1State, 'tut'>) => typeof s.tut === 'number' && s.tut < 99;
/** 資金が少ない（手元がひと月の固定費の半分を切っている・マイナス） */
export const cashLow = (s: P1State) => s.money < reserveOf(s) * 0.5;
/**
 * 持ち場の無い人（休んでいる人も：置いておけば、休みが明けたら働く。起きている人を先に）。
 * 資金に余裕が戻ったら（ひと月の固定費の 2 倍より多い）、他店でバイトをしている人も「置ける人」に数える
 */
const idle = (s: P1State) => {
  const back = s.money > reserveOf(s) * 2;
  return s.staff.filter((x) => x.task == null || (back && x.task === 'side')).sort((a, b) => Number(a.task === 'side') - Number(b.task === 'side') || Number(!!a.resting) - Number(!!b.resting));
};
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
/** 払えるか（いまのお金・研究ポイントで）。費用の無い手は、資金がマイナスでも打てる */
export const canPay = (s: P1State, m: Pick<Move, 'cost'>) => (m.cost.money <= 0 || s.money >= m.cost.money) && (s.rp ?? 0) >= m.cost.rp;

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
/**
 * お店 uid の空いた棚に、これから並ぶ商品（作業台で作っている・替わる予定なのに、まだこのお店の棚に無い商品。作業台の順）。
 * later：いまのロットが終わってから替わる（予約）。棚の札に「〇〇：作業台 1 で次のロットから」と出す
 */
export function shelfComing(s: P1State, uid: number): { x: Sku; bench: number; later: boolean }[] {
  const sh = s.shops[uid];
  if (!sh) return [];
  const on = new Set(sh.shelves.filter((y): y is Sku => !!y));
  const out: { x: Sku; bench: number; later: boolean }[] = [];
  s.slots.forEach((sl, k) => {
    const x = benchSku(s, k);
    if (!x || sl.worker == null || on.has(x) || out.some((o) => o.x === x)) return;
    out.push({ x, bench: k, later: !!s.deleg?.pend?.[k] && sl.sku !== x });
  });
  return out;
}
/** 工房で出荷を待つ商品がたまって、調達係が買い付けを控えている（model.ts の step と同じ見方） */
export function backlogOf(s: P1State): { on: boolean; waiting: number; limit: number } {
  const onShelf = new Set(myShops(s).flatMap((b) => s.shops[b.uid]?.shelves ?? []));
  const waiting = (Object.entries(s.stock) as [Sku, number][]).reduce((a, [x, n]) => a + (onShelf.has(x) ? (n ?? 0) : 0), 0);
  const haulers = s.staff.filter((x) => x.task === 'transport').length;
  const limit = Math.max(unitsX(20), 2 * cartCap(s) * cartsOf(s) * Math.max(1, haulers));
  return { on: waiting >= limit, waiting, limit };
}

/** 置き場所の半分より多くを、できた商品が占めている（置き場所がいっぱいの理由が、素材ではなく作りすぎ） */
export const fullOfGoods = (s: P1State) => goodsRoom(Object.values(s.stock).reduce<number>((a, n) => a + (n ?? 0), 0)) > poolCap(s) * 0.5;
/**
 * 止まり st から、案内が指す段：作りすぎ（backlog）と、商品でいっぱいの置き場所は「売る力が細い」ので、実際に細い段（realJam）。
 * 素材でいっぱいの置き場所は ① 調達（止まっている段そのまま）
 */
const stageOfStall = (s: P1State, st: Stall | null): Stage => (st && st.why !== 'backlog' && !(st.why === 'full' && fullOfGoods(s)) ? st.stage : realJam(s));

/**
 * いま止めている理由（落ち着いた見方）。model.ts の stallOf は「いまこの瞬間」なので、月の途中の一瞬の素材待ちでも返る
 * （上の帯の札がちらつく）。続く止まりだけを数える：
 * - 人がいない・作る物が無い・売り場に人がいない・棚が空 → いつも
 * - 素材待ち・置き場所・作りすぎ・休み → 計画中（月末ポーズ）か、工房がまる 3 日以上止まっている（今月。月のはじめは先月）
 */
export function stallNow(s: P1State): Stall | null {
  const st = stallOf(s);
  if (!st) return null;
  if (s.monthPause || st.why === 'none' || st.why === 'noworker' || st.why === 'nomake' || st.why === 'noclerk' || st.why === 'empty') return st;
  const L = s.flags.stops;
  // 止まりの記録がまだ無い（前の版のセーブ）：先月まる 1 か月なにも作れていなければ、続く止まり
  if (!L) return (lastReport(s)?.flow?.made ?? 1) <= 0 ? st : null;
  if (L.at !== here(s)) return null;
  const cur = L.rep === s.reports.length ? L : null;
  const last = L.rep === s.reports.length - 1 ? L : cur?.last;
  return (cur?.all ?? 0) >= 3 || ((cur?.days ?? 0) < 3 && (last?.all ?? 0) >= 3) ? st : null;
}

/** 棚がからのお店（売り場に人がいて、並べる品も決まっているのに、どの棚の品も 1 個も無い）があるか */
export function dryShop(s: P1State, atWs = false): boolean {
  return myShops(s).some((b) => {
    const sh = s.shops[b.uid];
    if (!sh || (sh.staff == null && sh.part <= 0) || !sh.shelves.some((x) => x)) return false;
    if (!sh.shelves.every((x) => !x || (sh.shelf[x] ?? 0) + (sh.storage[x] ?? 0) <= 0)) return false;
    // atWs：その棚の品が工房にある（運べば並ぶ）お店だけ。作られなくなった品の棚は、運んでも並ばない（販売の手：並べ替え）
    return !atWs || sh.shelves.some((x) => !!x && (s.stock[x] ?? 0) > 0);
  });
}
/**
 * 実際に細い段（軽い見方：在庫と先月の売れた数だけ）。「ひと月に流せる数」（jamOf）は能力の見積もりなので、
 * お店に品が余っているのに「物流が細い」「製造が細い」と出ることがある。品のありかで確かめる：
 * - 工房に出荷待ちの品（5 ロットぶん以上）があるのに、棚がからのお店がある → 運ぶ力が細い（③ 物流。品はあるのに届いていない）
 * - お店に 1 週間ぶん以上の品があり、会社ぜんたいで半月ぶん以上ある → 売る力が細い（④ 販売）
 * - ほかは能力の見積もりのまま（jamOf）
 */
export function realJam(s: P1State): Stage {
  const bn = jamOf(s);
  const sold = lastReport(s)?.flow?.sold ?? 0;
  if (sold <= 0) return bn;
  const day = sold / DAYS;
  let inShops = 0;
  for (const b of myShops(s)) {
    const sh = s.shops[b.uid];
    for (const x of sh?.shelves ?? []) if (x) inShops += (sh.shelf[x] ?? 0) + (sh.storage[x] ?? 0);
  }
  const atWs = Object.values(s.stock).reduce<number>((a, n) => a + (n ?? 0), 0);
  // 束 Q（W3B）：棚の品が工房にあるときだけ（前は、作られなくなった品の棚のお店が 1 軒あると、毎月「物流が細い」になり、
  // 案内が物流のパネルばかり出した。案内に従う人がヤツカノタウンで売上 25 万 G のまま止まった原因の 1 つ）
  if (atWs >= unitsX(20) && dryShop(s, true)) return 'haul';
  if (bn === 'sell') return bn;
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
    // 束 Q（W3H の 3 回目）：同じ種類の手（復刻品を棚に・お店ごとの棚）は、品やお店が替わっても同じ手として見る（moveKind）
    const b = log.find((x) => moveKind(x.id) === moveKind(a.id) && x.rep === a.rep - 1);
    if (!b) continue;
    const da = resultOf(s, a);
    const db = resultOf(s, b);
    if (da != null && db != null && missed(a, da) && missed(b, db)) out.add(a.id).add(moveKind(a.id));
  }
  return out;
}
/**
 * 束 Q（W3H の 3 回目）：手の種類（効かなかった手を外すときの鍵）。案内に従う人は「復刻品を棚に」を、品とお店を替えて何か月も続けていた
 * （id が「stock:Relic-3005@108」「stock:Relic-3117@111」と毎月違うので、2 か月続けて効かなくても外れなかった）
 */
export const moveKind = (id: string) => (id.startsWith('stock:Relic-') ? 'stock:Relic' : id.replace(/@\d+$/, ''));
/** 効かなかった手（その手か、同じ種類の手） */
const isStale = (stale: Set<string>, id: string) => stale.has(id) || stale.has(moveKind(id));

/** 止まっていた理由 → 直す画面（月次報告の「下がった理由」のキー） */
const stopGo = (why: StopWhy): MoveGo => (why === 'mats' || why === 'nobuyer' ? { k: 'screen', id: 'buy' } : why === 'noworker' || why === 'rest' || why === 'money' ? { k: 'screen', id: 'staff' } : why === 'nomake' ? { k: 'screen', id: 'workshop' } : { k: 'screen', id: 'supply' });
/**
 * 月次報告の 1 枚目に出す行（束 Q・W1A の 5）。いちばん新しい締めの報告のときだけ。
 * - why：売上が先月より落ちた月の理由 1 行（「糸切り鋏の台が 12 日止まった：鉄が足りない」）と、そこへ行く先。
 *   止まっていた日数（作業台 1 台が 5 日以上）→ 他社の反撃・巻き返し → 売れた数の減り
 * - last：先月の一手 → 結果（「先月の一手「〇〇」→ 売れた数 +132 個（見込み +120・見込みどおり）」）
 */
export function monthNote(s: P1State, r: Report): { why?: { text: string; go: MoveGo }; last?: { text: string; tone: 'good' | 'bad' | 'even' } } {
  const out: ReturnType<typeof monthNote> = {};
  if (inTut(s) || r !== lastReport(s)) return out;
  const prev = s.reports[s.reports.length - 2];
  if (prev && r.revenue < prev.revenue * 0.97) {
    const p = topStop(s);
    if (p && p.days >= 5) out.why = { text: stopText(p), go: stopGo(p.why) };
    else if (r.rally || r.comeback) out.why = { text: t(`他社（${(r.rally ?? r.comeback)!.by}）が反撃を始めました`, `A rival (${(r.rally ?? r.comeback)!.by}) struck back`), go: { k: 'screen', id: 'supply' } };
    else if (r.flow && prev.flow && r.flow.sold < prev.flow.sold) out.why = { text: t(`売れた数が ${prev.flow.sold} → ${r.flow.sold} 個に減りました`, `Units sold fell from ${prev.flow.sold} to ${r.flow.sold}`), go: { k: 'screen', id: 'supply' } };
  }
  const lm = lastMoveResult(s);
  if (lm) {
    const d = `${lm.d >= 0 ? '+' : '−'}${Math.abs(Math.round(lm.d))}`;
    const est = lm.units > 0 ? t(`見込み +${lm.units}・`, `est. +${lm.units}, `) : '';
    const verdict = lm.hit ? t('見込みどおり', 'as expected') : lm.miss ? t('効きませんでした', 'no effect') : t('見込みより小さめ', 'below the estimate');
    out.last = { text: t(`先月の一手「${lm.title}」→ 売れた数 ${d} 個（${est}${verdict}）`, `Last month’s move “${lm.title}” → units sold ${d} (${est}${verdict})`), tone: lm.hit ? 'good' : lm.miss ? 'bad' : 'even' };
  }
  return out;
}
/**
 * 買った素材の数を「その素材で作れる商品の数」に直す（月次報告・SCM の流れの棒。調達だけ単位が違って、いつも最小に見えたのを直す）。
 * いまの作業台の体制の平均（1 ロットの商品の数 ÷ 1 ロットの素材の数）。作る物が無ければ、そのまま
 */
export function boughtAsGoods(s: P1State, bought: number): number {
  let units = 0;
  let mats = 0;
  for (const sl of s.slots) {
    if (!sl.sku) continue;
    units += batchOf(sl.sku, s);
    mats += Object.values(recipeOf(sl.sku)).reduce<number>((a, q) => a + (q ?? 0), 0);
  }
  return mats > 0 ? Math.round((bought * units) / mats) : bought;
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

/**
 * 束 Q（W3H の 4 回目・所見 W5Q3-11）：空いている持ち場（作る物の決まった作業台・人のいない開いたお店・調達係・運搬係）に、
 * 待機中の人をまとめて置く 1 手。持ち場が 2 つ以上・待機中の人が 2 人以上のとき（1 人ずつ置く手より先）。
 * 人は持ち場ごとに、その仕事に向いている順（freeRanked と同じ選び方。作業台は作れる人だけ）。どの町でも・都でも
 */
export function idleBatchMove(s: P1State): Move | null {
  if (inTut(s)) return null;
  const free = freeRanked(s, 'shop');
  if (free.length < 2) return null;
  const posts: { task: Task; target: number | string | null; x?: Sku }[] = [];
  s.slots.forEach((sl, k) => {
    if (sl.sku && sl.worker == null) posts.push({ task: 'craft', target: k, x: sl.sku });
  });
  for (const b of myShops(s)) if (b.left <= 0 && s.shops[b.uid] && s.shops[b.uid].staff == null) posts.push({ task: 'shop', target: b.uid });
  if (myWorkshop(s) && !s.staff.some((x) => x.task === 'buy') && procMats(s).some(({ m }) => hasRoute(s, m))) posts.push({ task: 'buy', target: null });
  const haulers = s.staff.filter((x) => x.task === 'transport').length;
  for (let k = haulers; k < Math.ceil(myShops(s).filter((b) => b.left <= 0).length / 2); k++) posts.push({ task: 'transport', target: null });
  if (posts.length < 2) return null;
  const used = new Set<number>();
  const steps: Step[] = [];
  for (const p of posts) {
    const h = freeRanked(s, p.task).find((st) => !used.has(st.hero) && (p.task !== 'craft' || [null, 'mats', 'full'].includes(craftCheck(s, p.x!, st.hero))));
    if (!h) continue;
    used.add(h.hero);
    steps.push({ k: 'act', a: { k: 'assign', hero: h.hero, task: p.task, target: p.target } });
  }
  if (steps.length < 2) return null;
  const n = steps.length;
  return { ...withPlan(s, mk({ id: 'assign:batch', src: 'stall', stage: 'craft', why: t(`空いている持ち場が ${posts.length} か所あります`, `${posts.length} posts are open`), title: t(`待機中の ${n} 人を、空いている持ち場に置く`, `Put ${n} waiting staff on open posts`) }), manual(steps)), free: true };
}
/** 束 Q（W8C）：手順を並べた手（都の手を capgo.ts で組む。費用と「足りない」は plan.ts の見積もり） */
export const stepMove = (s: P1State, m: Partial<Move> & Pick<Move, 'id' | 'src' | 'stage' | 'title' | 'why'>, steps: Step[]): Move => withPlan(s, mk(m), manual(steps));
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
export function hireFor(s: P1State, task: Task): number | null {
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
    return { k: 'none', steps: [], why: t('作業台に置く人がいません（待機中の人も、雇える候補もいない）', 'Nobody to put on a bench (no idle hero, no candidate)'), ...(swap ? { swap } : {}) };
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
  // 品の名前は、棚・作業台の画面と同じ名前（Sku で呼ぶ：「糸切り鋏」。案と商品で名前がずれないように）
  const nm = m.key ? goodsName(sku(m.key, s.dev.includes(m.key) && (s.tier ?? 'C') !== 'C' ? 'U' : 'C')) : '';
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
      // もう作っている（か在庫がある）商品を、空いた棚に並べるだけ：棚は製造に合わせて自動で並ぶので、打つ手は無い
      // （押しても何も起きない手を「いちばんの案」にしない。前は、棚を足した次の月も同じ案が出た）
      if (mkr.k === 'ok' && !add) return null;
      const swapMove = mkr.swap
        ? withPlan(
            s,
            mk({ ...base, id, title: t(`いまの作業台 ${mkr.swap.slot + 1} を「${nm}」に替えて並べる`, `Switch bench ${mkr.swap.slot + 1} to ${nm} and stock it`), stops: mkr.swap.stops, trade: [t(`「${goodsName(mkr.swap.stops)}」は作らなくなります（在庫を売り切ったら棚から消えます）`, `${goodsName(mkr.swap.stops)} will no longer be made (it leaves the shelf once sold out)`)] }),
            stockPlanOf(s, act, mkr.swap.steps, mkr.swap.stops),
          )
        : null;
      if (mkr.k === 'none') return mk({ ...base, id, title, block: mkr.why ?? t('作り手がいません', 'Nobody can make it'), go: { k: 'screen', id: has(s, 'hire') && !s.hirePool.length ? 'workshop' : 'hire' }, ...(swapMove ? { alts: [swapMove] } : {}) });
      const trade: string[] = [];
      // 束 Q（W3H の 2 回目・所見 W5Q3-05）：作業台を足して作るときは、題も束の中身に合わせる（前は題が棚の話だけで、払うのは棚と作業台と雇う人の束だった）
      const benchBuy = mkr.k === 'bench' && (mkr.steps ?? []).some((st) => st.k === 'bench');
      const title2 =
        mkr.k !== 'bench'
          ? title
          : benchBuy
            ? add
              ? t(`作業台と棚を足して「${nm}」を作って並べる`, `Add a bench and a shelf to make and stock ${nm}`)
              : t(`作業台を足して「${nm}」を作って並べる`, `Add a bench to make and stock ${nm}`)
            : add
              ? t(`${shop}に棚を足して「${nm}」を作って並べる`, `Add a shelf at ${shop}; make and stock ${nm}`)
              : t(`「${nm}」を作って${shop}に並べる`, `Make ${nm} and stock it at ${shop}`);
      if (mkr.k === 'bench') trade.push(mkr.hire ? t(`作業台を 1 つ使い、${heroNm(mkr.hero!)}を雇います（月給が増えます）`, `Uses a bench and hires ${heroNm(mkr.hero!)} (adds a salary)`) : t(`作業台を 1 つ使い、${heroNm(mkr.hero!)}を職人に置きます`, `Uses a bench; ${heroNm(mkr.hero!)} becomes its crafter`));
      if (mkr.k === 'dup') trade.push(t(`作業台 ${mkr.slot! + 1} の作る物が替わります（同じ商品はほかの台でも作っています）`, `Bench ${mkr.slot! + 1} changes product (another bench still makes the old one)`));
      return withPlan(s, mk({ ...base, id, title: title2, trade, ...(swapMove ? { alts: [swapMove] } : {}) }), stockPlanOf(s, act, mkr.steps, null));
    }
    case 'shop': {
      // 束 Q（所見 W5Q1-01）：工事中のお店があるあいだは、次のお店を勧めない（建てた直後も同じ「2 軒目のお店を建てる」が出つづけた。
      // 建てれば 3 軒目になる。完成して人を置いてから、次の 1 軒）
      if (shopInWork(s)) return null;
      // 束 Q（所見 W5Q1-04）：作る力に比べてお店が多すぎるときは、次のお店を勧めない（職人 1 人の会社に、毎月 1 軒ずつ 10 軒まで建てさせた）
      if (shopsEnough(s)) return null;
      const at = m.at;
      const ok = canBuild(s, 'general_store');
      const mv = mk({ ...base, id: 'build:general_store', title: myShops(s).length >= 2 ? t('次のお店を建てる', 'Build another shop') : t('2 軒目のお店を建てる', 'Build a 2nd shop'), cost: { money: m.cost, rp: 0, monthly: m.monthly }, trade: [t('近いお店どうしはお客さんを取り合います', 'Shops close together share customers'), t(`毎月 ${g(m.monthly)}（維持費と売り場の人）`, `${g(m.monthly)}/mo (upkeep and floor staff)`), ...clerkNote(s)], go: { k: 'build', id: 'general_store', ...(at ? { at } : {}) } });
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
      return withPlan(s, mk({ ...base, id: `ad:${a.id}`, title: t('宣伝を出す', 'Run an ad'), cost: { money: adCost(s, a.id), rp: 0, monthly: 0 }, trade: [t('期間が終わると、効果も終わります', 'The effect ends with the run')] }), planOf(s, [a as PropAct]));
    default: {
      // パネル（接客の研修・VMD・ゴールデンゾーン）
      if (!a || a.k !== 'skill') return null;
      return skillMove(s, a.id, src, 'sell', why, m.units);
    }
  }
}
/**
 * いちばん強いお店のほかのお店にも、棚を足して、もう作っている商品を並べる手（moves.ts の sellMoves は、いちばん強いお店の棚 +1 だけを見る）。
 * 2 軒目からのお店が主力 1 品だけのまま、ほかの商品が工房にたまって買い付けが止まる・主力が届かず棚が空になる、を防ぐ（売る棚を増やす）。
 * 並ぶ品は、棚を製造に合わせる決まり（model.ts の syncShelves）と同じ：作っていて在庫がある商品のうち、そのお店にまだ無いもの（作業台の順）
 */
function shelfMoves(s: P1State, why: string, bal: GoodsBal[]): Move[] {
  const out: Move[] = [];
  for (const b of myShops(s)) {
    const sh = s.shops[b.uid];
    if (!sh || (sh.staff == null && sh.part <= 0) || !sh.shelves.length || sh.shelves.some((y) => !y)) continue;
    const r = s.slots
      .map((sl, k) => (sl.worker != null ? benchSku(s, k) : null))
      .filter((x, i, a): x is Sku => !!x && a.indexOf(x) === i && !sh.shelves.includes(x))
      .map((x) => bal.find((y) => y.x === x))
      .find((y): y is GoodsBal => !!y && y.at > 0);
    if (!r) continue;
    const gn = shelfGain(s, b.uid, r.x);
    if (!gn || !gn.add || gn.units <= unitsX(0.5)) continue;
    // 作りすぎ（在庫が 2 か月ぶん以上・工房に出荷待ちの上限の半分以上）の商品は、先に出す：工房にたまった品が買い付けを止めるので、売る棚を増やすのが先
    const pile = r.all >= r.sell * 2 || r.at >= backlogOf(s).limit * 0.5;
    const [key, rar] = skuParts(r.x);
    const nm = goodsName(r.x);
    const shop = shopNm(s, b.uid);
    out.push(
      withPlan(
        s,
        mk({ id: `stock:${key}@${b.uid}`, src: 'jam', stage: 'sell', why, units: gn.units, size: sizeOf(s, gn.units), ...(pile ? { pri: true } : {}), title: t(`${shop}に棚を 1 段足して「${nm}」も並べる`, `Add a shelf at ${shop} and stock ${nm} too`), trade: [t(`「${nm}」はもう作っています（工房に ${r.at} 個）。売る棚が増えます`, `${nm} is already being made (${r.at} at the workshop). It gets one more shelf to sell from`)] }),
        stockPlanOf(s, { k: 'stock', uid: b.uid, key, rar: rar as 'C' | 'U', idx: -1, add: true }, [], null),
      ),
    );
  }
  return out.sort((a, b) => Number(!!b.pri) - Number(!!a.pri) || b.units - a.units).slice(0, 2);
}
/**
 * 販売に効くパネル（いま取れるもののうち、取ると売れる数が増えるもの。効き目の大きい順に 3 枚まで）。
 * moves.ts の sellMoves は接客の研修・VMD・ゴールデンゾーン・名物店主だけを見るので、ほかのパネルをここで見る
 * （勝ち筋はパネルなのに、案内が「お店」と「アルバイト」に偏らないように。所見 R2-06）
 */
function sellPanels(s: P1State, skip: Set<string>, why: string): Move[] {
  if (!myShops(s).some((b) => s.shops[b.uid]?.shelves.some((x) => x))) return [];
  const base = sellNow(s).units;
  const out: { id: string; units: number }[] = [];
  for (const k of Object.values(SKILL)) {
    if (k.big || k.train || skip.has(k.id) || !canTake(s, k.id)) continue;
    const u = sellNow({ ...s, skills: [...s.skills, k.id] }).units - base;
    if (u > unitsX(0.5)) out.push({ id: k.id, units: u });
  }
  return out
    .sort((a, b) => b.units - a.units)
    .slice(0, 3)
    .map((x) => skillMove(s, x.id, 'jam', 'sell', why, x.units))
    .filter((m): m is Move => !!m);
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
      if (P1B[m.id]?.kind === 'shop' && (shopInWork(s) || (m.id === 'general_store' && shopsEnough(s)))) return null;
      const lot = findLot(s, m.id);
      const mv = mk({ ...base, id: `build:${m.id}`, title: t(`${nameOfB(m.id)}を建てる`, `Build a ${nameOfB(m.id)}`), cost: { money: m.cost, rp: 0, monthly: P1B[m.id]?.upkeep ?? 0 }, trade: [...(P1B[m.id]?.upkeep ? [t(`毎月 ${g(P1B[m.id].upkeep)}（維持費）`, `${g(P1B[m.id].upkeep)}/mo upkeep`)] : []), ...(P1B[m.id]?.kind === 'shop' ? clerkNote(s) : [])], go: { k: 'build', id: m.id, ...(lot ? { at: [lot[0], lot[1]] as [number, number] } : {}) } });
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
export function personMove(s: P1State, stage: Exclude<Stage, 'sell'>, src: Move['src'], why: string, units: number, slot?: number): Move | null {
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
    return { ...withPlan(s, mk({ ...base, id: `assign:${task}`, title: t(`待機中の${heroNm(hero)}を${post}に置く`, `Put idle ${heroNm(hero)} to work as ${post}`) }), manual([step, ...more])), free: true };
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
  if (hero == null && cand == null) return mk({ ...base, title: t(`作業台を足して「${nm}」を作る`, `Add a bench for ${nm}`), cost: { money: cost, rp: 0, monthly: 0 }, block: t('作業台に置く人がいません（待機中の人も、雇える候補もいない）', 'Nobody to put on a bench (no idle hero, no candidate)'), go: { k: 'screen', id: 'hire' } });
  const steps: Step[] = [{ k: 'bench' }, hero != null ? benchHero(slot, hero) : { k: 'act', a: { k: 'hire', hero: cand!, task: 'craft', target: slot } }, { k: 'make', slot, x: need.x }, ...ordersFor(s, need.x)];
  const who = hero ?? cand!;
  return withPlan(s, mk({ ...base, title: t(`作業台を足して、${heroNm(who)}が「${nm}」を作る`, `Add a bench; ${heroNm(who)} makes ${nm}`), trade: hero == null ? [t(`${heroNm(who)}を雇います（月給が増えます）`, `Hires ${heroNm(who)} (adds a salary)`)] : [] }), manual(steps));
}

/**
 * 束 Q（W3H の 6 回目）：工房を町工場（次は大工場）に建て替える手（段 FACTORY1a の今ある建て替えを、案内が勧めるだけ）。
 * 自動プレイ（sim.ts：作業台が全部うまり、製造の詰まりが 2 か月続いたら）と同じ考え方：作業台の投資が終わり（2 段目まで）、
 * 作業台が全部うまっていて、作る数が売れる数に足りない月が 2 か月続いた（先月・先々月の締めで、作った数 < 売れた数）。
 * Common・Uncommon の町では出さない（最初の町の資金を枯らさない）。払うと手元が薄くなるなら出さない（thinNow）
 */
export function factoryMove(s: P1State, src: Move['src'], why?: string): Move | null {
  // Rare の町から（Uncommon で出すと、月 1 手の人のヤツカノタウンが 1 シード 4 か月延びた：計測 w3h6-a-weak）
  if ((s.tier ?? 'C') === 'C' || s.tier === 'U') return null;
  const up = upCheck(s);
  if (!up.lv || (up.err && up.err !== 'money')) return null;
  if (s.slots.length < benchCount(s) || !s.slots.every((x) => x.worker != null && !!x.sku)) return null;
  const rs = s.reports.slice(-2);
  if (rs.length < 2 || !rs.every((r) => !!r.flow && r.flow.made < r.flow.sold)) return null;
  if (thinNow(s, up.cost)) return null;
  const plus = FACTORY.bench[up.lv] - FACTORY.bench[up.lv - 1];
  // 束 Q（W3H の 7 回目）：増える作業台のぶん、素材が月に何個多く要るか（いまの作業台 1 台あたりの月の量 × 増える台）
  const use = Object.values(fullUse(s)).reduce((a, n) => a + (n ?? 0), 0);
  const more = Math.round((use / Math.max(1, s.slots.length)) * plus);
  const nm = up.lv === 2 ? t('大工場', 'a big factory') : t('町工場', 'a town factory');
  const mv = mk({
    id: `factory:${up.lv}`,
    src,
    stage: 'craft',
    why: why ?? t('作業台が全部うまっていて、作る数が売れる数に足りません', 'Every bench is busy and you make fewer than you sell'),
    title: t(`工房を${nm}に建て替える（作業台 +${plus}）`, `Rebuild the workshop into ${nm} (+${plus} bench${plus > 1 ? 'es' : ''})`),
    cost: { money: up.cost, rp: 0, monthly: 0 },
    trade: [t(`工事は ${up.days} 日。そのあいだも工房は動きます`, `Works take ${up.days} days; the workshop keeps running meanwhile`), ...(more > 0 ? [t(`素材は月 ${more.toLocaleString('en-US')} 個多く要ります（調達係・倉庫も）`, `Needs ${more.toLocaleString('en-US')} more materials a month (buyers and storage too)`)] : []), t('置く場所は地図で自分で決めます（その場で広げる置き方から）', 'You pick the spot on the map (growing in place comes first)')],
    go: { k: 'rebuild' },
  });
  if (s.money < up.cost) mv.block = t(`資金があと ${g(up.cost - s.money)} 足りません`, `${g(up.cost - s.money)} short`);
  return mv;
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
/**
 * 置き場所が素材でいっぱいの手：止まっている作業台で、いまある素材を商品にして使い切る（費用なし。作り終えたら、いまの商品に戻る）。
 * 置き場所がいっぱいのあいだ、ふだんの製造は始められないが、使い切りの製造は始められる（model.ts の craftCheck の useUp）。
 * 資金が足りなくて倉庫を建てられないときも、これで流れが戻る。作る商品は、工房の「いまの素材で作れる」のおすすめと同じ決め方（stock.ts の fromStock）。
 * 作業台は、売れる見込みのいちばん小さい商品の台（主力の台を先に使わない）。棚に並べられない商品は選ばない
 */
function useUpMove(s: P1State, why: string, bal: GoodsBal[]): Move | null {
  const sellOf = (x: Sku | null) => (x ? (bal.find((r) => r.x === x)?.sell ?? 0) : 0);
  const benches = s.slots
    .map((sl, k) => ({ sl, k }))
    .filter(({ sl, k }) => sl.worker != null && !sl.running && sl.back === undefined && !s.deleg?.pend?.[k])
    .sort((a, b) => Number(!!staffOf(s, a.sl.worker!)?.resting) - Number(!!staffOf(s, b.sl.worker!)?.resting) || sellOf(a.sl.sku) - sellOf(b.sl.sku) || b.k - a.k);
  const shops = myShops(s).filter((b) => s.shops[b.uid] && (s.shops[b.uid].staff != null || s.shops[b.uid].part > 0));
  const room = shops.some((b) => s.shops[b.uid].shelves.some((y) => !y));
  const onShelf = (x: Sku) => shops.some((b) => s.shops[b.uid].shelves.includes(x));
  for (const { sl, k } of benches) {
    const pick = fromStock(s, sl.worker).find((q) => !q.no && q.lots > 0 && q.x !== sl.sku && (room || onShelf(q.x)) && craftCheck(s, q.x, sl.worker, true) == null);
    if (!pick) continue;
    const st = staffOf(s, sl.worker!);
    const v = st ? Math.max(1e-6, speed(st, 'craft', s) * uptime(s, st)) : 1;
    const days = Math.max(1, Math.round((pick.lots * craftDays(s, pick.x)) / v));
    const mats = Object.values(recipeOf(pick.x)).reduce<number>((a, q) => a + (q ?? 0), 0) * pick.lots;
    const units = Math.min(pick.units, pick.sell);
    const back = sl.sku ? t(`作り終えたら「${goodsName(sl.sku)}」に戻ります`, `Then the bench returns to ${goodsName(sl.sku)}`) : '';
    return withPlan(
      s,
      mk({
        id: `useup:${skuParts(pick.x)[0]}`,
        src: 'stall',
        stage: 'buy',
        why,
        units,
        size: sizeOf(s, units),
        title: t(`作業台 ${k + 1} で、いまある素材を「${goodsName(pick.x)}」にして使い切る`, `Bench ${k + 1}: turn stored materials into ${goodsName(pick.x)}`),
        trade: [t(`素材 ${mats} 個で ${pick.units} 個作ります（およそ ${days} 日）。置き場所が空いて、買い付けが戻ります`, `${mats} materials become ${pick.units} units (about ${days} days). Storage frees up and buying resumes`), back].filter(Boolean),
      }),
      manual([{ k: 'useup', slot: k, x: pick.x }]),
    );
  }
  return null;
}
export function storeMove(s: P1State, src: Move['src'], why: string): Move | null {
  const fx = storeFix(s);
  if (!fx) return null;
  if (fx.k === 'build') {
    const mv = mk({ id: `build:${fx.id}`, src, stage: 'buy', why, title: t(`${nameOfB(fx.id)}を建てる（置き場所 +${fx.room}）`, `Build a ${nameOfB(fx.id)} (storage +${fx.room})`), cost: { money: fx.cost, rp: 0, monthly: fx.monthly }, trade: fx.monthly ? [t(`毎月 ${g(fx.monthly)}（維持費）`, `${g(fx.monthly)}/mo upkeep`)] : [], go: { k: 'build', id: fx.id, at: [fx.lot[0], fx.lot[1]] } });
    if (s.money < fx.cost) mv.block = t(`資金があと ${g(fx.cost - s.money)} 足りません`, `${g(fx.cost - s.money)} short`);
    return mv;
  }
  return withPlan(s, mk({ id: `invest:${fx.k}`, src, stage: 'buy', why, title: fx.k === 'rack' ? t(`倉庫を強化する（置き場所 +${fx.room}）`, `Upgrade the warehouse (storage +${fx.room})`) : t(`物流拠点の保管を強化する（置き場所 +${fx.room}）`, `Upgrade hub storage (+${fx.room})`) }), planOf(s, [{ k: 'invest', id: fx.k, uid: fx.uid }]));
}
/**
 * 束 Q（W3G）：作業台が作っている商品の素材で、ルートの無いもの（この町の問屋で買えず、仕入れ先のとなり町も選んでいない）。
 * 調達の段の数字（stageCaps）はその素材を 0 と数えるので、詰まりが ① 調達のまま動かない（ヤツカノタウンの宝石・グリーン・マウスの布ほか）
 */
export function routeGaps(s: P1State): Mat[] {
  const need = new Map<Mat, number>();
  s.slots.forEach((sl, k) => {
    const x = sl.worker != null ? benchSku(s, k) : null;
    if (!x) return;
    for (const [m, q] of Object.entries(recipeOf(x)) as [Mat, number][]) if (!hasRoute(s, m) && !sourceOf(s, m)) need.set(m, (need.get(m) ?? 0) + (q ?? 0));
  });
  return [...need.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m);
}
/** ルートの無い素材が手元に 1 ロットぶんも無く、その素材の要る作業台が作れない */
export function routeStuck(s: P1State): boolean {
  const gaps = routeGaps(s);
  if (!gaps.length) return false;
  return s.slots.some((sl, k) => {
    const x = sl.worker != null ? benchSku(s, k) : null;
    if (!x) return false;
    const r = recipeOf(x);
    return gaps.some((m) => (r[m] ?? 0) > 0 && (s.mats[m] ?? 0) < (r[m] ?? 0));
  });
}
/** パネルを順に全部取れるか（研究ポイント・お金。お金は払ったあとも手元にひと月の固定費の半分が残る） */
function chainOk(s: P1State, chain: string[]): boolean {
  const c = { ...s, skills: [...s.skills], routes: [...s.routes] } as P1State;
  for (const id of chain) {
    const k = SKILL[id];
    if (!k || skillLock(c, k) !== null) return false;
    if (isResearch(k)) c.rp = (c.rp ?? 0) - rpCost(k);
    else c.money -= k.cost;
    c.skills.push(id);
  }
  return c.money >= reserveOf(s) * 0.5 || c.money >= s.money;
}
/** ルートのパネル（布 → 紙 → 宝石）のうち、その素材のルートまでに取るもの（取った物は除く。前のパネルから順に） */
function routeChain(s: P1State, m: Mat): string[] {
  const out: string[] = [];
  let id: string | undefined = `route_${m}`;
  for (let n = 0; id && SKILL[id] && n < 6; n++) {
    if (!has(s, id)) out.unshift(id);
    id = SKILL[id].requires?.find((r) => r.startsWith('route_'));
  }
  return out;
}
/**
 * 束 Q（W3G）：素材のルートを開く手（その場で実行できる）。
 * - ルートのパネル（前のパネルから順に。いまの資金で全部取れるとき）：すぐ買えるようになる
 * - 手空きの人にルートを開拓してもらう（費用なし。開拓の日数のあと開く）：パネルを取れないとき
 * どちらも無ければ null（前は「調達を見直す」＝調達の画面を開くだけで、押しても直らなかった）
 */
function routeMove(s: P1State, src: Move['src'], why?: string): Move | null {
  const m = routeGaps(s)[0];
  if (!m) return null;
  const nm = MATS[m]?.name ?? m;
  const w = why ?? t(`${nm}のルートが無く、作業台が止まっています`, `No ${nm} route; a bench is idle`);
  const users = s.slots.map((_sl, k) => benchSku(s, k)).filter((x): x is Sku => !!x && Object.keys(recipeOf(x)).includes(m));
  const units = users.reduce((a, x) => a + (goodsBalance(s).find((r) => r.x === x)?.sell ?? 0), 0);
  const base = { src, stage: 'buy' as const, why: w, units, size: sizeOf(s, units), id: `route:${m}` };
  const chain = routeChain(s, m);
  // パネル：写しで順に取れるか（前のパネルを取れば次が開く。ルートのパネルは研究ポイントのものと、お金のものがある）
  if (chain.length && chainOk(s, chain)) {
    const names = chain.map((id) => `「${SKILL[id].name}」`).join('→');
    return withPlan(s, mk({ ...base, title: t(`${nm}のルートを開く`, `Open a ${nm} route`), trade: [t(`パネル${names}を取ります。その日から、調達係が「${nm}」を買えます`, `Takes ${chain.map((id) => SKILL[id].name).join(' → ')}; your buyer can buy ${nm} from that day`)] }), planOf(s, chain.map((id) => ({ k: 'skill', id }) as PropAct)));
  }
  // 開拓：手空きの人（休んでいない人を先に）
  const days = Math.round(MATS[m].exploreDays * scoutMul(s));
  const hero = idleFor(s, 'explore');
  if (hero != null && days > 0) {
    const st = staffOf(s, hero);
    const d = Math.max(1, Math.round(days / Math.max(0.2, st ? speed(st, 'explore', s) : 1)));
    return { ...withPlan(s, mk({ ...base, title: t(`${nm}のルートを開拓する`, `Scout a ${nm} route`), trade: [t(`待機中の${heroNm(hero)}がおよそ ${d} 日で開きます（費用なし）`, `Idle ${heroNm(hero)} opens it in about ${d} days (free)`)] }), manual([{ k: 'act', a: { k: 'assign', hero, task: 'explore', target: m } }])), free: true };
  }
  return null;
}
/**
 * 束 Q（W3G）：アンコモンの町から、いま作っている商品をアンコモンにする手（単価 ×2.5・売り場の引き寄せ ×1.3。data.ts の UNCOMMON）。
 * 前は案内に無く、案内に従う人は Uncommon・Rare の町でもコモンの商品と復刻品だけを売り、1 位の他社の 1/4〜2/3 で止まった。
 * - 開発が済んでいて、作業台の職人の適性が足りる：その作業台の作る物をアンコモンに替える（費用なし。棚は製造に合わせて並び替わる）
 * - 開発がまだ：（魔法の釜が無ければ取って）商品開発を始める（10 日。済んだら上の手が出る）
 * 売れる見込みの大きい商品から。作る物を仕組み・リーダーが決めているあいだは出さない（戻される）
 */
/** 開発が済んでいるのに、どの作業台も作っていないアンコモンがある（次の開発は、それが使われてから） */
const devIdle = (s: P1State) => {
  const made = new Set(s.slots.map((_sl, k) => benchSku(s, k)).filter((x): x is Sku => !!x).map((x) => skuParts(x)[0]));
  return s.dev.some((k) => !made.has(k) && !isRelic(k));
};
export function upgradeMove(s: P1State, src: Move['src'], why: string): Move | null {
  if ((s.tier ?? 'C') === 'C') return null;
  // 作る物を仕組み・部長が決めているあいだ：開発までは出す（開発が済めば、仕組み・部長がアンコモンを選ぶ）。作業台を替える手は出さない
  const auto = lineupAuto(s);
  const bal = goodsBalance(s);
  const sellOf = (x: Sku) => bal.find((r) => r.x === x)?.sell ?? 0;
  const cands = s.slots
    .map((sl, k) => ({ k, w: sl.worker, x: sl.worker != null ? benchSku(s, k) : null }))
    .filter((c): c is { k: number; w: number; x: Sku } => !!c.x && c.w != null && skuParts(c.x)[1] === 'C' && !isRelic(skuParts(c.x)[0]) && !unsellableHere(s, skuParts(c.x)[0]))
    .sort((a, b) => sellOf(b.x) - sellOf(a.x));
  const seen = new Set<string>();
  for (const c of cands) {
    const key = skuParts(c.x)[0];
    if (seen.has(key)) continue;
    seen.add(key);
    const xu = sku(key, 'U');
    if (!matsOk(s, xu)) continue;
    const st = staffOf(s, c.w);
    if (!st || aptOf(s, st, 'craft') < UNCOMMON.minCraft) continue;
    const nmC = goodsName(c.x);
    // 効き目は売れる数の増え（引き寄せる力のぶん）。売上は単価のぶん、さらに増える（文に書く）
    const units = Math.max(unitsX(1), sellOf(c.x) * (UNCOMMON.pull - 1));
    const base = { src, stage: 'sell' as const, why, units, size: sizeOf(s, units) };
    const trade = [t(`アンコモンは単価が ${UNCOMMON.price} 倍、集客力が ${UNCOMMON.pull} 倍です`, `Uncommons sell for ${UNCOMMON.price}× and draw ${UNCOMMON.pull}× the customers`)];
    if (s.dev.includes(key)) {
      if (auto || ![null, 'mats', 'full'].includes(craftCheck(s, xu, c.w))) continue;
      return withPlan(s, mk({ ...base, id: `upgrade:${key}`, title: t(`「${nmC}」をアンコモンに替える`, `Make ${nmC} Uncommon`), trade: [...trade, t(`コモンの「${nmC}」は、在庫を売り切ったら棚から消えます`, `The Common ${nmC} leaves the shelves once sold out`)] }), manual([{ k: 'make', slot: c.k, x: xu }, ...ordersFor(s, xu)]));
    }
    if (s.lab || devIdle(s) || s.money - devCost(key) < reserveOf(s) * 0.5) return null;
    const steps: Step[] = [];
    if (!has(s, 'pot')) {
      if (!SKILL.pot || skillLock(s, SKILL.pot) !== null) return null;
      steps.push({ k: 'act', a: { k: 'skill', id: 'pot' } });
    }
    steps.push({ k: 'dev', key });
    const mv = withPlan(s, mk({ ...base, id: `dev:${key}`, title: t(`「${PRODUCT[key]?.name ?? key}」のアンコモンを開発`, `Develop Uncommon ${PRODUCT[key]?.name ?? key}`), trade: [...trade, t(`開発に ${devDays(s)} 日。済んだら、作業台をアンコモンに替える手が出ます`, `Takes ${devDays(s)} days; then a move to switch the bench appears`)] }), manual(steps));
    return mv;
  }
  return null;
}
/**
 * 束 Q（W3G）：アンコモンの町から、作りすぎている作業台（在庫が 3 か月ぶん以上・作る数が売れる数の 2 倍以上）を、
 * この町でよく売れる商品（市場データのおすすめと同じ考え：見込みの売上の大きい物）のアンコモンへ回す手。準備が要れば、その 1 歩目
 * （技の修行 → 素材のルート → 魔法の釜と商品開発 → 作業台を替える）。グリーン・マウスで、復刻品 3 品を 1,000 個ずつ作って 100 個ずつしか売れず、
 * 工房に品がたまって買い付けが止まったまま 36 か月、の直し
 */
export function lineMove(s: P1State, src: Move['src'], why: string): Move | null {
  if ((s.tier ?? 'C') === 'C' || s.training || devIdle(s)) return null;
  // 作る物を仕組み・部長が決めているあいだ：準備（技・ルート・開発）までは出す。作業台を替える手は出さない（仕組み・部長が選び直す）
  const auto = lineupAuto(s);
  const bal = goodsBalance(s);
  const over = bal
    .filter((r) => r.benches.length > 0 && r.sell >= 0 && (r.all >= Math.max(unitsX(1), r.sell) * 3 || r.make >= Math.max(unitsX(1), r.sell) * 2))
    .sort((a, b) => b.make - b.sell - (a.make - a.sell));
  if (!over.length) return null;
  const madeKeys = new Set(s.slots.map((_sl, k) => benchSku(s, k)).filter((x): x is Sku => !!x).map((x) => skuParts(x)[0]));
  const best = PRODUCTS_SELL(s)
    .filter((k) => !madeKeys.has(k))
    .filter((k) => !auto || !s.dev.includes(k))
    .map((k) => ({ k, v: (sellEstimate(s, k, 'U') / Math.max(0.25, knownOf(s, k))) * skuPrice(sku(k, 'U')) }))
    .sort((a, b) => b.v - a.v)[0];
  if (!best || best.v <= 0) return null;
  const key = best.k;
  const nm = PRODUCT[key]?.name ?? key;
  const xu = sku(key, 'U');
  const est = sellEstimate(s, key, 'U');
  const base = { src, stage: 'sell' as const, why, units: est, size: sizeOf(s, est) };
  const ready = t(`「${nm}」のアンコモンを作る準備です（この町で月 ${Math.round(est)} 個ほど売れる見込み）`, `Prep for Uncommon ${nm} (about ${Math.round(est)} a month could sell here)`);
  const need = needFor(s, key);
  if (need?.kind === 'tech') {
    const k = SKILL[need.skill];
    if (!k || s.training || skillLock(s, k) !== null) return null;
    return withPlan(s, mk({ ...base, id: `line:${key}`, title: t(`技「${k.name}」を身につける`, `Learn ${k.name}`), trade: [ready, t('職人が 1 人、修行のあいだ作業台を離れます', 'One crafter leaves the bench while training')] }), planOf(s, [{ k: 'skill', id: need.skill }]));
  }
  if (need?.kind === 'route') {
    const chain = routeChain(s, need.mat);
    if (!chain.length || !chainOk(s, chain)) return null;
    return withPlan(s, mk({ ...base, id: `line:${key}`, title: t(`${MATS[need.mat]?.name ?? need.mat}のルートを開く`, `Open a ${MATS[need.mat]?.name ?? need.mat} route`), trade: [ready] }), planOf(s, chain.map((id) => ({ k: 'skill', id }) as PropAct)));
  }
  if (need?.kind === 'pot' || need?.kind === 'dev') {
    if (s.lab || devIdle(s) || s.money - devCost(key) < reserveOf(s) * 0.5) return null;
    const steps: Step[] = [];
    if (!has(s, 'pot')) {
      if (!SKILL.pot || skillLock(s, SKILL.pot) !== null) return null;
      steps.push({ k: 'act', a: { k: 'skill', id: 'pot' } });
    }
    steps.push({ k: 'dev', key });
    return withPlan(s, mk({ ...base, id: `dev:${key}`, title: t(`「${nm}」のアンコモンを開発`, `Develop Uncommon ${nm}`), trade: [ready, t(`開発に ${devDays(s)} 日。済んだら、作りすぎている作業台を「${nm}」に替える手が出ます`, `Takes ${devDays(s)} days; then a move to switch an overstocked bench to ${nm} appears`)] }), manual(steps));
  }
  if (need || auto) return null;
  // 準備ができている：いちばん作りすぎている商品の作業台（適性の足りる職人の台）を替える
  for (const o of over) {
    const k = [...o.benches].reverse().find((b) => s.slots[b]?.worker != null && [null, 'mats', 'full'].includes(craftCheck(s, xu, s.slots[b].worker)));
    if (k == null) continue;
    const sole = o.benches.length === 1;
    const a = goodsName(o.x);
    const months = Math.floor(o.all / Math.max(unitsX(1), o.sell));
    return withPlan(
      s,
      mk({ ...base, id: `make:${key}`, title: t(`作業台 ${k + 1} を「${goodsName(xu)}」に`, `Bench ${k + 1} → ${goodsName(xu)}`), ...(sole ? { stops: o.x } : {}), trade: [t(`この町で月 ${Math.round(est)} 個ほど売れる見込みです`, `About ${Math.round(est)} a month could sell here`), sole ? t(`「${a}」は在庫が ${o.all} 個（約 ${months} か月ぶん）あります。売り切るまで棚に並びます`, `${a}: ${o.all} in stock (about ${months} months). It stays on shelves until sold out`) : t(`「${a}」はほかの台で作り続けます`, `${a} keeps being made on another bench`)] }),
      manual([{ k: 'make', slot: k, x: xu }, ...ordersFor(s, xu)], [], sole ? { drop: o.x } : {}),
    );
  }
  return null;
}
/** その町で売れる、ふつうの商品（復刻品でない・その町のランクで扱える） */
const PRODUCTS_SELL = (s: P1State) => market(s).filter((r) => !isRelic(r.p.key)).map((r) => r.p.key);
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
        trade: [sole ? t(`「${a}」は在庫が ${over.all} 個（約 ${Math.floor(months(over))} か月ぶん）あります。売り切るまで棚に並びます`, `${a}: ${over.all} in stock (about ${Math.floor(months(over))} months). It stays on shelves until sold out`) : t(`「${a}」はほかの台で作り続けます`, `${a} keeps being made on another bench`)],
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
  const why = bk.on ? t(`「${nm}」が品切れ間近です（買い付けは工房にたまった品 ${bk.waiting} 個で止まっています）`, `${nm} is about to sell out (buying is paused by ${bk.waiting} goods waiting at the workshop)`) : t(`「${nm}」が品切れ間近です（調達係が休んでいます）`, `${nm} is about to sell out (the buyer is resting)`);
  return withPlan(s, mk({ id: `order:${skuParts(low.x)[0]}`, src: 'stall', stage: 'buy', why, units: Math.min(low.sell, low.make), size: sizeOf(s, Math.min(low.sell, low.make)), title: t(`「${nm}」の素材を問屋に注文する`, `Order materials for ${nm} from the wholesaler`), trade: [t('問屋への注文は、買い付けが止まっているあいだも届きます', 'Wholesale orders arrive even while buying is paused')] }), manual(steps));
}

/**
 * 売れる数に合わせた、素材ごとの月の量。作っている商品ごとに、売れる見込み × 倍率ぶん（倍率は自社の在庫の月数で決める）：
 * 在庫が 1 か月ぶんより少ない＝1.5 倍（切らさない・増えたお店に行きわたるように）／1〜2 か月ぶん＝1 倍／2〜3 か月ぶん＝0.5 倍／
 * 3 か月ぶん以上＝買わない（作りすぎた品が工房にたまると、買い付けぜんぶが止まるため。その商品にしか使わない素材は 0 個）。
 * お店の主力（1 段目の棚）の商品は、いつも 1 倍より下げない（新しいお店はまず主力を並べる。主力を切らすと、どのお店の棚も空く）
 */
export function procNeed(s: P1State, bal: GoodsBal[]): Partial<Record<Mat, number>> {
  const out: Partial<Record<Mat, number>> = {};
  const mains = new Set(myShops(s).map((b) => s.shops[b.uid]?.shelves[0]).filter((x): x is Sku => !!x));
  for (const r of bal) {
    if (!r.benches.length) continue;
    const mon = r.all / Math.max(unitsX(1), r.sell);
    const k0 = mon >= 3 ? 0 : mon >= 2 ? 0.5 : mon >= 1 ? 1 : 1.5;
    const k = mains.has(r.x) ? Math.max(1, k0) : k0;
    const lots = k > 0 ? Math.max(1, (r.sell * k) / Math.max(1, batchOf(r.x, s))) : 0;
    for (const [m, q] of Object.entries(recipeOf(r.x)) as [Mat, number][]) out[m] = (out[m] ?? 0) + lots * (q ?? 0);
  }
  for (const m of Object.keys(out) as Mat[]) out[m] = Math.ceil(out[m] ?? 0);
  return out;
}
/**
 * 作りすぎの手：調達の月の量を、売れる数に合わせる（費用なし。調達の画面でいつでも「自動」に戻せる）。
 * 自動の量は「作業台が休まず動いたとき」の量なので、売れる数の何倍も買い、できた品が工房にたまって買い付けが長く止まる。
 * 量を売れる数に合わせると、1 回に買う量が減り、止まる日数が短くなる（素材代も減る）。いまの量が要る量の 1.5 倍をこえる素材があるときだけ
 */
function matchMove(s: P1State, why: string, bal: GoodsBal[]): Move | null {
  if (!buyersOf(s).length) return null;
  // 束 Q（W3G）：先月か今月に合わせたばかりなら、くり返さない（作りすぎが続くと、在庫の月数が増えるたびに毎月この手が先頭に来て、
  // 月の一手を使いきっていた。グリーン・マウスで 36 か月のうち 9 か月）
  if ((s.flags.planLog ?? []).some((x) => x.id === 'proc:match' && x.at === here(s) && x.rep >= s.reports.length - 1)) return null;
  const need = procNeed(s, bal);
  const mats = procMats(s).map((o) => o.m).filter((m) => need[m] != null);
  if (!mats.length || !mats.some((m) => procQty(s, m) > (need[m] ?? 0) * 1.5)) return null;
  const proc: Partial<Record<Mat, number>> = {};
  for (const m of mats) proc[m] = need[m];
  return mk({ id: 'proc:match', src: 'stall', stage: 'buy', why, title: t('調達の月の量を、売れる数に合わせる', 'Match monthly buying to what sells'), proc, trade: [t('買う量が減るので、できた品が工房にたまりにくくなります。調達の画面で、いつでも「自動」に戻せます', 'Buying less keeps goods from piling up. Switch back to Auto anytime on the Buying screen')] });
}

/**
 * 束 Q（W3G）：鍵は 'proc:rematch'（前は「合わせる」と同じ 'proc:match'。合わせる手が 2 回続けて効かなかった記録で「効かない手」として外され、
 * 主力をアンコモンに替えて素材が足りなくなっても、合わせ直しが出ずに毎月の手作業の注文が先頭に来ていた）。
 * 手で決めた調達の月の量（「売れる数に合わせる」で決めた量）が、いま要る量より少なくなった（お店や商品が増えた）ときの手：合わせ直す（費用なし）。
 * 打ち手の層の手を打つたびに量は決め直す（rematch）が、自分で建てたり並べたりしたあとは古いままになる。調達が細いまま気づけない、を防ぐ
 */
function underMove(s: P1State, bal: GoodsBal[]): Move | null {
  if (!buyersOf(s).length) return null;
  const need = procNeed(s, bal);
  const mats = procMats(s).map((o) => o.m).filter((m) => need[m] != null);
  if (!mats.some((m) => s.proc.qty[m] && !s.proc.qty[m]!.auto && procQty(s, m) < (need[m] ?? 0) * 0.75)) return null;
  const proc: Partial<Record<Mat, number>> = {};
  for (const m of mats) proc[m] = need[m];
  return mk({ id: 'proc:rematch', src: 'stall', stage: 'buy', why: t('調達の月の量が、いまの売れる数に足りていません（お店や商品が増えました）', 'Monthly buying has fallen behind what sells now (more shops or items)'), title: t('調達の月の量を、売れる数に合わせ直す', 'Re-match monthly buying to what sells'), proc, trade: [t('調達の画面で、いつでも「自動」に戻せます', 'Switch back to Auto anytime on the Buying screen')] });
}

/**
 * 資金が少ないときの手：持ち場の無い人に、他店でバイトをしてもらう（費用なし・人事でいつでも戻せる。1 人 1 日 SIDE.pay G）。
 * 持ち場の無い人がいなければ、人事の画面へ（だれをバイトに出すかは自分で決める）
 */
function cashMove(s: P1State, why: string, stopped = false): Move | null {
  const rival = s.rivals[0]?.id;
  const free = s.staff.filter((x) => x.task == null);
  if (!rival) return null;
  if (!free.length) {
    // もうバイトに出ている人がいれば、くり返しては出さない。ただし、お金が足りなくて流れが止まっているあいだ（stopped）は出し続ける
    const side = s.staff.some((x) => x.task === 'side');
    if (side && !stopped) return null;
    return mk({ id: 'cash', src: 'stall', stage: 'buy', why, title: side ? t('人事で、もう 1 人に他店でバイトをしてもらう', 'In HR, send one more hero to a side job') : t('人事で、だれかに他店でバイトをしてもらう', 'In HR, send someone to work a side job'), trade: [t(`1 人につき、ひと月でおよそ +${g(SIDE.pay * DAYS)}。資金が戻ったら、人事で持ち場に戻せます`, `About +${g(SIDE.pay * DAYS)} a month each. Call them back in HR once funds recover`)], go: { k: 'screen', id: 'staff' } });
  }
  const pay = free.length * SIDE.pay * DAYS;
  return {
    ...withPlan(
      s,
      mk({ id: 'cash', src: 'stall', stage: 'buy', why, title: t(`待機中の ${free.length} 人に、他店でバイトをしてもらう`, `Send ${free.length} idle hero${free.length > 1 ? 'es' : ''} to work side jobs`), trade: [t(`ひと月でおよそ +${g(pay)}（適性で前後します）。人事でいつでも戻せます`, `About +${g(pay)} a month (varies by aptitude). Call them back anytime in HR`)] }),
      manual(free.map((x) => ({ k: 'act', a: { k: 'assign', hero: x.hero, task: 'side', target: rival } }) as Step)),
    ),
    free: true,
  };
}

/**
 * お店が、作る力に比べて多すぎる：職人のいる作業台 1 つにつき 3 軒まで（最低 2 軒）。売り場を足しても、並べる品が増えない。
 * Common の町だけ（上のランクは、輸入品・ほかの町からの品で売り場を埋められる）
 */
export const shopsEnough = (s: Pick<P1State, 'buildings' | 'slots' | 'tier'>) => (s.tier ?? 'C') === 'C' && myShops(s as P1State).length >= Math.max(2, s.slots.filter((sl) => sl.worker != null).length * 3);
/** 工事中の自社のお店がある（建てた直後。完成するまで、次のお店は勧めない） */
export const shopInWork = (s: Pick<P1State, 'buildings'>) => s.buildings.some((b) => b.owner === 'me' && P1B[b.id]?.kind === 'shop' && b.left > 0);

/**
 * 売り場に人のいないお店（建て終わっているのに、店員もアルバイトもいない＝閉まっている）に人を置く手。
 * 手空きの人がいれば店員に（費用なし・1 押し）→ 雇える候補がいれば雇って店員に（契約金と月給）→ アルバイト（毎月の費用）。
 * 地図の印（人がいない → 担当を置く）と同じ所を指す：お店を建てたあとの次の一歩が切れて、閉まったお店が残らないように
 */
function clerkMove(s: P1State, why?: string): Move | null {
  const open = myShops(s).find((x) => x.left <= 0 && s.shops[x.uid] && s.shops[x.uid].staff == null && s.shops[x.uid].part <= 0);
  // 束 Q（W3H の 2 回目）：工事中で店員のいないお店があり、待機中の人がいない：開いた日に付く人を、いま雇っておく
  const work = open ? undefined : !freeRanked(s, 'shop').length ? s.buildings.find((x) => x.owner === 'me' && P1B[x.id]?.kind === 'shop' && x.left > 0 && !s.shops[x.uid]?.staff) : undefined;
  const b = open ?? work;
  if (!b) return null;
  const nm = shopNm(s, b.uid);
  const w = why ?? (work ? t(`${nm}が開いた日に、雇った人が店員に付きます`, `Whoever you hire runs ${nm} when it opens`) : t(`${nm}の売り場に人がいません（お店が閉まっています）`, `${nm} has nobody on the floor (the shop is closed)`));
  const base = { src: 'stall' as const, stage: 'sell' as const, why: w };
  const hero = open ? idleFor(s, 'shop') : null;
  if (hero != null) return { ...withPlan(s, mk({ ...base, id: 'assign:shop', title: t(`待機中の${heroNm(hero)}を${nm}の店員に置く`, `Put idle ${heroNm(hero)} on the floor at ${nm}`) }), manual([{ k: 'act', a: { k: 'assign', hero, task: 'shop', target: b.uid } }])), free: true };
  const cand = hireFor(s, 'shop');
  if (cand != null) {
    // 押すと人材登用（販売に向いている人が先頭・説明の窓）。雇うと、その日に店員に付く（model.ts の hireClerk・開く前なら autoClerk）
    const wage = Math.round(wageOf(cand) * wageMul(s));
    return mk({ ...base, id: 'hire:shop', title: t('店員を雇う', 'Hire a clerk'), cost: { money: signFee(s, cand), rp: 0, monthly: wage }, trade: [t(`毎月 ${g(wage)}（月給）`, `${g(wage)}/mo salary`)], go: { k: 'screen', id: 'hire', task: 'shop' } });
  }
  if (work) return null;
  return withPlan(s, mk({ ...base, id: `part:${b.uid}`, title: t(`${nm}の売り場にアルバイトを置く`, `Put a part-timer on the floor at ${nm}`), cost: { money: 0, rp: 0, monthly: SHOP.partTimeWage * DAYS }, trade: [t(`毎月 ${g(SHOP.partTimeWage * DAYS)}（アルバイト代）`, `${g(SHOP.partTimeWage * DAYS)}/mo (part-timer pay)`)] }), planOf(s, [{ k: 'part', uid: b.uid }]));
}

/** 束 Q（W3H の 2 回目）：お店を建てる手の確かめの 1 枚：待機中の人がいなければ「店員は雇うと付きます」（いれば開いた日に付く） */
const clerkNote = (s: P1State): string[] => (freeRanked(s, 'shop').length ? [] : [t('店員は雇うと付きます', 'A clerk joins once you hire one')]);
/** いま実際に止めている理由からの手（無ければ空）。stage：止まっている段 */
function stallMoves(s: P1State, st: Stall | null, bal: () => GoodsBal[], sells: () => Move[]): Move[] {
  const out: Move[] = [];
  const add = (m: Move | null) => m && out.push(m);
  /** 工房に品がたまっているのに棚がからのお店がある（品はあるのに届いていない）：運ぶ力の手を先に */
  const haulFirst = () => {
    if (realJam(s) !== 'haul') return;
    const why2 = t('工房に出荷待ちの品があるのに、棚がからのお店があります（運ぶのが追いついていません）', 'Goods wait at the workshop while a shop’s shelves are empty (hauling can’t keep up)');
    for (const w of whatIf(s, 'haul').filter((x) => x.ok).slice(0, 2)) add(fromIf(s, w, 'stall', why2, bal));
  };
  if (st) {
    const why = stallWhy(st);
    if (st.why === 'none' && (st.stage === 'buy' || st.stage === 'haul')) add(personMove(s, st.stage, 'stall', why, 0));
    else if (st.why === 'noworker') add(personMove(s, 'craft', 'stall', why, 0));
    else if (st.why === 'nomake') {
      const k = s.slots.findIndex((sl) => sl.worker != null && !sl.sku);
      const steps = k >= 0 ? makeForFree(s, k) : [];
      if (steps.length) add(withPlan(s, mk({ id: 'make:first', src: 'stall', stage: 'craft', why, title: t(`作業台 ${k + 1} で「${goodsName((steps[0] as Extract<Step, { k: 'make' }>).x)}」を作る`, `Make ${goodsName((steps[0] as Extract<Step, { k: 'make' }>).x)} on bench ${k + 1}`) }), manual(steps)));
      else add(mk({ id: 'make:first', src: 'stall', stage: 'craft', why, title: t('作業台で作る物を決める', 'Choose what the bench makes'), go: { k: 'screen', id: 'workshop' } }));
    } else if (st.why === 'noclerk') add(clerkMove(s, why));
    else if (st.why === 'backlog') {
      // 作りすぎ：品切れ間近の商品の素材を注文 → 台を分ける → 売る手（販売の手のうち、いま打てるもの）。
      // 運ぶ人を足す手は、お店に品が余っているあいだは出さない（たまる数が増えるだけ。所見 R2-14）。
      // 工房に品がたまっているのに棚がからのお店があるときだけ、運ぶ力の手を先に（品はあるのに届いていない）
      // 束 Q：閉まっているお店（売り場に人がいない）があれば、まずそこを開ける。売る力を足すいちばん安い手で、次のお店や棚より先
      // （作りすぎの月に「もう 1 軒建てる」が先頭に来て、閉まったお店が 2 軒になった）
      add(clerkMove(s));
      haulFirst();
      // 束 Q（W3G）：作りすぎ＝売る力が細い。売れる数を大きく増やす販売の手（お店・棚）を、量の合わせ直しより先に
      //（グリーン・マウスで、毎月この止まりの手が先頭に来て、お店が 10 か月 1 軒のままだった）
      // アンコモンの町から（Common の町は、前の並びのまま：最初の町々の流れと、次の町へ持っていく人・設備が変わるため）
      const big = (s.tier ?? 'C') === 'C' ? undefined : sells().find((m) => !m.block && !m.id.startsWith('ad:') && m.units >= Math.max(unitsX(1), (lastReport(s)?.flow?.sold ?? 0) * 0.1));
      if (big) add({ ...big, src: 'stall', why });
      // 束 Q（W3G）：アンコモンの町から：作りすぎている台を、この町でよく売れる商品のアンコモンへ（その準備の 1 歩目）
      add(lineMove(s, 'jam', why));
      add(matchMove(s, why, bal()));
      add(starveMove(s, bal()));
      add(spreadMove(s, 'stall', why, bal()));
      for (const m of sells().slice(0, 2)) add({ ...m, src: 'stall', why });
    } else if (st.why === 'full') {
      // 置き場所がいっぱい：買うことも作ることもできないので、まず置き場所を広げる。商品でいっぱいなら、作りすぎの手（台を回す・売る手）も
      add(storeMove(s, 'stall', why));
      if (fullOfGoods(s)) {
        add(clerkMove(s));
        haulFirst();
        add(matchMove(s, why, bal()));
        add(spreadMove(s, 'stall', why, bal()));
        for (const m of sells().slice(0, 1)) add({ ...m, src: 'stall', why });
      } else add(useUpMove(s, why, bal()));
    } else if (st.why === 'money') add(cashMove(s, why, true));
    else if (st.why === 'rest') {
      if (st.stage === 'buy' && canTake(s, 'relief')) add(skillMove(s, 'relief', 'stall', 'buy', why, 0));
      else if (st.stage === 'haul' && idle(s).length) add(personMove(s, 'haul', 'stall', why, 0));
    } else if (st.why === 'route' || st.why === 'cap') {
      // 束 Q（W3G）：押して直せる手を先に（ルートを開く・調達の上限を上げるパネル）。無いときだけ、調達の画面へ
      const n0 = out.length;
      if (st.why === 'route') add(routeMove(s, 'stall', why));
      else for (const w of whatIf(s, 'buy').filter((x) => x.ok).slice(0, 2)) add(fromIf(s, w, 'stall', why, bal));
      if (out.length === n0) add(mk({ id: `buy:${st.why}`, src: 'stall', stage: 'buy', why, title: t('調達を見直す', 'Review buying'), go: { k: 'screen', id: 'buy' } }));
    }
    else if (st.why === 'empty') for (const m of sells().filter((x) => x.id.startsWith('stock:')).slice(0, 1)) add({ ...m, src: 'stall', why });
  }
  // 束 Q（W3G）：工房ぜんたいは動いていても、ルートの無い素材で止まっている作業台がある（ヤツカノタウンで宝石の要る台が 30 か月止まっていた）：ルートを開く
  if (!out.some((m) => m.id.startsWith('route:')) && routeStuck(s)) add(routeMove(s, 'stall'));
  // 開いているお店はあるが、閉まっているお店（売り場に人がいない）もある：人を置く
  if (st?.why !== 'noclerk' && !out.some((m) => m.id === 'assign:shop' || m.id === 'hire:shop' || m.id.startsWith('part:'))) add(clerkMove(s));
  // 手で決めた調達の量が、いま要る量より少ない：合わせ直す
  if (!out.some((m) => m.id === 'proc:match')) add(underMove(s, bal()));
  // 資金が少ない（手元がひと月の固定費の半分を切った）：先に、持ち場の無い人にバイトをしてもらう
  // 束 Q（W3H の 3 回目）：手元がひと月の費用を切っていれば（前は半分）。着いたばかりの町で売上が立つ前に資金を使い切らないように
  if ((cashLow(s) || s.money < monthFixed(s)) && !out.some((m) => m.id === 'cash') && lastReport(s)) {
    const m = cashMove(s, t(`資金が少なくなっています（手元 ${g(s.money)}・ひと月の給料と維持費 ${g(reserveOf(s) - 3000)}）`, `Funds are low (${g(s.money)} on hand; wages and upkeep ${g(reserveOf(s) - 3000)}/mo)`));
    if (m) out.unshift(m);
  }
  // 流れは止まっていないが、売れている商品だけが品切れ間近（ほかの商品の作りすぎで買い付けが止まっている）
  if (!out.length && starving(bal()).length) {
    add(starveMove(s, bal()));
    add(spreadMove(s, 'stall', t(`「${goodsName(starving(bal())[0].x)}」が品切れ間近です（作る力が足りません）`, `${goodsName(starving(bal())[0].x)} is about to sell out (not enough crafting for it)`), bal()));
  }
  // 手空きの人がいて、人のいない持ち場がある（着いた月・雇ったあと）：置く（費用なし）
  if (!out.length && idle(s).length) {
    const why = t('待機中の人がいます', 'Someone is idle');
    if (!buyersOf(s).length) add(personMove(s, 'buy', 'stall', why, 0));
    else if (s.slots.some((sl) => sl.worker == null)) add(personMove(s, 'craft', 'stall', why, 0));
    else if (!s.staff.some((x) => x.task === 'transport') && myShops(s).length) add(personMove(s, 'haul', 'stall', why, 0));
    else {
      const b = myShops(s).find((x) => s.shops[x.uid] && s.shops[x.uid].staff == null);
      const hero = b ? idleFor(s, 'shop') : null;
      if (b && hero != null) add({ ...withPlan(s, mk({ id: 'assign:shop', src: 'stall', stage: 'sell', why, title: t(`待機中の${heroNm(hero)}を${shopNm(s, b.uid)}の店長に置く`, `Make idle ${heroNm(hero)} the manager at ${shopNm(s, b.uid)}`) }), manual([{ k: 'act', a: { k: 'assign', hero, task: 'shop', target: b.uid } }])), free: true });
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
/**
 * 束 Q（W3B）：許可のある荒れ地のお題は見つけ終えたのに、許可の無い荒れ地にまだお題が眠っている → その荒れ地（無ければ null）。
 * 前は、いまの荒れ地を掘りきる（掘れる所が無くなる）まで次の許可の手が出ず、Uncommon の町では お題の無い荒れ地を 8 か月ほど掘り続けていた
 * （案内に従う人の ウメコタウン 23〜28 か月の主な原因）
 */
export function topicSiteToOpen(s: P1State): number | null {
  const d = s.dig;
  if (!d) return null;
  // 掘りかけの荒れ地が、どれも「お題を見つけ終えた所」のときだけ（お題の無い荒れ地は、今までどおり掘りきってから）
  const open = d.sites.map((x, k) => ({ x, k })).filter(({ x }) => x.permit && !x.done);
  if (!open.length || open.some(({ k }) => siteTopic(s, k) !== 'found')) return null;
  const i = d.sites.findIndex((x, k) => !x.permit && siteTopic(s, k) === 'hidden');
  return i >= 0 ? i : null;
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
  // 束 Q（W3B）：掘れる荒れ地があっても、そこにお題が無く、次の荒れ地の許可を払えるなら、許可の手を出す（下の「掘れる所が無い」と同じ手）
  const k = topicSiteToOpen(s) != null && s.money >= permitFee(s) ? null : digSite(s);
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
  // なぜその手か（お題のありか）を 1 行添える
  if (deepMove) {
    const left = ['dig_ext', 'dig_lamp', 'dig_deep'].filter((id) => lvOf(s, id) === 0 && SKILL[id]);
    const rp = left.reduce((a, id) => a + rpCost(SKILL[id]), 0);
    deepMove.trade = [t(`許可のある荒れ地は、深い層の手前で止まっています。「${SKILL.dig_deep?.name ?? '深い層の許可'}」まで、パネルあと ${left.length} 枚（合計 ${rp} RP）`, `Your permitted sites stop before the deep layers. ${left.length} panel${left.length > 1 ? 's' : ''} to ${SKILL.dig_deep?.name ?? 'the deep-layer permit'} (${rp} RP in all)`)];
  }
  if (permitMove && pick) permitMove.trade = [siteTopic(s, pick.i) === 'hidden' ? t('この荒れ地に、まだ見つけていないお題が眠っています', 'An undiscovered target lies at this site') : t('新しい荒れ地の浅い層を掘れます（研究ポイントが貯まります）', 'A new site’s shallow layers open up (earning research points)')];
  if (permitMove && s.money < fee) permitMove.block = t(`資金があと ${g(fee - s.money)} 足りません`, `${g(fee - s.money)} short`);
  // 深い層のパネルを払えるならそちら（いまの荒れ地の続きが掘れる）。払えなければ次の荒れ地（浅い層で研究ポイントが貯まる）
  const xs = [deepMove && !deepMove.block ? deepMove : null, permitMove && !permitMove.block ? permitMove : null, deepMove, permitMove].filter((x): x is Move => !!x);
  for (const x of xs) if (!out.some((y) => y.id === x.id)) out.push(x);
  return out;
}

/**
 * 束 Q（所見 W5Q1-04）：月に 1 回の発掘が、まだ済んでいない（月が進んでいるあいだ・今月まだ掘っていない・発掘との出会いが済んでいる）。
 * 「次の一手」だけに従う人は、出会いの 1 回のあと 1 度も掘らず、研究ポイントもお題も増えなかった（24 か月たっても制覇できない）。
 * 自動プレイの「案内に従う人」は、発掘を月 1 回の手順として別に打っている（scripts/island/weak.ts）ので、画面の案内も同じにする。
 * - 計画中（月末ポーズ）は出さない：掘り始めると月が始まるので、計画の手が先
 * - 発表が済んでいて、研究ポイントも余っている町では勧めない
 */
export function digDue(s: P1State): boolean {
  const d = s.dig;
  if (!d || inTut(s) || !s.flags.digMeet || s.flags.digMeet === 'tap' || s.digRun || s.monthPause || s.open == null) return false;
  const monthStart = s.day - ((s.day - s.open) % DAYS);
  if ((d.last ?? -1) >= monthStart) return false;
  const gl = clearGoal(s);
  return !((gl.present || gl.all <= 0) && rpSpare(s));
}
/** 月に 1 回の発掘の手：掘れる荒れ地があれば「掘る」、無ければ発表への手（次の荒れ地の許可・深い層のパネル）のうち、いま打てるもの */
function digRoutine(s: P1State, goals: Move[]): Move[] {
  // 計画中（月末ポーズ）：「掘る」は月が始まってから。ただし、掘れる荒れ地が無い月は、掘れるようにする手（次の荒れ地の許可・深い層のパネル）を計画の手の先頭に
  //（計画の手は月に 2 つまでの人が多い。止まり・細い段の手の下に置くと、何か月も掘れないままになる：行だけに従う人で 5 か月）
  const paused = !!s.monthPause;
  if (!digDue(paused ? ({ ...s, monthPause: false } as P1State) : s)) return [];
  const d = s.dig!;
  const gl = clearGoal(s);
  const why =
    gl.present || gl.all <= 0
      ? t('今月の発掘がまだです（研究ポイントが貯まります）', 'No dig yet this month (it earns research points)')
      : t(`今月の発掘がまだです（研究ポイントと、発表のお題 ${gl.got} / ${gl.all}）`, `No dig yet this month (research points, and ${gl.got} / ${gl.all} targets to present)`);
  // 束 Q（W3B）：お題の眠る荒れ地の許可が先（goalMoves がそれを出しているとき）。許可を取れば、その月から そこを掘る
  const open = topicSiteToOpen(s) != null ? goals.find((m) => m.id === 'permit' && !m.block) : undefined;
  if (open) return [{ ...open, why }];
  const k = digSite(s);
  if (k != null) return paused ? [] : [mk({ id: 'dig', src: 'goal', stage: 'goal', why, title: t(`${wasteName(d.sector, k)}を掘る`, `Dig at the ${wasteName(d.sector, k)}`), go: { k: 'site', site: k }, free: true })];
  const g = goals.find((m) => !m.block && m.id !== 'present');
  return g ? [{ ...g, why }] : [];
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
    d ? `${d.sites.map((x) => `${x.permit ? 1 : 0}${x.done ? 1 : 0}`).join('')}:${d.topics.length}:${d.cur}:${d.last ?? ''}` : '',
    s.presented.length,
    s.topStreak ?? 0,
    s.flags.digMeet ?? '',
    (s.flags.planLog ?? []).map((x) => `${x.id}@${x.rep}`).join(','),
    s.digRun ? 'run' : '',
    s.monthPause ? 'plan' : '',
    Math.min(3, s.flags.stops?.all ?? 0),
    Object.values(s.proc.qty).filter((q) => q && !q.auto).length,
    s.flags.data ? 'd' : '',
    `${s.dev.length}${s.lab ? s.lab.key : ''}`,
    s.routes.length,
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
/**
 * 束 Q（所見 W5Q2-04）：手を実行した回数。「次の一手」の行の控え（main.ts の nextNow）は 3 秒もつので、
 * 実行しても控えの鍵が変わらない手（発掘許可・人の置き換え・調達の量 など）のあと、1 秒ほど古い行が残り、
 * 同じ行をもう一度押すと同じ確かめの 1 枚が開いた。実行のたびに数を進めて、控えを捨てさせる
 */
let rev = 0;
export const planRev = () => rev;
export const planReset = () => {
  memo = null;
  rev++;
};

/**
 * 束 Q（W3H の 3 回目）：払うと手元が薄くなる（案内の並びの見方）。着いたばかりの町（その町での締めが 2 回済むまで）は売上がまだ立たないので、
 * ひと月ではなく 2 か月ぶんの費用を残す。ほかは safepay.ts の payThin（推奨の札と同じ）
 */
export const thinNow = (s: P1State, cost: number, monthly = 0) => payThin(s, cost, monthly) || (s.reports.length < 2 && cost > 0 && s.money - cost < 2 * monthFixed(s) + Math.max(0, monthly));
/** 開いていて人のいるお店が 1 軒も無い：宣伝は出さない（売る所が無いので効かない） */
const noOpenShop = (s: P1State) => !myShops(s).some((b) => b.left <= 0 && s.shops[b.uid] && (s.shops[b.uid].staff != null || s.shops[b.uid].part > 0));
/**
 * 束 Q（W3H の 5 回目）：工程を太くするいちばんの手（都の準備）。処理量のいちばん小さい工程から（同じなら 作る力 → 調達 → 物流 → 売り場）。
 * その場で打てて、払っても手元が薄くならない手だけ。無ければ次に細い工程
 */
export function widenMove(s: P1State, why: string, first?: Stage[], only?: (w: StageIf) => boolean): Move | null {
  const caps = stageCaps(s);
  const byCap = (['craft', 'buy', 'haul', 'sell'] as Stage[]).map((k, i) => ({ k, i })).sort((a, b) => caps[a.k].perMonth - caps[b.k].perMonth || a.i - b.i).map((x) => x.k);
  // only：その種類の手だけ（first の段だけを見る。束 Q・W3H の 5 回目の直し：都の準備で、詰まりに合う手だけを選ぶ）
  const order = only ? (first ?? []) : [...new Set([...(first ?? []), ...byCap])];
  const bal = () => goodsBalance(s);
  const ok = (m: Move | null): m is Move => !!m && runnable(m) && m.cost.money <= s.money && m.cost.rp <= (s.rp ?? 0) && !thinNow(s, m.cost.money, m.cost.monthly);
  for (const st of order) {
    if (st === 'sell') {
      const m = sellMoves(s)
        .filter((x) => x.net > 0 && x.units > unitsX(0.5))
        .map((x) => fromSell(s, x, 'jam', why))
        .find(ok);
      if (m) return m;
      continue;
    }
    for (const w of whatIf(s, st).filter((x) => x.ok && (!only || only(x)))) {
      const m = fromIf(s, w, 'jam', why, bal);
      if (ok(m)) return m;
    }
  }
  return null;
}
/** 流れがまるごと止まっている理由（人がいない・作る物が無い・棚が空）：差を縮める手より先に直す */
const HARD_STOP: StallWhy[] = ['none', 'noworker', 'nomake', 'noclerk', 'empty'];
/**
 * 束 Q（W3H の 3 回目）：1 位が取れていない町（Uncommon から・先月の締めで 2 位以下・まだ制覇していない）で、販売がいちばん細い工程なら、
 * 1 位との差を縮める販売の手を 1 つ（払えて・払っても手元が薄くならず・先月まで効かなかった手でない・見込みのいちばん大きい物。sells の並び）。
 * なぜの 1 行は「1 位まで売上あと N%」
 */
function gapLead(s: P1State, bn: Stage, sells: () => Move[], stale: Set<string>, jam?: Move): Move[] {
  if ((s.tier ?? 'C') === 'C' || s.cleared) return [];
  const rep = lastReport(s);
  if (!rep?.area || !(rep.rank > 1)) return [];
  // 束 Q（W3H の 4 回目）：販売より細い工程があっても、その工程のいちばんの手の見込みが小さい（いま売れている数の 1 割未満）なら、差を縮める手を先に
  if (bn !== 'sell' && jam && jam.units >= (rep.flow?.sold ?? 0) * 0.1) return [];
  const me = rep.area.find((x) => x.me)?.sales ?? 0;
  const top = Math.max(0, ...rep.area.filter((x) => !x.me).map((x) => x.sales));
  if (top <= 0) return [];
  const m = sells().find((x) => !x.block && !isStale(stale, x.id) && x.units > 0 && !thinNow(s, x.cost.money, x.cost.monthly) && x.cost.money <= s.money && x.cost.rp <= (s.rp ?? 0));
  if (!m) return [];
  const p = Math.max(1, Math.round(((top - me) / top) * 100));
  return [{ ...m, why: t(`1 位まで売上あと ${p}%`, `${p}% behind #1 in sales`) }];
}

function decide(s: P1State): Move[] {
  if (inTut(s)) return [];
  const mine = s.buildings.filter((b) => b.owner === 'me');
  // 束 Q（W3A）：2 つ目からの町に着いた月：前の町の型で開業（いちばんの案）
  const tm = tplDue(s) ? tplMove(s) : null;
  if (tm) return [tm];
  // 1. 立ち上げ：工房・お店
  // 立ち上げの「お店を建てる」（工房が工事中のあいだも、並べて建てられる。所見 W5Q1-06）
  const firstShop = (): Move[] => [mk({ id: 'build:general_store', src: 'setup', stage: 'sell', why: t('作った物を売るお店を建てます', 'Build a shop to sell what you make'), title: t('お店を建てる', 'Build a shop'), cost: { money: P1B.general_store.cost, rp: 0, monthly: P1B.general_store.upkeep ?? 0 }, trade: clerkNote(s), go: { k: 'build', id: 'general_store' } })];
  if (!myWorkshop(s)) {
    // 工房が工事中：お店がまだ無ければ「お店を建てる」。両方とも工事中なら、手は無い（次の一手は「完成を待つ」。nextstep.ts）
    if (mine.some((b) => b.id === 'workshop')) return mine.some((b) => P1B[b.id]?.kind === 'shop') ? [] : firstShop();
    return [mk({ id: 'build:workshop', src: 'setup', stage: 'craft', why: t('まずは工房を建てます', 'Start with a workshop'), title: t('工房を建てる', 'Build a workshop'), cost: { money: P1B.workshop.cost, rp: 0, monthly: P1B.workshop.upkeep ?? 0 }, go: { k: 'build', id: 'workshop' } })];
  }
  if (!myShops(s).length) {
    if (mine.some((b) => P1B[b.id]?.kind === 'shop')) return stallMoves(s, null, () => goodsBalance(s), () => []).slice(0, 3);
    return firstShop();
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
    const out = xs.map((m) => fromSell(s, m, 'jam', why)).filter((m): m is Move => !!m);
    // 販売に効くほかのパネル（効き目の順に、いまある手のあいだへ）
    const more = sellPanels(s, new Set(out.filter((m) => m.id.startsWith('skill:')).map((m) => m.id.slice(6))), why);
    // 続く手を先に、宣伝（期間が終わると効き目も終わる）はそのあと
    const temp = (m: Move) => (m.id.startsWith('ad:') ? 1 : 0);
    return (sellMemo = [...out, ...shelfMoves(s, why, bal()), ...more].map((m, k) => ({ m, k })).sort((a, b) => temp(a.m) - temp(b.m) || Number(!!b.m.pri) - Number(!!a.m.pri) || b.m.units - a.m.units || a.k - b.k).map((x) => x.m));
  };
  const st = stallNow(s);
  const stalls = stallMoves(s, st, bal, sells);
  const first = clearWaiting(s);
  const goals = goalMoves(s, first);
  // 4. いちばん細い段の手（作りすぎ・品でいっぱいの止まりは、売る力が細い）
  const bn: Stage = stageOfStall(s, st);
  const jams: Move[] = [];
  const jamWhy = t(`${STAGE_NM(bn)}がいちばん細いところです`, `${STAGE_NM(bn)} is the narrowest stage`);
  // 束 Q（W3G）：アンコモンの町からは、作っている商品をアンコモンにする手（開発 → 作業台を替える）を、販売の手の先頭に
  const up = upgradeMove(s, 'jam', t('コモンだけ作っています（アンコモンが売れる町）', 'Only Commons made; Uncommons sell better here')) ?? lineMove(s, 'jam', t('売れる数の何倍も作っている商品があります', 'Some goods are made far faster than they sell'));
  // 束 Q（W3G）：お店に品が残っていて「販売が細い」と見える月でも、作っている商品が売れる見込みに作る数で追いつかないなら、作業台を足す手を先に
  //（売れ残りは作らなくなった前の商品。ウメコタウンで、アンコモンに替えた主力が売れる数の半分しか作れないまま 10 か月、作業台が 2 台のままだった）
  const short = (s.tier ?? 'C') !== 'C' ? needGoods(bal())[0] : undefined;
  const bm = short && short.sell > Math.max(unitsX(1), short.make) * 1.3 ? benchMove(s, 'jam', t(`「${goodsName(short.x)}」を作る数が足りません`, `Not enough ${goodsName(short.x)} made`), short.sell - short.make, bal()) : null;
  if (bn === 'sell') jams.push(...(up ? [up] : []), ...(bm && !bm.block ? [bm] : []), ...sells());
  else {
    // 束 Q（W3G）：① 調達が細いのは、作っている商品の素材にルートが無いから（その素材は 0 と数える）：ルートを開く手を先に
    if (bn === 'buy') {
      const rm = routeMove(s, 'jam', jamWhy);
      if (rm) jams.push(rm);
    }
    for (const w of whatIf(s, bn).filter((x) => x.ok)) {
      const m = fromIf(s, w, 'jam', jamWhy, bal);
      if (m && !jams.some((y) => y.id === m.id)) jams.push(m);
      if (jams.length >= 4) break;
    }
    // 細い段に手が無ければ、販売の手（どの段でも、売れる数が増えれば流れは太くなる）
    if (!jams.length) jams.push(...(up ? [up] : []), ...sells());
    else if (up) jams.splice(1, 0, up);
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
  // 並べる：発表への手（1 位を 2 か月）→ 止まりのいちばんの手 → 月に 1 回の発掘 → 止まりの残り → はじめての手 → 細い段（研究ポイントの余りは 2 番目）→ 発表への手
  // 束 Q（所見 W5Q1-04）：発表できるなら、1 位を守る前でも先頭に出す（お題がそろったら、先に発表しておける）。
  // 月に 1 回の発掘は、月が進んでいるあいだ・今月まだ掘っていなければ、止まりを直す手より先（15 秒で済み、済めば止まりの手が出る）。
  // はじめは「止まりを 1 つ直した次」に置いたが、閉まったお店などの止まりが毎月 1 つ残る人は、32 か月たっても「掘る」が先頭に来なかった（所見 W5Q1-04 の 2 回目）
  // 束 Q（W3C）：最初の町の「はじめての手」は、止まりを直す手のあと（firsts.ts。1 か月に 1 つ）
  const fm = firstMove(s, [...stalls, ...jams]);
  // 束 Q（W3G）：アンコモンの町から、作業台がどれもコモンを作っているあいだは、アンコモンにする手（開発・作業台を替える）を止まりの 1 つ目の次に
  //（単価 2.5 倍の手が、止まりの小さな手のうしろで何か月も待っていた。ウメコタウンで開発が 9〜10 か月目）
  const allC = (s.tier ?? 'C') !== 'C' && !s.slots.some((_sl, k) => benchSku(s, k)?.endsWith(':U'));
  const upNow = allC && up && (up.id.startsWith('dev:') || up.id.startsWith('upgrade:')) ? [{ ...up, src: 'stall' as const }] : [];
  // 束 Q（W3G）：アンコモンの町から、主力が売れる見込みに作る数で追いつかない：作業台を足す手も止まりの 1 つ目の次に
  //（素材の注文・量の合わせ直しの止まりの手が毎月先に来て、作業台 2 台のまま 6 か月。ウメコタウン）
  const bmNow: Move[] = bm && !bm.block ? [{ ...bm, src: 'stall' as const }] : [];
  // 束 Q（W3H の 6 回目）：作業台を足せない（投資が終わった）のに作る数が足りない：工房の建て替えを、作業台を足す手と同じ所に
  const fx = !bm && (short || bn === 'craft') ? factoryMove(s, 'stall') : null;
  if (fx && !fx.block) bmNow.push(fx);
  // 束 Q（W3H の 3 回目）：いま制覇を止めている物から並べる。1 位が取れていない（先月の締めで 2 位以下）町で、売る力がいちばん細い工程なら、
  // 1 位との差を縮める販売の手（次のお店・宣伝・研修・新しい商品を棚に。払えて、見込みのいちばん大きい物）を、流れが止まっている手の次に。
  // 細い工程の手（調達の合わせ直し・復刻品を棚に など）は、売る物が足りない（販売より細い工程がある）ときだけ先頭のまま（gapLead）
  const gap = gapLead(s, bn, sells, stale, jams[0]);
  const hard = st && HARD_STOP.includes(st.why) ? stalls.slice(0, 1) : [];
  // 束 Q（W3H の 4 回目）：待機中の人をまとめて置く 1 手（1 人ずつ置く手より先。着いた町では「型で開業」の次＝型の手があればそれだけを出す）
  const batch = idleBatchMove(s);
  const pool = [...(first ? goals : goals.filter((m) => m.id === 'present')), ...(batch ? [batch] : []), ...digRoutine(s, goals), ...hard, ...gap, ...stalls.slice(0, 1), ...upNow, ...bmNow, ...stalls.slice(1), ...(fm ? [fm] : []), ...jams.slice(0, 1), ...rp, ...jams.slice(1), ...(first ? [] : goals)].filter((m) => !firstDrops(fm).includes(m.id));
  // 束 Q（W7F・所見 W5Q4-05）：部長の席が空いている月は「◯◯を物流の部長にする」を、発表・発掘・まとめて置く手のすぐ次に（headmove.ts）。
  // お金を使わない 1 回きりの手で、Rare の章の中心（提案・経営会議）の入口。止まりの手のうしろに置くと、止まりが毎月ある人には出なかった
  const hm = headMove(s);
  if (hm) {
    const goalish = (m: Move) => m === batch || ['present', 'dig', 'permit'].includes(m.id) || m.id.startsWith('skill:dig');
    let at = 0;
    while (at < pool.length && goalish(pool[at])) at++;
    pool.splice(at, 0, hm);
  }
  const out: Move[] = [];
  const held: Move[] = [];
  const noAds = noOpenShop(s);
  for (const m of pool) {
    if (out.some((y) => y.id === m.id) || held.some((y) => y.id === m.id)) continue;
    if (noAds && m.id.startsWith('ad:')) continue;
    if (isStale(stale, m.id) || (noShop && m.id === 'build:general_store')) {
      held.push(m);
      continue;
    }
    out.push(m);
  }
  // いま打てる手が 1 つも無いとき：案内を空にしない。ほかの段の手 → 外した手（棚が空でもお店・先月まで効かなかった手）→ 掘って研究ポイントを貯める
  if (!out.some((m) => !m.block)) {
    for (const k of (['craft', 'haul', 'buy'] as Stage[]).filter((x) => x !== bn)) {
      const w = whatIf(s, k).find((x) => x.ok && (x.move.kind !== 'person' || x.move.replace == null));
      const m = w ? fromIf(s, w, 'jam', t(`${STAGE_NM(k)}を太くします`, `Widen ${STAGE_NM(k)}`), bal) : null;
      if (m && !out.some((y) => y.id === m.id) && !isStale(stale, m.id)) out.push(m);
    }
    for (const m of held) if (!out.some((y) => y.id === m.id)) out.push(m);
    const k = s.flags.digMeet && s.flags.digMeet !== 'tap' && !s.digRun ? digSite(s) : null;
    if (k != null && s.dig && !out.some((y) => y.id === 'dig')) out.push(mk({ id: 'dig', src: 'rp', stage: 'goal', why: t('いま打てる手は、研究ポイントかお金が貯まると増えます', 'More moves open up as research points and funds grow'), title: t(`${wasteName(s.dig.sector, k)}を掘って、研究ポイントを貯める`, `Dig at the ${wasteName(s.dig.sector, k)} for research points`), go: { k: 'site', site: k }, free: true }));
  }
  // いま打てる手を先に（払えない手・人がいない手はうしろ。払うと手元がひと月の決まった費用を切る手は、その手前。束 Q・W3H：推奨の札と同じ決まり safepay.ts）
  for (const m of out) if (!m.block && m.cost.money > 0 && thinNow(s, m.cost.money, m.cost.monthly)) m.thin = true;
  const rank = (m: Move) => (m.block ? 2 : m.thin ? 1 : 0);
  return out.map((m, k) => ({ m, k })).sort((a, b) => rank(a.m) - rank(b.m) || a.k - b.k).map((x) => x.m);
}

/**
 * 案内が指す段（上の帯の札・SCM の「いまの詰まり」・月次報告の「課題」）。軽い見方だけ（販売の見込みは計算しない）：
 * 1 位を 2 か月守って発表がまだなら goal、流れが止まっていればその段、ほかはいちばん細い段
 */
export function planStage(s: P1State): Stage | 'goal' {
  if (clearWaiting(s) && s.flags.digMeet && s.flags.digMeet !== 'tap') return 'goal';
  return stageOfStall(s, stallNow(s));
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
  if (m.proc) {
    for (const [mat, n] of Object.entries(m.proc) as [Mat, number][]) out.push({ text: t(`素材「${MATS[mat]?.name ?? mat}」の月の量：${Math.round(procQty(s, mat))} 個 → ${n} 個`, `${MATS[mat]?.name ?? mat} per month: ${Math.round(procQty(s, mat))} → ${n}`) });
    return out;
  }
  const p = m.plan;
  if (!p) {
    if (m.go?.k === 'build') out.push({ text: t(`${nameOfB(m.go.id)}を建てる場所を、地図で自分で決めます`, `You pick where the ${nameOfB(m.go.id)} goes on the map`), cost: g(m.cost.money) });
    // 束 Q（W3H の 6 回目）：建て替え：工期（そのあいだも工房は動く）と、増える作業台
    if (m.go?.k === 'rebuild') out.push({ text: m.title, cost: g(m.cost.money) }, ...m.trade.map((x) => ({ text: x })));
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
      case 'useup': {
        const cur = benchSku(s, st.slot);
        const n = lotsHave(s, st.x) * batchOf(st.x, s);
        out.push({ text: t(`作業台 ${st.slot + 1} で「${goodsName(st.x)}」を ${n} 個作る（いまある素材を使い切るまで）`, `Bench ${st.slot + 1} makes ${n} ${goodsName(st.x)} (until the stored materials run out)`) });
        if (cur && cur !== st.x) {
          const sole = s.slots.filter((_, j) => benchSku(s, j) === cur).length === 1;
          out.push({ text: t(`そのあいだ、作業台 ${st.slot + 1} は「${goodsName(cur)}」を作りません（作り終えたら戻ります）`, `Meanwhile bench ${st.slot + 1} pauses ${goodsName(cur)} (it returns afterwards)`), warn: sole });
        }
        break;
      }
      case 'dev':
        out.push({ text: t(`「${PRODUCT[st.key]?.name ?? st.key}」のアンコモンの開発を始める（${devDays(s)} 日で作れるようになります）`, `Start developing an Uncommon ${PRODUCT[st.key]?.name ?? st.key} (ready in ${devDays(s)} days)`), cost: costAt(i) });
        break;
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
        else if (a.k === 'assign' && a.task === 'side') out.push({ text: t(`${heroNm(a.hero)}が他店でバイトをする`, `${heroNm(a.hero)} works a side job`) });
        else if (a.k === 'assign' && a.task === 'explore' && typeof a.target === 'string') {
          const nm = MATS[a.target as Mat]?.name ?? a.target;
          out.push({ text: t(`${heroNm(a.hero)}が「${nm}」のルートを開拓する（開けば調達係が買えます）`, `${heroNm(a.hero)} scouts a ${nm} route (your buyer can buy it once open)`) });
        }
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
/**
 * 提案書の Plan（plan.ts。建物の吹き出しの指示・地図の印の指示）を、確かめの 1 枚に出せる手にする。
 * 止まる商品（plan.drop）は赤で出る。効き目・費用は Plan のまま
 */
export function moveOfPlan(s: P1State, plan: Plan, o: { id: string; title: string; why: string; stage?: Stage; units?: number }): Move {
  const drop = plan.drop ?? null;
  return withPlan(
    s,
    mk({ id: o.id, src: 'jam', stage: o.stage ?? 'sell', title: o.title, why: o.why, units: o.units ?? 0, size: sizeOf(s, o.units ?? 0), ...(drop ? { stops: drop, trade: [t(`「${goodsName(drop)}」は作らなくなります（在庫を売り切ったら棚から消えます）`, `${goodsName(drop)} will no longer be made (it leaves the shelf once sold out)`)] } : {}) }),
    plan,
  );
}
/**
 * 前からある入口の打ち手（販売の手 SellMove・①〜③ の手 StageIf）を、同じ決まりの手にする。サプライチェーンの段ごとの改善案・
 * 月次報告の「担当者からの提案」が無いとき・見習いのあいだの大きいボタンも、黙ってお金を使わず、主力を黙って止めない
 * （scm.ts の sellBigUp・moveUp・whatIfUp が、その場で打つ代わりに openMove へ渡す）。手にならないもの（画面を開くだけ）は null
 */
export const moveOfSell = (s: P1State, m: SellMove): Move | null => fromSell(s, m, 'jam', t('④ 販売を太くする手です', 'A move to widen ④ Sell'));
export const moveOfIf = (s: P1State, w: StageIf): Move | null => (w.stage === 'sell' ? null : fromIf(s, w, 'jam', t(`${STAGE_NM(w.stage)}を太くする手です`, `A move to widen ${STAGE_NM(w.stage)}`), () => goodsBalance(s)));
/** 実行のキーの字に入れる費用（「3,000 G」「40 RP」「費用なし」）。毎月の費用は別に添える */
export function costText(m: Pick<Move, 'cost'>): string {
  const xs = [m.cost.money > 0 ? g(m.cost.money) : '', m.cost.rp > 0 ? `${m.cost.rp} RP` : ''].filter(Boolean);
  return xs.length ? xs.join(t('＋', ' + ')) : t('費用なし', 'free');
}

/** 実行する（その場で打てる手だけ。plan.ts の applyPlan）。did：実際に起きたことの文。打てたら記録する */
export function runMove(s: P1State, m: Move): PlanRes {
  if (m.run) {
    const r = m.run(s);
    if (r.ok) logMove(s, m);
    planReset();
    return r;
  }
  if (m.tpl) {
    const r = tplRun(s, m.tpl);
    planReset();
    return r;
  }
  if (m.proc) {
    const did: string[] = [];
    for (const [mat, n] of Object.entries(m.proc) as [Mat, number][]) {
      did.push(t(`${MATS[mat]?.name ?? mat} 月 ${Math.round(procQty(s, mat))} → ${n} 個`, `${MATS[mat]?.name ?? mat} ${Math.round(procQty(s, mat))} → ${n}/mo`));
      setProcQty(s, mat, n);
    }
    logMove(s, m);
    planReset();
    return { ok: true, did: [t(`調達の月の量を、売れる数に合わせました（${did.join('・')}）`, `Monthly buying now matches sales (${did.join(', ')})`)] };
  }
  if (!m.plan) return { ok: false, err: 'gone', did: [] };
  const r = applyPlan(s, m.plan);
  if (r.ok) {
    logMove(s, m);
    rematch(s);
  }
  planReset();
  return r;
}
/** その手を、その場で実行できるか（plan か、調達の量を替える手） */
export const runnable = (m: Move) => (!!m.plan || !!m.proc || !!m.tpl || !!m.run) && !m.block;
/**
 * 作る物を替えたあと：調達の月の量を手で決めている（「売れる数に合わせる」を使っている）なら、新しい品ぞろえで決め直す
 * （素材が「先月と同じ」のまま 1 か月遅れないように。自動のままなら何もしない：自動は作業台に合わせて量が替わる）
 */
function rematch(s: P1State) {
  const manualOn = Object.values(s.proc.qty).some((q) => q && !q.auto);
  if (!manualOn || !buyersOf(s).length) return;
  const need = procNeed(s, goodsBalance(s));
  for (const o of procMats(s)) if (need[o.m] != null) setProcQty(s, o.m, need[o.m]!);
}

// ---------------------------------------------------------------- 束 Q（W6T）：地図の吹き出しの主のキー（popkey.ts）が使う手
// 行（次の一手）と同じ関数で、同じ人・同じ品を選ぶ（新しい選び方は作らない）。ここは入口だけ。

/** 作業台 slot に人を置く手：待機中の人（idleFor）→ いなければ雇える候補（hireFor）。行の「待機中の◯◯を作業台 N の職人に置く」と同じ */
export const benchPersonMove = (s: P1State, slot: number): Move | null => personMove(s, 'craft', 'stall', stallWhy({ stage: 'craft', why: 'noworker' }), 0, slot);
/** 作業台 slot の作る物を決める手（makeForFree）。行の「作業台 N で「◯◯」を作る」と同じ */
export function benchMakeMove(s: P1State, slot: number): Move | null {
  const steps = makeForFree(s, slot);
  const x = (steps[0] as Extract<Step, { k: 'make' }> | undefined)?.x;
  if (!x) return null;
  return withPlan(s, mk({ id: 'make:first', src: 'stall', stage: 'craft', why: stallWhy({ stage: 'craft', why: 'nomake' }), title: t(`作業台 ${slot + 1} で「${goodsName(x)}」を作る`, `Make ${goodsName(x)} on bench ${slot + 1}`) }), manual(steps));
}
/** お店 uid に店員を置く手：待機中の人（idleFor）→ いなければ「店員を雇う」（人材登用へ。clerkMove と同じ） */
export function shopClerkMove(s: P1State, uid: number): Move | null {
  const sh = s.shops[uid];
  if (!sh || sh.staff != null) return null;
  const nm = shopNm(s, uid);
  const base = { src: 'stall' as const, stage: 'sell' as const, why: t(`${nm}の売り場に人がいません（お店が閉まっています）`, `${nm} has nobody on the floor (the shop is closed)`) };
  const hero = idleFor(s, 'shop');
  if (hero != null) return { ...withPlan(s, mk({ ...base, id: 'assign:shop', title: t(`待機中の${heroNm(hero)}を${nm}の店員に置く`, `Put idle ${heroNm(hero)} on the floor at ${nm}`) }), manual([{ k: 'act', a: { k: 'assign', hero, task: 'shop', target: uid } }])), free: true };
  const cand = hireFor(s, 'shop');
  if (cand == null) return null;
  const wage = Math.round(wageOf(cand) * wageMul(s));
  return mk({ ...base, id: 'hire:shop', title: t('店員を雇う', 'Hire a clerk'), cost: { money: signFee(s, cand), rp: 0, monthly: wage }, trade: [t(`毎月 ${g(wage)}（月給）`, `${g(wage)}/mo salary`)], go: { k: 'screen', id: 'hire', task: 'shop' } });
}
/** 置き場所を広げる手（storeMove：倉庫の強化・倉庫を建てる） */
export const storeFixMove = (s: P1State): Move | null => storeMove(s, 'stall', stallWhy({ stage: 'buy', why: 'full' }));
/** ルートの無い素材で止まっている作業台：ルートを開く手（routeMove） */
export const routeFixMove = (s: P1State): Move | null => routeMove(s, 'stall');
/** 素材 m を 1 ロット注文する手（scm.ts の markMove と同じ中身） */
export function matOrderMove(s: P1State, m: Mat): Move {
  const mv = withPlan(s, mk({ id: `order:${m}`, src: 'stall', stage: 'buy', why: t('素材が切れそうです', 'Materials are running low'), title: t(`素材「${MATS[m].name}」を ${LOT} 個、問屋に注文する`, `Order ${LOT} ${MATS[m].name} from the wholesaler`) }), manual([{ k: 'order', m, lots: 1 }]));
  return mv;
}
/** 状態の印と、手を実行した回数（popkey.ts が、同じ状態の描き直しで計算し直さないために使う） */
export const planStateKey = (s: P1State) => `${keyOf(s)}#${rev}`;
