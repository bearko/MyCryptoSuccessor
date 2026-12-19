/**
 * 束 Q・W2G：題の画面（起動の最初の画面）の差し込み口。型だけを読む（本体から読んでも数行ぶん）。
 * 中身は title.ts（s-boot.ts の install が入れる）。本体（p1/main.ts）は地図と上と下の帯がそろったら、ここへ 1 行で渡す。
 */

/** 題の画面に渡す中身 */
export interface TitleView {
  /** 最初の絵（index.html の #isl-splash）。題の画面は、これをそのまま引き継ぐ（題字は動かない）。無ければ作る */
  splash: HTMLElement | null;
  /** 題の画面を出さずに、最初の絵を外して始める（URL の ?title=0・同じタブで 1 度通ったあとの読み直し） */
  skip: boolean;
  /** つづきの中身（町・年月・順位。1 行にするのは title.ts の contLine）。null＝セーブが無い（［はじめる］） */
  cont: TitleCont | null;
  /** 版（package.json） */
  version: string;
  /** ［はじめる］［つづきから］：幕が閉じきったときに呼ぶ（本体が時間を動かし、最初の会話を出す） */
  play: () => void;
  /** ［はじめから］（確かめたあと）：幕の裏で会社を作り直してから始める */
  restart: () => void;
}

/** つづきの中身。year・month は開店前なら null、rank は月次報告がまだなら null */
export interface TitleCont {
  town: string;
  year: number | null;
  month: number | null;
  rank: number | null;
  /** 束 Q（W4D）：終章をクリアした（「クリア済み」の印） */
  cleared?: boolean;
}

export interface TitleHandle {
  /** 題の画面を閉じる（幕なし） */
  close: () => void;
}

export interface UxoScreens {
  title?: (v: TitleView) => TitleHandle;
}
// 中身の入れ物は、ほかの差し込み口と同じく hooks.ts に置く（本体と画面の束が同じ束を共有する。小さい束を 1 つ増やさない）
export { uxoSlots as uxo } from '../hooks';
