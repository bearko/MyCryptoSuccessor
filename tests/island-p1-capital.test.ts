/**
 * 束 Q・W4C：Legendary の都「ヤマピーキングダム」と 3 幕の総力戦（src/island/p1/capital.ts・docs/ISLAND_PHASE1.md「Legendary の都」）。
 * 都に入る（仕切り直しなし）・都の発掘（お題 4 つのうち 2 つで発表）・1 幕（旗艦店と援軍）・2 幕（部長が解く・社長の手）・
 * 3 幕（王者の手とカードの相性・2 勝で制覇の条件・2 敗でやり直し）・制覇（flags.landLegend）・古いセーブ。
 */
import { describe, expect, it } from 'vitest';
import { CAPITAL, DIG_BALANCE, DIG_SITES, DIG_TOPIC_NEED, FLAGSHIP, MARKET_SERIES, POLICY_OF, SECTORS, SECTOR_CHIEF, TABLETS, relicSells, rivalsOf, type DeptId } from '../src/island/p1/data';
import { moveTo } from '../src/island/p1/land';
import { rankUpTier } from '../src/island/p1/reset';
import { setHead } from '../src/island/p1/deleg';
import {
  CAPITAL_ID,
  MOVES,
  aidPerMonth,
  aidTowns,
  bestCard,
  capitalCleared,
  finaleOwed,
  capitalDay,
  capitalHeadMet,
  capitalMet,
  capitalMonth,
  capitalPull,
  cheerOf,
  duelLast,
  duelMul,
  fitOf,
  flagshipOf,
  headDays,
  playCard,
  tasksDone,
  type MoveId,
} from '../src/island/p1/capital';
import { allowedDirs, build, canBuild, deserializeP1, endMonth, newP1, openGate, present, presentLock, serializeP1, step, type P1State, type PBuilding } from '../src/island/p1/model';

const L1 = SECTORS.find((x) => x.id === 'l1')!;

function lot(s: P1State, id: string, skip = 0): [number, number, 'rd' | 'ld' | 'lu' | 'ru'] {
  let n = 0;
  for (let j = 0; j < s.n; j++)
    for (let i = 0; i < s.n; i++) {
      const d = allowedDirs(s, id, i, j);
      if (d.length && n++ >= skip) return [i, j, d[0]];
    }
  throw new Error('no lot');
}
function put(s: P1State, id: string, skip = 0): PBuilding {
  const b = build(s, id, ...lot(s, id, skip));
  if (typeof b === 'string') throw new Error(b);
  b.left = 1;
  step(s);
  return b;
}
/** 手の空いた人を 1 人足す（セクター長・部長に） */
let nextHero = 99100;
function spare(s: P1State): number {
  const st = { ...s.staff[0], hero: nextHero++, task: null, target: null, heads: undefined };
  s.staff.push(st);
  return st.hero;
}
/** Epic の町（e1）まで出店した会社（依頼状 L つき）。そこから都へ */
function epicCo(): P1State {
  const s = newP1(9);
  s.tut = 99;
  s.money = 1e7;
  s.flags.digMeet = 'done';
  s.flags.hq = true;
  openGate(s);
  put(s, 'workshop');
  put(s, 'general_store', 3);
  s.presented = ['c1', 'c2', 'u1', 'u2', 'r1', 'r2', 'e1', 'e2'];
  s.letters = ['U', 'R', 'E', 'L'];
  s.storeName = 'クマ商会';
  expect(moveTo(s, 'u1', 10001)).toBeNull();
  s.money = 5e6;
  put(s, 'workshop');
  expect(moveTo(s, 'r1', 10002)).toBeNull();
  s.money = 5e6;
  put(s, 'workshop');
  expect(moveTo(s, 'e1', 10003)).toBeNull();
  s.money = 8e6;
  put(s, 'workshop');
  put(s, 'general_store', 3);
  return s;
}
let capSave: string | null = null;
/** 都に着いた直後（1 回だけ作って写す） */
function inCap(): P1State {
  if (!capSave) {
    const s = epicCo();
    expect(moveTo(s, 'l1', spare(s))).toBeNull();
    capSave = serializeP1(s);
  }
  return deserializeP1(capSave)!;
}

describe('1. 都を開く・入る', () => {
  it('l1 は他社 4 社（老舗。名前も id も重ならない）・案内 3 枚・入国料 0。災害と徴収は無い', () => {
    expect(L1.profile.rivals).toHaveLength(4);
    expect(L1.profile.intro).toHaveLength(3);
    expect(L1.fee).toBe(0);
    // 仕上がったので準備中ではない（古いセーブで依頼状 'L' を持っていれば、そのまま入れる）
    expect([L1.soon, L1.cloud]).toEqual([undefined, undefined]);
    expect(rivalsOf('l1').map((r) => r.id)).toEqual(['gansoya', 'outo', 'norenkai', 'goyotashi']);
    const s = epicCo();
    expect(rankUpTier(s, 'l1')).toBeNull();
    const money = s.money;
    const skills = s.skills.length;
    const hero = spare(s);
    const resets = s.resets?.length ?? 0;
    expect(moveTo(s, 'l1', hero)).toBeNull();
    // 仕切り直しなし：資金・パネルはそのまま・災害の記録は増えない
    expect(s.money).toBe(money);
    expect(s.skills.length).toBe(skills);
    expect(s.resets?.length ?? 0).toBe(resets);
    expect(s.tier).toBe('L');
    expect(s.capital?.act).toBe(1);
    // 都の長（ワシントンの影）の教えを 1 つ（教えの束の口 lessonGrant(s, 'capital', …)）
    expect(s.lessons?.ms?.capital).toBeTruthy();
    // 古い写し（Epic の町の建物）は廃墟にならない
    expect((s.land!.recs.e1.snap!.buildings as PBuilding[]).some((b) => b.owner === 'me')).toBe(true);
  });

  it('都の発掘：お題 4 つ・お題以外 10・石板 2 枚・町の長。お題は 4 つのうち 2 つで発表できる', () => {
    const d = DIG_SITES.l1;
    expect([d.topics.length, d.finds.length]).toEqual([4, 10]);
    expect(DIG_TOPIC_NEED.l1).toBe(2);
    expect(TABLETS.filter((x) => x.sector === 'l1').map((x) => x.id)).toEqual(['tab_l1a', 'tab_l1b']);
    expect(SECTOR_CHIEF.l1).toBe(15004);
    expect(POLICY_OF.succession.open).toEqual({ k: 'tablet', ids: ['tab_l1a', 'tab_l1b'] });
    // 都の町では Epic の町と同じ物が売れる（復刻品・骨董）
    expect(MARKET_SERIES.L.soon).toBeUndefined();
    expect(MARKET_SERIES.L.relics).toEqual(MARKET_SERIES.E.relics);
    expect(relicSells(undefined, 'L')).toBe(true);
    const s = inCap();
    expect(s.dig?.sites).toHaveLength(4);
    expect(presentLock(s)).toBe('not-yet');
    s.dig!.topics = d.topics.slice(0, 2);
    expect(presentLock(s)).toBeNull();
    expect(DIG_BALANCE.permitFee.L).toBeGreaterThan(0);
  });
});

/** 旗艦店を建てて開くまで日を進め、最初の援軍が届くまで */
function act1(s: P1State): PBuilding {
  put(s, 'workshop');
  expect(canBuild(s, FLAGSHIP)).toBeNull();
  const f = build(s, FLAGSHIP, ...lot(s, FLAGSHIP, 40));
  if (typeof f === 'string') throw new Error(f);
  // 旗艦店は 1 つだけ
  expect(canBuild(s, FLAGSHIP)).toBe('limit');
  for (let k = 0; k < 60 && s.capital!.act === 1; k++) step(s);
  return f;
}

describe('2. 1 幕：旗艦店と援軍', () => {
  it('旗艦店は都でだけ建てられる', () => {
    const s = newP1(3, 'E', 'e1');
    s.money = 1e7;
    expect(canBuild(s, FLAGSHIP)).toBe('locked');
  });
  it('援軍：復興した町（被災していない Epic の町）が送る・届くと 2 幕へ', () => {
    const s = inCap();
    // Common〜Rare の町は Epic への災害で廃墟のまま → 来ない。Epic の町 e1 は来る
    expect(aidTowns(s).map((x) => x.id)).toEqual(['e1']);
    expect(aidPerMonth(s)).toBe(CAPITAL.aid.per.E * 20);
    act1(s);
    expect(flagshipOf(s)?.left).toBe(0);
    expect(s.capital!.aidGot).toBeGreaterThan(0);
    expect(s.capital!.act).toBe(2);
  });
});

describe('3. 2 幕：都の課題', () => {
  it('部長を置いた部門は、部長が自分で解く（出来の高い人ほど速い）。置いていない部門は社長の手で', () => {
    expect(headDays(0.97)).toBe(CAPITAL.headDays[0]);
    expect(headDays(0.7)).toBe(CAPITAL.headDays[1]);
    const s = inCap();
    act1(s);
    const c = s.capital!;
    const day0 = s.day;
    // 部長 1 人（物流）
    expect(setHead(s, 'logistics', spare(s))).toBeNull();
    // 社長の手：人を 2 人雇ったことにする
    spare(s);
    spare(s);
    capitalDay(s);
    expect(c.tasks.hr?.by).toBe('self');
    expect(c.tasks.logistics?.due).toBeGreaterThan(s.day);
    while (s.day < c.tasks.logistics!.due! + 1) step(s);
    expect(c.tasks.logistics?.by).toBe('head');
    expect(c.tasks.logistics!.done! - day0).toBeLessThanOrEqual(CAPITAL.headDays[1] + 2);
  });
  it('束 Q（W2C）：部長が自分で実行した手で条件を満たした課題は、部長が解いたことになる。社長が自分で満たせば社長の手', () => {
    const run = (byHead: boolean) => {
      const s = inCap();
      act1(s);
      const c = s.capital!;
      expect(setHead(s, 'logistics', spare(s))).toBeNull();
      capitalDay(s);
      const before = capitalMet(s);
      expect(before).not.toContain('logistics');
      const b = build(s, 'warehouse', ...lot(s, 'warehouse', 12));
      if (typeof b === 'string') throw new Error(b);
      if (byHead) capitalHeadMet(s, before);
      expect(!!c.tasks.logistics?.headMet).toBe(byHead);
      const out = capitalDay(s);
      expect(c.tasks.logistics?.done).toBe(s.day);
      expect(c.tasks.logistics?.headMet).toBeUndefined();
      return { by: c.tasks.logistics?.by, heads: out?.heads ?? [], self: out?.self ?? [] };
    };
    expect(run(true)).toEqual({ by: 'head', heads: ['logistics'], self: [] });
    expect(run(false)).toEqual({ by: 'self', heads: [], self: ['logistics'] });
    // 都の 2 幕でなければ、何も数えない
    expect(capitalMet(inCap())).toEqual([]);
  });
  it('任せた人は速い：7 部門に部長を置くと、社長が何もしなくても 2 幕が headDays の上限までに済む。置かないと済まない', () => {
    const run = (heads: boolean) => {
      const s = inCap();
      act1(s);
      if (heads) for (const d of ['marketing', 'logistics', 'sales', 'support', 'systems', 'rnd', 'hr'] as DeptId[]) expect(setHead(s, d, spare(s))).toBeNull();
      const day0 = s.day;
      // 社長は何もしない（課題は部長だけが解く）：日の進みだけ
      while (s.day < day0 + CAPITAL.headDays[1] + 1) {
        s.day++;
        capitalDay(s);
      }
      return tasksDone(s.capital!);
    };
    expect(run(true)).toBeGreaterThanOrEqual(CAPITAL.tasks);
    expect(run(false)).toBeLessThan(CAPITAL.tasks);
  });
  it('7 つ済むと、次の締めで 3 幕へ', () => {
    const s = inCap();
    act1(s);
    const c = s.capital!;
    for (const d of ['marketing', 'logistics', 'sales', 'support', 'systems', 'rnd', 'hr'] as DeptId[]) c.tasks[d] = { done: s.day, by: 'self' };
    expect(tasksDone(c)).toBe(7);
    capitalMonth(s, { revenue: 0, area: [] });
    expect(c.act).toBe(3);
    expect(c.duel?.round).toBe(1);
  });
});

describe('4. 3 幕：王者との 3 か月', () => {
  it('相性の表：どの手にも、はじめから持っている全社方針のうち効くカードがある', () => {
    for (const m of Object.keys(MOVES) as MoveId[]) {
      const good = ['balance', 'profit', 'growth', 'brand', 'people', 'customer', 'research'].filter((c) => fitOf(m, c) === 'good');
      expect(good.length, m).toBeGreaterThan(0);
    }
    expect(fitOf('ads', 'brand')).toBe('good');
    expect(fitOf('ads', 'research')).toBe('bad');
    expect(fitOf('sale', 'balance')).toBe('normal');
  });
  it('カードの相性がその月の都の売り場の強さに掛かる。2 勝で制覇の条件、発表で都を制覇', () => {
    const s = inCap();
    act1(s);
    const c = s.capital!;
    c.act = 3;
    capitalMonth(s, { revenue: 0, area: [] }); // 何もしない（3 幕は duel が要る）
    c.act = 2;
    for (const d of ['marketing', 'logistics', 'sales', 'support', 'systems', 'rnd', 'hr'] as DeptId[]) c.tasks[d] = { done: s.day, by: 'self' };
    capitalMonth(s, { revenue: 0, area: [] });
    const d = c.duel!;
    const base = capitalPull(s);
    expect(duelMul(s)).toEqual({ fit: CAPITAL.duel.fit.none, cheer: 1, mul: 1 });
    const card = bestCard(s, d.move)!;
    expect(playCard(s, card)).toBeNull();
    // 束 Q（所見 W5Q1-09）：相性は売り場の強さ（需要）ではなく、その月の数え（都の売上 × 相性 × 声援）に掛かる。品が足りない月でも同じだけ効く
    expect(capitalPull(s)).toBe(base);
    const fit = CAPITAL.duel.fit[fitOf(d.move, card)];
    expect(fit).toBe(CAPITAL.duel.fit.good);
    expect(duelMul(s).mul).toBeCloseTo(fit, 5);
    expect(playCard(s, 'nope')).toBe('hand');
    const champ = rivalsOf('l1').find((r) => r.id === d.champ)!.name;
    // 売上 90 は王者 100 に届かないが、効くカード（×1.15）で 103.5 と数えて 1 勝
    const log = capitalMonth(s, { revenue: 90, area: [{ name: champ, sales: 100, me: false }] })!;
    expect(log).toMatchObject({ sales: 90, mine: Math.round(90 * fit), champ: 100, win: true, cheer: 1 });
    expect(duelLast(s)).toMatchObject({ mine: Math.round(90 * fit), gap: 0 });
    expect(d.wins).toBe(1);
    expect(d.round).toBe(2);
    capitalMonth(s, { revenue: 200, area: [{ name: champ, sales: 100, me: false }] });
    expect(c.won).toBe(true);
    // 発表（お題 2 つ）で、その場で都を制覇
    s.dig!.topics = DIG_SITES.l1.topics.slice(0, 2);
    const r = present(s);
    expect(typeof r === 'object' && r.conquered).toBe(true);
    expect(s.flags.landLegend).toBe(true);
    expect(capitalCleared(s)).toBe(true);
    expect(c.act).toBe(4);
    // 束 Q（W5Q3）：お祝いを出したあと、終章が始まる前に閉じて読み直したら、終章を始め直す（始まっていれば始め直さない）
    expect(finaleOwed(s)).toBe(false);
    c.cheered = true;
    const back = deserializeP1(serializeP1(s))!;
    expect(finaleOwed(back)).toBe(true);
    back.finale = { part: 0 } as NonNullable<P1State['finale']>;
    expect(finaleOwed(back)).toBe(false);
  });
  it('2 敗したら、次の月からもう 3 か月（援軍が増える。行き止まりなし）', () => {
    const s = inCap();
    act1(s);
    const c = s.capital!;
    for (const d of ['marketing', 'logistics', 'sales', 'support', 'systems', 'rnd', 'hr'] as DeptId[]) c.tasks[d] = { done: s.day, by: 'self' };
    capitalMonth(s, { revenue: 0, area: [] });
    const aid0 = aidPerMonth(s);
    const champ = () => rivalsOf('l1').find((r) => r.id === c.duel!.champ)!.name;
    capitalMonth(s, { revenue: 50, area: [{ name: champ(), sales: 100, me: false }] });
    capitalMonth(s, { revenue: 50, area: [{ name: champ(), sales: 100, me: false }] });
    expect(c.retries).toBe(1);
    expect(c.duel!.round).toBe(1);
    expect([c.duel!.wins, c.duel!.losses]).toEqual([0, 0]);
    expect(aidPerMonth(s)).toBeGreaterThan(aid0);
    expect(c.won).toBeFalsy();
  });
  it('やり直すたびに、都の声援が大きくなる（数えに掛かる・上限つき）。王者の半分の売上でも、カードを出し続ければ 3 回目のやり直しで届く', () => {
    const s = inCap();
    act1(s);
    const c = s.capital!;
    for (const d of ['marketing', 'logistics', 'sales', 'support', 'systems', 'rnd', 'hr'] as DeptId[]) c.tasks[d] = { done: s.day, by: 'self' };
    capitalMonth(s, { revenue: 0, area: [] });
    expect(cheerOf(c)).toBe(1);
    const champ = () => rivalsOf('l1').find((r) => r.id === c.duel!.champ)!.name;
    // 王者の素の売上 100 に、手の上乗せ（やり直すたびに弱まる）を足した数と比べる。自社は 50 のまま（品が足りず、売上が増えない会社）
    const month = () => {
      playCard(s, bestCard(s, c.duel!.move)!);
      const d = c.duel!;
      const pow = MOVES[d.move].pow * Math.max(0, 1 - CAPITAL.duel.tire * (c.retries ?? 0));
      return capitalMonth(s, { revenue: 50, area: [{ name: champ(), sales: 100 * (1 + pow), me: false }] })!;
    };
    let months = 0;
    while (!c.won && months < 24) {
      month();
      months++;
    }
    expect(c.won).toBe(true);
    expect(c.retries).toBeLessThanOrEqual(3);
    expect(months).toBeLessThanOrEqual(9);
    expect(cheerOf({ retries: 99 })).toBe(1 + CAPITAL.duel.cheerCap);
    // 記録に、数える前の売上と声援が残る（札の「先月の結果」に出す）
    const last = c.duel!.log[c.duel!.log.length - 1];
    expect(last.sales).toBe(50);
    expect(last.cheer).toBeGreaterThan(1);
    expect(last.mine).toBe(Math.round(50 * CAPITAL.duel.fit.good * last.cheer!));
  });
  it('月の締め（endMonth）でも 3 幕が進み、2 勝 ＋ 発表済みなら制覇', () => {
    const s = inCap();
    act1(s);
    const c = s.capital!;
    s.presented.push(CAPITAL_ID);
    c.won = true;
    c.act = 3;
    s.open ??= s.day;
    endMonth(s);
    expect(s.cleared).toBe(true);
    expect(s.flags.landLegend).toBe(true);
  });
});

describe('5. セーブ', () => {
  it('都の総力戦の状態はセーブに残り、無い古いセーブもそのまま読める', () => {
    const s = inCap();
    act1(s);
    const y = deserializeP1(serializeP1(s))!;
    expect(y.capital?.act).toBe(2);
    const old = JSON.parse(serializeP1(s));
    delete old.capital;
    const z = deserializeP1(JSON.stringify(old))!;
    // 都にいるのに状態が無い：次の日に作る
    step(z);
    expect(z.capital?.act).toBe(1);
  });
});
