import { describe, expect, it } from 'vitest';
import { DROP_MS, POP_MS, buildFx, buildLift } from '../src/island/p1/render';

// R5-04：建てた手応え（置いた瞬間に足場が落ちてくる・完成で小さく跳ねる）。どちらも 0.5 秒以内に元の位置へ戻る
describe('建てた手応えの動き（render.ts の buildLift）', () => {
  it('置いた瞬間は上から落ちてきて、最後に小さく弾み、0.35 秒で止まる', () => {
    buildFx.drop.set(1, 1000);
    expect(buildLift(1, 1000)).toBe(-90);
    expect(buildLift(1, 1000 + DROP_MS * 0.5)).toBeLessThan(0);
    expect(buildLift(1, 1000 + DROP_MS * 0.5)).toBeGreaterThan(-90);
    expect(buildLift(1, 1000 + DROP_MS * 0.85)).toBeLessThan(0);
    expect(buildLift(1, 1000 + DROP_MS + 1)).toBe(0);
    buildFx.drop.clear();
  });
  it('完成は 0.45 秒の小さな跳ね（14 まで）', () => {
    buildFx.pop.set(2, 0);
    expect(buildLift(2, POP_MS / 2)).toBeCloseTo(-14);
    expect(buildLift(2, POP_MS + 1)).toBe(0);
    expect(DROP_MS).toBeLessThanOrEqual(500);
    expect(POP_MS).toBeLessThanOrEqual(500);
    buildFx.pop.clear();
  });
  it('入っていない建物は動かない', () => {
    expect(buildLift(99, 123)).toBe(0);
  });
});
