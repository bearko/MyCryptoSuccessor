/**
 * 束 Q（W2A）：序章「看板を掲げる日」の決まり（DOM なし・テストできる）。場面の中身は p1/scenes-pro.ts、看板の画面は uix/screens/prologue.ts。
 * 新しく始めたとき（題の画面の「はじめる」：手引きの最初の段で、自分の建物が無い）だけ：
 *   ① 場面 p1（暗幕の上の会話 3 枚・題のカード）→ ② 看板（店の名前を決める）→ ③ 手引きの最初の段（工房）の会話。
 * 途中のセーブ・古いセーブでは出さない。場面の中身が読めない（オフラインで束が無い）ときは、待ちすぎずに飛ばす。
 */
import type { P1State } from './model';

/** 序章の場面の id（あゆみに残る。変えない） */
export const PRO_SCENE = 'p1';
/** 場面の中身を待つ長さの上限（ミリ秒。届かなければ序章を飛ばして手引きへ） */
export const PRO_WAIT_MS = 6000;

/** 新しく始めたところ（手引きの最初の段・自分の建物なし） */
export const isNewStart = (s: Pick<P1State, 'tut' | 'buildings'>) => (s.tut ?? 0) === 0 && !s.buildings.some((b) => b.owner === 'me');

/**
 * いまの序章の段：'wait'（場面の中身を待つ）・'scene'（場面 p1 を出す）・'sign'（看板の名前）・null（序章は無い・済んだ）
 * seen：場面 p1 を見た／ready：場面の中身が読めた／waited：待った長さ（ミリ秒）
 */
export function prologueStage(s: Pick<P1State, 'tut' | 'buildings' | 'storeName'>, seen: boolean, ready: boolean, waited: number): 'wait' | 'scene' | 'sign' | null {
  if (!isNewStart(s)) return null;
  if (!seen) {
    if (ready) return 'scene';
    return waited < PRO_WAIT_MS ? 'wait' : null;
  }
  return s.storeName ? null : 'sign';
}
