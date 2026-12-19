/**
 * 束 Q（W1C2）R6-02：本物のセーブ（Rare・Epic の町の途中）で、1 日を小分けで進めても（dayslice.ts と同じ道）、
 * 一気に回したのと、毎日の状態が 1 文字も違わない。経営会議の自動の決裁も、自動プレイと同じく毎日はさむ。
 * 重い（手元で 1〜2 分）：tests/heavy.txt に書いてある。
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { deserializeP1, serializeP1, step, type P1State } from '../src/island/p1/model';
import { boardAuto, boardDue } from '../src/island/p1/board';
import { DAY_STAT, daySlicer } from '../src/island/p1/dayslice';
import { SLICE_STAT } from '../src/island/p1/slice';

const load = (name: string): P1State => deserializeP1(gunzipSync(readFileSync(new URL(`./fixtures/w1c/${name}.json.gz`, import.meta.url))).toString('utf8'))!;

describe('束 Q（W1C2）：重い日を小分けにしても結果が同じ', () => {
  for (const [name, days] of [
    ['r1_mid', 12],
    ['e1_mid', 12],
  ] as const)
    it(`${name}：${days} 日、毎日の状態が一気に回したのと同じ`, () => {
      const a = load(name);
      const b = load(name);
      const sl = daySlicer();
      const u0 = SLICE_STAT.units;
      const f0 = DAY_STAT.fails;
      let ticks = 0;
      for (let d = 0; d < days; d++) {
        a.monthPause = false;
        b.monthPause = false;
        step(a);
        if (boardDue(a)) boardAuto(a);
        let guard = 0;
        while (!sl.ready(b, true)) if (++guard > 20000) throw new Error('終わらない');
        ticks += guard + 1;
        expect(sl.run(b, () => step(b))).toBe(true);
        if (boardDue(b)) boardAuto(b);
        expect(serializeP1(b)).toBe(serializeP1(a));
      }
      // 本当に小分けを通った（包んだ計算を覚えて、何コマかに分けた）
      expect(SLICE_STAT.units).toBeGreaterThan(u0);
      expect(ticks).toBeGreaterThan(days);
      // 写しの上で失敗した日（凍らせたランドを書き換えた・例外）が無い
      expect(DAY_STAT.fails).toBe(f0);
    }, 600000);

  it('写しのあとに本物が変わったら、覚えを使わずに写しから取り直す（3 回目は一気に）', () => {
    const b = load('r1_mid');
    b.monthPause = false;
    const sl = daySlicer();
    const ref = structuredClone(b);
    while (!sl.ready(b, true));
    b.money += 1;
    ref.money += 1;
    expect(sl.run(b, () => step(b))).toBe(false);
    expect(sl.busy()).toBe(false);
    // 取り直して回すと、一気に回したのと同じ
    while (!sl.ready(b, true));
    expect(sl.run(b, () => step(b))).toBe(true);
    step(ref);
    expect(serializeP1(b)).toBe(serializeP1(ref));
  }, 600000);
});
