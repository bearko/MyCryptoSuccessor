/**
 * 束 Q（W4S）：第 3 章「栄えすぎた国」（Rare。物語の真ん中）。findings/R8_story.md 6-3 の ★。
 * ひしめく町 → はじめての部長 → 値札の戦い → 真ん中の明かし（問い 1 の答え・言い伝えの竜）→ 進出の前（第 3 回）→（3 回目の災害）→ 裂け目は、ここから。
 * 竜は「言い伝え」として、町の長の言葉だけで出す（いるとは言い切らない）。
 */
import { t } from "../../../i18n";
import type { StoryScene } from "../story";
import { WARRIOR, chief, crew, mine, officer } from "./cast";

/** 発表を済ませた Rare の町の数 */
const rareDone = (s: { presented: string[] }) =>
  s.presented.filter((x) => x.startsWith("r")).length;

export const CH3: StoryScene[] = [
  {
    // 3-1 ひしめく町：2 回目の災害のあと（c2-8 のすぐあと・到着の案内の前）。題のカード
    id: "c3-1",
    chapter: 3,
    title: () => t("ひしめく町", "A crowded town"),
    on: { k: "rankup", tier: "R", at: "after" },
    card: {
      no: () => t("第 3 章", "Chapter 3"),
      title: () => t("栄えすぎた国", "The Land That Thrived Too Much"),
    },
    pages: () => [
      mine(
        t(
          "また一から。……でも、こんどは提案してくれる人がいるよ。",
          "Starting over again. …But this time, people bring us proposals.",
        ),
        "smile",
      ),
      mine(
        t(
          "この町は店がひしめいてる。お客さんは[[近くの店]]へ行くから、[[商圏]]の地図で場所を選ぼう。",
          "Shops crowd this town. Customers go to the [[nearest store]], so pick your spot on the [[trade area]] map.",
        ),
      ),
    ],
  },
  {
    // 3-2 はじめての部長
    id: "c3-2",
    chapter: 3,
    title: () => t("はじめての部長", "The first division head"),
    on: {
      k: "fn",
      test: (s) => !!s.flags.headEver || s.staff.some((x) => !!x.heads?.length),
    },
    pages: () => [
      mine(
        t(
          "部長さんが回して、あなたは決める。なんだか、それらしくなってきたね。",
          "The head runs it, and you decide. It’s starting to look the part.",
        ),
        "joy",
      ),
    ],
  },
  {
    // 3-3 値札の戦い：石板「奪い合い」を読んだあと
    id: "c3-3",
    chapter: 3,
    title: () => t("値札の戦い", "The price-tag war"),
    on: { k: "tablet", id: "tab_r2a" },
    pages: () => [
      {
        npc: {
          name: t("他社の店主", "A rival shopkeeper"),
          img: "island/story/elder_rival.png",
        },
        text: t(
          "あんたの店が大きくなるたび、うちの客が減る。商売だ、恨みはしないがね。",
          "Every time your shop grows, I lose customers. That’s business — no hard feelings.",
        ),
      },
      mine(
        t(
          "……石板の「奪い合い」と、同じ絵だ。",
          "…It’s the same picture as the tablet’s “scramble.”",
        ),
        "face",
        { stop: true },
      ),
    ],
  },
  {
    // 3-4 真ん中の明かし：2 つ目の Rare の町の発表のあと（問い 1 の答え）
    id: "c3-4",
    chapter: 3,
    title: () => t("問い 1 の答え", "The answer to Question 1"),
    on: { k: "present", tier: "R" },
    when: (s) => rareDone(s) >= 2,
    pages: (s) => {
      const sec = s.sector ?? "r3";
      return [
        mine(
          t(
            "奪い合って、休まず作らせて、掘りすぎた。それが、Lime が荒れたわけ。",
            "They scrambled, overworked, and dug too deep. That’s why Lime fell.",
          ),
        ),
        chief(
          sec,
          t(
            "世界を 9 つにしたのは、よその誰かではない。この国の、栄えすぎだよ。",
            "No outsider split the world in nine. This land’s own excess did.",
          ),
        ),
        chief(
          sec,
          t(
            "年寄りは言う。大地の[[竜]]が、ひとり占めの重さで身じろぎした、とな。",
            "The old folk say the [[dragon]] of the earth stirred under the weight of hoarding.",
          ),
        ),
        mine(
          t(
            "私、ずっと「あと 1 層だけ」って言ってた。進むたびに、揺れてたのに。",
            "I kept saying “just one more layer.” And every time we moved up, it shook.",
          ),
          "face",
          { stop: true },
        ),
      ];
    },
  },
  {
    // 3-5 進出の前：第 3 回
    id: "c3-5",
    chapter: 3,
    title: () => t("3 度目の書式", "The third set of forms"),
    on: { k: "rankup", tier: "E", at: "before" },
    pages: () => [
      officer(
        t(
          "第 3 回。帳面の上では、もう偶然とは申せませぬ。",
          "The third time. By the ledgers, it can no longer be called chance.",
        ),
      ),
      mine(
        t("……わかってる。それでも、行く。", "…I know. We’re going anyway."),
        "cross",
      ),
    ],
  },
  {
    // 3-7 裂け目は、ここから：3 回目の災害のあと
    id: "c3-7",
    chapter: 3,
    title: () => t("裂け目は、ここから", "The rift began here"),
    on: { k: "rankup", tier: "E", at: "after" },
    pages: () => [
      mine(
        t(
          "ごめんね。私が掘りたいって言ったから、3 回も。",
          "I’m sorry. Because I wanted to dig, it happened three times.",
        ),
        "cry",
        { stop: true },
      ),
      crew(
        WARRIOR,
        t(
          "謝ることないっす！ 掘らなきゃ、わけも分からないままだったっす。",
          "No need to apologize! Without digging, we’d never know why.",
        ),
      ),
      mine(
        t(
          "……うん。わけは分かった。次は、どう立て直したかを掘る。",
          "…Right. Now we know why. Next, we dig up how they rebuilt.",
        ),
        "smile",
      ),
    ],
  },
];
