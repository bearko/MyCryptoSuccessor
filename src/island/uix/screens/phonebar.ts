/**
 * 束 Q（W2H）：スマホ（幅 600 未満）の常設の物の置き方（docs/ISLAND_UIX.md「常設の物の置き方（スマホ）」）。
 * 中身が見える・親指が届く・「次の月へ」の入口が 1 つ。
 *
 * A. 地図のとき：上の帯は 2 段（資金・売上・順位／★・ニュースの一覧・日付・速さ）。印の列（町・課題・炎上・受け箱）は
 *    下の帯のすぐ上の「行動の帯」（52px）の左へ、右端に主のキー「N 月に進む ▶」（計画中だけ）。
 *    ニュースの帯は常には出さず（流れは裏で続く・一覧は ★ の横のキー）、新しい知らせが来たときだけ行動の帯の左に 4 秒、その 1 行を出す。
 * B. 札を開いたとき：上の帯は 1 段（資金・日付・右端に小さな「▶ N月」か速さ）。サブタブは札の見出しのすぐ下に 1 行、
 *    部門の帯（理解度・担当・パネル）は見出しの右の「人事 ›」で引き出す。行動の帯は出さない。
 *    高さ 700 未満の端末は、上の帯を隠し、札の見出しに資金だけ。
 * PC（幅 600 以上）は何もしない（今の置き方のまま）。
 *
 * 本体の要素は作り直さず、置き場所だけを移す（押す先・チュートリアルの目印 is-guide はそのまま効く）。
 * 本体は layout() の頭で uxm.lay() を呼ぶ（帯の高さを測る前に組み替える）。
 */
import './phonebar.css';
import { t } from '../../../i18n';
import { el, fmtN } from '../dom';
import { uxLamp } from '../parts';
import type { UxmHost } from './mhooks';
import { DEPT_ICO, mIcon } from './micons';

/** スマホの置き方にする幅（PC の置き方は変えない） */
export const PHONE_MAX = 599;
/** 札を開いているとき、上の帯を隠して見出しに資金だけ出す高さ */
export const SHORT_MAX = 699;
/** 新しい知らせを行動の帯に出しておく時間 */
export const FRESH_MS = 4000;

/** 部門の帯の名前（「🧑‍💼 人事」）から、見出しのキーの字（「人事 ›」） */
export function deptKeyText(name: string): string {
  const s = name.trim();
  const i = s.indexOf(' ');
  // 頭の絵（絵文字・記号）は落とす。英語の名前はそのまま
  const body = i > 0 && !/^[\p{L}\p{N}]/u.test(s) ? s.slice(i + 1) : s;
  return `${body} ›`;
}
/** いまの置き方（テスト用に DOM なしで決める） */
export function phoneMode(w: number, h: number, sheet: boolean): { phone: boolean; sheet: boolean; short: boolean } {
  const phone = w <= PHONE_MAX;
  return { phone, sheet: phone && sheet, short: phone && sheet && h <= SHORT_MAX };
}
/** 選んでいるサブタブが見える位置へ、列を横に送る量（列の左端からの位置・幅・列の幅・いまの送り） */
export function scrollToShow(x: number, w: number, view: number, cur: number): number {
  if (x < cur) return Math.max(0, x - 24);
  if (x + w > cur + view) return x + w - view + 24;
  return cur;
}

export function installPhoneBar(host: UxmHost, hud: { plate: HTMLElement; tags: HTMLElement; gDate: HTMLElement; gBrand: HTMLElement }) {
  const { root, foot } = host;
  const q = <T extends HTMLElement = HTMLElement>(sel: string, from: ParentNode = root) => from.querySelector<T>(sel);
  const nextBtn = q(':scope > .isl-next-month');
  const nextAnchor = nextBtn?.nextSibling ?? null;
  const panel = q(':scope > .isl-panel', foot);
  const subRow = panel ? q(':scope > .isl-subs', panel) : null;
  const cardsAnchor = panel ? q(':scope > .isl-cards', panel) : null;
  const speedBox = q('.isl-speed', hud.plate);
  const news = host.news;

  // ---- 行動の帯（下の帯のすぐ上）：左＝印の列（横に送れる・端に影）、右＝主のキー
  const actL = el('div.uxm-act-l');
  const actR = el('div.uxm-act-r');
  // 新しい知らせ（4 秒）：押すとニュースの一覧
  const freshTxt = el('span.uxm-fresh-t');
  const fresh = el('button.uxm-freshnews', { type: 'button' }, el('b.uxm-fresh-tag', 'NEWS'), freshTxt);
  fresh.addEventListener('click', () => {
    root.classList.remove('uxm-fresh');
    news.click();
  });
  const act = el('div.uxm-act', actL, fresh, actR);
  foot.prepend(act);
  const fade = () => {
    const more = actL.scrollWidth - actL.clientWidth - actL.scrollLeft > 2;
    act.classList.toggle('has-more', more);
  };
  actL.addEventListener('scroll', fade, { passive: true });

  // ---- 上の帯 2 段目：ニュースの一覧のキー（★ の横）
  const newsKey = el('button.isl-btn.uxm-newskey', { type: 'button', 'aria-label': t('最近のニュース', 'Recent news') }, mIcon('list', { scale: 1 }), el('span.ux-vh', t('ニュース', 'News')));
  const newsLamp = uxLamp('bad', true, true);
  newsKey.append(newsLamp);
  let listWasOpen = false;
  addEventListener(
    'pointerdown',
    (e) => {
      if (newsKey.contains(e.target as Node)) listWasOpen = !!q(':scope > .isl-news-list');
    },
    true,
  );
  newsKey.addEventListener('click', () => {
    newsLamp.classList.remove('is-on');
    const open = !!q(':scope > .isl-news-list');
    if (listWasOpen || open) {
      listWasOpen = false;
      if (open) news.click();
      return;
    }
    news.click();
  });
  const gauges = hud.plate.querySelectorAll<HTMLElement>(':scope > .uxm-gauge');
  gauges[1]?.classList.add('uxm-g-sales');
  hud.gBrand.before(el('i.uxm-br', { 'aria-hidden': 'true' }), newsKey);

  // ---- 札を開いたときの上の帯の右端：小さな主のキー「▶ N月」（計画中だけ。押すと札を閉じて月が始まる）
  const hudNext = el('button.isl-btn.uxm-hudnext', { type: 'button', hidden: true });
  hudNext.addEventListener('click', (e) => {
    e.stopPropagation();
    host.next?.();
  });
  speedBox?.before(hudNext);

  // ---- 新しい知らせ：行動の帯の左に 4 秒
  let freshT = 0;
  const born = performance.now();
  const live = q('.isl-news-sr', news);
  if (live && typeof MutationObserver === 'function') {
    new MutationObserver(() => {
      // 開いた直後（セーブを読んで最初の知らせを積むあいだ）は出さない
      if (!root.classList.contains('uxm-phone') || performance.now() - born < 3000) return;
      freshTxt.textContent = live.textContent ?? '';
      root.classList.add('uxm-fresh');
      newsLamp.classList.add('is-on');
      clearTimeout(freshT);
      freshT = window.setTimeout(() => root.classList.remove('uxm-fresh'), FRESH_MS);
    }).observe(live, { childList: true, characterData: true, subtree: true });
  }

  // ---- 札が出た・消えたとき：組み替え直す（札を開く所は、どこも描き直しを呼ぶとは限らない）
  let hadSheet = false;
  let raf = 0;
  if (typeof MutationObserver === 'function')
    new MutationObserver(() => {
      const has = !!q(':scope > .isl-sheet');
      if (has === hadSheet || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        host.refresh();
      });
    }).observe(root, { childList: true });

  const headFunds = el('span.uxm-headfunds.ux-num', { 'aria-hidden': 'true' });

  /** 札の見出しに、部門の帯を引き出すキーを入れる */
  function deptKey(box: HTMLElement, head: HTMLElement, band: HTMLElement | null) {
    let k = q<HTMLButtonElement>(':scope > .uxm-deptkey', head);
    if (!band || band.hidden) {
      k?.remove();
      box.classList.remove('uxm-band-open');
      return;
    }
    const name = q('.isl-dband-name .is-short', band)?.textContent ?? q('.isl-dband-name', band)?.textContent ?? '';
    const txt = deptKeyText(name);
    const dept = band.dataset.dept ?? '';
    if (k && k.dataset.dept !== dept) {
      k.remove();
      k = null;
    }
    if (!k) {
      k = el('button.isl-btn.uxm-deptkey', { type: 'button', 'aria-expanded': 'false', 'data-dept': dept }, mIcon(DEPT_ICO[dept] ?? 'list', { scale: 1 }), el('span.uxm-deptkey-t')) as HTMLButtonElement;
      k.addEventListener('click', () => {
        const on = !box.classList.contains('uxm-band-open');
        box.classList.toggle('uxm-band-open', on);
        k!.setAttribute('aria-expanded', String(on));
        k!.classList.toggle('is-on', on);
        requestAnimationFrame(() => host.refresh());
      });
      head.insertBefore(k, head.lastElementChild);
    }
    const tx = q(':scope > .uxm-deptkey-t', k)!;
    if (tx.textContent !== txt) tx.textContent = txt;
    k.setAttribute('aria-label', txt.replace(' ›', ''));
  }
  /** 見出しの題を切らない：入りきらなければ、部門のキーを絵だけに → それでも入らなければ題を 2 行の小さい字に */
  let fitKey = '';
  function fitHead(head: HTMLElement) {
    const h2 = q<HTMLElement>(':scope > h2', head);
    if (!h2) return;
    const key = `${h2.textContent}|${head.clientWidth}|${headFunds.textContent}|${head.childElementCount}|${document.documentElement.className}`;
    if (key === fitKey && head.dataset.fit) return;
    fitKey = key;
    head.dataset.fit = '1';
    head.classList.remove('uxm-tight', 'uxm-wrap');
    const over = () => h2.scrollWidth > h2.clientWidth + 1;
    if (over()) head.classList.add('uxm-tight');
    if (over()) head.classList.add('uxm-wrap');
  }

  function lay() {
    const any = q<HTMLElement>(':scope > .isl-sheet');
    // 全画面の札（スキルツリー）は今の置き方のまま（上の帯・サブタブ・下の帯を覆う）
    const sheet = any && !q('.isl-tree', any) ? any : null;
    hadSheet = !!any;
    const m = phoneMode(innerWidth, innerHeight, !!sheet);
    root.classList.toggle('uxm-phone', m.phone);
    root.classList.toggle('uxm-sheet', m.sheet);
    root.classList.toggle('uxm-short', m.short);
    if (!m.phone) {
      // PC：もとの置き場所へ
      if (hud.tags.parentElement !== hud.plate) hud.plate.append(hud.tags);
      if (nextBtn && nextBtn.parentElement !== root) root.insertBefore(nextBtn, nextAnchor && nextAnchor.parentNode === root ? nextAnchor : null);
      if (subRow && panel && subRow.parentElement !== panel) panel.insertBefore(subRow, cardsAnchor);
      root.classList.remove('uxm-fresh');
      hudNext.hidden = true;
      headFunds.remove();
      return;
    }
    // A：印の列と主のキーは行動の帯へ
    if (hud.tags.parentElement !== actL) actL.append(hud.tags);
    if (nextBtn && nextBtn.parentElement !== actR) actR.append(nextBtn);
    const s = host.s();
    act.classList.toggle('has-next', !!nextBtn && !nextBtn.hidden);
    // 印も主のキーも無いとき（チュートリアルの初め）は帯を出さない（新しい知らせのときだけ出る）
    act.classList.toggle('is-empty', !!hud.tags.hidden && (!nextBtn || !!nextBtn.hidden));
    // B：札を開いているあいだ
    const box = sheet ? q<HTMLElement>(':scope > .isl-sheet-box', sheet) : null;
    const head = box ? q<HTMLElement>(':scope > .isl-sheet-head', box) : null;
    const menuOn = !!panel && !panel.hidden;
    if (subRow && panel) {
      if (box && head && menuOn) {
        const band = q<HTMLElement>(':scope > .isl-dband', box);
        const after = band && band.parentElement === box ? band : head;
        if (after.nextElementSibling !== subRow) after.after(subRow);
        subRow.classList.toggle('uxm-one', subRow.children.length <= 1);
        subRow.classList.toggle('uxm-many', subRow.children.length > 5);
        const on = q<HTMLElement>(':scope > .isl-sub.is-on', subRow);
        if (on && subRow.scrollWidth > subRow.clientWidth) subRow.scrollLeft = scrollToShow(on.offsetLeft, on.offsetWidth, subRow.clientWidth, subRow.scrollLeft);
      } else if (subRow.parentElement !== panel) panel.insertBefore(subRow, cardsAnchor);
    }
    if (box && head) deptKey(box, head, q<HTMLElement>(':scope > .isl-dband', box));
    // 小さな主のキー（計画中）。進行中は速さのキー
    const plan = m.sheet && !!s.monthPause && !s.digRun;
    hudNext.hidden = !plan;
    root.classList.toggle('uxm-plan', plan);
    if (plan) {
      const d = host.api.date(s);
      // 月の途中で計画中になったとき（発掘のあいだに月が替わった）は「つづける」（本体の midMonth と同じ決まり。所見 W5Q1-03）
      const txt = d && d.day > 1 ? t('▶ つづける', '▶ Resume') : d ? t(`▶ ${d.month}月`, `▶ M${d.month}`) : t('▶ 次の月', '▶ Next');
      if (hudNext.textContent !== txt) hudNext.textContent = txt;
      hudNext.setAttribute('aria-label', t('次の月へ（札を閉じて月を始める）', 'Next month (closes this and starts the month)'));
    }
    // 小さい端末：見出しに資金だけ
    if (m.short && head) {
      const v = Math.round(s.money - host.unpaid());
      const txt = `${v < 0 ? '-' : ''}${fmtN(Math.abs(v))} G`;
      if (headFunds.textContent !== txt) headFunds.textContent = txt;
      headFunds.classList.toggle('is-bad', v < 0);
      const h2 = q(':scope > h2', head);
      if (h2 && headFunds.previousElementSibling !== h2) h2.after(headFunds);
    } else headFunds.remove();
    if (head && m.sheet) fitHead(head);
    requestAnimationFrame(fade);
  }
  return { lay };
}
