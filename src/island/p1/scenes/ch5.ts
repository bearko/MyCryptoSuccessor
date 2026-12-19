/**
 * 束 Q・W4C：第 5 章「王のいない都」（Legendary。第 3 幕）。findings/R8_story.md 6-5 の ★（5-1・5-2・5-3）。
 * 5-4 都の石板は TABLETS（tab_l1a・tab_l1b）を読む場面そのもの。5-6 都の制覇のあとは終章の束（F1）がつなぐ。
 * 遊びの側（3 幕の総力戦）は p1/capital.ts。
 */
import { t } from '../../../i18n';
import type { StoryScene } from '../story';
import { WARRIOR, chief, crew, mine, officer } from './cast';

/** 老舗の主（元祖ヤマピー堂）の絵：商人のレプリカ */
const OLD_SHOP_IMG = 12041;

export const CH5: StoryScene[] = [
  {
    // 5-1 4 回目の揺れ：都への進出の前（このあと短い揺れと「残ったもの＝全部」の札）
    id: 'c5-1',
    chapter: 5,
    title: () => t('4 回目の揺れ', 'The fourth quake'),
    on: { k: 'rankup', tier: 'L', at: 'before' },
    card: { no: () => t('第 5 章', 'Chapter 5'), title: () => t('王のいない都', 'The Kingless Capital') },
    pages: () => [
      officer(t('揺れは来申した。されど、先に分けたゆえ、裂けておりませぬ。', 'The quake has come. Yet because you shared first, nothing has split.')),
      crew(WARRIOR, t('看板、こんどは自分で担いで来たっす！', 'This time I carried the sign myself!')),
    ],
  },
  {
    // 5-2 王のいない都：都に着いたとき（到着の案内のあと）
    id: 'c5-2',
    chapter: 5,
    title: () => t('空いた席', 'The empty seat'),
    on: { k: 'arrive', sector: 'l1' },
    pages: () => [
      mine(t('ここが都……。看板は立派だけど、物を作る音がしないね。', 'So this is the capital… Fine signboards, but no sound of anything being made.'), 'face'),
      chief('l1', t('ようこそ。私はこの都の長の、影です。王ではありません。', 'Welcome. I am the shadow of this capital’s head — not its king.')),
      { ...chief('l1', t('いちばん高い席は、空けてあります。座る者ではなく、継ぐ者を待って。', 'The highest seat stands empty, waiting not for one who sits, but for one who inherits.')), stop: true },
    ],
  },
  {
    // 5-3 名前で売る店：都の他社と初めて順位を比べた締めのあと
    id: 'c5-3',
    chapter: 5,
    title: () => t('名前で売る店', 'Shops that sell by name'),
    on: { k: 'month', n: 1, sector: 'l1' },
    pages: () => [
      { npc: { name: t('元祖ヤマピー堂の主', 'Master of Original Yamapi-do'), img: OLD_SHOP_IMG }, text: t('うちは名前で売っております。作り方は、先々代までは知っておりましたが。', 'We sell by our name. How it’s made — my grandfather’s father knew, I believe.') },
      mine(t('名前だけ継いで、技は継がなかったんだ……。', 'They inherited the name, but not the craft…'), 'teary', { stop: true }),
    ],
  },
];
