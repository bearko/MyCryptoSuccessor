// 束 Q（W3A）：制覇までの 3 つの灯・圧勝（2 倍・1.9 倍・発表の有無）・依頼の自動受け・古いセーブ（src/island/p1/goallamps.ts）
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MARKET, MISSIONS, TOP_STREAK } from '../src/island/p1/data';
import { deserializeP1, endMonth, newP1, serializeP1, type P1State } from '../src/island/p1/model';
import { autoAccept, lampItems, lampsOf, landslideOf, missionDot } from '../src/island/p1/goallamps';
import { nextStep } from '../src/island/p1/nextstep';
import type { Move } from '../src/island/p1/planmoves';

const load = (): P1State => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/save-w2c-r1mid.json', import.meta.url), 'utf8')) as Record<string, string>;
  return deserializeP1(raw['mycryptoisland.p1.v2'])!;
};
const rk = (me: number, ...others: number[]) => [...others.map((v) => ({ sales: v, me: false })), { sales: me, me: true }].sort((a, b) => b.sales - a.sales);
/** 締めの売上を、2 位の他社の x 倍にする */
function closeAt(s: P1State, x: number) {
  const r0 = endMonth(JSON.parse(JSON.stringify(s)) as P1State);
  const second = Math.max(...r0.area.filter((a) => !a.me).map((a) => a.sales));
  s.monthSales = { Scissors: Math.round(second * x) } as P1State['monthSales'];
  return endMonth(s);
}

describe('圧勝の判定', () => {
  it('2 倍以上で圧勝・1.9 倍では圧勝ではない・1 位でなければ無い', () => {
    expect(MARKET.landslide).toBe(2);
    expect(landslideOf({ sector: 'c2', tier: 'C' }, rk(200, 100, 50))).toBe(2);
    expect(landslideOf({ sector: 'c2', tier: 'C' }, rk(190, 100, 50))).toBeNull();
    expect(landslideOf({ sector: 'c2', tier: 'C' }, rk(90, 100))).toBeNull();
    // 都（Legendary）には当てない
    expect(landslideOf({ sector: 'l1', tier: 'L' }, rk(1000, 1))).toBeNull();
  });
  it('締めで 2 倍：1 か月目でも「1 位を守る」を満たす。発表がまだなら制覇しない', () => {
    const s = load();
    s.topStreak = 0;
    const r = closeAt(s, 2.05);
    expect(r.rank).toBe(1);
    expect(r.landslide).toBeGreaterThanOrEqual(2);
    expect(s.topStreak).toBe(TOP_STREAK);
    expect(s.cleared).toBe(false);
    const l = lampsOf(s)!;
    expect(l.on).toEqual([true, true, false]);
    expect(l.wait).toBe(true);
    expect(l.landslide).not.toBeNull();
  });
  it('締めで 1.9 倍：1 か月目は 1 / 2 のまま', () => {
    const s = load();
    s.topStreak = 0;
    const r = closeAt(s, 1.9);
    expect(r.rank).toBe(1);
    expect(r.landslide).toBeUndefined();
    expect(s.topStreak).toBe(1);
    expect(lampsOf(s)!.on).toEqual([true, false, false]);
  });
  it('発表が済んでいれば、圧勝の月に制覇', () => {
    const s = load();
    s.topStreak = 0;
    s.presented.push(s.dig!.sector);
    const r = closeAt(s, 2.5);
    expect(r.landslide).toBeGreaterThanOrEqual(2);
    expect(s.cleared).toBe(true);
    expect(lampsOf(s)!.done).toBe(true);
  });
});

describe('3 つの灯と次の一手', () => {
  it('手引きのあいだは出さない', () => {
    const s = newP1(1);
    expect(lampsOf(s)).toBeNull();
  });
  it('発表待ち：次の一手は「あと お題 N つ：荒れ地へ」と灯 3 つ', () => {
    const s = load();
    s.topStreak = TOP_STREAK;
    s.monthPause = false;
    const l = lampsOf(s)!;
    expect(l.wait).toBe(true);
    expect(l.left).toBe(1);
    const nx = nextStep(s, () => []);
    expect(nx?.title).toContain('あと お題 1 つ');
    expect(nx?.items.map((x) => x.st)).toEqual(['done', 'done', 'todo']);
    // 打てる手が無いときは、荒れ地へ寄る（前は企業ランキングを開いた）
    expect(nx?.go).toEqual({ k: 'meet' });
  });
  it('発表待ち：行の題は、する事そのもの（「◯◯を掘る（あと お題 N つ）」）。発表への手が無ければ、別の手へ飛ばさない。計画中は計画の手が先', () => {
    const s = load();
    s.topStreak = TOP_STREAK;
    s.monthPause = false;
    const dig = { id: 'dig', src: 'goal', stage: 'goal', title: '西の荒れ地を掘る', cost: { money: 0, rp: 0, monthly: 0 } } as unknown as Move;
    const shop = { id: 'build:general_store', src: 'jam', stage: 'sell', title: '次のお店を建てる', cost: { money: 3000, rp: 0, monthly: 0 } } as unknown as Move;
    // 月が進んでいるあいだ：「掘る」が行の題になる（押すと、その手）
    const a = nextStep(s, () => [shop, dig])!;
    expect(a.title).toBe('西の荒れ地を掘る（あと お題 1 つ）');
    expect(a.go).toEqual({ k: 'move', move: dig });
    // 発表への手が無いのに、いちばん上の別の手を「荒れ地へ」の題で出さない（前は「あと お題 1 つ：荒れ地へ」を押すとお店を建てる 1 枚が開いた）
    const b = nextStep(s, () => [shop])!;
    expect(b.title).not.toContain('荒れ地へ');
    // 計画中：「掘る」は月が始まってから。計画の手が次の一手で、行の下に知らせる
    s.monthPause = true;
    const c = nextStep(s, () => [dig, shop])!;
    expect(c.title).toBe('次のお店を建てる');
    expect(c.items.map((x) => x.label)).toContain('月が始まったら、荒れ地を掘る（今月の発掘）');
  });
  it('灯の行：1 位を守るの進み', () => {
    const s = load();
    s.topStreak = 1;
    const items = lampItems(lampsOf(s)!);
    expect(items[1].label).toContain(`1 / ${TOP_STREAK}`);
  });
});

describe('依頼の自動受け', () => {
  it('町に着いたとき：その町の依頼から 1 つ受ける（自動化を覚える依頼は選ばない）・3 つまで', () => {
    const s = load();
    s.missions = {};
    const id = autoAccept(s);
    expect(id).not.toBeNull();
    const m = MISSIONS.find((x) => x.id === id)!;
    expect(m.teach).toBeFalsy();
    expect(m.sector === s.sector || !m.sector).toBe(true);
    for (let k = 0; k < 10; k++) autoAccept(s);
    // 同時に受けられる数（進行中）は 3 つまで（受けた時点で済んだ依頼は数えない：今の決まりのまま）
    expect(Object.values(s.missions).filter((x) => x === 'accepted').length).toBe(3);
    expect(autoAccept(s)).toBeNull();
  });
  it('済んだら赤い点（受け取るまで）', () => {
    const s = load();
    s.missions = { first_sale: 'done' };
    expect(missionDot(s)).toBe(true);
    s.missions = { first_sale: 'claimed' };
    expect(missionDot(s)).toBe(false);
  });
  it('手引きのあいだは受けない', () => {
    const s = newP1(1);
    expect(autoAccept(s)).toBeNull();
  });
});

describe('古いセーブ', () => {
  it('圧勝の項目が無い報告・セーブを読める（灯が出る）', () => {
    const s = load();
    expect(s.reports.every((r) => r.landslide === undefined)).toBe(true);
    const back = deserializeP1(serializeP1(s))!;
    expect(lampsOf(back)).not.toBeNull();
  });
});
