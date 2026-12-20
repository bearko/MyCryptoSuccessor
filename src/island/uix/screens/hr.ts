/**
 * 段 UIX3h：人事（カリスマ度・経営者・給与と労務）。方向 C「管制卓」。入のときだけ（docs/ISLAND_UIX.md「画面：人事と給与」）。
 * 出す中身・計算・押す先は今の画面（p1/hrui.ts の charismaCard・openCharisma・openPayroll・payCard・moraleChip）と同じ。本体の関数は束（H）から使う。
 *
 * - カリスマ度の札：大きな数字（桁が回る）・雇えるレアリティの一言・しきい値の印のついた計器（届いた段は点く）・出どころの行・次の段まであと N
 * - 経営者：カリスマ度の札（くわしく：上がり方・段ごとの行）・推移の縦の棒・いまのヒーローのもとのレアリティ
 * - 給与と労務：数字の札（月の給料の合計と相場との差・士気の平均と先月の締めからの差・辞めたい人）・士気の平均の推移（縦の棒。速くなる／遅くなる所の目盛り）・
 *   ヒーローごとの札（士気の計器と内訳・辞めたいの紙と引き止めのキー・給与明細の紙（右そろえ）と ± 1 段・スタミナ・休ませる・賞与）
 * 器は今の札（open()。keep：描き直しは値だけ合わせ、数字は前の値から回る）。
 */
import { t } from '../../../i18n';
import { el, type Kid } from '../dom';
import { isCalm } from '../prefs';
import { uxKey, uxLamp, uxMeter, Odo } from '../parts';
import { uxSfx } from '../sound';
import { uxpBars, uxpRow, uxpStat } from '../sparts';
import { openInfo, uxHelp, uxInfo, uxRow, uxRows } from '../win';
import { H } from './h-deps';
import { enter, face, hIcon, keepOpen, lite, liveDraw, rarTag, sect, hEmpty } from './h-kit';
import type { Ctx } from '../../p1/screens';
import type { HeroRarity } from '../../p1/data';
import type { P1State, Staff } from '../../p1/model';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）
/** 士気の帯の計器の色（色だけにしない：帯の名前と数を必ず添える） */
export const MORALE_LAMP: Record<string, '' | 'good' | 'bad' | 'cyan'> = { high: 'cyan', ok: 'good', low: '', bad: 'bad' };
/** しきい値の印の位置（0〜100%） */
export const markAt = (at: number, max: number) => Math.max(0, Math.min(100, (at / Math.max(1, max)) * 100));
/** 差の言葉（▲▼ と符号。0 は「同じ」） */
export function diffWord(d: number | null, fmt: (v: number) => string = (v) => String(v)): string | null {
  if (d == null) return null;
  const r = Math.round(d);
  if (!r) return t('同じ', 'Same');
  return r > 0 ? `▲ +${fmt(r)}` : `▼ −${fmt(-r)}`;
}

// ================================================================= カリスマ度の札
/** カリスマ度の札（雇う画面の上・経営者）。detail：上がり方と段ごとの行 */
export function charismaPanel(s: P1State, o: { detail?: boolean } = {}): HTMLElement {
  const p = H.charismaParts(s);
  const v = p.total;
  const max = H.CHARISMA.max;
  const top = H.hireCap(s, v);
  const odo = new Odo({ digits: 3, size: 's', value: v });
  const meter = uxMeter(v / max);
  meter.el.setAttribute('aria-label', t(`カリスマ度 ${v} / ${max}`, `Charisma ${v} / ${max}`));
  const marks = el('span.uxh-cha-marks');
  for (const r of H.HIRE_RARITIES) {
    const at = H.capAt(r);
    if (!at) continue;
    const m = el(`span.uxh-cha-mark${v >= at ? '.is-on' : ''}`, { title: t(`${H.HERO_RARITY[r].name}：カリスマ ${at} から`, `${H.HERO_RARITY[r].name}: from charisma ${at}`) }, el('i'), rarTag(r));
    m.style.left = `${markAt(at, max)}%`;
    marks.append(m);
  }
  const segs = H.charismaSegs(p);
  const nx = H.HIRE_RARITIES.find((r) => H.capAt(r) > v);
  const box = el(
    'section.uxh-sec.uxh-cha.isl-charisma',
    sect(t('カリスマ度', 'Charisma'), 'crown', { right: el('span.uxh-cha-v', odo.el, el('span.ux-num.uxh-dim', `/ ${max}`)) }),
    el('p.uxh-cha-line', rarTag(top), el('b', H.charismaLine(s, v))),
    el('div.uxh-cha-gauge', meter.el, marks),
    segs.length ? el('div.uxh-rows', segs.map((g) => uxpRow(g.name, `+${g.v}`, { tone: 'good' }))) : el('p.uxh-dim', t('まだ 0。町を制覇すると上がる', 'Still 0. Conquer a town to raise it')),
    // 束 R（R9c）：経営者の画面では「次の◯◯まで あと N」は上の一言（charismaLine）の言い直しなので出さない（段の行の印で分かる）
    nx && !o.detail ? el('p.uxh-cha-next', hIcon('up', { ...lite, color: '#ffb81f' }), el('span', t(`次の「${H.HERO_RARITY[nx].name}」まで あと ${H.capAt(nx) - v}`, `${H.capAt(nx) - v} more to ${H.HERO_RARITY[nx].name}`))) : null,
  );
  box.style.setProperty('--hc', H.HERO_RARITY[top].color);
  if (o.detail) {
    // 束 R（R9c）：上がり方の段落は「？」の窓へ。段ごとの行は一覧の行（絵・名前・数字・印）にして、くわしさは説明の窓へ
    const how =
        t(
          `上がり方：町の制覇（Common +${H.CHARISMA.clear.C}・Uncommon +${H.CHARISMA.clear.U}・Rare +${H.CHARISMA.clear.R}）・研究成果の発表（+${H.CHARISMA.present.C}〜${H.CHARISMA.present.R}）・ブランド力（いちばん高かった値 ${H.CHARISMA.brand.per} ごとに +1、+${H.CHARISMA.brand.max} まで）・人事のパネル「採用ブランド」（+${H.CHARISMA.panel}）。ランクアップの災害でも減りません。`,
          `Raised by conquering towns (Common +${H.CHARISMA.clear.C}, Uncommon +${H.CHARISMA.clear.U}, Rare +${H.CHARISMA.clear.R}), presenting findings (+${H.CHARISMA.present.C}–${H.CHARISMA.present.R}), brand (+1 per ${H.CHARISMA.brand.per} of your best brand, up to +${H.CHARISMA.brand.max}) and the HR panel Employer brand (+${H.CHARISMA.panel}). Disasters never lower it.`,
        );
    box.querySelector('.uxh-cha-v')?.append(uxHelp(t('カリスマ度', 'Charisma'), [how]));
    const rows = H.HIRE_RARITIES.map((r) => {
      const at = H.capAt(r);
      const on = v >= at;
      return uxRow({
        ico: rarTag(r),
        name: H.HERO_RARITY[r].name,
        value: at || null,
        lamp: { kind: 'good', on, ...(on ? { ico: 'check' } : {}) },
        dim: !on,
        cls: 'uxh-cha-r',
        onPick: (row) => uxInfo({ title: H.HERO_RARITY[r].name, lines: [H.rarityHow(r)], facts: [[t('カリスマ', 'Charisma'), at ? t(`${at} から`, `From ${at}`) : t('最初から', 'From the start')]], from: row }),
      });
    });
    box.append(uxRows(rows, { cls: 'uxh-cha-list' }));
  }
  if (!isCalm()) requestAnimationFrame(() => {
    meter.set(0);
    requestAnimationFrame(() => meter.set(v / max));
  });
  return box;
}

// ================================================================= 経営者（カリスマ度）
export function openCharismaUx(ctx: Ctx) {
  keepOpen(ctx, t('経営者（カリスマ度）', 'Executive (charisma)'), (c, body) => {
    const page = el('div.uxh-page.uxh-ceo');
    body.append(page);
    return liveDraw(page, () => {
      const s = c.s();
      const out: HTMLElement[] = [charismaPanel(s, { detail: true })];
      // カリスマ度の推移（月の締め）：縦の棒・雇えるレアリティが増えるところは言葉で
      const ch = H.charismaHist(s.reports);
      const v = H.charismaOf(s);
      if (ch.length) {
        const bars = uxpBars(
          ch.map((x, k) => ({ label: H.monLab(x.month, k === 0), value: x.v, text: String(x.v), kind: k === ch.length - 1 ? ('main' as const) : ('' as const) })),
          { max: H.CHARISMA.max, height: 150, cls: 'uxh-hist' },
        );
        const lines = H.HIRE_RARITIES.filter((r) => H.capAt(r) > 0 && H.capAt(r) <= Math.max(v, ...ch.map((x) => x.v)) + 20).map((r) => `${H.HERO_RARITY[r].name} ${H.capAt(r)}`);
        out.push(el('section.uxh-sec', sect(t('カリスマ度の推移（月の締め）', 'Charisma at each close'), 'bars', { kind: 'dark' }), bars.el, lines.length ? el('p.uxh-note', t(`雇えるレアリティが増えるところ：${lines.join('・')}`, `Where a new rarity opens: ${lines.join(', ')}`)) : null));
      }
      // いまの会社のヒーローのレアリティ（雇ったもとのレアリティ）
      const by = new Map<HeroRarity, number>();
      for (const st of s.staff) {
        const r = (st.baseRarity ?? 'C') as HeroRarity;
        by.set(r, (by.get(r) ?? 0) + 1);
      }
      const have = el('div.uxh-have');
      for (const r of ['N', ...H.HIRE_RARITIES] as HeroRarity[]) {
        const n = by.get(r);
        if (n) have.append(el('span.uxh-have-x', rarTag(r), el('b.ux-num', `× ${n}`)));
      }
      out.push(el('section.uxh-sec.isl-charisma-have', sect(t('いまのヒーロー（もとのレアリティ）', 'Your heroes (original rarity)'), 'people', { kind: 'dark' }), have.childElementCount ? have : hEmpty(t('まだヒーローがいません。', 'No heroes yet.'), { ico: 'people' })));
      page.replaceChildren(...out);
    });
  });
}

// ================================================================= 給与と労務
/** 士気の札（数・帯・働きの速さ。今の moraleChip と同じ中身） */
export function moraleTag(st: Staff): HTMLElement {
  const b = H.moraleBand(st);
  const m = Math.round(H.moraleOf(st));
  return el(`span.uxh-mor.is-${b}`, uxLamp(MORALE_LAMP[b], true), el('span', t(`士気 ${m}（${H.BAND_NAME[b]}・速さ ×${H.moraleMul(st).toFixed(2)}）`, `Morale ${m} (${H.BAND_NAME[b]}, speed ×${H.moraleMul(st).toFixed(2)})`)));
}

export function openPayrollUx(ctx: Ctx) {
  keepOpen(ctx, t('給与・労務', 'Pay & welfare'), payScreen);
}

/** 手を打ったあと、描き直した行の説明の窓を開き直す人 */
let payReopen: number | null = null;

/**
 * 束 R（R4）：一覧の窓。要点（士気の平均）と「？」・給料の合計と士気の推移の 2 行・ヒーローごとの 1 行（顔・名前・士気・帯の印。辞めたい人が先頭）。
 * 行を押すと説明の窓（辞めたいときの一言・給与明細と士気の表・主のキー「引き止め」か「昇給」・弱いキー「休ませる」・減給と賞与）。
 */
function payScreen(ctx: Ctx, body: HTMLElement) {
  const page = el('div.uxh-page.uxh-pay');
  body.append(page);
  return liveDraw(page, (anim: boolean) => {
    const s = ctx.s();
    const motion = anim && !isCalm();
    const total = H.payroll(s);
    const market = Math.round(s.staff.reduce((a, x) => a + H.marketPay(s, x), 0));
    const quitting = H.wantsToQuit(s);
    const avg = H.moraleAvg(s);
    const hist = H.moraleHist(s.reports);
    const prevAvg = hist.length ? hist[hist.length - 1].v : null;
    const out: HTMLElement[] = [];
    // ---- 要点：士気の平均（と「？」）
    out.push(
      el(
        'div.uxh-top',
        uxpStat(t('士気の平均', 'Average morale'), avg ?? 0, { key: 'uxh.pay.avg', digits: 3, size: 's', tone: avg != null && avg < H.MORALE.band.lo ? 'bad' : '' }).el,
        uxHelp(t('給与・労務', 'Pay & welfare'), [
          t('給料は月の締めに払う。相場（レアリティと Lv で決まる）より上だと士気が上がり、下だと下がる。', 'Wages are paid at each month’s close. Above market (set by rarity and Lv) lifts morale; below lowers it.'),
          t(`士気が ${H.MORALE.band.hi} を超えると働きが速く（100 で ×${H.MORALE.band.top}）、${H.MORALE.band.lo} を切ると遅くなる。`, `Over ${H.MORALE.band.hi} heroes work faster (×${H.MORALE.band.top} at 100); under ${H.MORALE.band.lo} they slow down.`),
          t('休み・昇給・賞与・昇進で上がり、働きすぎと同じ仕事の続きすぎで下がる。', 'Rest, raises, bonuses and promotions lift it; overwork and long stints in one job lower it.'),
          H.has(s, 'lounge') ? t('休憩室があるので、スタミナの戻りが 1.5 倍。', 'The lounge makes stamina recover 1.5× faster.') : t('スキル「休憩室」（総務）で、スタミナの戻りが速くなる。', 'The Lounge skill (General Affairs) speeds up stamina recovery.'),
        ]),
      ),
    );
    // ---- 給料の合計・士気の推移（1 行ずつ。押すと説明の窓）
    const d1 = diffWord(total - market, (v) => H.money(v));
    const d2 = avg != null ? diffWord(H.delta(avg, prevAvg)) : null;
    out.push(
      uxRows([
        uxRow({
          ico: hIcon('coin', lite),
          name: t('月の給料', 'Monthly pay'),
          value: H.money(Math.round(total)),
          cls: 'uxh-pay-total',
          onPick: (row) => uxInfo({ ico: 'coin', title: t('月の給料', 'Monthly pay'), lines: [t('月の締めに払う。', 'Paid at each month’s close.')], facts: [[t('合計', 'Total'), H.money(Math.round(total))], [t('相場どおりなら', 'At market'), H.money(market)], [t('相場との差', 'Vs market'), d1 ?? '—']], from: row }),
        }),
        uxRow({
          ico: hIcon('heart', lite),
          name: t('士気の推移', 'Morale trend'),
          value: d2,
          lamp: quitting.length ? { kind: 'bad', on: true, blink: true, text: t(`辞めたい ${quitting.length}`, `Quit ${quitting.length}`) } : null,
          cls: 'uxh-pay-trend',
          onPick: (row) => {
            const info = uxInfo({
              title: t('士気の平均', 'Average morale'),
              lines: [t(`${H.MORALE.band.hi} より上（緑）で速く、${H.MORALE.band.lo} より下（赤）で遅い。`, `Above ${H.MORALE.band.hi} (green) faster; below ${H.MORALE.band.lo} (red) slower.`)],
              facts: [[t('いま', 'Now'), String(avg ?? '—')], [t('先月の締めから', 'Since last close'), d2 ?? '—']],
              from: row,
              cls: 'is-tall',
            });
            if (hist.length >= 2)
              info.body.append(
                uxpBars(
                  hist.map((x, k) => ({ label: H.monLab(x.month, k === 0), value: x.v, text: String(Math.round(x.v)), kind: x.v < H.MORALE.band.lo ? ('bad' as const) : x.v > H.MORALE.band.hi ? ('good' as const) : ('' as const) })),
                  { max: 100, height: 120, cls: 'uxh-hist' },
                ).el,
              );
          },
        }),
      ]),
    );
    // ---- ヒーローごと（辞めたい人 → 士気の低い順）
    const list = [...s.staff].sort((a, b) => Number(b.quit != null) - Number(a.quit != null) || H.moraleOf(a) - H.moraleOf(b));
    const rows = list.map((st) => payRow(st));
    out.push(el('section.uxh-sec', sect(t('ヒーロー', 'Heroes'), 'people', { kind: 'dark' }), list.length ? uxRows(rows, { cls: 'uxh-paylist' }) : hEmpty(t('まだいません', 'None yet'), { ico: 'people' })));
    page.replaceChildren(...out);
    if (motion) enter(rows);
    const op = openInfo();
    const opId = op?.from?.dataset.hero;
    if (op && !op.closed && opId) {
      const r = rows.find((c) => c.dataset.hero === opId);
      if (r) op.setFrom(r);
    }
    if (payReopen != null) {
      const id = payReopen;
      payReopen = null;
      const r = rows.find((c) => c.dataset.hero === String(id));
      const st = list.find((x) => x.hero === id);
      if (r && st) requestAnimationFrame(() => r.isConnected && payInfo(st, r));
    }

    /** ヒーローの 1 行：顔・名前・士気・帯の印（辞めたい人は赤くまたたく）。今の目印 isl-paycard・is-quit・data-hero */
    function payRow(st: Staff) {
      const b = H.moraleBand(st);
      return uxRow({
        ico: face(st.hero, 40, { off: !!st.resting }),
        name: H.heroName(st.hero),
        value: Math.round(H.moraleOf(st)),
        // 印の字は、手を打つとよい帯（低い・とても低い）と辞めたい人だけ（ふつう・やる気は士気の数で分かる）
        lamp: st.quit != null ? { kind: 'bad', on: true, blink: true, text: t('辞めたい', 'Quitting') } : { kind: MORALE_LAMP[b], on: true, text: b === 'low' || b === 'bad' ? H.BAND_NAME[b] : undefined },
        cls: `uxh-payrow isl-paycard${st.quit != null ? ' is-quit' : ''}`,
        attrs: { 'data-hero': String(st.hero) },
        onPick: (row) => payInfo(st, row),
      });
    }

    /** ヒーローの説明の窓：辞めたいときの一言・給与明細と士気の表・主のキー（引き止めの面談か昇給）・弱いキー（休ませる）・減給と賞与 */
    function payInfo(st: Staff, row: HTMLElement) {
      const lvP = H.payStep(st);
      const step = Math.round(H.stepWage(st.hero) * H.wageMul(s));
      const upMax = lvP >= H.PAY.raiseMax;
      const downOff = lvP <= H.SALARY.min || st.wage - H.stepWage(st.hero) < 0;
      const cost = H.bonusCost(st);
      const talked = !!st.talked;
      const act = (fn: () => unknown) => (inf: { drop: () => void }) => {
        fn();
        inf.drop();
        payReopen = st.hero;
        H.after(ctx);
      };
      const lines: string[] = [];
      if (st.quit != null) lines.push(t(`あと ${H.quitLeft(s, st) ?? 0} 日で辞める。士気が ${H.MORALE.quit.safe} に戻れば残る。`, `Leaves in ${H.quitLeft(s, st) ?? 0} days. Stays if morale gets back to ${H.MORALE.quit.safe}.`));
      lines.push(H.partsText(s, st));
      const talk = st.quit != null && !talked;
      const info = uxInfo({
        ico: face(st.hero, 64, { off: !!st.resting }),
        title: H.heroName(st.hero),
        lines,
        long: true,
        facts: [
          [t('月給', 'Pay'), H.money(Math.round(H.payOf(s, st)))],
          [t('相場', 'Market'), `${H.money(Math.round(H.marketPay(s, st)))}`],
          [t('給与の段', 'Pay step'), t(`${lvP > 0 ? '+' : ''}${lvP}（${H.gapText(st)}）`, `${lvP > 0 ? '+' : ''}${lvP} (${H.gapText(st)})`)],
          [t('スタミナ', 'Stamina'), st.resting ? t('休憩中', 'Resting') : `${Math.round(st.stamina)}/${st.stats.hp}`],
          [t('相場の段', 'Market step'), H.marketStep(st).toFixed(1)],
        ],
        from: row,
        cls: 'uxh-pay-info is-tall',
        main: talk
          ? { label: t(`引き止め（士気 +${H.has(s, 'hr_talk') ? H.MORALE.quit.talkPanel : H.MORALE.quit.talk}）`, `Stay talk (morale +${H.has(s, 'hr_talk') ? H.MORALE.quit.talkPanel : H.MORALE.quit.talk})`), ico: 'check', cls: 'uxh-talk isl-quit-talk', onPick: act(() => H.talk(s, st.hero) || ctx.toast(t('面談しました', 'Talked it over'))) }
          : upMax
            ? undefined
            : { label: t(`昇給 +${H.money(step)}`, `Raise +${H.money(step)}`), ico: 'up', cls: 'uxh-up', onPick: act(() => (uxSfx('cash'), H.raise(s, st.hero) || ctx.toast(t(`昇給しました（士気 +${H.MORALE.ev.raise}）`, `Raised (morale +${H.MORALE.ev.raise})`)))) },
        side: { label: st.resting ? t('仕事へ', 'Back to work') : t('休ませる', 'Rest'), onPick: act(() => H.setRest(s, st.hero, !st.resting)) },
      });
      // 束 R（R9a）：減給・賞与（よく使わない手）は、弱いキー「ほかの手」→ 確かめの窓（減給・賞与の 2 つ）
      info.body.append(
        el(
          'div.uxh-keys.uxh-pay-more',
          uxKey(t('ほかの手', 'Other moves'), () =>
            info.confirm({
              text: t(`賞与でスタミナが満タンに。減給は士気 ${H.MORALE.ev.cut}。`, `A bonus refills stamina. A pay cut: morale ${H.MORALE.ev.cut}.`),
              label: t(`賞与 ${H.money(cost)}`, `Bonus ${H.money(cost)}`),
              disabled: s.money < cost,
              onYes: () => {
                uxSfx('cash');
                act(() => (H.bonus(s, st.hero) ? ctx.toast(t('資金が足りません', 'Not enough funds')) : ctx.toast(t('元気になりました', 'Refreshed'))))(info);
              },
              alt: { label: t(`減給 −${H.money(step)}`, `Cut −${H.money(step)}`), disabled: downOff, onYes: () => act(() => H.cutPay(s, st.hero) || ctx.toast(t(`減給しました（士気 ${H.MORALE.ev.cut}）`, `Pay cut (morale ${H.MORALE.ev.cut})`)))(info) },
            }), { kind: 'weak', ico: 'list', cls: 'uxh-pay-other' }),
        ),
      );
    }
  });
}

/** 段の札の並び（Kid） */
export const rarRow = (rs: HeroRarity[]): Kid[] => rs.map((r) => rarTag(r));
