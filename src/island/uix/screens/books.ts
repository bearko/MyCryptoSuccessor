/**
 * 段 UIX3k：決算書（四半期の P/L・B/S。方向 C「管制卓」。docs/ISLAND_UIX.md「画面：決算書」）。
 * 出す中身・計算は今の画面と同じ（p1/uxk.ts の booksView）。
 * 束 R（R6a）：窓の階層に作り直した（docs/ISLAND_UIX.md「窓の階層」）。
 * - 1 段目（一覧）：四半期を送るキー・要点 1 つ（利益率）・行（売上高・費用・当期の利益・資産・経理の助言）。行は 絵・名前・数字 1 つ
 * - 2 段目（行を押す＝説明の窓）：売上高＝四半期ごとの縦の棒／費用＝中身の表（原価・販管費・投資・法人税）／当期の利益＝差し引きの表と四半期ごとの縦の棒／
 *   資産＝中身の表／助言＝経理からの文。売上高・費用・資産の窓の弱いキー「明細」＝P/L・B/S の全部の行（長い説明の窓）
 * 器は今の札（open()。keep：四半期を替えても札は作り直さず、行を打ち直す）。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxKey, uxLamp } from '../parts';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import { uxpBars, uxpNum, uxpPrint, uxpRow, uxpShort, type BarDef } from '../sparts';
import { openInfo, uxHelp, uxInfo, uxRow, uxRows, type UxInfo } from '../win';
import { K } from './k-deps';
import { kIcon, noEmoji } from './k-icons';
import './k-screens.css';
import type { BookRow, BooksView } from '../../p1/uxk';
import type { Ctx } from '../../p1/screens';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）
/** P/L の差し引きを縦の棒に：はじめ（売上高）・足す・引く（斜線）・途中の合計。最後の当期の利益は琥珀（束 R・R6a で画面からは外した。棒の決まりのテストのため残す） */
export function fallBars(fall: BooksView['fall']): BarDef[] {
  return fall.map((x, i) => {
    const last = i === fall.length - 1;
    const v = x.kind === 'total' || x.kind === 'start' ? x.to : x.v;
    const kind: BarDef['kind'] = last ? 'main' : x.kind === 'down' ? 'bad' : x.kind === 'up' ? 'good' : '';
    const text = x.kind === 'up' ? `+${uxpShort(x.v)}` : x.kind === 'down' ? `−${uxpShort(-x.v)}` : uxpShort(v);
    return { label: x.name, value: v, kind, text };
  });
}
/** 行の金額（今の画面と同じ money()。引くものは赤と「-」：色だけにしない） */
export const rowTone = (r: Pick<BookRow, 'v'>) => (r.v < 0 ? ('bad' as const) : ('' as const));
/** 1 段目の 3 つの数：費用＝原価＋販管費＋投資・特別＋法人税。当期の利益＝売上高 − 費用 ＋ 営業外の収入（pl() と一致） */
export function bookSum(p: BooksView['p']): { sales: number; cost: number; nonop: number; net: number; margin: number | null } {
  const cost = p.cogs + p.sga + p.special + p.tax;
  return { sales: p.sales, cost, nonop: p.nonop, net: p.net, margin: p.sales > 0 ? Math.round((p.net / p.sales) * 100) : null };
}

// ---------------------------------------------------------------- 画面
/** 選んでいる四半期（今の画面と同じく、札を閉じても覚えている） */
let qSel: number | null = null;
const lite = { color: '#f4ecd4', hi: '#fffdf3', lo: '#0b0d17', scale: 2 };
/** 四半期の名前（短く） */
const qName = (q: number) => t(`第 ${q} 四半期`, `Q${q}`);

/** 決算書を開く（p1/landui.ts の openBooks から） */
export function openBooksUx(ctx: Ctx) {
  K.open(ctx, t('決算書', 'Financial statements'), (body) => render(ctx, body), undefined, true);
}

const built = new WeakMap<HTMLElement, { draw: (anim: boolean) => void }>();
function render(ctx: Ctx, body: HTMLElement) {
  const cur = built.get(body);
  if (cur) return cur.draw(false);
  const root = el('div.uxk-bk.uxk-calm');
  // 四半期を送る（前・後ろのキーと、いまの四半期の名前）
  const chips = el('div.uxk-bk-chips', { role: 'group', 'aria-label': t('四半期を選ぶ', 'Pick a quarter') });
  const head = el('div.uxk-bk-head');
  const page = el('div.uxk-bk-page');
  root.append(chips, head, page);
  body.append(root);
  let shownQ: number | null = null;

  function draw(anim: boolean) {
    if (!root.isConnected) return;
    const v = K.booksView(ctx.s(), qSel);
    qSel = v.q;
    const turned = shownQ != null && shownQ !== v.q;
    const first = shownQ == null;
    shownQ = v.q;
    const motion = anim && !isCalm();
    const sum = bookSum(v.p);

    // ---- 四半期を送る（うしろの 8 つ）
    const at = v.chips.findIndex((c) => c.q === v.q);
    const go = (d: number) => {
      const c = v.chips[at + d];
      if (!c) return;
      qSel = c.q;
      uxSfx('page', { step: 5 });
      draw(true);
    };
    const step = (d: number, ico: string, label: string) =>
      uxKey('', () => go(d), { ico, kind: 'weak', disabled: !v.chips[at + d], cls: 'uxk-bk-q', attrs: { 'aria-label': label, 'data-ux-quiet': '' } });
    chips.replaceChildren(
      step(-1, 'left', t('前の四半期', 'Previous quarter')),
      el('span.uxk-bk-chip', { 'aria-live': 'polite' }, uxLamp(v.done ? 'good' : '', true, !v.done), el('b', qName(v.q)), v.done ? null : el('span', t('途中', 'so far'))),
      step(1, 'next', t('次の四半期', 'Next quarter')),
    );
    // ---- 要点 1 つ：利益率
    head.replaceChildren(
      el('span.uxk-bk-k', t('利益率', 'Margin')),
      sum.margin == null ? el('b.ux-num', '—') : uxpNum(`${sum.margin}%`, `uxk-bk-big${sum.margin < 0 ? ' is-bad' : ''}`),
      uxHelp(t('決算書', 'Statements'), [
        t('会社全体の決算書（簡易版）。', 'Company-wide statements (simplified).'),
        t('会社の月は 30 日ごとに締め、3 か月で 1 四半期。', 'Months close every 30 days; 3 months make a quarter.'),
        t('ほかのセクターの利益は「営業外の収入」に入る。', 'Profit from managed sectors counts as other income.'),
      ]),
    );

    // ---- 行（絵・名前・数字 1 つ）
    const money = (n: number) => `${uxpShort(n)} G`;
    const info = (row: HTMLElement, o: Omit<Parameters<typeof uxInfo>[0], 'from'>) => uxInfo({ cls: 'is-tall', ...o, from: row });
    const graph = (bars: BarDef[], n: number, label: string) => {
      const b = uxpBars(bars, { height: 132, cls: 'uxk-bk-trend', auto: true });
      b.el.style.minWidth = `${n * 64}px`;
      b.el.setAttribute('aria-label', label);
      const g = el('div.uxk-bk-graph', b.el);
      requestAnimationFrame(() => (g.scrollLeft = g.scrollWidth));
      return g;
    };
    // 明細（長い説明の窓）：P/L・B/S の全部の行を 1 行 1 項目・数字は右寄せ。0 の内訳の行は出さない
    const detail = (row: HTMLElement | null, title: string, lines: BookRow[]) => {
      const w = uxInfo({ from: row, ico: 'sheet', title, long: true, cls: 'uxk-bk-detail is-tall' });
      w.body.append(el('div.uxk-bk-rows', lines.filter((r) => r.cls !== 'is-sub' || Math.round(r.v) !== 0).map((r) => {
        const x = uxpRow(r.k.replace(/^　/, ''), K.money(r.v), { tone: rowTone(r) });
        x.classList.add('uxk-bk-row', r.cls);
        return x;
      })));
    };
    const plSide = { label: t('明細', 'Details'), onPick: (w: UxInfo) => detail(w.from, t('明細（P/L）', 'Details (P/L)'), v.pl) };
    const lab = (x: BooksView['trend'][number]) => (x.done ? `Q${x.q}` : t(`Q${x.q} 途中`, `Q${x.q}…`));
    const rows: HTMLElement[] = [];
    // 売上高 → 四半期ごとの売上高
    rows.push(
      uxRow({
        ico: kIcon('chart', lite),
        name: t('売上高', 'Sales'),
        value: money(sum.sales),
        attrs: { 'data-bk': 'sales' },
        onPick: (row) => {
          const w = info(row, { ico: 'chart', title: t('売上高', 'Sales'), side: plSide, facts: [[t('売上高', 'Sales'), K.money(v.p.sales)], [t('売上総利益', 'Gross profit'), K.money(v.p.gross)]] });
          if (v.trend.length >= 2) w.body.append(graph(v.trend.map((x) => ({ label: lab(x), value: x.sales, kind: x.q === v.q ? 'main' : x.done ? '' : 'dash' })), v.trend.length, t('四半期ごとの売上高', 'Sales by quarter')));
        },
      }),
    );
    // 費用 → 中身（原価・販管費・投資と特別・法人税）。今の目印：cost-rank（費用の表）・tax-line（法人税の行）
    const top = v.costs[0];
    rows.push(
      uxRow({
        ico: kIcon('receipt', lite),
        name: t('費用', 'Costs'),
        value: money(sum.cost),
        attrs: { 'data-bk': 'cost' },
        onPick: (row) => {
          const facts: [string, string][] = [
            [t('原価（素材）', 'Cost of goods'), K.money(v.p.cogs)],
            [t('販管費', 'SG&A'), K.money(v.p.sga)],
            [t('投資・特別', 'Investment & special'), K.money(v.p.special)],
          ];
          if (v.tax) facts.push([t('法人税', 'Corporate tax'), K.money(v.tax.v)]);
          const w = info(row, {
            ico: 'receipt',
            title: t('費用', 'Costs'),
            side: plSide,
            lines: top && v.p.l.sales > 0 ? [t(`いちばん重いのは${top.name.replace(/（.*?）/g, '')}（売上の ${Math.round(top.share * 100)}%）`, `Heaviest: ${top.name.replace(/ \(.*?\)/g, '')} (${Math.round(top.share * 100)}% of sales)`)] : [],
            facts,
          });
          const tbl = w.body.querySelector<HTMLElement>('.uxv-facts');
          if (tbl) tbl.dataset.focus = 'cost-rank';
          const tx = v.tax ? (tbl?.lastElementChild as HTMLElement | null) : null;
          if (tx) tx.dataset.focus = 'tax-line';
        },
      }),
    );
    // 当期の利益 → 差し引き（売上高 − 費用 ＋ 営業外の収入）と縦の棒
    rows.push(
      uxRow({
        ico: kIcon('bars', lite),
        name: t('当期の利益', 'Net profit'),
        value: money(sum.net),
        lamp: sum.net < 0 ? { kind: 'bad', text: t('赤字', 'Loss') } : null,
        attrs: { 'data-bk': 'net' },
        onPick: (row) => {
          const w = info(row, {
            ico: 'bars',
            title: t('当期の利益', 'Net profit'),
            facts: [
              [t('売上高', 'Sales'), K.money(sum.sales)],
              [t('費用', 'Costs'), K.money(-sum.cost)],
              [t('営業外の収入', 'Other income'), K.money(sum.nonop)],
              [t('当期の利益', 'Net profit'), K.money(sum.net)],
            ],
          });
          if (v.trend.length >= 2) w.body.append(graph(v.trend.map((x) => ({ label: lab(x), value: x.net, kind: x.q === v.q ? 'main' : x.done ? 'good' : 'dash' })), v.trend.length, t('四半期ごとの当期の利益', 'Net profit by quarter')));
        },
      }),
    );
    // 資産 → 中身（B/S）
    const assets = v.bs[0].v;
    rows.push(
      uxRow({
        ico: kIcon('scales', lite),
        name: t('資産', 'Assets'),
        value: money(Math.max(0, assets)),
        attrs: { 'data-bk': 'assets' },
        onPick: (row) => {
          info(row, {
            ico: 'scales',
            title: t('資産', 'Assets'),
            side: { label: t('明細', 'Details'), onPick: (w) => detail(w.from, t('明細（B/S）', 'Details (B/S)'), v.bs) },
            lines: [t('借入はまだ無い。', 'No loans yet.')],
            facts: [...v.parts.map((x) => [x.name, K.money(x.v)] as [string, string]), [t('資産の合計', 'Total assets'), K.money(assets)]],
          });
        },
      }),
    );
    // 経理からの助言（今の目印：advice）
    if (v.advice.length) {
      const adv = uxRow({
        ico: kIcon('bulb', lite),
        name: t('経理の助言', 'Accounting tips'),
        value: v.advice.length,
        attrs: { 'data-bk': 'advice' },
        onPick: (row) => info(row, { ico: 'bulb', title: t('経理の助言', 'Accounting tips'), lines: v.advice.map(noEmoji), long: true }),
      });
      adv.dataset.focus = 'advice';
      rows.push(adv);
    }
    const plLines = rows;
    page.replaceChildren(uxRows(rows, { cls: 'uxk-bk-lines' }));
    // 描き直しで行を作り直したとき、開いている説明の窓の行を新しい行へ
    const op = openInfo();
    if (op && op.from && !op.from.isConnected) op.setFrom(page.querySelector<HTMLElement>(`[data-bk="${op.from.dataset.bk}"]`));
    // ---- 動き：開いたとき・四半期を替えたとき：紙が送られ、行が上から打たれる。描き直し（日ごと・押したあと）は、すぐ出す
    if (motion) {
      if (turned) page.animate?.([{ transform: 'translate3d(0, 24px, 0)', opacity: 0.2 }, { transform: 'translate3d(0, 0, 0)', opacity: 1 }], { duration: 260, easing: 'steps(5, end)' });
      uxpPrint(plLines, { gap: 50, sound: first || turned });
    } else uxpPrint(plLines).finish();
  }
  built.set(body, { draw });
  draw(true);
}
