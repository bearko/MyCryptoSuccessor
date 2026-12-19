// 束 Q（W3A）：前の町の型で開業（src/island/p1/template.ts）。前の町の形 → 新しい町の手の並び・払えない手は「あとで」・
// 工事が終わったら人と作る物がそろう・打ち手の層のいちばんの案・Uncommon の町（支度金）・古いセーブ
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deserializeP1, myShops, myWorkshop, openGate, serializeP1, step, type P1State } from '../src/island/p1/model';
import { moveTo } from '../src/island/p1/land';
import { autoPick, mainOptions, shapeOf, spotsFor, tplCost, tplDue, tplLater, tplStart, tplSteps } from '../src/island/p1/template';
import { planAll, planReset, runMove } from '../src/island/p1/planmoves';
import { allowedDirs } from '../src/island/p1/model';

const fx = (n: string) => deserializeP1(readFileSync(new URL(`./fixtures/w3a/${n}.json`, import.meta.url), 'utf8'))!;
/** 最初の町を制覇したセーブから、2 つ目の町（ユーホタウン）へ */
function toC2(): P1State {
  const s = fx('c1_clear');
  openGate(s);
  const mgr = s.staff.find((x) => x.task !== 'manager')!.hero;
  expect(moveTo(s, 'c2', mgr)).toBeNull();
  return s;
}

describe('前の町の形', () => {
  it('離れる直前に覚える（作業台・お店・人）', () => {
    const s = toC2();
    const sh = s.flags.tplShape!;
    expect(sh.from).toBe('c1');
    expect(sh.benches.length).toBeGreaterThanOrEqual(1);
    expect(sh.shops).toBeGreaterThanOrEqual(1);
    expect(sh.buyers + sh.haulers + sh.clerks).toBeGreaterThan(0);
    expect(shapeOf(s)).toBeNull(); // 新しい町にはまだ工房が無い
    expect(tplDue(s)).toBe(true);
  });
});

describe('型 → 手の並び', () => {
  it('建てる 2 つ → 作業台 → 職人と作る物（1 台目は主力）→ 素材 → 人 → 棚', () => {
    const s = toC2();
    const p = autoPick(s)!;
    const xs = tplSteps(s, s.flags.tplShape!, p);
    expect(xs[0]).toMatchObject({ k: 'build', id: 'workshop' });
    expect(xs[1].k).toBe('build');
    expect(xs.find((x) => x.k === 'make' && x.slot === 0)).toMatchObject({ x: p.main });
    for (const k of ['worker', 'order', 'buyer', 'hauler', 'clerk'] as const) expect(xs.some((x) => x.k === k)).toBe(true);
  });
  it('置き場所は道に面した所だけ', () => {
    const s = toC2();
    for (const id of ['workshop', 'general_store']) for (const sp of spotsFor(s, id, 3)) expect(allowedDirs(s, id, sp.at[0], sp.at[1])).toContain(sp.at[2]);
  });
  it('払えない手は「あとで」（費用の合計に入れない）', () => {
    const s = toC2();
    const xs = tplSteps(s, s.flags.tplShape!, autoPick(s)!);
    s.money = 6000;
    const c = tplCost(s, xs);
    expect(c.later.length).toBeGreaterThan(0);
    expect(c.total).toBeLessThanOrEqual(6000);
    expect(c.after).toBe(6000 - c.total);
  });
});

describe('まとめて実行', () => {
  it('建てる 2 つはいま、工事が終わったら職人・作る物・店員・運ぶ人・調達係がそろう（手は 1 つ）', () => {
    const s = toC2();
    const r = tplStart(s, s.flags.tplShape!, autoPick(s)!);
    expect(r.ok).toBe(true);
    expect(tplDue(s)).toBe(false);
    for (let d = 0; d < 20; d++) step(s);
    expect(myWorkshop(s)).not.toBeNull();
    expect(myShops(s).length).toBeGreaterThanOrEqual(1);
    expect(s.slots.filter((x) => x.sku && x.worker != null).length).toBeGreaterThanOrEqual(1);
    const tasks = s.staff.map((x) => x.task);
    for (const k of ['buy', 'transport', 'shop', 'craft']) expect(tasks).toContain(k);
    expect(s.money).toBeGreaterThan(0);
  });
  it('お金が足りない手は、払えるようになってから打つ（資金をマイナスにしない）', () => {
    const s = toC2();
    s.money = 9000;
    tplStart(s, s.flags.tplShape!, autoPick(s)!);
    expect(tplLater(s).length + (s.flags.tpl?.q.length ?? 0)).toBeGreaterThan(0);
    for (let d = 0; d < 20; d++) {
      step(s);
      expect(s.money).toBeGreaterThanOrEqual(-1);
    }
  });
});

describe('打ち手の層', () => {
  it('2 つ目の町に着いた月のいちばんの案は「前の町の型で開業」で、runMove で打てる', () => {
    const s = toC2();
    planReset();
    const m = planAll(s)[0];
    expect(m.id).toBe('tpl');
    expect(m.cost.money).toBeGreaterThan(0);
    expect(runMove(s, m).ok).toBe(true);
    planReset();
    expect(planAll(s).some((x) => x.id === 'tpl')).toBe(false);
  });
  it('Uncommon の最初の町（支度金）でも主力を選べる', () => {
    const s = fx('u1_start');
    expect(mainOptions(s).length).toBeGreaterThan(0);
  });
});

describe('古いセーブ', () => {
  it('型の項目が無いセーブを読める（出さない）', () => {
    const s = deserializeP1(serializeP1(fx('u1_start')))!;
    expect(s.flags.tplShape).toBeUndefined();
    expect(tplDue(s)).toBe(false);
  });
});
