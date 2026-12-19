/**
 * 束 Q（W2A・R8-17）：序章の看板（店の名前を決める 1 枚）。物語の器の場面 p1（ノートの 1 ページ目）のあと、題の画面で
 * 「はじめる」を選んだときだけ（p1/prologue.ts）。協定書の入力欄と同じ形（全角 8 文字・英語 16 文字まで・既定「マイクリ商会」）。
 * 決めた名前は s.storeName（協定書のサインに、はじめから入る）。開いているあいだは時間が止まる（.isl-modal）。
 */
import { t } from '../../../i18n';
import { assetUrl } from '../../../render/images';
import { el } from '../dom';
import { uxKey, uxTape } from '../parts';
import { uxSfx } from '../sound';
import './prologue.css';

export interface SignView {
  root: HTMLElement;
  defaultName: string;
  fitName: (x: string) => string;
  nameWidth: (x: string) => number;
  nameMax: number;
  done: (name: string) => void;
}

export function openSignUx(v: SignView): HTMLElement {
  const input = el<HTMLInputElement>('input.uxq-sign-input', { type: 'text', maxlength: String(v.nameMax), 'aria-label': t('店の名前', 'Store name') });
  input.value = v.defaultName;
  const board = el('b.uxq-sign-name', v.defaultName);
  const pic = el('div.uxq-sign-pic', el<HTMLImageElement>('img', { src: assetUrl('island/story/sign_1.png'), alt: '', draggable: 'false' }), board);
  const hint = el('span.uxq-sign-hint', t('全角 8 文字・英語 16 文字まで（あとの協定書のサインにも使うよ）', 'Up to 16 letters (8 full-width). Used for later signatures too'));
  input.addEventListener('input', () => {
    const x = v.fitName(input.value);
    board.textContent = x || v.defaultName;
    hint.classList.toggle('is-full', v.nameWidth(input.value.trim()) >= v.nameMax);
  });
  const m = el('div.isl-modal.uxq-sign.ux-modal.ux-root', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('看板', 'Sign') });
  const ok = uxKey(
    t('この名前にする', 'Use this name'),
    () => {
      const x = v.fitName(input.value) || v.defaultName;
      uxSfx('press');
      m.remove();
      v.done(x);
    },
    { kind: 'main', big: true, strong: true, cls: 'uxq-sign-ok' },
  );
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') ok.click();
  });
  const plate = el('div.uxq-sign-plate.ux-plate', el('div.ux-screws'), uxTape(t('看板', 'Sign'), 'amber'), el('p.uxq-sign-say', t('まずは看板。この名前を、国じゅうに轟かせるんだからね。', 'First, our sign. This is the name the whole land will know.')), pic, input, hint, ok);
  m.append(plate);
  v.root.append(m);
  return m;
}
