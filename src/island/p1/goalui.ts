/**
 * 束 Q（W3A・R1-08）：上の帯の「制覇まで ●●○」の札（今の帯の札。新しい帯 uix/screens/hud.ts が貼り札に着せ替える）。
 * 中身は p1/goallamps.ts の lampsOf。手引きが終わったら、いつも出す（都・物語を終えたあとは出さない）。
 * 押すと、いま足りない灯の「次の一手」へ（次の一手の行と同じ行き先。本体の go）。
 * 新しい帯へは data-lamps（「110」）と data-tag（landslide・wait・done）で渡す（帯は本体を import しない）。
 */
import { isEn, t } from '../../i18n';
import type { P1State } from './model';
import { lampsOf, lampTag } from './goallamps';

export function goalStat(go: () => void): { el: HTMLButtonElement; render: (s: P1State) => void } {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'isl-stat isl-stat-btn isl-stat-goal';
  b.hidden = true;
  b.addEventListener('click', go);
  let key = '';
  const render = (s: P1State) => {
    const l = lampsOf(s);
    b.hidden = !l;
    if (!l) return;
    const lamps = l.on.map((x) => (x ? '1' : '0')).join('');
    const tag = lampTag(l);
    const k = `${lamps}|${tag}|${l.left}|${isEn}`;
    if (k === key) return;
    key = k;
    b.dataset.lamps = lamps;
    b.dataset.tag = tag;
    const word = tag === 'done' ? t('制覇', 'Conquered') : tag === 'landslide' ? t('圧勝', 'Landslide') : tag === 'wait' ? t('発表待ち', 'To present') : '';
    b.replaceChildren(Object.assign(document.createElement('small'), { textContent: t('制覇まで', 'To conquer') }), Object.assign(document.createElement('b'), { textContent: `${l.on.map((x) => (x ? '●' : '○')).join('')}${word ? ' ' + word : ''}` }));
    const names = [t('1 位を取る', 'Take #1'), t('1 位を守る', 'Hold #1'), t('研究成果を発表する', 'Present findings')];
    b.title = names.map((n, i) => `${l.on[i] ? '✓' : '·'} ${n}`).join(' / ') + t('。押すと、次の一手へ', '. Tap for the next move');
    b.setAttribute('aria-label', t(`制覇まで：灯 ${l.on.filter(Boolean).length} / 3${word ? '・' + word : ''}`, `To conquer: ${l.on.filter(Boolean).length} / 3 lamps${word ? ' · ' + word : ''}`));
  };
  return { el: b, render };
}
