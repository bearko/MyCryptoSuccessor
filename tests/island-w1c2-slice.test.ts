/**
 * 束 Q（W1C2）R6-02：重い日の小分け（p1/slice.ts のやり直し方式）の決まり。
 * 包んだ計算（unit）を、写しの上で何コマかに分けて覚え、本物で 1 回回したとき、一気に回したのと答えも状態も同じ。
 * 本物の Epic のセーブでの確かめは tests/island-w1c2-slice-epic.test.ts（重い）。
 */
import { describe, expect, it } from 'vitest';
import { SLICE_STAT, sliceDay, unit } from '../src/island/p1/slice';

type S = { day: number; n: number[]; log: string[] };
let calls = 0;
// 重い計算（状態を書き換えない）。中で別の包んだ計算を呼ぶ
const leaf = unit('leaf', (s: S, k: number) => {
  calls++;
  let x = 0;
  for (let i = 0; i < 2000; i++) x = (x * 31 + s.n[k % s.n.length] + i) % 1000003;
  return { v: x, k };
});
const mid = unit('mid', (s: S, k: number) => {
  const a = leaf(s, k).v;
  const b = leaf(s, k + 1).v;
  return [a, b, a ^ b];
});
// 1 日（状態を書き換える。計算の答えで次の書き換えが決まる）
function day(s: S) {
  s.day++;
  for (let k = 0; k < 12; k++) {
    const r = k % 3 ? leaf(s, k).v : mid(s, k)[2];
    s.n.push(r % 97);
    s.log.push(`${k}:${r}`);
  }
  return s.log.length;
}
const fresh = (): S => ({ day: 0, n: [3, 1, 4, 1, 5], log: [] });

describe('束 Q（W1C2）：やり直しの小分け', () => {
  it('包みは、小分けの外では素通り（今までどおり 1 回ずつ計算）', () => {
    calls = 0;
    const s = fresh();
    day(s);
    expect(calls).toBe(4 * 2 + 8);
  });

  for (const ms of [0, 0.05, 1000])
    it(`持ち時間 ${ms}ms で分けても、一気に回したのと状態が同じ（10 日）`, () => {
      const a = fresh();
      const b = fresh();
      let maxTicks = 0;
      for (let d = 0; d < 10; d++) {
        day(a);
        const sd = sliceDay(() => structuredClone(b), day);
        let r: string;
        let guard = 0;
        do r = sd.tick(ms);
        while (r === 'busy' && ++guard < 10000);
        expect(r).toBe('done');
        maxTicks = Math.max(maxTicks, sd.ticks);
        calls = 0;
        const out = sd.commit(() => day(b));
        // 本物では、覚えた答えを使う（計算し直さない）
        expect(calls).toBe(0);
        expect(out).toBe(a.log.length);
      }
      expect(JSON.stringify(b)).toBe(JSON.stringify(a));
      // 持ち時間 0 なら、1 コマに 1 つずつ（止まらずに進む）
      if (ms === 0) expect(maxTicks).toBeGreaterThan(10);
    });

  it('本物で呼ばれ方（名前・引数の印）がずれたら、そこから先はその場で計算する', () => {
    const probe = unit(
      'probe',
      (s: S, k: number) => s.n[0] * 100 + k,
      (_s, k) => String(k),
    );
    const one = (s: S, ks: number[]) => ks.map((k) => probe(s, k));
    const b = fresh();
    const sd = sliceDay(
      () => structuredClone(b),
      (x: S) => one(x, [1, 2, 3]),
    );
    while (sd.tick(1000) === 'busy');
    const d0 = SLICE_STAT.diverged;
    // 本物では 2 つ目から違う引数で呼ばれる：覚えは 1 つ目だけ使い、あとはその場で
    expect(sd.commit(() => one(b, [1, 7, 3]))).toEqual([301, 307, 303]);
    expect(SLICE_STAT.diverged).toBe(d0 + 1);
  });

  it('写しの上の例外は fail（呼ぶ側は一気に回す）', () => {
    const sd = sliceDay(
      () => ({ day: 0 }),
      () => {
        throw new Error('x');
      },
    );
    expect(sd.tick(5)).toBe('fail');
  });
});
