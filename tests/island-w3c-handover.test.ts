// 束 Q（W3C）：任せた人の 1 行（src/island/p1/handover.ts）。節目ごとに 1 回・月に 1 行まで・古いセーブで遅れて言わない・文は 60 字・2 文まで
import { describe, expect, it } from 'vitest';
import { newP1, type P1State, type Report } from '../src/island/p1/model';
import { handMonth, handDid, handText, type HandKind } from '../src/island/p1/handover';
import { monthSum } from '../src/island/p1/monthsum';
import { TALK_MAX, talkLen } from '../src/island/p1/mine';

const rep = (s: P1State): Report => {
  const r = { month: s.reports.length + 1, revenue: 0, bySeries: {}, costs: { materials: 0, wages: 0, part: 0, upkeep: 0, build: 0, ads: 0 }, profit: 0, area: [], rank: 3, news: [] } as unknown as Report;
  s.reports.push(r);
  return r;
};
function co(): P1State {
  const s = newP1(1);
  s.tut = 99;
  rep(s);
  return s;
}
const add = (s: P1State, hero: number, extra: Partial<P1State['staff'][number]> = {}) => s.staff.push({ ...s.staff[0], hero, task: null, target: null, heads: undefined, level: 1, ...extra } as P1State['staff'][number]);

describe('節目と回数', () => {
  it('はじめて雇った月に、その人が 1 行。2 回目は言わない', () => {
    const s = co();
    add(s, 20001);
    const r = rep(s);
    handMonth(s, r);
    expect(r.hand).toEqual({ hero: 20001, k: 'hire' });
    const r2 = rep(s);
    handMonth(s, r2);
    expect(r2.hand).toBeUndefined();
  });
  it('月に 1 行まで：同じ月に節目が 2 つなら強いほう（リーダー）。残りは翌月', () => {
    const s = co();
    add(s, 20001);
    add(s, 20002, { task: 'lead', target: 'L:shelf' } as never);
    const r = rep(s);
    handMonth(s, r);
    expect(r.hand?.k).toBe('lead');
    expect(r.hand?.hero).toBe(20002);
    handMonth(s, r);
    expect(r.hand?.k).toBe('lead');
    const r2 = rep(s);
    handMonth(s, r2);
    expect(r2.hand?.k).toBe('hire');
  });
  it('部長はリーダーより先。レベルは Rare より前・3 か月に 1 回まで', () => {
    const s = co();
    s.staff[0].heads = ['hr'];
    const r = rep(s);
    handMonth(s, r);
    expect(r.hand?.k).toBe('head');
    const t = co();
    handMonth(t, rep(t));
    t.staff[1].level = (t.staff[1].level ?? 1) + 1;
    const a = rep(t);
    handMonth(t, a);
    expect(a.hand?.k).toBe('level');
    t.staff[1].level! += 1;
    const b = rep(t);
    handMonth(t, b);
    expect(b.hand).toBeUndefined();
  });
  it('古いセーブ（記録なし・3 か月目より後）：過ぎた節目は言わない', () => {
    const s = co();
    rep(s);
    rep(s);
    add(s, 20001);
    const r = rep(s);
    handMonth(s, r);
    expect(r.hand).toBeUndefined();
    expect(s.flags.hand?.said).toContain('hire');
  });
  it('月次報告の 1 枚目の「やっておきました」の先頭に出る', () => {
    const s = co();
    add(s, 20001);
    const r = rep(s);
    handMonth(s, r);
    expect(handDid(r)[0]).toContain('「');
    expect(monthSum(s, r, null, 'sell').did[0]).toBe(handDid(r)[0]);
  });
});
describe('文', () => {
  it('どの節目も 60 字・2 文まで（ていねいの型）', () => {
    for (const k of ['head', 'lead', 'conquer', 'hire', 'level'] as HandKind[]) {
      const x = handText(10001, k);
      expect(talkLen(x), k).toBeLessThanOrEqual(TALK_MAX);
      expect(x.split(/[。！？]/).filter((y) => y.trim()).length, k).toBeLessThanOrEqual(2);
    }
  });
});
