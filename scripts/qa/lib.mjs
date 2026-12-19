/**
 * 束 Q（QA キット）：撮影・確かめの道具の共通の部品（shot・frames・catalog・tut-run・saves-check が使う。docs/QA_KIT.md）。
 *
 * - ゲームを開く：共通基盤（https://bearko.games/**）への通信は必ず断つ・サービスワーカーは止める（毎回 13MB を保存しにいかない）。
 * - セーブ：ページを読む前に localStorage に入れる（<名前>.ls.json があれば、セーブの外の印＝トロフィーの記録も入れる）。
 * - エラー：捕まえられなかった例外（pageerror）とコンソールのエラー。断った共通基盤の読み込み失敗は数えない。
 * Playwright は手元の node_modules か、NODE_PATH の先（作業環境）から読む。
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);

/** セーブ本体のキー・言語のキー（src/island/p1/qa.ts・src/i18n.ts と同じ値） */
export const SAVE_KEY = 'mycryptoisland.p1.v2';
export const LANG_KEY = 'mycryptoworkshop.lang';
/** 断つ通信（共通基盤） */
export const PLATFORM = 'https://bearko.games/**';
/** 起動が済んだ目印（新しい画面の上の帯） */
export const READY = '.uxm-hud';
/** 既定の URL（静的に配った本番ビルド。README のとおり 5411 番） */
export const DEFAULT_URL = process.env.QA_URL || 'http://localhost:5411/';

export function playwright() {
  try {
    return require('playwright');
  } catch {
    throw new Error('playwright が見つからない（npm i -D playwright か、NODE_PATH に入れる）');
  }
}

/**
 * 引数を読む：`--名前 値`・`--名前=値`・値の無い旗（flags に名前を書く）。同じ名前を 2 回書いたら配列。
 * 残りは _ に。
 */
export function parseArgs(argv, flags = []) {
  const out = { _: [] };
  const put = (k, v) => {
    if (k in out) out[k] = [].concat(out[k], v);
    else out[k] = v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      out._.push(a);
      continue;
    }
    const eq = a.indexOf('=');
    const k = (eq > 0 ? a.slice(2, eq) : a.slice(2)).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (eq > 0) put(k, a.slice(eq + 1));
    else if (flags.includes(k)) put(k, true);
    else put(k, argv[++i] ?? '');
  }
  return out;
}

/** セーブのフォルダ（--saves か QA_SAVES_DIR。名前だけ渡されたときに探す） */
export const savesDir = (dir) => dir || process.env.QA_SAVES_DIR || '';

/**
 * セーブを localStorage の値の組にする。
 * save：ファイル（<名前>.json＝セーブ本体／<名前>.ls.json＝値の組）か、名前だけ（dir の中を探す）。
 * 本体のファイルのとなりに <名前>.ls.json があれば、そちら（セーブの外の印つき）を使う。
 */
export function readSave(save, dir = '') {
  let file = save;
  if (!/[\\/]/.test(save) && !/\.json$/.test(save)) file = join(savesDir(dir) || '.', `${save}.json`);
  file = resolve(file);
  const ls = file.endsWith('.ls.json') ? file : file.replace(/\.json$/, '.ls.json');
  if (existsSync(ls)) return { file: ls, ls: JSON.parse(readFileSync(ls, 'utf8')), full: true };
  if (!existsSync(file)) throw new Error(`セーブが無い：${file}`);
  const raw = readFileSync(file, 'utf8');
  // 値の組（{ "mycryptoisland.p1.v2": "..." }）ならそのまま。セーブ本体ならキーを付ける
  try {
    const o = JSON.parse(raw);
    if (o && typeof o === 'object' && typeof o[SAVE_KEY] === 'string') return { file, ls: o, full: true };
  } catch {
    throw new Error(`セーブを読めない（JSON でない）：${file}`);
  }
  return { file, ls: { [SAVE_KEY]: raw }, full: false };
}

/**
 * ゲームを開く。返すもの：browser・context・page・errors（JS のエラー）・close()。
 * o：url・save（readSave の結果の ls か、ファイル・名前）・saves（フォルダ）・w・h・dpr・lang（ja|en）・reduce（動きを減らす）・
 *    touch（既定：幅 600 未満なら指）・sw（サービスワーカーを止めない）・wait（起動の目印のあと待つ ms。既定 0）・storage（ほかに入れる localStorage の値）・
 *    always（読み直すたびに localStorage を入れ直す）・browser（開いてあるブラウザを使う）・clock（時計を握る：stepper で止めてコマ送りする）・
 *    title（題の画面を通る：［はじめる］／［つづきから］を押して地図へ。既定は URL に ?title=0 を付けて題の画面を出さない＝今までどおり地図から）
 */
export async function openGame(o = {}) {
  const { chromium } = playwright();
  const w = Number(o.w) || 390;
  const h = Number(o.h) || 844;
  const phone = o.touch ?? w < 600;
  const lang = o.lang === 'en' ? 'en' : 'ja';
  const browser = o.browser ?? (await chromium.launch());
  const context = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: Number(o.dpr) || 2,
    hasTouch: !!phone,
    isMobile: !!phone,
    locale: lang === 'en' ? 'en-US' : 'ja-JP',
    serviceWorkers: o.sw ? 'allow' : 'block',
    ...(o.reduce ? { reducedMotion: 'reduce' } : {}),
  });
  // 共通基盤への通信は必ず断つ
  await context.route(PLATFORM, (r) => r.abort());
  const ls = { [LANG_KEY]: lang, ...(o.storage ?? {}) };
  let saveFile = null;
  if (o.save) {
    const sv = typeof o.save === 'string' ? readSave(o.save, o.saves) : { ls: o.save, file: null };
    Object.assign(ls, sv.ls);
    saveFile = sv.file;
  }
  // ページを読む前に入れる。入れるのは最初の 1 回だけ（ゲームが自分で読み直したとき＝言語の切り替え・islandDebug.load の reload に、
  // 進んだセーブを元に戻さない）。always：読み直すたびに入れ直す
  await context.addInitScript(
    ({ ls, always }) => {
      try {
        if (!always && sessionStorage.getItem('qa.init')) return;
        for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v);
        sessionStorage.setItem('qa.init', '1');
      } catch {
        // 保存先が使えなければ、そのまま
      }
    },
    { ls, always: !!o.always },
  );
  const page = await context.newPage();
  // 時計を握る（frames.mjs のコマ送り）：ページを読む前に入れておく。止めるまでは、ふつうに流れる
  if (o.clock) await page.clock.install();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e?.message ?? e)}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const url = m.location()?.url ?? '';
    // 断った共通基盤の読み込み失敗は数えない
    if (url.startsWith('https://bearko.games/')) return;
    errors.push(`console: ${m.text()}${url ? ` (${url})` : ''}`);
  });
  const url = titleUrl(o.url || DEFAULT_URL, !!o.title);
  await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
  await page.waitForSelector(`${READY}, .isl-boot-fail`, { state: 'attached', timeout: 60_000 });
  if (await page.$('.isl-boot-fail')) throw new Error('読み込みの失敗の表示が出た');
  if (o.title) await passTitle(page);
  if (o.wait) await page.waitForTimeout(Number(o.wait));
  const own = !o.browser;
  return { browser, context, page, errors, url, saveFile, close: async () => (own ? browser.close() : context.close()) };
}

/**
 * 題の画面（src/island/uix/screens/title.ts）：URL の印。title が偽なら ?title=0（題の画面を出さずに地図から。セーブを入れて開く道具の既定）、
 * 真なら ?title=1（同じタブで 1 度通ったあとでも出す）。URL にもう title があれば、そのまま
 */
export function titleUrl(url, title = false) {
  const u = new URL(url);
  if (!u.searchParams.has('title')) u.searchParams.set('title', title ? '1' : '0');
  return u.toString();
}
/** 題の画面の主役のキー（［はじめる］か［つづきから］）を押して、幕が晴れて題の画面が消えるまで待つ */
export async function passTitle(page, timeout = 60_000) {
  await page.waitForSelector('.uxo-title .uxo-main', { timeout });
  await page.click('.uxo-title .uxo-main');
  await page.waitForSelector('.uxo-title', { state: 'detached', timeout });
}

/** ページの中で JS を動かす（await を書ける。返した値が返る） */
export const run = (page, js) => page.evaluate(`(async () => { ${js}\n })()`);

/** 画面に出ているもの（会話・窓・カード・手引き・画面）。空なら地図だけ */
export function overlays(page) {
  return page.evaluate(() => {
    const root = document.getElementById('isl-ui');
    if (!root) return ['#isl-ui が無い'];
    const vis = (e) => {
      const r = e.getBoundingClientRect();
      const st = getComputedStyle(e);
      return !e.hidden && r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
    };
    const names = { '.isl-talk': '会話', '.isl-modal': '窓', '.isl-cardm': 'カード', '.isl-rp-reveal': '月次報告の発表', '.isl-disaster': '災害の演出', '.isl-tour': '流れの案内', '.isl-advisor': 'マインちゃんの吹き出し', '.isl-sheet': '画面', '.isl-picker': '選ぶ窓', '.isl-pop': '吹き出し', '.isl-place-bar': '建てるバー', '.isl-news-list': 'ニュースの一覧' };
    const out = [];
    for (const [sel, name] of Object.entries(names)) if ([...document.querySelectorAll(sel)].some(vis)) out.push(name);
    return out;
  });
}

/**
 * 画面の切り替えの幕（網目の幕。行き先の名前の札 .ux-wipe-label が出ているあいだ）が晴れるまで待つ。
 * 幕は 0.5 秒ほどだが、機械が混んでいると数秒かかる。晴れたら、もう少し（after ms）待つ。待ちきれなければ false
 */
export async function settled(page, o = {}) {
  const ok = await page
    .waitForFunction(() => !(document.querySelector('.ux-wipe-label')?.textContent ?? ''), null, { timeout: o.timeout ?? 20_000, polling: 100 })
    .then(() => true)
    .catch(() => false);
  await page.waitForTimeout(o.after ?? 150);
  return ok;
}

/** フォルダを作る（ファイルの親） */
export function ensureDir(file) {
  mkdirSync(dirname(resolve(file)), { recursive: true });
  return file;
}

/**
 * 画像を並べて 1 枚にする（見開き・コマの並び）。ブラウザで HTML を組んで撮る（外の道具は使わない）。
 * items：{ file（PNG の場所）か data（data URL）・label }。cols：列の数。cell：1 コマの幅（CSS px）。
 */
export async function contactSheet(browser, items, out, o = {}) {
  const cols = o.cols ?? 3;
  const cell = o.cell ?? 260;
  const src = (x) => x.data ?? `data:image/png;base64,${readFileSync(x.file).toString('base64')}`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:10px;background:#15171c;color:#f3f1e6;font:13px/1.35 system-ui,sans-serif;width:max-content}
    h1{font-size:14px;margin:0 0 8px;font-weight:600}
    .g{display:grid;grid-template-columns:repeat(${cols},${cell}px);gap:10px}
    figure{margin:0;background:#22252d;border:1px solid #3a3f4b}
    figure img{display:block;width:${cell}px;height:auto}
    figcaption{padding:4px 6px;font-size:12px;word-break:break-all;background:#0d0e12;color:#ffd166}
    figcaption small{color:#b9bcc6;display:block}
  </style>${o.title ? `<h1>${esc(o.title)}</h1>` : ''}<div class="g">${items
    .map((x) => `<figure><figcaption>${esc(x.label ?? '')}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</figcaption><img src="${src(x)}"></figure>`)
    .join('')}</div>`;
  const ctx = await browser.newContext({ viewport: { width: cols * (cell + 10) + 30, height: 600 }, deviceScaleFactor: o.dpr ?? 1 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => Promise.all([...document.images].map((im) => (im.complete ? null : new Promise((r) => ((im.onload = r), (im.onerror = r))))))); // 絵が出るまで
  await page.screenshot({ path: ensureDir(out), fullPage: true });
  await ctx.close();
  return out;
}

/**
 * コマ送り（openGame の clock: true で開いたページ）。時間を止めて、dt ミリ秒ずつ進める。
 * - JS の時間（Date・performance.now・setTimeout・requestAnimationFrame）は Playwright の時計で進める。
 * - CSS の動き（transition・animation）は時計では止まらないので、Web Animations で 1 つずつ止めて、同じだけ進める
 *   （止めたあとに始まった動きは、始まったコマを 0 として次のコマから進む：ずれは 1 コマ以内）。終わりまで来た動きは終わらせる
 *   （「動きが終わった」の合図を待つ画面が進むように）。
 * 機械が混んでいても、コマの間隔は変わらない（設計どおりの動きを見る道具。実際のコマ落ちは見えない）。
 */
export async function stepper(page) {
  // 止める時刻は「いま」より先でないといけない。聞いてから止めるまでのあいだにも時間は流れるので（機械が混んでいると数百 ms）、余裕を広げながら試す
  let paused = false;
  for (const ahead of [100, 400, 1500, 6000]) {
    const now = await page.evaluate(() => Date.now());
    paused = await page.clock.pauseAt(now + ahead).then(
      () => true,
      () => false,
    );
    if (paused) break;
  }
  if (!paused) throw new Error('時間を止められなかった');
  const sync = (dt) =>
    page.evaluate((dt) => {
      const w = window;
      w.__qaAnims ??= new Map();
      w.__qaDone ??= new WeakSet();
      let n = 0;
      for (const an of document.getAnimations()) {
        // 終わらせた動き（終わりの形のまま残っているもの）は、もう触らない
        if (w.__qaDone.has(an)) continue;
        let t = w.__qaAnims.get(an);
        if (t === undefined) {
          // はじめて見る動き：止める（止める前から動いていたものは、その位置から。止めたあとに始まったものは 0 から）
          t = typeof an.currentTime === 'number' && w.__qaFirst ? an.currentTime : 0;
          try {
            an.pause();
          } catch {
            continue;
          }
        } else t += dt;
        // 終わりまで来た動きは、終わらせる（止めたままだと「動きが終わった」の合図＝transitionend・animationend が出ず、それを待つ画面が進まない）
        const end = an.effect?.getComputedTiming?.().endTime;
        if (typeof end === 'number' && Number.isFinite(end) && t >= end) {
          w.__qaAnims.delete(an);
          w.__qaDone.add(an);
          try {
            an.finish();
          } catch {
            // 終わらせられない動きはそのまま
          }
          continue;
        }
        w.__qaAnims.set(an, t);
        try {
          an.currentTime = t;
        } catch {
          // 動かせないものはそのまま
        }
        n++;
      }
      w.__qaFirst = false;
      return n;
    }, dt);
  await page.evaluate(() => void (window.__qaFirst = true));
  await sync(0);
  let at = 0;
  return {
    /** dt ミリ秒進める。動いている CSS の動きの数を返す */
    step: async (dt) => {
      await page.clock.runFor(dt);
      at += dt;
      return sync(dt);
    },
    at: () => at,
    /** 時間をまた流す */
    resume: async () => {
      await page.evaluate(() => {
        for (const an of window.__qaAnims?.keys() ?? []) {
          try {
            an.play();
          } catch {
            // 終わった動き
          }
        }
        window.__qaAnims = new Map();
      });
      await page.clock.resume();
    },
  };
}
