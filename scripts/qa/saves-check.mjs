#!/usr/bin/env node
/**
 * 束 Q（QA キット）：場面ごとのセーブ一式を画面で確かめて、1 枚ずつスクリーンショットを撮る（docs/QA_KIT.md）。
 *
 *   node scripts/qa/saves-check.mjs --dir <セーブのフォルダ> [--url http://localhost:5411/] [--only c1_m3,u1_mid] [--w 390 --h 844]
 *
 * どのセーブも、開いて 3 秒後に：
 *   1. 会話・窓・カード・手引き・画面が出ていない（地図だけ）
 *   2. 地図を押せる（自社の建物を指で押すと、吹き出しが出る）
 *   3. 下の帯のタブを全部開ける（部門ごとに、押すと画面が開く）
 *   4. JS のエラーが 0
 * を確かめ、<名前>.png（開いた直後の地図）を書き、index.json の各セーブに check を足す。1 つでも落ちたら終了コード 1。
 * 進行中のセーブは開くと時間が流れるので、3 秒後の確かめ（1）のあとは時間を止めて（islandDebug.speed(0)）2・3 を確かめる。
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEFAULT_URL, openGame, overlays, parseArgs, playwright } from './lib.mjs';

const a = parseArgs(process.argv.slice(2), ['keep']);
const dir = resolve(a.dir || process.env.QA_SAVES_DIR || '.');
const url = a.url || DEFAULT_URL;
const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
const only = a.only ? String(a.only).split(',') : null;
const W = Number(a.w) || 390;
const H = Number(a.h) || 844;

const { chromium } = playwright();
const browser = await chromium.launch();
/** 押してから画面が出るまで待つ上限（重い画面は、機械が混んでいると 10 秒を超える） */
const CLICK = { timeout: 120_000 };
let bad = 0;
for (const meta of index.saves) {
  if (only && !only.includes(meta.name)) continue;
  const g = await openGame({ browser, url, save: join(dir, `${meta.name}.json`), w: W, h: H, dpr: 2, lang: 'ja' });
  const { page, errors } = g;
  const fails = [];
  const note = [];
  const opened = [];
  const slow = [];
  let progress = '開く';
  try {
    await page.waitForTimeout(3000);
    await page.screenshot({ path: join(dir, `${meta.name}.png`) });
    // 1. 地図だけ
    const ov = await overlays(page);
    if (ov.length) fails.push(`開いて 3 秒後に出ているもの：${ov.join('・')}`);
    const pend = await page.evaluate(() => window.islandDebug?.pending?.() ?? null);
    if (pend && pend.length) fails.push(`このあと出るもの：${pend.join('・')}`);
    const st = await page.evaluate(() => {
      const s = window.islandDebug.state();
      return { tut: s.tut, day: s.day, pause: !!s.monthPause, sector: s.sector };
    });
    if (st.tut !== 99) fails.push(`チュートリアルの段が ${st.tut}`);
    // 進行中のセーブは開くと時間が流れる（標準の速さで 1 日 1.2 秒）。残りの確かめのあいだに月の締め・経営会議が来ないように、ここで時間を止める
    await page.evaluate(() => window.islandDebug.speed(0));
    // 2. 地図を押せる：地図（canvas）が見えている点を指で押すと、マスの吹き出しが出る。
    // 自社の建物のマスから試し、だめなら地図の上の格子の点（道路は吹き出しが出ないので、出るまで 12 点まで）
    const points = await page.evaluate(() => {
      const d = window.islandDebug;
      const s = d.state();
      const top = (document.querySelector('.isl-news')?.getBoundingClientRect().bottom ?? 120) + 40;
      const bottom = (document.querySelector('.isl-tabbar')?.getBoundingClientRect().top ?? innerHeight) - 150;
      const out = [];
      for (const b of s.buildings.filter((x) => x.owner === 'me')) {
        const p = d.screenOf(b.i, b.j);
        if (p.x > 30 && p.x < innerWidth - 30 && p.y > top && p.y < bottom) out.push({ x: Math.round(p.x), y: Math.round(p.y), what: b.id });
      }
      for (let k = 0; k < 12; k++) out.push({ x: Math.round(40 + ((innerWidth - 80) * ((k * 5) % 12)) / 11), y: Math.round(top + ((bottom - top) * (k % 4)) / 3), what: '格子の点' });
      return out;
    });
    let tapped = null;
    const tried = [];
    for (const pt of points.slice(0, 20)) {
      const free = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id === 'isl-map', pt);
      if (!free) continue;
      if (W < 600) await page.touchscreen.tap(pt.x, pt.y);
      else await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(450);
      const ov2 = await overlays(page);
      tried.push(`${pt.what}(${pt.x},${pt.y})→${ov2.join('・') || 'なし'}`);
      const ok = ov2.length === 1 && ov2[0] === '吹き出し';
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      if (ok) {
        tapped = pt;
        break;
      }
    }
    if (!tapped) fails.push(`地図を押しても吹き出しが出ない（試した点：${tried.join(' / ') || '地図の見えている点が無い'}）`);
    else note.push(`地図：${tapped.what}（${tapped.x}, ${tapped.y}）を押して吹き出し`);
    // 3. 下の帯のタブを全部開ける（グループの帯のときは、グループ → 部門）
    const tabs = await page.evaluate(() => {
      const bar = document.querySelector('.isl-tabbar');
      const direct = [...bar.querySelectorAll('.isl-tab[data-dept]')].map((e) => ({ dept: e.dataset.dept, group: null }));
      const out = [...direct];
      return { direct: out, groups: [...bar.querySelectorAll('.isl-tab.is-group')].map((e) => e.dataset.group) };
    });
    const order = [...tabs.direct];
    for (const gid of tabs.groups) {
      progress = `グループ「${gid}」の中身を調べる`;
      await page.locator(`.isl-tabbar .isl-tab.is-group[data-group="${gid}"]`).click(CLICK);
      await page.waitForTimeout(150);
      const ds = await page.evaluate(() => [...document.querySelectorAll('.isl-drawer .isl-tab[data-dept]')].map((e) => e.dataset.dept));
      for (const d of ds) order.push({ dept: d, group: gid });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
    }
    for (const t of order) {
      progress = `タブ「${t.dept}」${t.group ? `（グループ ${t.group}）` : ''}`;
      if (t.group) {
        await page.locator(`.isl-tabbar .isl-tab.is-group[data-group="${t.group}"]`).click(CLICK);
        await page.waitForTimeout(150);
      }
      const t0 = Date.now();
      await page.locator(`${t.group ? '.isl-drawer' : '.isl-tabbar'} .isl-tab[data-dept="${t.dept}"]`).click(CLICK);
      const ms = Date.now() - t0;
      await page.waitForTimeout(450);
      const got = await page.evaluate(() => {
        const root = document.getElementById('isl-ui');
        const vis = (e) => !!e && !e.hidden && e.getBoundingClientRect().height > 0;
        const sheet = root.querySelector('.isl-sheet');
        const modal = root.querySelector('.isl-modal');
        const head = root.querySelector('.isl-sheet-head');
        return { sheet: vis(sheet), modal: vis(modal), title: (head?.querySelector('b, h2, .isl-sheet-title')?.textContent ?? head?.textContent ?? '').trim().slice(0, 30), talk: !!root.querySelector('.isl-talk') };
      });
      if (!got.sheet && !got.modal) fails.push(`タブ「${t.dept}」を押しても画面が開かない`);
      if (got.talk) fails.push(`タブ「${t.dept}」を押したら会話が出た`);
      opened.push(`${t.dept}${t.group ? `（${t.group}）` : ''}:${got.title || (got.modal ? '窓' : '?')}`);
      // 押してから画面が出るまでが長いタブ（この機械での値。混み具合で変わる）
      if (ms >= 2000) slow.push(`${t.dept}:${got.title} ${(ms / 1000).toFixed(1)} 秒`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      const left = await overlays(page);
      if (left.length) {
        note.push(`タブ「${t.dept}」のあとに残ったもの：${left.join('・')}`);
        // 残った窓は閉じて次へ（確かめの続きのため）
        await page.evaluate(() => window.islandDebug.menu(null));
      }
    }
    note.push(`タブ ${opened.length}：${opened.join(' / ')}`);
    if (slow.length) note.push(`押してから画面が出るまで 2 秒以上（この機械・このときの値）：${slow.join(' / ')}`);
    // 4. JS のエラー
    if (errors.length) fails.push(`JS のエラー ${errors.length}：${errors.slice(0, 3).join(' | ')}`);
  } catch (e) {
    const ov = await overlays(page).catch(() => []);
    fails.push(`確かめの途中で止まった（${progress}）：${String(e?.message ?? e).split('\n')[0]}（出ているもの：${ov.join('・') || 'なし'}・開けたタブ：${opened.join(' / ') || 'なし'}）`);
  }
  // 落ちたときは、そのときの画面も残す（通ったら、前の回の分は消す）
  if (fails.length) await page.screenshot({ path: join(dir, `${meta.name}.fail.png`) }).catch(() => undefined);
  else rmSync(join(dir, `${meta.name}.fail.png`), { force: true });
  meta.check = { ok: !fails.length, at: `${W}x${H}`, fails, note, shot: `${meta.name}.png` };
  if (fails.length) bad++;
  console.log(`${fails.length ? '失敗' : '通過'}：${meta.name}（${meta.town}・${meta.phaseName}）`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  for (const n of note) console.log(`  · ${n}`);
  await g.close();
}
await browser.close();
if (!a.keep) writeFileSync(join(dir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
process.exit(bad ? 1 : 0);
