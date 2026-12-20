// 束 R（R9a）：読みやすさの仕上げ。部長との会話は「ひと言 40 字まで＋話題 3 つまで」・取り下げの知らせは 20 字まで
import { describe, expect, it } from 'vitest';
import { goneToast } from '../src/island/p1/gonetoast';
import { MINE_NO_HEAD } from '../src/island/p1/headtalk';
import { talkLen } from '../src/island/p1/mine';
import type { GoneWhy } from '../src/island/p1/card';

describe('知らせ・会話の字数', () => {
  it('取り下げの知らせは 20 字まで（理由ごと）', () => {
    for (const w of ['money', 'policy', 'solved', 'loss'] as GoneWhy[]) expect([...goneToast({ why: w })].length, w).toBeLessThanOrEqual(20);
  });
  it('部長がいないときのマインちゃんのひと言は 40 字まで', () => {
    expect(talkLen(MINE_NO_HEAD())).toBeLessThanOrEqual(40);
  });
});
