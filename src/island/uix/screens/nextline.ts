/**
 * 束 Q（W2A）：「次の一手」の 1 行（手引きのあとも、いつも地図の右上のミッションの札の先頭）。中身は p1/nextstep.ts の nextStep。
 * 見出し 1 行「次の一手：◯◯ ▶」を押すと、その画面のその行へ（本体の go）。右の ▾ で小項目（済み ✓／予約ずみ／まだ）と受けた依頼を開く。
 * welcome：「おかえりなさい。次の一手：◯◯」を 4 秒（窓にしない・押す手を増やさない）。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import type { NextItem } from '../../p1/nextstep';
import './nextline.css';

export interface NextLineView {
  title: string;
  items: NextItem[];
  open: boolean;
  /** 「次の一手：」を付けない（物語を終えたあとの 1 行） */
  plain?: boolean;
  welcome: string | null;
  /** 束 Q（W3A）：受け取れる依頼がある（▾ に赤い点。開くと受け取るキー） */
  dot?: boolean;
  go: () => void;
  toggle: () => void;
}

const BOOKED = () => t('（予約ずみ）', ' (booked)');
const MARK: Record<NextItem['st'], string> = { done: '✓', booked: '◔', todo: '·' };

export function nextLineEl(v: NextLineView): HTMLElement {
  const row = el('div.isl-nextline');
  const head = el<HTMLButtonElement>('button.isl-nextline-go', { type: 'button' });
  head.append(el('b', v.plain ? v.title : t(`次の一手：${v.title}`, `Next: ${v.title}`)), el('span.isl-nextline-arrow', '▶'));
  head.addEventListener('click', (e) => {
    e.stopPropagation();
    v.go();
  });
  const fold = el<HTMLButtonElement>('button.isl-nextline-fold', { type: 'button', 'aria-expanded': String(v.open), 'aria-label': v.open ? t('たたむ', 'Collapse') : t('くわしく', 'Details') });
  fold.textContent = v.open ? '▴' : '▾';
  if (v.dot) fold.append(el('i.isl-nextline-dot', { 'aria-hidden': 'true' }));
  if (v.dot) fold.setAttribute('aria-label', t('受け取れる依頼があります', 'A request reward is ready'));
  fold.addEventListener('click', (e) => {
    e.stopPropagation();
    v.toggle();
  });
  row.append(head, fold);
  if (v.welcome) row.append(el('p.isl-nextline-hello', v.welcome));
  if (v.open && v.items.length) {
    const list = el('ul.isl-nextline-items');
    for (const x of v.items) list.append(el(`li.is-${x.st}`, el('span', MARK[x.st]), x.st === 'booked' ? x.label + BOOKED() : x.label));
    row.append(list);
  }
  return row;
}
