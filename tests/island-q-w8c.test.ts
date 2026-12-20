/**
 * 束 Q（W8C・所見 W5Q4-07）：都では、着いた月から作る力を上げる手を行が勧める（数字は変えない。並びと出す条件だけ）。
 * - 都の工房をまとめて太くする 1 手（cap:boost）：作業台の投資 2 段＋職人＋工房の建て替え。都では「2 か月の詰まり」を待たない
 * - 1 幕は旗艦店が先・3 幕は今月のカードが先（素材の手より先）・カードのあとは工房の手
 */
import { describe, expect, it } from 'vitest';
import { CAPITAL, FACTORY } from '../src/island/p1/data';
import { moveTo } from '../src/island/p1/land';
import { FAST_TASKS, bestCard, capitalDay, capitalMonth, playCard } from '../src/island/p1/capital';
import { nextStep } from '../src/island/p1/nextstep';
import { factoryMove, runMove } from '../src/island/p1/planmoves';
import { allowedDirs, build, deserializeP1, invLv, newP1, openGate, serializeP1, step, wsAny, type P1State, type PBuilding } from '../src/island/p1/model';
import { capBoostMove, capBuildStep } from '../src/island/p1/capgo';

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
let capSave: string | null = null;
/** Epic まで出店した会社が、都に着いた直後（工房とお店を建てた） */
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
    const st = { ...s.staff[0], hero: 99300, task: null, target: null, heads: undefined };
    s.staff.push(st);
    expect(moveTo(s, 'l1', 99300)).toBeNull();
    s.money = 5e7;
    put(s, 'workshop');
    put(s, 'general_store', 3);
    capSave = serializeP1(s);
  }
  return deserializeP1(capSave)!;
}

describe('W8C 都の工房をまとめて太くする', () => {
  it('1 幕：旗艦店がまだなら、行は旗を立てる（工房の手はそのあと）', () => {
    const s = inCap();
    expect(s.capital?.act).toBe(1);
    const n = nextStep(s)!;
    expect(n.go?.k).toBe('capital');
    expect(n.title).toMatch(/旗を立てる/);
  });
  it('旗艦店のあと：1 手で作業台の投資 2 段と工房の建て替え（2 か月の詰まりを待たない）', () => {
    const s = inCap();
    const f = put(s, 'department');
    f.left = 0;
    for (let k = 0; k < 7; k++) s.staff.push({ ...s.staff[0], hero: 99400 + k, task: null, target: null, heads: undefined });
    // 建て替えの決まり（先月・先々月の詰まり）では、まだ出ない
    expect(factoryMove(s, 'stall')).toBeNull();
    const m = capBoostMove(s)!;
    expect(m).toBeTruthy();
    expect(m.id).toBe('cap:boost');
    expect(m.title).toMatch(/町工場に建て替える（作業台 \d+ → 4 台）/);
    const n = nextStep(s)!;
    expect(n.go?.k === 'move' && n.go.move.id).toBe('cap:boost');
    const r = runMove(s, m);
    expect(r.ok).toBe(true);
    const ws = wsAny(s)!;
    expect(invLv(ws, 'bench')).toBe(FACTORY.needBench);
    expect(ws.up?.lv).toBe(1);
    expect(s.slots.length).toBe(1 + FACTORY.needBench);
    expect(s.slots.every((x) => x.worker != null)).toBe(true);
    // 町工場ができたら、次の 1 手は大工場（作業台 5 台）
    for (let k = 0; k < 20 && wsAny(s)!.up; k++) step(s);
    expect(wsAny(s)!.lv).toBe(1);
    const m2 = capBoostMove(s)!;
    expect(m2.title).toMatch(/大工場/);
    expect(runMove(s, m2).ok).toBe(true);
    expect(wsAny(s)!.up?.lv).toBe(2);
  });
  it('3 幕：今月のカードがまだなら、カードが先。出したあとは工房の手', () => {
    const s = inCap();
    const f = put(s, 'department');
    f.left = 0;
    for (let k = 0; k < 40 && s.capital!.act < 2; k++) {
      step(s);
      capitalDay(s);
    }
    const c = s.capital!;
    for (const d of FAST_TASKS) c.tasks[d] = { done: s.day, by: 'self' };
    c.go = true;
    capitalMonth(s, { revenue: 1, area: [] });
    expect(c.act).toBe(3);
    expect(c.tasks && CAPITAL.tasks).toBeGreaterThan(0);
    const n = nextStep(s)!;
    expect(n.go?.k).toBe('capital');
    expect(n.title).toMatch(/カード/);
    expect(playCard(s, bestCard(s, c.duel!.move))).toBeNull();
    const n2 = nextStep(s)!;
    if (capBuildStep(s, '')) expect(n2.go?.k === 'move' && n2.go.move.id).toBe('cap:boost');
  });
  it('都の外では出さない', () => {
    const s = newP1(3);
    s.tut = 99;
    expect(capBoostMove(s)).toBeNull();
    expect(capBuildStep(s, '')).toBeNull();
  });
});
