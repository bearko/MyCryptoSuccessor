/**
 * 束 Q（W3A・R1-15）：「前の町の型で開業」の 1 枚（docs/ISLAND_UIX.md「画面：前の町の型で開業」）。
 * 2 つ目からの町に着いたとき（到着の案内と名札のあと）。自分で決めるのは 3 つだけ：
 *   ① 工房の置き場所 ② 1 軒目のお店の置き場所（どちらも道に面した所だけを 3 つ。押すと地図がその場所へ寄って光る・見込みを添える）
 *   ③ この町の売れ筋から主力を 1 つ（上に町の個性：特産・まだ誰も売っていない品・いちばん強い他社）
 * 下に、型から決めた残りの手（作業台・職人と作る物・素材・調達・運搬・店員・棚）と、確かめの札と同じ「費用の合計・毎月・払ったあとの資金」。
 * 払えない手は「あとで」の一覧（払えるようになったら打つ）。弱いキー「自分で一から」で、今までの流れ（建築の画面）へ。
 * 器は選ぶ引き出し（開いているあいだ時間は止まる）。中身は本体（p1/templateui.ts）が作って渡す（ここは本体を読まない）。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxKey } from '../parts';
import { uxpCard, uxpDrawer, uxpRow, uxpSelect } from '../sparts';
import { bIcon } from './b-icons';
import { bHead, dim, whyLine } from './b-kit';
import './template.css';
import type { Ctx } from '../../p1/screens';

export interface TplSpotView {
  label: string;
  /** 見込みの 1 行（「見込み客 9 軒」「町の真ん中」） */
  est: string;
}
export interface TplMainView {
  name: string;
  /** なぜ（「まだ誰も売っていない」「需要が高い」） */
  why: string;
  pic: HTMLElement;
}
export interface TplPlanView {
  rows: { text: string; cost: string | null }[];
  total: string;
  monthly: string;
  after: string;
  later: string[];
  /** 押せるか（建てる 2 つも払えないときは false） */
  ok: boolean;
}
export interface TplView {
  from: string;
  town: { tag: string; cheap: string; gap: string; top: string };
  ws: TplSpotView[];
  shop: TplSpotView[];
  mains: TplMainView[];
  /** 選び直したときの中身（k：工房・お店・主力の番号） */
  plan: (k: [number, number, number]) => TplPlanView;
  /** 選んだ場所を地図で見せる（kind：工房／お店・k：番号。null で消す） */
  look: (kind: 'ws' | 'shop' | null, k: number) => void;
  decide: (k: [number, number, number]) => void;
  self: () => void;
}

export function openTemplateUx(ctx: Ctx, v: TplView) {
  const k: [number, number, number] = [0, 0, 0];
  let done = false;
  const selfKey = uxKey(el('b', t('自分で一から', 'Start from scratch')), () => {
    done = true;
    d.drop();
    v.look(null, 0);
    v.self();
  }, { cls: 'uxb-tpl-self', attrs: { 'data-tpl': 'self' } });
  const d = uxpDrawer({
    root: ctx.root,
    title: t('前の町の型で開業', 'Open with the last town’s setup'),
    note: t(`${v.from}の形で、工房・お店・人と作る物までまとめて。決めるのは 3 つだけ`, `Workshop, shop, people and products all at once in ${v.from}’s shape. You decide just 3 things`),
    ico: 'hammer',
    cls: 'uxb-tpl',
    decide: { label: '', onDecide: () => decide() },
    side: selfKey,
    onClose: () => {
      if (!done) v.look(null, 0);
    },
  });
  const host = el('div.uxb.ux-root.uxb-tpl-host');
  d.body.append(host);

  // ---- この町の個性
  const town = el('div.uxb-tpl-town', { 'data-tpl': 'town' }, el('b.uxb-tpl-tag', v.town.tag), v.town.cheap ? uxpRow(t('特産（安い素材）', 'Local (cheap) materials'), v.town.cheap, { ico: 'box' }) : null, v.town.gap ? uxpRow(t('まだ誰も売っていない', 'No one sells yet'), v.town.gap, { ico: 'star', tone: 'good' }) : null, v.town.top ? uxpRow(t('いちばん強い他社', 'Strongest rival'), v.town.top, { ico: 'warn', tone: 'amber' }) : null);
  host.append(bHead(t('この町の個性', 'This town'), { ico: 'pin' }), town);

  // ---- 選ぶ 3 つ
  const lists: HTMLElement[][] = [[], [], []];
  const choose = (kind: 0 | 1 | 2, i: number) => {
    k[kind] = i;
    lists[kind].forEach((x, j) => uxpSelect(x, j === i, j === i));
    if (kind < 2) v.look(kind === 0 ? 'ws' : 'shop', i);
    paint();
  };
  const group = (no: string, title: string, kind: 0 | 1 | 2, cards: HTMLElement[]) => {
    lists[kind] = cards;
    host.append(bHead(`${no} ${title}`, { ico: kind === 2 ? 'star' : 'pin' }), el('div.uxp-list.uxb-tpl-list', { 'data-tpl': ['ws', 'shop', 'main'][kind] }, cards));
  };
  const spotCard = (kind: 0 | 1, x: TplSpotView, i: number, ico: string) => uxpCard({ pic: el('span.uxb-tpl-pic', bIcon(ico, { scale: 2 })), name: x.label, desc: el('span', x.est), selected: i === 0, onTap: () => choose(kind, i), cls: 'uxb-tpl-card', attrs: { 'data-k': String(i) } });
  group('①', t('工房の置き場所', 'Workshop spot'), 0, v.ws.map((x, i) => spotCard(0, x, i, 'hammer')));
  group('②', t('1 軒目のお店の置き場所', 'First shop spot'), 1, v.shop.map((x, i) => spotCard(1, x, i, 'shop')));
  host.append(dim(t('押すと、地図がその場所へ寄って光ります。道に面した所だけを出しています。', 'Tap to see the spot glow on the map. Only road-facing spots are listed.')));
  group('③', t('主力（この町の売れ筋から 1 つ）', 'Main product (one of this town’s best sellers)'), 2, v.mains.map((x, i) => uxpCard({ pic: el('span.uxb-tpl-pic', x.pic), name: x.name, desc: el('span', x.why), selected: i === 0, onTap: () => choose(2, i), cls: 'uxb-tpl-card', attrs: { 'data-k': String(i) } })));

  // ---- 型から決める残りと、費用
  const detail = el('div.uxb-tpl-detail');
  host.append(detail);
  function paint() {
    const p = v.plan(k);
    const rows = el('div.uxb-mv-rows');
    for (const r of p.rows) rows.append(el('div.uxb-mv-row', bIcon('next', { scale: 1, color: '#97a1cf' }), el('span.uxb-mv-row-t', r.text), r.cost ? el('span.uxb-mv-row-c', r.cost) : null));
    const info = el('div.uxb-mv-info', uxpRow(t('費用の合計', 'Total cost'), p.total, { ico: 'coin', tone: 'amber' }), uxpRow(t('毎月かかる', 'Each month'), p.monthly, { ico: 'coin', tone: 'amber' }), uxpRow(t('払ったあとの資金', 'Funds after'), p.after, { tone: 'dim' }));
    const kids: Node[] = [bHead(t('型から決めること（まとめて実行）', 'From the template (done together)'), { ico: 'next' }), rows, info];
    if (p.later.length) {
      kids.push(whyLine(t('払えない手は「あとで」：払えるようになったら、順に打ちます', 'Unaffordable moves wait: they run once you can pay'), 'info'));
      const later = el('div.uxb-mv-rows.uxb-tpl-later', { 'data-tpl': 'later' });
      for (const x of p.later) later.append(el('div.uxb-mv-row.is-warn', bIcon('warn', { scale: 1 }), el('span.uxb-mv-row-t', x)));
      kids.push(later);
    }
    detail.replaceChildren(...kids);
    d.setDecide({ label: t(`型で開業する（${p.total}）`, `Open with this setup (${p.total})`), name: null, on: p.ok, kind: 'main' });
  }
  function decide() {
    done = true;
    d.drop();
    v.decide(k);
  }
  paint();
  v.look('ws', 0);
  return d;
}
