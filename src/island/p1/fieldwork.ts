/**
 * 束 Q（W3F）：現場の時間（DOM なし・テストつき：tests/island-q-w3f.test.ts）。
 * 月が進むあいだ、自社の建物の上に「現場の印」を出す。押すと 2〜3 秒の手伝い（品出し・呼び込み・荷の積み込み・仕上げの槌）で、
 * その場で小さく良くなり（客が 1 組買う・人が入る・便が早く着く・ロットが仕上がる）、その建物だけに数日の追い風が付く。
 * - やらなくても損をしない：放っておくと印は数日で消えるだけ（罰なし）。自動プレイ（scripts/island/sim.ts）は手伝わないので、計測の数字は変わらない。
 *   出す・消すの乱数は、セーブの種と日付から作る（model.ts の乱数・s.seed の並びは使わない）。
 * - 追い風は、突発のできごとの倍率（events.ts の evMul・ActiveFx）に、その建物だけ（uid）で乗せる。新しい計算の道は作らない。同じ建物に重ねない。
 * - ひと月の効き目の合計は、月の売上の見込みで FIELD.cap（+5%）まで。超えるぶんは追い風の日数を削る。
 * - 出る数：ひと月に FIELD.month.min〜max 個（ランクで増やさない）・同時に FIELD.month.at 個まで・進行中だけ（計画中＝月末ポーズでは出さない）。
 *   手引きの月は、最初の売上のあとに 1 個だけ（教える 1 行つき）。
 * - Rare から（部長の提案が届く会社）は「社長の現場視察」と呼び、終わると部長がひと言（その人の声。lessonsay.ts の voiced）。
 * 見せ方は p1/fieldworkui.ts、小さな窓は uix/screens/fieldwork.ts。数字は data.ts の FIELD。仕様は docs/ISLAND_PHASE1.md「現場の時間」。
 */
import { t } from '../../i18n';
import { EVENT, FIELD, SHOP, skuPrice, type DeptId, type Sku } from './data';
import { evSales, eventsOf, monthRev, type ActiveFx } from './events';
import { headOf } from './deleg';
import { voiced } from './lessonsay';
import { batchOf, craftDays, date, DAYS, monthRevenue, myShops, myWorkshop, priceAt, type P1State, type PBuilding } from './model';
import { propsOpen } from './stage';

// ---------------------------------------------------------------- 型

export type FieldKind = 'stock' | 'call' | 'load' | 'hammer';
export const FIELD_KINDS: readonly FieldKind[] = ['stock', 'call', 'load', 'hammer'];

/** 地図に出ている印 1 つ */
export interface FieldSpot {
  id: number;
  kind: FieldKind;
  uid: number;
  /** 出た日・消える日（s.day） */
  day: number;
  until: number;
  /** 手引きの月の 1 個（教える 1 行を出す） */
  teach?: boolean;
}
/** ひと月の手伝いの数え（月の終わりのお知らせの 1 行） */
export interface FieldMonth {
  n: Partial<Record<FieldKind, number>>;
  /** 呼び込みで入った人の数 */
  ppl: number;
  /** その場の売上（品出しで買った 1 組） */
  yen: number;
}
/** セーブに入れる（無くてよい項目。古いセーブには無い：はじめて使うときに作る） */
export interface FieldState {
  /** いまの月の鍵（町:月の番号）。変わったら月の数えを片づける */
  mk: string;
  /** この月に出す数と出す日（月の何日目） */
  plan: number[];
  /** この月に出した数 */
  out: number;
  spots: FieldSpot[];
  next: number;
  /** この月の効き目の見込みの合計（月の売上の割合。FIELD.cap まで） */
  used: number;
  mon: FieldMonth;
  /** この月に出した種類（同じ種類ばかりにしない） */
  kinds?: FieldKind[];
  /** 手引きの月の 1 個を出した */
  tut?: boolean;
  /** これまでの回数（記録） */
  total?: number;
}
/** 手伝いの出来（失敗はない。ぴったりの数で少し多くもらえる） */
export interface FieldPlay {
  /** 手の数（品出し 3・呼び込み 4・荷 1・槌 5） */
  hits: number;
  /** ぴったりの数（呼び込みの拍・槌の拍。ほかは 0） */
  great: number;
}
/** 手伝いの結果（地図の上の演出と、窓の最後の 1 行） */
export interface FieldResult {
  kind: FieldKind;
  uid: number;
  /** 呼び込みで入った人 */
  ppl: number;
  /** 品出しで売れた数と額 */
  units: number;
  yen: number;
  /** 槌で仕上がったロット */
  lot: { sku: Sku; n: number } | null;
  /** 荷の積み込みで早めた便の数 */
  trips: number;
  /** 付いた追い風（無い＝その月の上限に届いた） */
  fx: { k: ActiveFx['k']; mul: number; days: number } | null;
  /** 部長のひと言（Rare から。無ければ null） */
  say: { hero: number; text: string } | null;
}

// ---------------------------------------------------------------- 決まりの小物

const inTut = (s: Pick<P1State, 'tut'>) => typeof s.tut === 'number' && s.tut < 99;
/** 現場の印を出すか（設定。既定は出す） */
export const fieldOn = (s: P1State) => s.flags.fieldMarks !== false;
/** Rare から（部長の提案が届く会社）は「社長の現場視察」 */
export const isVisit = (s: P1State) => propsOpen(s);

/** 種類の名前・アイコン（地図の印と窓の見出し） */
export const FIELD_LOOK: Record<FieldKind, { ico: string; name: () => string; verb: () => string }> = {
  stock: { ico: 'box', name: () => t('品出し', 'Restock'), verb: () => t('箱を上へはじいて、棚へ', 'Flick the boxes up onto the shelf') },
  call: { ico: 'horn', name: () => t('呼び込み', 'Call out'), verb: () => t('輪が重なったら、鳴子をたたく', 'Strike the clapper when the rings meet') },
  load: { ico: 'truck', name: () => t('荷の積み込み', 'Load the cart'), verb: () => t('荷を荷車までなぞって運ぶ', 'Drag the crate to the cart') },
  hammer: { ico: 'hammer', name: () => t('仕上げの槌', 'Finishing hammer'), verb: () => t('槌を連打して、ロットを仕上げる', 'Hammer away to finish the lot') },
};
/** 部長の部門（ひと言を言う人） */
const DEPT_OF: Record<FieldKind, DeptId> = { stock: 'sales', call: 'sales', load: 'logistics', hammer: 'logistics' };

/** 種や日から作る 0〜1（ゲームの乱数の並びを使わない。同じ種・同じ日なら同じ値） */
export function hash01(...xs: (number | string)[]): number {
  let h = 2166136261 >>> 0;
  for (const x of xs) {
    const str = String(x);
    for (let k = 0; k < str.length; k++) {
      h ^= str.charCodeAt(k);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= 0x9e37;
    h = Math.imul(h, 2246822519) >>> 0;
  }
  h ^= h >>> 13;
  h = Math.imul(h, 3266489917) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** いまの月の鍵（開店前は null） */
export function monthKey(s: P1State): string | null {
  if (s.open === null || s.open === undefined) return null;
  return `${s.sector ?? 'c1'}:${Math.floor((s.day - s.open) / DAYS)}`;
}
/** いまの月の何日目（1〜30。開店前は 0） */
const dayOfMonth = (s: P1State) => date(s)?.day ?? 0;

const newMonth = (): FieldMonth => ({ n: {}, ppl: 0, yen: 0 });
/** ひと月の出す数と出す日（月の何日目。前から順に。from〜to を n 等分した中でずらす） */
export function monthPlan(seed: number, mk: string): number[] {
  const M = FIELD.month;
  const n = M.min + Math.floor(hash01(seed, mk, 'n') * (M.max - M.min + 1));
  const span = (M.to - M.from) / n;
  return Array.from({ length: n }, (_, k) => Math.round(M.from + span * k + hash01(seed, mk, k) * span * 0.6));
}
export const fieldOf = (s: P1State): FieldState => (s.field ??= { mk: '', plan: [], out: 0, spots: [], next: 1, used: 0, mon: newMonth() });

// ---------------------------------------------------------------- どこに出せるか

const shopOpen = (s: P1State, b: PBuilding) => {
  const sh = s.shops[b.uid];
  return !!sh && (sh.staff != null || sh.part > 0);
};
const goodsOn = (s: P1State, b: PBuilding) => Object.values(s.shops[b.uid]?.shelf ?? {}).reduce<number>((a, n) => a + (n ?? 0), 0);
/** 品出し：棚の品が半分を切っていて、店の奥か工房に、その棚の品がある */
function canStock(s: P1State, b: PBuilding): boolean {
  const sh = s.shops[b.uid];
  if (!sh || !shopOpen(s, b)) return false;
  return sh.shelves.some((x) => !!x && (sh.shelf[x] ?? 0) < SHOP.shelfCap / 2 && ((sh.storage[x] ?? 0) > 0 || (s.stock[x] ?? 0) > 0));
}
/** 1 日あたりの売れた数（今月） */
const soldRate = (s: P1State, b: PBuilding) => {
  const mu = s.shops[b.uid]?.mu;
  return mu && mu.days > 0 ? mu.sold / mu.days : 0;
};
/** 呼び込み：開いていて棚に品がある。お店が 2 軒以上なら、客足（1 日の売れた数）が自社の平均より下のお店 */
function canCall(s: P1State, b: PBuilding, shops: PBuilding[]): boolean {
  if (!shopOpen(s, b) || goodsOn(s, b) <= 0) return false;
  if (shops.length < 2) return true;
  const avg = shops.reduce((a, x) => a + soldRate(s, x), 0) / shops.length;
  return soldRate(s, b) <= avg;
}
/** 荷の積み込み：工房から出た便が、まだ行きの途中 */
const loadTrips = (s: P1State, ws: PBuilding) => s.trips.filter((x) => !x.dropped && (x.from == null || x.from === ws.uid) && x.left > x.total / 2 + 0.5);
/** 仕上げの槌：作っている最中のロット（まだ 1 割以上残っている） */
function hammerSlot(s: P1State): number {
  let best = -1;
  let bestLeft = 0;
  s.slots.forEach((sl, k) => {
    if (!sl.running || !sl.sku) return;
    const left = craftDays(s, sl.sku) - sl.progress;
    if (left > craftDays(s, sl.sku) * 0.1 && left > bestLeft) {
      best = k;
      bestLeft = left;
    }
  });
  return best;
}

/** いま出せる印（種類と建物）。同じ建物に重ねない（出ている印・その建物の現場の追い風があるものは除く） */
export function fieldCands(s: P1State): { kind: FieldKind; uid: number }[] {
  const F = fieldOf(s);
  const busy = new Set<number>([...F.spots.map((x) => x.uid), ...(s.events?.fx ?? []).filter((f) => f.ev === 'field' && f.until > s.day && f.uid != null).map((f) => f.uid as number)]);
  const out: { kind: FieldKind; uid: number }[] = [];
  const shops = myShops(s);
  for (const b of shops) {
    if (busy.has(b.uid)) continue;
    if (canStock(s, b)) out.push({ kind: 'stock', uid: b.uid });
    if (canCall(s, b, shops)) out.push({ kind: 'call', uid: b.uid });
  }
  const ws = myWorkshop(s);
  if (ws && !busy.has(ws.uid)) {
    if (hammerSlot(s) >= 0) out.push({ kind: 'hammer', uid: ws.uid });
    if (loadTrips(s, ws).length) out.push({ kind: 'load', uid: ws.uid });
  }
  return out;
}

// ---------------------------------------------------------------- 出る・消える（1 日に 1 回。本体の画面の側から呼ぶ）

export interface FieldTick {
  born: FieldSpot[];
  gone: FieldSpot[];
  /** 月が替わった：前の月の数え（手伝いが 1 回以上あった月だけ） */
  closed: FieldMonth | null;
}
/** 種類の選び方：この月にまだ出していない種類を先に（同じ種類ばかりにしない）。そのなかは種と日で */
function pick(s: P1State, xs: { kind: FieldKind; uid: number }[], salt: number): { kind: FieldKind; uid: number } {
  const F = fieldOf(s);
  const seen = F.kinds ?? [];
  const fresh = xs.filter((x) => !seen.includes(x.kind) && !F.spots.some((y) => y.kind === x.kind));
  const pool = fresh.length ? fresh : xs;
  return pool[Math.floor(hash01(s.seed, s.day, salt) * pool.length)] ?? pool[0];
}

/**
 * 1 日に 1 回（日が進んだとき）。古い印を消し、月が替われば数えを片づけ、出す日なら出す。
 * paused：計画中（月末ポーズ）・止めている段。印は出さない（出ている印は残す）
 */
export function fieldTick(s: P1State, paused = false): FieldTick {
  const F = fieldOf(s);
  const res: FieldTick = { born: [], gone: [], closed: null };
  const mk = monthKey(s);
  // 消える：日が過ぎた・建物が無くなった・町が替わった・設定で出さない
  const keep: FieldSpot[] = [];
  for (const x of F.spots) {
    const b = s.buildings.find((y) => y.uid === x.uid && y.owner === 'me');
    if (x.until <= s.day || !b || !fieldOn(s) || (mk && !F.mk.startsWith(`${s.sector ?? 'c1'}:`))) res.gone.push(x);
    else keep.push(x);
  }
  F.spots = keep;
  if (!mk) return res;
  // 月が替わった：前の月の数えを返して、新しい月の出す日を決める
  if (F.mk !== mk) {
    const had = Object.values(F.mon.n).some((n) => (n ?? 0) > 0);
    if (F.mk && had) res.closed = F.mon;
    // 月の終わりに出ていた印は消す（進行中だけ）
    res.gone.push(...F.spots);
    F.spots = [];
    F.mk = mk;
    F.plan = monthPlan(s.seed, mk);
    F.out = 0;
    F.used = 0;
    F.mon = newMonth();
    F.kinds = [];
    // 手引きの月の 1 個は、この月の 1 個に数える
    if (F.tut && inTut(s)) F.out = 1;
  }
  if (paused || !fieldOn(s) || s.monthPause) return res;
  // 手引きのあいだ：最初の売上のあと 1 個だけ（呼び込みを先に）
  if (inTut(s)) {
    if (F.tut || !s.flags.firstSale) return res;
    const xs = fieldCands(s);
    const x = xs.find((y) => y.kind === 'call') ?? xs[0];
    if (!x) return res;
    F.tut = true;
    F.out = Math.max(F.out, 1);
    const sp: FieldSpot = { id: F.next++, kind: x.kind, uid: x.uid, day: s.day, until: s.day + FIELD.month.tutLife, teach: true };
    F.spots.push(sp);
    res.born.push(sp);
    return res;
  }
  const dom = dayOfMonth(s);
  if (F.out >= F.plan.length || F.spots.length >= FIELD.month.at || dom > FIELD.month.to) return res;
  if (dom < F.plan[F.out]) return res;
  const xs = fieldCands(s);
  if (!xs.length) return res;
  const x = pick(s, xs, F.out);
  F.out++;
  (F.kinds ??= []).push(x.kind);
  const sp: FieldSpot = { id: F.next++, kind: x.kind, uid: x.uid, day: s.day, until: s.day + FIELD.month.life };
  F.spots.push(sp);
  res.born.push(sp);
  return res;
}

// ---------------------------------------------------------------- 効き目

/** 追い風 1 つの見込み（月の売上の割合。できごとの見込み fxEv と同じ換算。お店の分け前は 1 として多めに見る） */
export function fxShare(k: ActiveFx['k'], mul: number, days: number): number {
  const part = days / DAYS;
  const C = EVENT.conv;
  if (k === 'demand') return Math.max(0, mul - 1) * part * C.demand;
  if (k === 'price') return Math.max(0, mul - 1) * part * C.price;
  if (k === 'haul') return Math.max(0, 1 - mul) * part * C.haul;
  if (k === 'craft') return Math.max(0, mul - 1) * part * C.craft;
  return 0;
}
/** その種類の追い風（ぴったりが多いと日数が増える：呼び込み） */
export function fxOf(kind: FieldKind, play: FieldPlay): { k: ActiveFx['k']; mul: number; days: number } {
  const f = FIELD.fx[kind];
  const great = 'great' in f && play.great >= FIELD.greatAt ? f.great : f.days;
  return { k: f.k, mul: f.mul, days: great };
}
/** 月の売上の見込み（割合の分母）：先月の売上と、今月これまでの売上の大きいほう */
const monthBase = (s: P1State) => Math.max(1, monthRev(s), monthRevenue(s));

/** 部長のひと言（Rare から。部門の部長 → ほかの部長。いなければ null） */
export function visitSay(s: P1State, kind: FieldKind): { hero: number; text: string } | null {
  if (!isVisit(s)) return null;
  const h = headOf(s, DEPT_OF[kind]) ?? headOf(s, 'sales') ?? headOf(s, 'logistics') ?? s.staff.find((x) => x.heads?.length) ?? null;
  if (!h) return null;
  const line: Record<FieldKind, () => string> = {
    stock: () => t('社長が棚をそろえると、お客さんの足が止まります。わたしも見習います。', 'When you fill the shelf yourself, customers stop to look. I will learn from that.'),
    call: () => t('社長の声で、通りの空気が変わりました。さすがです。', 'Your voice changed the whole street. Impressive.'),
    load: () => t('社長が荷を積むと、皆の手が速くなります。助かりました。', 'When you load the cart, everyone moves faster. Thank you.'),
    hammer: () => t('社長の一打で、職人たちの拍がそろいました。', 'One strike from you, and the craftsmen found their rhythm.'),
  };
  return { hero: h.hero, text: voiced(h.hero, line[kind]()) };
}

/**
 * 手伝いを終えた：その場の結果と、その建物の追い風。印を片づける。途中でやめたとき（play が null）は何もしない（損なし）。
 * 追い風は、ひと月の合計が FIELD.cap を超えないように日数を削る（0 日なら付けない）
 */
export function fieldDone(s: P1State, spotId: number, play: FieldPlay | null): FieldResult | null {
  const F = fieldOf(s);
  const sp = F.spots.find((x) => x.id === spotId);
  if (!sp) return null;
  if (!play) return null;
  F.spots = F.spots.filter((x) => x.id !== spotId);
  const res: FieldResult = { kind: sp.kind, uid: sp.uid, ppl: 0, units: 0, yen: 0, lot: null, trips: 0, fx: null, say: visitSay(s, sp.kind) };
  const base = monthBase(s);
  // ---- その場の結果
  if (sp.kind === 'stock') {
    const sh = s.shops[sp.uid];
    if (sh) {
      // 棚へ：店の奥 → 足りなければ工房の在庫から（箱を運んで並べる）
      for (const x of sh.shelves) {
        if (!x) continue;
        let room = SHOP.shelfCap - (sh.shelf[x] ?? 0);
        const a = Math.min(room, sh.storage[x] ?? 0);
        if (a > 0) {
          sh.storage[x] = (sh.storage[x] ?? 0) - a;
          sh.shelf[x] = (sh.shelf[x] ?? 0) + a;
          room -= a;
        }
        const b = Math.min(room, s.stock[x] ?? 0, FIELD.stockMove);
        if (b > 0) {
          s.stock[x] = (s.stock[x] ?? 0) - b;
          sh.shelf[x] = (sh.shelf[x] ?? 0) + b;
        }
      }
      // 待っていたお客さん 1 組が買う（できごとの売上の上乗せと同じ口：会社の売上。町の順位には入れない）
      const x = sh.shelves.find((y) => !!y && (sh.shelf[y] ?? 0) > 0);
      if (x) {
        const n = Math.min(FIELD.stockUnits, sh.shelf[x] ?? 0);
        const yen = Math.round(n * (priceAt(s, x, sh) || skuPrice(x)));
        // 上限：その場の売上も、月の効き目の合計に数える
        const cap = Math.max(0, FIELD.cap - F.used) * base;
        const y = Math.min(yen, Math.floor(cap));
        if (n > 0 && y > 0) {
          sh.shelf[x] = (sh.shelf[x] ?? 0) - n;
          evSales(s, y);
          F.used += y / base;
          res.units = n;
          res.yen = y;
        }
      }
    }
  } else if (sp.kind === 'call') {
    const [lo, hi] = FIELD.callPpl;
    res.ppl = Math.min(hi, lo + Math.round(((hi - lo) * play.great) / Math.max(1, FIELD.taps.call)) + (play.great >= FIELD.greatAt ? 1 : 0));
  } else if (sp.kind === 'load') {
    const ws = myWorkshop(s);
    if (ws)
      for (const tr of loadTrips(s, ws)) {
        // 行きを縮めて、次の日に着く（荷を下ろすのは model.ts の日の計算のまま）
        tr.left = tr.total / 2 + 0.01;
        res.trips++;
      }
  } else if (sp.kind === 'hammer') {
    const k = hammerSlot(s);
    const sl = k >= 0 ? s.slots[k] : null;
    if (sl?.sku) {
      // いまのロットが仕上がる（model.ts の日の計算と同じ書き方。素材はロットを始めたときに使ってある）
      const n = batchOf(sl.sku, s);
      s.stock[sl.sku] = (s.stock[sl.sku] ?? 0) + n;
      s.ws.made += n;
      s.ws.value += n * skuPrice(sl.sku);
      sl.running = false;
      sl.progress = 0;
      sl.over = 0;
      res.lot = { sku: sl.sku, n };
    }
  }
  // ---- 追い風（その建物だけ。同じ建物の前の現場の追い風は置き換える）
  const f = fxOf(sp.kind, play);
  const room = Math.max(0, FIELD.cap - F.used);
  let days = f.days;
  while (days > 0 && fxShare(f.k, f.mul, days) > room + 1e-9) days--;
  if (days > 0) {
    const E = eventsOf(s);
    E.fx = E.fx.filter((x) => !(x.ev === 'field' && x.uid === sp.uid));
    E.fx.push({ k: f.k, mul: f.mul, until: s.day + days, sector: s.sector ?? 'c1', ev: 'field', uid: sp.uid });
    F.used += fxShare(f.k, f.mul, days);
    res.fx = { k: f.k, mul: f.mul, days };
  }
  // ---- 数え
  F.mon.n[sp.kind] = (F.mon.n[sp.kind] ?? 0) + 1;
  F.mon.ppl += res.ppl;
  F.mon.yen += res.yen;
  F.total = (F.total ?? 0) + 1;
  return res;
}
/** 途中でやめた・押さずに閉じた（損なし。印はそのまま残る） */
export const fieldSkip = (_s: P1State, _spotId: number) => undefined;

// ---------------------------------------------------------------- 文

/** 印の名前（Rare からは「社長の現場視察」） */
export const spotName = (s: P1State, k: FieldKind) => (isVisit(s) ? t(`現場視察：${FIELD_LOOK[k].name()}`, `Site visit: ${FIELD_LOOK[k].name()}`) : FIELD_LOOK[k].name());
/** 手引きの月の 1 行 */
export const teachLine = () => t('✋ 建物の上の「現場の印」を押すと、2〜3 秒の手伝いでお店が少しよくなるよ。やらなくても損はしないよ。', '✋ Tap a site mark above a building for a 2–3 second hands-on boost. Skipping it costs nothing.');
/** 結果の 1 行（窓の最後） */
export function resultLine(r: FieldResult): string {
  const fx = r.fx ? t(`・${fxWord(r.fx.k)} +${Math.round(Math.abs(r.fx.k === 'haul' ? 1 / r.fx.mul - 1 : r.fx.mul - 1) * 100)}%（${r.fx.days} 日）`, ` · ${fxWord(r.fx.k)} +${Math.round(Math.abs(r.fx.k === 'haul' ? 1 / r.fx.mul - 1 : r.fx.mul - 1) * 100)}% (${r.fx.days}d)`) : '';
  switch (r.kind) {
    case 'stock':
      return r.units > 0 ? t(`棚がそろった！ お客さんが ${r.units} 個買った（+${r.yen.toLocaleString('en-US')} G）${fx}`, `Shelf stocked! A customer bought ${r.units} (+${r.yen.toLocaleString('en-US')} G)${fx}`) : t(`棚がそろった！${fx}`, `Shelf stocked!${fx}`);
    case 'call':
      return t(`${r.ppl} 人が入ってきた！${fx}`, `${r.ppl} people came in!${fx}`);
    case 'load':
      return r.trips > 0 ? t(`荷車が出た！ あすには着く${fx}`, `The cart is off! It arrives tomorrow${fx}`) : t(`荷を積んだ！${fx}`, `Loaded!${fx}`);
    case 'hammer':
      return r.lot ? t(`ロットが仕上がった！ +${r.lot.n} 個${fx}`, `Lot finished! +${r.lot.n}${fx}`) : t(`仕上げた！${fx}`, `Finished!${fx}`);
  }
}
const fxWord = (k: ActiveFx['k']) => (k === 'demand' ? t('来店', 'Visitors') : k === 'haul' ? t('運ぶ速さ', 'Haul speed') : k === 'craft' ? t('作る速さ', 'Craft speed') : t('値段', 'Prices'));
/** 月の終わりのお知らせの 1 行 */
export function monthLine(m: FieldMonth): string | null {
  const total = FIELD_KINDS.reduce((a, k) => a + (m.n[k] ?? 0), 0);
  if (!total) return null;
  const parts: string[] = [];
  if (m.n.call) parts.push(t(`呼び込みで +${m.ppl} 人`, `+${m.ppl} visitors from calling out`));
  if (m.n.stock) parts.push(m.yen ? t(`品出し ${m.n.stock} 回（+${m.yen.toLocaleString('en-US')} G）`, `${m.n.stock} restock (+${m.yen.toLocaleString('en-US')} G)`) : t(`品出し ${m.n.stock} 回`, `${m.n.stock} restock`));
  if (m.n.load) parts.push(t(`荷の積み込み ${m.n.load} 回`, `${m.n.load} loading`));
  if (m.n.hammer) parts.push(t(`仕上げの槌 ${m.n.hammer} 回`, `${m.n.hammer} finishing`));
  return t(`✋ 先月の現場の手伝い ${total} 回：${parts.join('・')}`, `✋ Last month’s hands-on help: ${total} — ${parts.join(', ')}`);
}
