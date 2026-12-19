// 束 Q（W3A）：余った資金の決まり・毎月の割り振り（0・30・50%）（src/island/p1/surplus.ts）
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deserializeP1, nextDonateCost, serializeP1, type P1State } from '../src/island/p1/model';
import { allocate, monthlyCost, reviveTargets, surplusLine, surplusOf, SURPLUS } from '../src/island/p1/surplus';
import { delegate, ruinedSectors } from '../src/island/p1/reset';

const load = (): P1State => deserializeP1(readFileSync(new URL('./fixtures/w3a/u1_mid.json', import.meta.url), 'utf8'))!;

describe('余りの決まり', () => {
  it('資金 − (3 か月ぶんの費用 ＋ いちばん高い次の一手)。下回れば 0', () => {
    const s = load();
    const c = monthlyCost(s);
    expect(c).toBeGreaterThan(0);
    s.money = c * SURPLUS.months + 5000 + 1234;
    expect(surplusOf(s, 5000)).toBe(1234);
    s.money = c * SURPLUS.months;
    expect(surplusOf(s, 5000)).toBe(0);
    expect(surplusLine(s, 5000)).toBeNull();
    s.money = c * 10;
    expect(surplusLine(s, 0)).toContain('余っている資金');
  });
});

describe('毎月の割り振り', () => {
  it('0%：何もしない（資金も研究ポイントも同じ）', () => {
    const s = load();
    const before = serializeP1(s);
    expect(allocate(s, 0, 0)).toBeNull();
    expect(allocate(s, 0)).toBeNull();
    expect(serializeP1(s)).toBe(before);
  });
  it('30%：余りの 3 割までを、研究と復興へ（寄付は今の値段の式・復興は足りない額まで）', () => {
    const s = load();
    const spare = surplusOf(s, 0);
    const money = s.money;
    const rp = s.rp ?? 0;
    const r = allocate(s, 0, 30)!;
    expect(r).not.toBeNull();
    const used = r.rnd.cost + r.revive.fund;
    expect(money - s.money).toBe(used);
    expect(used).toBeLessThanOrEqual(spare * 0.3);
    expect(used).toBeGreaterThan(spare * 0.3 - nextDonateCost(s) * 2);
    expect((s.rp ?? 0) - rp).toBe(r.rnd.rp);
  });
  it('50% が上限。任せている町があれば、半分を復興へ', () => {
    const s = load();
    if (!reviveTargets(s).length) {
      const id = ruinedSectors(s)[0];
      const hero = s.staff.find((x) => x.task !== 'manager' && x.task !== 'train')!.hero;
      expect(delegate(s, id, hero, 0)).toBeNull();
    }
    expect(reviveTargets(s).length).toBeGreaterThan(0);
    const spare = surplusOf(s, 0);
    const money = s.money;
    const r = allocate(s, 0, 80)!;
    expect(r.revive.fund).toBeGreaterThan(0);
    expect(r.revive.fund).toBeLessThanOrEqual(Math.floor((spare * 50) / 100 / 2) + 1);
    expect(money - s.money).toBe(r.rnd.cost + r.revive.fund);
    expect(money - s.money).toBeLessThanOrEqual(spare * 0.5);
  });
  it('古いセーブ（割り振りの項目なし）は 0% のまま読める', () => {
    const s = deserializeP1(serializeP1(load()))!;
    expect(s.flags.surplusPct).toBeUndefined();
  });
});
