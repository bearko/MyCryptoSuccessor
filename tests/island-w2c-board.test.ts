// 束 Q（W2C）：経営会議は 1 人 1 問（src/island/p1/boardbet.ts）。話し手 3 人まで・1 人 200 字まで・賭け（届く・届かない）
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAYS, deserializeP1, staffOf, type P1State } from '../src/island/p1/model';
import { boardOf, boardQuarter, decide, deptKey } from '../src/island/p1/board';
import { BET_MAX, betChars, betOpts, budgetAsk, speakers } from '../src/island/p1/boardbet';
import { deptBudget } from '../src/island/p1/budget';
import { BOARD } from '../src/island/p1/data';

const load = (): P1State => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/save-w2c-r1mid.json', import.meta.url), 'utf8')) as Record<string, string>;
  return deserializeP1(raw['mycryptoisland.p1.v2'])!;
};
const agenda = (s: P1State) => {
  const m = Math.round(s.day / DAYS);
  boardQuarter(s, Math.max(1, Math.floor(m / 3)), m);
  return boardOf(s).agenda!;
};

describe('1 人 1 問', () => {
  it('話すのは 3 人まで・1 人 200 字まで・賭けは 3 択', () => {
    const s = load();
    const A = agenda(s);
    expect(A.items.length).toBeGreaterThan(0);
    expect(speakers(A.items).length).toBeLessThanOrEqual(3);
    for (const it of A.items) {
      expect(betChars(it)).toBeLessThanOrEqual(BET_MAX);
      expect(betOpts(it).map((x) => x.k)).toEqual([0, 1, 2]);
    }
  });
  it('予算の選択は、予算が足りない部門だけ', () => {
    const s = load();
    const A = agenda(s);
    for (const it of A.items) expect(!!budgetAsk(it)).toBe(it.ask.up && it.kind === 'dept');
  });
});

describe('賭け', () => {
  const bet = (hit: boolean) => {
    const s = load();
    const A = agenda(s);
    const it = A.items.find((x) => x.kind === 'dept' && x.plan.f > 0) ?? A.items[0];
    it.plan.f = Math.max(1, it.plan.f);
    decide(s, it, { ...it.rec, plan: 1 });
    const goal = boardOf(s).goals[it.key];
    expect(goal.raise).toBeCloseTo(BOARD.plan[1]);
    const st = staffOf(s, it.hero)!;
    st.morale = 50;
    // 期末の実績：届く＝目標の 2 倍・届かない＝0
    if (it.dept) deptBudget(s, it.dept).qv = hit ? goal.f * (1 + goal.raise) * 2 : 0;
    const m = Math.round(s.day / DAYS);
    boardQuarter(s, Math.floor(m / 3) + 1, m + 3);
    const res = boardOf(s).last.find((x) => x.key === it.key)!;
    return { res, morale: st.morale, key: it.key };
  };
  it('届けば士気が上がる', () => {
    const r = bet(true);
    expect(r.res.ok).toBe(true);
    expect(r.morale).toBe(50 + BOARD.morale.hit);
  });
  it('届かなければ士気が下がる', () => {
    const r = bet(false);
    expect(r.res.ok).toBe(false);
    expect(r.morale).toBe(50 + BOARD.morale.miss);
    expect(r.key.startsWith('d:') || r.key.startsWith('s:')).toBe(true);
    void deptKey;
  });
});
