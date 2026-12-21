/**
 * 束 Q（W5F）：都（最後の町）を「次の一手」の行だけで最後まで通る（所見 W5Q2-05・06・07）。
 * - 05：都に着いたら、行は「工房を建てる」。置くモードは置けるマスから（光る空き地と同じ場所。地図のまん中＝建物の上で始めない）
 * - 06：2 幕の行の題は、残っている「社長の手」のうちいちばん早く済む物（押すとその画面）
 * - 07：3 幕でカードを出した月の行は、先月の売上の細い所の手
 */
import { describe, expect, it } from 'vitest';
import { CAPITAL, type DeptId } from '../src/island/p1/data';
import { moveTo } from '../src/island/p1/land';
import { CAP_HOLD, FAST_TASKS, MOVES, capDue, capRatio, moveAt, capTaskPick, capitalDay, capitalMonth, playCard, bestCard } from '../src/island/p1/capital';
import { PREP_NUDGE, PREP_NUDGE_DAYS, placeStart, prepNudgeDue, setupSpot, setupSpotDue } from '../src/island/p1/setupspot';
import { nextStep } from '../src/island/p1/nextstep';
import { idleBatchMove, planMoves } from '../src/island/p1/planmoves';
import { allowedDirs, build, deserializeP1, newP1, openGate, serializeP1, step, tutSpot, type P1State, type PBuilding } from '../src/island/p1/model';
import { capBoostMove, capTaskGo, idleStalls, placeIdle } from '../src/island/p1/capgo';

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
let nextHero = 99200;
function spare(s: P1State): number {
  const st = { ...s.staff[0], hero: nextHero++, task: null, target: null, heads: undefined };
  s.staff.push(st);
  return st.hero;
}
let capSave: string | null = null;
/** Epic まで出店した会社が、都に着いた直後（1 回だけ作って写す） */
function inCap(): P1State {
  if (!capSave) {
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
    for (const [to, h] of [['u1', 10001], ['r1', 10002], ['e1', 10003]] as [string, number][]) {
      expect(moveTo(s, to, h)).toBeNull();
      s.money = 8e6;
      put(s, 'workshop');
    }
    put(s, 'general_store', 3);
    expect(moveTo(s, 'l1', spare(s))).toBeNull();
    capSave = serializeP1(s);
  }
  return deserializeP1(capSave)!;
}
const moveId = (s: P1State) => {
  const n = nextStep(s);
  return n?.go?.k === 'move' ? n.go.move.id : null;
};

describe('W5Q2-05 都の最初の工房', () => {
  it('着いたら行は「工房を建てる」。置くモードは置けるマス（光る空き地と同じ）から始まる', () => {
    const s = inCap();
    expect(s.buildings.filter((b) => b.owner === 'me')).toHaveLength(0);
    expect(moveId(s)).toBe('build:workshop');
    // 光る空き地が出る（手引きのあと・工房が無い・行が工房）
    expect(setupSpotDue(s, 'build:workshop')).toBe(true);
    const sp = setupSpot(s, 'build:workshop')!;
    expect(sp).not.toBeNull();
    expect(allowedDirs(s, 'workshop', sp[0], sp[1])).toContain(sp[2]);
    // 置くモードの始まり：まん中に置けなくても、置けるマス。光る空き地と同じ所
    const mid: [number, number] = [Math.floor(s.n / 2), Math.floor(s.n / 2)];
    const st = placeStart(s, 'workshop', null, mid)!;
    expect(allowedDirs(s, 'workshop', st[0], st[1]).length).toBeGreaterThan(0);
    expect(st.slice(0, 2)).toEqual(sp.slice(0, 2));
    // 「やめる」で閉じても、次も同じ所へ（覚えている）
    expect(placeStart(s, 'workshop', null, [0, 0])!.slice(0, 2)).toEqual(sp.slice(0, 2));
    // 建てたら、光る空き地は消える
    expect(typeof build(s, 'workshop', ...st)).not.toBe('string');
    expect(setupSpotDue(s, 'build:workshop')).toBe(false);
  });
  it('行き先のマスに置けなければ（工事中の建物の上など）、いちばん近い置けるマスから', () => {
    const s = inCap();
    const w = lot(s, 'workshop');
    expect(typeof build(s, 'workshop', ...w)).not.toBe('string');
    // 工房のマスを行き先にしても、そこからは始めない
    const st = placeStart(s, 'general_store', [w[0], w[1]])!;
    expect(allowedDirs(s, 'general_store', st[0], st[1]).length).toBeGreaterThan(0);
    // 2 軒目以降：目安のマスにいちばん近い置けるマス
    put(s, 'general_store', 3);
    const near = placeStart(s, 'general_store', null, [5, 5])!;
    expect(allowedDirs(s, 'general_store', near[0], near[1]).length).toBeGreaterThan(0);
  });
  it('手引きのあいだ・行が工房でないときは、光る空き地を出さない（手引きは自分の目印）', () => {
    const s = inCap();
    expect(setupSpotDue(s, 'build:general_store')).toBe(false);
    s.tut = 3;
    expect(setupSpotDue(s, 'build:workshop')).toBe(false);
  });
  it('開業準備のまま 30 日たって工房が無ければ、マインちゃんが 1 回だけ（町ごと）。文は 20 字まで', () => {
    const s = inCap();
    expect(prepNudgeDue(s)).toBe(false);
    s.day = (s.arrived ?? s.day) + PREP_NUDGE_DAYS;
    expect(s.open).toBeNull();
    expect(prepNudgeDue(s)).toBe(true);
    s.flags.prepNudge = s.sector;
    expect(prepNudgeDue(s)).toBe(false);
    expect([...PREP_NUDGE()].length).toBeLessThanOrEqual(20);
    // 工房があれば出さない
    const t = inCap();
    t.day = (t.arrived ?? t.day) + PREP_NUDGE_DAYS;
    const sp = tutSpot(t, 'workshop')!;
    build(t, 'workshop', ...sp);
    expect(prepNudgeDue(t)).toBe(false);
  });
});

/** 2 幕に入った都（旗艦店が開いて、最初の援軍が届いた） */
function act2(): P1State {
  const s = inCap();
  s.money = 5e7;
  put(s, 'workshop');
  put(s, 'general_store', 3);
  const f = put(s, 'department');
  f.left = 0;
  for (let k = 0; k < 40 && s.capital!.act < 2; k++) {
    step(s);
    capitalDay(s);
  }
  expect(s.capital!.act).toBe(2);
  return s;
}

describe('W5Q2-06 都の 2 幕の行', () => {
  it('行の題は「社長の手」（いちばん早く済む物）＋信用。押した先はその課題', () => {
    const s = act2();
    const d = capTaskPick(s)!;
    expect(d).toBe(FAST_TASKS.find((x) => s.capital!.tasks[x]?.done == null)!);
    // 束 Q（W8C）：都の工房を太くする手（作業台の投資・建て替え）が残っていれば、それが先。工房が工事中（打てない）なら社長の手
    const b0 = nextStep(s)!;
    if (capBoostMove(s)) expect(b0.go?.k === 'move' && b0.go.move.id).toBe('cap:boost');
    for (const b of s.buildings) if (b.owner === 'me' && b.id === 'workshop') b.left = 5;
    expect(capBoostMove(s)).toBeNull();
    const n = nextStep(s)!;
    expect(n.go).toEqual({ k: 'capTask', dept: d });
    expect(n.title).toMatch(new RegExp(`信用 \\d+ / ${CAPITAL.tasks}`));
    expect(n.title).not.toMatch(/都の総力戦/);
  });
  it('済んだ課題・部長がいる部門は飛ばす。社長の手が無ければ前の行（札）', () => {
    const s = act2();
    const c = s.capital!;
    c.tasks.hr = { done: s.day, by: 'self' };
    expect(capTaskPick(s)).not.toBe('hr');
    for (const d of FAST_TASKS) c.tasks[d] = { done: s.day, by: 'self' };
    expect(capTaskPick(s)).toBeNull();
    expect(nextStep(s)?.go?.k).not.toBe('capTask');
  });
  it('課題ごとの行き先（人事の登用・建築・方針…。11 部門ぜんぶに行き先がある）', () => {
    const seen: string[] = [];
    const h = { sub: (m: DeptId, k: string) => seen.push(`${m}:${k}`), build: (id: string) => seen.push(`build:${id}`), policy: () => seen.push('policy'), dig: () => seen.push('dig') };
    for (const d of FAST_TASKS) capTaskGo(d, h);
    expect(seen).toEqual(['hr:hire', 'build:general_store', 'build:warehouse', 'systems:invest', 'general:env', 'legal:contract', 'policy', 'dig', 'marketing:ads', 'support:inbox', 'accounting:books']);
  });
});

describe('都の止まっている所（通しの確かめで見つけた：手空き 10 人・都の売上 0 G）', () => {
  it('手空きの人を、止まっている所へまとめて置く。行はそれを先に出す', () => {
    const s = act2();
    for (const st of s.staff) {
      st.task = null;
      st.target = null;
    }
    const n = idleStalls(s).length;
    expect(n).toBeGreaterThan(0);
    const line = nextStep(s)!;
    expect(line.go?.k === 'capIdle' || line.go?.k === 'move').toBe(true);
    // 束 Q（W3H の 4 回目）：空いている持ち場へのまとめての配置（1 手で何人も）を先に打つので、手の数は n より少ないことがある。止まっている所が残らないのは同じ
    expect(placeIdle(s).length).toBeGreaterThan(0);
    expect(idleStalls(s)).toHaveLength(0);
  });
});

describe('W5Q2-07 都の 3 幕の行', () => {
  it('カードを出した月の行は、先月の売上の細い所の手（あれば）', () => {
    const s = act2();
    const c = s.capital!;
    for (const d of FAST_TASKS) c.tasks[d] = { done: s.day, by: 'self' };
    capitalMonth(s, { revenue: 1, area: [] });
    expect(c.act).toBe(3);
    expect(playCard(s, bestCard(s, c.duel!.move))).toBeNull();
    s.reports.push({ ...(s.reports[s.reports.length - 1] ?? ({} as never)), bottleneck: 'sell' } as never);
    const ms = planMoves(s, 3);
    const n = nextStep(s)!;
    // 束 Q（W3H の 4 回目）：待機中の人を置ける持ち場があれば、それを先に（雇った人・前の町の人が待機中のまま残らない）
    // 束 Q（W8C）：都の工房を太くする手（待機中の人を置く手も含む）が、カードのあとの 1 番目
    if (capBoostMove(s)) expect(n.go?.k === 'move' && n.go.move.id).toBe('cap:boost');
    else if (idleBatchMove(s)) expect(n.go?.k === 'move' && n.go.move.id).toBe('assign:batch');
    else if (ms.some((m) => m.stage === 'sell')) expect(n.go?.k === 'move' && n.go.move.stage).toBe('sell');
    else expect(n.go?.k).toBe('move');
  });
});

describe('束 Q（W3H の 5 回目）都の 3 幕は王者の 85% に届いてから（押せば、届く前でも）', () => {
  it('信用がそろっても、届いていなければ 2 幕のまま。行は準備の手か「王者に挑む」。押すと次の締めから 3 幕。押さなくても 4 か月（準備の手の無い月が 2 回続けばそれより前）で始まる', () => {
    const s = act2();
    const c = s.capital!;
    for (const d of FAST_TASKS) c.tasks[d] = { done: s.day, by: 'self' };
    const low = { revenue: 1, area: [{ me: false, name: 'x', sales: 100 }] } as never;
    capitalMonth(s, low);
    expect(c.act).toBe(2);
    const n = nextStep(s)!;
    expect(n.go?.k === 'challenge' || (n.go?.k === 'move' && n.items.some((x) => /王者に挑む/.test(x.label)))).toBe(true);
    // 届いた月は始まる（3 幕の王者＝いまの王者 ×(1 + 最初の手の強さ) に対して 85%。90% ではまだ、120% なら届く）
    const s2 = act2();
    for (const d of FAST_TASKS) s2.capital!.tasks[d] = { done: s2.day, by: 'self' };
    const pow = MOVES[moveAt(s2.seed, 0, 1)].pow;
    expect(capRatio({ revenue: 90, area: [{ me: false, name: 'x', sales: 100 }] } as never, s2.seed)).toBeCloseTo(0.9 / (1 + pow));
    capitalMonth(s2, { revenue: 120, area: [{ me: false, name: 'x', sales: 100 }] } as never);
    expect(s2.capital!.act).toBe(3);
    // 押した
    c.go = true;
    capitalMonth(s, low);
    expect(c.act).toBe(3);
    // 押さずに待つ：CAP_HOLD か月（準備の手の無い月が CAP_DRY 回続けばそれより前）で行の先頭が「王者に挑む」、その次の締めで始まる
    const s3 = act2();
    const c3 = s3.capital!;
    for (const d of FAST_TASKS) c3.tasks[d] = { done: s3.day, by: 'self' };
    let k = 0;
    while (!capDue(c3) && k < 10) {
      capitalMonth(s3, low);
      k++;
    }
    expect(k).toBeLessThanOrEqual(CAP_HOLD);
    expect(c3.act).toBe(2);
    const n3 = nextStep(s3)!;
    // 束 Q（W8C）：準備の手（都の工房を太くする手）が残っていれば先頭はそれ。2 行目が「次の締めで始まる」
    if (capBoostMove(s3)) expect(n3.go?.k === 'move' && n3.go.move.id).toBe('cap:boost');
    else expect(n3.go?.k).toBe('challenge');
    expect(n3.items.some((x) => /次の締めで始まる/.test(x.label))).toBe(true);
    capitalMonth(s3, low);
    expect(c3.act).toBe(3);
  });
});
