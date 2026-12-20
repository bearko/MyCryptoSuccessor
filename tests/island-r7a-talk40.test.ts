/**
 * 束 R7a（読みやすさ）：手引き・発掘との出会い・マインちゃんの紹介・物語の場面の会話は、1 枚 40 字まで・文は 2 つまで（物語は字数だけ）
 * （空白と [[ ]] を除いた字数。会話全体の決まりの TALK_MAX＝60 より短い、この束の決まり）。強調の印 [[ ]] は 1 枚に 2 つまで。
 * 文を足すときは短く書く（この上限をゆるめない）。
 */
import { describe, expect, it } from 'vitest';
import { LEARN_TALK, TUT, TUT_END } from '../src/island/p1/tut';
import { MEET_FOUND, MEET_LINES } from '../src/island/p1/digmeet';
import { BUDGET_TALK, FOOT_TALK, HIRE_LINES, RANK_LINES, SIDE_LINES, talkLen } from '../src/island/p1/mine';
import { SCENES } from '../src/island/p1/scenes';
import { newP1 } from '../src/island/p1/model';

const MAX = 40;
const sentences = (x: string) => x.replace(/[！？]/g, '。').split('。').filter((y) => y.replace(/[……」』）\s]/g, '').length > 0).length;
const marks = (x: string) => (x.match(/\[\[/g) ?? []).length;

function check(label: string, x: string, story = false) {
  expect(talkLen(x), `${label}: ${x}`).toBeLessThanOrEqual(MAX);
  // 物語のセリフは「うん。……。」のような短い文の重ねを口調として残す（文の数は数えない）
  if (!story) expect(sentences(x), `${label}: ${x}`).toBeLessThanOrEqual(2);
  expect(marks(x), `${label}: ${x}`).toBeLessThanOrEqual(2);
}

describe('束 R7a：会話の 1 枚は 40 字まで', () => {
  it('手引き（段の会話・最後の会話・2 か月目の「買う人を雇おう」）', () => {
    for (const st of TUT) {
      for (const p of st.intro?.pages ?? []) check(`tut ${st.id}`, p.text);
      for (const a of st.acts ?? []) for (const p of a.pages) check(`tut ${st.id}/${a.id}`, p.text);
    }
    for (const p of TUT_END) check('tut end', p.text);
    for (const p of LEARN_TALK()) check('learn', p.text);
  });
  it('発掘との出会いとマインちゃんの紹介', () => {
    for (const x of [...MEET_LINES(), MEET_FOUND(), ...HIRE_LINES(), ...SIDE_LINES(), ...RANK_LINES(), ...BUDGET_TALK(), ...FOOT_TALK()]) check('mine', x);
  });
  it('物語の場面（序章〜第 5 章。終章は finale.ts の決まり）', () => {
    const s = newP1(1);
    for (const sc of SCENES) {
      if (sc.chapter >= 6 || sc.dev) continue;
      for (const p of sc.pages(s)) check(sc.id, p.text, true);
    }
  });
});
