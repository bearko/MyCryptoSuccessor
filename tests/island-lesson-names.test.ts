/**
 * 束 Q（W5E のあと）：教えの名前は、日本語でも全部ちがう（終章 F3 の手札・提案書で、同じ行が 2 つ並ばない）。
 * lesson.json（道具で作る物）には同じ名前が 5 組あった（先頭に立つ勇気・大胆な決断・教える力・粘り強さ・決断の速さ）。
 * lessonfix.ts の名前で分ける。英語は tests/island-w5e-lesson-en.test.ts。
 * あわせて：英語の名前の長音の記号（ō など）は、読みこむときに外す（ドットの書体に字が無い。src/game/catalog.ts の plainLatin）。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { allSeries, heroById, plainLatin } from '../src/game/catalog';

describe('教えの名前（日本語）', () => {
  it('偉人の教えの名前が、日本語で全部ちがう', async () => {
    const L = await import('../src/island/p1/lesson');
    await L.loadLessons();
    const ids = Object.keys(JSON.parse(readFileSync(new URL('../src/island/p1/heroes/lesson.json', import.meta.url), 'utf8')) as Record<string, unknown>).map(Number);
    const names = ids.map((id) => L.lessonText(id)?.name).filter((n): n is string => !!n);
    expect(names.length).toBeGreaterThan(150);
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    expect(dup).toEqual([]);
  });
});

describe('英語の名前の字', () => {
  it('偉人・エクステの英語の名前とスキル名に、長音や点の付いた字が無い（ドットの書体で崩れない）', () => {
    const bad: string[] = [];
    const see = (x?: string) => {
      if (x && (x !== plainLatin(x) || /[\u0300-\u036f]/.test(x.normalize('NFD')))) bad.push(x);
    };
    for (const h of heroById.values() as IterableIterator<{ nameEn?: string; passiveEn?: string }>) (see(h.nameEn), see(h.passiveEn));
    for (const sr of allSeries as { nameEn?: string; items: { nameEn?: string; skillEn?: string }[] }[]) {
      see(sr.nameEn);
      for (const e of sr.items) (see(e.nameEn), see(e.skillEn));
    }
    expect(bad).toEqual([]);
    expect(plainLatin('Kirigakure Saizō')).toBe('Kirigakure Saizo');
  });
});
