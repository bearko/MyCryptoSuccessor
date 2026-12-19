/**
 * 束 Q（W4S）：第 4 章「分け合った人々」（Epic。第 2 幕の終わり）。findings/R8_story.md 6-4 の ★。
 * 分け合いの町 → 帳面の原本（徴収は分け合いの帳面の続き）→（使者：diplo.ts の meetPages）→ 問い 2 の答え →
 * 雲の向こうの都（最悪の状況）→ 最後の決断「分けてから、進む」。第 5 章の題のカードは第 5 章の束が出す。
 */
import { t } from "../../../i18n";
import type { StoryPage, StoryScene } from "../story";
import { TACTICIAN, asset, chief, mine, officer } from "./cast";

/** 分け合いの帳面の絵（上に出す。開いた版） */
const ledger = (): HTMLElement => {
  const img = document.createElement("img");
  img.src = asset("island/story/ledger_1.png");
  img.alt = "";
  img.draggable = false;
  img.style.cssText =
    "width:192px;height:192px;image-rendering:pixelated;display:block;margin:0 auto";
  return img;
};

/** 4-6：都のことを語る町の長の 1 行（その人の声で） */
const CAPITAL_WORD: Record<string, () => string> = {
  e1: () =>
    t(
      "都へ行くがか。あそこは名前だけで売るようになって、町との行き来が細ったがよ。",
      "Off to the capital? It took to selling on its name alone, and its ties to the towns wore thin.",
    ),
  e2: () =>
    t(
      "都は、名ばかりで売るようになった。町とのえにしが細り、半ば霧の中じゃ。",
      "The capital sells on its name now. Its bonds with the towns grew thin; it is half in the mist.",
    ),
  e3: () =>
    t(
      "都の灯は、年ごとに減っています。名前だけで売るようになり、町との行き来が細ったのです。",
      "The capital’s lights dim each year. It sold on its name alone, and its ties to the towns wore thin.",
    ),
};

export const CH4: StoryScene[] = [
  {
    // 4-1 分け合いの町：3 回目の災害のあと（c3-7 のすぐあと・到着の案内の前）。題のカード
    id: "c4-1",
    chapter: 4,
    title: () => t("分け合いの丘", "The hill of sharing"),
    on: { k: "rankup", tier: "E", at: "after" },
    card: {
      no: () => t("第 4 章", "Chapter 4"),
      title: () => t("分け合った人々", "The People Who Shared"),
    },
    pages: () => [
      mine(
        t(
          "ここは、裂けたあとに人が集まった丘。……静かな町だね。",
          "This is the hill where people gathered after the rift. …A quiet town.",
        ),
        "smile",
      ),
      mine(
        t(
          "この町では[[復刻品]]が[[骨董]]として高く売れるの。他社の店は[[買収]]もできるよ。",
          "Here [[revivals]] sell high as [[antiques]]. Rival shops can even be [[acquired]].",
        ),
      ),
    ],
  },
  {
    // 4-2 帳面の原本：Epic の町で 2 回目の締め
    id: "c4-2",
    chapter: 4,
    title: () => t("分け合いの帳面", "The ledger of sharing"),
    on: { k: "month", tier: "E", n: 2 },
    pages: (): StoryPage[] => [
      officer(
        t(
          "殿。協定書の綴りの、いちばん古い 1 冊をお目にかけまする。",
          "My lord. Allow me to show you the oldest volume of our agreements.",
        ),
        { el: ledger },
      ),
      officer(
        t(
          "表紙は『[[分け合いの帳面]]』。持つ物を書き出し、足りぬ者へ分ける。",
          "Its title: [[The Ledger of Sharing]]. Write down what you hold; give to those who lack.",
        ),
        { el: ledger, stop: true },
      ),
      mine(
        t(
          "じゃあ、流されたんじゃなくて……分けてたの？ 私たちのお金。",
          "So our money wasn’t washed away… it was shared?",
        ),
        "face",
      ),
      officer(
        t(
          "帳面の上では明らかです。貴店の 3 度の徴収で、町々の屋根が直り申した。",
          "The ledgers are clear. Your three levies put roofs back on many towns.",
        ),
      ),
    ],
  },
  {
    // 4-5 問い 2 の答え：はじめての使者のあと
    id: "c4-5",
    chapter: 4,
    title: () => t("問い 2 の答え", "The answer to Question 2"),
    on: { k: "envoy" },
    pages: () => [
      mine(
        t(
          "[[問い 2]]、解けた！ 4 つしか無いんじゃなくて、見えなくなってただけ。",
          "[[Question 2]], solved. There aren’t only four — the rest were just out of sight!",
        ),
        "sparkle",
        { stop: true },
      ),
      mine(
        t(
          "灯をともして、約束を守れば、また見える。……ノートが足りないよ。",
          "Light the beacon, keep your word, and they reappear. …I need a bigger notebook.",
        ),
        "joy",
      ),
    ],
  },
  {
    // 4-6 雲の向こうの都：Legendary の調査依頼状を受け取った発表のあと（最悪の状況）
    id: "c4-6",
    chapter: 4,
    title: () => t("雲の向こうの都", "The capital beyond the clouds"),
    on: { k: "present", tier: "E" },
    when: (s) => !!s.letters?.includes("L"),
    pages: (s) => {
      const sec = s.sector ?? "e1";
      return [
        chief(sec, (CAPITAL_WORD[sec] ?? CAPITAL_WORD.e1)()),
        officer(
          t(
            "切れた相手は霧の向こう。帳面の見立てでは、次の揺れで裂け目がもう一度開きまする。",
            "What is cut off sinks into the mist. By the ledgers, the next quake reopens the rift.",
          ),
        ),
        mine(
          t(
            "行かなきゃ、都ごと消える。でも進めば 4 回目、いちばん大きいのが来る。",
            "If we don’t go, the capital vanishes. If we do, the fourth quake comes — the biggest.",
          ),
          "face",
          { stop: true },
        ),
        mine(
          t(
            "……掘るの、やめようか。答えなんて、もういいよ。",
            "…Should we stop digging? I don’t need answers anymore.",
          ),
          "teary",
        ),
      ];
    },
  },
  {
    // 4-7 最後の決断：分けてから、進む（4-6 のすぐあと）
    id: "c4-7",
    chapter: 4,
    title: () => t("分けてから、進む", "Share first, then go"),
    on: { k: "present", tier: "E" },
    when: (s) => !!s.letters?.includes("L"),
    pages: () => [
      {
        who: TACTICIAN,
        role: t("見習い", "Apprentice"),
        text: t(
          "先に、置いてきた町へ人とお金を回してはいかがと存じます。",
          "Might I suggest sending people and money to the towns we left behind first?",
        ),
      },
      mine(
        t(
          "石板のとおり、分けてから進む。……うん、それなら私も行く。",
          "Share first, then go — just like the tablets say. …Okay. Then I’m coming too.",
        ),
        "smile",
        { stop: true },
      ),
    ],
  },
];
