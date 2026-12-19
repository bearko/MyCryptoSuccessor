/**
 * 束 Q（W1C）：部品の毎コマの呼び出し（uix/loop.ts）
 * - R6-13：コマの中で仕事が足されても、rAF は 1 本だけ（前は 1 本ずつ増え、同じコマに全部の仕事が何回も走った）
 * - R6-12：待ち（later）は壁時計で進む（遅いコマでも間延びしない。1 コマ 1 秒まで）
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const queue: FrameRequestCallback[] = [];
beforeAll(() => {
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    queue.push(cb);
    return queue.length;
  });
});
afterAll(() => vi.unstubAllGlobals());
/** いま申しこまれている rAF を全部走らせる（同じ時刻で） */
const flush = (now: number) => {
  const xs = queue.splice(0);
  for (const cb of xs) cb(now);
  return xs.length;
};

describe('束 Q（W1C）：部品の rAF と時計', () => {
  it('コマの中で仕事を足しても、次のコマの rAF は 1 本', async () => {
    const { loop, later } = await import('../src/island/uix/loop');
    let n = 0;
    const offs: (() => void)[] = [];
    const a = loop.add(() => {
      n++;
      // 入れ子の later（月次報告・お祝いの演出で起きていた）
      if (n < 4) offs.push(later(10_000, () => {}));
    });
    expect(queue.length).toBe(1);
    for (let k = 1; k <= 5; k++) expect(flush(16 * k)).toBe(1);
    // 1 コマに 1 回ずつ
    expect(n).toBe(5);
    a();
    for (const off of offs) off();
    flush(200);
    expect(queue.length).toBe(0);
  });
  it('later は壁時計で進む：1 コマが 400ms かかっても 300ms の待ちは次のコマで終わる（100ms で頭打ちにしない）', async () => {
    const { later } = await import('../src/island/uix/loop');
    let done = 0;
    later(300, () => done++);
    flush(1000);
    expect(done).toBe(0);
    flush(1400);
    expect(done).toBe(1);
    expect(queue.length).toBe(0);
  });
  it('タブが隠れていたあいだのぶんは、1 コマ 1 秒までしか進めない', async () => {
    const { later } = await import('../src/island/uix/loop');
    let done = 0;
    later(2500, () => done++);
    flush(5000);
    flush(65_000);
    expect(done).toBe(0);
    flush(66_000);
    flush(67_000);
    expect(done).toBe(1);
  });
});
