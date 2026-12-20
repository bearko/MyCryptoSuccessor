/**
 * 段 UIX1a：設定の画面に足す欄（docs/ISLAND_UIX.md「設定」）：
 * 文字の大きさ（100・115・130%）・動きを減らす（自動／入／切）・色の組み合わせ・吹き出しの速さ（走査線は束 R でやめた）。
 * 音量の欄は音の土台の段（UIX1s）が足す。
 * 束 R（R6a）：設定の画面は「行の一覧 → 押すと、その設定の説明の窓」。ここの欄は 2 つの窓に分けて出す
 * （part 'look'＝見え方：文字の大きさ・色覚・動きを減らす／'fx'＝演出：吹き出しの速さ・演出の長さ・振動）。part なしは全部（部品の見本帳）。
 */
import { t } from '../../i18n';
import { el, type Kid } from './dom';
import { uxKey, uxTape, uxToggle } from './parts';
import { prefs, setPrefs, type CalmMode, type UxPrefs } from './prefs';
import { uxSfx } from './sound';

/** 並んだキーから 1 つ選ぶ（点いているキーは琥珀） */
function seg<T extends string | number>(label: string, opts: [T, string][], cur: T, on: (v: T) => void): HTMLElement {
  const keys = opts.map(([v, name]) => {
    const b = uxKey(
      name,
      () => {
        keys.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        uxSfx('confirm');
        on(v);
      },
      { attrs: { 'aria-pressed': String(v === cur) } },
    );
    b.style.setProperty('--ux-lit', 'var(--ux-amber)');
    return b;
  });
  return el('div.ux-seg', { role: 'group', 'aria-label': label }, keys);
}
const row = (label: string, ctl: Kid) => el('div.ux-set-row', uxTape(label), el('div.ux-set-ctl', ctl));

/** 見え方（文字の大きさ・色覚・動きを減らす）の欄 */
function lookRows(): HTMLElement[] {
  const cvd = uxToggle({ label: t('色覚に配慮', 'Colour vision'), value: prefs.cvd, onChange: (v) => setPrefs({ cvd: v }) });
  return [
    row(t('文字の大きさ', 'Text size'), seg<UxPrefs['text']>(t('文字の大きさ', 'Text size'), [[100, '100%'], [115, '115%'], [130, '130%']], prefs.text, (v) => setPrefs({ text: v }))),
    row(t('色覚に配慮', 'Colour vision'), cvd.el),
    row(
      t('動きを減らす', 'Reduce motion'),
      seg<CalmMode>(t('動きを減らす', 'Reduce motion'), [['auto', t('自動', 'Auto')], ['on', t('入', 'On')], ['off', t('切', 'Off')]], prefs.calm, (v) => setPrefs({ calm: v })),
    ),
  ];
}
/** 演出（吹き出しの速さ・演出の長さ・振動）の欄 */
function fxRows(): HTMLElement[] {
  const buzz = uxToggle({ label: t('振動', 'Vibration'), value: prefs.buzz, onChange: (v) => setPrefs({ buzz: v }) });
  return [
    row(t('吹き出しの速さ', 'Speech speed'), seg<UxPrefs['talk']>(t('吹き出しの速さ', 'Speech speed'), [[1, t('ゆっくり', 'Slow')], [2, t('ふつう', 'Normal')], [3, t('はやい', 'Fast')], [4, t('すぐ', 'Instant')]], prefs.talk, (v) => setPrefs({ talk: v }))),
    row(t('演出の長さ', 'Effect length'), seg<UxPrefs['cut']>(t('演出の長さ', 'Effect length'), [['normal', t('ふつう', 'Normal')], ['short', t('短く', 'Short')]], prefs.cut, (v) => setPrefs({ cut: v }))),
    row(t('振動', 'Vibration'), buzz.el),
  ];
}

/** 設定の欄を body の末尾に足す（part を渡すと、その窓の分だけ） */
export function renderUxSettings(body: HTMLElement, part?: 'look' | 'fx') {
  const rows = part === 'look' ? lookRows() : part === 'fx' ? fxRows() : [...lookRows(), ...fxRows()];
  body.append(
    el(
      'section.ux-set.ux-root',
      // 音の欄（BGM の音量・SE の音量・消音）は、音の土台の段（UIX1s）がここに足す
      part ? null : el('div.ux-set-sound', { 'data-ux-slot': 'sound' }),
      rows,
    ),
  );
}
