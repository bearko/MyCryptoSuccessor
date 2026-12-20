/**
 * 段 UIX3k：税と節税（経理）・疲れと職場の環境（総務）。方向 C「管制卓」。入のときだけ（docs/ISLAND_UIX.md「画面：税と節税・疲れと職場の環境」）。
 * 出す中身・計算・押す先は今の画面（p1/acctui.ts の openTax・taxReportCard・openGa・fatigueCard・masteryCard）と同じ。本体の関数は束（K）から使う。
 *
 * 税と節税
 * - いまの四半期：月のランプ（3 つ。いまの月まで点く）と「締めまで あと N 日」・数字の札（税の見込み・節税で減る税・税率）
 * - 見込みの表は紙に印字（今の「表で見る」の折りたたみを、はじめから出す）・税の見込みの差し引きは縦の棒（引くものは斜線・税のあとは琥珀）
 * - 「あと N G 設備に投資すると、税が N G 減る」：節税の枠（差し引ける額 ／ 上限）の計器と一言。上限まで使えたら「上限まで」の札が打たれる
 * - 前の四半期の税の報告（紙）・これまでの法人税（数字の札・四半期ごとの縦の棒 2 つ）・節税のしくみ（紙）・奥義の予告（錠の札）
 * - 下に貼りつく帯：「経理のパネル」（弱いキー）・「決算書を見る」（主のキー＝前の層）
 * 疲れと職場の環境
 * - 疲れの平均（数字の札と計器）・ヒーローごとのカード（顔・疲れの段の貼り札とランプ・計器・速さと士気・休ませるキー）
 *   休ませると「休憩中」の札が打たれる。疲れが大きく、休ませたほうがよい人のキーには赤いランプがまたたく
 * - 職場の環境：士気の目標（+2 ずつ。+12 まで）のランプの段・パネルと休憩所の行（取った・付いた＝緑のランプとチェック）
 * - 下に貼りつく帯：「設備投資」（弱いキー）・「総務のパネル」（主のキー）
 * 器は今の札（open()。keep：日ごとの描き直しは動きなしで値だけ合わせる。数字の札は前の値から回る）。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { later } from '../loop';
import { uxKey, uxLamp, uxMeter, uxTape } from '../parts';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import { uxpBars, uxpEmpty, uxpFace, uxpFoot, uxpHead, uxpNum, uxpPrint, uxpRow, uxpShort, uxpStamp, uxpStat, type Tone } from '../sparts';
import { openInfo, uxHelp, uxInfo, uxRow, uxRows } from '../win';
import { K } from './k-deps';
import { kIcon, noEmoji } from './k-icons';
import './k-screens.css';
import type { Ctx } from '../../p1/screens';
import type { P1State, Staff } from '../../p1/model';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）
export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const TIER_NAME: Record<string, string> = { C: 'Common', U: 'Uncommon', R: 'Rare', E: 'Epic', L: 'Legendary' };
export type DedKind = 'capex' | 'rnd' | 'env';
export const DED_KINDS: DedKind[] = ['capex', 'rnd', 'env'];
export const DED_NAME: Record<DedKind, () => string> = {
  capex: () => t('設備投資', 'Capex'),
  rnd: () => t('研究開発', 'R&D'),
  env: () => t('総務の環境', 'Workplace'),
};
export const DED_NOTE: Record<DedKind, () => string> = {
  capex: () => t('建てる・設備・お金パネル', 'buildings, upgrades, money panels'),
  rnd: () => t('研究への寄付・発掘許可・商品開発', 'donations, dig permits, product development'),
  env: () => t('総務のパネル・職人の休憩所', 'General Affairs panels, break room'),
};
/** 疲れの段の名前と、ランプ・計器の色（色だけにしない：段の名前と % を必ず添える） */
export type Band = 'fresh' | 'ok' | 'tired' | 'worn';
export const BAND_NAME: Record<Band, () => string> = {
  fresh: () => t('元気', 'Fresh'),
  ok: () => t('ふつう', 'OK'),
  tired: () => t('疲れている', 'Tired'),
  worn: () => t('くたくた', 'Worn out'),
};
export const BAND_LAMP: Record<Band, '' | 'good' | 'bad' | 'cyan'> = { fresh: 'good', ok: 'cyan', tired: '', worn: 'bad' };
export const BAND_TONE: Record<Band, Tone> = { fresh: 'good', ok: '', tired: 'amber', worn: 'bad' };
/** 節税の枠の計器（差し引ける額 ／ 上限。上限が 0 なら 0） */
export const dedRatio = (ded: number, cap: number) => (cap > 0 ? Math.max(0, Math.min(1, ded / cap)) : 0);
/** 士気の目標の段（総務のパネル 1 枚で +2、+12 まで＝6 段） */
export const MORALE_STEPS = 6;
export const moraleSteps = (got: number) => Math.min(MORALE_STEPS, got);
/** 休ませたほうがよい（今の画面の is-on と同じ：休んでいない・疲れが目安以上） */
export const restHot = (resting: boolean, f: number, show: number) => !resting && f >= show;

// ---------------------------------------------------------------- 共通
const ink = { color: '#1a1c2e', hi: '#1a1c2e', lo: '#8a7f5c', scale: 1 };
const lite = { color: '#f4ecd4', hi: '#fffdf3', lo: '#0b0d17', scale: 1 };
const lite2 = { ...lite, scale: 2 };
const sect = (title: string, ico: string, o: { kind?: 'amber' | 'dark'; note?: string; right?: HTMLElement | null } = {}) =>
  uxpHead([kIcon(ico, o.kind === 'dark' ? lite : ink), el('b', title)], { kind: o.kind ?? 'amber', note: o.note || undefined, right: o.right ?? undefined });
/** 奥義の予告：錠の札と、まだ使えない一覧（表示だけ。今の masteryCard と同じ中身） */
function mastery(lines: string[], cross?: string): HTMLElement {
  const all = cross ? [...lines, cross] : lines;
  return el(
    'section.uxk-sec.uxk-soon',
    sect(t('奥義と掛け合わせ（予告）', 'Masteries & cross panels (preview)'), 'lock', { kind: 'dark' }),
    el(
      'ul.uxk-soon-list',
      all.map((x) => el('li', uxLamp('', false), el('span', noEmoji(x)))),
    ),
  );
}
/** 紙の上の行（名前 …… 値。値は右そろえ） */
const paperRow = (k: string, v: string, cls: 'is-head' | 'is-sub' | 'is-sum' | 'is-total', tone: Tone = '') => {
  const r = uxpRow(k.replace(/^　/, ''), v, { tone });
  r.classList.add('uxk-bk-row', cls);
  return r;
};
/** 描き直しで動きを付けるか（開いたとき・押したあとだけ。日ごとの描き直しは動かさない） */
const built = new WeakMap<HTMLElement, { draw: (anim: boolean) => void }>();
function keepOpen(ctx: Ctx, title: string, make: (ctx: Ctx, body: HTMLElement) => (anim: boolean) => void) {
  K.open(
    ctx,
    title,
    (body) => {
      const cur = built.get(body);
      if (cur) return cur.draw(false);
      const draw = make(ctx, body);
      built.set(body, { draw });
      draw(true);
    },
    undefined,
    true,
  );
}

// ================================================================= 税と節税
export function openTaxUx(ctx: Ctx, hooks: { books?: () => void; skills?: () => void } = {}) {
  keepOpen(ctx, t('税と節税', 'Tax & savings'), (c, body) => taxScreen(c, body, hooks));
}

function taxScreen(ctx: Ctx, body: HTMLElement, hooks: { books?: () => void; skills?: () => void }) {
  const root = el('div.uxk-tx.uxk-calm');
  const page = el('div.uxk-tx-page');
  const kids: HTMLElement[] = [];
  if (hooks.skills) kids.push(uxKey(t('経理のパネル', 'Accounting panels'), () => hooks.skills!(), { kind: 'weak', ico: null, cls: 'uxk-tx-panels' }));
  if (hooks.books) kids.push(uxKey([kIcon('sheet', ink), el('b', t('決算書を見る', 'Open statements'))], () => hooks.books!(), { kind: 'main', ico: null, cls: 'uxk-tx-books' }));
  root.append(page);
  if (kids.length) root.append(uxpFoot(...kids));
  body.append(root);
  let capped: boolean | null = null;

  // 束 R（R6a）：1 段目＝いまの四半期・要点（税の見込み）・打てる手の行（設備投資・研究開発・総務の環境：減った税）・前の四半期・これまで・奥義の予告。
  // 2 段目（行を押す）＝その手のあと N G と減る税・表／前の四半期の表／これまでの表と縦の棒。節税のしくみは「？」
  return (anim: boolean) => {
    if (!root.isConnected) return;
    const s = ctx.s();
    const motion = anim && !isCalm();
    const A = K.acctOf(s);
    const p = K.taxPlan(s);
    const now = K.quarterNow(s);
    const prints: HTMLElement[][] = [];
    const out: HTMLElement[] = [];
    const short = (n: number) => `${uxpShort(n)} G`;
    const rate = K.taxRate(s);
    const info = (row: HTMLElement, o: Omit<Parameters<typeof uxInfo>[0], 'from'>) => uxInfo({ cls: 'is-tall', ...o, from: row });

    // ---- いまの四半期と要点（税の見込み）
    const months = el('span.uxk-tx-months', { role: 'img', 'aria-label': t(`${now.inQ} か月目／3`, `Month ${now.inQ} of 3`) }, [1, 2, 3].map((m) => uxLamp(m < now.inQ ? 'good' : '', m <= now.inQ, m === now.inQ)));
    const how = [
      t(`四半期の締めに、利益へ法人税。税率は会社の格で Uncommon ${pct(K.TAX.rate.U)}・Rare ${pct(K.TAX.rate.R)}・Epic ${pct(K.TAX.rate.E)}・Legendary ${pct(K.TAX.rate.L)}。`, `Each quarter, profit is taxed. Rate by company rank: Uncommon ${pct(K.TAX.rate.U)}, Rare ${pct(K.TAX.rate.R)}, Epic ${pct(K.TAX.rate.E)}, Legendary ${pct(K.TAX.rate.L)}.`),
      t(`Uncommon からの町は単価が ${pct(K.TAX.price.U - 1)}（Rare ${pct(K.TAX.price.R - 1)}）高い。節税しなくても困らない。`, `Uncommon+ towns have higher prices (+${pct(K.TAX.price.U - 1)}, Rare +${pct(K.TAX.price.R - 1)}), so you are fine without saving tax.`),
      t(`設備投資・研究開発・総務の環境の支出の一部を、税の前に利益から差し引く（上限は利益の ${pct(K.dedCap(s))}）。`, `Part of capex, R&D and workplace spending comes off profit before tax (cap ${pct(K.dedCap(s))} of profit).`),
      t('締めの前に払った分だけが入る。決算の 1 か月前にマインちゃんが知らせる。', 'Only spending before the close counts. You get a heads-up a month before.'),
    ];
    const stamp = uxpStamp(t('上限まで', 'At the cap'), { kind: 'good' });
    const head = el('section.uxk-sec.uxk-tx-head', { 'data-focus': 'tax-plan' });
    head.append(
      el('div.uxk-tx-close', months, el('b', t(`第 ${now.q} 四半期`, `Q${now.q}`)), el('span', t(`締めまで ${now.days} 日`, `${now.days} days to close`))),
      el(
        'div.uxk-bk-head',
        el('span.uxk-bk-k', p.on ? t('税の見込み', 'Projected tax') : t('法人税', 'Tax')),
        p.on ? uxpNum(short(Math.max(0, p.tax)), 'uxk-bk-big uxk-tx-big') : el('b', t('まだ無い', 'None yet')),
        stamp.el,
        uxHelp(t('税と節税', 'Tax & savings'), p.on ? how : [t(`Uncommon の町に出店すると、四半期ごとに利益へ法人税がかかる。`, 'Once you open in an Uncommon town, quarterly profit is taxed.'), t('Common の町の利益にはかからない。', 'Common towns are never taxed.')]),
      ),
    );
    out.push(head);

    // ---- 打てる手（節税）：区分ごとに、減った税。押すと、あと N G でいくら減るか
    const rows: HTMLElement[] = [];
    let tip: HTMLElement | null = null;
    if (p.on) {
      const atCap = p.base > 0 && p.room <= 0;
      for (const k of DED_KINDS) {
        const r = K.dedRate(s, k);
        const need = r > 0 ? Math.round(p.room / r) : 0;
        const cut = Math.round(p.q[k] * r * rate);
        const row = uxRow({
          ico: kIcon(k === 'capex' ? 'bolt' : k === 'rnd' ? 'bulb' : 'sofa', lite2),
          name: DED_NAME[k](),
          value: cut > 0 ? `−${short(cut)}` : null,
          lamp: p.base > 0 && p.room > 0 && k === 'capex' ? { kind: 'cyan', on: true, blink: true } : null,
          attrs: { 'data-ded': k },
          onPick: (rw) =>
            info(rw, {
              ico: k === 'capex' ? 'bolt' : k === 'rnd' ? 'bulb' : 'sofa',
              title: DED_NAME[k](),
              lines: [
                p.base <= 0
                  ? t('この四半期はまだ利益が無く、税はかからない。', 'No profit yet this quarter, so no tax.')
                  : p.room > 0
                    ? t(`あと ${short(need)} で、税が ${short(p.save)} 減る。`, `${short(need)} more cuts tax by ${short(p.save)}.`)
                    : t('節税は上限まで使えている。', 'Tax savings are at the cap.'),
                t(`${DED_NOTE[k]()}が入る。`, `Counts: ${DED_NOTE[k]()}.`),
              ],
              facts: [
                [t('差し引く割合', 'Deduction rate'), pct(r)],
                [t('この四半期の支出', 'Spent this quarter'), K.money(p.q[k])],
                [t('差し引ける額', 'Deductible'), `${K.money(p.ded)} / ${K.money(p.cap)}`],
                [t('節税で減る税', 'Tax saved'), K.money(p.saved)],
              ],
            }),
        });
        rows.push(row);
      }
      tip = uxRows(rows, { cls: 'uxk-tx-moves' });
      tip.dataset.focus = 'tax-tip';
      out.push(tip);
      // 上限に届いた：札を打つ（開いたとき・届いた瞬間。描き直しでは止まった形）
      if (atCap) {
        if (motion || (capped === false && !isCalm())) later(motion ? 520 : 0, () => stamp.hit(tip));
        else stamp.show();
      }
      capped = atCap;
    }

    // ---- 前の四半期・これまで・奥義の予告
    const more: HTMLElement[] = [];
    const last = A.hist[A.hist.length - 1];
    if (last) {
      more.push(
        uxRow({
          ico: kIcon('receipt', lite2),
          name: t(`第 ${last.q} 四半期`, `Q${last.q}`),
          value: short(last.paid),
          lamp: last.paid < last.tax ? { kind: 'bad', text: t('未払い', 'Owed') } : null,
          attrs: { 'data-tx': 'last' },
          onPick: (rw) => {
            const lines = [
              last.saved > 0 ? t(`節税で税が ${short(last.saved)} 減った。`, `Tax savings cut ${short(last.saved)}.`) : t('節税の支出は無かった。', 'No tax-saving spending.'),
              ...(last.paid < last.tax ? [t(`${short(last.tax - last.paid)} は次の四半期に払う。`, `${short(last.tax - last.paid)} carries to next quarter.`)] : []),
            ];
            const w = info(rw, { ico: 'receipt', title: t(`第 ${last.q} 四半期の法人税`, `Q${last.q} corporate tax`), lines });
            const rs = [
              paperRow(t('課税の対象の利益', 'Taxable profit'), K.money(last.base), 'is-head'),
              ...(last.carry ? [paperRow(t('繰越の損失', 'Loss carried forward'), K.money(-last.carry), 'is-sub', 'bad')] : []),
              paperRow(t('節税の差し引き', 'Tax-saving deductions'), K.money(-last.ded), 'is-sub', last.ded ? 'bad' : ''),
              paperRow(t('課税される額', 'Taxed amount'), K.money(last.taxable), 'is-sum'),
              paperRow(t(`法人税（${pct(last.rate)}）`, `Corporate tax (${pct(last.rate)})`), K.money(-last.tax), 'is-total', 'bad'),
            ];
            w.body.append(el('div.uxk-bk-rows.uxk-tx-rows', rs));
            uxpPrint(rs).finish();
          },
        }),
      );
    }
    const carry = A.carry.reduce((a: number, x: { v: number }) => a + x.v, 0);
    more.push(
      uxRow({
        ico: kIcon('bars', lite2),
        name: t('これまで', 'So far'),
        value: short(Math.max(0, A.paid)),
        lamp: A.owed > 0 ? { kind: 'bad', text: t('未払い', 'Owed') } : null,
        attrs: { 'data-tx': 'hist' },
        onPick: (rw) => {
          const facts: [string, string][] = [
            [t('払った税', 'Paid'), K.money(Math.max(0, A.paid))],
            [t('節税で減らした税', 'Saved'), K.money(Math.max(0, A.saved))],
          ];
          if (A.carry.length) facts.push([t('繰り越している損失', 'Losses carried forward'), K.money(carry)]);
          if (A.owed > 0) facts.push([t('払いきれていない税', 'Unpaid tax'), K.money(A.owed)]);
          const w = info(rw, { ico: 'bars', title: t('これまでの法人税', 'Tax so far'), lines: A.hist.length ? [] : [t('まだ締めた四半期は無い。', 'No quarter has closed yet.')], facts });
          if (A.hist.length >= 2) {
            const hs = A.hist.slice(-8);
            const paid = uxpBars(hs.map((r: { q: number; paid: number }) => ({ label: `Q${r.q}`, value: r.paid })), { height: 132, cls: 'uxk-bk-trend', auto: true });
            paid.el.style.minWidth = `${hs.length * 64}px`;
            paid.el.setAttribute('aria-label', t('払った税', 'Tax paid') + ': ' + hs.map((r: { q: number; paid: number }) => `Q${r.q} ${K.money(r.paid)}`).join(' / '));
            const g = el('div.uxk-bk-graph', paid.el);
            w.body.append(g);
            requestAnimationFrame(() => (g.scrollLeft = g.scrollWidth));
          }
        },
      }),
    );
    const soon = [...K.ACCT_MASTERY(), K.CROSS_ACCT_GA()].filter(Boolean).map((x) => noEmoji(x));
    if (soon.length)
      more.push(
        uxRow({
          ico: kIcon('lock', lite2),
          name: t('奥義の予告', 'Masteries (preview)'),
          dim: true,
          attrs: { 'data-tx': 'soon' },
          onPick: (rw) => info(rw, { ico: 'lock', title: t('奥義と掛け合わせ（予告）', 'Masteries & cross panels (preview)'), lines: soon, long: true }),
        }),
      );
    out.push(uxRows(more, { cls: 'uxk-tx-more' }));

    page.replaceChildren(...out);
    // 描き直しで行を作り直したとき、開いている説明の窓の行を新しい行へ
    const op = openInfo();
    if (op?.from && !op.from.isConnected) {
      const d = op.from.dataset;
      op.setFrom(page.querySelector<HTMLElement>(d.ded ? `[data-ded="${d.ded}"]` : `[data-tx="${d.tx}"]`));
    }
    // 動き：開いたとき、行が上から打たれる。描き直し（日ごと）は、すぐ出す
    prints.push([...rows, ...more]);
    if (motion) prints.forEach((rs, i) => uxpPrint(rs, { gap: 50, sound: i === 0 }));
    else prints.forEach((rows) => uxpPrint(rows).finish());
  };
}

// ================================================================= 疲れと職場の環境
export function openGaUx(ctx: Ctx, hooks: { invest?: () => void; skills?: () => void } = {}) {
  keepOpen(ctx, t('疲れと職場の環境', 'Fatigue & workplace'), (c, body) => gaScreen(c, body, hooks));
}

function gaScreen(ctx: Ctx, body: HTMLElement, hooks: { invest?: () => void; skills?: () => void }) {
  const root = el('div.uxk-ga.uxk-calm');
  const page = el('div.uxk-ga-page');
  const kids: HTMLElement[] = [];
  if (hooks.invest) kids.push(uxKey(t('設備投資', 'Upgrades'), () => hooks.invest!(), { kind: 'weak', ico: null, cls: 'uxk-ga-invest' }));
  if (hooks.skills) kids.push(uxKey([kIcon('sofa', ink), el('b', t('総務のパネル', 'GA panels'))], () => hooks.skills!(), { kind: 'main', ico: null, cls: 'uxk-ga-panels' }));
  root.append(page);
  if (kids.length) root.append(uxpFoot(...kids));
  body.append(root);
  /** いま休ませた・休憩をやめた人（描き直したあと、その札に印を打つ） */
  let justSet: { hero: number; rest: boolean } | null = null;
  const prevF = new Map<number, number>();

  return (anim: boolean) => {
    if (!root.isConnected) return;
    const s = ctx.s();
    const motion = anim && !isCalm();
    const on = K.gaOn(s);
    const avg = K.fatigueAvg(s);
    const out: HTMLElement[] = [];
    const meters: { m: ReturnType<typeof uxMeter>; v: number }[] = [];

    // ---- 疲れの平均
    const avgM = uxMeter(motion ? 0 : avg);
    meters.push({ m: avgM, v: avg });
    out.push(
      el(
        'section.uxk-sec.uxk-ga-head',
        { 'data-focus': 'fatigue' },
        sect(t('疲れ', 'Fatigue'), 'hourglass'),
        el(
          'div.uxk-ga-avg',
          uxpStat(t('疲れの平均', 'Average fatigue'), Math.round(avg * 100), { key: 'uxk.ga.avg', unit: '%', size: 's', digits: Math.round(avg * 100) >= 100 ? 3 : 2, tone: avg >= K.FATIGUE.from ? 'amber' : '', note: t('持ち場のある人', 'Heroes on duty') }).el,
          el('span.uxk-ga-avg-m', avgM.el, el('span.uxk-ga-marks', el('span', `0%`), el('span', { style: `left:${K.FATIGUE.from * 100}%` }, pct(K.FATIGUE.from)), el('span', '100%'))),
        ),
        el(
          'p.uxk-note',
          on
            ? t(
                `疲れ ＝ 使ったスタミナ。働くと増え、休むと減ります。疲れが ${pct(K.FATIGUE.from)} を超えると、働きの速さ（${pct(K.FATIGUE.to)} で −${pct(K.FATIGUE.work)}）と士気の目標（−${K.FATIGUE.morale}）が下がります。尽きる前に早めに休ませると、休む日数は同じまま疲れを抑えられます。`,
                `Fatigue = stamina used. Work raises it, rest lowers it. Above ${pct(K.FATIGUE.from)} it slows work (−${pct(K.FATIGUE.work)} at ${pct(K.FATIGUE.to)}) and lowers the morale target (−${K.FATIGUE.morale}). Resting early keeps fatigue low for the same days off.`,
              )
            : t('疲れが働きと士気に響くのは、Uncommon の町に出店してからです（総務の部門が開いてから）。', 'Fatigue affects work and morale once you open in an Uncommon town (when General Affairs opens).'),
        ),
      ),
    );

    // ---- ヒーローごと（疲れの大きい順）
    const list = [...s.staff].sort((a: Staff, b: Staff) => K.fatigueOf(b) - K.fatigueOf(a));
    const cards = el('div.uxp-list.uxk-ga-list');
    let hit: { card: HTMLElement; stamp: ReturnType<typeof uxpStamp> } | null = null;
    for (const st of list) {
      const r = heroCard(s, st, motion);
      meters.push(r.meter);
      cards.append(r.card);
      if (justSet && justSet.hero === st.hero) hit = { card: r.card, stamp: r.stamp };
    }
    if (!list.length) cards.append(uxpEmpty(t('まだヒーローがいません。', 'No heroes yet.'), { ico: 'people' }));
    out.push(el('section.uxk-sec', sect(t('ヒーローごと（疲れの大きい順）', 'By hero (most tired first)'), 'people', { kind: 'dark' }), cards));

    // ---- 職場の環境
    const items = K.envItems(s);
    const got = items.filter((x: { on: boolean; kind: string }) => x.on && x.kind === 'panel').length;
    const steps = el('span.uxk-ga-steps', { role: 'img', 'aria-label': t(`士気の目標 +${Math.min(12, got * 2)}（+12 まで）`, `Morale target +${Math.min(12, got * 2)} (max +12)`) }, Array.from({ length: MORALE_STEPS }, (_, i) => uxLamp('good', i < moraleSteps(got))));
    const env = el('section.uxk-sec.uxk-ga-env', { 'data-focus': 'env' }, sect(t('職場の環境', 'Workplace'), 'sofa', { right: el('span.uxk-ga-morale', steps, el('b.ux-num', `+${Math.min(12, got * 2)}`)) }));
    env.append(el('p.uxk-note', t(`総務のパネル 1 枚につき士気の目標 +2（いま ${got} 枚・+${Math.min(12, got * 2)}。+12 まで）。休憩室・社員食堂は休むと戻るスタミナ、シフト制・仮眠室・職人の休憩所は働くときの減りに効きます（＝疲れが溜まりにくい）。`, `Each General Affairs panel adds +2 to the morale target (now ${got}, +${Math.min(12, got * 2)}; max +12). Lounge and canteen speed recovery; shifts, nap room and break room cut drain (less fatigue).`)));
    const rows = el('div.uxk-ga-items');
    for (const x of items) {
      const state = x.on ? (x.kind === 'panel' ? t(`Lv ${x.lv}`, `Lv ${x.lv}`) : t('工房に付いている', 'Installed')) : x.kind === 'panel' ? t('未取得（総務のパネル）', 'Not taken (GA panel)') : t('未設置（設備投資）', 'Not installed (upgrade)');
      rows.append(
        el(
          `div.uxk-ga-item${x.on ? '.is-on' : ''}`,
          el('span.uxk-ga-item-ic', uxLamp('good', x.on), kIcon(x.on ? 'check' : x.kind === 'panel' ? 'lock' : 'sofa', x.on ? { ...lite, color: '#36e08b' } : { ...lite, color: '#7d86b3' })),
          el('span.uxk-ga-item-b', el('b', x.name), el('span.uxk-ga-item-n', noEmoji(x.note))),
          el(`span.uxk-ga-item-s${x.on ? '.is-good' : ''}`, state),
        ),
      );
    }
    env.append(rows, el('p.uxk-note', t('総務のパネルと職人の休憩所の費用は、経理の節税（総務の環境）にもなります。工房・お店の設備の新調も設備投資として節税に入ります。', 'GA panels and the break room also count as tax-saving workplace spending; workshop/shop upgrades count as capex.')));
    out.push(env);
    out.push(mastery(K.GA_MASTERY(), K.CROSS_ACCT_GA()));

    page.replaceChildren(...out);
    // 動き：開いたとき計器が 0 から振れる。休ませたときは、その札に印が打たれる
    if (motion) later(180, () => meters.forEach(({ m, v }) => m.set(v)));
    if (hit && justSet) {
      const h = hit;
      if (justSet.rest) later(isCalm() ? 0 : 60, () => h.stamp.hit(h.card));
      else uxSfx('toggle', { step: 0 });
    }
    justSet = null;
  };

  function heroCard(s: P1State, st: Staff, motion: boolean) {
    const f = K.fatigueOf(st);
    const band = K.fatigueBand(st) as Band;
    const load = K.fatigueLoad(s, st);
    const hot = restHot(!!st.resting, f, K.FATIGUE.show);
    const from = prevF.get(st.hero);
    prevF.set(st.hero, f);
    const meter = uxMeter(motion ? 0 : (from ?? f), band === 'fresh' ? 'good' : band === 'ok' ? 'cyan' : '');
    meter.el.classList.add(`is-${band}`);
    const stamp = uxpStamp(t('休憩中', 'Resting'), { kind: 'good' });
    if (st.resting) stamp.show();
    const effect = st.resting
      ? t(`休憩中（士気 ${Math.round(K.moraleOf(st))}）`, `Resting (morale ${Math.round(K.moraleOf(st))})`)
      : load > 0
        ? t(`速さ ×${K.fatigueMul(s, st).toFixed(2)}・士気の目標 ${Math.round(K.fatigueMorale(s, st))}（士気 ${Math.round(K.moraleOf(st))}）`, `Speed ×${K.fatigueMul(s, st).toFixed(2)}, morale target ${Math.round(K.fatigueMorale(s, st))} (morale ${Math.round(K.moraleOf(st))})`)
        : t(`響きなし（士気 ${Math.round(K.moraleOf(st))}）`, `No penalty (morale ${Math.round(K.moraleOf(st))})`);
    const label = st.resting ? t('休憩をやめる', 'Stop resting') : t('休ませる', 'Rest');
    const key = uxKey([hot ? uxLamp('bad', true, true) : kIcon(st.resting ? 'play' : 'moon', lite), el('b', label)], () => {
      const rest = !st.resting;
      K.setRest(s, st.hero, rest);
      justSet = { hero: st.hero, rest };
      K.after(ctx);
    }, { ico: null, cls: `uxk-ga-rest${hot ? ' is-hot2' : ''}`, attrs: { 'data-ux-quiet': '', 'aria-label': `${label} ${K.heroName(st.hero)}` } });
    const card = el(
      `div.uxp-card.has-right.uxk-ga-card${load > 0 && !st.resting ? '.is-load' : ''}${st.resting ? '.is-rest' : ''}`,
      { 'data-hero': String(st.hero) },
      el('span.uxp-card-pic', uxpFace(K.heroIcon(st.hero, 64), { win: 56 })),
      el(
        'span.uxp-card-body',
        el('span.uxp-card-name', el('b', K.heroName(st.hero)), el('span.uxk-ga-band', uxLamp(BAND_LAMP[band], true, band === 'worn'), uxTape(t(`${pct(f)}・${BAND_NAME[band]()}`, `${pct(f)} · ${BAND_NAME[band]()}`), band === 'worn' ? '' : band === 'tired' ? 'amber' : 'dark')), stamp.el),
        el('span.uxp-card-desc', el(`span.uxk-ga-eff${load > 0 && !st.resting ? '.is-bad' : ''}`, effect)),
        el('span.uxp-card-foot', el('span.uxk-ga-meter', meter.el, el('span.ux-num', pct(f)))),
      ),
      el('span.uxp-card-right', key),
    );
    if (!motion && from != null && from !== f) requestAnimationFrame(() => meter.set(f));
    return { card, stamp, meter: { m: meter, v: f } };
  }
}
