// 束 Q（所見 W5Q1-04）：地図の右上の「次の一手」の行だけに従う人が、最初の町を制覇できる。
// 作った担当でない人が行だけに従って遊んだら、24 か月・32 か月たっても制覇できなかった（発掘が 1 度も行に出ない・毎月お店を 1 軒ずつ建てさせる）。
// 自動プレイ（scripts/island/weak.ts の line）：計画中は行の手を月に 2 つまで。月が進んでいるあいだは、行が「掘る」「発表する」と言ったときだけ。
// 地図の印・💡 のパネル・自分で決める発掘はしない。毎週の Sim の物差し（guidePlan）にも同じ遊び方が入っている
import { describe, expect, it } from 'vitest';
import { guidePlan, runKind } from '../scripts/island/weak';

describe('「次の一手」の行だけに従う人', () => {
  it('最初の町を 15 か月以内に制覇する（シード 1・2）。発掘は行に出て、ほぼ毎月掘る。お店は建てすぎない', () => {
    for (const seed of [1, 2]) {
      const r = runKind('guided-line', seed, { towns: 1, monthCap: 24 });
      const town = r.towns[0];
      expect(town.months, `seed ${seed}: ${r.stop}`).not.toBeNull();
      expect(town.months!).toBeLessThanOrEqual(15);
      expect(r.bySrc.dig ?? 0).toBeGreaterThanOrEqual(6);
      expect(Math.max(...r.months.map((m) => m.shops))).toBeLessThanOrEqual(6);
    }
  }, 120000);
  it('毎週の物差しに入っている（5 シード・最初の町）', () => {
    const js = guidePlan().filter((j) => j.kind === 'guided-line');
    expect(js).toHaveLength(5);
    expect(js.every((j) => j.towns === 1)).toBe(true);
  });
});
