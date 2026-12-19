// 束 Q（W3C）：Rare の解放を 3 回に分ける（src/island/p1/unlock.ts）。新しい会社・古いセーブ・席の数・予算と会議と方針の開く時期
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { newP1, deserializeP1, type P1State } from '../src/island/p1/model';
import { rareStep, rareArrive, rareQDay, rareAllDay, seatWait, rareNews, rareSeen, rareRecDepts, budgetWaitText, RARE_SEATS } from '../src/island/p1/unlock';
import { budgetOpen } from '../src/island/p1/budget';
import { headLeft, setHead } from '../src/island/p1/deleg';
import { presDue, slotGrants, slotPending } from '../src/island/p1/policy';
import { headRunOn } from '../src/island/p1/headrun';
import { menuDepts } from '../src/island/p1/dept';
import { deptTalkNext, freeUi } from '../src/island/p1/mine';
import { unlockCard } from '../src/island/p1/unlockui';
import { TALK_MAX, talkLen } from '../src/island/p1/mine';
import { rankLockText } from '../src/island/p1/stage';

/** Uncommon まで来た会社が、はじめて Rare の町 r1 に出店した日（land.ts の進出と同じ書き方） */
function arrived(day = 700): P1State {
  const s = newP1(7, 'R', 'r1');
  s.tut = 99;
  s.open = 0;
  s.day = day;
  s.land = { mine: ['c1', 'c2', 'c3', 'u1', 'u2'], cur: 'r1', recs: {} } as unknown as P1State['land'];
  s.land!.mine.push('r1');
  rareArrive(s, 'r1');
  return s;
}
/** 部長にできる人を n 人足す */
function staffUp(s: P1State, n: number) {
  for (let i = 0; i < n; i++) s.staff.push({ ...s.staff[0], hero: 90000 + i, task: null, target: null, heads: undefined } as P1State['staff'][number]);
}

describe('段の判定', () => {
  it('はじめての Rare の町に着いた日を残し、段 1 → 最初の四半期の締め（1 か月より後）で段 2 → 6 か月で段 3', () => {
    const s = arrived(700);
    expect(s.flags.rare?.at).toBe(700);
    expect(rareStep(s)).toBe(1);
    const q = rareQDay(700);
    expect(q % 90).toBe(0);
    expect(q).toBeGreaterThanOrEqual(730);
    s.day = q - 1;
    expect(rareStep(s)).toBe(1);
    s.day = q;
    expect(rareStep(s)).toBe(2);
    s.day = rareAllDay(700);
    expect(rareStep(s)).toBe(3);
  });
  it('Rare の町を 1 つ制覇すると、6 か月を待たずに段 3', () => {
    const s = arrived(700);
    s.day = rareQDay(700);
    s.cleared = true;
    expect(rareStep(s)).toBe(3);
  });
  it('古いセーブ（記録なしで Rare 以上）・Epic 以上は全部開いた状態。Rare より前は 0', () => {
    expect(rareStep(newP1(1))).toBe(0);
    const r = newP1(7, 'R', 'r1');
    expect(rareStep(r)).toBe(3);
    const e = arrived(700);
    e.land!.mine.push('e1');
    expect(rareStep(e)).toBe(3);
    for (const n of [new URL('./fixtures/save-w2c-r1mid.json', import.meta.url).pathname, ...['r1_mid', 'e1_mid', 'e_clear'].map((x) => `/mnt/user-data/outputs/succ-q/saves/v1/${x}.json`)]) {
      const f = n;
      let raw = '';
      try {
        raw = readFileSync(f, 'utf8');
      } catch {
        continue;
      }
      const o = JSON.parse(raw) as Record<string, unknown>;
      const x = deserializeP1(typeof o['mycryptoisland.p1.v2'] === 'string' ? (o['mycryptoisland.p1.v2'] as string) : raw)!;
      expect(rareStep(x), n).toBe(3);
      expect(budgetOpen(x), n).toBe(true);
    }
  });
  it('2 つ目の Rare の町・Epic からの記録は書かない', () => {
    const s = newP1(7, 'R', 'r2');
    s.land = { mine: ['r1', 'r2'], cur: 'r2', recs: {} } as unknown as P1State['land'];
    rareArrive(s, 'r2');
    expect(s.flags.rare).toBeUndefined();
  });
});

describe('開く物', () => {
  it('段 1：部長の席は 3 つまで・提案は届く・予算と部長の実行と経営会議と発表会と Rare の方針の枠はまだ', () => {
    const s = arrived(700);
    staffUp(s, 8);
    expect(budgetOpen(s)).toBe(false);
    expect(headRunOn(s)).toBe(false);
    expect(presDue(s, { q: 9 })).toBe(false);
    expect(slotGrants(s)).not.toContain('R');
    const ds = menuDepts(s).filter((d) => d !== 'strategy');
    let k = 0;
    for (const d of ds) {
      if (k >= RARE_SEATS[1]) break;
      expect(headLeft(s, d)).toBe(0);
      expect(setHead(s, d, s.staff[1 + k].hero)).toBeNull();
      k++;
    }
    const rest = ds.filter((d) => !s.staff.some((x) => x.heads?.includes(d)));
    expect(headLeft(s, rest[0])).toBe('q');
    expect(seatWait(s, rest[0])).toBe('q');
    expect(setHead(s, rest[0], s.staff[6].hero)).toBe('locked');
    // 部長のいる部門は入れ替えできる
    expect(seatWait(s, ds[0])).toBe(0);
    expect(rankLockText('q')).toContain('次の四半期');
    expect(budgetWaitText(s)).toContain('次の四半期');
  });
  it('段 2：予算・経営会議・席 6。方針はまだ（席が埋まれば「制覇すると」）', () => {
    const s = arrived(700);
    staffUp(s, 10);
    s.day = rareQDay(700);
    expect(budgetOpen(s)).toBe(true);
    expect(presDue(s, { q: 9 })).toBe(false);
    const ds = menuDepts(s).filter((d) => d !== 'strategy');
    for (let k = 0; k < RARE_SEATS[2]; k++) expect(setHead(s, ds[k], s.staff[1 + k].hero)).toBeNull();
    expect(headLeft(s, ds[RARE_SEATS[2]])).toBe('win');
  });
  it('段 3：全部の席・発表会・Rare の方針の枠', () => {
    const s = arrived(700);
    s.day = rareAllDay(700);
    expect(budgetOpen(s)).toBe(true);
    expect(presDue(s, { q: 9 })).toBe(true);
    expect(slotGrants(s)).toContain('R');
    expect(slotPending(s)).toBeGreaterThan(0);
    for (const d of menuDepts(s).filter((d) => d !== 'strategy')) expect(headLeft(s, d)).toBe(0);
  });
});

describe('知らせ方', () => {
  it('段ごとに 1 回（見たら出さない）。札の言葉は 60 字・2 文まで', () => {
    const s = arrived(700);
    expect(rareNews(s)).toBe(1);
    rareSeen(s, 1);
    expect(rareNews(s)).toBe(0);
    s.day = rareQDay(700);
    expect(rareNews(s)).toBe(2);
    for (const k of [1, 2, 3] as const) {
      const c = unlockCard(s, k)!;
      expect(talkLen(c.say)).toBeLessThanOrEqual(TALK_MAX);
      expect(c.say.split(/[。！？]/).filter((x) => x.trim()).length).toBeLessThanOrEqual(2);
    }
    expect(rareNews(newP1(7, 'R', 'r1'))).toBe(0);
  });
  it('おすすめの 3 部門は、部長のいない部門から', () => {
    const s = arrived(700);
    const xs = rareRecDepts(s, menuDepts(s));
    expect(xs.length).toBe(3);
    expect(xs).not.toContain('strategy');
  });
  it('着いた月は営業の紹介と予算の会話を出さない（解放の札が言う）', () => {
    const s = arrived(700);
    s.area = s.area ?? ({} as P1State['area']);
    s.flags.depts = [...(s.flags.depts ?? []), 'sales'];
    s.flags.footTalk = true;
    s.flags.legalTalk = true;
    expect(deptTalkNext(s, freeUi(), { intro: false, reset: false })).not.toBe('sales');
    s.day = 731;
    s.flags.salesTalk = true;
    s.day = rareQDay(700);
    expect(deptTalkNext(s, freeUi(), { intro: false, reset: false })).not.toBe('budget');
  });
});
