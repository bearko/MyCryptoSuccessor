/**
 * 束 Q（W5E）：物語の英語も、日本語と同じ器に収まる。
 * 会話 1 枚は日本語 60 字（TALK_MAX）。英語は字が多いので 1 枚 EN_MAX 字（空白を含む・[[ ]] を除く）まで・文は 2 つまで。
 * 見る物：序章〜第 5 章の場面・町の長の祝いと発表・使者・終章の会話（F1・F2・F5・F7）・発掘との出会いの手紙。
 */
import { describe, expect, it } from 'vitest';

(globalThis as { MCW_LANG?: string }).MCW_LANG = 'en';

/** 英語の会話 1 枚の上限（日本語 60 字に見合う長さ） */
const EN_MAX = 120;
const enLen = (x: string) => [...x.replace(/\[\[|\]\]/g, '')].length;
/** 文の数（… や — のあとの短いつなぎは数えない。10 字以下の切れ端は数えない） */
const sentences = (x: string) =>
  x
    .replace(/\[\[|\]\]/g, '')
    .split(/(?<=[.!?])\s+(?=[A-Z“‘"(])/)
    .filter((p) => p.replace(/[^A-Za-z]/g, '').length > 10).length;

describe('物語の英語の長さ', () => {
  it('どの 1 枚も EN_MAX 字まで・文は 3 つまで（2 つを目安。呼びかけの 1 語は数えない）', async () => {
    const { SCENES } = await import('../src/island/p1/scenes');
    const { CHIEF_CHEER } = await import('../src/island/p1/scenes/ch1');
    const { CHIEF_PRESENT, MEET_LINES } = await import('../src/island/p1/digmeet');
    const { meetPages } = await import('../src/island/p1/diplo');
    const { newP1 } = await import('../src/island/p1/model');
    const F = await import('../src/island/p1/scenes-fin');
    const s = newP1(1);
    s.tut = 99;
    const texts: string[] = [];
    for (const x of SCENES) for (const p of x.pages(s)) texts.push(p.text);
    texts.push(...Object.values(CHIEF_CHEER).map((f) => f()), ...Object.values(CHIEF_PRESENT).map((f) => f()));
    texts.push(...MEET_LINES());
    for (const land of ['ruby', 'strawberry', 'blueberry']) texts.push(...meetPages(land).map((p) => p.text));
    const c = { store: 'Lantern & Co.', entrust: [] };
    texts.push(...F.f1Pages(c).map((p) => p.text), ...F.f2Pages().map((p) => p.text), ...F.f5Pages(c).map((p) => p.text), ...F.f7Pages(c).map((p) => p.text));
    expect(texts.length).toBeGreaterThan(100);
    const JP = /[぀-ヿ㐀-鿿]/;
    for (const x of texts) {
      expect(JP.test(x), x).toBe(false);
      expect(enLen(x), x).toBeLessThanOrEqual(EN_MAX);
      expect(sentences(x), x).toBeLessThanOrEqual(3);
    }
  });
});
