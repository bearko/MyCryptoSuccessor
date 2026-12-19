// 束 Q（W2C）：小さな提案は部長が実行する（src/island/p1/headrun.ts）。上げる条件 3 つ・実行の条件・「やっておきました」・古いセーブ
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deserializeP1, step, type P1State } from '../src/island/p1/model';
import { cardsOf, enqueue, type Draft } from '../src/island/p1/card';
import { deptBudget, restOf } from '../src/island/p1/budget';
import { didLine, didLines, headCall, HEADRUN, splitDrafts } from '../src/island/p1/headrun';

const load = (): P1State => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/save-w2c-r1mid.json', import.meta.url), 'utf8')) as Record<string, string>;
  return deserializeP1(raw['mycryptoisland.p1.v2'])!;
};
/** 物流の部長が受け持つ、作業台に人を置く小さな提案（費用 cost・毎月 monthly） */
const draft = (s: P1State, cost: number, o: Partial<Draft> = {}): Draft => {
  const hero = s.staff.find((x) => x.task == null)?.hero ?? s.staff[0].hero;
  return {
    src: 'crafter',
    kind: 'craft',
    hero,
    q: 0.8,
    dept: 'logistics',
    issue: { k: 'craft', n: 10 },
    choices: [
      { act: { k: 'do', a: { k: 'assign', hero, task: 'craft', target: 0 } }, cost, est: 1000, rec: true },
      { act: { k: 'skip' }, cost: 0 },
    ],
    pri: 40,
    ...o,
  };
};

describe('部長が実行する条件', () => {
  it('資金の 1% 未満・予算の内・部長がいる → 実行する', () => {
    const s = load();
    const c = headCall(s, draft(s, 1000));
    expect(c?.run).toBe(true);
    if (c?.run) expect(c.dept).toBe('logistics');
  });
  it('資金の 1% 以上は社長へ（big）', () => {
    const s = load();
    expect(headCall(s, draft(s, Math.ceil(s.money * HEADRUN.share)))).toEqual({ run: false, why: 'big' });
  });
  it('部門の予算を超えると社長へ（budget）', () => {
    const s = load();
    deptBudget(s, 'logistics').used = 1e12;
    expect(restOf(s, 'logistics')).toBe(0);
    expect(headCall(s, draft(s, 1000))).toEqual({ run: false, why: 'budget' });
  });
  it('2 人の部長の意見が割れると社長へ（split）', () => {
    const s = load();
    const a = draft(s, 1000, { dept: 'logistics' });
    const hero = a.choices[0].act.k === 'do' && a.choices[0].act.a.k === 'assign' ? a.choices[0].act.a.hero : 0;
    const b = draft(s, 1000, { src: 'idle', dept: 'marketing', issue: { k: 'idle', what: 'assign', stage: 'craft' }, choices: [{ act: { k: 'do', a: { k: 'assign', hero, task: 'shop', target: 0 } }, cost: 0, rec: true }] });
    const sp = splitDrafts([a, b]);
    expect(sp.has(a) && sp.has(b)).toBe(true);
    expect(headCall(s, a, true)).toEqual({ run: false, why: 'split' });
    // 打ち合わない手（別の人・別の種類）は割れない
    const c = draft(s, 1000, { src: 'idle', dept: 'marketing', issue: { k: 'idle', what: 'ad', stage: 'craft' }, choices: [{ act: { k: 'do', a: { k: 'ad', id: 'flyer' } }, cost: 0, rec: true }] });
    expect(splitDrafts([a, c]).size).toBe(0);
  });
  it('部長がいない部門・設定「自分で決める」・Rare より前は今のまま（null）', () => {
    const s = load();
    expect(headCall(s, draft(s, 1000, { dept: 'legal' }))).toBeNull();
    s.flags.selfDecide = true;
    expect(headCall(s, draft(s, 1000))).toBeNull();
    s.flags.selfDecide = false;
    s.tier = 'U';
    s.land = undefined;
    expect(headCall(s, draft(s, 1000))).toBeNull();
  });
});

describe('実行と「やっておきました」', () => {
  it('小さな提案はカードにならず、予算から払い、月次報告の行になる', () => {
    const s = load();
    const used0 = deptBudget(s, 'logistics').used;
    const rep = { made: 0, pop: 0, boxed: 0, auto: [] as NonNullable<Parameters<typeof enqueue>[2]>['auto'] };
    const n0 = cardsOf(s).inbox.length;
    const card = enqueue(s, draft(s, 1200), rep);
    expect(card).toBeNull();
    expect(cardsOf(s).inbox.length).toBe(n0);
    expect(rep.auto[0]?.by).toBe('head');
    expect(deptBudget(s, 'logistics').used).toBe(used0 + 1200);
    const lines = didLines(s, { cards: rep });
    expect(lines.length).toBe(1);
    expect(lines[0]).toMatch(/作業台が止まりかけていたので/);
    expect(didLine(s, rep.auto[0]).length).toBeLessThanOrEqual(80);
  });
  it('引き換えのある提案はカードになり、上がった理由が付く', () => {
    const s = load();
    const c = enqueue(s, draft(s, Math.ceil(s.money * 0.02)));
    expect(c?.up).toBe('big');
  });
  it('Rare の定常の月：4 か月で月の頭のカードは平均 1 枚以下・資金はマイナスにならない', () => {
    const s = load();
    let pops = 0;
    let months = 0;
    let head = 0;
    for (let d = 0; d < 400 && months < 4; d++) {
      s.monthPause = false;
      const before = new Set(cardsOf(s).inbox.map((c) => c.id));
      const r = step(s);
      expect(s.money).toBeGreaterThan(0);
      if (r.report) {
        months++;
        pops += cardsOf(s).inbox.filter((c) => !before.has(c.id) && c.pop).length;
        head += (r.report.cards?.auto ?? []).filter((x) => x.by === 'head').length;
        for (const c of cardsOf(s).inbox) c.seen = true;
      }
    }
    expect(months).toBe(4);
    expect(pops / months).toBeLessThanOrEqual(1);
    expect(head).toBeGreaterThan(0);
  }, 120000);
  it('古いセーブ（新しい項目なし）を読める', () => {
    const s = load();
    expect(s.flags.selfDecide).toBeUndefined();
    expect(cardsOf(s).stat.head).toBeUndefined();
  });
});
