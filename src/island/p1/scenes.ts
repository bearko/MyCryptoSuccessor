/**
 * 束 Q（W2B）：物語の場面の中身（docs/STORY.md）。起動のあとで読む束（p1/main.ts が import('./scenes')）。
 * 足し方：SCENES に 1 つ足す（id は変えない・1 枚 60 字まで・文は 2 つまで・文は全部 t('日本語', 'English')）。
 * 話す人：何も書かなければマインちゃん（face で表情）／who：ヒーローの id（role で肩書き）／chief：その町の町の長／
 * npc：名前と絵／crest：使者（ランドの id）。noFace：声だけ。stop：「とばす」がここで止まる。
 * 章ごとに長くなったら、p1/scenes/<章>.ts に分けて、ここで並べる。
 */
import type { StoryScene } from './story';
// 束 Q（W4S）：第 1 章〜第 4 章（章ごとのファイル。同じきっかけの場面は、ここに並べた順に出る）
import { CH1, CHEERS } from './scenes/ch1';
import { PRO } from './scenes-pro';
import { CH2 } from './scenes/ch2';
import { CH3 } from './scenes/ch3';
import { CH4 } from './scenes/ch4';
// 束 Q・W4C：第 5 章（Legendary の都）
import { CH5 } from './scenes/ch5';
import { FIN } from './scenes-fin';

export const SCENES: StoryScene[] = [
  // ---------------------------------------------------------------- 序章「看板を掲げる日」（束 Q・W2A。scenes-pro.ts）
  ...PRO,
  // ---------------------------------------------------------------- 第 1 章〜第 4 章（束 Q・W4S。scenes/ch1〜ch4.ts）
  ...CH1,
  ...CH2,
  ...CH3,
  ...CH4,
  ...CH5,
  ...CHEERS,
  ...FIN, // 束 Q（W4D）：終章とエンディング（あゆみから見直す口。scenes-fin.ts）
];
