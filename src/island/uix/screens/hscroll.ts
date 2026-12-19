/**
 * 束 Q（R4-05）：横に送れる 1 行の列（部分の切り替え・建築の種類）に、送れる向きの印（端のぼかしと矢印）を付ける。
 * 列の class に is-more-l・is-more-r を付けるだけ（絵は hscroll.css）。動きを減らす設定でも同じ（動きは無い）。
 */
import './hscroll.css';

/** 左右に隠れた分があるか（2px までは端とみなす） */
export function edgeState(left: number, scrollW: number, clientW: number): { l: boolean; r: boolean } {
  const max = scrollW - clientW;
  return { l: max > 2 && left > 2, r: max > 2 && left < max - 2 };
}

/** 列に印を付ける（同じ列に 2 回付けても 1 回ぶん） */
export function edgeHint(row: HTMLElement) {
  if (row.dataset.uxEdge) return;
  row.dataset.uxEdge = '1';
  row.classList.add('uxs-edge');
  const upd = () => {
    const e = edgeState(row.scrollLeft, row.scrollWidth, row.clientWidth);
    row.classList.toggle('is-more-l', e.l);
    row.classList.toggle('is-more-r', e.r);
  };
  row.addEventListener('scroll', upd, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(upd).observe(row);
  requestAnimationFrame(upd);
}
