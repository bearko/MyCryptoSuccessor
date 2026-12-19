/**
 * 束 Q・W2G：題の画面（起動の最初の画面。docs/ISLAND_UIX.md「画面：題の画面」）。
 * - 最初の絵（index.html の #isl-splash：暗い地・題字・読み込みの印）を、そのまま引き継ぐ。題字は 1 画素も動かない。
 * - 地が晴れて、うしろに町の全景（本体が地図をゆっくり動かす）。題字の下にひと言、下に［はじめる］か［つづきから］（町・年月・順位）と［はじめから］。
 * - いちばん下：言語・音の入り切り・クレジット・版。曲は `title`（最初の操作で鳴り始める）。
 * - ［はじめる］［つづきから］：網目の幕 → 閉じきったところで題の画面を外して本体へ（v.play）。
 * 本体のモジュールは読まない（中身は本体が TitleView で渡す）。
 */
import { isEn, setLang, t } from '../../../i18n';
import { el } from '../dom';
import { wipe } from '../fx';
import { uxKey, uxPlate, uxToggle } from '../parts';
import { isCalm } from '../prefs';
import { uxScene, uxSetVol, uxVol } from '../sound';
import type { TitleCont, TitleHandle, TitleView } from './o-slots';
import './title.css';

/** 地が晴れる長さ（ms）。動きを減らすときは 0 */
export const TITLE_REVEAL_MS = 400;
/** 最初の絵を外す長さ（題の画面を出さないとき） */
export const SPLASH_OUT_MS = 200;

/** つづきの 1 行：「キッチョムシティ · 1 年目 3 月 · エリア 2 位」（開店前は「開業準備」、順位は報告があれば） */
export function contLine(c: TitleCont): string {
  const when = c.year == null || c.month == null ? t('開業準備', 'Getting ready') : t(`${c.year} 年目 ${c.month} 月`, `Year ${c.year}, month ${c.month}`);
  const rank = c.rank == null ? '' : t(` · エリア ${c.rank} 位`, ` · Area #${c.rank}`);
  const clear = c.cleared ? t(' · クリア済み', ' · Cleared') : '';
  return `${c.town} · ${when}${rank}${clear}`;
}

/** 題の画面の主役のキー：セーブが無ければ［はじめる］、あれば［つづきから］ */
export const titleMode = (v: Pick<TitleView, 'cont'>): 'start' | 'continue' => (v.cont ? 'continue' : 'start');

/** 束 Q（W4D）：クレジットの中身（題の画面と、エンディングのスタッフロールで同じ物。新しい名前は足さない） */
export const creditLines = (): string[] => [
  t('ヒーロー・エクステ・背景・アイコン・ランドの絵・音：My Crypto Heroes（© MCH Co.,Ltd.）', 'Heroes, extensions, backgrounds, icons, land art and sounds: My Crypto Heroes (© MCH Co.,Ltd.)'),
  t('マインちゃんのドット絵：こじもこ', 'Mine-chan pixel art: こじもこ'), // i18n-ja（作者の名前はそのまま）
  t('書体：DotGothic16・Jersey 10（SIL Open Font License 1.1）', 'Fonts: DotGothic16, Jersey 10 (SIL Open Font License 1.1)'),
  t('本作は、MCH デザインガイドラインに従った非公式の二次創作です（非営利）。', 'This is an unofficial, non-commercial fan work made under the MCH design guideline.'),
];

/** 最初の絵（無ければ作る。開発の入口・見本帳から呼んだとき） */
function splashOf(v: TitleView): HTMLElement {
  if (v.splash?.isConnected) return v.splash;
  const sp = el('div', { id: 'isl-splash' }, el('img.sp-logo', { src: 'island/story/logo@2x.png', width: 240, height: 64, alt: 'My Crypto Successor' }));
  document.body.append(sp);
  return sp;
}

/** 最初の絵を外す（題の画面を出さないとき）。地図と帯がそろってから 1 回のフェードで */
function dropSplash(sp: HTMLElement | null) {
  if (!sp) return;
  if (isCalm() || !sp.animate) return sp.remove();
  sp.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SPLASH_OUT_MS, easing: 'steps(4)' }).finished.then(
    () => sp.remove(),
    () => sp.remove(),
  );
}

export function openTitleUx(v: TitleView): TitleHandle {
  if (v.skip) {
    dropSplash(v.splash);
    v.play();
    return { close: () => undefined };
  }
  const sp = splashOf(v);
  sp.querySelector('.sp-bar')?.remove();
  sp.removeAttribute('aria-busy');
  sp.classList.add('ux-root', 'uxo-title');
  sp.setAttribute('role', 'dialog');
  sp.setAttribute('aria-label', 'My Crypto Successor');
  document.body.classList.add('is-title');
  if (!isCalm()) sp.classList.add('is-in');
  const sceneOff = uxScene('title');
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    sceneOff();
    document.body.classList.remove('is-title');
    sp.remove();
  };
  /** 幕を走らせて、閉じきったところで題の画面を外して始める */
  const go = (b: HTMLElement, then: () => void) => {
    if (closed) return;
    const r = b.getBoundingClientRect();
    void wipe({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, () => {
      close();
      then();
    });
  };

  const tag = el('p.uxo-tag', t('偉人たちと会社を育てる。最後に経営を託されるのは、あなた。', 'Grow a company with great figures of history. In the end, the one entrusted with it is you.'));
  const keys = el('div.uxo-keys');
  const mainKey = () => {
    keys.replaceChildren();
    if (v.cont) {
      const k = uxKey(el('span.uxo-cont', el('b', t('つづきから', 'Continue')), el('small', contLine(v.cont))), (b) => go(b, v.play), { kind: 'main', big: true, strong: true, cls: 'uxo-main', attrs: { 'data-title': 'continue' } });
      const again = uxKey(t('はじめから', 'New game'), () => ask(), { kind: 'weak', cls: 'uxo-again', attrs: { 'data-title': 'new' } });
      keys.append(k, again);
      return k;
    }
    const k = uxKey(t('はじめる', 'Start'), (b) => go(b, v.play), { kind: 'main', big: true, strong: true, cls: 'uxo-main', attrs: { 'data-title': 'start' } });
    keys.append(k);
    return k;
  };
  /** ［はじめから］の確かめ（危ない操作の見た目。押し間違えても消えない） */
  const ask = () => {
    keys.replaceChildren(
      uxPlate(
        'uxo-ask',
        el('p', t('いまの会社は消えて、最初からになります。よろしいですか？', 'Your current company will be erased and a new game will start. Are you sure?')),
        el(
          'div.uxo-ask-keys',
          uxKey(t('やめる', 'Cancel'), () => mainKey().focus(), { attrs: { 'data-title': 'cancel' } }),
          uxKey(t('はじめから', 'Start over'), (b) => go(b, v.restart), { kind: 'danger', attrs: { 'data-title': 'restart' } }),
        ),
      ),
    );
  };

  // いちばん下：言語・音・クレジット・版
  const vol = uxVol();
  const sound = uxToggle({ label: t('音', 'Sound'), value: !vol.mute, onChange: (on) => uxSetVol({ mute: !on }) });
  const credit = el('div.uxo-credit', { hidden: true });
  credit.append(
    uxPlate(
      'uxo-credit-box',
      el('h2', t('クレジット', 'Credits')),
      el('ul', creditLines().map((x) => el('li', x))),
      uxKey(t('閉じる', 'Close'), () => (credit.hidden = true), { attrs: { 'data-title': 'credit-close' } }),
    ),
  );
  const foot = el(
    'div.uxo-foot',
    // 言語のキーは、切り替えた先の言葉で書く
    uxKey(isEn ? '日本語' : 'English', () => setLang(isEn ? 'ja' : 'en'), { kind: 'weak', attrs: { lang: isEn ? 'ja' : 'en', 'data-title': 'lang' } }), // i18n-ja
    el('span.uxo-snd', el('span', t('音', 'Sound')), sound.el),
    uxKey(t('クレジット', 'Credits'), () => (credit.hidden = false), { kind: 'weak', attrs: { 'data-title': 'credit' } }),
    el('span.uxo-ver', `v${v.version}`),
  );
  sp.append(tag, keys, foot, credit);
  const k = mainKey();
  // キーボード：Enter で主役のキー
  try {
    k.focus({ preventScroll: true });
  } catch {
    // 古いブラウザ
  }
  return { close };
}
