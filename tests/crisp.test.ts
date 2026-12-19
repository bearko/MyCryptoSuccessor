import { describe, expect, it } from 'vitest';
import { crispDpr, crispSteps, homeZoom, onStep, snapZoom } from '../src/island/p1/crisp';
import { chunkRange, groundLevel } from '../src/island/p1/groundcache';

// R10-04：地図の拡大率は「1 ドットが端末の整数の画素（か 1/2・1/4）」の段に吸いつく
describe('くっきりの段（crisp.ts）', () => {
  it('端末の画素の比：整数（1〜3）はそのまま、端数は 2 まで', () => {
    expect(crispDpr(1)).toBe(1);
    expect(crispDpr(2)).toBe(2);
    expect(crispDpr(3)).toBe(3);
    expect(crispDpr(2.625)).toBe(2);
    expect(crispDpr(1.5)).toBe(1.5);
    expect(crispDpr(0)).toBe(1);
  });
  it('段は 拡大率×dpr が 1/4・1/2・1・2・3・4・6 のどれか（町の中の 0.2〜2 の範囲）', () => {
    for (const d of [1, 2, 3]) for (const z of crispSteps(d)) expect([0.25, 0.5, 1, 2, 3, 4, 6]).toContain(Math.round(z * d * 1000) / 1000);
    expect(crispSteps(2)).toEqual([0.25, 0.5, 1, 1.5, 2]);
  });
  it('既定の拡大率：スマホは 1 ドット＝1 画素・PC は以前と同じ 0.5', () => {
    expect(homeZoom(3, true) * 3).toBeCloseTo(1);
    // dpr 2 のスマホは、見わたせる広さを先に取る（1 ドット＝1/2 画素。2×2 の平均でにじまない段）
    expect(homeZoom(2, true) * 2).toBeCloseTo(0.5);
    expect(homeZoom(1, false)).toBe(0.5);
    expect(homeZoom(2, false)).toBe(0.5);
    for (const d of [1, 2, 3]) for (const n of [true, false]) expect(onStep(homeZoom(d, n), d)).toBe(true);
  });
  it('指を離したら近い段へ（全体表示まで縮めたときはそのまま）', () => {
    expect(snapZoom(0.6, 2)).toBe(0.5);
    expect(snapZoom(0.8, 2)).toBe(1);
    expect(snapZoom(0.3, 3)).toBeCloseTo(1 / 3);
    expect(snapZoom(0.05, 2)).toBe(0.05);
  });
});

describe('地面の層の細かさ（groundcache.ts）', () => {
  it('段の上ではちょうど等倍（1 以上は 1 のまま整数倍で貼る）、途中はひとつ下の 1/2 の累乗', () => {
    expect(groundLevel(0.5)).toBe(0.5);
    expect(groundLevel(1)).toBe(1);
    expect(groundLevel(3)).toBe(1);
    expect(groundLevel(0.25)).toBe(0.25);
    expect(groundLevel(0.7)).toBe(0.5);
  });
  it('見えている範囲にかかるチャンクだけ', () => {
    const r = chunkRange({ x0: -10, y0: 0, x1: 500, y1: 100 }, 1);
    expect([r.cx0, r.cx1, r.cy0, r.cy1]).toEqual([-1, 1, 0, 0]);
  });
});
