// 束 Q（W4T）：教えを受け取る場面の文（lessonsay.ts）：185 人 × どの受け取り方でも 1 枚 60 字・文は 2 つまで・その人の一人称と呼び方。
// 社長の判断が当たった月の一言（R8-14）：いちばん当たった 1 人・場面と重ねない
import { beforeAll, describe, expect, it } from 'vitest';
import { newP1, type P1State, type Report, type Staff } from '../src/island/p1/model';
import { LESSON_IDS, loadLessons } from '../src/island/p1/lesson';
import { loadVoice, voiceOf } from '../src/island/p1/voice';
import { addressOf } from '../src/island/p1/summary';
import { TALK_MAX, talkLen } from '../src/island/p1/mine';
import { BIG_N, judgeHit, lessonBig, lessonScene } from '../src/island/p1/lessonsay';

beforeAll(async () => {
  await Promise.all([loadLessons(), loadVoice()]);
});
/** 文の数（5 字までの合いの手は数えない） */
const sentences = (x: string) => x.split(/(?<=[。！？])/).filter((p) => talkLen(p) > 5).length;
function co(): P1State {
  const s = newP1(1);
  s.tut = 99;
  s.day = 100;
  return s;
}
const add = (s: P1State, hero: number) => s.staff.push({ ...structuredClone(s.staff[0]), hero, task: null, target: null } as Staff);

describe('受け取る場面（lessonScene）', () => {
  it('185 人 × 受け取り方 8 つ：1 枚 60 字まで・文は 2 つまで。最初の枚にその人の一人称が入る（声のある人）', () => {
    const vias: { via: 'prop' | 'meet' | 'ms'; ms?: string }[] = [{ via: 'prop' }, { via: 'meet' }, ...['conquer', 'lead', 'head', 'board', 'envoy', 'capital'].map((ms) => ({ via: 'ms' as const, ms }))];
    const s = co();
    for (const id of LESSON_IDS)
      for (const v of vias) {
        s.day = id;
        s.lessons = { got: { [id]: { hero: id, day: 1, month: 1, ...v } }, met: {}, last: {}, fresh: [], n: 4 };
        const pg = lessonScene(s, id);
        expect(pg.length).toBe(3);
        for (const p of pg) {
          expect(talkLen(p.text), `${id} ${v.ms ?? v.via} ${p.text}`).toBeLessThanOrEqual(TALK_MAX);
          expect(sentences(p.text), `${id} ${p.text}`).toBeLessThanOrEqual(2);
        }
        expect(pg[0].who).toBe(id);
        expect(pg[2].who).toBeUndefined();
        expect(pg[2].text).toContain('1 頁目');
        if (voiceOf(id)) expect(pg[0].text, String(id)).toContain(addressOf(id).fp);
        // 崩れた活用が出ない（「預かりた」「守りた」）
        expect(pg[0].text).not.toMatch(/[りち]た[。！よぜ]/);
      }
  });
  it(`はじめの ${BIG_N} つまでは時間を止めて見せる（数は s.lessons.big）`, () => {
    const s = co();
    expect(lessonBig(s)).toBe(true);
    s.lessons = { got: {}, met: {}, last: {}, fresh: [], n: 5, big: BIG_N };
    expect(lessonBig(s)).toBe(false);
  });
});

describe('社長の判断が当たった月の一言（R8-14）', () => {
  it('見込みの向きにいちばん大きく動いた 1 件の人。会社にいない人・その月に教えを受け取った人は外す', () => {
    const s = co();
    const [a, b, c] = LESSON_IDS;
    add(s, a);
    add(s, b);
    const r = { deleg: { results: [{ hero: a, est: 100, real: 120 }, { hero: b, est: 100, real: 300 }, { hero: c, est: 100, real: 900 }, { hero: a, est: 100, real: -50 }] } } as unknown as Report;
    expect(judgeHit(s, r)!.hero).toBe(b);
    expect(judgeHit(s, r, [b])!.hero).toBe(a);
    expect(judgeHit(s, { deleg: { results: [{ hero: a, est: 100, real: -1 }] } } as unknown as Report)).toBeNull();
    expect(judgeHit(s, undefined)).toBeNull();
    const x = judgeHit(s, r)!;
    expect(talkLen(x.call)).toBeLessThanOrEqual(TALK_MAX);
    expect(x.call).toContain(addressOf(b).to);
  });
});
