/**
 * 束 Q（W2A）：序章「看板を掲げる日」（findings/R8_story.md 6-0 の P-1）。新しく始めたときの最初の場面。
 * 出す順は p1/prologue.ts（場面 → 看板 → 工房の会話）。P-2（看板）は会話ではなく画面（uix/screens/prologue.ts）。
 * P-3（工房の 2 枚）・P-4（3 人）・P-6（おしまい）は手引きの段の会話（p1/tut.ts）。
 */
import { t } from '../../i18n';
import type { StoryScene } from './story';
import { isNewStart, PRO_SCENE } from './prologue';

export const PRO: StoryScene[] = [
  {
    id: PRO_SCENE,
    chapter: 0,
    title: () => t('ノートの 1 ページ目', 'The first page of the notebook'),
    on: { k: 'tut', step: 'workshop' },
    when: (s) => isNewStart(s),
    card: { no: () => t('序章', 'Prologue'), title: () => t('看板を掲げる日', 'The Day We Raise Our Sign') },
    pages: () => [
      { noFace: true, text: t('むかし、世界はひとつだった。いまは 9 つ。しかも、地図にあるのは 4 つだけ。', 'Once, the world was one. Now it is nine — and only four are on any map.') },
      { noFace: true, text: t('どうしてなのか、だれも知らない。だから私は、掘って確かめることにしたの。', 'Nobody knows why. So I decided to dig and find out.') },
      { face: 'wave', text: t('着いたよ、[[はじまりの国 Lime]]！ ……あ、うん。もちろん商売が先だよ？', 'We’re here — [[Lime, the first land]]! …Oh, right. Business comes first, of course.') },
    ],
    ok: () => t('看板を立てる', 'Put up our sign'),
  },
];
