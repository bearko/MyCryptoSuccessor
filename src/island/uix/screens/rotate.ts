/**
 * 束 Q（R7-08）：高さの低い横長（スマホの横持ち）では、下の帯の画面が入りきらず押せなくなるので、「縦にして遊んでね」の札で地図の上を覆う。
 * 出し入れは CSS（rotate.css の @media）だけ。出ているあいだは時間を止める（本体の uiHold が p1/rotateq.ts の rotateHeld() を見る）。本体は起動のあとに読む（起動の束に部品を入れない）。
 * 縦に戻せば札は消え、そのまま続きから遊べる。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxPlate, uxTape } from '../parts';
import './rotate.css';


export function installRotate(): HTMLElement {
  const box = el('div.uxs-rotate.ux-root', { 'aria-live': 'polite' },
    uxPlate('uxs-rotate-plate', uxTape(t('縦にして遊んでね', 'Please turn your phone upright'), 'amber'),
      el('p.uxs-rotate-text', t('この画面は縦向きで遊ぶように作っています。縦に戻すと、そのまま続きから遊べます（そのあいだ時間は止めています）。', 'This game is made for portrait mode. Turn your phone upright to keep playing (time is paused meanwhile).'))));
  document.body.append(box);
  return box;
}
