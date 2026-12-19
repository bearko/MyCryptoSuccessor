# 物語の場面の足し方（器：束 Q・W2B）

物語（序章〜終章）は、**場面のデータを足すだけ**で出せる。器のコードは触らなくてよい。

| 物 | 場所 |
|---|---|
| 序章（束 Q・W2A） | `src/island/p1/scenes-pro.ts`（場面 `p1`）・出す順 `p1/prologue.ts`（場面 → 看板 → 手引き）・看板の画面 `uix/screens/prologue.ts` |
| 場面の中身（ここに足す） | `src/island/p1/scenes.ts` の `SCENES`（起動のあとで読む束。章ごとに長くなったら `p1/scenes/<章>.ts` に分けて、ここで並べる） |
| 型・登録・きっかけ・見た記録（DOM なし） | `src/island/p1/story.ts` |
| 出す順番・題のカード → 会話 → 見たあと | `src/island/p1/main.ts` の `storyCheck`・`playScene`・`storyThen` |
| 画面（題のカード・石板を読む・あゆみ） | `src/island/uix/screens/story.ts`・`story.css`（はじめて開くときに読む束） |
| 会話の部品（自動・とばす・ログ・表情・npc） | `src/island/uix/screens/talk.ts`（`docs/ISLAND_UIX.md`「画面：会話」） |
| テスト | `tests/island-story.test.ts`（登録・きっかけ・見た記録・セーブ・**場面の文の決まり**）・`tests/island-story-talk.test.ts`（会話の部品） |

## 1. いちばん短い書き方

```ts
// src/island/p1/scenes.ts の SCENES に 1 つ足す
{
  id: 'c1-1',                                   // 変えない（見た記録に残る）。章の頭の字＋番号
  chapter: 1,                                   // 0 序章・1〜5 第 n 章・6 終章（あゆみの見出し）
  title: () => t('はじまりの町', 'The first town'),   // あゆみに出す題
  on: { k: 'arrive', sector: 'c2' },            // きっかけ（下の表）
  card: { no: () => t('第 1 章', 'Chapter 1'), title: () => t('はじまりの町', 'The First Town') }, // 題のカード（無くてよい）
  pages: (s) => [
    { face: 'sparkle', text: t('…', '…') },     // マインちゃん（表情つき）
    { chief: 'c2', text: t('…', '…') },         // その町の町の長
    { who: 10003, role: t('見習い', 'Apprentice'), text: t('…', '…') }, // ヒーロー
  ],
  ok: () => t('つづける', 'Continue'),          // 最後の枚のキー（無ければ「つづける」）
  after: (s) => { /* 見たあとに 1 回だけ（とばしても）。旗を立てる・ニュースを足す など */ },
},
```

確かめ：`islandDebug.story.play('c1-1')`（記録は変えずに出す。`{ mark: true }` で本番と同じに記録も残す）・`islandDebug.story.list()`・`islandDebug.story.due()`・`islandDebug.story.ayumi()`。

## 2. きっかけ（`on`）

まだ見ていない場面だけが出る。`sector`・`tier` などを書かなければ、どれでも合う。

| `k` | いつ | 指定できること |
|---|---|---|
| `tut` | 手引きの段にいるとき（手引きのあいだは、これだけが出る） | `step`：`TUT` の id（`'workshop'`・`'craft'`…） |
| `month` | 月次報告を閉じたあと（月末ポーズの中） | `n`（その町で n 回目の締めから）・`sector`・`tier` |
| `arrive` | 新しい町に着いた（到着の案内のあと） | `sector`・`tier` |
| `present` / `conquer` | 研究成果を発表した／町を制覇した（札を閉じたあと） | `sector`・`tier` |
| `rankup` | `at: 'before'`＝災害の演出の**前**（その場で出してから演出へ）／`'after'`＝演出のあと・到着の案内の**前**（その場で出す。同じきっかけの場面が続けば、並べた順に続けて出す：章の終わり → 次の章の題のカード） | `tier`（上がった先） |
| `tablet` | 大きな石板を閉じたあと | `id`（`TABLETS` の id：`'tab_c1'`…） |
| `envoy` | はじめての使者の会話とカードのあと | `land` |
| `fn` | 何も開いていないとき、状態を見て決める | `test: (s) => boolean`（状態だけで決める純粋な関数） |

- さらに絞るときは `when: (s) => …`（false なら出さない。待ちの列からも外れる）。
- 出す順：来た順。**会話の列・月次報告・カード・ほかの窓・移動・災害の演出・手引きのあいだは待つ**（会話の器 `talk` と同じ決まり `talkWaits`）。
- `dev: true`：ふだんは出さない（確かめの口からだけ）。

## 3. 枚（`pages`）の書き方

| 項目 | 意味 |
|---|---|
| `text` | `t('日本語', 'English')`。**1 枚 60 字まで・文は 2 つまで**（5 字までの合いの手は数えない）。固有名詞は `[[ ]]` で色 |
| 話す人 | 何も書かない＝マインちゃん／`who`（ヒーローの id）＋`role`（肩書き）／`chief`（セクタの id：その町の町の長）／`npc: { name, img, role? }`（img は public からのパスか、絵を借りるヒーローの id）／`crest`（使者：ランドの id） |
| `face` | マインちゃんの表情：`talk`（話す。口とまばたきが動く）・`smile`（腕組みの笑顔）・`cross`（腕組み）・`up`（両手上げ）・`wave`（手を振る）・`face`（顔に手）・`wink`・`joy`（笑顔）・`sparkle`（きらめき）・`cry`（泣く）・`teary`（涙目）・`greet`（あいさつ）。無ければ、最後の枚は `smile`・ほかは `talk` |
| `noFace` | 声だけ（絵を出さない） |
| `stop` | 「とばす」がここで止まる（見せたい 1 枚）。`button`・`focus` のある枚でも止まる |
| `el`・`show`・`focus`・`button` | 今の会話と同じ（上の絵・囲む所・その枚だけのキー） |

選ばせたいときは、会話のあとにカードを出す（今の使者と同じ形）。

## 4. 決まり（テストが見張る）

- id はぶつからない（`addScenes` が止める）・公開したあとは変えない。
- 見た記録は `s.story?.seen`（会社のもの。無くてよい項目なので**セーブの版は上げない**）。場面は**始まった時点で「見た」**になる（とばしても・途中で閉じても）。見た場面は研究ノートの「あゆみ」から読み返せる（読み返しでは `after` は起きない）。
- 場面の中身（`scenes.ts`）と物語の画面（`uix/screens/story.ts`）は起動の束に入れない（`scripts/qa/start-bundle.mjs` の「あとから読みうる束」）。
- 画面の文は全部 `t()`（`npm run i18n:check`）。

## 5. 題のカード・石板

- 題のカード：`card: { no, title }`。画面いっぱい・2 秒（押すと飛ばす）・動きを減らすと止まった絵。地は MCH の背景 `Image/Backgrounds/2405.png` を 1/5 に縮めて 16 色にした絵（`scripts/sync-assets.mjs` の `titleCard`・カタログの `titleBg`）。
- 石板：発掘終了の札が出たあと、その回の石板を 1 枚ずつ、時間を止めて大きく読む（発掘の作業中に開いても、残り時間とゲームの時間は止まる）。大きな絵は `p1/digui.ts` の `TABLET_ART` に `{ 'tab_c1': 'island/story/tablet_c1.png' }` のように足す（無いあいだは今の 32px の板を 5 倍）。
