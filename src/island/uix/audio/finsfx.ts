/**
 * 束 Q（W4D）：終章の音（合成。素材のファイルは使わない。docs/ISLAND_UIX_SOUND.md の流儀）。
 * - F4 逆向きのハンコ：判の音を 1 つずつ高く（長音階を上る）→ 最後に和音（マインちゃんの小さな印のあと）。
 * - F2 鳴る大地：低いうなり（1 回ずつ。動きを減らしても鳴る：音は揺れではない）。
 * 高さの決まりは DOM なしの関数（stampNote・CHORD）にして、テストと「描き出しの表」で確かめる。鳴らした音は finSfxLog に残す（確かめの口）。
 */
import { uxSound } from '../sound';

/** 判の高さ（MIDI）：ド・レ・ミ・ソ・ラ・ド・レ・ミ…（i は 0 から） */
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
export const STAMP_BASE = 60;
export const stampNote = (i: number) => STAMP_BASE + STEPS[Math.max(0, Math.min(STEPS.length - 1, i))];
/** 最後の和音（ド・ミ・ソ・ド・ミ。判の列のいちばん上より上のドで閉じる） */
export const CHORD = [STAMP_BASE + 12, STAMP_BASE + 16, STAMP_BASE + 19, STAMP_BASE + 24, STAMP_BASE + 28];
/** 鳴らした音の記録（確かめ用。ms は performance.now） */
export const finSfxLog: { ms: number; kind: 'stamp' | 'chord' | 'rumble'; notes: number[] }[] = [];

function eng() {
  const u = uxSound();
  if (!u.on || !u.eng || !u.ctx || u.ctx.state !== 'running') return null;
  return u.eng;
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);

/** 判を 1 つ押す音：紙を打つ音（ノイズ）＋ その段の高さの短い音 */
export function finStamp(i: number) {
  const m = stampNote(i);
  finSfxLog.push({ ms: now(), kind: 'stamp', notes: [m] });
  const e = eng();
  if (!e) return;
  const at = e.now;
  e.noise({ t: at, dur: 0.06, vol: 0.12, lp: 900, seed: 0.3 });
  e.noise({ t: at, dur: 0.02, vol: 0.05, hp: 5000, seed: 0.8 });
  e.tone({ t: at + 0.01, m, dur: 0.22, vol: 0.075, wave: 'p25', a: 0.004, d: 0.18, s: 0.35, r: 0.25, echo: 0.25 });
  e.tone({ t: at + 0.01, m: m + 12, dur: 0.12, vol: 0.03, wave: 'tri', r: 0.15 });
}
/** 最後の和音（下から順に少しずらして重ねる） */
export function finChord() {
  finSfxLog.push({ ms: now(), kind: 'chord', notes: [...CHORD] });
  const e = eng();
  if (!e) return;
  const at = e.now;
  e.noise({ t: at, dur: 0.08, vol: 0.12, lp: 800, seed: 0.5 });
  CHORD.forEach((m, k) => e.tone({ t: at + k * 0.045, m, dur: 1.4, vol: 0.06, wave: k % 2 ? 'p25' : 'p50', a: 0.01, d: 0.5, s: 0.55, r: 0.9, pan: (k - 2) * 0.25, echo: 0.35 }));
  e.tone({ t: at, m: STAMP_BASE - 12, dur: 1.6, vol: 0.08, wave: 'tri', a: 0.01, d: 0.8, s: 0.5, r: 1 });
}
/** 低いうなり（F2） */
export function finRumble() {
  finSfxLog.push({ ms: now(), kind: 'rumble', notes: [STAMP_BASE - 31] });
  const e = eng();
  if (!e) return;
  const at = e.now;
  e.tone({ t: at, f: 38, dur: 1.6, vol: 0.12, wave: 'tri', a: 0.3, d: 0.6, s: 0.7, r: 0.8, to: 31, toT: 1.6 });
  e.noise({ t: at, dur: 1.4, vol: 0.05, lp: 220, seed: 0.1 });
}
