/**
 * 段 UIX1a：いまの入口へ、新しい器と手応えを差し込む（入のときだけ。docs/ISLAND_UIX.md「差し込み」）。
 * - ボタン：押した瞬間に沈む（60ms）・離すと戻る。押した印は上掛けの層に出す（after() で中身が作り直されても消えない）
 * - 札（sheet()）：地図から開く・地図へ閉じるのは網目の幕（押した場所から埋まり、行き先の札を出して晴れる）。
 *   閉じるのは、幕が閉じきるのを待ってから消す。札から札へは短い出入り。開いているあいだ、地図は暗い網目で落とす
 * - 窓（modal() と、直接作っている 10 か所）：共通の器の class を付ける
 * - お知らせ：上の帯のすぐ下（札・窓を開いているあいだも同じ：上の帯を隠さない）
 * - 承認のボタン：レバーに替える（2 か所で試す）
 */
import { t } from '../../i18n';
import { el } from './dom';
import { coinsFly, lastPress, pressMark, pressOrigin, ripple, wipe, WIPE_QUICK } from './fx';
import { ux } from './hooks';
import { uxIcon } from './icons';
import { KEY_ATTR, PRESS_MIN_MS, uxLever, vibrate } from './parts';
import { isCalm } from './prefs';
import { renderUxSettings } from './settings';
import { uxSfx } from './sound';

/** 売れたときに資金へ飛ぶ金貨：1 枚の飛ぶ時間（秒）と、続けて出す間（ms）。4 枚目は 0.135 秒おくれて出るので、全部で 0.4 秒以内 */
export const COINS_IN_LIFE = 0.26;
export const COINS_IN_GAP_MS = 900;
/** 札から札への切り替えとみなす間（ms）：closeSheet() のすぐあとに sheet() が呼ばれたとき */
export const SWAP_MS = 80;
/** 幕の上の行き先の札に出す名前（長い見出しは切る） */
export const wipeLabel = (title: string) => {
  const c = [...title.replace(/[（(].*$/, '').trim()];
  return c.length > 10 ? c.slice(0, 10).join('') + '…' : c.join('');
};

/** お知らせを、見出し（head）に重ねない位置へ：上端 y・高さ h のお知らせが見出しにかかるなら、見出しのすぐ下へ（段 UIX4a） */
export function toastClear(y: number, h: number, head: { top: number; bottom: number }): number {
  const hh = Math.max(40, h);
  return y < head.bottom && y + hh > head.top ? Math.round(head.bottom + 6) : y;
}

/** いまの入口のボタン（button・role=button）に、押した印（is-ux-down）を付けるか。
 * 付けないのは：押せない物・自分で沈む新しいキー（data-ux-key）・レバーとつまみの中。
 * 目印の class（ux-x・ux-front・ux-switch ほか）では判断しない（それだけでは自分で沈まない。所見 R5-01） */
export function legacyPressable(b: { getAttribute: (n: string) => string | null; hasAttribute: (n: string) => boolean; closest: (s: string) => unknown; disabled?: boolean } | null): boolean {
  if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true' || b.hasAttribute(KEY_ATTR)) return false;
  return !b.closest('.ux-lever-wrap, .ux-lever, .ux-fader');
}

/**
 * 閉じるのを、幕が閉じきるまで待つ：play(mid) の mid で fn を呼ぶ（そのあいだに別の経路で消えていたら呼ばない）。
 * 同じ札で 2 回目に呼ばれたら何もしない（✕ の連打・外側の押し直し）
 */
export function deferClose(e: { isConnected: boolean; dataset: Record<string, string | undefined>; classList: { add: (c: string) => void } }, play: (mid: () => void) => void, fn: () => void): boolean {
  if (e.dataset.uxLeaving) return false;
  e.dataset.uxLeaving = '1';
  e.classList.add('ux-leaving');
  play(() => {
    if (e.isConnected) fn();
  });
  return true;
}

let dim: HTMLElement | null = null;
let closedAt = -1e9;
const root = () => document.getElementById('isl-ui');
function syncDim() {
  dim?.classList.toggle('is-on', !!root()?.querySelector(':scope > .isl-sheet:not(.ux-wait)'));
}

export function installLegacy() {
  const ui = root();
  // 札を開いているあいだ、地図を暗い網目で沈める（#isl-ui の下・地図の上）
  dim = el('div.ux-dim', { 'aria-hidden': 'true' });
  if (ui) ui.before(dim);
  else document.body.append(dim);

  // ---- ボタン：押した瞬間に沈む・離すと戻る・押した印
  let down: { b: Element; at: number } | null = null;
  const lift = () => {
    const d = down;
    if (!d) return;
    down = null;
    const held = performance.now() - d.at;
    const off = () => d.b.classList.remove('is-ux-down');
    // すばやく叩いても、沈んだ形が 1 コマは見えるようにする
    if (held < PRESS_MIN_MS) setTimeout(off, PRESS_MIN_MS - held);
    else off();
  };
  addEventListener(
    'pointerdown',
    (e) => {
      lastPress.x = e.clientX;
      lastPress.y = e.clientY;
      lastPress.at = performance.now();
      const tg = e.target instanceof Element ? e.target : null;
      if (!tg) return;
      // 地図を押した所に、四角い波紋
      if (tg.id === 'isl-map') return ripple({ x: e.clientX, y: e.clientY });
      const b = tg.closest<HTMLButtonElement>('button, [role=button]');
      // 新しい部品（press() を通したキー）は自分で沈む。レバー・つまみは自分で動く
      if (!b || !legacyPressable(b)) return;
      lift();
      b.classList.add('is-ux-down');
      down = { b, at: performance.now() };
    },
    { capture: true, passive: true },
  );
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, lift, { capture: true, passive: true });
  addEventListener(
    'click',
    (e) => {
      const b = e.target instanceof Element ? e.target.closest('button') : null;
      if (!b || b.disabled || !b.closest('#isl-ui') || b.closest('.ux-lever-wrap')) return;
      const r = b.getBoundingClientRect();
      if (r.width && r.height) pressMark(r, b.classList.contains('is-on') || b.classList.contains('ux-key--main') ? '#ffe394' : '#fffdf3');
    },
    { capture: true },
  );

  // ---- 札
  ux.sheetOpen = (e, title) => {
    // ✕ は、絵文字ではなくドットの絵のキーに
    const x = e.querySelector<HTMLButtonElement>('.isl-sheet-head > .isl-btn');
    if (x) {
      x.classList.add('ux-x');
      x.setAttribute('aria-label', t('閉じる', 'Close'));
      x.replaceChildren(uxIcon('close'));
    }
    const swap = performance.now() - closedAt < SWAP_MS;
    if (swap || isCalm()) {
      // 札から札へ：短い出入り
      e.classList.add('ux-swap');
      if (swap) uxSfx('tab');
      else uxSfx('open');
      queueMicrotask(syncDim);
      return;
    }
    // 地図から札へ：網目の幕。閉じきったら札を出して、晴れる
    e.classList.add('ux-wait');
    uxSfx('open');
    void wipe(
      pressOrigin(),
      () => {
        e.classList.remove('ux-wait');
        syncDim();
      },
      // 束 Q（W1C2）：ふだんの出入りは短い幕（字の札なし。行き先の名前は札の見出しで分かる）
      { ...WIPE_QUICK.open, label: '' },
    );
    void title;
  };
  ux.sheetLeave = (e, fn) => {
    const started = deferClose(
      e,
      (mid) => void wipe(pressOrigin(), mid, { reverse: true, ...WIPE_QUICK.close }),
      fn,
    );
    if (started) uxSfx('close');
  };
  ux.sheetClosed = () => {
    closedAt = performance.now();
    // 札から札へのときは、同じコマのうちに次の札が入る：暗い網目は切らない
    queueMicrotask(syncDim);
  };

  // ---- 窓の共通の器
  ux.modal = (m, kind) => {
    m.classList.add('ux-modal', `ux-modal--${kind}`);
  };

  // ---- お知らせ：札・窓を開いているあいだは、上の帯の上（中身に重ねない）
  // 段 UIX3a：札・窓を開いているあいだも、上の帯（資金・速さのキー）は隠さない：帯のすぐ下に出す（札の見出しには重なる）
  ux.toastTop = (y) => {
    const ui = root();
    if (!ui) return y;
    let top = y;
    if (ui.querySelector(':scope > .isl-sheet, :scope > .isl-modal')) {
      const hud = (ui.querySelector('.uxm-hud') ?? ui.querySelector('.isl-hud'))?.getBoundingClientRect();
      if (hud && hud.height) top = hud.bottom + 6;
    }
    // 束 R（R9a・所見 W5Q3-01）：地図だけのとき（せまい画面）は、右上のミッションの札（「次の一手」の行）の下から出す。行は動かさない
    if (!ui.querySelector(':scope > .isl-sheet, :scope > .isl-modal') && innerWidth < 900) {
      const ms = ui.querySelector<HTMLElement>(':scope > .isl-missions');
      const r = ms?.getBoundingClientRect();
      if (ms && r && r.height > 0 && getComputedStyle(ms).visibility !== 'hidden') top = Math.max(top, r.bottom + 6);
    }
    // 束 R（R9a）：画面（札）を開いているあいだは、札の題とタブ（サブタブ）の下から出す（題を隠さない）
    const sheet = ui.querySelector<HTMLElement>(':scope > .isl-sheet');
    // 束 Q（W7F・所見 W5Q3-06）：せまい画面で札を開いているあいだは、上の帯（資金の段）に重ねて出す。
    //（札の題とタブの下に出すと、札の中のタブの段（工房の「作業台／見くらべ／設備投資」ほか）を 2〜3 秒隠した。お知らせは押せないので、帯のキーは押せる）
    const hudBox = sheet && innerWidth < 900 ? (ui.querySelector('.uxm-hud') ?? ui.querySelector('.isl-hud'))?.getBoundingClientRect() : null;
    if (hudBox && hudBox.height) {
      const th = ui.querySelector<HTMLElement>(':scope > .isl-toasts')?.offsetHeight ?? 0;
      return Math.max(0, hudBox.top + Math.max(0, (hudBox.height - th) / 2));
    }
    if (sheet) {
      const box = sheet.getBoundingClientRect();
      let low = 0;
      for (const x of sheet.querySelectorAll<HTMLElement>('.isl-sheet-head, .isl-subs, .isl-sheet-box > .isl-dband')) {
        const r = x.getBoundingClientRect();
        if (r.height && r.top < box.top + 200) low = Math.max(low, r.bottom);
      }
      if (low) top = Math.max(top, low + 6);
    }
    // 段 UIX4a：選ぶ引き出しが開いているときは、その見出し（名前と ✕）に重ねない
    const head = document.querySelector('.uxp-drawer:not(.is-out) .uxp-drawer-head')?.getBoundingClientRect();
    const h = ui.querySelector<HTMLElement>(':scope > .isl-toasts')?.offsetHeight ?? 0;
    return head && head.height ? toastClear(top, h, head) : top;
  };

  // ---- 承認のボタン → レバー
  ux.lever = (b, label) => {
    const lv = uxLever({
      label: t('承認', 'OK'),
      aria: label ?? b.textContent ?? undefined,
      can: () => !b.disabled,
      // 「承認済」が点いたのを見せてから、もとのボタンを押す
      onDone: () => setTimeout(() => b.isConnected && b.click(), isCalm() ? 0 : 260),
      shakeEl: () => wrap,
    });
    b.classList.add('ux-vh');
    b.tabIndex = -1;
    const wrap = el('span.ux-lever-wrap.ux-root', b, el('span.ux-lever-side', label ? el('span.ux-lever-what', label) : null, lv.lamps, lv.done), lv.el);
    return wrap;
  };

  ux.settings = renderUxSettings;
  // お金が入る瞬間：売れたお店から資金の計器へ、金貨 4 枚（0.4 秒以内）。よく起きるので 0.9 秒に 1 回まで。動きを減らすときは出さない（数字は上の帯が回す）
  let coinsInAt = -1e9;
  ux.coinsIn = (from) => {
    const now = performance.now();
    if (now - coinsInAt < COINS_IN_GAP_MS || isCalm()) return;
    const g = document.querySelector('#isl-ui .uxm-hud .uxm-gauge .ux-gauge-win');
    const r = g?.getBoundingClientRect();
    if (!r?.width) return;
    coinsInAt = now;
    coinsFly(from, { x: r.left + r.width * 0.75, y: r.top + r.height / 2 }, 4, undefined, COINS_IN_LIFE);
  };
  ux.buzz = vibrate;
}
