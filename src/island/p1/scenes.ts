/**
 * 束 Q（W2B）：物語の場面の中身（docs/STORY.md）。起動のあとで読む束（p1/main.ts が import('./scenes')）。
 * 足し方：SCENES に 1 つ足す（id は変えない・1 枚 60 字まで・文は 2 つまで・文は全部 t('日本語', 'English')）。
 * 話す人：何も書かなければマインちゃん（face で表情）／who：ヒーローの id（role で肩書き）／chief：その町の町の長／
 * npc：名前と絵／crest：使者（ランドの id）。noFace：声だけ。stop：「とばす」がここで止まる。
 * 章ごとに長くなったら、p1/scenes/<章>.ts に分けて、ここで並べる。
 */
import { t } from '../../i18n';
import type { StoryScene } from './story';
// 束 Q（W4S）：第 1 章〜第 4 章（章ごとのファイル。同じきっかけの場面は、ここに並べた順に出る）
import { CH1, CHEERS } from './scenes/ch1';
import { CH2 } from './scenes/ch2';
import { CH3 } from './scenes/ch3';
import { CH4 } from './scenes/ch4';
// 束 Q・W4C：第 5 章（Legendary の都）
import { CH5 } from './scenes/ch5';
import { FIN } from './scenes-fin';

export const SCENES: StoryScene[] = [
  // ---------------------------------------------------------------- 序章「看板を掲げる日」
  // 見本（器の確かめ。findings/R8_story.md の P-1）。ふだんの遊びではまだ出さない（dev）：あとの束が中身ときっかけを入れ替える
  {
    id: 'p1',
    chapter: 0,
    dev: true,
    title: () => t('ノートの 1 ページ目', 'The first page of the notebook'),
    on: { k: 'tut', step: 'workshop' },
    card: { no: () => t('序章', 'Prologue'), title: () => t('看板を掲げる日', 'The Day We Raise Our Sign') },
    pages: () => [
      { noFace: true, text: t('むかし、世界はひとつだった。いまは 9 つ。しかも、地図にあるのは 4 つだけ。', 'Once, the world was one. Now it is nine — and only four are on any map.') },
      { noFace: true, text: t('どうしてなのか、だれも知らない。だから私は、掘って確かめることにしたの。', 'Nobody knows why. So I decided to dig and find out.') },
      { face: 'wave', text: t('着いたよ、[[はじまりの国 Lime]]！ ……あ、うん。もちろん商売が先だよ？', 'We’re here — [[Lime, the first land]]! …Oh, right. Business comes first, of course.') },
    ],
    ok: () => t('はじめる', 'Let’s begin'),
  },
  // ---------------------------------------------------------------- 第 1 章〜第 4 章（束 Q・W4S。scenes/ch1〜ch4.ts）
  ...CH1,
  ...CH2,
  ...CH3,
  ...CH4,
  ...CH5,
  ...CHEERS,
  ...FIN, // 束 Q（W4D）：終章とエンディング（あゆみから見直す口。scenes-fin.ts）
];
