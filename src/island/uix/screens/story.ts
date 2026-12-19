/**
 * 束 Q（W2B）：物語の画面（docs/ISLAND_UIX.md「画面：物語」・docs/STORY.md）。はじめて開くときに読む束（c-boot.ts の import('./story')）。
 * - 題のカード：画面いっぱい・章の番号と題・2 秒（押せば飛ばせる）。作りは制覇のカットイン（conquer.ts）にそろえる：光の帯が開く → 大見出し → 札。
 * - 石板を読む：時間を止めて、1 枚の大きな石板で読む（発掘の残り時間も減らない。止めるのは本体の .uxs-tab を見る所）。
 * - あゆみ：見た場面の一覧（章・題・日付）。押すと読み返す。
 * 窓は今の目印（.isl-modal）を付けて入れる：開いているあいだ時間が止まり、ほかの会話・カード・お知らせが待つ。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxIcon } from '../icons';
import { later } from '../loop';
import { typeText, uxCloseKey, uxKey, uxTape } from '../parts';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import { C } from './c-deps';
import type { AyumiCall, TabletCall, TitleCall } from './c-slots';
import { richParts } from './talk';
import './story.css';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）

/** 題のカードの長さ（出きってから引くまで。1.5〜2.5 秒）・入る動き・引く動き */
export const TITLE_MS = 2000;
export const TITLE_IN_MS = 360;
export const TITLE_OUT_MS = 220;
/**
 * 題のカードの進み：'in'（帯が開く）→ 'hold'（読む）→ 'out'（引く）→ 'done'。押すと引く（in・hold のどちらでも）。
 * done は 1 回だけ呼ぶ
 */
export function titleCore(ev: { out: () => void; done: () => void }) {
  let at: 'in' | 'hold' | 'out' | 'done' = 'in';
  return {
    get at() {
      return at;
    },
    shown: () => at === 'in' && (at = 'hold'),
    /** 時間が来た・押した：引く */
    leave: () => {
      if (at === 'out' || at === 'done') return false;
      at = 'out';
      ev.out();
      return true;
    },
    /** 引ききった */
    end: () => {
      if (at === 'done') return;
      at = 'done';
      ev.done();
    },
  };
}
/** 石板の大きな絵が無いときの、今の 32px の板の倍率 */
export const TABLET_SCALE = 5;

// ---------------------------------------------------------------- 部品

/** 窓の外枠：今の目印（.isl-modal）。押した先を地図へ渡さない（すぐ下の子に div を置かない：今の .isl-modal > div の枠が付く） */
function shell(cls: string, label: string): HTMLElement {
  const m = el(`div.isl-modal.ux-root.uxs-story${cls}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
  m.addEventListener('pointerdown', (e) => e.stopPropagation());
  m.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  return m;
}
const rich = (text: string) => richParts(text).map((p) => (p.em ? el('b.uxs-em', p.text) : p.text));

// ---------------------------------------------------------------- 題のカード

export function titleCardUx(o: TitleCall) {
  const bg = el<HTMLImageElement>('img.uxs-title-bg', { alt: '', draggable: 'false' });
  bg.src = C.assetUrl(o.bg);
  const m = shell('.uxs-title', `${o.no} ${o.title}`.trim());
  m.append(
    bg,
    el('i.uxs-title-shade'),
    el('section.uxs-title-band', el('div.uxs-title-in', o.no ? el('span.uxs-title-no', uxTape(o.no, 'amber')) : null, el('h2.uxs-title-h', o.title))),
    el('p.uxs-title-skip', t('押すと、とばせます', 'Tap to skip')),
  );
  const offs: (() => void)[] = [];
  const core = titleCore({
    out: () => {
      m.classList.add('is-out');
      offs.push(later(isCalm() ? 0 : TITLE_OUT_MS, () => core.end()));
    },
    done: () => {
      offs.forEach((f) => f());
      m.remove();
      o.done();
    },
  });
  m.addEventListener('click', () => {
    if (core.leave()) uxSfx('flap');
  });
  o.root.append(m);
  uxSfx('open');
  offs.push(later(isCalm() ? 0 : TITLE_IN_MS, () => core.shown()));
  offs.push(later((isCalm() ? 0 : TITLE_IN_MS) + TITLE_MS, () => core.leave()));
}

// ---------------------------------------------------------------- 石板を読む

export function tabletUx(o: TabletCall) {
  const m = shell('.uxs-tab', o.title);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    m.remove();
    uxSfx('close');
    o.done();
  };
  o.art.classList.add('uxs-tab-art');
  const say = el('p.uxs-tab-say');
  const body = el(
    'section.uxs-tab-card',
    el('div.uxs-tab-head', uxTape(t('石板', 'Tablet'), 'amber'), uxCloseKey(close)),
    el('div.uxs-tab-pic', o.art),
    el('h2.uxs-tab-title', o.title),
    el('div.uxs-tab-stone', el('p.uxs-tab-text', ...rich(o.text))),
    o.know ? el('div.uxs-tab-know', el('p', `「${o.know.text}」`), el('small', { class: o.know.open ? 'is-open' : '' }, o.know.line)) : null,
    o.rp ? el('div.uxs-tab-rp', uxIcon('flask', { color: '#ffb81f' }), el('b', t(`研究 +${o.rp} RP・研究ノートに残りました`, `RP +${o.rp} · saved to your notebook`))) : el('div.uxs-tab-rp', uxIcon('flask', { color: '#ffb81f' }), el('b', t('研究ノートに残りました', 'Saved to your notebook'))),
    o.say ? el('div.uxs-tab-mine', mineFace(), say) : null,
    el('div.uxs-tab-keys', uxKey(t('ノートにしまう', 'Put it in the notebook'), close, { kind: 'main', big: true, ico: 'check', cls: 'uxs-tab-go' })),
  );
  m.append(body);
  m.addEventListener('click', (e) => {
    if (e.target === m) close();
  });
  o.root.append(m);
  uxSfx('open');
  if (o.say) later(isCalm() ? 0 : 320, () => typeText(say, o.say.replace(/\[\[(.+?)\]\]/g, '$1'), { voice: 3 }));
}
/** マインちゃんの顔（きらめき） */
function mineFace(): HTMLElement {
  const im = el<HTMLImageElement>('img.uxs-tab-face', { alt: '', draggable: 'false' });
  im.src = C.assetUrl('mch/Image/Characters/navi_ain_08_sparkle.png');
  return im;
}

// ---------------------------------------------------------------- あゆみ

export function ayumiUx(o: AyumiCall) {
  const m = shell('.uxs-ayumi', t('あゆみ', 'Our story'));
  const close = () => {
    m.remove();
    uxSfx('close');
  };
  const list = el('ol.uxs-ayumi-list');
  let last = '';
  for (const it of o.items) {
    if (it.chapter !== last) {
      last = it.chapter;
      list.append(el('li.uxs-ayumi-ch', uxTape(it.chapter, 'amber')));
    }
    const row = el(
      'li',
      uxKey(el('span.uxs-ayumi-row', el('b', it.title), el('small', it.date)), () => {
        close();
        o.play(it.id);
      }, { cls: 'uxs-ayumi-key', ico: 'play', attrs: { 'data-story': it.id } }),
    );
    list.append(row);
  }
  if (!o.items.length) list.append(el('li.uxs-ayumi-empty', t('まだ物語の場面を見ていません。進めると、ここに残ります。', 'No story scenes yet. They will be kept here as you play.')));
  const card = el(
    'section.uxs-ayumi-card.ux-plate',
    el('div.ux-screws'),
    el('div.uxs-ayumi-head', uxIcon('list', { color: '#ffb81f', scale: 3 }), el('h2', t('あゆみ', 'Our story')), uxCloseKey(close)),
    el('p.uxs-ayumi-note', t('見た場面を、もう一度読めます。', 'Read the scenes you have seen again.')),
    list,
  );
  m.append(card);
  m.addEventListener('click', (e) => {
    if (e.target === m) close();
  });
  o.root.append(m);
  uxSfx('open');
}
