/**
 * 束 Q（W7F・所見 W5Q4-01）：工事中で店員のいないお店（開いた日に、待機中の人が店員に付く：model.ts の autoClerk）。
 * 人材登用の画面は、この数だけ待機中の人を「置く」の数から引き、「◯◯が開いた日に店員に付きます」と 1 行出す。
 * autoClerk が置かないとき（手引きの 1 か月目・型で開業の予約中・止めているとき）は空。DOM なし
 */
import { DEF } from '../defs';
import { P1B } from './data';
import { AUTO_CLERK_OFF, type P1State } from './model';

export function clerkWaits(s: P1State): number[] {
  if (AUTO_CLERK_OFF.on || (typeof s.tut === 'number' && s.tut < 99) || s.flags.tpl) return [];
  return s.buildings.filter((b) => b.owner === 'me' && P1B[b.id]?.kind === 'shop' && b.left > 0 && s.shops[b.uid]?.staff == null).map((b) => b.uid);
}
/** 人材登用の 1 行：待つお店の名前と、そこへ付く人数（待機中で休んでいない人の数まで）。無ければ null */
export function clerkWait(s: P1State): { name: string; n: number } | null {
  const uids = clerkWaits(s);
  const idle = s.staff.filter((x) => x.task == null && !x.resting).length;
  const n = Math.min(uids.length, idle);
  return n > 0 ? { name: waitName(s, uids[0]), n } : null;
}
/** お店の名前（同じ種類が 2 軒以上なら番号つき。工事中のお店も数える＝開いたあとの名前と同じ） */
function waitName(s: P1State, uid: number): string {
  const b = s.buildings.find((x) => x.uid === uid)!;
  const all = s.buildings.filter((x) => x.owner === 'me' && x.id === b.id);
  const nm = DEF[b.id]?.name ?? b.id;
  return all.length > 1 ? `${nm} ${all.indexOf(b) + 1}` : nm;
}
