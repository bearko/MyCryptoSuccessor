// 束 Q（W2B）：物語の器（p1/story.ts・p1/scenes.ts・docs/STORY.md）。
// 場面の登録・きっかけ・見た記録（とばしても残る）・古いセーブを読める・場面の文の決まり（1 枚 60 字・文は 2 つまで・id がぶつからない）
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { TALK_MAX, talkLen } from '../src/island/p1/mine';
import { deserializeP1, newP1, serializeP1 } from '../src/island/p1/model';
import { SCENES } from '../src/island/p1/scenes';
import { addScenes, allScenes, chapterName, markSeen, matches, resetStory, seenList, storyBefore, storyEmit, storyLoaded, storyNext, storySeen, storyTaken, type StoryScene } from '../src/island/p1/story';
import { TUT } from '../src/island/p1/tut';

const src = (f: string) => readFileSync(new URL(`../src/island/${f}`, import.meta.url), 'utf8');
const sc = (id: string, on: StoryScene['on'], o: Partial<StoryScene> = {}): StoryScene => ({ id, chapter: 1, title: () => id, on, pages: () => [{ text: id }], ...o });
afterEach(() => resetStory());

describe('登録', () => {
  it('id がぶつかったら止める', () => {
    addScenes([sc('a', { k: 'month' })]);
    expect(() => addScenes([sc('a', { k: 'month' })])).toThrow(/duplicate scene id a/);
  });
  it('中身を読む前に来た出来事は、読めてから照らし合わせる', () => {
    const s = newP1(1);
    storyEmit(s, { k: 'arrive', sector: 'c2', tier: 'C' });
    expect(storyNext(s, null)).toBeNull();
    storyLoaded(s, [sc('x', { k: 'arrive', sector: 'c2' })]);
    expect(storyNext(s, null)?.id).toBe('x');
  });
});

describe('きっかけ', () => {
  it('種類ごとに合う・合わない（町・ランク・何回目・前後・石板・使者）', () => {
    expect(matches({ k: 'month', n: 2 }, { k: 'month', n: 1, sector: 'c1', tier: 'C' })).toBe(false);
    expect(matches({ k: 'month', n: 2, tier: 'C' }, { k: 'month', n: 3, sector: 'c1', tier: 'C' })).toBe(true);
    expect(matches({ k: 'month', tier: 'U' }, { k: 'month', n: 3, sector: 'c1', tier: 'C' })).toBe(false);
    expect(matches({ k: 'arrive', tier: 'U' }, { k: 'arrive', sector: 'u1', tier: 'U' })).toBe(true);
    expect(matches({ k: 'arrive', sector: 'u2' }, { k: 'arrive', sector: 'u1', tier: 'U' })).toBe(false);
    expect(matches({ k: 'conquer' }, { k: 'present', sector: 'c1', tier: 'C' })).toBe(false);
    expect(matches({ k: 'rankup', at: 'before' }, { k: 'rankup', tier: 'R', at: 'after' })).toBe(false);
    expect(matches({ k: 'rankup', tier: 'R', at: 'after' }, { k: 'rankup', tier: 'R', at: 'after' })).toBe(true);
    expect(matches({ k: 'tablet', id: 'c7' }, { k: 'tablet', id: 'c1' })).toBe(false);
    expect(matches({ k: 'tablet' }, { k: 'tablet', id: 'c1' })).toBe(true);
    expect(matches({ k: 'envoy', land: 'ruby' }, { k: 'envoy', land: 'ruby' })).toBe(true);
  });
  it('来た順に出す。見た場面・when が外れた場面・dev の場面は出さない', () => {
    const s = newP1(1);
    storyLoaded(s, [sc('a', { k: 'present' }), sc('b', { k: 'present' }, { when: () => false }), sc('c', { k: 'present' }, { dev: true }), sc('d', { k: 'conquer' })]);
    storyEmit(s, { k: 'conquer', sector: 'c1', tier: 'C' });
    storyEmit(s, { k: 'present', sector: 'c1', tier: 'C' });
    expect(storyNext(s, null)?.id).toBe('d');
    storyTaken('d');
    markSeen(s, 'd');
    expect(storyNext(s, null)?.id).toBe('a');
    markSeen(s, 'a');
    expect(storyNext(s, null)).toBeNull();
  });
  it('手引きのあいだは、手引きの段の場面だけ（ほかは終わるまで待つ）。関数のきっかけは手引きのあと', () => {
    const s = newP1(1);
    storyLoaded(s, [sc('m', { k: 'month' }), sc('t', { k: 'tut', step: 'craft' }), sc('f', { k: 'fn', test: (x) => x.money > 0 })]);
    storyEmit(s, { k: 'month', n: 1, sector: 'c1', tier: 'C' });
    expect(storyNext(s, 'workshop')).toBeNull();
    expect(storyNext(s, 'craft')?.id).toBe('t');
    markSeen(s, 't');
    expect(storyNext(s, null)?.id).toBe('m');
    markSeen(s, 'm');
    expect(storyNext(s, null)?.id).toBe('f');
  });
  it('「前」の場面（ランクアップの前）は、その場で返す（待ちの列に入れない）', () => {
    const s = newP1(1);
    storyLoaded(s, [sc('r', { k: 'rankup', tier: 'U', at: 'before' })]);
    expect(storyBefore(s, { k: 'rankup', tier: 'U', at: 'before' })?.id).toBe('r');
    expect(storyBefore(s, { k: 'rankup', tier: 'R', at: 'before' })).toBeNull();
    expect(storyNext(s, null)).toBeNull();
  });
});

describe('見た記録とあゆみ', () => {
  it('見た順に並ぶ・2 度は記録しない・登録の無い id は出さない', () => {
    const s = newP1(1);
    storyLoaded(s, [sc('a', { k: 'month' }), sc('b', { k: 'month' })]);
    markSeen(s, 'b', { day: 5, sec: 'c1', at: [1, 1, 5] });
    markSeen(s, 'a', { day: 9 });
    markSeen(s, 'b', { day: 12 });
    markSeen(s, 'gone', { day: 13 });
    expect(seenList(s).map((x) => [x.scene.id, x.seen.day])).toEqual([['b', 5], ['a', 9]]);
    expect(storySeen(s, 'gone')).toBe(true);
  });
  it('セーブ：記録は残る（版は上げない）。story の無い古いセーブも読める', () => {
    const s = newP1(1);
    markSeen(s, 'p1', { day: 3 });
    const back = deserializeP1(serializeP1(s))!;
    expect(back.story?.seen).toEqual([{ id: 'p1', day: 3 }]);
    expect(back.v).toBe(s.v);
    const old = JSON.parse(serializeP1(newP1(2)));
    delete old.story;
    const o2 = deserializeP1(JSON.stringify(old))!;
    expect(o2).not.toBeNull();
    expect(o2.story).toBeUndefined();
    expect(storySeen(o2, 'p1')).toBe(false);
  });
  it('とばしても「見た」：場面は始まった時点で記録する（本体の playScene）。読み返しは記録を変えない', () => {
    const main = src('p1/main.ts');
    const body = main.slice(main.indexOf('function playScene('), main.indexOf('function storyThen('));
    expect(body.indexOf('storyMark(s, sc.id')).toBeGreaterThan(-1);
    expect(body.indexOf('storyMark(s, sc.id')).toBeLessThan(body.indexOf('talk(sc.pages(s)'));
    expect(body).toMatch(/if \(!o\.replay\) \{\s*const d = date\(s\);/);
  });
});

describe('場面の中身（p1/scenes.ts）', () => {
  it('id がぶつからない・章は 0〜6・きっかけの段は手引きにある', () => {
    const s = newP1(1);
    storyLoaded(s, SCENES);
    expect(allScenes().length).toBe(SCENES.length);
    const steps = new Set(TUT.map((x) => x.id));
    for (const x of SCENES) {
      expect(x.chapter, x.id).toBeGreaterThanOrEqual(0);
      expect(x.chapter, x.id).toBeLessThanOrEqual(6);
      if (x.on.k === 'tut') expect(steps.has(x.on.step), x.id).toBe(true);
    }
    expect(chapterName(0)).toBe('序章');
    expect(chapterName(1)).toBe('第 1 章');
    expect(chapterName(6)).toBe('終章');
  });
  it('1 枚 60 字まで・文は 2 つまで（5 字までの合いの手は数えない）', () => {
    const s = newP1(1);
    for (const x of SCENES) {
      for (const pg of x.pages(s)) {
        expect(talkLen(pg.text), `${x.id} ${pg.text}`).toBeLessThanOrEqual(TALK_MAX);
        const sentences = pg.text.split(/[。！？!?]+/).filter((p) => talkLen(p.replace(/[…、，]/g, '')) > 5);
        expect(sentences.length, `${x.id} ${pg.text}`).toBeLessThanOrEqual(2);
      }
      expect(x.title().length, x.id).toBeGreaterThan(0);
    }
  });
  it('序章 P-1（束 Q・W2A：scenes-pro.ts）は、新しく始めたときだけ出す（手引きの最初の段）', () => {
    const p1 = SCENES.find((x) => x.id === 'p1')!;
    expect(p1.dev).toBeFalsy();
    expect(p1.on).toEqual({ k: 'tut', step: 'workshop' });
    expect(p1.when?.(newP1(1))).toBe(true);
    expect(p1.card?.no()).toBe('序章');
    expect(p1.card?.title()).toBe('看板を掲げる日');
    expect(p1.pages(newP1(1)).length).toBe(3);
  });
});

describe('起動の束', () => {
  it('場面の中身と物語の画面は、起動のあとで読む（動的な import）', () => {
    expect(src('p1/main.ts')).toContain("void import('./scenes').then(");
    expect(src('p1/main.ts')).not.toMatch(/^import [^;]* from '\.\/scenes';/m);
    expect(src('uix/screens/c-boot.ts')).toContain("import('./story')");
    expect(src('uix/screens/c-boot.ts')).not.toMatch(/^import [^;]* from '\.\/story';/m);
  });
});
