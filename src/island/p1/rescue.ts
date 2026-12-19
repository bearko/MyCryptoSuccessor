/**
 * 資金の底と立て直し（束 Q・R2-04。docs/ISLAND_PHASE1.md「資金の底と立て直し」）。DOM なしの決まりだけ。
 * - 資金が 0 を切っている月は、月の締めごとに「立て直す」札を出す（rescueOf）：バイトに出せる人・売上 0 のお店（閉めると維持費が止まり、建てた値段の 3 割が戻る）・
 *   置き場所の素材と商品（安く手放す。RESCUE.dump）
 * - 資金が大きくマイナスになったときの、ランドのつなぎの支度金（1 町につき 1 回）は月の締め（model.ts の bridgeOf）
 * 画面は uix/screens/rescue.ts。自動プレイ（scripts/island/weak.ts）も同じ関数で札に従う。
 */
import { RESCUE, type Mat, type Sku } from './data';
import { book } from './company';
import { demolish, matPrice, myShops, priceOf, refundOf, sidePay, upkeepOf, type P1State, type Staff } from './model';

/** 売上 0 のお店 1 軒（先月の締め）：閉めると止まる維持費（月）と、戻るお金 */
export interface IdleShop {
  uid: number;
  id: string;
  upkeep: number;
  back: number;
}
/** 立て直しの札の中身 */
export interface Rescue {
  money: number;
  /** 月の決まった出費（給料と維持費）の見込み */
  burn: number;
  /** バイトに出せる人（持ち場が無い人を先に。修行中・休憩中・もうバイト中の人は除く）と、1 人の月の見込み */
  side: { hero: number; idle: boolean; month: number }[];
  /** バイト中の人数 */
  onSide: number;
  shops: IdleShop[];
  /** 置き場所の素材・商品（数と、手放すと戻るお金） */
  mats: { n: number; back: number };
  goods: { n: number; back: number };
}

const DAYS = 30;
/** 1 ロットの値段（素材は仕入れ値・商品は売値）× RESCUE.dump */
const matBack = (s: P1State, m: Mat, n: number) => Math.floor(matPrice(s, m) * n * RESCUE.dump);
const goodsBack = (s: P1State, x: Sku, n: number) => Math.floor(priceOf(s, x) * n * RESCUE.dump);

/** 売上 0 のお店（先月の締めで売上 0・建ち終わっている）。工房と最後の 1 軒は出さない（売る場所が無くなる） */
export function idleShops(s: P1State): IdleShop[] {
  const all = myShops(s);
  const idle = all.filter((b) => {
    const sh = s.shops[b.uid];
    return sh && sh.last != null && (sh.last.rev ?? 0) <= 0;
  });
  const keep = idle.length >= all.length ? 1 : 0;
  return idle.slice(keep).map((b) => ({ uid: b.uid, id: b.id, upkeep: upkeepOf(s, b), back: refundOf(b) }));
}
const canSide = (st: Staff) => st.task !== 'side' && st.task !== 'train' && st.task !== 'manager' && !st.resting;

/** 立て直しの札の中身。資金が 0 以上なら null */
export function rescueOf(s: P1State): Rescue | null {
  if (s.money >= 0) return null;
  const last = s.reports[s.reports.length - 1];
  const burn = last ? Math.round((last.costs.wages ?? 0) + (last.costs.upkeep ?? 0)) : 0;
  const side = s.staff
    .filter(canSide)
    .map((st) => ({ hero: st.hero, idle: st.task == null, month: sidePay(st) * DAYS }))
    .sort((a, b) => Number(b.idle) - Number(a.idle) || b.month - a.month);
  const mats = Object.entries(s.mats).filter(([, n]) => (n ?? 0) > 0) as [Mat, number][];
  const goods = Object.entries(s.stock).filter(([, n]) => (n ?? 0) > 0) as [Sku, number][];
  return {
    money: Math.round(s.money),
    burn,
    side,
    onSide: s.staff.filter((x) => x.task === 'side').length,
    shops: idleShops(s),
    mats: { n: mats.reduce((a, [, n]) => a + n, 0), back: mats.reduce((a, [m, n]) => a + matBack(s, m, n), 0) },
    goods: { n: goods.reduce((a, [, n]) => a + n, 0), back: goods.reduce((a, [x, n]) => a + goodsBack(s, x, n), 0) },
  };
}

/** バイトの相手（他店）：いちばん小さい他社（assign の決まり：相手は町の他社） */
export const sideTarget = (s: P1State): string | null => s.rivals.find((r) => !r.gone)?.id ?? null;

/** 置き場所の素材（mats）か商品（goods）を全部手放す。戻ったお金を返す */
export function dumpPool(s: P1State, what: 'mats' | 'goods'): number {
  let g = 0;
  if (what === 'mats') {
    for (const [m, n] of Object.entries(s.mats) as [Mat, number][]) {
      if (!(n > 0)) continue;
      g += matBack(s, m, n);
      s.mats[m] = 0;
    }
  } else {
    for (const [x, n] of Object.entries(s.stock) as [Sku, number][]) {
      if (!(n > 0)) continue;
      g += goodsBack(s, x, n);
      delete s.stock[x];
    }
  }
  s.money += g;
  book(s, 'other', g);
  return g;
}

/** 売上 0 のお店を閉める（撤去と同じ：維持費が止まり、建てた値段の 3 割が戻る）。だめなら理由 */
export const closeShop = (s: P1State, uid: number): string | null => (idleShops(s).some((x) => x.uid === uid) ? demolish(s, uid) : 'locked');

/** 立て直しの札を、この月の締めで出すか（資金が 0 未満・この月はまだ出していない）。出すなら出した印をつける */
export function rescueDue(s: P1State): boolean {
  if (s.money >= 0 || s.rescueAt === s.reports.length) return false;
  s.rescueAt = s.reports.length;
  return true;
}

