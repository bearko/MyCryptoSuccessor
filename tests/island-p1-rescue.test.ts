/**
 * 束 Q・R2-04：資金の底と立て直し（p1/rescue.ts・model.ts の bridgeOf）
 */
import { describe, expect, it } from 'vitest';
import { RESCUE, grantOf } from '../src/island/p1/data';
import { DAYS, allowedDirs, build, step, deserializeP1, endMonth, matPrice, newP1, priceOf, serializeP1, type P1State } from '../src/island/p1/model';
import { closeShop, dumpPool, idleShops, rescueDue, rescueOf } from '../src/island/p1/rescue';

function lotOf(s: P1State, id: string): [number, number, 'rd' | 'ld' | 'lu' | 'ru'] {
  for (let j = 0; j < s.n; j++)
    for (let i = 0; i < s.n; i++) {
      const d = allowedDirs(s, id, i, j);
      if (d.length) return [i, j, d[0]];
    }
  throw new Error('no lot');
}
function town() {
  const s = newP1(1, 'C', 'c2');
  s.open = 0;
  for (const id of ['workshop', 'general_store', 'general_store']) {
    const b = build(s, id, ...lotOf(s, id));
    if (typeof b === 'string') throw new Error(b);
  }
  for (let d = 0; d < 12; d++) step(s);
  expect(Object.keys(s.shops)).toHaveLength(2);
  s.mats = {};
  s.stock = {};
  return s;
}

describe('ランドのつなぎの支度金（1 町に 1 回）', () => {
  it('資金がランクの支度金より下がった月の締めで 0 G に戻し、同じ町では 2 度目は出ない', () => {
    const s = town();
    s.money = -grantOf('C') / 2;
    s.day += DAYS;
    expect(endMonth(s).bridge).toBeUndefined();
    s.money = -grantOf('C') - 5000;
    s.day += DAYS;
    const r = endMonth(s);
    expect(r.bridge).toBeGreaterThan(grantOf('C'));
    expect(s.money).toBeGreaterThanOrEqual(-1);
    expect(s.bridged).toEqual(['c2']);
    s.money = -grantOf('C') * 3;
    s.day += DAYS;
    expect(endMonth(s).bridge).toBeUndefined();
    expect(s.money).toBeLessThan(-grantOf('C'));
  });
});

describe('立て直しの札', () => {
  it('資金が 0 以上なら出ない。マイナスなら、手空きの人を先に・売上 0 のお店（最後の 1 軒は残す）・置き場所の品', () => {
    const s = town();
    expect(rescueOf(s)).toBeNull();
    s.day += DAYS;
    endMonth(s);
    s.money = -5000;
    s.mats.wood = 10;
    s.stock['Sensu:C'] = 4;
    const r = rescueOf(s)!;
    expect(r.money).toBe(-5000);
    expect(r.side.length).toBeGreaterThan(0);
    expect(r.side[0].month).toBeGreaterThan(0);
    // お店 2 軒とも売上 0：1 軒だけ閉める候補（売る場所を残す）
    expect(r.shops).toHaveLength(1);
    expect(r.shops[0].upkeep).toBeGreaterThan(0);
    expect(r.mats).toEqual({ n: 10, back: Math.floor(matPrice(s, 'wood') * 10 * RESCUE.dump) });
    expect(r.goods.back).toBe(Math.floor(priceOf(s, 'Sensu:C') * 4 * RESCUE.dump));
  });

  it('手放す・閉めるでお金が戻り、置き場所が空き、お店が減る', () => {
    const s = town();
    s.day += DAYS;
    endMonth(s);
    s.money = -5000;
    s.mats.wood = 10;
    const back = rescueOf(s)!.mats.back;
    expect(dumpPool(s, 'mats')).toBe(back);
    expect(s.mats.wood ?? 0).toBe(0);
    expect(s.money).toBe(-5000 + back);
    const shop = idleShops(s)[0];
    const m0 = s.money;
    expect(closeShop(s, shop.uid)).toBeNull();
    expect(s.money).toBe(m0 + shop.back);
    expect(idleShops(s)).toHaveLength(0);
    expect(closeShop(s, shop.uid)).toBe('locked');
  });

  it('札は月に 1 回（月の締めのあと、また出る）', () => {
    const s = town();
    s.money = -1;
    expect(rescueDue(s)).toBe(true);
    expect(rescueDue(s)).toBe(false);
    s.day += DAYS;
    endMonth(s);
    s.money = -1;
    expect(rescueDue(s)).toBe(true);
  });

  it('古いセーブ（新しい項目が無い）も読めて、項目が無いまま動く', () => {
    const s = town();
    const j = JSON.parse(serializeP1(s));
    delete j.bridged;
    delete j.rescueAt;
    const back = deserializeP1(JSON.stringify(j))!;
    expect(back).not.toBeNull();
    expect(back.bridged).toBeUndefined();
    back.money = -1;
    expect(rescueDue(back)).toBe(true);
  });
});
