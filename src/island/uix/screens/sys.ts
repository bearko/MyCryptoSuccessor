/**
 * 段 UIX4r：設定の札（p1/main.ts の openSettings。器は今の札・押した先は今と同じ）。
 * 見本（public/uixlab/c/js/settings.js）の手触り：入り切りはスイッチ、音量はつまみ（2px の格子・数字は表示板）、いくつかから選ぶものは選びのキー。
 * 束 R（R6a）：窓の階層（docs/ISLAND_UIX.md「窓の階層」）。
 * - 1 段目：行の一覧（絵・名前・今の値 1 つ・入切の印）。ことば・案内・音・見え方・演出・地図・速さ・セーブ
 * - 2 段目（行を押す＝説明の窓）：その設定の欄の名前とつまみだけ（注記は窓の 1〜2 文へ）
 * - 3 段目：取り消せない操作（最初から）の確かめの窓
 */
import type { SetGroup, SetRow, SettingsView } from './r-slots';
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxFader, uxKey, uxTape, uxToggle } from '../parts';
import { uxSfx } from '../sound';
import { openInfo, uxInfo, uxRow, uxRows, type UxInfo } from '../win';
import { hIcon } from './h-kit';

const cyan = { color: '#5fe4ff', hi: '#c9f6ff', lo: '#0b0d17', scale: 2 };

/** 並んだキーから 1 つ選ぶ（点いているキーは琥珀。入のときの欄の「文字の大きさ」と同じ形）。lock の値は押しても替わらない（onLock） */
function seg(label: string, opts: { value: string; label: string }[], cur: string, on: (v: string) => void, lock: string[] = [], onLock?: (v: string) => void): HTMLElement {
  const keys = opts.map((o) => {
    const b = uxKey(
      o.label,
      () => {
        if (b.getAttribute('aria-pressed') === 'true') return;
        if (lock.includes(o.value)) return onLock?.(o.value);
        keys.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        uxSfx('confirm');
        on(o.value);
      },
      { ico: lock.includes(o.value) ? 'lock' : undefined, attrs: { 'aria-pressed': String(o.value === cur) } },
    );
    b.style.setProperty('--ux-lit', 'var(--ux-amber)');
    return b;
  });
  return el('div.ux-seg.uxr-set-seg', { role: 'group', 'aria-label': label }, keys);
}

function ctl(r: SetRow, info: () => UxInfo | null): HTMLElement {
  if (r.k === 'seg') return seg(r.label, r.opts, r.value, r.set, r.lock, r.onLock);
  if (r.k === 'switch') {
    const sw = uxToggle({ label: r.label, value: r.value, on: r.on, off: r.off, onChange: (v) => r.set(v) }).el;
    if (r.locked) (sw as HTMLButtonElement).disabled = true;
    return sw;
  }
  if (r.k === 'fader') {
    const val = el('span.uxr-set-val.ux-num', String(r.value));
    const f = uxFader({ min: 0, max: r.max, step: 1, value: r.value, label: r.label, onInput: (v) => {
        val.textContent = String(v);
        r.set(v);
      } });
    return el('span.uxr-set-fader', f.el, val);
  }
  const go = () => {
    const w = info();
    if (r.confirm && w) w.confirm({ text: r.confirm, label: r.label, kind: r.danger ? 'danger' : 'main', onYes: () => (w.drop(), r.fn()) });
    else {
      // 窓の外へ行く操作（全体チャット・チュートリアルを終える）：説明の窓は閉じる
      w?.drop();
      r.fn();
    }
  };
  return uxKey(el('b', r.label), go, { kind: r.danger ? 'danger' : 'weak', cls: 'uxr-set-key' });
}

/** 1 つの設定の説明の窓（欄の名前とつまみ） */
function openGroup(g: SetGroup, row: HTMLElement | null): UxInfo {
  let w: UxInfo | null = null;
  w = uxInfo({ from: row, ico: g.ico, title: g.title, lines: g.lines, cls: 'uxr-set-info is-tall' });
  const box = el('div.uxr-set.ux-root');
  for (const r of g.rows) box.append(el('div.ux-set-row.uxr-set-row', { 'data-set': r.id }, r.k === 'key' ? null : uxTape(r.label), el('div.ux-set-ctl', ctl(r, () => w))));
  w.body.append(box);
  g.more?.(w.body);
  return w;
}

export function settingsUx(body: HTMLElement, v: SettingsView) {
  body.classList.add('uxr-set-body');
  const rows = v.groups.map((g) =>
    uxRow({
      ico: hIcon(g.ico, cyan),
      name: g.title,
      value: g.value ?? null,
      lamp: g.on == null ? null : { kind: 'good', on: g.on, text: g.on ? t('入', 'On') : t('切', 'Off') },
      cls: 'uxr-set-g',
      attrs: { 'data-set-g': g.id },
      onPick: (row) => openGroup(g, row),
    }),
  );
  body.append(el('section.uxr-set.ux-root', uxRows(rows)));
  // 描き直しで行を作り直したとき、開いている窓の行を新しい行へ
  const op = openInfo();
  if (op?.from && !op.from.isConnected && op.from.dataset.setG) op.setFrom(body.querySelector<HTMLElement>(`[data-set-g="${op.from.dataset.setG}"]`));
  // 前のサブタブ（地図・速さ・セーブ）から来たとき：その設定の窓を開く
  const g0 = v.open ? v.groups.find((g) => g.id === v.open) : null;
  if (g0) requestAnimationFrame(() => body.isConnected && openGroup(g0, body.querySelector<HTMLElement>(`[data-set-g="${g0.id}"]`)));
}
