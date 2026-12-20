/**
 * 束 Q（W2D）：お祝いの札（大の段。docs/ISLAND_FX.md「祝いの 4 段」）。
 * フェーズ 1 クリアの札（conquer.ts の openCheerUx）と同じ器（機械の板・ランプ・判・ひと言・主のキー 1 つ）を、
 * 採用・新しい部門・はじめての売上・エリア 1 位・トロフィー・教え（W4T）で使い回す。いつ出すかは p1/cheer.ts と p1/cheerfx.ts。
 * ・押せば閉じる（札のどこを押しても。主のキーはその先へ）。auto を渡すと、その ms で自分から閉じる（止めない札）。
 * ・modal：今の目印（.isl-modal）を付けて時間を止める。付けないときは上に重ねるだけ（手引き・画面を止めない）。
 * ・動きを減らす設定（html.is-calm）では、跳ねない・粒を出さない（出るだけ）。
 */
import { t } from '../../../i18n';
import { el, type Kid } from '../dom';
import { confetti, sparks } from '../fx';
import { uxIcon } from '../icons';
import { later } from '../loop';
import { typeText, uxKey, uxLamp, uxStand, uxTape, vibrate } from '../parts';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import './cheer.css';
import type { CelebrateView } from './w-slots';

/** 札が開いているか（二重に出さない・手引きの道具が閉じられるように） */
export const CEL_SEL = '.uxw-cel';

/** [[ ]] で分けた文 */
const parts = (text: string): (string | HTMLElement)[] => text.split(/\[\[(.+?)\]\]/).map((p, k) => (k % 2 ? el('b.uxw-em', p) : p));

export function openCelebrateUx(v: CelebrateView): { close: () => void } {
  const m = el(`div.ux-root.uxw-cel.uxw-cel--${v.kind}${v.modal ? '.isl-modal' : ''}`, { role: 'dialog', 'aria-label': v.title, 'data-kind': v.kind });
  if (v.color) m.style.setProperty('--cel', v.color);
  let closed = false;
  const offs: (() => void)[] = [];
  const close = () => {
    if (closed) return;
    closed = true;
    offs.forEach((f) => f());
    m.classList.add('is-out');
    uxSfx('close');
    later(isCalm() ? 0 : 160, () => m.remove());
    v.onClose?.();
  };
  // 押せば閉じる（地図へ押しを渡さない）
  m.addEventListener('pointerdown', (e) => e.stopPropagation());
  m.addEventListener('click', () => close());

  const lamps = el(
    'div.uxw-cel-lamps',
    Array.from({ length: 7 }, (_, i) => uxLamp(i % 3 === 0 ? 'good' : i % 3 === 1 ? '' : 'cyan')),
  );
  const stamp = el('span.uxw-end-stamp.uxw-cel-stamp', uxIcon('check', { color: '#1a1c2e' }), el('b', v.stamp));
  const say = el('p.uxw-cel-say');
  const stand = v.face ? uxStand(v.face, v.faceScale ?? 3) : null;
  const body: Kid[] = [
    el('div.uxw-cel-head', v.icon ? uxIcon(v.icon, { color: v.color ?? '#ffb81f', scale: 3 }) : null, el('div.uxw-cel-tt', v.tape ? uxTape(v.tape, 'amber') : null, el('h2', v.title)), stamp),
    lamps,
  ];
  if (v.lines?.length) body.push(el('ul.uxw-cel-lines', v.lines.slice(0, 2).map((x) => el('li', uxIcon('check', { color: '#36e08b' }), el('span', parts(x))))));
  body.push(el('div.uxw-cel-bubble', v.who ? uxTape(v.who, '') : null, say));
  if (v.main) {
    const go = v.main.fn;
    body.push(
      el(
        'div.uxw-cel-keys',
        uxKey(
          v.main.label,
          () => {
            close();
            go();
          },
          { kind: 'main', big: true, strong: true },
        ),
      ),
    );
  }
  body.push(el('p.uxw-cel-hint.ux-t-dim', v.main ? t('ほかのところを押すと閉じます', 'Tap elsewhere to close') : t('押すと閉じます', 'Tap to close')));
  const card = el('section.uxw-cel-card', stand ? el('div.uxw-cel-stand', stand.el) : null, el('div.uxw-cel-plate.ux-plate', el('div.ux-screws'), body));
  m.append(card);
  v.host.append(m);

  // ---- 出る：札が落ちる → 判 → ランプ → ひと言（1 秒で読める長さ）
  uxSfx('open');
  vibrate([24, 70, 24]);
  if (!isCalm()) {
    m.classList.add('is-in');
    if (v.party !== false) confetti(2);
    offs.push(
      later(260, () => {
        const r = card.getBoundingClientRect();
        sparks({ x: r.left + r.width / 2, y: r.top + 40 }, 16, v.color ? [v.color, '#fffdf3', '#ffb81f'] : undefined);
      }),
    );
  }
  offs.push(later(isCalm() ? 0 : 280, () => stamp.classList.add('is-on')));
  const ls = [...lamps.children];
  ls.forEach((l, i) => offs.push(later(isCalm() ? 0 : 120 + i * 70, () => l.classList.add('is-on'))));
  offs.push(
    later(isCalm() ? 0 : 360, () => {
      stand?.hop();
      const ty = typeText(say, v.say.replace(/\[\[(.+?)\]\]/g, '$1'), { voice: v.voice ?? 0, cps: 40, onDone: () => say.replaceChildren(...parts(v.say)) });
      offs.push(() => ty.skip());
    }),
  );
  if (v.auto) offs.push(later(v.auto, close));
  return { close };
}

/** 小さな札（大の段の 2 回目から：止めない。押すとその先へ・ms で消える） */
export function cheerMiniUx(v: { host: HTMLElement; text: string; icon?: string; color?: string; ms?: number; go?: () => void }): { close: () => void } {
  const b = el<HTMLButtonElement>('button.ux-root.uxw-cel-mini', { type: 'button', 'data-ux-quiet': '' }, v.icon ? uxIcon(v.icon, { color: v.color ?? '#ffb81f', scale: 2 }) : null, el('span', parts(v.text)), v.go ? uxIcon('next', { color: '#f4ecd4' }) : null);
  if (v.color) b.style.setProperty('--cel', v.color);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    b.classList.add('is-out');
    later(isCalm() ? 0 : 200, () => b.remove());
  };
  b.addEventListener('click', () => {
    close();
    v.go?.();
  });
  v.host.append(b);
  later(v.ms ?? 4000, close);
  return { close };
}

/** 町に着いた見せ場の名札（町の名前・ランクの色・ひとこと・町の長の影の顔）。押すと飛ばせる */
export function townPlateUx(v: { host: HTMLElement; name: string; rank: string; color: string; line: string; face?: HTMLElement | null; ms: number; onSkip: () => void }): { close: () => void } {
  const m = el('div.ux-root.uxw-town.isl-modal', { role: 'status', 'aria-label': v.name });
  m.style.setProperty('--rk', v.color);
  if (v.face) v.face.classList.add('uxw-town-face');
  m.append(el('section.uxw-town-plate', v.face ?? null, el('span.uxw-town-rank', uxTape(v.rank, 'amber')), el('h2.uxw-town-name', v.name), el('p.uxw-town-line', v.line)));
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    m.classList.add('is-out');
    later(isCalm() ? 0 : 240, () => m.remove());
  };
  m.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    close();
    v.onSkip();
  });
  if (!isCalm()) m.classList.add('is-in');
  v.host.append(m);
  later(v.ms, close);
  return { close };
}
