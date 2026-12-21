/**
 * 束 Q（W8C-B）：都の 2 幕の行（p1/capact2.ts）。
 * - 2 幕に入った月、部長のいない部門に、おすすめの人をまとめて任命する 1 手が行の先頭に出る（部長が都の課題を解く）
 * - 「都で 2 人を雇う」は 1 手で 2 人を雇って、その場で持ち場に付ける（待機中が残らない・翌月に同じ行が出ない）
 */
import { describe, expect, it } from 'vitest';
import { moveTo } from '../src/island/p1/land';
import { capitalDay } from '../src/island/p1/capital';
import { headOf } from '../src/island/p1/deleg';
import { nextStep } from '../src/island/p1/nextstep';
import { runMove } from '../src/island/p1/planmoves';
import { allowedDirs, build, deserializeP1, newP1, openGate, pickHires, serializeP1, step, type P1State } from '../src/island/p1/model';

function lot(s: P1State, id: string, skip = 0): [number, number, 'rd' | 'ld' | 'lu' | 'ru'] {
  let n = 0;
  for (let j = 0; j < s.n; j++)
    for (let i = 0; i < s.n; i++) {
      const d = allowedDirs(s, id, i, j);
      if (d.length && n++ >= skip) return [i, j, d[0]];
    }
  throw new Error('no lot');
}
function put(s: P1State, id: string, skip = 0) {
  const b = build(s, id, ...lot(s, id, skip));
  if (typeof b === 'string') throw new Error(b);
  b.left = 1;
  step(s);
  return b;
}
let save: string | null = null;
/** 2 幕に入った都（旗艦店が開いて、最初の援軍が届いた） */
function act2(): P1State {
  if (!save) {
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
    s.staff.push({ ...s.staff[0], hero: 99200, task: null, target: null, heads: undefined });
    expect(moveTo(s, 'l1', 99200)).toBeNull();
    s.money = 5e7;
    put(s, 'workshop');
    put(s, 'general_store', 3);
    put(s, 'department').left = 0;
    for (let k = 0; k < 40 && s.capital!.act < 2; k++) {
      step(s);
      capitalDay(s);
    }
    expect(s.capital!.act).toBe(2);
    save = serializeP1(s);
  }
  return deserializeP1(save)!;
}
const line = (s: P1State) => {
  const n = nextStep(s);
  return n?.go?.k === 'move' ? n.go.move : null;
};

describe('W8C-B 都の 2 幕の行', () => {
  it('部長のいない部門に、おすすめの人をまとめて置く手が先頭。1 手で何部門も・部長が課題を解く', () => {
    const s = act2();
    // 持ち場のある人（作業台・お店の人）が 3 人：部長は持ち場と兼ねる
    for (let k = 0; k < 3; k++) s.staff.push({ ...s.staff[0], hero: 99300 + k, task: 'transport', target: null, heads: undefined });
    const m = line(s)!;
    expect(m.id).toBe('cap:heads');
    expect(nextStep(s)!.items[0].label).toMatch(/部長が都の課題を解いて/);
    expect(m.trade[0]).toMatch(/：/);
    const r = runMove(s, m);
    expect(r.ok).toBe(true);
    const got = ['logistics', 'marketing', 'sales'].filter((d) => headOf(s, d as never));
    expect(got).toHaveLength(3);
    // 持ち場はそのまま（待機中にならない）
    expect(s.staff.filter((x) => x.hero >= 99300).every((x) => x.task === 'transport')).toBe(true);
    // 部長が解き終える日が決まる
    step(s);
    capitalDay(s);
    expect(s.capital!.tasks.logistics?.due).toBeGreaterThan(s.day);
    // 置ける人がもういない部門は残る（同じ手は出ない）
    expect(line(s)?.id).not.toBe('cap:heads');
  });
  it('「都で 2 人を雇う」は 1 手で 2 人。雇った人はその場で持ち場に付き、翌月に同じ行は出ない', () => {
    const s = act2();
    if (!s.skills.includes('hire')) s.skills.push('hire');
    s.hirePool = pickHires(s);
    // 束 Q（W8C）：行の順は 部長の手 → 都の工房を太くする手（cap:boost）→ 雇う手。工房の手が無い状態（工房の工事中）で見る
    if (line(s)?.id === 'cap:boost') for (const b of s.buildings) if (b.owner === 'me' && b.id === 'workshop') b.left = 5;
    const n0 = s.staff.length;
    const m = line(s)!;
    expect(m.id).toBe('cap:hire');
    expect(m.title).toMatch(/都で 2 人を雇って持ち場に付ける（信用 \d+ \/ 7）/);
    expect(runMove(s, m).ok).toBe(true);
    expect(s.staff.length).toBe(n0 + 2);
    expect(s.staff.slice(n0).every((x) => x.task != null)).toBe(true);
    step(s);
    capitalDay(s);
    expect(s.capital!.tasks.hr?.done).not.toBeUndefined();
    expect(line(s)?.id).not.toBe('cap:hire');
    expect(nextStep(s)?.title ?? '').not.toMatch(/雇う/);
  });
});
