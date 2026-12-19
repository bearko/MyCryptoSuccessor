/**
 * 束 Q（W4S）：第 1 章「はじまりの町」（Common）。findings/R8_story.md 6-1 の ★。
 * 役所の手紙（発掘の許可）→ はじめての石板 → はじめての制覇 → 低いうなり → 進出の前の役人 →（1 回目の災害）→ 残ったもの。
 * 影（町の長）のことは、はじめての研究成果の発表の 1 枚目で言う（digmeet.ts の presentPages）。
 */
import { t } from "../../../i18n";
import type { StoryScene } from "../story";
import { ARTIST, chief, crew, mine, officer, seen, town } from "./cast";

/** 町の長の祝いの 1 行（町を制覇したとき。見守る影が、いまの町を見て言う。社長とは呼ばない） */
export const CHIEF_CHEER: Record<string, () => string> = {
  c1: () =>
    t(
      "いい店だ。この町の者は、また自分の手で作りはじめたぞ。",
      "A fine shop. People here have begun making things with their own hands again.",
    ),
  c2: () =>
    t(
      "湖にまた舟が出た。……計算より早かったな。",
      "Boats are back on the lake. …Sooner than I calculated.",
    ),
  c3: () =>
    t(
      "槌の音が戻ったわい。丘のにぎわいは、音で分かる。",
      "The hammers ring again. You can hear a hill come alive.",
    ),
  c4: () =>
    t(
      "ええがや、ええがや！ 通りに人が戻ってきたがや。",
      "Fine, fine! The streets are full of folk again!",
    ),
  c5: () =>
    t(
      "ええ人だかりどすなあ。お祭りの晩みたいやわ。",
      "Such a crowd. It feels like a festival night.",
    ),
  c6: () =>
    t(
      "よいしょっと！ 畑にも店にも、人が戻ったぞ！",
      "Heave-ho! People are back in the fields and the shops!",
    ),
  c7: () =>
    t(
      "通りに灯が増えました。ひとこと、書き添えさせてくださいまし。",
      "More lamps line the street. Allow me to write a line about it.",
    ),
  c8: () =>
    t(
      "よい競い合いでした。町の皆が、少しずつ得をしましたよ。",
      "A good rivalry. Everyone in town came out a little ahead.",
    ),
  u1: () =>
    t(
      "港に荷が戻りました。この先にも、必ず道はあります。",
      "Cargo is back in the harbor. There is always a route beyond.",
    ),
  u2: () =>
    t(
      "見事。この道に、また荷車の音が戻り申した。",
      "Well done. Cartwheels roll on this road once more.",
    ),
  u3: () =>
    t(
      "こいつは面白い！ 坂に人が上ってくるじゃねえか。",
      "Now this is fun! Folks are climbing the hill again!",
    ),
  u4: () =>
    t(
      "機の音が戻りましたね。ひとこと、歌にしてみましょうか。",
      "The looms sing again. Shall I make a poem of it?",
    ),
  u5: () =>
    t(
      "うむ。急かずに、よう続けたのう。",
      "Good. You kept at it without rushing.",
    ),
  r1: () =>
    t(
      "門の前に、また人の列ができましたよ。良い眺めです。",
      "There is a line at the gate again. A fine sight.",
    ),
  r2: () =>
    t(
      "勝ったな。休める店が残った。働く者には、それが何よりだ。",
      "You won — and left shops where people can rest. That matters most to workers.",
    ),
  r3: () =>
    t(
      "灯がついたな。……今度は、掘りすぎぬことだ。",
      "The lights are on. …This time, don’t dig too deep.",
    ),
  r4: () =>
    t(
      "帆を上げた店があるな。港が、少しにぎやかになったぜ。",
      "A shop has raised its sails. The port’s a bit livelier.",
    ),
  e1: () =>
    t(
      "ええ町になったぜよ。皆で持ち寄った分、皆に返っちゅう。",
      "A good town now. What everyone brought, everyone gets back.",
    ),
  e2: () =>
    t(
      "……そう見えた。畑も店も、よう実ったのう。",
      "…As I foresaw. Fields and shops alike bear fruit.",
    ),
  e3: () =>
    t(
      "測ってみればわかります。この町の灯は、去年より多い。",
      "Measure it and you’ll see: this town has more lights than last year.",
    ),
};

export const CH1: StoryScene[] = [
  {
    // 1-1 役所の手紙：発掘との出会い（main.ts の meet が、この場面をその場で出す。自分では出ない）
    id: "c1-1",
    chapter: 1,
    title: () => t("役所からの手紙", "A letter from the office"),
    on: { k: "fn", test: () => false },
    card: {
      no: () => t("第 1 章", "Chapter 1"),
      title: () => t("はじまりの町", "The First Town"),
    },
    // 文は digmeet.ts の MEET_LINES と同じ（場面の中身が読めていないときは、本体がそちらを会話で出す。テストが同じかを見る）
    pages: () => [
      officer(
        t(
          "ランド復興局より。貴店を、荒れ地の[[発掘]]と[[復興]]の担い手に任ずる。",
          "From the Land Recovery Office: your store is hereby charged with [[digging]] and [[reviving]] the wastelands.",
        ),
        { stop: true },
      ),
      mine(
        t(
          "[[発掘許可]]だ！ 荒れ地の下の昔の Lime を掘れば、[[遺物]]も出るし町も立て直せるよ。",
          "Our [[dig permit]]! Dig up old Lime under the wasteland — find [[relics]] and rebuild the town.",
        ),
        "sparkle",
      ),
      mine(
        t(
          "光ってる[[荒れ地]]をタップして、掘ってみよう！ ……ノート、ノートっと。",
          "Tap the glowing [[wasteland]] and dig! …Notebook, notebook.",
        ),
        "wink",
      ),
    ],
    ok: () => t("わかった", "Got it"),
  },
  {
    // 1-2 はじめての石板（大きな石板を閉じたあと）
    id: "c1-2",
    chapter: 1,
    title: () => t("はじめての石板", "The first tablet"),
    on: { k: "tablet" },
    pages: () => [
      mine(
        t(
          "[[石板]]だ……！ 昔の人が、次の誰かのために書き残したんだよ。",
          "A [[tablet]]…! Someone long ago wrote this for whoever came next.",
        ),
        "sparkle",
      ),
      mine(
        t(
          "ノートに写しとくね。……あと 1 層だけ、掘ってみてもいい？",
          "I’ll copy it into my notebook. …Just one more layer, okay?",
        ),
        "wink",
      ),
    ],
  },
  {
    // 1-4 はじめての制覇：町の長（影）の祝い → マインちゃん
    id: "c1-4",
    chapter: 1,
    title: () => t("はじめての制覇", "The first conquest"),
    on: { k: "conquer" },
    pages: (s) => {
      const sec = s.sector ?? "c1";
      return [
        chief(sec, (CHIEF_CHEER[sec] ?? CHIEF_CHEER.c1)()),
        mine(
          t(
            "いまの言葉、ノートに書いとくね。この町に、お店がひとつ根づいたよ。",
            "I’m writing that down. A shop has taken root in this town.",
          ),
          "joy",
        ),
      ];
    },
  },
  {
    // 1-5 低いうなり：Uncommon の調査依頼状を持って、Common の町で締めたとき
    id: "c1-5",
    chapter: 1,
    title: () => t("低いうなり", "A low rumble"),
    on: { k: "month", tier: "C" },
    when: (s) => !!s.letters?.includes("U"),
    pages: () => [
      town(
        t(
          "ゆうべ、地の底から低い音がしたんだって。",
          "They say a low sound came up from underground last night.",
        ),
      ),
      mine(
        t(
          "……聞こえた？ ううん、気のせいだよね。次は [[Uncommon]]！",
          "…Did you hear it? No — must be my imagination. Next, [[Uncommon]]!",
        ),
        "face",
      ),
    ],
  },
  {
    // 1-6 進出の前：役人がはじめて顔を出す（災害の演出の前）
    id: "c1-6",
    chapter: 1,
    title: () => t("進めば、揺れる", "Go forward, and the ground shakes"),
    on: { k: "rankup", tier: "U", at: "before" },
    pages: () => [
      officer(
        t(
          "ランド復興局の石田にござる。上の町へ進めば、揺れまする。",
          "Ishida, of the Land Recovery Office. Move up, and the ground will shake.",
        ),
      ),
      officer(
        t(
          "これまで一度の例外もござらぬ。帳面の上では明らかです。",
          "There has never been an exception. The ledgers are clear.",
        ),
        { stop: true },
      ),
      mine(
        t(
          "……揺れる？ でも、もう決めたんだもん。行こう。",
          "…Shake? But we’ve decided. Let’s go.",
        ),
        "cross",
      ),
    ],
  },
  {
    // 1-8 残ったもの：1 回目の災害のあと（到着の案内の前）
    id: "c1-8",
    chapter: 1,
    title: () =>
      t("残ったのは、人とノート", "What remained: people and a notebook"),
    on: { k: "rankup", tier: "U", at: "after" },
    pages: () => [
      mine(
        t(
          "……ぜんぶ、流されちゃった。お店も、町も。",
          "…It’s all gone. The shops, the towns.",
        ),
        "teary",
        { stop: true },
      ),
      crew(
        ARTIST,
        t(
          "建物は流されても、手は作り方をおぼえてるんだよなあ。",
          "The buildings washed away, but my hands still remember how.",
        ),
      ),
      mine(
        t(
          "うん。ノートと、みんなは残ってる。続きは、次の町に埋まってるよ。",
          "Right. The notebook and all of you are still here. The rest is buried in the next town.",
        ),
        "smile",
      ),
    ],
  },
];

/** 町を制覇したときの、町の長の祝い（はじめての制覇は c1-4 が出す。2 つ目の町から） */
export const CHEERS: StoryScene[] = Object.keys(CHIEF_CHEER).map(
  (sec): StoryScene => ({
    id: `cq-${sec}`,
    chapter: sec[0] === "c" ? 1 : sec[0] === "u" ? 2 : sec[0] === "r" ? 3 : 4,
    title: () => t("町の長の祝い", "The town head’s blessing"),
    on: { k: "conquer", sector: sec },
    when: (s) => seen(s, "c1-4"),
    pages: () => [chief(sec, CHIEF_CHEER[sec]())],
  }),
);
