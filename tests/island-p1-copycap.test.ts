import { describe, expect, it } from 'vitest';
import { ENTRY_AFTER, MARKET, copyCapOf } from '../src/island/p1/data';
import { copiesOf, endMonth, newP1, productsOf } from '../src/island/p1/model';

describe('他社の追随の上限（束 Q・R2-01）', () => {
  it('他社 1 社が真似する自社の商品は MARKET.copyPerRival まで（雪だるま式に膨らまない）', () => {
    const s = newP1(1, 'C', 'c2');
    const keys = productsOf(s).map((p) => p.key).filter((k) => !p1Relic(s, k));
    expect(keys.length).toBeGreaterThan(2);
    let copied = 0;
    for (let m = 0; m < ENTRY_AFTER * 8; m++) {
      for (const k of keys) s.monthSales[k] = 40000;
      const rep = endMonth(s);
      copied += rep.news.filter((n) => !n.endsWith('|out')).length;
      for (const r of s.rivals) expect(copiesOf(r)).toBeLessThanOrEqual(copyCapOf('C'));
    }
    // 真似そのものは起きる（ヒット商品に他社が入るので次の商品を探す、のねらいは残す）
    expect(copied).toBeGreaterThan(0);
    expect(copyCapOf('C')).toBe(MARKET.copyPerRival.C);
  });

  it('上限が無いランク（数字が無い）なら、いままでどおり 1 社が何品でも真似する', () => {
    const s = newP1(1, 'C', 'c2');
    const keys = productsOf(s).map((p) => p.key).filter((k) => !p1Relic(s, k));
    const was = MARKET.copyPerRival.C;
    (MARKET.copyPerRival as Record<string, number | undefined>).C = undefined;
    try {
      for (let m = 0; m < ENTRY_AFTER * 8; m++) {
        for (const k of keys) s.monthSales[k] = 40000;
        endMonth(s);
      }
      expect(Math.max(...s.rivals.map(copiesOf))).toBeGreaterThan(1);
    } finally {
      MARKET.copyPerRival.C = was;
    }
  });
});

const p1Relic = (s: ReturnType<typeof newP1>, k: string) => !!productsOf(s).find((p) => p.key === k)?.relic;
