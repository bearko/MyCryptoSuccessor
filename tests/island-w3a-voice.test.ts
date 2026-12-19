// 束 Q（W3A）：町の声（src/island/p1/townvoice.ts）：30 本・長さ・月に 2 本まで・きっかけ・声の決まり
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deserializeP1, type P1State, type Report } from '../src/island/p1/model';
import { VOICES, VOICE_MAX, arriveVoice, townVoices, voiceLine } from '../src/island/p1/townvoice';

const fx = (n: string): P1State => deserializeP1(readFileSync(new URL(`./fixtures/w3a/${n}.json`, import.meta.url), 'utf8'))!;
const all = () => Object.values(VOICES).flat().map((f) => f());

describe('町の声の文', () => {
  it('きっかけ 6 つ × 5 本 ＝ 30 本。1 本 60 字まで', () => {
    expect(Object.keys(VOICES)).toHaveLength(6);
    expect(all()).toHaveLength(30);
    for (const x of all()) expect(x.replace(/\{[a-z]+\}/g, 'タオックス').length).toBeLessThanOrEqual(60);
  });
  it('声の決まり：マインちゃんは話さない・「社長」と呼ばない・町の長は過去のことだけ', () => {
    for (const x of all()) {
      expect(x).not.toMatch(/社長|マイン/);
      if (x.startsWith('町の長') || /^\{town\}の長/.test(x)) expect(x).toMatch(/た」$|ておった」$|た。|そうな」$/);
    }
  });
  it('英語もある（t の 2 つ目。全部の文に英語：i18n:check でも数える）', () => {
    const src = readFileSync(new URL('../src/island/p1/townvoice.ts', import.meta.url), 'utf8');
    expect((src.match(/\(\) => t\('[^']+', '[^']+'\)/g) ?? []).length).toBe(30);
  });
});

describe('出し方', () => {
  it('月に 2 本まで。同じ文は続けない', () => {
    const s = fx('u1_mid');
    const a = voiceLine(s, 'shop');
    const b = voiceLine(s, 'shop');
    expect(a).toContain('町の声');
    expect(b).not.toBe(a);
    expect(VOICE_MAX).toBe(2);
    expect(voiceLine(s, 'top')).toBeNull();
    s.reports.push({ ...s.reports[s.reports.length - 1] });
    expect(voiceLine(s, 'top')).not.toBeNull();
  });
  it('はじめての 1 位・制覇・上の町に着いた', () => {
    const s = fx('u1_mid');
    const last = s.reports[s.reports.length - 1];
    const one = townVoices(s, { finished: [], report: { ...last, rank: 1 } as Report });
    expect(one.length).toBe(1);
    s.reports.push({ ...last });
    const two = townVoices(s, { finished: [], report: { ...last, rank: 1 } as Report });
    expect(two.length).toBe(0); // 同じ町の 2 回目の 1 位は言わない
    const cl = townVoices(s, { finished: [], report: { ...last, emblem: 1 } as Report });
    expect(cl.length).toBe(1);
    s.reports.push({ ...last });
    expect(arriveVoice(s, true)).toContain('町の声');
    expect(arriveVoice(s, false)).toBeNull();
  });
});
