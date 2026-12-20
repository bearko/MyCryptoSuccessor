/**
 * 段 UIX4r：建築の札（p1/main.ts の openBuildSheet。器は今の札・押した先・チュートリアルの目印は今のまま）。
 * 種類はキーの列（開いている種類は沈んでランプ）・建物は板の札（建物の絵・名前・値段・工期と維持費・足りなければ「あと N G」の目盛り）。
 * 今の目印：建物 .isl-bcard（is-guide・is-poor・is-off・is-secret）・並び .isl-bgrid。押す順も今と同じ（札を 1 回押す）。種類のキーは管制卓のキー（uxr-bcat・aria-pressed）。
 */
import { t } from '../../../i18n';
import type { BuildCardView, BuildCatView, BuildView } from './r-slots';
import { el } from '../dom';
import { press, uxKey, uxLamp } from '../parts';
import { uxpPrice } from '../sparts';
import { openInfo, uxInfo } from '../win';
import { isCalm } from '../prefs';
import { hIcon } from './h-kit';
import { rLine } from './sector';
import { edgeHint } from './hscroll';

/** 種類の絵（今の絵文字の代わり。土台・ほかの段の絵の流用：docs/ISLAND_ART_TODO.md） */
export const CAT_ICO: Record<string, string> = { base: 'office', shop: 'shop', logi: 'box', food: 'cup', fun: 'star', big: 'crane', relic: 'pillar' };
const lite = { color: '#f4ecd4', hi: '#fffdf3', lo: '#0b0d17', scale: 1 };
const ink = { color: '#1a1c2e', hi: '#1a1c2e', lo: '#8a7f5c', scale: 1 };
const amb = { color: '#ffb81f', hi: '#ffe394', lo: '#7a3f06', scale: 1 };

function catKey(c: BuildCatView): HTMLElement {
  const b = uxKey(
    el('span.uxr-bc-k', hIcon(c.open ? (CAT_ICO[c.id] ?? 'list') : 'lock', c.on ? ink : c.open ? lite : { ...lite, color: '#97a1cf' }), el('b', c.name), el('span.ux-num.uxr-bc-n', `${c.known}/${c.total}`), c.isNew ? hIcon('star4', amb) : null),
    () => c.pick(),
    { cls: `uxr-bcat${c.on ? ' is-on' : ''}${c.open ? '' : ' is-lock'}${c.isNew ? ' is-unlocking' : ''}`, attrs: { 'aria-pressed': String(c.on), 'data-cat': c.id } },
  );
  return b;
}

/** 束 R（R5a）：工期と維持費の字（「工期 5 日・維持費 1,200 G/月」）を表の行に */
export function specFacts(spec: string): [string, string][] {
  return spec
    .split(/[・·]\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      if (/^\d/.test(x)) return [t('工期', 'Build time'), x] as [string, string];
      const i = x.search(/\s/);
      return i > 0 ? ([x.slice(0, i), x.slice(i + 1).trim()] as [string, string]) : ([x, ''] as [string, string]);
    });
}

/** 束 R（R5a）：建物の説明の窓（説明の 1 文・値段と工期と維持費の表・「建てる」） */
function buildInfo(c: BuildCardView, money: number, card: HTMLElement) {
  if (c.secret) return uxInfo({ ico: 'lock', title: '???', lines: [c.hint], from: card });
  const facts: [string, string][] = [[t('値段', 'Cost'), c.cost], ...specFacts(c.spec)];
  if (c.err === 'money') facts.push([t('足りない', 'Short'), t(`あと ${Math.max(0, c.costN - money).toLocaleString('en-US')} G`, `${Math.max(0, c.costN - money).toLocaleString('en-US')} G short`)]);
  uxInfo({
    ico: c.img ? el('span.uxr-bi-pic', c.img.cloneNode(true) as HTMLElement) : null,
    title: c.name,
    lines: c.note ? [c.note] : [],
    facts,
    // 建てられないときも押せる（今と同じ：音とお知らせで理由を伝える）
    main: { label: t('建てる', 'Build'), ico: 'hammer', onPick: (i) => (i.drop(), c.pick()) },
    from: card,
  });
}

function buildCard(c: BuildCardView, money: number, i: number): HTMLElement {
  const off = !!c.err && c.err !== 'money';
  const poor = c.err === 'money';
  const card = el<HTMLButtonElement>(`button.isl-bcard.uxr-bcard${c.secret ? '.is-secret' : ''}${poor ? '.is-poor' : ''}${off ? '.is-off' : ''}${c.guide ? '.is-guide.ux-front' : ''}`, { type: 'button', 'data-build': c.id, style: `--d:${Math.min(i, 8) * 40}ms` });
  if (c.secret) {
    card.append(el('span.uxr-bcard-pic.is-q', hIcon('lock', { ...lite, color: '#4a5486', hi: '#97a1cf', lo: '#20253d', scale: 3 })), el('span.uxr-bcard-body', el('b.uxr-bcard-name', '???')));
  } else {
    // 束 R（R5a）：札は 絵・名前・値段 だけ（種類・工期・維持費・足りない額は説明の窓へ）
    const price = c.err === 'limit' ? el('span.ux-tape.ux-tape--good.uxr-bcard-done', hIcon('check', ink), el('b', c.cost)) : c.err === 'locked' ? rLine('lock', c.cost, 'dim') : uxpPrice(c.costN);
    card.append(el('span.uxr-bcard-pic', c.img ?? null), el('span.uxr-bcard-body', el('span.uxr-bcard-top', el('b.uxr-bcard-name', c.name), c.guide ? uxLamp('', true, !isCalm()) : null), el('span.uxr-bcard-cost', price)));
    if (poor) card.dataset.short = '1';
  }
  // 押した瞬間に沈む。手引きが光らせている札は今と同じ 1 回で建てる。ほかは説明の窓（「建てる」で今と同じ処理）
  press(card, () => {
    if (c.guide) return c.pick();
    const cur = openInfo();
    if (cur && cur.from === card) return cur.close();
    buildInfo(c, money, card);
  });
  return card;
}

export function buildUx(body: HTMLElement, v: BuildView) {
  body.classList.add('uxr-bd-body');
  const root = el('div.uxr-bd.ux-root');
  if (v.lotNote) root.append(rLine('pin', v.lotNote, 'gold'));
  const cats = el('div.uxr-bcats', { role: 'group', 'aria-label': t('建物の種類', 'Building types') }, v.cats.map(catKey));
  root.append(cats);
  // 束 Q（R4-05）：種類のキーが横に隠れているときの印（端のぼかしと矢印）
  edgeHint(cats);
  // せまい画面で 1 行に送るとき：開いている種類が見える所まで
  requestAnimationFrame(() => {
    const on = cats.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (on && cats.scrollWidth > cats.clientWidth) cats.scrollLeft = Math.max(0, on.offsetLeft - cats.offsetLeft - 8);
  });
  if (v.emptyNote) root.append(rLine('lock', v.emptyNote, 'dim'));
  root.append(el('div.isl-bgrid.uxr-bgrid', v.cards.map((c, i) => buildCard(c, v.money, i))));
  body.append(root);
}
