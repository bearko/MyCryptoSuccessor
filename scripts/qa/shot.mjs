#!/usr/bin/env node
/**
 * 束 Q（QA キット）：1 枚撮る（docs/QA_KIT.md）。
 *
 *   node scripts/qa/shot.mjs --save <セーブ> --do "<ページの中で動かす JS>" --out <PNG> [ほか]
 *
 *   --url <URL>        配っているゲーム（既定 http://localhost:5411/ か QA_URL）
 *   --save <セーブ>    セーブのファイル（<名前>.json／<名前>.ls.json）か、名前だけ（--saves か QA_SAVES_DIR のフォルダから）。無ければ何も無い状態から
 *   --w --h --dpr      画面の大きさ（既定 390 844 2。PC は --w 1280 --h 800）
 *   --lang ja|en       言語（既定 ja）
 *   --do "<JS>"        ページの中で動かす JS（await を書ける。何回でも書ける：書いた順に動かす）。例：--do "islandDebug.sub('strategy','props')"
 *   --pre <ms>         起動のあと、--do の前に待つ（既定 1500）
 *   --wait <ms>        --do のあと、撮る前に待つ（既定 800。そのあと、画面の切り替えの幕が晴れるまでは自動で待つ）
 *   --out <PNG>        書き出し先（既定 ./shot.png）
 *   --canvas-only      地図だけ（上と下の帯・札・走査線を隠して撮る）
 *   --reduce           動きを減らす（端末の設定 prefers-reduced-motion: reduce）
 *   --pause            開いたら時間を止める（islandDebug.speed(0)）。進行中のセーブを撮るときに
 *   --settle           開いたあと islandDebug.settle() をかける（手引きの出るセーブを静かにする。QA の口のあるビルドだけ）
 *   --full             ページ全体（縦に長い画面は、開いている画面の中を --do でスクロールして撮る）
 *   --sel <CSS>        その要素だけを撮る
 *
 * 共通基盤（https://bearko.games/**）への通信は必ず断つ。サービスワーカーは止める。
 * 標準出力：OUT <ファイル>・OVERLAYS [出ているもの]・ERRS [JS のエラー]（エラーがあれば終了コード 2）。
 */
import { ensureDir, openGame, overlays, parseArgs, run, settled } from './lib.mjs';

const a = parseArgs(process.argv.slice(2), ['canvasOnly', 'reduce', 'pause', 'settle', 'full', 'help']);
if (a.help) {
  console.log('使い方は scripts/qa/shot.mjs の頭のコメント（docs/QA_KIT.md）');
  process.exit(0);
}
const out = ensureDir(a.out || 'shot.png');
const g = await openGame({ url: a.url, save: a.save, saves: a.saves, w: a.w, h: a.h, dpr: a.dpr, lang: a.lang, reduce: !!a.reduce });
let code = 0;
try {
  const { page } = g;
  if (a.pause) await page.evaluate(() => window.islandDebug.speed(0));
  await page.waitForTimeout(a.pre != null ? Number(a.pre) : 1500);
  if (a.settle) console.log('SETTLE', JSON.stringify(await page.evaluate(() => window.islandDebug.settle?.() ?? 'このビルドには islandDebug.settle が無い')));
  for (const js of [].concat(a.do ?? [])) {
    const r = await run(page, js);
    if (r !== undefined && r !== null) console.log('DO', JSON.stringify(r));
  }
  await page.waitForTimeout(a.wait != null ? Number(a.wait) : 800);
  // 画面の切り替えの幕が晴れるまで待つ（機械が混んでいると 0.5 秒では晴れない）
  if (!(await settled(page))) console.log('NOTE', '画面の切り替えの幕が晴れるのを待ちきれなかった');
  if (a.canvasOnly) await page.addStyleTag({ content: '#isl-ui, .ux-crt, .ux-dim, .uxc-guide { visibility: hidden !important; }' });
  if (a.sel) await page.locator(String(a.sel)).first().screenshot({ path: out });
  else await page.screenshot({ path: out, fullPage: !!a.full });
  console.log('OUT', out);
  console.log('OVERLAYS', JSON.stringify(await overlays(page)));
} catch (e) {
  console.log('FAIL', String(e?.message ?? e).split('\n')[0]);
  code = 1;
}
console.log('ERRS', JSON.stringify(g.errors));
if (g.errors.length && !code) code = 2;
await g.close();
process.exit(code);
