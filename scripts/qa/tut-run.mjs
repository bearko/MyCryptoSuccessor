#!/usr/bin/env node
/**
 * 束 Q（QA キット）：1 か月目のチュートリアルを、画面の案内に従って最後まで押す（回帰の確かめ。docs/QA_KIT.md）。
 *
 *   node scripts/qa/tut-run.mjs [--url http://localhost:5411/] [--w 390 --h 844] [--lang ja|en] [--shots <フォルダ>] [--timeout 600] [--verbose]
 *
 * 何も無い状態から始めて、画面に出ている目印だけを見て押す（ゲームの中身は書き換えない・islandDebug は状態を読むだけ）：
 *   1. 会話（.isl-talk）               → 送りのキー（.uxc-talk-go。最後の枚は決めるキー）
 *   2. 流れの案内（.isl-tour）          → 「タップ」の印（.isl-tour-tap）・タップで進む一言（.isl-tour-box.is-click）。見守る所は待つ
 *   3. 月次報告                         → 発表の演出は押して進める・報告は主のキー（つぎへ … 地図へもどる）
 *   4. 選ぶ引き出し（.isl-picker）      → 決めるキー（.uxp-decide）が押せれば押す。まだなら、おすすめの札（「いちばん向いている」「おすすめ」）を選ぶ
 *   5. 置くモード（.isl-place-bar）     → 決めるキー（建てる）
 *   6. 光る枠（.uxc-guide：いま押す所） → その真ん中を押す（⏩ で待つ段は、⏩ を 1 回押したら待つ）。光る枠の付かない主のキー
 *      （スキルツリーの本社の「タップして開放」・「開放する」「研究する」・人材登用の「調達にいちばん向いている」候補の「雇う」）は、それを押す
 *   7. 指さし（.isl-point 👈）          → 指している建物を押す
 *   8. マインちゃんの吹き出しのボタン   → 押す
 *   9. 画面が開いていて、押す所がもう無い → ✕ で閉じる（「見終わったら閉じて次へ」の段）
 *  10. どれも無い                       → 待つ（工事・月の締め）
 * 途中で進まなくなったら、止まった段と画面に出ているものを出して、そのときの画面を撮る。
 *
 * 標準出力：STEP <段>（段が進むたび）・FINAL {tut, day, …}・ERRS [...]。`FINAL` の tut が 99 で `ERRS []` なら成功（終了コード 0）。
 * SCROLLED [...]：押す所が画面の外（ほかの物の下）にあって、スクロールして探した所（案内が指す物が見えていない所の手がかり）。
 * NOTE …：案内どおりに押しても進まず、別の道で進めた所（FINAL の notes にも入る。直ると消える）。
 * --shots：段が進むたび・会話の 1 枚目ごとに撮る（チュートリアルの流れの点検用）。
 */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { openGame, parseArgs } from './lib.mjs';

const a = parseArgs(process.argv.slice(2), ['verbose', 'help', 'measure', 'reduce']);
if (a.help) {
  console.log('使い方は scripts/qa/tut-run.mjs の頭のコメント（docs/QA_KIT.md）');
  process.exit(0);
}
const W = Number(a.w) || 390;
const H = Number(a.h) || (W < 600 ? 844 : 800);
const LIMIT = (Number(a.timeout) || 600) * 1000;
/** 進まなくなったとみなす時間（実際の秒。機械が混んでいると会話の 1 枚にも数秒かかる） */
const STALL = (Number(a.stall) || 90) * 1000;
const shotsDir = a.shots ? resolve(String(a.shots)) : null;
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

// 初めて遊ぶ人と同じ道：題の画面の［はじめる］を押してから（束 Q・W2G）
const g = await openGame({ url: a.url, w: W, h: H, dpr: Number(a.dpr) || 1, lang: a.lang, reduce: !!a.reduce, title: true });
const { page, errors } = g;
const log = (...xs) => a.verbose && console.log('  ·', ...xs);

/** 画面に出ている目印を読む（ページの中）。押す所は画面の座標で返す */
const VIEW = () => {
  const root = document.getElementById('isl-ui');
  const d = window.islandDebug;
  const s = d.state();
  const vis = (e) => {
    if (!e || e.hidden) return false;
    const r = e.getBoundingClientRect();
    const st = getComputedStyle(e);
    return r.width > 2 && r.height > 2 && st.visibility !== 'hidden' && st.display !== 'none';
  };
  const mid = (e) => {
    const r = e.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  };
  const text = (e) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  /** 押す所が画面の外・ほかの物の下なら、見える所までスクロールしてから場所を返す（人がスクロールして探すのと同じ） */
  const reach = (e) => {
    const hit = () => {
      const p = mid(e);
      if (p.x < 0 || p.y < 0 || p.x >= innerWidth || p.y >= innerHeight) return false;
      const top = document.elementFromPoint(p.x, p.y);
      return !!top && (e.contains(top) || top.contains(e));
    };
    if (!hit()) {
      e.scrollIntoView({ block: 'center', inline: 'nearest' });
      out.scrolled = `${text(e).slice(0, 16)}${hit() ? '' : '（まだ隠れている）'}`;
    }
    return mid(e);
  };
  const one = (sel, from = root) => [...from.querySelectorAll(sel)].find(vis) ?? null;
  const out = { tut: s.tut ?? null, day: s.day, money: Math.round(s.money), reports: s.reports.length, speed: d.speed(), zoom: d.cam.zoom };
  // 1. 会話
  const talk = one('.isl-talk');
  if (talk) {
    const go = one('.uxc-talk-go', talk);
    out.talk = { ...(go ? mid(go) : mid(talk)), kind: go?.dataset.talk ?? 'box', text: text(one('.isl-talk-text', talk)) };
  }
  // 2. 流れの案内（束 Q・W2A：字幕が自動で進む見学は、押さずに見る）
  const tour = one('.isl-tour');
  if (tour) {
    const tap = one('.isl-tour-tap', tour);
    const click = one('.isl-tour-box.is-click', tour);
    const auto = !!one('.isl-tour-box[data-auto]', tour);
    out.tour = auto ? { kind: 'watch' } : tap ? { ...mid(tap), kind: 'tap' } : click ? { ...mid(click), kind: 'click' } : { kind: 'watch' };
    out.tour.text = text(one('.isl-talk-text', tour));
  }
  // 3. 月次報告（発表の演出・報告の画面）
  const reveal = one('.isl-rp-reveal');
  if (reveal) out.reveal = mid(reveal);
  const rep = one('.is-report-sheet');
  if (rep) {
    const key = one('.ux-key--main.ux-key--big', rep) ?? one('.uxs-rp-skip', rep);
    const skip = one('.uxs-rp-skip', rep);
    if (key) out.report = { ...mid(key), text: text(key), page: text(one('.uxs-rp-pages', rep)), skip: skip ? { ...mid(skip), text: text(skip) } : null };
  }
  // 4. 選ぶ引き出し
  const pick = one('.isl-picker');
  if (pick) {
    const decide = one('.uxp-decide', pick);
    const cards = [...pick.querySelectorAll('.uxp-card.is-tap, [role="button"], button.isl-ext, .uxs-cmp-grid > *')].filter(vis).filter((c) => !c.classList.contains('is-off') && c.getAttribute('aria-disabled') !== 'true' && !c.closest('.uxp-foot'));
    const best = cards.find((c) => c.hasAttribute('data-best') || c.querySelector('.uxp-card-badge, .ux-tape--amber, [class*="badge"]')) ?? cards.find((c) => /おすすめ|いちばん向いている|pick|Best/i.test(c.textContent ?? ''));
    const sel = cards.find((c) => c.classList.contains('is-sel') || c.getAttribute('aria-pressed') === 'true');
    out.picker = {
      title: text(one('.uxp-drawer-head h3', pick)),
      decide: decide && !decide.disabled ? { ...mid(decide), text: text(decide) } : null,
      best: best && !sel ? { ...reach(best), text: text(best) } : null,
      first: cards[0] && !best && !sel ? { ...reach(cards[0]), text: text(cards[0]) } : null,
      selected: !!sel,
      n: cards.length,
    };
  }
  // 5. 置くモード
  const bar = one('.isl-place-bar');
  if (bar) {
    const ok = one('.isl-btn.is-on.is-big', bar) ?? one('.ux-key--main', bar);
    out.place = ok ? { ...mid(ok), text: text(ok) } : { blocked: text(bar) };
  }
  // 6. 光る枠（いま押す所）
  const ring = document.querySelector('.uxc-guide');
  if (ring && vis(ring)) {
    const p = mid(ring);
    const top = document.elementFromPoint(p.x, p.y);
    const speedBox = top?.closest('.isl-speed');
    const btn = top?.closest('button, [role="button"]');
    out.ring = { ...p, what: text(btn ?? top) || (top?.className ?? ''), cls: String((btn ?? top)?.className ?? '').slice(0, 80), speed: !!speedBox, speedGuide: !!speedBox?.querySelector('.isl-btn.is-guide') };
    // ⏩ で待つ段：光っている ⏩（まだ押していない）があれば、その場所
    // 束 Q（W2A）：案内の箱（下の一言・地図の吹き出し）が、光る枠を隠しているか
    const rr = ring.getBoundingClientRect();
    out.ring.covered = ['.isl-dock', '.isl-advisor'].some((sel) => {
      const e = one(sel);
      if (!e || (top && e.contains(top))) return false;
      const b = e.getBoundingClientRect();
      return b.left < rr.right && rr.left < b.right && b.top < rr.bottom && rr.top < b.bottom;
    });
    const ff = speedBox?.querySelector('.isl-btn.is-guide');
    if (ff && vis(ff)) out.ring.ff = mid(ff);
  }
  // 6b. 光る空き地の「ここをタップ」（束 Q・W2A：押すとその場で建つ）
  const spot = one('.isl-spot-tap');
  if (spot) out.spot = mid(spot);
  // 6c. 発掘（下見）：マインちゃんの一言の OK・壁（なぞる）・発掘終了の札
  const digEl = one('.isl-dig');
  if (digEl) {
    const okb = one('.isl-dig-mine button', digEl);
    const cellsV = [...digEl.querySelectorAll('.isl-dig-cell')].filter(vis).map(mid);
    const endCard = one('.uxw-dg-endcard, .isl-dig-endcard', digEl);
    const endKeys = endCard ? [...endCard.querySelectorAll('button')].filter(vis) : [];
    out.dig = { run: !!s.digRun, ok: okb ? mid(okb) : null, cells: cellsV.slice(0, 40), end: endKeys.length ? { ...mid(endKeys[endKeys.length - 1]), text: text(endKeys[endKeys.length - 1]) } : null };
  }
  // 7. 指さし（建物の右横の 👈。main.ts の updatePoint：建物の位置 ＋（95, −70）× 拡大率）
  const point = one('.isl-point');
  if (point) {
    const x = parseFloat(point.style.left);
    const y = parseFloat(point.style.top);
    out.point = { x: Math.round(x - 95 * d.cam.zoom), y: Math.round(y + 70 * d.cam.zoom) };
  }
  // 8. マインちゃんの吹き出しのボタン・ミッションの「▶」
  const adv = one('.isl-advisor');
  const advBtn = adv ? one('button', adv) : null;
  if (advBtn) out.bubble = { ...mid(advBtn), text: text(advBtn) };
  // 9. 開いている画面・吹き出し（✕）
  const sheet = one('.isl-sheet');
  if (sheet) {
    const x = one('.isl-sheet-head .isl-btn.ux-x', sheet) ?? one('.isl-sheet-head .isl-btn:not(.isl-next-mini)', sheet) ?? one('.isl-sheet-head button:last-child', sheet);
    out.sheet = { title: text(one('.isl-sheet-head', sheet)), close: x ? mid(x) : null };
    // 光る枠の付かない「ここを押す」：スキルツリーの本社の「タップして開放」・説明の板の主のキー（開放する・研究する）・
    // 人材登用の「調達にいちばん向いている」候補の「雇う」
    const cta = one('.isl-tree-root .uxk-root-cta', sheet);
    const treeKey = [...sheet.querySelectorAll('.isl-tree-detail .isl-btn.is-on')].find((e) => vis(e) && !e.disabled);
    // 束 R（R4）：雇うキーは候補の説明の窓（.isl-picker）の主のキー。手引きのおすすめの人は is-hot
    const hire = one('.isl-picker .uxh-hire.is-hot') ?? one('.uxh-cand.is-rec .uxh-hire', sheet);
    if (treeKey) out.cta = { ...reach(treeKey), text: text(treeKey) };
    else if (cta) out.cta = { ...mid(cta.closest('.isl-tree-root') ?? cta), text: text(cta) };
    else if (hire && !hire.disabled) out.cta = { ...reach(hire), text: text(hire) };
  }
  const pop = one('.isl-pop');
  if (pop) {
    const key = one('.isl-pop-act, .isl-pop-confirm, .isl-btn.is-on', pop);
    out.pop = { text: text(pop), key: key ? { ...mid(key), text: text(key) } : null };
  }
  const modal = [...root.querySelectorAll('.isl-modal')].filter(vis).filter((m) => !m.classList.contains('isl-talk'))[0];
  if (modal) {
    const key = one('.ux-key--main, .isl-btn.is-on, button', modal);
    out.modal = { text: text(modal), key: key ? { ...mid(key), text: text(key) } : null };
  }
  out.toast = text(one('.isl-toast'));
  // 測る（--measure）：いま画面に出ている案内の文（全文）と、節目
  const full = (e) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  out.read = {
    bubble: full(one('.isl-advisor .isl-bubble')),
    dock: full(one('.isl-dock')),
    praise: full(one('.isl-praise')),
    tourText: full(one('.isl-tour .isl-talk-text')),
    talkFull: full(one('.isl-talk .isl-talk-text')),
  };
  out.sale = !!s.flags.firstSale;
  out.dug = !!(s.digRun?.got?.cells || (s.digRun && s.digRun.wait != null && s.digRun.wait < (s.flags.digTry === 'run' ? 3 : 1)) || s.flags.digTry === 'done' || s.flags.digMeet === 'skill' || s.flags.digMeet === 'done');
  out.digging = !!s.digRun;
  out.mission = text(one('.isl-mis.is-tut .isl-mis-text'));
  return out;
};

const tap = async (p, why, send = false) => {
  log(`押す (${p.x}, ${p.y})：${why}`);
  M.taps++;
  if (send) M.sends++;
  if (a.measure) M.log.push(`${M.taps}${send ? '（送り）' : ''}：${why}`);
  if (W < 600) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
};
// 束 Q（W2A）：新しい並び（scm・recruit・hire は 2 か月目の「買う人を雇おう」へ。digTry は発掘の下見）
const TUT_ID = ['workshop', 'wsWait', 'craft', 'mats', 'shop', 'shopWait', 'sell', 'haul', 'firstSale', 'digTry', 'month', 'ranking'];
/** 段の名前（14：全部の段を終えて、おしまいの会話を待っているところ） */
const stepName = (k) => (k === 99 ? 'done' : k === TUT_ID.length ? 'endTalk' : (TUT_ID[k] ?? String(k)));

const t0 = Date.now();
let lastStep = -1;
let lastTalk = '';
let lastSig = '';
let lastMove = Date.now();
let acts = 0;
let idleSheet = 0;
let idlePop = 0;
let shotN = 0;
let fail = null;
let v = null;
const steps = [];
/** 束 Q（W2A）：案内の箱が光る枠を隠した所（段｜枠の字。同じ所は 1 回） */
const covers = new Set();
/**
 * 測る（--measure。findings/R3.md と同じ「人の速さをまねた時間」）：読む字数 × 120ms ＋ 押す 1 手ごとに TAP_MS ＋ 待ち（押す所が無い時間）。
 * TAP_MS は R3 の手引きの区間（13 分半・94 手・3,716 字・待ち約 30 秒）から逆算した「探して押す」1 手の平均。
 * 読む字数：会話・流れの案内・地図の吹き出し・画面の中の一言（下の箱）・ほめ言葉の、新しく出た文（空白と [[ ]] を除いた字数）
 */
const READ_MS = 120;
const TAP_MS = Number(a.tapMs) || 3500;
const M = { taps: 0, sends: 0, read: 0, waitMs: 0, seen: new Set(), at: {}, log: [] };
const clen = (x) => [...String(x ?? '').replace(/\s|\[\[|\]\]/g, '')].length;
const human = () => M.read * READ_MS + M.taps * TAP_MS + M.waitMs;
const readNew = (v) => {
  if (!a.measure || !v.read) return;
  for (const [k, x] of Object.entries(v.read)) {
    if (!x || k === 'talkFull') continue;
    const key = `${k}|${x}`;
    if (M.seen.has(key)) continue;
    M.seen.add(key);
    M.read += clen(x);
  }
};
const mark = (name, v) => {
  if (!a.measure || M.at[name]) return;
  M.at[name] = { sec: Math.round(human() / 1000), taps: M.taps, sends: M.sends, read: M.read, day: v.day, money: v.money };
  console.log(`MARK ${name} ${JSON.stringify(M.at[name])}`);
};
/** 押す所が画面の外にあって、スクロールして探した所（案内の点検の手がかり） */
const scrolls = [];
/** 案内どおりに押しても進まず、別の道で進めた所（直ると消える） */
const notes = [];
let reportKey = '';
let reportTries = 0;
const snap = async (name) => {
  if (!shotsDir) return;
  await page.screenshot({ path: join(shotsDir, `${String(++shotN).padStart(2, '0')}-${name}.png`) }).catch(() => undefined);
};

try {
  for (;;) {
    v = await page.evaluate(VIEW);
    const now = Date.now();
    if (v.scrolled) {
      log(`スクロールして探した：${v.scrolled}`);
      scrolls.push({ step: stepName(v.tut), what: v.scrolled });
      await page.waitForTimeout(250);
      v = await page.evaluate(VIEW);
    }
    readNew(v);
    if (v.ring?.covered) covers.add(`${stepName(v.tut)}|${v.ring.what.slice(0, 18)}`);
    if (v.sale) mark('firstSale', v);
    if (v.dug) mark('firstDig', v);
    if (v.tut !== lastStep) {
      if (a.measure) mark(`step:${stepName(v.tut)}`, v);
      lastStep = v.tut;
      acts = 0;
      steps.push({ step: stepName(v.tut), sec: Math.round((now - t0) / 1000), day: v.day });
      console.log(`STEP ${stepName(v.tut)}（${Math.round((now - t0) / 1000)} 秒・${v.day} 日目）`);
      await snap(`step-${stepName(v.tut)}`);
    }
    // 終わり：段が 99 で、会話も窓も画面も出ていない
    if (v.tut === 99 && !v.talk && !v.tour && !v.reveal && !v.report && !v.picker && !v.modal) break;
    // 進んでいるか（段・日・画面に出ているものが変わったか）
    const sig = JSON.stringify([v.tut, v.day, v.talk?.text, v.tour?.kind, v.tour?.text, !!v.reveal, v.report?.text, v.picker?.title, v.picker?.selected, !!v.place, v.ring?.what, v.sheet?.title, !!v.pop, v.modal?.text, v.mission]);
    if (sig !== lastSig) {
      lastSig = sig;
      lastMove = now;
    }
    if (now - lastMove > STALL) {
      fail = `進まなくなった（${Math.round(STALL / 1000)} 秒、画面が変わらない）`;
      break;
    }
    if (now - t0 > LIMIT) {
      fail = `時間切れ（${Math.round(LIMIT / 1000)} 秒）`;
      break;
    }
    // 同じ段で押し続けている（開いては閉じるの繰り返しなど）
    if (++acts > 500) {
      fail = '同じ段で 500 回動いても進まない';
      break;
    }
    let wait = 350;
    if (v.talk) {
      if (v.talk.text !== lastTalk) {
        if (!lastTalk || v.talk.kind) await snap(`talk-${stepName(v.tut)}`);
        lastTalk = v.talk.text;
      }
      if (a.measure) {
        // 字が出そろうまで待ってから数える（人は読み終えてから送る）
        let prev = '';
        let same = 0;
        for (let k = 0; k < 40 && same < 3; k++) {
          const cur = await page.evaluate(() => (document.querySelector('.isl-talk .isl-talk-text')?.textContent ?? '').replace(/\s+/g, ' ').trim());
          same = cur === prev ? same + 1 : 0;
          prev = cur;
          await page.waitForTimeout(250);
        }
        // 1 字ずつ出る（1 秒に約 24 字）。出そろうまで待つ（人は読み終えてから送る）
        if (!M.shown || M.shown.text !== prev) M.shown = { text: prev, at: Date.now() - 750 };
        const left = M.shown.at + clen(prev) * 45 + 300 - Date.now();
        if (left > 0) await page.waitForTimeout(left);
        const key = `talk|${M.taps}|${prev}`;
        if (!M.seen.has(key)) {
          M.seen.add(key);
          M.read += clen(prev);
        }
      }
      await tap(v.talk, `会話を送る「${v.talk.text.slice(0, 16)}…」`, true);
      wait = 450;
    } else if (v.tour) {
      lastTalk = '';
      if (v.tour.kind === 'watch') {
        log(`流れの案内：見守る「${v.tour.text.slice(0, 16)}…」`);
        wait = 500;
      } else {
        await tap(v.tour, `流れの案内（${v.tour.kind}）「${v.tour.text.slice(0, 16)}…」`, v.tour.kind === 'click');
        wait = 500;
      }
    } else if (v.dig) {
      lastTalk = '';
      if (v.dig.ok) {
        await tap(v.dig.ok, '発掘：マインちゃんの一言の OK');
        wait = 400;
      } else if (v.dig.run && v.dig.cells.length) {
        // なぞる（押したまま 5 マス動かす。人が指でなぞるのと同じ 1 手）
        const cs = v.dig.cells;
        const row = cs.filter((c) => Math.abs(c.y - cs[Math.floor(cs.length / 2)].y) < 4);
        const path = (row.length >= 3 ? row : cs).slice(0, 6);
        M.taps++;
        if (a.measure) M.log.push(`${M.taps}：発掘：なぞる（${path.length} マス）`);
        await page.mouse.move(path[0].x, path[0].y);
        await page.mouse.down();
        for (const c of path) {
          await page.mouse.move(c.x, c.y, { steps: 4 });
          await page.waitForTimeout(260);
        }
        await page.mouse.up();
        wait = 300;
      } else if (v.dig.end) {
        await tap(v.dig.end, `発掘終了の札：${v.dig.end.text}`);
        wait = 700;
      } else wait = 400;
    } else if (v.reveal) {
      await tap(v.reveal, '月次報告の発表を進める');
      wait = 500;
    } else if (v.report) {
      // 同じページの同じキーを押しても進まない（3 回）：見出しの「とばす」で閉じる。案内どおりに押しても進まなかった所として残す
      const rk = `${v.report.page}|${v.report.text}`;
      reportTries = rk === reportKey ? reportTries + 1 : 0;
      reportKey = rk;
      if (reportTries === 0) await snap(`report-${stepName(v.tut)}`);
      if (reportTries >= 3 && v.report.skip) {
        const note = `月次報告（${v.report.page}）の主のキー「${v.report.text}」を ${reportTries} 回押しても進まないので、見出しの「${v.report.skip.text}」で閉じた`;
        if (!notes.includes(note)) notes.push(note);
        console.log(`NOTE ${note}`);
        await tap(v.report.skip, `月次報告：${v.report.skip.text}（主のキーが効かない）`);
        reportTries = 0;
      } else await tap(v.report, `月次報告：${v.report.text}`);
      wait = 900;
    } else if (v.picker) {
      if (v.picker.decide) await tap(v.picker.decide, `選ぶ引き出し「${v.picker.title}」：決めるキー「${v.picker.decide.text}」`);
      else if (!v.picker.selected && (v.picker.best ?? v.picker.first)) await tap(v.picker.best ?? v.picker.first, `選ぶ引き出し「${v.picker.title}」：${v.picker.best ? 'おすすめ' : '1 つ目'}の札「${(v.picker.best ?? v.picker.first).text.slice(0, 14)}」`);
      else log(`選ぶ引き出し「${v.picker.title}」：待つ`);
      wait = 600;
    } else if (v.modal?.key && !v.ring) {
      await tap(v.modal.key, `窓「${v.modal.text.slice(0, 14)}」：${v.modal.key.text}`);
      wait = 500;
    } else if (v.place?.x != null) {
      await tap(v.place, `置くモード：決めるキー「${v.place.text}」`);
      wait = 700;
    } else if (v.cta) {
      idleSheet = 0;
      await tap(v.cta, `主のキー「${v.cta.text.slice(0, 18)}」`);
      wait = 700;
    } else if (v.ring) {
      idleSheet = 0;
      idlePop = 0;
      if (v.ring.speed) {
        // ⏩ で待つ段：光っている ⏩ を 1 回押したら、あとは待つ（速さの箱の枠は、待っているあいだ出たまま）
        if (v.ring.ff && v.speed !== 4) await tap(v.ring.ff, '⏩ を押す');
        else log(`⏩ で待つ（${v.day} 日目）`);
        wait = 500;
      } else {
        await tap(v.ring, `光る枠「${v.ring.what.slice(0, 18)}」`);
        wait = 550;
      }
    } else if (v.spot && !v.sheet && !v.pop) {
      await tap(v.spot, '光る空き地の「ここをタップ」');
      wait = 700;
    } else if (v.point && !v.sheet && !v.pop) {
      await tap(v.point, '指さしている建物');
      wait = 600;
    } else if (v.bubble && !v.sheet && !v.pop) {
      await tap(v.bubble, `マインちゃんの吹き出しのボタン「${v.bubble.text}」`);
      wait = 600;
    } else if (v.sheet?.close) {
      // 画面が開いていて、押す所がもう無い：少し待ってから ✕（切り替えの途中で閉じない）
      if (++idleSheet >= 4) {
        idleSheet = 0;
        await tap(v.sheet.close, `画面「${v.sheet.title.slice(0, 14)}」を ✕ で閉じる（押す所がもう無い）`);
        wait = 700;
      }
    } else if (v.pop) {
      // 光る枠の付かない吹き出し：少し待って、主のキーがあれば押す。無ければ閉じる
      if (++idlePop >= 3) {
        idlePop = 0;
        if (v.pop.key) await tap(v.pop.key, `吹き出しの主のキー「${v.pop.key.text.slice(0, 14)}」`);
        else {
          log('吹き出しを閉じる（押す所が無い）');
          await page.keyboard.press('Escape');
        }
        wait = 600;
      }
    } else {
      log(`待つ（${v.day} 日目・速さ ${v.speed}）`);
      wait = 500;
    }
    const tapsBefore = M.lastTaps ?? 0;
    const t1 = Date.now();
    await page.waitForTimeout(wait);
    // 押していない回の時間は「待ち」（工事・見守り・月の締め）。押した回の待ちは TAP_MS に入っている
    if (M.taps === tapsBefore) M.waitMs += Date.now() - t1 + 120;
    M.lastTaps = M.taps;
  }
} catch (e) {
  fail = `道具が止まった：${String(e?.message ?? e).split('\n')[0]}`;
}

const sec = Math.round((Date.now() - t0) / 1000);
if (fail) {
  console.log(`STOP ${fail}`);
  console.log(`  止まった段：${stepName(lastStep)}`);
  console.log(`  画面に出ているもの：${JSON.stringify(v)}`);
  if (shotsDir) await snap(`stop-${stepName(lastStep)}`);
  else await page.screenshot({ path: resolve(a.stopShot || `tut-stop-${W}.png`) }).catch(() => undefined);
}
const fin = await page.evaluate(() => {
  const s = window.islandDebug.state();
  return { tut: s.tut ?? null, day: s.day, money: Math.round(s.money), reports: s.reports.length, staff: s.staff.length, skills: s.skills, buildings: s.buildings.filter((b) => b.owner === 'me').map((b) => b.id) };
}).catch(() => ({ tut: null }));
if (!fail) await snap('final');
console.log('FINAL', JSON.stringify({ ...fin, w: W, h: H, sec, notes, steps }));
if (scrolls.length) console.log('SCROLLED', JSON.stringify(scrolls));
if (a.measure) {
  console.log('MEASURE', JSON.stringify({ tapMs: TAP_MS, readMs: READ_MS, taps: M.taps, sends: M.sends, read: M.read, waitSec: Math.round(M.waitMs / 1000), humanSec: Math.round(human() / 1000), at: M.at, load: (await import('node:fs')).readFileSync('/proc/loadavg', 'utf8').trim() }));
  if (a.measureLog) (await import('node:fs')).writeFileSync(resolve(String(a.measureLog)), M.log.join('\n') + '\n');
}
console.log('COVERED', covers.size, JSON.stringify([...covers]));
console.log('ERRS', JSON.stringify(errors));
await g.close();
process.exit(!fail && fin.tut === 99 && !errors.length ? 0 : 1);
