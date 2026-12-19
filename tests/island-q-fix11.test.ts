/**
 * 束 Q（所見 W5Q2-04）：手を実行したあと、「次の一手」の行に古い手を残さない。
 * 行の控え（main.ts の nextNow）は 3 秒もつ。発掘許可のように、実行しても控えの鍵が変わらない手のあと、
 * 1 秒ほど同じ行が残り、もう一度押すと同じ確かめの 1 枚（「この案を実行（2,000 G）」）が開いた。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { planReset, planRev } from '../src/island/p1/planmoves';

describe('次の一手の行の控え', () => {
  it('手の実行のたびに通る planReset で、planRev が進む', () => {
    const a = planRev();
    planReset();
    expect(planRev()).toBe(a + 1);
  });
  it('行の控えの鍵に、手を実行した回数（planRev）と発掘許可の数が入っている', () => {
    const src = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
    const m = src.match(/function nextNow\(\)[\s\S]*?const key = \[([^\n]*)\]\.join/);
    expect(m).not.toBeNull();
    expect(m![1]).toContain('planRev()');
    expect(m![1]).toMatch(/x\.permit/);
  });
  it('runMove は、型で開業・調達の量・ふつうの手のどれでも planReset を通る', () => {
    const src = readFileSync(new URL('../src/island/p1/planmoves.ts', import.meta.url), 'utf8');
    const body = src.slice(src.indexOf('export function runMove('));
    const fn = body.slice(0, body.indexOf('\n}\n') + 3);
    expect((fn.match(/planReset\(\)/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});
