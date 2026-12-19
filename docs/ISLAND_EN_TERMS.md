# 英語の用語の表（束 Q・W5E）

画面の文は `t('日本語', 'English')`。英語を足すときは、この表の言い方にそろえる。迷ったら、いまのコードで多い方（`node` で `t(` の組を数えて決めた）。

## 人と呼び名

| 日本語 | 英語 | 決まり |
|---|---|---|
| 社長（プレイヤー） | Chief | 偉人の呼びかけも、役目の札（組織図・経営会議・現場視察）も Chief。President・CEO・Boss は使わない（サリバン・孫策の兄弟など、口調で「ボス」「大将」と呼ぶ人だけ Boss） |
| マインちゃん | Mine-chan | 名札はどこでも Mine-chan（Mine だけにしない）。プレイヤーは you と呼ぶ。終章の最後の 1 行だけ「Let’s go — Chief.」 |
| 偉人 | great figures / the greats | 終章の名札は Great figure。教えの画面は From the greats |
| ヒーロー | hero / heroes | 画面の数・一覧 |
| 見習い（3 人） | Apprentice | MCH Warrior（元気「〜っす」→ 短く勢いよく）・MCH Tactician（きまじめ「〜と存じます」→ I believe / Might I suggest）・MCH Artist（のんびり「〜だなあ」→ I bet / …） |
| 町の長 | town head | 都の長は Head of the capital（文の中は the capital’s head）。影は shadow |
| 部長・事業部長 | head・division head | チームリーダー Team leader・セクター長 Sector head |
| 復興局（ランド復興局）・石田三成 | Land Recovery Office・Officer Ishida | 役人の口調は古風でかたい（hereby・shall・The ledgers are clear.） |
| 他社 | rival | 他社の店は「会社 · 支店」（Green Gate Trading · Main・· Station・· Park Ave・· North side） |
| 店長・職人・買い付け | Shop manager・Crafter・Buyer | 吹き出しの名札は短く（店の名前は下の札に出る） |
| 使者 | envoy | ルビー Ruby・ストロベリー Strawberry・ブルーベリー Blueberry |

## 遊びの言葉

| 日本語 | 英語 |
|---|---|
| 制覇（する） | conquer / Conquered（町を制覇＝conquer the town） |
| 1 位を取る・守る | Take #1・Hold #1 |
| 圧勝 | Landslide |
| 研究成果の発表（する） | present findings / Present findings |
| お題 | target(s) |
| 荒れ地・発掘・掘る | wasteland・dig |
| 出土品・遺物 | find(s)・relic(s) |
| 石板 | tablet |
| 研究ポイント | research points（数のそばは RP） |
| 関所 | gate |
| 都 | the capital（都の総力戦＝The capital showdown・王者＝champion・援軍＝reinforcements・旗艦店＝flagship） |
| 進出 | expand（Expand into Rare） |
| 徴収・支度金 | levy・grant |
| 教え・流儀 | lesson・way（受け継いだ教え＝Lessons inherited） |
| あゆみ | Your journey |
| 次の一手 | Next move（行の頭は Next:） |
| 月次報告・経営会議・提案（書） | Monthly report・board meeting・proposal |
| 受け箱 | Inbox |
| 工房・作業台・お店・倉庫・物流拠点 | workshop・bench・shop・warehouse・depot (hub) |
| 調達・製造・物流・販売 | Buy・Craft・Haul・Sell（① Buy ② Craft ③ Haul ④ Sell） |
| 下の帯のグループ | Business・Growth（戦略）・Strategy（経営企画＝真ん中の大きいキー）・Admin・Base |
| ランク | Common・Uncommon・Rare・Epic・Legendary（Tier と書かない） |

## 書き方

- お金は `12,345 G`（数のあとに空白と G）。研究ポイントは `30 RP`。個数は数だけ（「個」は訳さない：`Units sold rose from 3 to 5`）。
- 月日は `Y1 M5`（上の帯）・文の中は `year 1, month 5`。か月は `mo`（`3 mo`）。
- 順位は `#1`・`Up from #3 to #2`。倍は `×1.3`。
- 引用は “…”・アポストロフィは ’（まっすぐな ' は使わない）。省略は …（... にしない）。
- 会話 1 枚は 120 字まで・文は 2 つを目安（`tests/island-w5e-story-en.test.ts`）。
- 偉人の英語の声は `src/island/p1/heroes/voice_en.json`（よく出る 48 人。口ぐせ・あいさつ・承認・成功・却下・疲れた。1 行 60 字まで）。英語では文を組み立てる日本語の声（語尾の型）は使わない。
- 英語だけの幅の直しは `html[lang='en']`（`i18n.ts` が html の lang を書く）。
