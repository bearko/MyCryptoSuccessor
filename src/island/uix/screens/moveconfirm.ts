/**
 * 束 Q（W1A）：実行の前の確かめ 1 枚（docs/ISLAND_UIX.md「画面：確かめの 1 枚」）。
 * SCM の「いちばんの案」・月次報告の「自分で改善する」・地図の印のうち、お金を使う手・作る物を替える手で共通に使う（入口は p1/scm.ts の openMove）。
 * 束 R（R3）：窓の階層の 3 段目（確かめの窓）の形に。出すのは「何が変わるか」と額だけ。
 * - 上：選んである手の名前・変わること（3 行まで。止まる商品の行を先に）・効き目と費用（いま払う・毎月・残る資金）
 * - 「ほかの手 N」の行：押すと、同じねらいの別の道・ほかの手の札が開く（押すと上の中身が替わる）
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
import { whyLine } from './b-kit';
import { uxRow } from '../win';
import './moveconfirm.css';
import type { Move } from '../../p1/planmoves';
import type { Ctx } from '../../p1/screens';

/** 手の絵（どの段の手か） */
const ICO: Record<Move['stage'], string> = { buy: 'box', craft: 'hammer', haul: 'truck', sell: 'shop', goal: 'flag' };
/** 変わることの行は 3 行まで（止まる商品の行を先に） */
export const CHANGE_ROWS_MAX = 3;
/** 変わることの行の並べ方：止まる行（warn）を先に、3 行まで。残りの数も返す */
export function changeRows<T extends { warn?: boolean }>(ch: readonly T[], max = CHANGE_ROWS_MAX): { rows: T[]; more: number } {
  const ord = [...ch.filter((c) => c.warn), ...ch.filter((c) => !c.warn)];
  return { rows: ord.slice(0, max), more: Math.max(0, ord.length - max) };
}
/**
 * 題と同じことを言うだけの行は出さない：変わることが 1 行だけで、止まる行でもなく、額が「いま払う」と同じなら、題と額の行で足りる
 * （例：題「南の荒れ地の発掘許可を申請する」＋行「南の荒れ地の発掘許可を申請する 2,000 G」）
 */
export function plainOnly<T extends { warn?: boolean; cost?: string }>(rows: readonly T[], pay: string): boolean {
  return rows.length === 1 && !rows[0].warn && (!rows[0].cost || rows[0].cost === pay);
}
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
    title: t('この案', 'This plan'),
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
  // ---- 選んだ手の中身（変わること・効き目と費用）を先に。見くらべる手（別の道・ほかの手）は「ほかの手」の行から開く
  const detail = el('div.uxb-mv-detail');
  host.append(detail);
  if (moves.length > 1) {
    list.hidden = true;
    const more: HTMLElement = uxRow({
      ico: 'list',
      name: t('ほかの手', 'Other moves'),
      value: moves.length - 1,
      cls: 'uxb-mv-more',
      attrs: { 'data-mv': 'more', 'aria-expanded': 'false' },
      onPick: () => {
        list.hidden = !list.hidden;
        more.classList.toggle('is-sel', !list.hidden);
        more.setAttribute('aria-expanded', String(!list.hidden));
        uxSfx(list.hidden ? 'close' : 'open');
        if (!list.hidden) list.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      },
    });
    host.append(more, list);
  }

  function paint() {
    const m = sel;
    const kids: (Node | null)[] = [];
    const ch = changeRows(B.moveChanges(s, m));
    kids.push(el('b.uxb-mv-title', { 'data-title': m.id }, m.title));
    if (ch.rows.length && !(ch.more === 0 && plainOnly(ch.rows, B.costText(m)))) {
      const rows = el('div.uxb-mv-rows');
      for (const c of ch.rows) rows.append(el(`div.uxb-mv-row${c.warn ? '.is-warn' : ''}`, { 'data-warn': c.warn ? '1' : '0' }, c.warn ? bIcon('warn', { scale: 1 }) : bIcon('next', { scale: 1, color: '#97a1cf' }), el('span.uxb-mv-row-t', c.text), c.cost ? el('span.uxb-mv-row-c', c.cost) : null));
      if (ch.more) rows.append(el('div.uxb-mv-row.is-more', el('span'), el('span.uxb-mv-row-t', t(`ほか ${ch.more} 件`, `${ch.more} more`)), null));
      kids.push(rows);
    }
    // 効き目・費用（いま払う・毎月・残る資金）
    const info = el('div.uxb-mv-info');
    if (m.units > 0) info.append(uxpRow(t('効果', 'Effect'), t(`+${Math.round(m.units)} 個／月`, `+${Math.round(m.units)} / mo`), { ico: 'up', tone: 'good' }));
    info.append(uxpRow(t('いま払う', 'Pay now'), B.costText(m), { ico: 'coin', tone: m.cost.money > 0 || m.cost.rp > 0 ? 'amber' : 'dim' }));
    if (m.cost.monthly > 0) info.append(uxpRow(t('毎月', 'Monthly'), `${B.fmt(m.cost.monthly)} G`, { ico: 'coin', tone: 'amber' }));
    if (m.cost.money > 0 && !m.block) info.append(uxpRow(t('残る資金', 'Funds left'), `${B.fmt(Math.round(s.money - m.cost.money))} G`, { tone: m.thin ? 'bad' : 'dim', note: m.thin ? t('ひと月の費用を下回ります', 'Below one month of costs') : undefined /* 束 Q（W3H）：p1/safepay.ts の thinNote と同じ言い方（tests/island-q-w3h.test.ts が見張る） */ }));
    kids.push(info);
    for (const x of m.trade) kids.push(whyLine(x, 'info'));
    // 実行できない：理由と「あと N」
    if (m.block) {
      const w = whyLine(m.block, 'warn');
      w.classList.add('is-bad');
      kids.push(w);
      if (m.cost.money > s.money) kids.push(uxpGap(s.money, m.cost.money).el);
      else if (m.cost.rp > (s.rp ?? 0)) kids.push(uxpGap(s.rp ?? 0, m.cost.rp, { unit: 'RP', hint: t('発掘で貯まる', 'Earned by digging') }).el);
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
