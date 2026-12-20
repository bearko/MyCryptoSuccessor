// 束 R（R9a）：読みやすさの仕上げ。部長との会話は「ひと言 40 字まで＋話題 3 つまで」・取り下げの知らせは 20 字まで
import { readFileSync, readdirSync } from 'node:fs';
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

// 束 Q（W7F・所見 W5Q3-06）：知らせは 20 字まで。まとめた数は字ではなく数の札「+N」（「（ほか N 件）」の 7 字を足さない）
describe('知らせ（トースト）の字数（W7F）', () => {
  const files = (dir: string) => readdirSync(new URL(`../src/island/${dir}/`, import.meta.url)).filter((f) => f.endsWith('.ts')).map((f) => `${dir}/${f}`);
  const src = (f: string) => readFileSync(new URL(`../src/island/${f}`, import.meta.url), 'utf8');
  it('字だけの知らせ（toast(t(\'…\'）は 20 字まで', () => {
    const over: string[] = [];
    for (const f of [...files('p1'), ...files('uix/screens')])
      for (const m of src(f).matchAll(/toast\(t\('([^']*)'/g)) if ([...m[1]].length > 20) over.push(`${f}: ${m[1]}`);
    expect(over).toEqual([]);
  });
  it('作る物を替えたときの知らせは「◯◯を店に並べます」（名前のほか 7 字）', () => {
    expect(src('p1/main.ts')).toContain('ctx.toast(t(`${skuName(b)}を店に並べます`');
  });
  it('まとめた数は「+N」の札（「（ほか N 件）」を文に足さない）', () => {
    const m = src('p1/main.ts');
    expect(m).not.toContain('（ほか ${more} 件）');
    expect(m).toContain("e.append(h('b', 'isl-toast-more ux-num', `+${more}`));");
  });
  it('札を開いているあいだ（せまい画面）は、上の帯に重ねて出す', () => {
    expect(src('uix/legacy.ts')).toContain('const hudBox = sheet && innerWidth < 900');
  });
});
