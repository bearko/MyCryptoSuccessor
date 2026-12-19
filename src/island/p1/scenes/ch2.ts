/**
 * 束 Q（W4S）：第 2 章「つながっていた道」（Uncommon）。findings/R8_story.md 6-2 の ★。
 * 一からの朝 → 町を預ける → はじめて人に任せる → 2 つの問いが立つ → 進出の前（第 2 回）→（2 回目の災害）→ 道は、どこで切れたのか。
 */
import { t } from "../../../i18n";
import type { StoryScene } from "../story";
import { TACTICIAN, mine, officer } from "./cast";

/** その町（Uncommon）で読んだ石板の数 */
const uTablets = (s: { tablets?: string[] }) =>
  (s.tablets ?? []).filter((x) => x.startsWith("tab_u")).length;

export const CH2: StoryScene[] = [
  {
    // 2-1 一からの朝：1 回目の災害のあと（c1-8 のすぐあと・到着の案内の前）。題のカード
    id: "c2-1",
    chapter: 2,
    title: () => t("一からの朝", "Starting from scratch"),
    on: { k: "rankup", tier: "U", at: "after" },
    card: {
      no: () => t("第 2 章", "Chapter 2"),
      title: () => t("つながっていた道", "The Roads That Once Connected"),
    },
    pages: () => [
      mine(
        t(
          "支度金で、また一から。……前よりお金は少ないけど、前より人がいるよ。",
          "Starting over on the grant. …Less money than before, but more people.",
        ),
        "smile",
      ),
    ],
  },
  {
    // 2-2 町を預ける：被災した町の復興を、はじめてヒーローに任せたとき
    id: "c2-2",
    chapter: 2,
    title: () => t("町を預ける", "Entrusting a town"),
    on: {
      k: "fn",
      test: (s) =>
        (s.resets?.length ?? 0) > 0 &&
        s.staff.some((x) => x.task === "manager"),
    },
    pages: () => [
      mine(
        t(
          "前の町は預けたよ。……手を離すって、ちょっとこわいね。",
          "The old town is in good hands now. …Letting go is a little scary.",
        ),
        "face",
      ),
      mine(
        t(
          "でも、見てて。あの人たちの仕事、私たちより速いかも。",
          "But watch. They might work faster than we do.",
        ),
        "wink",
      ),
    ],
  },
  {
    // 2-4 仕事を任せる：はじめてチームリーダーを置いたとき
    id: "c2-4",
    chapter: 2,
    title: () => t("はじめて任せる", "The first time you delegate"),
    on: { k: "fn", test: (s) => s.staff.some((x) => x.task === "lead") },
    pages: () => [
      mine(
        t(
          "任せるって、手を離すことじゃなくて、目を上げることなんだね。",
          "Delegating isn’t letting go. It’s lifting your eyes.",
        ),
        "smile",
      ),
    ],
  },
  {
    // 2-3 問いが立つ：Uncommon の石板を 2 枚読んだあとの締め（研究ノートの頭に「問い 1・問い 2」が出る：digui.ts）
    id: "c2-3",
    chapter: 2,
    title: () => t("2 つの問い", "Two questions"),
    on: { k: "month", tier: "U" },
    when: (s) => uTablets(s) >= 2,
    pages: () => [
      mine(
        t(
          "世界は、もとは 1 つで、いまは 9 つ。なのに地図にあるのは 4 つだけ。",
          "The world was once one; now it’s nine. Yet only four are on any map.",
        ),
        "face",
        { stop: true },
      ),
      mine(
        t(
          "[[問い 1]]なぜ分かれたか、[[問い 2]]残りはどこか。……掘れば分かるよ。",
          "[[Question 1]]: why did it split? [[Question 2]]: where are the rest? …Digging will tell.",
        ),
        "cross",
      ),
    ],
  },
  {
    // 2-6 進出の前：第 2 回
    id: "c2-6",
    chapter: 2,
    title: () => t("また、進んだ日に", "Again, on the day we moved up"),
    on: { k: "rankup", tier: "R", at: "before" },
    pages: () => [
      officer(
        t(
          "第 2 回にござる、書式は前回と同じ。……お顔の色がすぐれませぬな。",
          "The second time. Same forms as before. …You look rather pale.",
        ),
      ),
      mine(
        t(
          "1 回目も、進んだ日だった。……偶然、だよね？",
          "The first time was also the day we moved up. …Coincidence, right?",
        ),
        "teary",
        { stop: true },
      ),
    ],
  },
  {
    // 2-8 道は、どこで切れたのか：2 回目の災害のあと
    id: "c2-8",
    chapter: 2,
    title: () => t("道は、どこで切れたのか", "Where did the road break?"),
    on: { k: "rankup", tier: "R", at: "after" },
    pages: () => [
      mine(
        t(
          "2 回とも、私たちが大きくなった日に揺れた。ノートに書くの、ちょっとこわい。",
          "Both times, it shook the day we grew. I’m a little scared to write it down.",
        ),
        "teary",
        { stop: true },
      ),
      {
        who: TACTICIAN,
        role: t("見習い", "Apprentice"),
        text: t(
          "偶然かどうかは、3 度目を見てから決めればよいと存じます。",
          "I believe we can judge whether it’s chance after a third time.",
        ),
      },
      mine(
        t(
          "うん。Lime がなぜ荒れたのか。次の町に、きっと埋まってる。",
          "Right. Why did Lime fall to ruin? The answer must be in the next town.",
        ),
        "smile",
      ),
    ],
  },
];
