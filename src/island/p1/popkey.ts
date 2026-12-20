/**
 * 束 Q（W6T）：地図の建物を押したときの吹き出しの主のキーを「いま要る手」にする（DOM なし：tile.ts が描き、テストが使う）。
 * よく使う操作（職人を置く・作る物を決める・店員を置く・主力を替える・素材を注文する・店員を雇う）を、地図から 2〜3 押しに。
 *
 * - 名指しの人・品は、行（次の一手）と同じ関数で選ぶ（planmoves.ts の personMove・makeForFree・idleFor・hireFor・storeMove・routeMove、
 *   orders.ts の lowMat・shelfPicks）。新しい選び方は作らない。主力の替え先だけは、棚に並んでいる品のうち在庫のいちばん多い品（下の mainSwap）
 * - 1 つの建物で 2 つ以上あるときの順：休業中（店員）＞ 作業台が空き ＞ 作る物が未定・素材で止まっている ＞ 主力の品切れ・棚が空 ＞ 素材切れ
 * - 押すと、その場で実行（お金・研究ポイントを使う手・人を雇う手は、確かめの 1 枚 moveconfirm を挟む。confirm）
 * - 要る手が無いときは null（今の「工房を開く／お店を開く」が主のキーのまま）
 * - 手引き（tut < 99）・発掘中・工事中は null（手引きが光らせる目印と段の進み方を変えない）
 * 仕様は docs/ISLAND_PHASE1.md「建物の吹き出しの主のキー（W6T）」。
 */
import { isEn, t } from '../../i18n';
import { MATS, P1B, skuParts, unitsX, type Mat, type Sku } from './data';
import { craftCheck, hasRoute, myWorkshop, poolFree, procLeft, recipeOf, unitPrice, LOT, type P1State, type PBuilding } from './model';
import { benchMakeMove, benchPersonMove, matOrderMove, routeFixMove, shopClerkMove, storeFixMove, moveOfPlan, planStateKey, type Move } from './planmoves';
import { lowMat, shelfPicks } from './orders';
import { storeFull } from './stock';
import { manualPlan, planOf, shopNm } from './plan';
import { goodsName } from './moves';
import { heroNm } from './deleg';
import type { PropAct } from './deleg';

export type PopKeyKind = 'crafter' | 'hirecraft' | 'make' | 'route' | 'order' | 'clerk' | 'hireclerk' | 'main' | 'shelf' | 'store';
export interface PopKey {
  kind: PopKeyKind;
  /** キーの字（動詞で終わる。名指しの名前入り） */
  label: string;
  /** 打つ手（runMove で実行・確かめの 1 枚に渡す。go だけの手もある） */
  move: Move;
  /** 確かめの 1 枚を挟む（お金・研究ポイントを使う・人を雇う） */
  confirm: boolean;
  /** 実行したあとの知らせ（20 字まで） */
  done: string;
  /** なぜ（吹き出しのセリフ。数字の 1 行の代わりに出す。12 字ほど・丁寧語） */
  why: string;
}

const g = (v: number) => `${Math.round(v).toLocaleString('en-US')} G`;
const inTut = (s: Pick<P1State, 'tut'>) => typeof s.tut === 'number' && s.tut < 99;
/** 知らせは 20 字まで（長い名前は切る） */
export const TOAST_MAX = 20;
/** 英語は字の数え方が違うので、48 字まで（名前を切らない） */
const clip = (x: string) => {
  const max = isEn ? 48 : TOAST_MAX;
  return x.length <= max ? x : `${x.slice(0, max - 1)}…`;
};
/** 手に、人を雇う段があるか */
const hires = (m: Move) => !!m.plan?.steps.some((st) => st.k === 'act' && st.a.k === 'hire');
/** 確かめの 1 枚が要るか：お金・研究ポイント・毎月の費用を使う・人を雇う */
export const needsConfirm = (m: Move) => m.cost.money > 0 || m.cost.rp > 0 || m.cost.monthly > 0 || hires(m);

/**
 * 素材が切れそう：いちばん先に切れる素材（lowMat）が、手元と注文中を合わせて、作っている台の 2 ロットぶんに足りない
 * （行の手が素材を足すときと同じ見方：planmoves.ts の ordersFor）。注文できる（ルート・月の上限・置き場所）ときだけ
 */
function shortMat(s: P1State): Mat | null {
  const m = lowMat(s);
  if (!m) return null;
  const need = s.slots.reduce((a, sl) => a + (sl.worker != null && sl.sku ? (recipeOf(sl.sku)[m] ?? 0) * 2 : 0), 0);
  if (need <= 0) return null;
  const left = (s.mats[m] ?? 0) + (s.orders ?? []).filter((o) => o.m === m).reduce((a, o) => a + o.qty, 0);
  if (left >= need) return null;
  return canOrder(s, m) ? m : null;
}
const canOrder = (s: P1State, m: Mat) => hasRoute(s, m) && LOT <= procLeft(s) && LOT <= poolFree(s);
function orderKey(s: P1State, m: Mat): PopKey {
  const cost = unitPrice(s, m) * LOT;
  const mv = matOrderMove(s, m);
  const nm = MATS[m]?.name ?? m;
  return { kind: 'order', why: t(`${nm}が切れそうです`, `Running low on ${nm}`), label: t(`${nm}を 1 ロット注文（${g(cost)}）`, `Order 1 lot of ${nm} (${g(cost)})`), move: mv, confirm: true, done: clip(t(`${nm}を ${LOT} 個注文しました`, `Ordered ${LOT} ${nm}`)) };
}
/** 作業台で、素材が足りずに止まっている台と、足りない素材 */
function matStopped(s: P1State): { slot: number; m: Mat } | null {
  for (let k = 0; k < s.slots.length; k++) {
    const sl = s.slots[k];
    if (sl.worker == null || !sl.sku || sl.running || sl.back !== undefined) continue;
    if (craftCheck(s, sl.sku, sl.worker) !== 'mats') continue;
    const m = (Object.entries(recipeOf(sl.sku)) as [Mat, number][]).find(([x, q]) => (s.mats[x] ?? 0) < (q ?? 0))?.[0];
    if (m) return { slot: k, m };
  }
  return null;
}

/** 工房：空いた作業台 → 作る物が未定 → 素材で止まっている（注文・ルート）→ 素材切れ */
function workshopKey(s: P1State): PopKey | null {
  const free = s.slots.findIndex((sl) => sl.worker == null);
  if (free >= 0) {
    const m = benchPersonMove(s, free);
    const step = m?.plan?.steps.find((st) => st.k === 'act' && (st.a.k === 'assign' || st.a.k === 'hire'));
    const hero = step && step.k === 'act' && (step.a.k === 'assign' || step.a.k === 'hire') ? step.a.hero : null;
    if (m && !m.block && hero != null) {
      if (hires(m)) return { kind: 'hirecraft', why: t(`作業台 ${free + 1} が空いています`, `Bench ${free + 1} is free`), label: t(`${heroNm(hero)}を雇って作業台に置く`, `Hire ${heroNm(hero)} for bench ${free + 1}`), move: m, confirm: true, done: clip(t(`${heroNm(hero)}を雇いました`, `Hired ${heroNm(hero)}`)) };
      return { kind: 'crafter', why: t(`作業台 ${free + 1} が空いています`, `Bench ${free + 1} is free`), label: t(`作業台 ${free + 1} に${heroNm(hero)}を置く`, `Put ${heroNm(hero)} on bench ${free + 1}`), move: m, confirm: needsConfirm(m), done: clip(t(`${heroNm(hero)}を作業台 ${free + 1} に置きました`, `${heroNm(hero)} is on bench ${free + 1}`)) };
    }
  }
  const unset = s.slots.findIndex((sl) => sl.worker != null && !sl.sku);
  if (unset >= 0) {
    const m = benchMakeMove(s, unset);
    const x = m?.plan?.steps.find((st) => st.k === 'make');
    if (m && !m.block && x && x.k === 'make') return { kind: 'make', why: t('作る物が決まっていません', 'Nothing chosen to make'), label: t(`作業台 ${unset + 1} で${goodsName(x.x)}を作る`, `Bench ${unset + 1}: make ${goodsName(x.x)}`), move: m, confirm: needsConfirm(m), done: clip(t(`作業台 ${unset + 1} で${goodsName(x.x)}を作ります`, `Bench ${unset + 1} makes ${goodsName(x.x)}`)) };
  }
  const ms = matStopped(s);
  if (ms) {
    if (canOrder(s, ms.m)) return orderKey(s, ms.m);
    if (!hasRoute(s, ms.m)) {
      const r = routeFixMove(s);
      if (r && !r.block && (r.plan || r.go)) return { kind: 'route', why: t(`${MATS[ms.m]?.name ?? ms.m}のルートがありません`, `No route for ${MATS[ms.m]?.name ?? ms.m}`), label: r.title, move: r, confirm: needsConfirm(r) || !r.plan, done: clip(t('ルートを開きました', 'Route opened')) };
    }
  }
  const m = shortMat(s);
  return m ? orderKey(s, m) : null;
}

/** 主力の替え先：主力が品切れ（お店にも工房にも無い）のとき、棚に並んでいる品のうち在庫（お店と工房）のいちばん多い品 */
export function mainSwap(s: P1State, uid: number): Sku | null {
  const sh = s.shops[uid];
  const main = sh?.shelves[0];
  if (!sh || !main) return null;
  const here = (x: Sku) => (sh.shelf[x] ?? 0) + (sh.storage[x] ?? 0);
  if (here(main) > 0 || (s.stock[main] ?? 0) > 0) return null;
  const have = (x: Sku) => here(x) + (s.stock[x] ?? 0);
  const alt = sh.shelves.filter((x): x is Sku => !!x && x !== main && have(x) > 0).sort((a, b) => have(b) - have(a))[0];
  return alt ?? null;
}

/** お店：店員がいない（休業中を先に）→ 主力が品切れ → 棚が空 */
function shopKey(s: P1State, b: PBuilding): PopKey | null {
  const sh = s.shops[b.uid];
  if (!sh) return null;
  const nm = shopNm(s, b.uid);
  if (sh.staff == null) {
    const m = shopClerkMove(s, b.uid);
    if (m && !m.block) {
      if (m.go && !m.plan) return { kind: 'hireclerk', why: t('売り場に人がいません', 'Nobody on the floor'), label: t('店員を雇う', 'Hire a clerk'), move: m, confirm: false, done: '' };
      const a = m.plan?.steps.find((st) => st.k === 'act' && st.a.k === 'assign');
      const hero = a && a.k === 'act' && a.a.k === 'assign' ? a.a.hero : null;
      if (hero != null) return { kind: 'clerk', why: t('売り場に人がいません', 'Nobody on the floor'), label: t(`${heroNm(hero)}を店員に置く`, `Make ${heroNm(hero)} the clerk`), move: m, confirm: needsConfirm(m), done: clip(t(`${heroNm(hero)}を店員に置きました`, `${heroNm(hero)} now runs the shop`)) };
    }
  }
  // 主力が品切れ：棚の品のうち在庫のある品を主力に（お金はかからない）
  const alt = mainSwap(s, b.uid);
  if (alt) {
    const mv = moveOfPlan(s, manualPlan([{ k: 'main', uid: b.uid, x: alt }]), { id: `main:${b.uid}`, stage: 'sell', title: t(`${nm}の主力を「${goodsName(alt)}」に替える`, `Make ${goodsName(alt)} the main item at ${nm}`), why: t('主力が品切れです', 'The main item is sold out') });
    return { kind: 'main', why: t('主力が品切れです', 'The main item is sold out'), label: t(`主力を${goodsName(alt)}に替える`, `Main item: ${goodsName(alt)}`), move: mv, confirm: false, done: clip(t(`主力を${goodsName(alt)}にしました`, `Main item: ${goodsName(alt)}`)) };
  }
  // 棚が空：並べる品は、くわしくの「需要の読み」と同じ shelfPicks の先頭（作り手のいる品。棚を足す手は出さない）
  const idx = sh.shelves.indexOf(null);
  if (idx >= 0 && (sh.staff != null || sh.part > 0)) {
    const p = shelfPicks(s, b.uid).find((x) => x.ok && !x.add && x.units > unitsX(0.5));
    if (p) {
      const [key, rar] = skuParts(p.x);
      const act = { k: 'stock', uid: b.uid, key, rar, idx, add: false, ...(p.make != null ? { make: p.make } : {}) } as PropAct;
      const plan = planOf(s, [act]);
      const mv = moveOfPlan(s, plan, { id: `stock:${key}@${b.uid}`, stage: 'sell', title: t(`${nm}の空いた棚に「${goodsName(p.x)}」を並べる`, `Stock ${goodsName(p.x)} on the free shelf at ${nm}`), why: t('空いた棚があります', 'A shelf is empty'), units: p.units });
      if (!mv.block) return { kind: 'shelf', why: t('空いた棚があります', 'A shelf is empty'), label: t(`${goodsName(p.x)}を棚に並べる`, `Shelve ${goodsName(p.x)}`), move: mv, confirm: needsConfirm(mv) || p.make != null, done: clip(t(`${goodsName(p.x)}を並べました`, `Shelved ${goodsName(p.x)}`)) };
    }
  }
  return null;
}

/** 倉庫：置き場所がいっぱい → 強化。素材が切れそう → 注文 */
function warehouseKey(s: P1State): PopKey | null {
  if (storeFull(s)) {
    const m = storeFixMove(s);
    if (m && m.plan && !m.block && m.id === 'invest:rack') return { kind: 'store', why: t('倉庫がいっぱいです', 'Storage is full'), label: t(`倉庫を強化する（${g(m.cost.money)}）`, `Upgrade warehouse (${g(m.cost.money)})`), move: m, confirm: true, done: clip(t('倉庫を強化しました', 'Warehouse upgraded')) };
  }
  const mt = shortMat(s);
  return mt ? orderKey(s, mt) : null;
}

let memo: { s: P1State; key: string; by: Map<number, PopKey | null> } | null = null;
/** 建物 b の吹き出しの主のキー（要る手が無ければ null）。同じ状態の描き直しでは前の答えを返す（planmoves.ts の planAll と同じ印） */
export function popKeyOf(s: P1State, b: PBuilding): PopKey | null {
  const key = planStateKey(s);
  if (!memo || memo.s !== s || memo.key !== key) memo = { s, key, by: new Map() };
  if (memo.by.has(b.uid)) return memo.by.get(b.uid) ?? null;
  const k = keyOf(s, b);
  memo.by.set(b.uid, k);
  return k;
}
function keyOf(s: P1State, b: PBuilding): PopKey | null {
  if (inTut(s) || s.digRun || b.left > 0 || b.up) return null;
  if (!myWorkshop(s)) return null;
  const kind = P1B[b.id]?.kind;
  if (b.owner === 'me') {
    if (b.id === 'workshop') return workshopKey(s);
    if (kind === 'shop') return shopKey(s, b);
    if (kind === 'warehouse') return warehouseKey(s);
    return null;
  }
  // 問屋（町の建物）：素材が切れそう → 注文
  if (b.owner === 'town' && b.id === 'wholesale') {
    const m = shortMat(s);
    return m ? orderKey(s, m) : null;
  }
  return null;
}
/** 行（次の一手）の名指しと比べるための、手の中の人（置く・雇う）と品（作る・並べる・主力） */
export function popKeyWho(k: PopKey): { hero: number | null; x: Sku | null } {
  let hero: number | null = null;
  let x: Sku | null = null;
  for (const st of k.move.plan?.steps ?? []) {
    if (st.k === 'act' && (st.a.k === 'assign' || st.a.k === 'hire') && hero == null) hero = st.a.hero;
    if ((st.k === 'make' || st.k === 'main') && x == null) x = st.x;
  }
  return { hero, x };
}
