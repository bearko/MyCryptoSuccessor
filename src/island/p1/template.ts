/**
 * 束 Q（W3A・R1-15）：「前の町の型で開業」（DOM なし・テストつき。画面 uix/screens/template.ts・打ち手の層 planmoves.ts・自動プレイが同じ関数を使う）。
 * 2 つ目からの町に着いたとき、遊ぶ人が決めるのは 3 つだけ：① 工房の置き場所 ② 1 軒目のお店の置き場所 ③ この町の売れ筋から主力 1 つ。
 * 残り（作業台・職人と作る物・素材・調達係・運搬係・店員・棚・アルバイト）は、前の町の最後の形（TownShape。land.ts の moveTo が
 * 町を離れる直前に shapeOf で覚える）から決めて、まとめて実行する。工事が終わるまで打てない手は予約にして、工事が終わった日に打つ（tplTick）。
 * 払えない手は「あとで」：毎日、払えるようになったら打つ（手元に、ひと月の給料と維持費の半分は残す）。
 * 値段は今の建築・設備投資・注文と同じ（新しい換算は作らない）。人は手空きの人だけを置く（雇わない）。
 * Rare からの部長が配置を埋める業務（店員・運搬・調達）は、部長に任せる（重ねない）。
 * docs/ISLAND_PHASE1.md「前の町の型で開業（束 Q・W3A）」
 */
import { t } from '../../i18n';
import { DEF } from '../defs';
import { INVEST, MATS, P1B, PRODUCT, aptitude, skuParts, type Mat, type Sku, type Task, type Tier } from './data';
import type { Dir } from '../sim';
import { sectorProfile } from './company';
import { LOT, allowedDirs, assign, build, canBuild, canPlaceAt, craftCheck, hasRoute, invLv, invest, market, makeSku, myShops, myWorkshop, order, partMax, recipeOf, unitPrice, wsAny, type P1State, type PBuilding } from './model';
import { shopHeatAt } from './mapviz';
import { partMonthly } from './moves';
import { runnerOf } from './deleg';
import { sectorDef } from './company';
import type { Move } from './planmoves';

// ---------------------------------------------------------------- 型

/** 前の町の最後の形 */
export interface TownShape {
  from: string;
  tier: Tier;
  /** 作業台ごとの作る物（null は空いた台） */
  benches: (Sku | null)[];
  /** 1 軒目のお店（いちばん棚の多いお店）の種類・棚・アルバイト */
  shop: { id: string; shelves: number; part: number } | null;
  shops: number;
  clerks: number;
  haulers: number;
  buyers: number;
}
export type TplStep =
  | { k: 'build'; id: string; at: [number, number, Dir]; cost: number }
  | { k: 'bench'; cost: number }
  | { k: 'worker'; slot: number }
  | { k: 'make'; slot: number; x: Sku }
  | { k: 'order'; m: Mat; lots: number; cost: number }
  | { k: 'buyer' }
  | { k: 'hauler' }
  /** n：何軒目のお店の店員か（0＝1 軒目。無ければ 0） */
  | { k: 'clerk'; n?: number }
  /** 束 Q（W3A）：2 軒目からのお店（前の町の数まで。置き場所は見込み客の多い所） */
  | { k: 'shop2'; id: string; cost: number }
  | { k: 'shelf'; cost: number }
  | { k: 'part'; n: number; monthly: number };
export interface TplPick {
  ws: [number, number, Dir];
  shop: [number, number, Dir];
  main: Sku;
}
/** 予約（セーブの flags.tpl。無くてよい項目） */
export interface TplRun {
  /** 打っていない手（工事待ち・あとで） */
  q: TplStep[];
  /** 始めた日（あとで の手は TPL.keepDays で諦める） */
  at: number;
  sector: string;
  /** 1 軒目のお店の uid（建てたお店） */
  shop?: number;
  /** 2 軒目からのお店の uid（建てた順） */
  more?: number[];
}

/** 決まりの数 */
export const TPL = {
  /** あとでの手を待つ日数（これをこえたら一覧から外す） */
  keepDays: 90,
  /**
   * あとでの手を払うとき、手元に残す月数（給料と維持費）。2 軒目からのお店はこの 2 倍を残す。
   * 束 Q（W3B）：2 → 3。2 か月ぶんだと、型のあとの素材の買い付け（給料・維持費に入らない）で、上の町に着いた月に資金がマイナスになっていた
   */
  keepMonths: 3,
  /** 素材の最初の注文（ロット。作業台ごと） */
  lots: 2,
  /** 型で建てるお店の数の上限（1 軒目を含む。町のランクごと：Common の町は小さいので 2 軒まで） */
  shops: { C: 2, U: 4, R: 4, E: 4, L: 1 } as Record<Tier, number>,
};

const inTut = (s: Pick<P1State, 'tut'>) => typeof s.tut === 'number' && s.tut < 99;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- 前の町の形

/** いまの町の形（工房が無ければ null）。land.ts の moveTo が、町を離れる直前に flags.tplShape へ */
export function shapeOf(s: P1State): TownShape | null {
  if (!myWorkshop(s)) return null;
  const shops = myShops(s);
  const big = [...shops].sort((a, b) => (s.shops[b.uid]?.shelves.length ?? 0) - (s.shops[a.uid]?.shelves.length ?? 0))[0];
  const sh = big ? s.shops[big.uid] : undefined;
  const n = (task: Task) => s.staff.filter((x) => x.task === task).length;
  return {
    from: s.sector ?? 'c1',
    tier: s.tier ?? 'C',
    benches: s.slots.map((x) => x.sku ?? null),
    shop: big && sh ? { id: big.id, shelves: sh.shelves.length, part: sh.part ?? 0 } : null,
    shops: shops.length,
    clerks: n('shop'),
    haulers: n('transport'),
    buyers: n('buy'),
  };
}

/** 型で開業を出す町：手引きのあと・2 つ目からの町（前の町の形がある）・工房がまだ無い・まだ型を使っていない・都ではない */
export function tplDue(s: P1State): boolean {
  if (inTut(s) || s.tier === 'L') return false;
  const sh = s.flags.tplShape;
  if (!sh || sh.from === s.sector) return false;
  // 前の町の予約（町を移った日のまま残っている）は数えない（次の日の tplTick が消す）
  if ((s.flags.tpl && s.flags.tpl.sector === (s.sector ?? 'c1')) || (s.flags.tplDone ?? []).includes(s.sector ?? 'c1')) return false;
  return !s.buildings.some((b) => b.owner === 'me' && (b.id === 'workshop' || P1B[b.id]?.kind === 'shop'));
}

// ---------------------------------------------------------------- 町の個性・置き場所・主力

export interface TownLook {
  tag: string;
  gap: string[];
  cheap: Mat[];
  /** いちばん強い他社（名前・月の売上） */
  top: { name: string; sales: number } | null;
}
export function townLook(s: P1State): TownLook {
  const pr = sectorProfile(s);
  const rv = [...s.rivals].filter((r) => !r.gone).sort((a, b) => b.base - a.base)[0];
  const def = pr?.rivals?.find((x: { id: string }) => x.id === rv?.id);
  return { tag: pr?.tag ?? '', gap: pr?.gap ?? [], cheap: pr?.cheap ?? [], top: rv ? { name: def?.name ?? rv.id, sales: Math.round(rv.base) } : null };
}

export interface Spot {
  at: [number, number, Dir];
  /** 見込み（お店：見込み客の数。工房：町の真ん中からの近さ 0〜1） */
  est: number;
}
/** 置ける場所（道に面した所だけ）。お店は見込み客の多い順、工房は町の真ん中に近い順。max 個まで・互いに 3 マス以上はなす */
export function spotsFor(s: P1State, id: string, max = 3): Spot[] {
  const all: Spot[] = [];
  const mid = (s.n - 1) / 2;
  for (let j = 0; j < s.n; j++)
    for (let i = 0; i < s.n; i++) {
      const dirs = allowedDirs(s, id, i, j);
      if (!dirs.length) continue;
      const est = P1B[id]?.kind === 'shop' ? shopHeatAt(s, i, j).est : 1 - (Math.abs(i - mid) + Math.abs(j - mid)) / Math.max(1, s.n);
      all.push({ at: [i, j, dirs[0]], est });
    }
  all.sort((a, b) => b.est - a.est || a.at[1] - b.at[1] || a.at[0] - b.at[0]);
  const out: Spot[] = [];
  for (const x of all) {
    if (out.some((y) => Math.abs(y.at[0] - x.at[0]) + Math.abs(y.at[1] - x.at[1]) < 3)) continue;
    out.push(x);
    if (out.length >= max) break;
  }
  return out;
}

/** 主力の候補（この町の売れ筋：まだ誰も売っていない品を先に・いま作れる物だけ。最大 3） */
export function mainOptions(s: P1State, max = 3): Sku[] {
  // 作れる物。並びは「何も要らない → Uncommon 版だけが釜・開発の要る物（コモン版は作れる）→ 素材のルートが要る物
  // （ルートを開くまで素材が届かない：Uncommon の 2 つ目からの町）」の順。同じ段の中は、まだ誰も売っていない品・需要の順
  const ok = (x: Sku) => [null, 'mats', 'full'].includes(craftCheck(s, x, null));
  const tier = (n: ReturnType<typeof market>[number]['need']) => (!n ? 0 : n.kind === 'pot' || n.kind === 'dev' ? 1 : n.kind === 'route' ? 2 : 9);
  const rows = market(s).filter((r) => tier(r.need) < 9 && ok(makeSku(r.p.key)));
  rows.sort((a, b) => tier(a.need) - tier(b.need) || Number(b.gap) - Number(a.gap) || Number(a.saturated) - Number(b.saturated) || b.demand - a.demand);
  return rows.slice(0, max).map((r) => makeSku(r.p.key));
}

/** 自動プレイ・打ち手の層の決め方：工房は町の真ん中、お店は見込み客のいちばん多い所、主力は売れ筋の 1 つ目 */
export function autoPick(s: P1State): TplPick | null {
  const ws = spotsFor(s, 'workshop', 1)[0];
  const id = s.flags.tplShape ? shopIdOf(s, s.flags.tplShape) : 'general_store';
  // お店は工房と重ならない所（工房を置いたとして見る）
  const shop = ws ? spotsFor(s, id, 6).find((x) => !overlaps(s, 'workshop', ws.at, id, x.at)) : undefined;
  const main = mainOptions(s, 1)[0];
  return ws && shop && main ? { ws: ws.at, shop: shop.at, main } : null;
}
function overlaps(s: P1State, a: string, at: [number, number, Dir], b: string, bt: [number, number, Dir]): boolean {
  const fake: PBuilding = { uid: -99, id: a, i: at[0], j: at[1], dir: at[2], left: 1, owner: 'me' };
  s.buildings.push(fake);
  try {
    return canPlaceAt(s, b, bt[0], bt[1], bt[2]) != null;
  } finally {
    s.buildings.pop();
  }
}

// ---------------------------------------------------------------- 型 → 手の並び

/** 1 軒目のお店の種類（前の町のいちばん大きいお店。この町で建てられなければ（ランク・パネル）よろず屋） */
export function shopIdOf(s: P1State, sh: TownShape): string {
  const id = sh.shop?.id;
  if (!id || P1B[id]?.kind !== 'shop') return 'general_store';
  const e = canBuild(s, id);
  return e == null || e === 'money' ? id : 'general_store';
}

/** 前の町の形 → この町の手の並び（作る物は主力 → 前の町の物のうち、この町で作れる物 → 主力） */
export function tplSteps(s: P1State, sh: TownShape, pick: TplPick): TplStep[] {
  const out: TplStep[] = [];
  const shopId = shopIdOf(s, sh);
  out.push({ k: 'build', id: 'workshop', at: pick.ws, cost: P1B.workshop.cost });
  out.push({ k: 'build', id: shopId, at: pick.shop, cost: P1B[shopId].cost });
  const nb = Math.max(1, sh.benches.length);
  const lv0 = invLv(wsAny(s), 'bench');
  const benchCosts = INVEST.bench.cost;
  // 作業台：前の町と同じ数まで（設備投資の段の値段のまま）
  for (let k = 1; k < nb && lv0 + k - 1 < benchCosts.length; k++) out.push({ k: 'bench', cost: benchCosts[lv0 + k - 1] });
  const benches = 1 + out.filter((x) => x.k === 'bench').length;
  // 作る物：1 台目は主力。ほかの台は前の町の物（この町で作れる物）、無ければ主力
  const prev = [...new Set(sh.benches.filter((x): x is Sku => !!x && x !== pick.main))].filter((x) => craftCheck(s, x, null) == null || ['mats', 'full', 'skill'].includes(craftCheck(s, x, null) ?? ''));
  const items: Sku[] = [pick.main];
  for (let k = 1; k < benches; k++) items.push(prev[k - 1] ?? pick.main);
  items.forEach((x, slot) => {
    out.push({ k: 'worker', slot });
    out.push({ k: 'make', slot, x });
  });
  // 素材：作る物ごとに、最初の 2 ロット（ルートのある素材だけ）
  const mats = new Map<Mat, number>();
  for (const x of items) for (const [m, q] of Object.entries(recipeOf(x)) as [Mat, number][]) if (hasRoute(s, m)) mats.set(m, (mats.get(m) ?? 0) + (q ?? 0) * TPL.lots);
  for (const [m, need] of mats) {
    const lots = Math.max(1, Math.ceil(need / LOT));
    out.push({ k: 'order', m, lots, cost: unitPrice(s, m) * lots * LOT });
  }
  // 人：調達係・運搬係は前の町と同じ数（少なくとも 1 人）・1 軒目の店員
  // お店：前の町と同じ数まで（上限 TPL.shops）。2 軒目からは見込み客の多い所へ、店員つき
  const nShops = Math.max(1, Math.min(TPL.shops[s.tier ?? 'C'] ?? 1, sh.shops));
  for (let k = 1; k < nShops; k++) out.push({ k: 'shop2', id: shopId, cost: P1B[shopId].cost });
  for (let k = 0; k < Math.max(1, sh.buyers); k++) out.push({ k: 'buyer' });
  // 運ぶ人：前の町と同じ数（お店 2 軒に 1 人は）
  for (let k = 0; k < Math.max(1, sh.haulers, Math.ceil(nShops / 2)); k++) out.push({ k: 'hauler' });
  for (let k = 0; k < nShops; k++) out.push({ k: 'clerk', n: k });
  // 棚とアルバイト：前の町の 1 軒目と同じ（設備投資の段の値段のまま）
  const base = P1B[shopId]?.shelves ?? 1;
  const want = Math.max(base, Math.min(base + INVEST.shelves.cost.length, sh.shop?.shelves ?? base));
  for (let k = 0; k < want - base; k++) out.push({ k: 'shelf', cost: INVEST.shelves.cost[k] });
  if (sh.shop?.part) out.push({ k: 'part', n: sh.shop.part, monthly: sh.shop.part * partMonthly() });
  return out;
}

/** 費用の合計・毎月・払ったあとの資金・「あとで」（いまの資金で上から払っていき、払えない手） */
export function tplCost(s: P1State, steps: TplStep[]): { total: number; monthly: number; after: number; later: TplStep[] } {
  let left = s.money;
  const later: TplStep[] = [];
  let total = 0;
  // 建てる 2 つは資金の内なら払う。ほかの手は、手元に keepOf（2 か月ぶんの給料と維持費）を残せる分だけ（実行の tplTick と同じ）
  const keep = keepOf(s);
  for (const x of steps) {
    const c = 'cost' in x ? x.cost : 0;
    if (!c) continue;
    const need = x.k === 'build' ? c : x.k === 'shop2' ? c + keep * 2 : c + keep;
    if (need > left) {
      later.push(x);
      continue;
    }
    left -= c;
    total += c;
  }
  const shopId = steps.find((x): x is Extract<TplStep, { k: 'build' }> => x.k === 'build' && x.id !== 'workshop')?.id ?? 'general_store';
  const monthly = (P1B.workshop.upkeep ?? 0) + (P1B[shopId]?.upkeep ?? 0) + sum(steps.map((x) => (x.k === 'part' ? x.monthly : 0)));
  return { total, monthly, after: Math.round(left), later };
}

/** 手の 1 行（確かめの札・あとでの一覧） */
export function stepText(x: TplStep): string {
  switch (x.k) {
    case 'build':
      return t(`${DEF[x.id]?.name ?? x.id}を建てる`, `Build the ${DEF[x.id]?.name ?? x.id}`);
    case 'bench':
      return t('作業台を 1 台足す', 'Add a workbench');
    case 'worker':
      return t(`作業台 ${x.slot + 1} に、手の空いた職人を置く`, `Put a free crafter on bench ${x.slot + 1}`);
    case 'make':
      return t(`作業台 ${x.slot + 1} で${PRODUCT[skuParts(x.x)[0]]?.name ?? x.x}を作る`, `Bench ${x.slot + 1} makes ${PRODUCT[skuParts(x.x)[0]]?.name ?? x.x}`);
    case 'order':
      return t(`素材「${MATS[x.m]?.name ?? x.m}」を ${x.lots * LOT} 個注文`, `Order ${x.lots * LOT} ${MATS[x.m]?.name ?? x.m}`);
    case 'buyer':
      return t('調達係を置く', 'Assign a buyer');
    case 'hauler':
      return t('運ぶ人を置く', 'Assign a hauler');
    case 'clerk':
      return x.n ? t(`${x.n + 1} 軒目に店員を置く`, `Assign a clerk to shop ${x.n + 1}`) : t('店員を置く', 'Assign a clerk');
    case 'shelf':
      return t('棚を 1 段足す', 'Add a shelf');
    case 'shop2':
      return t(`${DEF[x.id]?.name ?? x.id}をもう 1 軒（見込み客の多い所）`, `Another ${DEF[x.id]?.name ?? x.id} (where most customers are)`);
    case 'part':
      return t(`アルバイトを ${x.n} 人`, `${x.n} part-timers`);
  }
}

// ---------------------------------------------------------------- 実行

/** 部長・リーダー（Rare から）の「配置換え」（空いた作業台・お店・運搬・調達に待機中の人を回す）が動いていれば、型では人を置かない（重ねない） */
const headCovers = (s: P1State) => !!runnerOf(s, 'swap');
/** 手の空いた人（その仕事の適性の高い順） */
function freeFor(s: P1State, task: Task): number | null {
  const xs = s.staff.filter((x) => x.task == null && !x.resting);
  xs.sort((a, b) => aptitude(b.stats, task) - aptitude(a.stats, task));
  return xs[0]?.hero ?? null;
}
/** 手元に残すお金（2 か月ぶんの給料と維持費。あとでの手は、これを割らない分だけ払う：支度金の町でも資金をマイナスにしない） */
function keepOf(s: P1State): number {
  const wages = sum(s.staff.map((x) => x.wage));
  const upkeep = sum(s.buildings.filter((b) => b.owner === 'me').map((b) => P1B[b.id]?.upkeep ?? 0));
  return (wages + upkeep) * TPL.keepMonths;
}

/** 1 つの手を打つ。'wait'＝工事待ち・'money'＝払えない・'skip'＝打てない（外す）・null＝打った */
function stepRun(s: P1State, run: TplRun, x: TplStep, keep: number): 'wait' | 'money' | 'skip' | null {
  const ws = myWorkshop(s);
  const shop = run.shop != null ? myShops(s).find((b) => b.uid === run.shop) : undefined;
  const pay = (c: number) => s.money - c >= keep;
  const shopN = (n: number) => {
    const uid = n === 0 ? run.shop : run.more?.[n - 1];
    return uid != null ? myShops(s).find((b) => b.uid === uid) : undefined;
  };
  switch (x.k) {
    case 'build': {
      if (!pay(x.cost) && keep > 0) return 'money';
      if (s.money < x.cost) return 'money';
      let at = x.at;
      if (canPlaceAt(s, x.id, at[0], at[1], at[2])) {
        // 置けなくなっていたら（ほかの建物）：同じ種類の置ける所へ
        const alt = spotsFor(s, x.id, 1)[0];
        if (!alt) return 'skip';
        at = alt.at;
      }
      const b = build(s, x.id, at[0], at[1], at[2]);
      if (typeof b === 'string') return b === 'money' ? 'money' : 'skip';
      if (x.id !== 'workshop') run.shop = b.uid;
      return null;
    }
    case 'bench': {
      if (!ws) return 'wait';
      if (!pay(x.cost)) return 'money';
      const e = invest(s, ws.uid, 'bench');
      return e == null ? null : e === 'money' ? 'money' : 'skip';
    }
    case 'worker': {
      if (!ws) return 'wait';
      const sl = s.slots[x.slot];
      if (!sl) return 'wait';
      if (sl.worker != null || headCovers(s)) return null;
      const h = freeFor(s, 'craft');
      if (h == null) return 'skip';
      return assign(s, h, 'craft', x.slot) == null ? null : 'skip';
    }
    case 'make': {
      const sl = s.slots[x.slot];
      if (!ws || !sl) return 'wait';
      if (!sl.sku) Object.assign(sl, { sku: x.x, repeat: true, left: 0, progress: 0 });
      if (s.proc.items.length && !s.proc.items.includes(x.x)) s.proc.items.push(x.x);
      return null;
    }
    case 'order': {
      if (!ws) return 'wait';
      if (!pay(x.cost)) return 'money';
      const e = order(s, x.m, x.lots);
      return e == null ? null : e === 'money' ? 'money' : 'skip';
    }
    case 'shop2': {
      // 工房とお店の 1 軒目が建ってから（置き場所を見込みで選ぶので）
      if (!ws || !shop) return 'wait';
      if (!pay(x.cost + keep)) return 'money';
      const at = spotsFor(s, x.id, 1)[0];
      if (!at) return 'skip';
      const b = build(s, x.id, at.at[0], at.at[1], at.at[2]);
      if (typeof b === 'string') return b === 'money' ? 'money' : 'skip';
      (run.more ??= []).push(b.uid);
      return null;
    }
    case 'buyer':
    case 'hauler':
    case 'clerk': {
      const task: Task = x.k === 'buyer' ? 'buy' : x.k === 'hauler' ? 'transport' : 'shop';
      const sb = x.k === 'clerk' ? shopN(x.n ?? 0) : undefined;
      if (task === 'shop' ? !sb : !ws) {
        // 2 軒目からのお店が「あとで」のまま諦めたら、その店員の手も外す
        if (x.k === 'clerk' && (x.n ?? 0) > 0 && !run.q.some((y) => y.k === 'shop2') && (run.more?.length ?? 0) < (x.n ?? 0)) return 'skip';
        return 'wait';
      }
      if (headCovers(s)) return null;
      if (task === 'shop' && s.shops[sb!.uid]?.staff != null) return null;
      const h = freeFor(s, task);
      if (h == null) return 'skip';
      return assign(s, h, task, task === 'shop' ? sb!.uid : null) == null ? null : 'skip';
    }
    case 'shelf': {
      if (!shop) return 'wait';
      if (!pay(x.cost)) return 'money';
      const e = invest(s, shop.uid, 'shelves');
      return e == null ? null : e === 'money' ? 'money' : 'skip';
    }
    case 'part': {
      if (!shop) return 'wait';
      const sh = s.shops[shop.uid];
      if (!sh) return 'wait';
      sh.part = Math.max(sh.part, Math.min(partMax(s, shop.uid), x.n));
      return null;
    }
  }
}

/** 型で開業する：建てる 2 つはいま、残りは予約（工事が終わった日に tplTick が打つ）。打った手の数と「あとで」 */
export function tplStart(s: P1State, sh: TownShape, pick: TplPick): { ok: boolean; did: number; later: TplStep[] } {
  const steps = tplSteps(s, sh, pick);
  const run: TplRun = { q: steps, at: s.day, sector: s.sector ?? 'c1' };
  delete s.flags.tpl;
  // 建てる 2 つは、いまの資金で（手元を残す決まりは使わない：開業そのもの）
  let did = 0;
  const built = new Set<TplStep>();
  for (const x of steps.filter((y) => y.k === 'build')) if (stepRun(s, run, x, 0) == null) {
    did++;
    built.add(x);
  }
  if (!did) return { ok: false, did: 0, later: steps };
  run.q = steps.filter((y) => !built.has(y));
  s.flags.tpl = run;
  s.flags.tplDone = [...new Set([...(s.flags.tplDone ?? []), run.sector])];
  const r = tplTick(s);
  return { ok: true, did: did + r.did, later: tplLater(s) };
}

/** 毎日：工事の終わった手・払えるようになった手を打つ（打てない手は外す）。済んだら予約を消す */
export function tplTick(s: P1State): { did: number } {
  const run = s.flags.tpl;
  if (!run) return { did: 0 };
  if (run.sector !== (s.sector ?? 'c1') || s.day - run.at > TPL.keepDays) {
    delete s.flags.tpl;
    return { did: 0 };
  }
  const keep = keepOf(s);
  let did = 0;
  const left: TplStep[] = [];
  for (const x of run.q) {
    const r = stepRun(s, run, x, keep);
    if (r == null) did++;
    else if (r === 'wait' || r === 'money') left.push(x);
  }
  run.q = left;
  if (!left.length) delete s.flags.tpl;
  return { did };
}
/** まだ打っていない手のうち、払えなくて待っている手（工事待ちの手は除く） */
export function tplLater(s: P1State): TplStep[] {
  const run = s.flags.tpl;
  if (!run) return [];
  const ws = !!myWorkshop(s);
  const shop = run.shop != null && myShops(s).some((b) => b.uid === run.shop);
  return run.q.filter((x) => 'cost' in x && x.cost > 0 && (x.k === 'build' || ((x.k === 'bench' || x.k === 'order') && ws) || ((x.k === 'shelf' || x.k === 'shop2') && shop)));
}
/** 費用の合計（建てる・設備・素材。人を置くのは無料） */
export const stepsCost = (xs: TplStep[]) => sum(xs.map((x) => ('cost' in x ? x.cost : 0)));

// ---------------------------------------------------------------- 打ち手の層の 1 手（いちばんの案）

/** 「前の町の型で開業」の手（planmoves.ts の decide が、型で開業を出す町の先頭に置く）。置き場所と主力は autoPick（画面では選び直せる） */
export function tplMove(s: P1State): Move | null {
  const sh = s.flags.tplShape;
  const pick = sh ? autoPick(s) : null;
  if (!sh || !pick) return null;
  const steps = tplSteps(s, sh, pick);
  const c = tplCost(s, steps);
  const from = sectorDef(sh.from).name;
  const later = c.later.map((x) => stepText(x));
  return {
    id: 'tpl',
    src: 'setup',
    stage: 'craft',
    title: t('前の町の型で開業', 'Open with the last town’s setup'),
    why: t(`${from}の形（作業台 ${Math.max(1, sh.benches.length)}・お店・人）を、この町でまとめて`, `${from}’s setup (benches ${Math.max(1, sh.benches.length)}, a shop, people), all at once here`),
    cost: { money: c.total, rp: 0, monthly: c.monthly },
    units: 0,
    size: 'L',
    trade: later.length ? [t(`あとで：${later.join('・')}`, `Later: ${later.join(', ')}`)] : [],
    tpl: pick,
    free: false,
  };
}
/** 打ち手の層・自動プレイの実行（runMove）。打ったことの 1 行 */
export function tplRun(s: P1State, pick: TplPick): { ok: boolean; err?: 'money' | 'gone'; did: string[] } {
  const sh = s.flags.tplShape;
  if (!sh || !tplDue(s)) return { ok: false, err: 'gone', did: [] };
  const r = tplStart(s, sh, pick);
  if (!r.ok) return { ok: false, err: 'money', did: [] };
  const later = r.later.map((x) => stepText(x));
  return { ok: true, did: [t('前の町の型で開業：工房とお店の工事を始めました。できしだい、人と作る物がそろいます', 'Opened with the last town’s setup: building the workshop and shop. People and products follow as they finish'), ...(later.length ? [t(`あとで：${later.join('・')}`, `Later: ${later.join(', ')}`)] : [])] };
}
