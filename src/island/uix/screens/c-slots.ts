/**
 * 段 UIX3a：共通の器と、1 か月目に必ず通る画面（会話・選ぶ引き出し・窓・ミッション・設定 ほか）の差し込み口
 * （docs/ISLAND_UIX.md「画面：会話」「画面：選ぶ引き出し」ほか）。
 * 切のときは何も入っていない（呼ぶ側は `if (uxc.x) return uxc.x(...)` と書く：今の画面がそのまま開く）。
 * 入のときだけ、c-boot.ts（s-boot.ts から呼ぶ）が中身を入れる。型だけを読むので、切のときも増えるのは数行ぶん。
 */
import type { drawer, pickExt, pickHero } from '../../p1/heroui';
import type { TutPage } from '../../p1/tut';
import type { NextLineView } from './nextline';
import type { SignView } from './prologue';
import type { FinCall } from './finale';

/** マインちゃんの会話（p1/main.ts の showTalk と同じ中身。本体の中だけにある道具は、ここで渡す） */
export interface TalkCall {
  root: HTMLElement;
  pages: TutPage[];
  /** 最後の枚のキーの字 */
  ok: string;
  then: () => void;
  /** その枚の上の絵（仲間の 3 人・流れの図・お祝いの品・お題の絵）。無ければ null */
  stage: (pg: TutPage) => HTMLElement | null;
  /** スペース・Enter で呼ぶもの（いちばん上の会話の「次へ」か、最後の枚のキー）を登録する */
  keys: (m: HTMLElement, fn: () => void) => void;
  /** 枠で囲む前に呼ぶ（懐中時計のボタンを先に出す） */
  prep: () => void;
}

/** 束 Q（W2B）：題のカード（章の頭・町に着いた時）。画面いっぱい・押せば飛ばせる・閉じたら done */
export interface TitleCall {
  root: HTMLElement;
  /** 「序章」「第 1 章」（町に着いた時は町のランクなど。空でもよい） */
  no: string;
  title: string;
  /** 地の絵（public からのパス。16 色に減らした背景） */
  bg: string;
  done: () => void;
}
/** 束 Q（W2B）：石板を止めて読む 1 枚（発掘の残り時間も、ゲームの時間も止まる） */
export interface TabletCall {
  root: HTMLElement;
  title: string;
  text: string;
  /** ランドの運営のノウハウの一節と、開いた経営方針の 1 行（無ければ null） */
  know: { text: string; line: string; open: boolean } | null;
  /** 今回の研究ポイント（0 なら出さない） */
  rp: number;
  /** 石板の絵（大きな絵があればそれ。無ければ今の 32px の板を 5 倍） */
  art: HTMLElement;
  /** マインちゃんのひと言（無ければ出さない） */
  say: string;
  done: () => void;
}
/** 束 Q（W2B）：あゆみ（見た物語の場面の一覧。押すと読み返す） */
export interface AyumiCall {
  root: HTMLElement;
  items: { id: string; chapter: string; title: string; date: string }[];
  play: (id: string) => void;
}

export interface UxcScreens {
  /** 束 Q（W2A）：次の一手の 1 行（ミッションの札の先頭。nextline.ts）・序章の看板（店の名前。prologue.ts） */
  nextLine?: (v: NextLineView) => HTMLElement;
  sign?: (v: SignView) => HTMLElement;
  /** 束 Q（W2B）：題のカード・石板を読む・あゆみ（中身は story.ts。はじめて開くときに読む） */
  title?: (o: TitleCall) => void;
  tablet?: (o: TabletCall) => void;
  ayumi?: (o: AyumiCall) => void;
  /** 束 Q（W4D）：終章とエンディング（中身は finale.ts・ending.ts。はじめて開くときに読む） */
  finale?: (o: FinCall) => void;
  /** マインちゃんの会話 */
  talk?: (o: TalkCall) => void;
  /** 引き出しの器（p1/heroui.ts の drawer と同じ。中身は呼ぶ側が入れる）。閉じる関数を返す */
  drawer?: (...a: Parameters<typeof drawer>) => () => void;
  /** ヒーローを選ぶ引き出し */
  pickHero?: (...a: Parameters<typeof pickHero>) => void;
  /** エクステを選ぶ引き出し（作業台の作る物を選ぶ並びも） */
  pickExt?: (...a: Parameters<typeof pickExt>) => void;
}
// 入れ物は uix/hooks.ts に置く（理由はそこに）。ここは型と、同じ物の名前だけ
export { uxcSlots as uxc } from '../hooks';
