/**
 * 束 Q（W5E・通しの確かめ W5Q1-07 の 17）：英語では、教えの名前が全部ちがう。
 * 英語には lesson.json の名前が無く、型の名前（「Step by step, see it through」ほか 8 つ）だけになって、
 * 終章 F3 の手札と提案書に同じ行が 2 つ並んだ。よく出る 57 人は人ごとの英語の名前（lessonfix.ts の ne）、
 * ほかの人は型の名前のあとに名字を付けて分ける。町の教え（石板）・見習いの流儀とも重ならない。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

(globalThis as { MCW_LANG?: string }).MCW_LANG = 'en';

describe('英語の教えの名前', () => {
  it('偉人の教え・町の教え・見習いの流儀の名前が、英語で全部ちがう', async () => {
    const L = await import('../src/island/p1/lesson');
    await L.loadLessons();
    const ids = Object.keys(JSON.parse(readFileSync(new URL('../src/island/p1/heroes/lesson.json', import.meta.url), 'utf8')) as Record<string, unknown>).map(Number);
    const names: string[] = [];
    for (const id of ids) {
      const x = L.lessonText(id);
      if (x) names.push(x.name);
    }
    expect(names.length).toBeGreaterThan(150);
    const { TABLET } = await import('../src/island/p1/data');
    const { townIds } = await import('../src/island/p1/lessonms');
    names.push(...townIds().map((id) => TABLET[id].title));
    const { CREW_WAY } = await import('../src/island/p1/finale');
    names.push(...Object.values(CREW_WAY).map((w) => w.name()));
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    expect(dup).toEqual([]);
    for (const n of names) expect(/[぀-ヿ㐀-鿿]/.test(n), n).toBe(false);
  });
});
