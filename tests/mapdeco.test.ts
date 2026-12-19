import { describe, expect, it } from 'vitest';
import { ART_LIST, frontEdges, hasArt } from '../src/island/p1/mapdeco';

/** 線を引いた区間だけを覚える、にせの canvas */
function fake() {
  const segs: string[] = [];
  let at: [number, number] = [0, 0];
  const ctx = {
    save() {},
    restore() {},
    beginPath() {},
    stroke() {},
    moveTo(x: number, y: number) {
      at = [x, y];
    },
    lineTo(x: number, y: number) {
      segs.push(`${at[0]},${at[1]}>${x},${y}`);
      at = [x, y];
    },
    set strokeStyle(_: string) {},
    set lineWidth(_: number) {},
    set lineCap(_: string) {},
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, segs };
}

describe('R10-02：持ち主の縁は手前の 2 辺だけ（土台に隠れない）', () => {
  it('1 マス：左下と右下の 2 辺', () => {
    const { ctx, segs } = fake();
    frontEdges(ctx, [[0, 0]], '#fff', 4);
    expect(segs.sort()).toEqual(['-100,0>0,55', '0,55>100,0']);
  });
  it('1×2（i 方向に 2 マス）：つなぎ目の辺は引かず、外に面した手前の辺 3 本', () => {
    const { ctx, segs } = fake();
    frontEdges(ctx, [[0, 0], [1, 0]], '#fff', 4);
    expect(segs).toHaveLength(3);
    expect(segs).not.toContain('0,55>100,0');
  });
});

describe('あとから足す地図の絵の一覧（組み立てのときに作る）', () => {
  it('いまある絵は入っていて、無い絵は入っていない（無い絵は読みにいかない）', () => {
    expect(hasArt('props/revive_sign.png')).toBe(true);
    expect(hasArt('b/workshop/rd.png')).toBe(true);
    expect(hasArt('props/__none__.png')).toBe(false);
    expect(ART_LIST.size).toBeGreaterThan(50);
  });
});
