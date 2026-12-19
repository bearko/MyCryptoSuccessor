#!/usr/bin/env node
/**
 * 束 Q（QA キット）：操作の前後を一定の間隔で N 枚撮って、1 枚に並べる（動きの点検用。docs/QA_KIT.md）。
 *
 *   node scripts/qa/frames.mjs --save <セーブ> --do "<JS>" --n 12 --interval 50 --out <PNG>
 *
 *   --do "<JS>"        動きを始める操作（ページの中の JS）。1 コマ目は、この直前の画面
 *   --tap "x,y"        動きを始める操作を、指（幅 600 以上ならマウス）で押す形で（押した形の変化も写る）
 *   --tap-sel "<CSS>"  同じく、その要素のまんなかを押す
 *   --before "<JS>"    撮り始める前に済ませておく操作（画面を開いておく など。何回でも書ける）
 *   --n <数>           コマの数（既定 12）
 *   --interval <ms>    コマの間隔（既定 50）
 *   --live             実際の時間で撮る（既定はコマ送り）
 *   --cols <数>        並べる列の数（既定 6）
 *   --cell <px>        並べるときの 1 コマの幅（既定：スマホ 195・PC 320）
 *   --frames <フォルダ> 1 コマずつの PNG も書き出す
 *   --out <PNG>        並べた 1 枚（既定 ./frames.png）
 *   そのほか shot.mjs と同じ：--url --save --saves --w --h --dpr（既定 1）--lang --pre --reduce --pause --settle --canvas-only
 *
 * 既定の「コマ送り」：時間を止めて、JS の時間（Playwright の時計）と CSS の動き（Web Animations）を同じだけ進めてから撮る。
 * 機械が混んでいても、コマの間隔はぴったり --interval（設計どおりの動きを見る。実際のコマ落ち・引っかかりは見えない）。
 * コマ送りのあいだは時間が止まっているので、--do の中でタイマーを待つ書き方（await new Promise(setTimeout…)）はできない。
 * --live：実際の時間で、できるだけ --interval ごとに撮る（1 枚撮るのに数十〜数百 ms かかるので、間隔は延びる。実際に経った ms をコマに書く）。
 *
 * 標準出力：OUT <ファイル>・FRAMES [各コマの ms]・ERRS [JS のエラー]。
 */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { contactSheet, ensureDir, openGame, parseArgs, run, settled, stepper } from './lib.mjs';

const a = parseArgs(process.argv.slice(2), ['live', 'canvasOnly', 'reduce', 'pause', 'settle', 'help']);
if (a.help) {
  console.log('使い方は scripts/qa/frames.mjs の頭のコメント（docs/QA_KIT.md）');
  process.exit(0);
}
const N = Math.max(2, Number(a.n) || 12);
const DT = Math.max(1, Number(a.interval) || 50);
const out = ensureDir(a.out || 'frames.png');
const w = Number(a.w) || 390;
const live = !!a.live;
const g = await openGame({ url: a.url, save: a.save, saves: a.saves, w, h: a.h, dpr: a.dpr || 1, lang: a.lang, reduce: !!a.reduce, clock: !live });
let code = 0;
try {
  const { page } = g;
  if (a.pause) await page.evaluate(() => window.islandDebug.speed(0));
  await page.waitForTimeout(a.pre != null ? Number(a.pre) : 1500);
  if (a.settle) await page.evaluate(() => window.islandDebug.settle?.());
  for (const js of [].concat(a.before ?? [])) {
    await run(page, js);
    await page.waitForTimeout(500);
    // 開いた画面の切り替えの幕が晴れきってから（途中で撮り始めると、前の動きが混ざる）
    await settled(page, { after: 400 });
  }
  if (a.canvasOnly) await page.addStyleTag({ content: '#isl-ui, .ux-crt, .ux-dim, .uxc-guide { visibility: hidden !important; }' });
  // 動きを始める操作
  const act = async () => {
    for (const js of [].concat(a.do ?? [])) {
      // コマ送りのあいだは時間が止まっている：操作の中で何かを待っていても、先へ進む
      const done = run(page, js).catch((e) => console.log('DO の失敗', String(e?.message ?? e).split('\n')[0]));
      await Promise.race([done, new Promise((r) => setTimeout(r, 3000))]);
    }
    let pt = a.tap ? String(a.tap).split(',').map(Number) : null;
    if (a.tapSel) {
      pt = await page.evaluate((sel) => {
        const r = document.querySelector(sel)?.getBoundingClientRect();
        return r ? [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)] : null;
      }, String(a.tapSel));
      if (!pt) throw new Error(`--tap-sel の要素が無い：${a.tapSel}`);
    }
    if (pt) {
      if (w < 600) await page.touchscreen.tap(pt[0], pt[1]);
      else await page.mouse.click(pt[0], pt[1]);
    }
  };
  const shots = [];
  const grab = async (ms, anims) => shots.push({ data: `data:image/png;base64,${(await page.screenshot()).toString('base64')}`, ms, anims });
  if (live) {
    await grab(0);
    const t0 = Date.now();
    await act();
    for (let k = 1; k < N; k++) {
      const wait = k * DT - (Date.now() - t0);
      if (wait > 0) await page.waitForTimeout(wait);
      const ms = Date.now() - t0;
      await grab(ms);
    }
  } else {
    const st = await stepper(page);
    await grab(0, 0);
    await act();
    for (let k = 1; k < N; k++) {
      const n = await st.step(DT);
      await grab(st.at(), n);
    }
  }
  if (a.frames) {
    const dir = resolve(String(a.frames));
    mkdirSync(dir, { recursive: true });
    const { writeFileSync } = await import('node:fs');
    shots.forEach((s, k) => writeFileSync(join(dir, `f${String(k).padStart(2, '0')}.png`), Buffer.from(s.data.split(',')[1], 'base64')));
  }
  const what = [].concat(a.do ?? [], a.tap ? [`tap ${a.tap}`] : [], a.tapSel ? [`tap ${a.tapSel}`] : []).join(' ; ');
  await contactSheet(
    g.browser,
    shots.map((s, k) => ({ data: s.data, label: `#${k}  ${k === 0 ? '前' : `+${s.ms} ms`}`, sub: live ? '実際の時間' : undefined })),
    out,
    { cols: Number(a.cols) || 6, cell: Number(a.cell) || (w < 600 ? 195 : 320), title: `${live ? '実際の時間' : `コマ送り ${DT} ms`}・${N} コマ・${what}`.slice(0, 200) },
  );
  console.log('OUT', out);
  console.log('FRAMES', JSON.stringify(shots.map((s) => s.ms)));
} catch (e) {
  console.log('FAIL', String(e?.message ?? e).split('\n')[0]);
  code = 1;
}
console.log('ERRS', JSON.stringify(g.errors));
if (g.errors.length && !code) code = 2;
await g.close();
process.exit(code);
