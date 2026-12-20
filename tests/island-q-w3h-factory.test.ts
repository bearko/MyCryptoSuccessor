/**
 * 束 Q（W3H の 6 回目）：案内が工房の建て替え（町工場・大工場）を勧める条件（planmoves.ts の factoryMove）。
 * 出る：Rare からの町・作業台の投資が 2 段・作業台が全部うまっている・作った数 < 売れた数が 2 か月・払っても手元が薄くならない
 * 出ない：Common・Uncommon の町・作業台の空きがある・詰まりが 1 か月だけ・作った数が売れた数に届いている
 */
import { describe, expect, it } from 'vitest';
import { build, invest, newP1, step, tutSpot, type P1State, type Report } from '../src/island/p1/model';
import { factoryMove } from '../src/island/p1/planmoves';

function town(tier: 'C' | 'U' | 'R', sector: string): P1State {
  const s = newP1(5, tier, sector);
  s.money = 1e7;
  s.tut = 99;
  const ws = build(s, 'workshop', ...tutSpot(s, 'workshop')!);
  if (typeof ws === 'string') throw new Error(ws);
  for (let k = 0; k < 6; k++) step(s);
  for (let k = 0; k < 2; k++) expect(invest(s, ws.uid, 'bench')).toBeNull();
  // 作業台を全部うめる（職人と作る物）
  s.slots.forEach((sl, k) => {
    sl.worker = s.staff[k % s.staff.length].hero;
    sl.sku = sl.sku ?? ('Scissors:C' as never);
  });
  return s;
}
const rep = (made: number, sold: number) => ({ flow: { bought: 0, made, hauled: made, sold } }) as unknown as Report;

describe('束 Q（W3H の 6 回目）工房の建て替えの行', () => {
  it('作業台が全部うまり、作った数 < 売れた数が 2 か月続いたら「工房を町工場に建て替える」', () => {
    const s = town('R', 'r1');
    s.reports.push(rep(100, 200), rep(120, 220));
    const m = factoryMove(s, 'stall')!;
    expect(m).not.toBeNull();
    expect(m.title).toMatch(/工房を町工場に建て替える（作業台 \+1）/);
    expect(m.why).toMatch(/作業台が全部うまっていて、作る数が売れる数に足りません/);
    expect(m.go?.k).toBe('rebuild');
    expect(m.trade.some((x) => /工事は \d+ 日/.test(x))).toBe(true);
  });
  it('出ない：Common・Uncommon の町・詰まりが 1 か月だけ・作った数が足りている・作業台に空き', () => {
    const c = town('C', 'c1');
    c.reports.push(rep(100, 200), rep(120, 220));
    expect(factoryMove(c, 'stall')).toBeNull();
    const u = town('U', 'u1');
    u.reports.push(rep(100, 200), rep(120, 220));
    expect(factoryMove(u, 'stall')).toBeNull();
    const one = town('R', 'r1');
    one.reports.push(rep(300, 200), rep(120, 220));
    expect(factoryMove(one, 'stall')).toBeNull();
    const ok = town('R', 'r1');
    ok.reports.push(rep(300, 200), rep(320, 220));
    expect(factoryMove(ok, 'stall')).toBeNull();
    const gap = town('R', 'r1');
    gap.reports.push(rep(100, 200), rep(120, 220));
    gap.slots[0].worker = null;
    expect(factoryMove(gap, 'stall')).toBeNull();
  });
});
