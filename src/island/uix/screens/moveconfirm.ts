/**
 * 束 Q（W1A）：実行の前の確かめ 1 枚（docs/ISLAND_UIX.md「画面：確かめの 1 枚」）。
 * SCM の「いちばんの案」・月次報告の「自分で改善する」・地図の印のうち、お金を使う手・作る物を替える手で共通に使う（入口は p1/scm.ts の openMove）。
 * - 上：見くらべる手（選んである手・同じねらいの別の道・ほかの手）。押すと下の中身が替わる
 * - 中：実行すると変わること（棚・作業台の切り替え・人の持ち場・素材の注文を全部。止まる商品は赤）と、効き目・費用・引き換え・払ったあとの資金
 * - 下：［やめる］と［この案を実行（N G）］（費用はキーの字に入れる）。実行できない手は、理由と、その画面へ行くキー
 * 器は選ぶ引き出し（uxpDrawer）。開いているあいだ時間は止まる（今の目印 .isl-picker）。決め方・文は本体（p1/planmoves.ts）から束（B）で受け取る
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxKey } from '../parts';
import { uxSfx } from '../sound';
import { uxpCard, uxpDrawer, uxpGap, uxpRow, uxpSelect } from '../sparts';
import { B } from './b-deps';
import { bIcon } from './b-icons';
import { bHead, dim, whyLine } from './b-kit';
import './moveconfirm.css';
import type { Move } from '../../p1/planmoves';
import type { Ctx } from '../../p1/screens';

/** 手の絵（どの段の手か） */
const ICO: Record<Move['stage'], string> = { buy: 'box', craft: 'hammer', haul: 'truck', sell: 'shop', goal: 'flag' };
/** 札の言葉：先頭＝選んである手／別の道（alts）／ほかの手 */
export const moveTag = (k: number, alts: number) => (k === 0 ? t('この案', 'This plan') : k <= alts ? t('別の道', 'Another way') : t('ほかの手', 'Other move'));
/** 実行のキーの字（費用を入れる）。実行できない手は、行き先 */
export function decideLabel(m: Move): string {
  if (!B.runnable(m)) return m.go?.k === 'build' ? (m.block ? t('建築の画面へ行く', 'Go to building') : t(`場所を選ぶ（${B.costText(m)}）`, `Pick the spot (${B.costText(m)})`)) : t('その画面へ行く', 'Go to that screen');
  return t(`この案を実行（${B.costText(m)}）`, `Do this (${B.costText(m)})`);
}

export function openMoveConfirmUx(ctx: Ctx, moves: Move[], hooks: { run: (m: Move) => void; go: (m: Move) => void }) {
  const s = ctx.s();
  const alts = moves[0]?.alts?.length ?? 0;
  let sel = moves[0];
  const cancel = uxKey(el('b', t('やめる', 'Cancel')), () => d.close(), { cls: 'uxb-mv-cancel', attrs: { 'data-mv': 'cancel' } });
  const d = uxpDrawer({
    root: ctx.root,
    title: t('この案を確かめる', 'Check this plan'),
    note: sel.why,
    ico: 'info',
    cls: 'uxb-mv',
    decide: { label: decideLabel(sel), onDecide: () => decide() },
    side: cancel,
  });
  const host = el('div.uxb.ux-root.uxb-mv-host');
  d.body.append(host);

  // ---- 見くらべる手（2 つ以上あるとき）
  const cards = new Map<Move, HTMLElement>();
  const list = el('div.uxp-list.uxb-mv-list');
  moves.forEach((m, k) => {
    const card = uxpCard({
      pic: el('span.uxb-mv-pic', bIcon(ICO[m.stage], { scale: 2 })),
      name: m.title,
      desc: el(`span.uxb-mv-sub${m.block ? '.is-short' : ''}`, B.moveSub(s, m)),
      badge: moveTag(k, alts),
      onTap: () => pick(m, true),
      selected: m === sel,
      cls: `uxb-mv-card${m.stops ? ' is-stops' : ''}`,
      attrs: { 'data-move': m.id, 'data-k': String(k) },
    });
    cards.set(m, card);
    list.append(card);
  });
  // ---- 選んだ手の中身（変わること・効き目と費用）を先に。見くらべる手（別の道・ほかの手）は、その下
  const detail = el('div.uxb-mv-detail');
  host.append(detail);
  if (moves.length > 1) host.append(bHead(t('ほかの手と見くらべる', 'Compare moves'), { ico: 'list' }), dim(t('押すと、上の中身がその手に替わります。', 'Tap one to see its details above.')), list);

  function paint() {
    const m = sel;
    d.note.replaceChildren(m.why);
    const kids: (Node | null)[] = [];
    const ch = B.moveChanges(s, m);
    kids.push(el('b.uxb-mv-title', { 'data-title': m.id }, m.title));
    kids.push(bHead(t('実行すると変わること', 'What changes'), { ico: 'next' }));
    if (ch.length) {
      const rows = el('div.uxb-mv-rows');
      for (const c of ch) rows.append(el(`div.uxb-mv-row${c.warn ? '.is-warn' : ''}`, { 'data-warn': c.warn ? '1' : '0' }, c.warn ? bIcon('warn', { scale: 1 }) : bIcon('next', { scale: 1, color: '#97a1cf' }), el('span.uxb-mv-row-t', c.text), c.cost ? el('span.uxb-mv-row-c', c.cost) : null));
      kids.push(rows);
    } else kids.push(dim(m.title));
    // 効き目・費用・引き換え
    kids.push(bHead(t('効き目と費用', 'Effect and cost'), { ico: 'up' }));
    const info = el('div.uxb-mv-info');
    if (m.units > 0) info.append(uxpRow(t('効き目', 'Effect'), t(`+${Math.round(m.units)} 個／月（${B.sizeWord(m.size)}）`, `+${Math.round(m.units)} / mo (${B.sizeWord(m.size)})`), { ico: 'up', tone: 'good' }));
    info.append(uxpRow(t('いま払う', 'Pay now'), B.costText(m), { ico: 'coin', tone: m.cost.money > 0 || m.cost.rp > 0 ? 'amber' : 'dim' }));
    if (m.cost.monthly > 0) info.append(uxpRow(t('毎月かかる', 'Each month'), `${B.fmt(m.cost.monthly)} G`, { ico: 'coin', tone: 'amber' }));
    if (m.cost.money > 0 && !m.block) info.append(uxpRow(t('払ったあとの資金', 'Funds after'), `${B.fmt(Math.round(s.money - m.cost.money))} G`, { tone: m.thin ? 'bad' : 'dim', note: m.thin ? t('ひと月の給料と維持費の半分を切ります', 'Under half a month of wages and upkeep') : undefined }));
    kids.push(info);
    for (const x of m.trade) kids.push(whyLine(x, 'info'));
    // 実行できない：理由と「あと N」
    if (m.block) {
      const w = whyLine(m.block, 'warn');
      w.classList.add('is-bad');
      kids.push(w);
      if (m.cost.money > s.money) kids.push(uxpGap(s.money, m.cost.money).el);
      else if (m.cost.rp > (s.rp ?? 0)) kids.push(uxpGap(s.rp ?? 0, m.cost.rp, { unit: 'RP', hint: t('発掘で貯まります', 'Earned by digging') }).el);
    }
    detail.replaceChildren(...kids.filter((x): x is Node => !!x));
    detail.dataset.move = m.id;
    const canGo = !!m.go;
    const blocked = !B.runnable(m);
    d.setDecide({ label: decideLabel(m), name: null, on: !blocked || canGo, kind: m.stops && !blocked ? 'danger' : 'main' });
  }
  function pick(m: Move, feel: boolean) {
    sel = m;
    for (const [x, c] of cards) uxpSelect(c, x === m, feel && x === m);
    paint();
    // 選び直したら、上の中身が見える所へ戻す
    if (feel) detail.scrollIntoView({ block: 'start', behavior: 'auto' });
  }
  function decide() {
    const m = sel;
    if (!B.runnable(m)) {
      if (!m.go) return void uxSfx('deny');
      d.drop();
      return hooks.go(m);
    }
    d.drop();
    hooks.run(m);
  }
  paint();
  return d;
}
