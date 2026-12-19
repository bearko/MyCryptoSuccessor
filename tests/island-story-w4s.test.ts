// 束 Q（W4S）：第 1 章〜第 4 章の物語（p1/scenes/ch1〜ch4.ts）・町の長の発表・使者・災害の声・章のトロフィー
import { beforeEach, describe, expect, it } from 'vitest';
import { SCENES } from '../src/island/p1/scenes';
import { CHIEF_CHEER } from '../src/island/p1/scenes/ch1';
import { CHIEF_PRESENT, MEET_LINES } from '../src/island/p1/digmeet';
import { SECTOR_CHIEF } from '../src/island/p1/data';
import { ENVOY, meetPages } from '../src/island/p1/diplo';
import { disasterVoice } from '../src/island/p1/disaster';
import { TALK_MAX, talkLen } from '../src/island/p1/mine';
import { newP1, type P1State } from '../src/island/p1/model';
import { markSeen, resetStory, storyBefore, storyEmit, storyLoaded, storyNext } from '../src/island/p1/story';
import { TROPHY_BY_ID } from '../src/island/p1/trophy';

const two = (x: string) => x.split(/[。！？!?]+/).filter((p) => talkLen(p.replace(/[…、，]/g, '')) > 5).length;

function loaded(): P1State {
  const s = newP1(1);
  s.tut = 99;
  storyLoaded(s, SCENES);
  return s;
}

describe('第 1 章〜第 4 章の場面', () => {
  beforeEach(() => resetStory());

  it('章ごとに★の場面がそろい、章の頭（第 1〜4 章）に題のカードがある', () => {
    const ids = new Set(SCENES.map((x) => x.id));
    for (const id of ['c1-1', 'c1-2', 'c1-4', 'c1-5', 'c1-6', 'c1-8', 'c2-1', 'c2-2', 'c2-3', 'c2-4', 'c2-6', 'c2-8', 'c3-1', 'c3-2', 'c3-3', 'c3-4', 'c3-5', 'c3-7', 'c4-1', 'c4-2', 'c4-5', 'c4-6', 'c4-7'])
      expect(ids.has(id), id).toBe(true);
    for (const id of ['c1-1', 'c2-1', 'c3-1', 'c4-1']) expect(SCENES.find((x) => x.id === id)!.card, id).toBeTruthy();
    // 場面は 3〜5 枚まで（町の長の祝い・ひとことの場面は 1〜2 枚）
    const s = newP1(1);
    for (const x of SCENES.filter((x) => !x.dev)) expect(x.pages(s).length, x.id).toBeLessThanOrEqual(5);
  });

  it('マインちゃんは「社長」と呼ばない（終章の最後の 1 行まで取っておく）', () => {
    const s = newP1(1);
    const hits: string[] = [];
    for (const x of SCENES) for (const pg of x.pages(s)) if (pg.who == null && !pg.npc && !pg.chief && pg.text.includes('社長')) hits.push(`${x.id}:${pg.text}`);
    // 束 Q（W4D）：取っておいた 1 行は、終章の F7 の最後（あゆみの見直しの口 fin・fin-end が同じ 1 行を持つ）。ほかには無い
    expect(hits).toEqual(['fin:行こう。——社長。', 'fin-end:行こう。——社長。']);
  });

  it('災害のあと：章の終わり → 次の章の題のカードの順に、到着の案内の前に続けて出る（storyBefore を順に）', () => {
    const s = loaded();
    const ev = { k: 'rankup', tier: 'U', at: 'after' } as const;
    const a = storyBefore(s, ev)!;
    expect(a.id).toBe('c1-8');
    markSeen(s, a.id);
    const b = storyBefore(s, ev)!;
    expect(b.id).toBe('c2-1');
    markSeen(s, b.id);
    expect(storyBefore(s, ev)).toBeNull();
    for (const [tier, ids] of [
      ['R', ['c2-8', 'c3-1']],
      ['E', ['c3-7', 'c4-1']],
    ] as const) {
      const e2 = { k: 'rankup', tier, at: 'after' } as const;
      for (const id of ids) {
        const sc = storyBefore(s, e2)!;
        expect(sc.id).toBe(id);
        markSeen(s, sc.id);
      }
    }
  });

  it('古いセーブ（先の章）を読んでも、前の章の「状態で決める」場面がまとめて出ない（その章のランクのときだけ）', () => {
    const s = loaded();
    s.tier = 'E';
    s.resets = [{} as NonNullable<P1State['resets']>[number]];
    s.flags.headEver = true;
    for (const x of s.staff.slice(0, 2)) x.task = 'manager';
    expect(storyNext(s, null)).toBeNull();
    s.tier = 'U';
    expect(storyNext(s, null)?.id).toBe('c2-2');
  });

  it('はじめての制覇は c1-4（町の長の祝い）。2 つ目の町からは、その町の長の祝いが 1 枚', () => {
    const s = loaded();
    s.sector = 'c2';
    storyEmit(s, { k: 'conquer', sector: 'c2', tier: 'C' });
    expect(storyNext(s, null)?.id).toBe('c1-4');
    markSeen(s, 'c1-4');
    expect(storyNext(s, null)).toBeNull();
    storyEmit(s, { k: 'conquer', sector: 'c3', tier: 'C' });
    const sc = storyNext(s, null)!;
    expect(sc.id).toBe('cq-c3');
    expect(sc.pages(s)[0].chief).toBe('c3');
  });

  it('問い 1 の答え（c3-4）は 2 つ目の Rare の町の発表のあと。都の明かし（c4-6 → c4-7）は Legendary の依頼状を受け取った発表のあと', () => {
    const s = loaded();
    s.presented = ['r1'];
    storyEmit(s, { k: 'present', sector: 'r1', tier: 'R' });
    expect(storyNext(s, null)).toBeNull();
    s.presented = ['r1', 'r2'];
    storyEmit(s, { k: 'present', sector: 'r2', tier: 'R' });
    expect(storyNext(s, null)?.id).toBe('c3-4');
    resetStory();
    const e = loaded();
    e.letters = ['U', 'R', 'E', 'L'];
    storyEmit(e, { k: 'present', sector: 'e2', tier: 'E' });
    expect(storyNext(e, null)?.id).toBe('c4-6');
    markSeen(e, 'c4-6');
    expect(storyNext(e, null)?.id).toBe('c4-7');
  });
});

describe('町の長・使者・災害の声', () => {
  it('町の長 20 人は、その町の昔を、その人の声で 1 枚ずつ（発表と祝い）。60 字・2 文まで', () => {
    expect(Object.keys(CHIEF_PRESENT).sort()).toEqual(Object.keys(SECTOR_CHIEF).sort());
    expect(Object.keys(CHIEF_CHEER).sort()).toEqual(Object.keys(SECTOR_CHIEF).sort());
    const all = [...Object.values(CHIEF_PRESENT), ...Object.values(CHIEF_CHEER)].map((f) => f());
    expect(new Set(all).size).toBe(all.length);
    for (const x of all) {
      expect(talkLen(x), x).toBeLessThanOrEqual(TALK_MAX);
      expect(two(x), x).toBeLessThanOrEqual(2);
    }
  });

  it('使者 3 人は名前と顔があり、声が違う。はじめての使者は 6 枚（役人が種を渡す）', () => {
    for (const id of ['ruby', 'strawberry', 'blueberry']) expect(ENVOY[id].img).toMatch(/^island\/story\/envoy_[0-2]\.png$/);
    const first = meetPages('ruby');
    expect(first).toHaveLength(6);
    expect(first.map((p) => p.who)).toContain('officer');
    const lines = ['strawberry', 'blueberry'].map((x) => meetPages(x)[1].text);
    expect(lines[0]).toContain('でな');
    expect(lines[0]).not.toBe(lines[1]);
    for (const land of ['ruby', 'strawberry', 'blueberry']) for (const p of meetPages(land)) expect(talkLen(p.text), p.text).toBeLessThanOrEqual(TALK_MAX);
  });

  it('災害の演出の声：1〜3 回めで替わる（言い伝え・見習い・役人）', () => {
    const v = [1, 2, 3].map(disasterVoice);
    expect(new Set(v.map((x) => x.storm)).size).toBe(3);
    expect(v.map((x) => x.damage?.hero)).toEqual([10001, 10002, 10003]);
    for (const x of v) expect(x.notice?.hero).toBe(12012);
    expect(disasterVoice(4).storm).toBeTruthy();
  });

  it('出会いの手紙は 3 枚のまま（1 枚目は役人の手紙）', () => {
    expect(MEET_LINES()).toHaveLength(3);
    const c11 = SCENES.find((x) => x.id === 'c1-1')!;
    expect(c11.pages(newP1(1))[0].npc?.img).toBe(12012);
    // 場面の文と、本体の代わりの会話（中身が読めていないとき）の文は同じ
    expect(c11.pages(newP1(1)).map((p) => p.text)).toEqual(MEET_LINES());
  });
});

describe('章のトロフィー', () => {
  it('第 1 章の終わり（はじめての協定書）・第 3 章の真ん中（問い 1 の答え）・第 4 章の使者', () => {
    const s = newP1(1);
    expect(TROPHY_BY_ID.ch1_levy.test(s)).toBe(false);
    s.resets = [{} as NonNullable<P1State['resets']>[number]];
    expect(TROPHY_BY_ID.ch1_levy.test(s)).toBe(true);
    expect(TROPHY_BY_ID.ch3_origin.test(s)).toBe(false);
    markSeen(s, 'c3-4');
    expect(TROPHY_BY_ID.ch3_origin.test(s)).toBe(true);
    expect(TROPHY_BY_ID.ch4_envoy.test(s)).toBe(false);
  });
});
