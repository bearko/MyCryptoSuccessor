// 束 Q（W3C）：最初の町の「はじめての手」（src/island/p1/firsts.ts）。頃合い・使っていれば出さない・1 か月に 1 つ・止まりを直す手より前に出さない・自動プレイは外して読む
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { deserializeP1, type P1State } from '../src/island/p1/model';
import { firstDue, firstMove } from '../src/island/p1/firsts';
import { planAll, planReset, planStage } from '../src/island/p1/planmoves';
import { TALK_MAX, talkLen } from '../src/island/p1/mine';

/** 最初の町・1 か月目の終わり（手引きのあと）。m か月目にする（報告を写して増やす）・順位 */
function town(m: number, ranks: number[] = []): P1State {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/save-r3-month1-end.json', import.meta.url), 'utf8')) as Record<string, string>;
  const s = deserializeP1(raw['mycryptoisland.p1.v2'])!;
  s.tut = 99;
  const r0 = s.reports[s.reports.length - 1];
  s.reports = Array.from({ length: m - 1 }, (_, k) => ({ ...r0, month: k + 1, rank: ranks[k] ?? 5 }));
  s.ads = {};
  s.flags.data = false;
  planReset();
  return s;
}

describe('頃合い', () => {
  it('2 か月目は無し → 3〜6 か月目は ④ 販売が細い月に宣伝 → 4〜5 か月目は 2 軒目', () => {
    expect(firstDue(town(2))).toBeNull();
    for (const m of [3, 4, 5, 6]) {
      const s = town(m);
      const sell = planStage(s) === 'sell';
      expect(firstDue(s), `${m}`).toBe(sell ? 'ad' : m === 4 || m === 5 ? 'shop2' : null);
    }
    const s = town(7);
    s.ads = { flyer: 0 };
    expect(firstDue(s)).toBeNull();
  });
  it('宣伝を打っていれば、4 か月目は 2 軒目（1 か月に 1 つ）', () => {
    const s = town(4);
    s.ads = { flyer: 0 };
    expect(firstDue(s)).toBe('shop2');
  });
  it('はじめて 1 位を取った報告の次の月に市場調査（市場データを開いたことがあれば出さない）', () => {
    const s = town(7, [5, 4, 3, 2, 1]);
    s.ads = { flyer: 0 };
    expect(firstDue(s)).toBe('data');
    s.flags.data = true;
    expect(firstDue(s)).toBeNull();
  });
  it('2 つ目の町・9 か月目からは出さない', () => {
    expect(firstDue(town(9))).toBeNull();
    const s = town(3);
    s.sector = 'c2';
    expect(firstDue(s)).toBeNull();
  });
});

describe('打ち手の並び', () => {
  it('「はじめて」の札・説明は 1 枚（60 字・文 2 つまで）。止まりを直す手より前に出さない', () => {
    for (const m of [3, 5]) {
      const s = town(m);
      if (!firstMove(s)) s.ads = {};
      if (!firstMove(s)) continue;
      const mv = firstMove(s)!;
      expect(mv.title.startsWith('はじめて')).toBe(true);
      expect(talkLen(mv.why)).toBeLessThanOrEqual(TALK_MAX);
      expect(mv.why.split(/[。！？]/).filter((x) => x.trim()).length).toBeLessThanOrEqual(2);
      const all = planAll(s);
      const k = all.findIndex((x) => x.src === 'first');
      expect(k).toBeGreaterThanOrEqual(0);
      expect(all.filter((x) => x.src === 'first').length).toBe(1);
      const lastStall = all.map((x) => x.src).lastIndexOf('stall');
      const firstUnblocked = all.filter((x) => x.src === 'stall' && !x.block && !x.thin).length;
      if (firstUnblocked) expect(k).toBeGreaterThan(all.findIndex((x) => x.src === 'stall'));
      expect(lastStall === -1 || all[k].block || all[k].thin || k > lastStall || all[lastStall].block || all[lastStall].thin).toBe(true);
    }
  });
});
