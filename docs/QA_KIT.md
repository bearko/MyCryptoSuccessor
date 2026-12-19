# QA キット（点検と確かめの道具）

画面の点検・撮影・回帰の確かめに使う道具。**ゲームの動きは変えない**（確かめ用の口と道具だけ）。

| 物 | 場所 |
|---|---|
| 状態を「ふつうに遊んできた人の状態」にそろえる | `src/island/p1/qa.ts`（`settle`・`pending`・`storageOf`） |
| 確かめ用の口 | `window.islandDebug` の `load`・`settle`・`pending`（`src/island/p1/main.ts`） |
| 場面ごとのセーブ一式を作る | `scripts/qa/saves.ts`・`tests/qa-saves.test.ts`（ふだんの `npm test` では何もしない） |
| セーブ一式を画面で確かめる | `scripts/qa/saves-check.mjs` |
| 1 枚撮る・操作の前後をコマ送りで撮って並べる | `scripts/qa/shot.mjs`・`scripts/qa/frames.mjs` |
| 全画面の目録 | `scripts/qa/catalog.mjs` |
| チュートリアルを画面の案内に従って最後まで押す | `scripts/qa/tut-run.mjs` |
| 共通の部品（ゲームを開く・セーブを入れる・コマ送り・並べて 1 枚にする） | `scripts/qa/lib.mjs` |
| テスト | `tests/qa-kit.test.ts` |

道具（`scripts/qa/*.mjs`）は Playwright を使う（`npm i -D playwright` か、`NODE_PATH` に入れる）。どの道具も、共通基盤（`https://bearko.games/**`）への通信を断ち、サービスワーカーを止めて開く。

## 1. なぜ settle が要るか

自動プレイ（`scripts/island/sim.ts` の `runOnce`）は画面を通らないので、「見た」の印が立っていない。チュートリアルの段も 0 のまま進む。
その状態をセーブにして画面に読ませると、チュートリアルの途中になり、町に着いたときの会話・部門の紹介・災害の演出・トロフィーのお知らせが続けて出て、目当ての画面を開けない。

`settle(s)` は、**いまの状態でもう出ているはずのもの**だけを「見た」にする（これから先に開くもの＝次のランクの町の紹介などは残る）。
書き換えるのは印だけで、資金・建物・人・在庫・日付・カードの中身は変えない（`tests/qa-kit.test.ts` が確かめる）。2 回かけても同じ。

`pending(s)` は、いま画面に読ませると出るもの（空なら静か）：`tut:<段>`・`buildSheet`（何も建てていないので建築の一覧が開く）・`intro`・`reset`・`roleFix`・`headTalk`・`dept:<紹介>`・`side`・`hireUnlock`・`ranking`・`clear`・`land:<ランク>`・`digMeet:<段>`・`ring:<ランク>`・`board`・`card:<出どころ>`・`lesson`。

### settle が「見た」にする印

| 印（`settle()` の返す名前） | 出るもの | 「見た」にする条件 |
|---|---|---|
| `tut`・`tour`・`craftTalk` | 1 か月目のチュートリアル（会話・指さし・流れの案内） | いつも（段を 99＝終わりに。`tutV` も今の版に） |
| `pfTut` | 共通基盤へチュートリアルの段を送る印 | あれば外す（QA のセーブからは送らない） |
| `ranking` | 最初の月次報告のあとのランキングの紹介 | 月次報告が 1 つ以上 |
| `hq`・`hireUnlocked` | スキルツリーの本社の開放・人事タブをはじめて開いたときの「人材登用」の鍵が外れる演出 | パネルを取っている・人材の募集がある |
| `zoomTip`・`buildCats` | 置くモードの初回のトースト・建築の一覧のカテゴリの鍵が外れる演出 | 自社の建物がある・いま開いているカテゴリ |
| `sectorIntro` | 町に着いたときの会話（到着の案内） | 出店したことのある町ぜんぶ |
| `resets:<町>` | ランクアップの災害の演出 | 記録にある災害ぜんぶ |
| `ruinTalk` | 被災した町に戻ったときの一言 | いまの町に廃墟がある |
| `clearSeen`・`landCommon`〜`landEpic` | はじめての制覇のお祝い・ランド制覇のお祝い | 制覇している・そのランクの町を全部制覇（印だけ。お祝いで入るブランド力は足さない） |
| `digMeet`・`digBranch` | 発掘との出会いの途中の案内・スキルツリーで発掘の枝が雲から出る演出 | 出会いが始まっている（始まる前は、そのまま） |
| `digPeekTip`・`digDeepTip` | 発掘の画面の中の一言 | 掘ったことがある |
| `reviveTalk`・`dungeonTalk`・`museumTalk`・`relicTalk` | 復興・ダンジョン・展示館・復刻品の一言 | 復興した荒れ地・ダンジョン・展示館を建てられる・レシピがある |
| `rings:<ランク>` | スキルツリーの外周が開く演出 | そのランクの町に出店している |
| `side` | 資金が少ないときのバイトの紹介 | 資金が `SIDE.rescue` 以下 |
| `policyAsked` | はじめて提案書を開くときの経営方針の問い | 月次報告が 2 つ以上（提案のカードが届くのは 2 か月目から） |
| `roleFix` | 兼任を外したお知らせ | あれば消す |
| `headTalk`・`headPick` | 部長を置けるようになった一言・はじめて任命するときの一言 | 置けるようになっている・置いたことがある |
| `footTalk`・`acctTalk`・`csTalk`・`salesTalk`・`budgetTalk`・`legalTalk`・`polKnowTalk`・`polSlotTalk` | 部門の紹介（マインちゃんの会話） | `mine.ts` の `deptTalkNext` で「次に出る」ものが無くなるまで |
| `depts` | 新しい部門・理解度の節目のお知らせ | お知らせ待ちがあれば（`dept.ts` の `deptNews`） |
| `pol.news`・`pol.told`・`lessons.fresh`・`cards.auto` | 一度きりのお知らせ（経営方針・全社方針の枠・教え・任せた提案） | たまっていれば |
| `cards.seen:<枚>` | 時間を止めて出すカード | 受け箱の未読ぶんを既読に（受け箱には残る） |
| `diplo.told:<ランド>` | はじめての使者の物語の会話 | 会ったランド |
| `board`（`settle(s, { board: true })` のときだけ） | 開くのを待っている経営会議 | 推奨で決める（自動プレイと同じ `boardAuto`） |

手を付けない印：`redigTalk`・`delegateTalk`・`facNew`・`goalGot`・`flowLines`・`areaShow`・`issueMarks`・`spots`・`firstSale`・`markSeen`・`markFix`・`goal`・`goalMonths`。

**新しい「一度きり」の会話・演出を足したら、`qa.ts` の `settle` と `pending`、この表に足す**（足さないと、セーブ一式を開いたときに出る。`saves-check.mjs` が落ちて気づく）。

### セーブの外の印（localStorage）

| キー | 中身 |
|---|---|
| `mycryptoisland.p1.v2` | セーブ本体（`qa.ts` の `SAVE_KEY`） |
| `successor.trophies` | トロフィーの記録。空のまま進んだセーブを開くと、取れている分のお知らせが続けて出る。`storageOf(s)` が「お知らせ済み・送信済み」の記録を作る |
| `mycryptoisland.p1.guide` | マインちゃんの地図の吹き出し（`off` で切。無ければ入） |
| `mycryptoworkshop.lang` | 言語（`ja`／`en`。無ければブラウザの言語） |
| `isl.uxc.prefs` | 文字の大きさ・動きを減らす・色・会話の速さ・走査線 |
| `mycryptoisland.p1.sound`・`isl.fxLevel`・`mycryptoisland.p1.crowd`・`isl.chartRange` | 音量・演出の量・人通り・グラフの期間 |

## 2. 確かめ用の口（`window.islandDebug`）

```js
islandDebug.load(json)                    // セーブ（文字列か中身）を読み込んで描き直す（「最初から」と同じやり方でその場で読み替える）。読めなければ false
islandDebug.load(json, { reload: true })  // 読み替えてからページを読み直す（起動と同じ道）
islandDebug.settle()                      // いまの状態をそろえる。「見た」にした印の一覧を返す。トロフィーの記録も合わせ、開くのを待っている経営会議は推奨で決める（{ board: false } で残す）
islandDebug.pending()                     // いま出るはずのもの（空なら静か）
islandDebug.screens()                     // 下の帯の画面の一覧（開いている部門 × サブタブ × まとめた画面の部分。menus.ts から）：{ id, dept, sub, part, name, deptName, off }
islandDebug.open(id)                      // 画面を id で開く。開けたら true・開けなければ理由（'needs-land'・'dept-closed'・'no-shop' …）
islandDebug.title()                       // 題の画面を出す（束 Q・W2G。開いている窓・会話は片付ける。［はじめる］［つづきから］でそのまま遊べる）
```

### 題の画面（束 Q・W2G）
起動すると、まず題の画面が出る（［はじめる］／［つづきから］を押すまで時間は止まり、手引き・会話・カードは始まらない）。道具は URL の印で選ぶ：
- `?title=0`：題の画面を出さずに、いままでどおり地図から始める。**`lib.mjs` の `openGame` は既定でこれを付ける**（`shot`・`frames`・`catalog`・`saves-check` はそのまま動く）。
- `?title=1`：同じタブで 1 度通ったあとでも出す。`openGame({ title: true })` はこれを付けて、主役のキー（`.uxo-title .uxo-main`）を押し、題の画面が消えるまで待つ（`passTitle`）。`tut-run.mjs` はこの道（初めての人と同じ）。
- 印が無いとき：題の画面を出す。ただし同じタブで 1 度通ったあとの読み直し（言語の切り替え・`islandDebug.load(…, { reload: true })`）は出さない。
- 自分で開く道具（`/mnt/user-data/outputs/succ-q/kit/qa.cjs` など）は、URL に `?title=0` を付けるか、`.uxo-title .uxo-main` を押してから使う。上の帯（`.uxm-hud`）は題の画面のうしろで先に出来ているので、それを待つだけでは足りない。

`open` の id：`tab.<部門>.<サブタブ>`（まとめた画面の 2 つ目からの部分は、うしろに `.<部分>`。例 `tab.hr.staff.org`）・`shop`（1 軒目）・`shop.<uid>`・`deleg.<部門>`（担当の任命）・`headtalk.<部門>`（部長との会話）・`brand`（ブランド力）。
部長との会話に替わる部門（人事）も、`tab.hr.*` は詳しい画面のほうを開く。

## 3. 場面ごとのセーブ一式

```bash
# 自動プレイ（通常の方針・シード 1）を通しで 1 回回して書き出す
QA_SAVES=<出力先> npx vitest run tests/qa-saves.test.ts
# 画面で確かめて、1 枚ずつ撮る（本番ビルドを配ってから：npm run build && (cd dist && python3 -m http.server 5411)）
node scripts/qa/saves-check.mjs --dir <出力先> --url http://localhost:5411/
```

- `QA_SEED=<数>`・`QA_POLICY=rta|normal|full`・`QA_FIRST=1`（最初の町だけ・数秒）。
- `QA_RAW=<ファイル>`：通しで取っておいた写しの全部を書いておく／`QA_FROM=<ファイル>`：それを読んで、自動プレイを回し直さずに選び直す。
- 書き出す物：`<名前>.json`（セーブ本体）・`<名前>.ls.json`（localStorage に入れる値の組）・`index.json`（一覧）。`saves-check.mjs` が `<名前>.png` と確かめの結果（`check`）を足す。

| 名前 | 節目 | 段 |
|---|---|---|
| `c1_m2`・`c1_m3`・`c1_m4` | 最初の町の 2・3・4 か月目の頭（`c1_m2` はチュートリアル直後） | 計画 |
| `c1_clear` | 最初の町を制覇した月 | 計画 |
| `c2_start` | 2 つ目の町に着いた日（工房を建て始めたところ） | 進行中 |
| `c_mid` | Common の最後の町・月の途中 | 進行中 |
| `u1_start`・`r1_start`・`e1_start` | そのランクの最初の町に着いた日（ランクアップの災害のあと） | 進行中 |
| `u1_mid` | 最初の Uncommon の町のまんなかの月の頭 | 計画 |
| `r1_mid` | 最初の Rare の町で、受け箱に提案があり、予算と経営会議が動いている月の頭 | 計画 |
| `e1_mid` | 最初の Epic の町で、法務・M&A・外交がいちばん動いている月の途中 | 進行中 |
| `e_clear` | 通しの最後（Epic の町を制覇した月の頭） | 計画 |

- **計画**：月の締めの直後。月次報告を閉じたあとと同じく月末ポーズで止まっている。**進行中**：開くと時間が流れる（止めるなら `islandDebug.speed(0)`）。
- 月の途中のセーブは、月の頭の写しを、そろえたあと手を出さずに 10 日進めたもの（自動プレイは月の 10 日目ごろはいつも発掘作業の途中で、その日の写しは読み込むと作業が終わるため）。進行中のセーブは、そのあと 6 日のあいだ時間を止めて出るものが無いことを確かめてから採る。
- 取れない節目は、理由つきで `index.json` の `missing` に出る。
- 自動プレイの進み方は変えない（写しを取るだけ。計測と同じ道を通る）。

`saves-check.mjs` の確かめ：どのセーブも、開いて 3 秒後に ①会話・窓・カード・手引き・画面が出ていない ②地図を指で押すと吹き出しが出る ③下の帯のタブを全部開ける ④JS のエラー 0。

## 4. 撮影の道具

```bash
export QA_SAVES_DIR=<セーブのフォルダ>     # --save に名前だけ書けるように
# 1 枚撮る：セーブを開いて、ページの中で JS を動かして撮る
node scripts/qa/shot.mjs --save r1_mid --do "islandDebug.sub('strategy','props')" --out out/inbox.png
node scripts/qa/shot.mjs --save r1_mid --w 1280 --h 800 --dpr 1 --lang en --out out/map-en.png
node scripts/qa/shot.mjs --save e1_mid --canvas-only --reduce --pause --out out/map.png
# 操作の前後を 50ms ごとに 12 コマ撮って 1 枚に並べる（1 コマ目が操作の直前）
node scripts/qa/frames.mjs --save c1_m3 --tap-sel '.isl-tabbar .isl-tab[data-dept="logistics"]' --n 12 --interval 50 --out out/open.png
```

- 引数は、それぞれのファイルの頭のコメントに。`--url`（既定 `http://localhost:5411/` か `QA_URL`）・`--save`・`--w --h --dpr`・`--lang ja|en`・`--do "<JS>"`・`--wait ms`・`--out`・`--canvas-only`・`--reduce`・`--pause`・`--settle`。
- `shot.mjs` は、`--do` のあと `--wait` だけ待ち、さらに画面の切り替えの幕（網目の幕）が晴れるまで待ってから撮る。JS のエラーは `ERRS [...]` に出す（あれば終了コード 2）。
- `frames.mjs` の既定は**コマ送り**：時間を止めて、JS の時間（Playwright の時計：タイマー・`requestAnimationFrame`・`performance.now`）と CSS の動き（Web Animations で 1 つずつ止めて進める）を同じだけ進めてから撮る。機械が混んでいても、コマの間隔はぴったり `--interval`。見えるのは設計どおりの動きで、実際のコマ落ちは見えない。`--live` は実際の時間で撮る（1 枚撮るのに時間がかかるので、間隔はそろわない）。

## 5. 全画面の目録（`catalog.mjs`）

```bash
node scripts/qa/catalog.mjs --save c1_m3,u1_mid,r1_mid,e1_mid --widths 390,1280 --out <出力先>
node scripts/qa/catalog.mjs --save r1_mid --widths 390 --lang en --out <出力先>        # 英語は <幅>-en のフォルダと index-en.md に
node scripts/qa/catalog.mjs --save r1_mid --widths 390 --only tab.hr,win.board --out <出力先>   # 一部だけ撮り直す（index は書き直さない）
```

- 出力：`<出力先>/<セーブ名>/<幅>/<画面の id>.png`（縦に長い画面の続きは `~2`・`~3`）・6 枚ずつの見開き `sheet_NN.png`（各コマに id）・`<セーブ名>/index.md`（画面の id・開き方・枚数・開けなかった画面と理由・JS のエラー）と `index.json`。
- 画面：`map`・`map.zoom`・`map.overview`／下の帯の全画面（`islandDebug.screens()`）／吹き出し `pop.*`（工房・お店・倉庫・卸問屋・関所・他社の店・家・荒れ地）／窓 `win.*`（工房・お店・置くモード・スキルツリーのパネル・ブランド力・ニュースの一覧・教えの図鑑・経営方針・月次報告の全ページ・提案のカード・突発のできごと・倉庫の提案・提案書・会話・外交のカード・確かめの窓・トースト・新しい部門の演出・調査依頼状と制覇の演出・担当の任命・部長との会話・経営会議・となりのセクタの札・ランクアップの確認・発掘作業・発掘終了の札・グループの引き出し）。窓の一覧と開き方は `catalog.mjs` の `WINDOWS`。
- 撮り方：QA の口のあるビルドで開き、窓は 1 つごとに `islandDebug.load` でセーブを読み直して元の状態から開く。時間は止めてコマ送りで進めるので、画面の切り替えの幕や点滅がいつも同じ所で写る（機械が混んでいても同じ絵。前の回の目録と比べられる）。幅 390 は dpr 2、それより広い幅は dpr 1。
- 開けなかった画面（まだ使えない・条件が合わない）は、理由つきで index に出る。**新しい画面・窓を足したら、`WINDOWS` に足す**（下の帯の画面は自動で入る）。

## 6. チュートリアルを通す（`tut-run.mjs`）

```bash
node scripts/qa/tut-run.mjs --w 390 --h 844          # スマホの幅
node scripts/qa/tut-run.mjs --w 1280 --h 800 --shots out/tut-pc   # PC の幅・段ごとに撮る
```

何も無い状態から 1 か月目のチュートリアルを、画面の案内だけを見て最後まで押す（ゲームの中身は書き換えない）：会話は送りのキー・流れの案内は「タップ」の印・月次報告は主のキー・選ぶ引き出しはおすすめの札と決めるキー・置くモードは決めるキー・光る枠（`.uxc-guide`）はその真ん中・指さし（👈）は指している建物・押す所がもう無い画面は ✕。
段が進むたびに `STEP <段>` を出し、終わりに `FINAL {tut, day, …}` と `ERRS [...]`。`tut: 99` と `ERRS []` で成功（終了コード 0）。途中で進まなくなったら、止まった段と画面に出ているものを出して、そのときの画面を撮る。**チュートリアルや案内の目印（`is-guide`・`is-hot`・`.uxc-guide`・`.isl-point`）を変えたら回す。**

## 7. 自分のスクリプトから使う

```js
import { openGame, overlays, run } from './scripts/qa/lib.mjs';
const g = await openGame({ url: 'http://localhost:5411/', save: '<出力先>/r1_mid', w: 390, h: 844, lang: 'ja', wait: 1500 });
await run(g.page, `islandDebug.sub('strategy', 'props')`);
console.log(await overlays(g.page), g.errors);
await g.close();
```
