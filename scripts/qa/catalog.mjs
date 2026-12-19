#!/usr/bin/env node
/**
 * 束 Q（QA キット）：全画面の目録（docs/QA_KIT.md）。1 つのセーブについて、下の帯のタブ × サブタブの全画面と主な窓を撮る。
 *
 *   node scripts/qa/catalog.mjs --save c1_m3,u1_mid --widths 390,1280 --lang ja --out <出力先> [--url http://localhost:5411/] [--only tab.hr,win.board] [--scroll 2]
 *
 *   --scroll <数>  縦に長い画面の続きを何枚まで撮るか（既定：スマホの幅は 2・広い幅は 1。0 で撮らない）。まとめた画面の「部分」（tab.x.y.<部分>）は、開いた所の 1 枚だけ
 *
 * 出力：<出力先>/<セーブ名>/<幅>[-en]/<画面の id>.png（縦に長い画面は、続きを <id>~2.png・~3.png）・6 枚ずつ並べた見開き sheet_NN.png・
 *       <出力先>/<セーブ名>/index.md（画面の id・開き方・ファイル・開けなかった画面と理由）・index.json（同じ中身）。
 * 画面の一覧：下の帯は islandDebug.screens()（menus.ts の SUB_DEFS から。開いている部門だけ）。窓は、このファイルの WINDOWS。
 *
 * 撮り方：QA の口のあるビルド（islandDebug.load・open・screens）で開く。窓は 1 つごとに islandDebug.load でセーブを読み直して
 * 元の状態から開く（前の窓の操作を持ち越さない。下の帯の画面は、開き替えるだけ）。時間は止めてコマ送り（lib.mjs の stepper）で
 * 進めるので、画面の切り替えの幕や点滅が、いつも同じ所で写る（機械が混んでいても同じ絵になる）。幅 390 は dpr 2、それより広い幅は dpr 1。
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEFAULT_URL, SAVE_KEY, contactSheet, openGame, overlays, parseArgs, playwright, stepper } from './lib.mjs';

const a = parseArgs(process.argv.slice(2), ['keep', 'help']);
/** 縦に長い画面の続きを撮る枚数（既定：スマホの幅は 2・広い幅は 1） */
const scrollOf = (w) => (a.scroll != null ? Math.max(0, Number(a.scroll)) : w < 600 ? 2 : 1);
if (a.help) {
  console.log('使い方は scripts/qa/catalog.mjs の頭のコメント（docs/QA_KIT.md）');
  process.exit(0);
}
const saves = String(a.save || 'c1_m3').split(',');
const widths = String(a.widths || '390,1280').split(',').map(Number);
const lang = a.lang === 'en' ? 'en' : 'ja';
const outRoot = resolve(a.out || 'catalog');
const url = a.url || DEFAULT_URL;
const only = a.only ? String(a.only).split(',') : null;
const HEIGHT = { 390: 844, 1280: 800 };

/** ページの中で使う小さな道具（建物を探す） */
const FIND = `
  const d = window.islandDebug; const s = d.state();
  const mine = (id) => s.buildings.find((b) => b.owner === 'me' && (typeof id === 'function' ? id(b) : b.id === id) && b.left <= 0);
  const town = (id) => s.buildings.find((b) => b.owner === 'town' && b.id === id);
  const rival = () => s.buildings.find((b) => s.rivals.some((r) => r.id === b.owner));
  const SHOP = ['general_store', 'import', 'boutique'];
  const pop = (b) => (b ? (d.pop(b.i, b.j), true) : 'no-building');
`;
/**
 * 主な窓（下の帯のほか）。js：ページの中で動かす（true で開けた・false か文字列で開けない理由）。
 * expect：開けたとみなす目印（overlays の名前か CSS セレクタ。無ければ見ない）。steps：開いたあと進める時間（ms。既定 900）。
 * after：撮ったあとに続けて撮る画面（同じ状態のまま）。
 */
const WINDOWS = [
  { id: 'map', how: '開いた直後の地図', js: 'return true;' },
  { id: 'map.zoom', how: '地図を拡大（＋ を 2 回）：自社の工房のまわり', js: `${FIND} const b = mine('workshop') ?? s.buildings.find((x) => x.owner === 'me'); if (!b) return 'no-building'; d.cam.zoom = 1; d.cam.x = (b.i - b.j) * 100; d.cam.y = (b.i + b.j) * 55; d.tick(); return true;` },
  { id: 'map.overview', how: '地図をいちばん縮小（関所を開いたあと：ランドの全セクタと札）', js: `${FIND} if (!s.land) return 'needs-land'; d.cam.zoom = d.minZoom(); d.tick(); return true;` },
  { id: 'pop.workshop', how: '地図の自社の工房を押す（吹き出し）', expect: '吹き出し', js: `${FIND} return pop(mine('workshop'));` },
  { id: 'pop.shop', how: '地図の自社のお店を押す（吹き出し）', expect: '吹き出し', js: `${FIND} return pop(mine((b) => SHOP.includes(b.id)));` },
  { id: 'pop.warehouse', how: '地図の自社の倉庫を押す（吹き出し）', expect: '吹き出し', js: `${FIND} return pop(mine('warehouse'));` },
  { id: 'pop.wholesale', how: '地図の卸問屋を押す（吹き出し）', expect: '吹き出し', js: `${FIND} return pop(town('wholesale'));` },
  { id: 'pop.gate', how: '地図の関所を押す（吹き出し）', expect: '吹き出し', js: `${FIND} return pop(town('guard'));` },
  { id: 'pop.rival', how: '地図の他社の店を押す（吹き出し）', expect: '吹き出し', js: `${FIND} return pop(rival());` },
  { id: 'pop.home', how: '地図の町の家を押す（吹き出し）', expect: '吹き出し', js: `${FIND} return pop(town('house') ?? town('cottage'));` },
  { id: 'pop.waste', how: '地図の荒れ地を押す（吹き出し：発掘・許可）', expect: '吹き出し', js: `${FIND} const c = d.wasteCell(); if (!c) return 'no-waste'; d.pop(c[0], c[1]); return true;` },
  { id: 'win.workshop', how: '工房の画面（工房の吹き出し →「工房を開く」）：islandDebug.openWs()', expect: '画面', js: `${FIND} if (!mine('workshop')) return 'no-workshop'; d.openWs(); return true;` },
  { id: 'win.shop', how: 'お店の画面（お店の吹き出し →「くわしく」）：islandDebug.open("shop")', expect: '画面', js: `return window.islandDebug.open('shop');` },
  { id: 'win.place', how: '建てる・置くモード（建築 → よろず屋を選ぶ）：islandDebug.place("general_store")', expect: '建てるバー', js: `window.islandDebug.place('general_store'); return true;` },
  { id: 'win.skill', how: 'スキルツリーでパネルを選んだ状態：islandDebug.skills("hire")', expect: '画面', js: `window.islandDebug.skills('hire'); return true;`, steps: 1500 },
  { id: 'win.brand', how: 'ブランド力の画面（上の帯の ★ を押す）：islandDebug.open("brand")', expect: '画面', js: `return window.islandDebug.open('brand');` },
  { id: 'win.news', how: 'ニュースの一覧（テロップの「一覧」）：islandDebug.newsList()', js: `window.islandDebug.newsPush('目録の見本の知らせ'); window.islandDebug.newsList(); return true;` },
  { id: 'win.lessons', how: '教えの図鑑：islandDebug.lessons()', js: `window.islandDebug.lessons(); return true;` },
  { id: 'win.policy', how: '経営方針の画面（受け箱 →「方針を見る」）：islandDebug.policy()', expect: '画面', js: `window.islandDebug.policy(); return true;` },
  { id: 'win.report', how: '月次報告（直前の月）：islandDebug.reportOpen()。「つぎへ」で最後のページまで（~2 から）', js: `return window.islandDebug.reportOpen() || 'no-report';`, steps: 4000, report: true },
  { id: 'win.card', how: '提案・報告のカード（受け箱の 1 枚目。無ければ店員の提案の見本）：islandDebug.cardShow(id)', expect: 'カード', js: `const d = window.islandDebug; const c = (d.state().cards?.inbox ?? [])[0]; if (c) return d.cardShow(c.id) || 'card-gone'; return d.cardDemo('clerk') != null || 'no-card';` },
  { id: 'win.card.event', how: '突発のできごとのカード（見本）：islandDebug.eventDemo("festival")', expect: 'カード', js: `const d = window.islandDebug; for (const k of ['festival', 'rivalsale', 'heat', 'rain', 'sponsor']) if (d.eventDemo(k) != null) return true; return 'no-event';` },
  { id: 'win.card.stock', how: '倉庫が埋まりそうな月の提案（見本。作れる月だけ）：islandDebug.stockDemo()', expect: 'カード', js: `return window.islandDebug.stockDemo() != null || 'no-stock-card';` },
  { id: 'win.proposal', how: '提案書（月次報告の「担当者からの提案」）：islandDebug.proposal()', js: `return window.islandDebug.proposal() || 'no-proposal';`, steps: 1500 },
  { id: 'win.talk', how: '会話の画面（外交の使者との出会いの会話で代表）：islandDebug.diploDemo("meet")', expect: '会話', js: `return window.islandDebug.diploDemo('meet') != null || 'no-diplo';`, steps: 1800 },
  { id: 'win.card.diplo', how: '外交の話のカード（交易の約束の見本）：islandDebug.diploDemo("trade")', expect: 'カード', js: `return window.islandDebug.diploDemo('trade') != null || 'no-diplo';` },
  { id: 'win.modal', how: '確かめの窓（見本）：islandDebug.modalDemo(...)', expect: '窓', js: `window.islandDebug.modalDemo('最初からやり直しますか？', 'いまの会社は消えます。', true); return true;` },
  { id: 'win.deleg', how: '担当の任命（部門の帯の「担当」）：islandDebug.open("deleg.logistics")', js: `return window.islandDebug.open('deleg.logistics');` },
  { id: 'win.headtalk', how: '部長との会話（人事。部長を置けるようになってから）：islandDebug.open("headtalk.hr")', js: `return window.islandDebug.open('headtalk.hr');`, steps: 1500 },
  { id: 'win.board', how: '経営会議（Rare から）：islandDebug.board.make(); islandDebug.board.open()', expect: '窓', js: `const d = window.islandDebug; if (!d.state().budget) return 'needs-budget'; d.board.make(); return d.board.open() || 'no-agenda';`, steps: 1500 },
  { id: 'win.sector', how: 'となりのセクタの札（地図をいちばん縮小して札を押す）：islandDebug.sectorCard(id)', js: `const d = window.islandDebug; const w = d.world(); if (!w.length) return 'needs-land'; d.sectorCard(w[0].id); return true;` },
  { id: 'win.rankup', how: 'ランクアップの進出の確認：islandDebug.rankUp(id)', js: `const d = window.islandDebug; const s = d.state(); const next = { C: 'u1', U: 'r1', R: 'e1' }[s.tier ?? 'C']; if (!next || !s.land) return 'needs-land'; d.rankUp(next); return true;` },
  { id: 'win.dig', how: '発掘作業の画面（許可のある荒れ地で始める）：islandDebug.dig(k)', js: `const d = window.islandDebug; const s = d.state(); const k = (s.dig?.sites ?? []).findIndex((x) => x.permit && !x.done); if (k < 0) return 'no-permit'; d.dig(k); return d.digOpen() || 'dig-not-open';`, steps: 1500 },
  { id: 'win.dig.end', how: '発掘終了の札（作業を終える）：islandDebug.dig(k); islandDebug.digEnd()', js: `const d = window.islandDebug; const s = d.state(); const k = (s.dig?.sites ?? []).findIndex((x) => x.permit && !x.done); if (k < 0) return 'no-permit'; d.dig(k); if (!d.digOpen()) return 'dig-not-open'; d.digEnd(); return true;`, steps: 1500 },
  { id: 'win.drawer', how: '下の帯のグループの引き出し（部門が 7 つ以上）：グループ「管理」を押す', js: `const g = document.querySelector('.isl-tabbar .isl-tab.is-group[data-group="admin"]') ?? document.querySelector('.isl-tabbar .isl-tab.is-group'); if (!g) return 'no-groups'; g.click(); return true;`, steps: 500 },
  // 効果（花火・紙ふぶき）の出る見本は、あとの画面に残らないように最後に
  { id: 'win.toast', how: 'お知らせ（トースト。見本）：islandDebug.toast(...)', expect: '.isl-toast', js: `window.islandDebug.toast('目録の見本のお知らせ'); return true;`, steps: 400 },
  { id: 'win.newdept', how: '「新しい部門」の演出（見本）：islandDebug.fx.dept("sales")', expect: '.isl-newdept', js: `window.islandDebug.fx.dept('sales'); return true;`, steps: 700 },
  { id: 'win.letter', how: '調査依頼状を受け取る演出（見本）：islandDebug.fx.letterDemo(false)', js: `window.islandDebug.fx.letterDemo(false); return true;`, steps: 2500 },
  { id: 'win.letter.clear', how: '制覇の演出（見本）：islandDebug.fx.letterDemo(true)', js: `window.islandDebug.fx.letterDemo(true); return true;`, steps: 2500 },
];

const { chromium } = playwright();
const browser = await chromium.launch();
const esc = (s) => String(s).replace(/\|/g, '｜');
let bad = 0;

for (const save of saves) {
  const base = join(outRoot, save);
  mkdirSync(base, { recursive: true });
  const rows = new Map();
  const passes = [];
  for (const w of widths) {
    const h = HEIGHT[w] ?? (w < 600 ? 844 : 800);
    const tag = `${w}${lang === 'en' ? '-en' : ''}`;
    const dir = join(base, tag);
    if (existsSync(dir) && !a.keep && !only) rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const t0 = Date.now();
    const g = await openGame({ browser, url, save, saves: a.saves, w, h, dpr: w < 600 ? 2 : 1, lang, clock: true });
    const { page, errors } = g;
    const shots = [];
    const pass = { tag, w, h, ok: 0, fail: 0, errors: [] };
    passes.push(pass);
    try {
      await page.waitForTimeout(1500);
      if (!(await page.evaluate(() => !!(window.islandDebug?.load && window.islandDebug?.open && window.islandDebug?.screens)))) throw new Error('このビルドには QA の口（islandDebug.load・open・screens）が無い。QA 用のビルドを配って --url に渡す');
      await page.evaluate((key) => {
        window.__qaSave = localStorage.getItem(key);
        window.islandDebug.speed(0);
      }, SAVE_KEY);
      const st = await stepper(page);
      const tabs = await page.evaluate(() => window.islandDebug.screens());
      const list = [
        ...WINDOWS.filter((x) => x.id.startsWith('map')),
        ...tabs.map((x) => ({ id: x.id, tab: true, part: x.id.split('.').length > 3, how: `下の帯「${x.deptName}」→「${x.name}」${x.id.split('.').length > 3 ? `（まとめた画面の「${x.part}」の部分）` : ''}：islandDebug.open("${x.id}")`, expect: '画面', off: x.off, js: `return window.islandDebug.open(${JSON.stringify(x.id)});`, steps: x.id === 'tab.strategy.tree' ? 1500 : 900 })),
        ...WINDOWS.filter((x) => !x.id.startsWith('map')),
      ].filter((x) => !only || only.some((p) => x.id === p || x.id.startsWith(`${p}.`)));
      /**
       * 読み込み（絵・あとから読む束＝提案書や声の束）が済むまで、実際の時間で待つ（読み込みは時計では進まない）。
       * 通信が 150ms 途切れ、出ている <img> が読めていれば済み（長くて 5 秒）
       */
      let inflight = 0;
      let lastNet = Date.now();
      page.on('request', () => (inflight++, (lastNet = Date.now())));
      const netDone = () => ((inflight = Math.max(0, inflight - 1)), (lastNet = Date.now()));
      page.on('requestfinished', netDone);
      page.on('requestfailed', netDone);
      const imagesReady = async () => {
        const t0 = Date.now();
        await page.waitForTimeout(60);
        while (Date.now() - t0 < 5000) {
          const imgs = await page.evaluate(() => [...document.images].filter((im) => !im.complete && im.getBoundingClientRect().width > 0).length);
          if (!imgs && !inflight && Date.now() - lastNet >= 150) return;
          await page.waitForTimeout(80);
        }
      };
      /** 開いたあと：時間を進める → 読み込みを待つ → もう少し進める（読み込みのあとに始まる動きのぶん） */
      const settle = async (ms) => {
        for (let t = 0; t < ms; t += 500) await st.step(500);
        await imagesReady();
        await st.step(400);
      };
      let tabReady = false;
      const SCROLL = scrollOf(w);
      for (const d of list) {
        const row = rows.get(d.id) ?? { id: d.id, how: d.how, by: {} };
        rows.set(d.id, row);
        const rec = { files: [], note: '' };
        row.by[tag] = rec;
        if (d.off) {
          rec.note = `開けなかった：まだ使えない（${d.off}）`;
          pass.fail++;
          continue;
        }
        const n0 = errors.length;
        try {
          // 窓：元の状態から（前の窓の操作を持ち越さない）。下の帯の画面は開き替えるだけ（1 つ目の前だけ読み直す）
          if (!d.tab || !tabReady) {
            const fresh = await page.evaluate(() => {
              window.islandDebug.fx?.clear?.();
              const ok = window.islandDebug.load(window.__qaSave);
              window.islandDebug.speed(0);
              return ok;
            });
            if (!fresh) throw new Error('セーブを読み直せない');
            await st.step(300);
            const left = await overlays(page);
            if (left.length) rec.note += `読み直したあとに残っていたもの：${left.join('・')}。`;
          }
          tabReady = !!d.tab;
          const tOpen = Date.now();
          const res = await page.evaluate(`(() => { ${d.js}\n })()`);
          const ms = Date.now() - tOpen;
          if (res !== true) {
            rec.note += `開けなかった：${res === false ? '条件が合わない' : res}`;
            pass.fail++;
            continue;
          }
          await settle(d.steps ?? 900);
          const ov = await overlays(page);
          if (d.expect) {
            const hit = d.expect.startsWith('.') ? await page.evaluate((sel) => !!document.querySelector(sel), d.expect) : ov.includes(d.expect);
            if (!hit) {
              rec.note += `開けなかった：目印（${d.expect}）が出ない（出ているもの：${ov.join('・') || 'なし'}）`;
              pass.fail++;
              continue;
            }
          }
          if (ms >= 1500) rec.note += `開く操作に ${(ms / 1000).toFixed(1)} 秒（この機械・このときの値）。`;
          const file = `${d.id}.png`;
          await page.screenshot({ path: join(dir, file) });
          rec.files.push(file);
          shots.push({ file: join(dir, file), label: d.id });
          // 月次報告：「つぎへ」でページを送りながら、最後のページまで撮る
          if (d.report) {
            for (let k = 2; k <= 8; k++) {
              const moved = await page.evaluate(() => {
                const bt = document.querySelector('.is-report-sheet .ux-key--main.ux-key--big');
                if (!bt || !/つぎへ|Next/.test(bt.textContent ?? '')) return false;
                bt.click();
                return true;
              });
              if (!moved) break;
              await settle(3000);
              const f2 = `${d.id}~${k}.png`;
              await page.screenshot({ path: join(dir, f2) });
              rec.files.push(f2);
              shots.push({ file: join(dir, f2), label: `${d.id}~${k}` });
            }
          }
          // 縦に長い画面：続きを撮る（いちばん大きく動かせる枠を、高さの 90% ずつ。--scroll 枚まで）
          if (SCROLL > 0 && !d.report && !d.part && (ov.includes('画面') || ov.includes('窓'))) {
            for (let k = 2; k <= 1 + SCROLL; k++) {
              const moved = await page.evaluate(() => {
                const root = document.querySelector('.isl-sheet') ?? document.querySelector('.isl-modal');
                if (!root) return false;
                let best = null;
                for (const e of [root, ...root.querySelectorAll('*')]) {
                  const more = e.scrollHeight - e.clientHeight;
                  if (more < 40 || e.clientHeight < 120) continue;
                  const oy = getComputedStyle(e).overflowY;
                  if (oy !== 'auto' && oy !== 'scroll') continue;
                  if (!best || e.clientHeight * e.clientWidth > best.clientHeight * best.clientWidth) best = e;
                }
                if (!best) return false;
                const before = best.scrollTop;
                best.scrollTop = Math.min(best.scrollHeight - best.clientHeight, before + Math.round(best.clientHeight * 0.9));
                return best.scrollTop > before + 4;
              });
              if (!moved) break;
              await st.step(200);
              const f2 = `${d.id}~${k}.png`;
              await page.screenshot({ path: join(dir, f2) });
              rec.files.push(f2);
              shots.push({ file: join(dir, f2), label: `${d.id}~${k}` });
            }
          }
          pass.ok++;
        } catch (e) {
          rec.note += `開けなかった：途中で止まった（${String(e?.message ?? e).split('\n')[0].slice(0, 120)}）`;
          pass.fail++;
        }
        if (errors.length > n0) rec.note += ` JS のエラー：${errors.slice(n0).join(' / ').slice(0, 200)}`;
      }
      // 6 枚ずつの見開き
      for (const f of readdirSync(dir)) if (/^sheet_\d+\.png$/.test(f)) rmSync(join(dir, f));
      for (let k = 0; k * 6 < shots.length; k++) await contactSheet(browser, shots.slice(k * 6, k * 6 + 6), join(dir, `sheet_${String(k + 1).padStart(2, '0')}.png`), { cols: 3, cell: w < 600 ? 240 : 400, title: `${save}・${tag}・${k + 1} / ${Math.ceil(shots.length / 6)}` });
      pass.sheets = Math.ceil(shots.length / 6);
      pass.shots = shots.length;
    } catch (e) {
      pass.errors.push(String(e?.message ?? e).split('\n')[0]);
      bad++;
    }
    pass.errors.push(...errors);
    pass.sec = Math.round((Date.now() - t0) / 1000);
    console.log(`${save}・${tag}：撮れた ${pass.ok} 画面（${pass.shots ?? 0} 枚・見開き ${pass.sheets ?? 0}）・開けなかった ${pass.fail}・JS のエラー ${errors.length}・${pass.sec} 秒`);
    await g.close();
  }
  // index.md・index.json（幅をまたいで 1 つ）。--only のときは書かない（一部だけ撮り直した）
  if (!only) {
    const tags = passes.map((p) => p.tag);
    const all = [...rows.values()];
    const md = [
      `# 全画面の目録：${save}${lang === 'en' ? '（英語）' : ''}`,
      '',
      `scripts/qa/catalog.mjs で撮った。幅：${passes.map((p) => `${p.tag}（${p.w}×${p.h}・撮れた ${p.ok} 画面 ${p.shots ?? 0} 枚・開けなかった ${p.fail}・${p.sec} 秒）`).join('／')}`,
      '',
      'ファイルは `<幅>/<画面の id>.png`。縦に長い画面の続きは `~2`・`~3`…。6 枚ずつの見開きは `<幅>/sheet_NN.png`。',
      '`tab.<部門>.<サブタブ>` は下の帯の画面（うしろの `.<部分>` は、1 つのサブタブにまとめた画面のその部分から）。',
      '',
      `| 画面の id | 開き方 | ${tags.join(' | ')} |`,
      `|---|---|${tags.map(() => '---').join('|')}|`,
      ...all.map((r) => `| \`${r.id}\` | ${esc(r.how)} | ${tags.map((t) => (r.by[t]?.files.length ? `${r.by[t].files.length} 枚${r.by[t].note ? `（${esc(r.by[t].note.trim())}）` : ''}` : esc(r.by[t]?.note || '—'))).join(' | ')} |`),
      '',
      '## 開けなかった画面',
      '',
      ...(all.some((r) => tags.some((t) => !r.by[t]?.files.length))
        ? all.flatMap((r) => tags.filter((t) => !r.by[t]?.files.length).map((t) => `- \`${r.id}\`（${t}）：${r.by[t]?.note || '撮っていない'}`))
        : ['なし']),
      '',
      '## JS のエラー',
      '',
      ...(passes.some((p) => p.errors.length) ? passes.flatMap((p) => p.errors.map((e) => `- ${p.tag}：${e}`)) : ['なし']),
      '',
    ].join('\n');
    const suffix = lang === 'en' ? '-en' : '';
    writeFileSync(join(base, `index${suffix}.md`), md);
    writeFileSync(join(base, `index${suffix}.json`), `${JSON.stringify({ save, lang, passes, screens: all }, null, 2)}\n`);
  }
}
await browser.close();
process.exit(bad ? 1 : 0);
