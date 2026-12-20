/**
 * 束 Q（W6T）：地図の建物の吹き出しの主のキーを「いま要る手」に（p1/popkey.ts）。
 * 建物の状態ごとに、主のキーが何になるか・押すと何が起きるか・行（次の一手）と同じ人と品を勧めるか。
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assign, deserializeP1, freeRanked, poolCap, unitPrice, LOT, type P1State } from '../src/island/p1/model';
import { planAll, planReset, runMove, type Move } from '../src/island/p1/planmoves';
import { mainSwap, popKeyOf, popKeyWho, TOAST_MAX } from '../src/island/p1/popkey';

const load = (): P1State => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/save-w2c-r1mid.json', import.meta.url), 'utf8')) as Record<string, string>;
  const s = deserializeP1(raw['mycryptoisland.p1.v2'])!;
  planReset();
  return s;
};
const bOf = (s: P1State, uid: number) => s.buildings.find((b) => b.uid === uid)!;
/** 行の手の中の、置く・雇う人 */
const lineHero = (m: Move) => {
  for (const st of m.plan?.steps ?? []) if (st.k === 'act' && (st.a.k === 'assign' || st.a.k === 'hire')) return st.a.hero;
  return -1;
};
const WS = 105;
const SHOP1 = 106;
const SHOP2 = 109;
const WH = 107;

describe('W6T：吹き出しの主のキー', () => {
  it('工房：作業台が空き・待機中の人がいる →「作業台 3 に◯◯を置く」（行の人と同じ）。押すと置かれ、次は要る手が無ければ null', () => {
    const s = load();
    const k = popKeyOf(s, bOf(s, WS))!;
    expect(k.kind).toBe('crafter');
    expect(k.confirm).toBe(false);
    const line = planAll(s).find((m) => m.id === 'assign:craft')!;
    expect(popKeyWho(k).hero).toBe(lineHero(line));
    expect(k.label).toMatch(/^作業台 3 に.+を置く$/);
    expect(runMove(s, k.move).ok).toBe(true);
    expect(s.slots[2].worker).toBe(popKeyWho(k).hero);
    expect(popKeyOf(s, bOf(s, WS))?.kind ?? null).not.toBe('crafter');
  });

  it('工房：作る物が未定 →「作業台 N で◯◯を作る」（行の「作業台 N で「◯◯」を作る」と同じ品）', () => {
    const s = load();
    const hero = freeRanked(s, 'craft')[0].hero;
    assign(s, hero, 'craft', 2);
    s.slots[2].sku = null;
    planReset();
    const k = popKeyOf(s, bOf(s, WS))!;
    expect(k.kind).toBe('make');
    const line = planAll(s).find((m) => m.id === 'make:first');
    if (line) {
      const mk = line.plan!.steps.find((st) => st.k === 'make')!;
      expect(popKeyWho(k).x).toBe(mk.k === 'make' ? mk.x : null);
    }
    expect(runMove(s, k.move).ok).toBe(true);
    expect(s.slots[2].sku ?? s.deleg?.pend?.[2]).toBe(popKeyWho(k).x);
  });

  it('お店：店員がいない・待機中の人がいる →「◯◯を店員に置く」（行と同じ人：待機中のいちばん販売に向いた人）。お金はかからない', () => {
    const s = load();
    const h0 = s.shops[SHOP1].staff!;
    assign(s, h0, null);
    s.shops[SHOP1].part = 0;
    planReset();
    const k = popKeyOf(s, bOf(s, SHOP1))!;
    expect(k.kind).toBe('clerk');
    expect(k.confirm).toBe(false);
    const line = planAll(s).find((m) => m.id === 'assign:shop');
    if (line) expect(popKeyWho(k).hero).toBe(lineHero(line));
    expect(runMove(s, k.move).ok).toBe(true);
    expect(s.shops[SHOP1].staff).toBe(popKeyWho(k).hero);
  });

  it('お店：店員がいない・待機中の人もいない →「店員を雇う」（人材登用へ・販売に向いた候補が先頭）', () => {
    const s = load();
    const h0 = s.shops[SHOP1].staff!;
    assign(s, h0, null);
    s.shops[SHOP1].part = 0;
    for (const st of s.staff) if (st.task == null || st.task === 'side') st.task = 'transport';
    planReset();
    const k = popKeyOf(s, bOf(s, SHOP1))!;
    expect(k.kind).toBe('hireclerk');
    expect(k.label).toBe('店員を雇う');
    expect(k.move.go).toEqual({ k: 'screen', id: 'hire', task: 'shop' });
    expect(k.move.plan).toBeUndefined();
  });

  it('お店：主力が品切れ →「主力を◯◯に替える」（棚の品のうち在庫のいちばん多い品）。押すと主力が替わる', () => {
    const s = load();
    const alt = mainSwap(s, SHOP2);
    expect(alt).not.toBeNull();
    const k = popKeyOf(s, bOf(s, SHOP2))!;
    expect(k.kind).toBe('main');
    expect(k.confirm).toBe(false);
    expect(runMove(s, k.move).ok).toBe(true);
    expect(s.shops[SHOP2].shelves[0]).toBe(alt);
  });

  it('素材が切れそう：倉庫・問屋 →「◯◯を 1 ロット注文（N G）」。お金がかかるので確かめの 1 枚を挟む', () => {
    const s = load();
    for (const m of Object.keys(s.mats)) s.mats[m as keyof typeof s.mats] = 0;
    s.orders = [];
    planReset();
    const k = popKeyOf(s, bOf(s, WH))!;
    expect(k.kind).toBe('order');
    expect(k.confirm).toBe(true);
    const wh = s.buildings.find((b) => b.id === 'wholesale')!;
    expect(popKeyOf(s, wh)?.label).toBe(k.label);
    const m = k.move.plan!.steps[0];
    expect(m.k).toBe('order');
    if (m.k === 'order') expect(k.move.cost.money).toBe(unitPrice(s, m.m) * LOT);
  });

  it('要る手が無い建物は null（今の「開く」が主のキー）', () => {
    const s = load();
    expect(popKeyOf(s, bOf(s, SHOP1))).toBeNull();
  });

  it('手引きのあいだ（tut < 99）・発掘中は、主のキーを替えない（null）', () => {
    const s = load();
    s.tut = 3;
    planReset();
    expect(popKeyOf(s, bOf(s, WS))).toBeNull();
    s.tut = 99;
    s.digRun = { site: 0 } as unknown as P1State['digRun'];
    planReset();
    expect(popKeyOf(s, bOf(s, WS))).toBeNull();
  });

  it('文：キーは動詞で終わる・知らせは 20 字まで・英語も書く', () => {
    const s = load();
    const keys = [popKeyOf(s, bOf(s, WS))!, popKeyOf(s, bOf(s, SHOP2))!];
    for (const k of keys) {
      expect(k.label).toMatch(/(置く|作る|替える|並べる|雇う|注文|強化する|開く)(（[\d,]+ G）)?$/);
      expect(k.done.length).toBeLessThanOrEqual(TOAST_MAX);
      expect(k.why.length).toBeLessThanOrEqual(16);
    }
    const src = readFileSync(new URL('../src/island/p1/popkey.ts', import.meta.url), 'utf8');
    // t('…') の 2 つ目（英語）を省いていない
    expect(src).not.toMatch(/\bt\('[^']*'\)/);
  });

  it('吹き出し（tile.ts）は、主のキーの横に弱いキー「開く」を残す。手引きの目印 is-guide はそのまま', () => {
    const src = readFileSync(new URL('../src/island/p1/tile.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/popKeyBtn\(ctx, pk, hooks\)/);
    expect(src).toMatch(/guide \? 'is-on is-guide' : on/);
    const pop = readFileSync(new URL('../src/island/uix/screens/pop.ts', import.meta.url), 'utf8');
    expect(pop).toMatch(/data-need/);
  });

  it('問い合わせ（uix/screens/cs.ts）：開いたときは、いちばん上の問い合わせの説明の窓を開いておく（おすすめの返事が選ばれていて、送るは主のキー 1 つ）', () => {
    const src = readFileSync(new URL('../src/island/uix/screens/cs.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/let autoOpen = true;/);
    expect(src).toMatch(/openReply\(ctx\.s\(\), q0, r0, true,/);
    expect(src).toMatch(/firstReply\(fit,/);
  });

  it('倉庫：置き場所がいっぱい →「倉庫を強化する（N G）」（storeMove と同じ。確かめの 1 枚）', () => {
    const s = load();
    s.mats.wood = (s.mats.wood ?? 0) + poolCap(s);
    planReset();
    const k = popKeyOf(s, bOf(s, WH));
    expect(k?.kind).toBe('store');
    expect(k!.confirm).toBe(true);
    expect(k!.label).toMatch(/^倉庫を強化する（[\d,]+ G）$/);
  });
});
