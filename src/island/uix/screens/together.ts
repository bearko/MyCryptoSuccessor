/**
 * 段 UIX3b：まとめた画面の器（p1/screens.ts の openTogether。docs/ISLAND_UIX.md「画面：まとめた画面の器」）。
 * 中の作りの約束は変えない（部分は section.isl-part[data-part]・見出しは h3.isl-part-title・切り替えのキーは .isl-part-jump > .isl-part-go。
 * 経営企画の画面もこの器の中に出る）。
 * 束 Q（W2I・R4-02・R4-05）：部分は縦につながず 1 度に 1 つ。.isl-part-jump は「部分の切り替えの行」：
 * - 札の見出し（サブタブの行）のすぐ下に 1 行。4 つまでは均等の幅、5 つからは横に送れて、隠れた側の端に影と矢印（edgeHint）。
 * - いま見せている部分のキーが沈んで琥珀の縁（タブと同じ：選んでいる物は琥珀の面にしない）。
 * - 部分の見出し（h3）は切り替えの行と同じ字なので、読み上げ用に残して隠す。
 * - 切り替えたとき：紙をめくる音・部分の四隅のかぎが 1 回光る（動きを減らすときは光らない）。
 */
import { later } from '../loop';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import { uxpReplay } from '../sparts';
import { edgeHint } from './hscroll';
import './together.css';

/** 切り替えたときの合図の長さ */
export const PART_FLASH_MS = 900;
/** 均等の幅で 1 行に並べる部分の数の上限（それより多ければ横に送る） */
export const PART_EVEN_MAX = 4;

/** 切り替えの行の並べ方：均等（4 つまで）か、横に送る（5 つから） */
export const partRow = (n: number): 'even' | 'scroll' => (n <= PART_EVEN_MAX ? 'even' : 'scroll');

/** 前に描いたときの部分（札ごと）：変わったら合図を出す */
const seen = new WeakMap<HTMLElement, number>();

/** 部分を切り替えた合図：四隅のかぎが 1 回光る */
function flash(sec: HTMLElement) {
  uxSfx('page', { step: 3 });
  if (isCalm()) return;
  uxpReplay(sec, 'uxb-part-focus');
  later(PART_FLASH_MS, () => sec.classList.remove('uxb-part-focus'));
}

/** まとめた画面の器：中身を描いたあとに呼ばれる（描き直しのたび）。focus：いま見せている部分 */
export function togetherUx(body: HTMLElement, focus: number) {
  body.classList.add('uxb-together');
  const sec = body.querySelector<HTMLElement>(':scope > .isl-part');
  const h3 = sec?.querySelector<HTMLElement>(':scope > .isl-part-title');
  if (h3) {
    h3.classList.add('uxb-part-head');
    h3.classList.add('ux-vh');
    h3.setAttribute('aria-label', h3.textContent ?? '');
  }
  const jump = body.querySelector<HTMLElement>(':scope > .isl-part-jump');
  if (!jump) return;
  const keys = [...jump.querySelectorAll<HTMLButtonElement>(':scope > .isl-part-go')];
  jump.classList.add('uxb-part-jump', `is-${partRow(keys.length)}`);
  jump.setAttribute('role', 'tablist');
  keys.forEach((b, k) => {
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(k === focus));
    b.setAttribute('data-ux-quiet', '');
    b.classList.toggle('is-here', k === focus);
  });
  if (partRow(keys.length) === 'scroll') {
    edgeHint(jump);
    // いまの部分のキーが隠れていたら、見える所まで送る
    const here = keys[focus];
    if (here) requestAnimationFrame(() => here.isConnected && here.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }
  const was = seen.get(body);
  seen.set(body, focus);
  if (sec && was != null && was !== focus) flash(sec);
}
