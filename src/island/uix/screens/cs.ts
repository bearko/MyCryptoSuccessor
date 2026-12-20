/**
 * 段 UIX3b：問い合わせ・顧客満足度・市場の見通し・広報と企業の格（入のときだけ。docs/ISLAND_UIX.md「画面：問い合わせ・顧客満足度・先読み・広報」）。
 * 画面の部品（sparts.ts：uxp-）で組み直した。器は今の札（open()）。返事を選ぶ所は「決める所」：返事のカードを選ぶ（合う返事は、はじめから選んである）→
 * 「この返事を送る」→ 手紙に「返信済」が打たれて、満足度の変わり方の札が出る。数字と決まりは p1/cs.ts・mkt.ts のまま。
 * 今の目印（案内が枠で囲む所：data-focus）は、同じ意味で付ける。
 */
import { t } from '../../../i18n';
import { masteryFacts } from './mastery';
import { el } from '../dom';
import { later } from '../loop';
import { uxKey, uxLamp, uxMeter, uxTape } from '../parts';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import { uxpCard, uxpGap, uxpPrice, uxpRank, uxpSelect, uxpStamp } from '../sparts';
import { openInfo, uxFacts, uxHelp, uxInfo, uxRow, uxRows } from '../win';
import { B } from './b-deps';
import { bDim, bIcon, bInk } from './b-icons';
import { bEmpty, bHead, done, histBars, key, noEmoji, num, payFx, put, sheet, stampLater, state } from './b-kit';
import './cs.css';
import type { Inquiry } from '../../p1/cs';
import type { CsHooks } from '../../p1/csui';
import type { ReplyKind } from '../../p1/data';
import type { P1State } from '../../p1/model';
import type { Ctx } from '../../p1/screens';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** 符号つきの数（小数 1 桁まで）：今の画面と同じ */
export const signed1 = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 10) / 10)}`;
/** 満足度の様子：良い（75 以上）・ふつう・急ぎ（45 未満）。色だけにしない（言葉を添える） */
export const satTone = (v: number): 'good' | '' | 'bad' => (v >= 75 ? 'good' : v >= 45 ? '' : 'bad');
export const satSay = (v: number) => (v >= 75 ? t('喜ばれています', 'Customers are happy') : v >= 45 ? t('ふつう', 'Average') : t('不満がたまっています', 'Customers are unhappy'));
export const REPLIES: ReplyKind[] = ['sorry', 'refund', 'swap'];
/** はじめに選んでおく返事：中身に合う返事（打てるとき）→ 打てる返事のはじめ → 無ければ null */
export function firstReply(fit: ReplyKind, locked: (r: ReplyKind) => boolean): ReplyKind | null {
  if (!locked(fit)) return fit;
  return REPLIES.find((r) => !locked(r)) ?? null;
}
/** 返事を送ってから、手紙が片付くまで（「返信済」と結果の札を読む間） */
export const REPLY_DONE_MS = 900;
/** 企業の格の星（いまの段まで点く） */
export const gradeStars = (g: number, n: number) => Array.from({ length: n }, (_x, k) => k < g);

// ---------------------------------------------------------------- 炎上の行（束 R・R6a：押すと、わけと手を打つキーの説明の窓）

/** 炎上の行（束 R・R5a：ブランド力の画面でも同じ行を使う） */
export function flameRow(ctx: Ctx, s: P1State): HTMLElement | null {
  const C = s.cs;
  if (!C || (!C.warn && !C.flame)) return null;
  if (C.flame) {
    const F = C.flame;
    const lock = B.putLock(s);
    const cost = B.putCost(s);
    return uxRow({
      ico: bIcon('fire', { scale: 2 }),
      name: t('炎上中', 'Backlash in progress'),
      value: `${pct(F.heat)}`,
      lamp: { kind: 'bad', on: true, blink: !isCalm() },
      attrs: { 'data-focus': 'flame' },
      onPick: (row) => {
        const w = uxInfo({
          from: row,
          ico: 'fire',
          title: t('炎上中', 'Backlash in progress'),
          lines: [F.cause === 'out' ? t('品切れが続き、町じゅうのうわさに。', 'Word of repeated sell-outs is all over town.') : t('問い合わせを放っておき、町じゅうのうわさに。', 'Word that you ignored customers is all over town.'), t(`${B.FLAME.months} か月でおさまる。`, `It fades over ${B.FLAME.months} months.`)],
          facts: [
            [t('熱さ', 'Heat'), pct(F.heat)],
            [t('来店', 'Visits'), `−${pct(B.FLAME.hit * F.heat)}`],
            [t('火消し', 'Damage control'), t(`熱さ −${pct(B.putPower(s))}`, `heat −${pct(B.putPower(s))}`)],
            [t('費用', 'Cost'), `${B.fmt(cost)} G`],
            ...(lock === 'cool' ? [[t('次の火消し', 'Next'), t(`あと ${Math.max(0, (F.cool ?? 0) - s.day)} 日`, `${Math.max(0, (F.cool ?? 0) - s.day)} d`)] as [string, string]] : []),
          ],
          main:
            lock === 'cool'
              ? undefined
              : {
                  label: t('火消し', 'Damage control'),
                  kind: lock ? undefined : 'main',
                  onPick: (i) => {
                    if (B.putLock(ctx.s()) === 'money') return (uxSfx('deny'), ctx.toast(t(`あと ${B.money(cost - ctx.s().money)} 足りない`, `${B.money(cost - ctx.s().money)} short`)));
                    if (B.putOut(ctx.s()) != null) return uxSfx('deny');
                    i.drop();
                    ctx.toast(t('釈明と対策を発表した', 'Explanation and fix announced'));
                    payFx(row);
                    stampLater(() => done(ctx), 300);
                  },
                },
        });
        if (lock === 'money') w.body.append(uxpGap(s.money, cost).el);
      },
    });
  }
  const W = C.warn!;
  const cost = B.noticeCost(s);
  return uxRow({
    ico: bIcon(W.done ? 'check' : 'warn', { scale: 2 }),
    name: t('炎上のおそれ', 'Backlash risk'),
    value: W.done ? null : `${B.fmt(cost)} G`,
    lamp: W.done ? { kind: 'good', on: true, text: t('告知済', 'Posted') } : { kind: 'bad', on: true, blink: !isCalm() },
    attrs: { 'data-focus': 'flame-warn' },
    onPick: (row) => {
      const w = uxInfo({
        from: row,
        ico: 'warn',
        title: t('炎上のおそれ', 'Backlash risk'),
        lines: W.done
          ? [t('お詫びの告知を出した。今回は炎上しない。', 'Apology posted. This warning will not become a backlash.')]
          : [
              W.cause === 'out' ? t(`先月、主力商品の品切れが ${B.FLAME.outDays} 日以上あった。`, `Main product sold out ${B.FLAME.outDays}+ days last month.`) : t(`先月、期限切れの問い合わせが ${B.FLAME.ignored} 件以上あった。`, `${B.FLAME.ignored}+ inquiries expired last month.`),
              W.cause === 'out' ? t('今月も続くと炎上。品切れを減らすか、お詫びを。', 'If it repeats, a backlash. Cut sell-outs or apologize.') : t('今月も続くと炎上。返事をするか、お詫びを。', 'If it repeats, a backlash. Reply or apologize.'),
            ],
        facts: W.done ? undefined : [[t('お詫びの告知', 'Apology'), `${B.fmt(cost)} G`]],
        main: W.done
          ? undefined
          : {
              label: t('お詫びの告知', 'Post an apology'),
              kind: s.money < cost ? undefined : 'main',
              onPick: (i) => {
                if (ctx.s().money < cost) return (uxSfx('deny'), ctx.toast(t(`あと ${B.money(cost - ctx.s().money)} 足りない`, `${B.money(cost - ctx.s().money)} short`)));
                if (B.apologize(ctx.s()) != null) return uxSfx('deny');
                i.drop();
                ctx.toast(t('お詫びの告知を出した', 'Apology posted'));
                payFx(row);
                stampLater(() => done(ctx), 300);
              },
            },
      });
      if (!W.done && s.money < cost) w.body.append(uxpGap(s.money, cost).el);
    },
  });
}

// ---------------------------------------------------------------- 問い合わせ

/**
 * 束 R（R6a）：1 段目＝要点（顧客満足度・様子）と「？」（返事のしかた）・炎上の行・受け箱の行（絵・商品・残りの日・種類の印）。
 * 2 段目（行を押す）＝手紙の文・返事のカード 3 つ・主のキー「返事を送る」
 */
export function openInboxUx(ctx: Ctx, hooks: CsHooks = {}) {
  /** 返事を送ったあと、片付くのを待っている問い合わせ（その間は描き直さない） */
  let busy = false;
  const picked = new Map<number, ReplyKind>();
  /**
   * 束 Q（W6T）：開いたときは、いちばん上の問い合わせの説明の窓を開いておく（おすすめの返事が選ばれていて、主のキー 1 つで送れる。
   * 事業 → CS →「返事を送る」の 3 押し）。開いたあとの描き直しでは開き直さない
   */
  let autoOpen = true;
  sheet(ctx, t('問い合わせ', 'Inquiries'), null, 'uxb-inbox', (host, s) => {
    const C = B.csOf(s);
    const v = B.satOf(s);
    const tone = satTone(v);
    const rep = (B.repeatMul(s) - 1) * 100;
    const how = [
      t(`合う返事で満足度 +${B.CS.good}、合わない返事は +${B.CS.ok}。`, `A fitting reply gives +${B.CS.good}; others +${B.CS.ok}.`),
      t(`期限（${B.expireDays(s)} 日）が切れると −${Math.abs(B.CS.ignore)}。受信箱は ${B.CS.inboxMax} 件まで。`, `Expired (after ${B.expireDays(s)} days): −${Math.abs(B.CS.ignore)}. The inbox holds ${B.CS.inboxMax}.`),
      t(`返金は ${B.money(B.refundCost(s))}、代わりの品はいちばん安い在庫を ${B.CS.swapUnits} 個。`, `A refund costs ${B.money(B.refundCost(s))}; a substitute uses ${B.CS.swapUnits} of your cheapest stock.`),
      B.centerRate(s) > 0 ? t(`サポートセンターが ${pct(B.centerRate(s))} を自動で受けている。`, `The support center auto-handles ${pct(B.centerRate(s))}.`) : t('サポートセンター（パネル）で一部を自動で受ける。', 'A support center (panel) handles some automatically.'),
    ];
    put(
      host,
      el(
        'div.uxb-cs-top',
        { 'data-focus': 'cs-sat' },
        el('span.uxb-cs-k', t('満足度', 'Satisfaction')),
        num(String(Math.round(v)), `uxb-cs-v.is-${tone || 'mid'}`),
        state(tone === 'bad' ? 'bad' : tone, B.csOn(s) ? t(`来店 ${signed1(rep)}%`, `Visits ${signed1(rep)}%`) : satSay(v)),
        uxHelp(t('返事のしかた', 'How replies work'), how),
      ),
    );
    const flame = flameRow(ctx, s);
    const rows: HTMLElement[] = [];
    C.inbox.forEach((q, n) => rows.push(inquiryRow(s, q, n === 0)));
    if (flame) host.append(uxRows([flame], { cls: 'uxb-cs-flame' }));
    const list = el('div.uxb-list', { 'data-focus': 'cs-inbox' });
    if (!B.csOn(s)) list.append(bEmpty(t('Common の町には問い合わせは来ません', 'Common towns send no inquiries'), { ico: 'mail' }));
    else if (!C.inbox.length) list.append(bEmpty(t('いまは問い合わせがありません', 'No inquiries right now'), { ico: 'mail' }));
    else list.append(uxRows(rows));
    host.append(list);
    if (hooks.skills) host.append(key(t('CS のパネル', 'Support panels'), () => hooks.skills!(), { ico: 'star', kind: 'weak' }));
    if (autoOpen && C.inbox.length && rows[0] && B.csOn(s)) {
      autoOpen = false;
      const q0 = C.inbox[0];
      const r0 = rows[0];
      requestAnimationFrame(() => {
        if (!r0.isConnected || openInfo() || !ctx.s().cs?.inbox.some((x) => x.id === q0.id)) return;
        openReply(ctx.s(), q0, r0, true, q0.key ? (B.PRODUCT[q0.key]?.name ?? '') : t('お店', 'Shop'));
      });
    }
    // 描き直しで行を作り直したとき、開いている説明の窓の行を新しい行へ
    const op = openInfo();
    if (op?.from && !op.from.isConnected && op.from.dataset.inquiry) op.setFrom(host.querySelector<HTMLElement>(`[data-inquiry="${op.from.dataset.inquiry}"]`));
  });

  /** 問い合わせ 1 件の行：商品・残りの日・種類の印。押すと手紙と返事のカード */
  function inquiryRow(s: P1State, q: Inquiry, first: boolean): HTMLElement {
    const left = B.daysLeft(s, q);
    const name = q.key ? (B.PRODUCT[q.key]?.name ?? '') : t('お店', 'Shop');
    return uxRow({
      ico: bInk(q.kind === 'closed' ? 'shop' : 'warn'),
      name,
      value: t(`あと ${left} 日`, `${left} d`),
      lamp: { kind: q.kind === 'closed' ? '' : 'bad', on: true, blink: left <= 4 && !isCalm(), text: B.KIND_NAME[q.kind]() },
      cls: `uxb-inq-row${first ? ' is-first' : ''}`,
      attrs: { 'data-inquiry': String(q.id) },
      onPick: (row) => openReply(s, q, row, first, name),
    });
  }

  /** 手紙と返事のカード 3 つ・送る（説明の窓） */
  function openReply(s: P1State, q: Inquiry, row: HTMLElement, first: boolean, name: string) {
    const fit = B.REPLY_FIT[q.kind];
    let now = picked.get(q.id) ?? firstReply(fit, (r) => !!B.replyLock(s, r));
    if (now && B.replyLock(s, now)) now = firstReply(fit, (r) => !!B.replyLock(s, r));
    const cards = new Map<ReplyKind, HTMLElement>();
    const w = uxInfo({
      from: row,
      cls: 'is-tall',
      ico: 'mail',
      title: t(`${B.KIND_NAME[q.kind]()}・${name}`, `${B.KIND_NAME[q.kind]()}: ${name}`),
      lines: [B.inquiryText(q)],
      long: true,
      main: { label: t('返事を送る', 'Send reply'), ico: 'check', kind: first ? 'main' : undefined, onPick: (i) => go(i) },
    });
    const setNow = (r: ReplyKind, feel: boolean) => {
      now = r;
      picked.set(q.id, r);
      for (const [k, c] of cards) uxpSelect(c, k === r, feel && k === r);
    };
    const opts = el('div.uxb-replies', { role: 'group', 'aria-label': t('返事を選ぶ', 'Choose a reply') });
    for (const r of REPLIES) {
      const lock = B.replyLock(s, r);
      const gain = Math.round(B.replyGain(s, q, r));
      const item = B.swapItem(s);
      const cost = r === 'refund' ? uxpPrice(B.refundCost(s)) : r === 'swap' ? el('span.uxb-dim', bDim('box'), item ? `${B.skuName(item)} ×${B.CS.swapUnits}` : t('在庫なし', 'No stock')) : null;
      const c = uxpCard({
        name: B.REPLY_NAME[r](),
        tags: r === fit ? uxTape(t('合う', 'Fits'), 'amber') : null,
        desc: el(`span.uxb-gain${r === fit ? '' : '.is-off'}`, bIcon('up', { color: r === fit ? '#36e08b' : '#97a1cf', scale: 1 }), t(`満足度 +${gain}`, `Satisfaction +${gain}`)),
        foot: [cost],
        onTap: lock ? () => uxSfx('deny') : () => setNow(r, true),
        off: !!lock,
        selected: now === r,
        cls: `uxb-reply${r === fit ? ' is-fit' : ''}`,
        attrs: { 'data-reply': r },
      });
      cards.set(r, c);
      opts.append(c);
    }
    if (now) setNow(now, false);
    w.body.append(opts);
    function go(info: { drop: () => void }) {
      if (!now || busy) return uxSfx('deny');
      const cur = ctx.s();
      const r = now;
      const gain = Math.round(B.replyGain(cur, q, r));
      const before = cur.money;
      if (B.reply(cur, q.id, r) != null) return uxSfx('deny');
      busy = true;
      picked.delete(q.id);
      info.drop();
      uxSfx('print');
      if (cur.money < before) payFx(row);
      ctx.save();
      const finish = () => {
        busy = false;
        ctx.toast(r === fit ? t(`喜んでくれた（満足度 +${gain}）`, `The customer is happy (satisfaction +${gain})`) : t(`返事をした（満足度 +${gain}）`, `Replied (satisfaction +${gain})`));
        done(ctx);
      };
      if (isCalm()) finish();
      else later(Math.round(REPLY_DONE_MS / 3), finish);
    }
  }
}

// ---------------------------------------------------------------- 顧客満足度

/**
 * 束 R（R6a）：1 段目＝要点（満足度と様子）と「？」（上がるとき・下がるとき）・炎上の行・行（来店・ブランド力・推移・調査・奥義の予告）・
 * 問い合わせへのキー。2 段目＝推移の縦の棒・調査の見込み・奥義の文
 */
export function openSatUx(ctx: Ctx, hooks: CsHooks = {}) {
  sheet(ctx, t('顧客満足度', 'Customer satisfaction'), null, 'uxb-satpage', (host, s) => {
    const v = B.satOf(s);
    const C = B.csOf(s);
    const tone = satTone(v);
    const info = (row: HTMLElement, o: Omit<Parameters<typeof uxInfo>[0], 'from'>) => uxInfo({ cls: 'is-tall', ...o, from: row });
    const how = [
      t(`合う返事 +${B.CS.good}（合わない +${B.CS.ok}）・期限切れ −${Math.abs(B.CS.ignore)}／件。`, `Fitting reply +${B.CS.good} (others +${B.CS.ok}); expired −${Math.abs(B.CS.ignore)} each.`),
      t(`月の締めごとに ${B.CS.start} へ ${pct(B.CS.drift)} ずつ戻る。`, `Each close it drifts ${pct(B.CS.drift)} back toward ${B.CS.start}.`),
      t(`Uncommon からの町の来店は 100 で +${pct(B.CS.up)}・0 で −${pct(B.CS.down)}。`, `Visits in Uncommon+ towns: +${pct(B.CS.up)} at 100, −${pct(B.CS.down)} at 0.`),
      t(`${B.CS.brandHi} 以上で月にブランド力 +1、${B.CS.brandLo} 以下で −1。`, `Brand +1/month at ${B.CS.brandHi}+, −1 at ${B.CS.brandLo} or less.`),
      t(`品切れ ${B.FLAME.outDays} 日以上・期限切れ ${B.FLAME.ignored} 件以上の月が 2 か月続くと炎上（1 か月目は炎上のおそれ）。`, `${B.FLAME.outDays}+ sell-out days or ${B.FLAME.ignored}+ expired inquiries two months running cause a backlash (warned first).`),
    ];
    put(
      host,
      el(
        'div.uxb-cs-top',
        { 'data-focus': 'cs-sat' },
        el('span.uxb-cs-k', t('満足度', 'Satisfaction')),
        num(String(Math.round(v)), `uxb-cs-v.is-${tone || 'mid'}`),
        state(tone === 'bad' ? 'bad' : tone, satSay(v)),
        uxHelp(t('上がるとき・下がるとき', 'What moves it'), how),
      ),
    );
    const rows: HTMLElement[] = [];
    const flame = flameRow(ctx, s);
    if (flame) rows.push(flame);
    // 効き目（押して開く物は無いので、行ではなく数字の表）
    host.append(
      uxFacts([
        [t('来店（リピーター）', 'Visits (regulars)'), B.csOn(s) ? `${signed1((B.repeatMul(s) - 1) * 100)}%` : t('効かない', 'No effect')],
        ...(s.cs?.flame ? [[t('炎上', 'Backlash'), `${signed1((B.visitMul(s) / B.repeatMul(s) - 1) * 100)}%`] as [string, string]] : []),
        [t('ブランド力（月の締め）', 'Brand (monthly close)'), v >= B.CS.brandHi ? '+1' : v <= B.CS.brandLo ? '−1' : '±0'],
      ]),
    );
    const hist = B.satHist(s.reports);
    if (hist.length) {
      const d = hist.length >= 2 ? hist[hist.length - 1].v - hist[hist.length - 2].v : 0;
      rows.push(
        uxRow({
          ico: bIcon('bars', { scale: 2 }),
          name: t('月の締めの満足度', 'At each close'),
          value: hist.length >= 2 ? `${d >= 0 ? '+' : '−'}${Math.abs(d)}` : null,
          attrs: { 'data-sat': 'hist' },
          onPick: (row) =>
            info(row, { ico: 'bars', title: t('月の締めの顧客満足度', 'Satisfaction at each close'), lines: [t(`${B.CS.brandHi} 以上（緑）でブランド力 +1、${B.CS.brandLo} 以下（赤）で −1。`, `Brand +1 at ${B.CS.brandHi}+ (green), −1 at ${B.CS.brandLo} or less (red).`)] }).body.append(
              histBars(hist.map((x, k) => ({ label: B.monLab(x.month), value: x.v, kind: k === hist.length - 1 ? 'main' : x.v <= B.CS.brandLo ? 'bad' : x.v >= B.CS.brandHi ? 'good' : '', text: String(Math.round(x.v)) })), { max: 100, height: 132 }),
            ),
        }),
      );
    }
    if (s.skills.includes('cs_survey')) {
      const n = C.inbox.length;
      const good = Math.min(100, Math.round(v + n * B.CS.good * B.careMul(s) + (B.CS.start - (v + n * B.CS.good * B.careMul(s))) * B.CS.drift));
      const bad = Math.max(0, Math.round(v + n * B.CS.ignore + (B.CS.start - (v + n * B.CS.ignore)) * B.CS.drift));
      rows.push(uxRow({ ico: bIcon('list', { scale: 2 }), name: t('調査', 'Survey'), value: good, onPick: (row) => info(row, { ico: 'list', title: t('調査', 'Survey'), facts: [[t(`${n} 件に合う返事`, `Answer all ${n}`), String(good)], [t('放っておく', 'Ignore'), String(bad)]] }) }));
    }
    const ms = [...B.CS_MASTERY(), ...(B.CROSS_MKT_CS() ? B.CROSS_MKT_CS().split('\n') : [])].map((x) => noEmoji(x));
    rows.push(uxRow({ ico: bIcon('lock', { scale: 2, color: '#97a1cf' }), name: t('奥義の予告', 'Masteries (preview)'), dim: true, onPick: (row) => info(row, { ico: 'lock', title: t('奥義と掛け合わせ（予告）', 'Masteries & cross panels (preview)'), facts: masteryFacts(ms) }) }));
    host.append(uxRows(rows));
    if (hooks.inbox) host.append(key(t(`問い合わせ（${C.inbox.length} 件）`, `Inquiries (${C.inbox.length})`), () => hooks.inbox!(), { kind: C.inbox.length ? 'main' : '', ico: 'next', cls: 'uxb-wide' }));
    host.append(el('div.uxb-acts', hooks.skills ? key(t('CS のパネル', 'Support panels'), () => hooks.skills!(), { ico: 'star', kind: 'weak' }) : null, hooks.pr ? key(t('広報（火消し）', 'PR (damage control)'), () => hooks.pr!(), { kind: 'weak' }) : null));
  });
}

// ---------------------------------------------------------------- 市場の見通し（先読み）

/**
 * 束 R（R6a）：1 段目＝「？」・宣伝の打ち時の行（すぐ打てる宣伝は行に「打つ」）・需要の見通しの行（商品・いまのニーズ・真似される印）・
 * 他社の売れ筋の行。2 段目＝打ち時のわけ／商品の月ごとのニーズ・他社の数・特許／他社の売れ筋の順位（横の棒）
 */
export function openForecastUx(ctx: Ctx, hooks: { skills?: () => void; ads?: () => void } = {}) {
  sheet(ctx, t('市場の見通し', 'Market outlook'), null, 'uxb-fore', (host, s) => {
    const f = B.forecast(s);
    const info = (row: HTMLElement, o: Omit<Parameters<typeof uxInfo>[0], 'from'>) => uxInfo({ cls: 'is-tall', ...o, from: row });
    const help = [
      t('需要の伸び（月 +1.5%）と、他社が真似してくるまでの月から読む見通し。', 'Read from demand growth (+1.5%/mo) and when rivals copy you.'),
      B.horizon(s) === 1 ? t('見通せるのは 1 か月先まで。マーケのパネルで先まで見える。', 'You see 1 month ahead. Marketing panels show more.') : B.horizon(s) === 2 ? t('「需要の読み」（パネル）で 3 か月先と真似の予報。', 'Demand modeling (panel) adds a 3rd month and copy forecasts.') : t(`${f.h} か月先まで見えている。`, `You see ${f.h} months ahead.`),
    ];
    host.append(el('div.uxb-fore-top', el('span.uxb-cs-k', t(`${f.h} か月先まで`, `${f.h} mo ahead`)), uxHelp(t('市場の見通し', 'Market outlook'), help)));
    // 宣伝の打ち時
    const tips: HTMLElement[] = [];
    // 同じ宣伝の打ち時は 1 行にまとめる（わけは説明の窓に 2 つまで）
    const seen = new Map<string, string[]>();
    for (const x of f.hints) if (x.ad) seen.set(x.ad, [...(seen.get(x.ad) ?? []), noEmoji(x.text)]);
    const used = new Set<string>();
    for (const x of f.hints) {
      if (x.ad && used.has(x.ad)) continue;
      if (x.ad) used.add(x.ad);
      const why = x.ad ? (seen.get(x.ad) ?? []).slice(0, 2) : [noEmoji(x.text)];
      const ad = x.ad ? B.ADS.find((a) => a.id === x.ad) : null;
      const can = !!ad && x.kind !== 'copy' && (s.ads[ad.id] ?? 0) <= 0;
      const run = () => {
        if (!ad) return;
        if (ctx.s().money < ad.cost) return (uxSfx('deny'), ctx.toast(t(`あと ${B.money(ad.cost - ctx.s().money)} 足りない`, `${B.money(ad.cost - ctx.s().money)} short`)));
        if (B.runAd(ctx.s(), ad.id) != null) return uxSfx('deny');
        ctx.toast(t(`${ad.name}を始めた`, `Started ${ad.name}`));
        payFx(host);
        done(ctx);
      };
      tips.push(
        uxRow({
          ico: bIcon(x.kind === 'calm' ? 'info' : 'horn', { scale: 2, color: x.kind === 'calm' ? '#97a1cf' : '#ffb81f' }),
          name: can && ad ? ad.name : noEmoji(x.text),
          lamp: x.kind === 'calm' ? null : { kind: 'cyan', on: true, blink: true },
          cls: `uxb-hintrow${x.kind === 'calm' ? '' : ' is-hot2'}`,
          onPick: (row) => info(row, { ico: 'horn', title: t('宣伝の打ち時', 'When to advertise'), lines: why, long: true, facts: can && ad ? [[t('費用', 'Cost'), `${B.fmt(ad.cost)} G`]] : undefined, main: can && ad ? { label: t(`${ad.name}を打つ`, `Run ${ad.name}`), kind: 'main', onPick: (i) => (i.drop(), run()) } : undefined }),
        }),
      );
    }
    host.append(el('div', { 'data-focus': 'mk-hints' }, bHead(t('宣伝の打ち時', 'When to advertise'), { ico: 'horn' }), uxRows(tips)));
    // 需要の見通し：商品ごと（いまのニーズ・先の月・他社）
    const rows = f.rows.slice(0, 10);
    const items = rows.map((r) =>
      uxRow({
        ico: bIcon(r.mine ? 'star' : 'box', { scale: 2, color: r.mine ? '#ffb81f' : '#97a1cf' }),
        name: r.name,
        value: B.fmt(r.demand[0]),
        lamp: r.copyIn != null ? { kind: r.copyIn <= 1 ? 'bad' : '', on: true, blink: r.copyIn <= 1, text: t(`${r.copyIn} か月`, `${r.copyIn} mo`) } : r.patent > 0 ? { ico: 'lock' } : null,
        cls: `uxb-forerow${r.mine ? ' is-mine' : ''}`,
        onPick: (row) => {
          const facts: [string, string][] = [[t('いま', 'Now'), B.fmt(r.demand[0])], ...r.demand.slice(1, 3).map((d, k) => [t(`${k + 1} か月後`, `+${k + 1} mo`), B.fmt(d)] as [string, string]), [t('他社', 'Rivals'), t(`${r.sellers} 社`, `${r.sellers}`)]];
          const lines: string[] = [];
          if (r.copyIn != null) lines.push(t(`${r.copyIn} か月で真似されそう。`, `Copied in ~${r.copyIn} mo.`));
          if (r.patent > 0) lines.push(t(`特許で真似されない（あと ${r.patent} か月）。`, `Patented (${r.patent} mo left).`));
          if (r.topOf.length && lines.length < 2) lines.push(t(`${r.topOf.slice(0, 2).join('・')}の売れ筋。`, `Best-seller of ${r.topOf.slice(0, 2).join(', ')}.`));
          info(row, { title: r.name, lines, facts });
        },
      }),
    );
    host.append(el('div', { 'data-focus': 'mk-fore' }, bHead(t('需要の見通し', 'Demand outlook'), { ico: 'scope' }), uxRows(items)));
    // 他社の売れ筋（順位だけは横の棒）
    if (f.rivals.length) {
      const mine = s.reports[s.reports.length - 1]?.revenue ?? null;
      const rb = B.rivalBars(f.rivals, mine, (k) => B.PRODUCT[k]?.name ?? k);
      const max = Math.max(1, ...rb.map((b) => b.v));
      host.append(
        uxRows([
          uxRow({
            ico: bIcon('shop', { scale: 2 }),
            name: t('他社の売れ筋', 'Rivals’ best-sellers'),
            value: t(`${f.rivals.length} 社`, `${f.rivals.length}`),
            onPick: (row) => info(row, { ico: 'shop', title: t('他社の売れ筋', 'Rivals’ best-sellers') }).body.append(el('div.uxp-ranks', rb.slice(0, 6).map((b, n) => uxpRank({ n: n + 1, name: b.name, value: `${B.fmt(b.v)} G`, ratio: b.v / max, me: b.me, note: b.item ? t(`売れ筋：${b.item}`, `Best: ${b.item}`) : undefined })))),
          }),
        ]),
      );
    }
    if (hooks.skills) host.append(key(t('マーケのパネル', 'Marketing panels'), () => hooks.skills!(), { ico: 'star', kind: 'weak' }));
  });
}

// ---------------------------------------------------------------- 広報と企業の格

/**
 * 束 R（R6a）：1 段目＝要点（企業の格：星と名前）と「？」（格の効き目）・次の格の行・炎上の行・発表できるニュースの行（いちばん上だけ行に「発表する」）・
 * 奥義の予告。2 段目＝格の段と目盛り／ニュースの種類・ブランド力・費用と「発表する」
 */
export function openPrUx(ctx: Ctx, hooks: CsHooks = {}) {
  sheet(ctx, t('広報と企業の格', 'PR & standing'), null, 'uxb-pr', (host, s) => {
    const g = B.gradeOf(s);
    const nx = B.gradeNext(s);
    const names = B.GRADE_NAME();
    const stars = gradeStars(g, B.GRADE.at.length - 1);
    const info = (row: HTMLElement, o: Omit<Parameters<typeof uxInfo>[0], 'from'>) => uxInfo({ cls: 'is-tall', ...o, from: row });
    put(
      host,
      el(
        'div.uxb-grade.uxb-pr-top',
        { 'data-focus': 'mk-grade' },
        el('span.uxb-stars', { role: 'img', 'aria-label': `${g}/${stars.length}` }, stars.map((on) => bIcon('star', on ? { color: '#ffb81f', hi: '#ffe394', lo: '#b8650d', scale: 2 } : { color: '#3a4266', hi: '#4a5486', lo: '#20253d', scale: 2 }))),
        el('b', B.gradeName(g)),
        uxHelp(t('企業の格', 'Company standing'), [
          t(`Rare の町の商圏で、自社の店の集客力 +${pct(B.gradeArea(s) - 1)}（段ごとに +${pct(B.GRADE.area)}）。`, `Rare-town trade areas: your store pull +${pct(B.gradeArea(s) - 1)} (+${pct(B.GRADE.area)} per step).`),
          t(`雇える候補 +${B.gradeHire(s)} 人（地域の有名店で +1・世界ブランドで +2）。`, `Hiring candidates +${B.gradeHire(s)} (Regional name +1, Global brand +2).`),
          t('カリスマ度（雇えるレアリティ）とは別の軸。', 'Separate from charisma (which rarities you can hire).'),
          t(`ニュースは ${B.PR.keep} 日で古くなる（${B.PR.max} 件まで）。発表は ${B.PR.cool} 日に 1 回。`, `News goes stale after ${B.PR.keep} days (keeps ${B.PR.max}). One release every ${B.PR.cool} days.`),
        ]),
      ),
    );
    const rows: HTMLElement[] = [];
    rows.push(
      uxRow({
        ico: bIcon('star', { scale: 2 }),
        name: nx ? t(`次の格「${nx.name}」`, `Next: ${nx.name}`) : t('いちばん上の格', 'Top standing'),
        value: nx ? t(`あと ${nx.need}`, `${nx.need} to go`) : null,
        attrs: { 'data-pr': 'grade' },
        onPick: (row) => {
          const gm = uxMeter(nx ? Math.max(0, 1 - nx.need / Math.max(1, B.GRADE.at[Math.min(g + 1, B.GRADE.at.length - 1)] - B.GRADE.at[g])) : 1);
          const w = info(row, { ico: 'star', title: t('企業の格', 'Company standing'), lines: [nx ? t(`次の格までブランド力 あと ${nx.need}。`, `${nx.need} more brand to the next step.`) : t('いちばん上の格。', 'Top standing.')], facts: [[t('格に数えるブランド力', 'Counted brand'), String(B.gradeBrand(s))]] });
          w.body.append(el('div.uxb-grade-steps', names.map((n, k) => el(`span.uxb-grade-step${k <= g ? '.is-on' : ''}${k === g ? '.is-now' : ''}`, uxLamp('', k <= g, k === g), el('b', n), el('span.uxb-dim', bDim('star'), num(B.GRADE.at[k]))))), gm.el);
        },
      }),
    );
    const flame = flameRow(ctx, s);
    if (flame) rows.push(flame);
    host.append(uxRows(rows));
    // 良いニュースを発表する
    const pr = el('div.uxb-list', { 'data-focus': 'mk-pr' }, bHead(t('よいニュースを発表する', 'Release good news'), { ico: 'horn' }));
    if (!B.prOn(s)) pr.append(bEmpty(t('広報は Uncommon の町に出店してから', 'PR opens in Uncommon towns'), { ico: 'horn' }));
    else {
      const wait = B.prWait(s);
      const list = B.newsOf(s);
      const cost = B.prCost(s);
      if (!list.length) pr.append(bEmpty(t('いまは発表できるニュースがありません', 'No news to announce right now'), { ico: 'horn' }));
      const news: HTMLElement[] = [];
      list.forEach((x, n) => {
        // 束 R（R9c）：発表できるのは 1 件目だけなので、一覧は 1 件と「ほかのニュース N」の 1 行（4 件並ぶと 1 画面 150 字をこえた）
        if (list.length > 2 && n >= 1) return;
        const lock = B.prLock(s);
        const st = uxpStamp(t('発表済', 'Announced'));
        let row!: HTMLElement;
        const publish = () => {
          if (B.prLock(ctx.s()) === 'money') return (uxSfx('deny'), ctx.toast(t(`あと ${B.money(cost - ctx.s().money)} 足りない`, `${B.money(cost - ctx.s().money)} short`)));
          const v = B.publish(ctx.s(), n);
          if (typeof v !== 'number') return uxSfx('deny');
          ctx.toast(t(`発表した！ ブランド力 +${v}`, `Announced! Brand +${v}`));
          payFx(row);
          st.hit(row);
          uxSfx('stamp');
          stampLater(() => done(ctx), 700);
        };
        row = uxRow({
          ico: bIcon('horn', { scale: 2, color: '#ffb81f' }),
          name: el('span', x.label, st.el),
          value: `+${B.prGain(s, x.kind)}`,
          key: n === 0 && !lock ? uxKey(t('発表する', 'Announce'), publish, { kind: 'main', cls: 'uxb-buykey', strong: true }) : null,
          cls: 'uxb-news',
          onPick: (r) => {
            const w = info(r, {
              ico: 'horn',
              title: x.label,
              lines: wait > 0 ? [t(`次の発表まで あと ${wait} 日。`, `Next release in ${wait} days.`)] : [],
              facts: [[t('種類', 'Kind'), B.PR_KIND_NAME[x.kind]()], [t('ブランド力', 'Brand'), `+${B.prGain(s, x.kind)}`], [t('費用', 'Cost'), `${B.fmt(cost)} G`]],
              main: lock && lock !== 'money' ? undefined : { label: t('発表する', 'Announce'), kind: lock ? undefined : 'main', onPick: (i) => (i.drop(), publish()) },
            });
            if (lock === 'money') w.body.append(uxpGap(s.money, cost).el);
          },
        });
        news.push(row);
      });
      // 4 件目からは 1 行にまとめる（押すと名前の一覧）
      if (list.length > 2) news.push(uxRow({ ico: bIcon('list', { scale: 2 }), name: t('ほかのニュース', 'More news'), value: list.length - 1, onPick: (row) => info(row, { ico: 'list', title: t('ほかのニュース', 'More news'), lines: list.slice(1).map((x) => x.label).slice(0, 4), long: true }) }));
      if (news.length) pr.append(uxRows(news));
    }
    const ms = [...B.MKT_MASTERY(), ...`${B.CROSS_MKT_CS()}\n${B.CROSS_HR_MKT()}`.split('\n').filter(Boolean)].map((x) => noEmoji(x));
    pr.append(uxRows([uxRow({ ico: bIcon('lock', { scale: 2, color: '#97a1cf' }), name: t('奥義の予告', 'Masteries (preview)'), dim: true, onPick: (row) => info(row, { ico: 'lock', title: t('奥義と掛け合わせ（予告）', 'Masteries & cross panels (preview)'), facts: masteryFacts(ms) }) })]));
    pr.append(el('div.uxb-acts', hooks.skills ? key(t('マーケのパネル', 'Marketing panels'), () => hooks.skills!(), { ico: 'star', kind: 'weak' }) : null, hooks.sat ? key(t('顧客満足度', 'Satisfaction'), () => hooks.sat!(), { kind: 'weak' }) : null));
    host.append(pr);
  });
}
