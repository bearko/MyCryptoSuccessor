/**
 * 束 R（読みやすさ）R1：窓の階層（一覧の窓 → 説明の窓 → 確かめの窓）の部品。class の頭は uxv-（win.css）。
 * docs/ISLAND_UIX.md「窓の階層（一覧 → 説明 → 確かめ）」。
 *
 * - 一覧の窓：1 行 1 項目。出すのは 絵・名前・数字 1 つ・状態の印 1 つ（uxRow）。行の全体が押せる（48px 以上）。右端に ▶。
 *   記章の棚のように絵と名前の札を並べる形は uxRows(rows, { grid: true })。
 * - 説明の窓（行を押すと開く）：絵・名前・1〜2 文（1 文 30 字まで）・数字の表（5 行まで・uxFacts）・キー 2 つまで（主 1・弱 1）。uxInfo。
 *   器は選ぶ引き出し（sparts.ts の uxpDrawer。開いているあいだ時間が止まる・手引きが待つ、の目印 .isl-picker をそのまま使う）。
 *   スマホ：下から出て、高さは画面の半分まで。選んだ行が見えたままになる所へ一覧を送る。PC（幅 900 以上）：一覧の右に並ぶ。
 * - 確かめの窓（3 段目）：説明の窓の上に info.confirm(...)。
 * - 長い説明（遊び方の解説・保存の場所の話）は、見出しの「？」（uxHelp）から開く説明の窓へ。
 */
import { t } from '../../i18n';
import { el, type Kid } from './dom';
import { uxIcon } from './icons';
import { press, swallowClick, uxKey, uxLamp, type LampKind } from './parts';
import { uxSfx } from './sound';
import { uxpDrawer, uxpNum, type UxpDrawer } from './sparts';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）

/** 説明の窓の文は 2 つまで */
export const INFO_LINES_MAX = 2;
/** 1 文の長さ（字。日本語のとき） */
export const INFO_LINE_MAX = 30;
/** 数字の表は 5 行まで */
export const FACTS_MAX = 5;
/** PC の並び（一覧の右に説明の窓）にする幅 */
export const INFO_SIDE_AT = 900;
/** 説明の窓の幅（PC） */
export const INFO_SIDE_W = 400;
/** 出る・しまう（ms） */
export const INFO_IN_MS = 200;
export const INFO_OUT_MS = 150;

/** 日本語の字を含むか（字数の決まりは日本語の文にだけ当てる） */
const hasJa = (s: string) => /[\u3040-\u30ff\u3400-\u9fff]/.test(s);
/**
 * 説明の窓の文の決まり（2 文まで・1 文 30 字まで）に合わない所を返す。空なら合っている。
 * 開発のときだけ console.warn に出す（本番では何もしない）
 */
export function infoLineIssues(lines: readonly string[]): string[] {
  const out: string[] = [];
  if (lines.length > INFO_LINES_MAX) out.push(`lines ${lines.length} > ${INFO_LINES_MAX}`);
  for (const l of lines) if (hasJa(l) && [...l.replace(/\s/g, '')].length > INFO_LINE_MAX) out.push(`long: ${l}`);
  return out;
}
/**
 * PC の並び：一覧（札）の右に置けるか。置けなければ札の左、左にも置けなければ画面の右端に重ねる。
 * list：一覧の箱（画面の座標）・vw：画面の幅。返すのは左の位置と幅
 */
export function sidePlace(list: { left: number; right: number }, vw: number, w = INFO_SIDE_W): { left: number; width: number } {
  const free = vw - list.right - 16;
  if (free >= 320) return { left: list.right + 8, width: Math.min(w, free) };
  // 右に空きが無ければ、札の左に空きがあれば左に並べる（札が右寄りの画面：月次報告など）
  const freeL = list.left - 16;
  if (freeL >= 320) {
    const width = Math.min(w, freeL);
    return { left: list.left - 8 - width, width };
  }
  const width = Math.min(w, vw - 16);
  return { left: vw - width - 8, width };
}
/** 横に並べる窓の幅の下限（これより狭い空きには並べない） */
export const INFO_SIDE_MIN = 320;
/**
 * PC で横に並べられるか：一覧（札）の右か左に、窓の幅ぶん（INFO_SIDE_MIN）の空きがあるか。
 * 無ければ横に置かず、スマホと同じ下から出る形にする（札が広い画面で、一覧の数字を隠さないため）
 */
export function sideFits(list: { left: number; right: number } | null, vw: number, min = INFO_SIDE_MIN): boolean {
  if (vw < INFO_SIDE_AT) return false;
  if (!list) return true;
  return vw - list.right - 16 >= min || list.left - 16 >= min;
}
/**
 * 束 R（R9c）：PC で横に並べた窓が、右の帯（部門の帯・下の帯のキーの列）を隠さないようにする。
 * keys：右の帯のキーの列の左端（無ければ null）→ 窓の右端をその手前まで。
 * band：部門の帯の箱（無ければ null）→ 窓が横に重なるなら、帯の下から始める（帯の下の空きが minH 未満なら、帯は気にしない）
 */
export function sideRoom(vw: number, keys: number | null, list: { top: number; bottom: number; right: number }): number {
  return keys != null && keys > list.right ? Math.min(vw, keys) : vw;
}
export function sideTop(at: { left: number; width: number }, list: { top: number; bottom: number }, band: { left: number; right: number; bottom: number } | null, minH = 240): { top: number; height: number } {
  const base = { top: list.top, height: list.bottom - list.top };
  if (!band || band.right <= at.left || band.left >= at.left + at.width || band.bottom + 8 <= list.top) return base;
  const top = band.bottom + 8;
  return list.bottom - top >= minH ? { top, height: list.bottom - top } : base;
}
/** 選んだ行が説明の窓に隠れないよう、一覧を送る量（px。0 なら送らない） */
export const keepVisible = (rowBottom: number, infoTop: number, gap = 12) => Math.max(0, Math.ceil(rowBottom + gap - infoTop));

// ---------------------------------------------------------------- 一覧の 1 行

/** 状態の印：ランプ 1 つ（と、色だけにしないための短い字か絵 1 つ） */
export interface RowLamp {
  kind?: LampKind;
  on?: boolean;
  blink?: boolean;
  /** 色だけにしない印の字（4 字まで。「まだ」など） */
  text?: string;
  /** 色だけにしない印の絵（錠など） */
  ico?: string;
}
export interface RowOpts {
  /** 絵：絵の名前（uxIcon）か要素 */
  ico?: string | HTMLElement | null;
  /** 名前（1 行。長ければ 2 行まで） */
  name: Kid;
  /** 数字 1 つ（数字の書体。うしろの言葉は日本語の書体） */
  value?: string | number | null;
  /** 状態の印 1 つ */
  lamp?: LampKind | RowLamp | null;
  /** 薄く出す（まだ・使えない） */
  dim?: boolean;
  /** 行のその場のキー（1 つまで。無いのがふつう） */
  key?: HTMLElement | null;
  /** 行を押した（ふつうは説明の窓を開く） */
  onPick?: (row: HTMLElement) => void;
  attrs?: Record<string, string | number | boolean | null | undefined>;
  cls?: string;
  /** はじめから選んだ形 */
  sel?: boolean;
}

function lampEl(l: RowOpts['lamp']): HTMLElement | null {
  if (l == null) return null;
  const o: RowLamp = typeof l === 'string' ? { kind: l, on: true } : l;
  return el(
    'span.uxv-lamp',
    o.ico ? uxIcon(o.ico) : uxLamp(o.kind ?? '', o.on ?? true, o.blink),
    o.text ? el('span.uxv-lamp-t', o.text) : null,
  );
}

/** 一覧の 1 行：絵・名前・数字 1 つ・状態の印 1 つ。行の全体が押せる（48px 以上）。右端に ▶ */
export function uxRow(o: RowOpts): HTMLElement {
  const ico = o.ico == null ? null : typeof o.ico === 'string' ? uxIcon(o.ico, { scale: 2 }) : o.ico;
  const row = el(
    `div.uxv-row${o.dim ? '.is-dim' : ''}${o.sel ? '.is-sel' : ''}${o.cls ? '.' + o.cls.split(' ').join('.') : ''}`,
    { role: 'button', tabindex: 0, ...(o.attrs ?? {}) },
    ico ? el('span.uxv-ico', ico) : null,
    el('span.uxv-name', o.name),
    o.value != null && o.value !== '' ? uxpNum(String(o.value), 'uxv-val') : null,
    lampEl(o.lamp),
    o.key ? el('span.uxv-key', o.key) : null,
    el('i.uxv-go', { 'aria-hidden': 'true' }),
  );
  if (o.sel) row.setAttribute('aria-expanded', 'true');
  if (o.onPick) {
    const pick = o.onPick;
    press(row, () => {
      // 開いている説明の窓の行をもう一度押したら、閉じるだけ
      if (current && current.from === row) return current.close();
      pick(row);
    });
  } else row.removeAttribute('tabindex');
  return row;
}

/** 行の入れ物。grid：記章の棚のように、絵と名前の札を並べる（スマホで 3 列・PC で 6 列まで。札は 絵＋名前＋印だけ） */
export function uxRows(rows: HTMLElement[], o: { grid?: boolean; cls?: string } = {}): HTMLElement {
  if (o.grid) for (const r of rows) r.querySelectorAll(':scope > .uxv-val, :scope > .uxv-key').forEach((x) => x.remove());
  return el(`div.uxv-rows${o.grid ? '.is-grid' : ''}${o.cls ? '.' + o.cls.split(' ').join('.') : ''}`, { role: 'list' }, rows);
}

// ---------------------------------------------------------------- 数字の表

/** 数字の表：[名前, 値]（5 行まで。値は数字の書体） */
export function uxFacts(rows: readonly (readonly [string, Kid])[]): HTMLElement {
  if (rows.length > FACTS_MAX && import.meta.env.DEV) console.warn('[uxFacts] max 5 rows', rows.length);
  return el(
    'dl.uxv-facts',
    rows.slice(0, FACTS_MAX).map(([k, v]) => el('div.uxv-fact', el('dt', k), el('dd', typeof v === 'number' || (typeof v === 'string' && /^[\d,./:\s+−-]+$/.test(v)) ? el('span.ux-num', String(v)) : typeof v === 'string' ? uxpNum(v) : v))),
  );
}

// ---------------------------------------------------------------- 説明の窓

export interface InfoOpts {
  /** 絵：絵の名前（見出しに小さく）か要素（本文の頭に大きく） */
  ico?: string | HTMLElement | null;
  title: string;
  /** 文（2 つまで・1 文 30 字まで） */
  lines?: string[];
  /** 数字の表（5 行まで） */
  facts?: readonly (readonly [string, Kid])[];
  /** 主のキー（1 つ） */
  main?: { label: string; onPick: (info: UxInfo) => void; ico?: string; kind?: 'main' | 'danger'; /** キーに足す class（手引きの目印 is-hot など。R4 で足した） */ cls?: string };
  /** 弱いキー（1 つ） */
  side?: { label: string; onPick: (info: UxInfo) => void };
  onClose?: () => void;
  /** 押した行（選んだ形にする。閉じたら外す） */
  from?: HTMLElement | null;
  /** 置く所（既定は from の #isl-ui・なければ #isl-ui・body） */
  root?: HTMLElement;
  cls?: string;
  /** 長い説明（「？」の窓・教えの言葉・石板の文のように短くできない文）：字数の決まりを当てない */
  long?: boolean;
}
export interface UxInfo {
  el: HTMLElement;
  box: HTMLElement;
  body: HTMLElement;
  from: HTMLElement | null;
  /** しまう（動きつき）。✕・外側・Esc と同じ */
  close: () => void;
  /** すぐ消す（次の窓をすぐ出すとき） */
  drop: () => void;
  readonly closed: boolean;
  /** 描き直しで行が作り直されたとき、選んだ形を新しい行へ移す */
  setFrom: (row: HTMLElement | null) => void;
  /** 3 段目：確かめの窓（何が変わるかと額）。はい → onYes */
  /** 束 R（R9a）：alt＝もう 1 つの手（「ほかの手」の確かめ：減給か賞与 など）。disabled で押せない形に */
  confirm: (o: { text: Kid; label: string; onYes: () => void; kind?: 'main' | 'danger'; disabled?: boolean; alt?: { label: string; onYes: () => void; disabled?: boolean } }) => HTMLElement;
  /** 主のキー（無ければ null。R4 で足した） */
  mainKey: HTMLButtonElement | null;
}

/** いま開いている説明の窓（1 度に 1 つ） */
let current: UxInfo | null = null;
/** いま開いている説明の窓（確かめ用） */
export const openInfo = () => current;

/** 縦に送れる枠。any：中身が枠より短い（まだ送れない）枠も返す */
function scrollParent(e: HTMLElement | null, any = false): HTMLElement | null {
  for (let p = e?.parentElement ?? null; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && (any || p.scrollHeight > p.clientHeight + 2)) return p;
  }
  return null;
}

/** 説明の窓：行を押すと開く。スマホは下から（画面の半分まで）・PC は一覧の右に並ぶ */
export function uxInfo(o: InfoOpts): UxInfo {
  if (current) current.drop();
  const lines = o.lines ?? [];
  if (!o.long && import.meta.env.DEV) {
    const bad = infoLineIssues(lines);
    if (bad.length) console.warn('[uxInfo] max 2 lines, 30 chars each', o.title, bad);
  }
  const root = o.root ?? o.from?.closest<HTMLElement>('#isl-ui') ?? document.getElementById('isl-ui') ?? document.body;
  let from: HTMLElement | null = o.from ?? null;
  const mark = (r: HTMLElement | null, on: boolean) => {
    if (!r) return;
    r.classList.toggle('is-sel', on);
    r.setAttribute('aria-expanded', String(on));
  };
  // PC：一覧の板（札の中ならその板、窓なら、いちばん近い機械の板）。右にも左にも窓の幅ぶんの空きが無ければ、下から出す
  const sheet = from?.closest<HTMLElement>('.isl-sheet-box, .isl-sheet') ?? from?.closest<HTMLElement>('.ux-plate') ?? root.querySelector<HTMLElement>('.isl-sheet-box, .isl-sheet');
  // 一覧の札の見えている板（札の外枠は画面いっぱいのことがある）
  const list = typeof innerWidth === 'number' && innerWidth >= INFO_SIDE_AT ? (sheet?.matches('.isl-sheet') ? (sheet.querySelector<HTMLElement>('.isl-sheet-box') ?? sheet) : sheet)?.getBoundingClientRect() : undefined;
  // 束 R（R9c）：右の帯（部門の帯と、下の帯のキーの列）は隠さない。キーの列の手前までを画面の幅として測る
  const vis = (e: Element | null) => {
    const r = e?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? r : null;
  };
  const keysBox = typeof innerWidth === 'number' && innerWidth >= INFO_SIDE_AT ? vis(root.querySelector('.isl-tabbar')) : null;
  const bandBox = keysBox ? vis(root.querySelector('.isl-dband')) : null;
  const vwRoom = typeof innerWidth === 'number' ? (list ? sideRoom(innerWidth, keysBox && keysBox.width > 0 ? keysBox.left : null, list) : innerWidth) : 0;
  const lr = list ? { left: list.left, right: list.right } : null;
  // キーの列の手前に入らなければ、今までどおり画面の幅で並べる（真ん中の窓など）
  const vwSide = typeof innerWidth === 'number' && sideFits(lr, vwRoom) ? vwRoom : typeof innerWidth === 'number' ? innerWidth : 0;
  const side = typeof innerWidth === 'number' && sideFits(lr, vwSide);
  let info!: UxInfo;
  let offDoc: (() => void) | null = null;
  /** 一覧の下に足した余白（閉じたら外す） */
  let spacer: HTMLElement | null = null;
  const sideKey = o.side ? uxKey(el('b', o.side.label), () => o.side!.onPick(info), { kind: 'weak', cls: 'uxv-side' }) : null;
  const d: UxpDrawer = uxpDrawer({
    root,
    title: o.title,
    ico: typeof o.ico === 'string' ? o.ico : undefined,
    cls: `uxv-info${side ? ' is-side' : ''}${o.long ? ' is-help' : ''}${o.cls ? ' ' + o.cls : ''}`,
    side: sideKey,
    decide: o.main ? { label: o.main.label, ico: o.main.ico ?? 'check', onDecide: () => o.main!.onPick(info) } : undefined,
    onClose: () => {
      offDoc?.();
      spacer?.remove();
      mark(from, false);
      if (current === info) current = null;
      o.onClose?.();
    },
  });
  if (o.main) d.setDecide({ on: true, kind: o.main.kind ?? 'main' });
  if (o.main?.cls) d.decideKey?.classList.add(...o.main.cls.split(' ').filter(Boolean));
  const pic = o.ico instanceof HTMLElement ? el('span.uxv-pic', o.ico) : null;
  const text = lines.length ? el('div.uxv-lines', lines.map((l) => el('p', l))) : null;
  if (pic || text) d.body.append(el('div.uxv-top', pic, text));
  if (o.facts?.length) d.body.append(uxFacts(o.facts));
  mark(from, true);

  // PC：一覧（札）の右に並べる。外を押すと閉じる（ほかの行を押したら、その行の窓に替わる）
  if (side) {
    const host = d.el.getBoundingClientRect();
    const at = sidePlace(list ? { left: list.left, right: list.right } : { left: 0, right: 0 }, vwSide);
    const tv = list ? sideTop(at, list, vwSide === vwRoom && bandBox && bandBox.width > 0 ? bandBox : null) : null;
    d.el.style.setProperty('--uxv-x', `${Math.round(at.left - host.left)}px`);
    d.el.style.setProperty('--uxv-w', `${Math.round(at.width)}px`);
    d.el.style.setProperty('--uxv-y', `${Math.round((tv ? tv.top : 8) - host.top)}px`);
    d.el.style.setProperty('--uxv-h', `${Math.round(tv ? tv.height : host.height - 16)}px`);
    const onDown = (ev: PointerEvent) => {
      const tg = ev.target as Element | null;
      if (!tg || d.box.contains(tg) || tg.closest('.uxv-row') || tg.closest('.uxp-drawer-over')) return;
      // 外を押したら閉じるだけ（その押しで、下の物を動かさない）
      swallowClick(ev.clientX, ev.clientY);
      d.close();
    };
    addEventListener('pointerdown', onDown, true);
    offDoc = () => removeEventListener('pointerdown', onDown, true);
  } else if (from) {
    // スマホ：選んだ行が見えたままになる所へ一覧を送る
    const row = from;
    requestAnimationFrame(() => {
      if (d.closed || !row.isConnected) return;
      const host = d.el.getBoundingClientRect();
      const pb = parseFloat(getComputedStyle(d.el).paddingBottom) || 0;
      const infoTop = host.bottom - pb - d.box.offsetHeight;
      const dy = keepVisible(row.getBoundingClientRect().bottom, infoTop);
      if (dy <= 0) return;
      const sc = scrollParent(row) ?? scrollParent(row, true);
      if (!sc) return;
      // 一覧の下が足りなくて送れないときは、窓を開いているあいだだけ下に余白を足す（R4 で足した）
      const room = sc.scrollHeight - sc.clientHeight - sc.scrollTop;
      if (room < dy) {
        const pad = el('div.uxv-spacer', { 'aria-hidden': 'true' });
        pad.style.height = `${Math.ceil(dy - room)}px`;
        sc.append(pad);
        spacer = pad;
      }
      sc.scrollBy({ top: dy });
    });
  }

  info = {
    el: d.el,
    box: d.box,
    body: d.body,
    mainKey: d.decideKey as HTMLButtonElement | null,
    get from() {
      return from;
    },
    close: () => d.close(),
    drop: () => d.drop(),
    get closed() {
      return d.closed;
    },
    setFrom(r) {
      if (r === from) return;
      mark(from, false);
      from = r;
      mark(from, true);
    },
    confirm(c) {
      d.el.querySelector('.uxp-drawer-over')?.remove();
      const over = el('div.uxp-drawer-over.uxv-confirm', { role: 'alertdialog', 'aria-modal': 'true' });
      const done = () => {
        over.remove();
        removeEventListener('keydown', onKey, true);
      };
      const onKey = (ev: KeyboardEvent) => {
        if (ev.key !== 'Escape') return;
        ev.stopPropagation();
        done();
      };
      over.append(
        el(
          'div.ux-plate.uxv-confirm-box',
          el('div.ux-screws'),
          el('p.uxv-confirm-t', c.text),
          el(
            'div.uxv-confirm-keys',
            uxKey(el('b', t('やめる', 'Cancel')), () => (uxSfx('close'), done()), { kind: 'weak' }),
            c.alt ? uxKey(el('b', c.alt.label), () => (done(), c.alt!.onYes()), { disabled: !!c.alt.disabled }) : null,
            uxKey(el('b', c.label), () => (done(), c.onYes()), { kind: c.kind ?? 'main', strong: true, disabled: !!c.disabled }),
          ),
        ),
      );
      over.addEventListener('click', (ev) => ev.target === over && done());
      addEventListener('keydown', onKey, true);
      d.el.append(over);
      uxSfx('open');
      return over;
    },
  };
  current = info;
  return info;
}

/** 見出しの「？」キー：押すと説明の窓（遊び方の解説・保存の場所の話のような、長い説明の置き場） */
export function uxHelp(title: string, lines: string[], o: { root?: HTMLElement; facts?: readonly (readonly [string, Kid])[] } = {}): HTMLButtonElement {
  // 束 R（R9a）：数字の表も置ける（facts。置くモードの場所の見込みなど）
  const k = uxKey(el('b', t('？', '?')), () => uxInfo({ title, lines, long: true, facts: o.facts, root: o.root ?? k.closest<HTMLElement>('#isl-ui') ?? undefined }), {
    kind: 'weak',
    cls: 'uxv-help',
    attrs: { 'aria-label': t('説明', 'Explain') },
  });
  return k;
}
