/**
 * 段 UIX3d：経営方針（方向 C「管制卓」。入のときだけ。docs/ISLAND_UIX.md「画面：方針」）。
 * 決まり・文・選べる方針は今の画面と同じ（policy.ts・policycards.ts の関数を同じ引数で）。
 * - 方針の札：同じ形の札（絵・名前・手法の要点・いまの効き目・副次効果）。今かかっている方針は「施行中」の札
 * - 選ぶのは選ぶ引き出し（下から出る板・押して選ぶ・下の主のキーで決める）。全社方針は枠の数まで選べる（選んだ数のランプ）
 * - 方針の画面（札）：全社方針（枠のランプ・施行中の札・特別なパネル「枠 +1」）・事業別の方針（部門の色の帯・部長の顔）・開放の一覧
 * - マインちゃんが 1 回だけ聞く窓：引き出しの上に、マインちゃんの一言（あとで決める＝今と同じ「バランスのまま」）
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxKey, uxLamp, uxTape } from '../parts';
import { uxSfx } from '../sound';
import { uxpCard, uxpDrawer, uxpEmpty, uxpHead, uxpSelect, uxpStamp } from '../sparts';
import { uxHelp, uxInfo, uxRow, uxRows } from '../win';
import type { Ctx } from '../../p1/screens';
import type { DeptId, PolicyDef } from '../../p1/data';
import type { P1State } from '../../p1/model';
import { Q } from './d-deps';
import { LITE, dDept, dFace, dIco, dText } from './d-kit';
import { kIcon } from './k-icons';
import './d-card.css';
import './d-pol.css';

const dot = () => t('・', ', ');
/** 方針の絵（仮の絵：絵文字の印をドットの絵に。表に無いものは旗） */
const polIco = (p: PolicyDef, o = LITE) => dIco(p.icon, { ...o, scale: 2 }, 'flag');

/** 方針の札（一覧のカードと同じ形）：絵・名前・手法の要点・いまの効き目・副次効果。施行中なら札 */
export function polCard(s: P1State, p: PolicyDef, o: { on?: boolean; rec?: boolean; fx?: 'now' | 'base' | 'power'; onTap?: (c: HTMLElement) => void; selected?: boolean; off?: boolean; right?: HTMLElement | null } = {}): HTMLElement {
  const P = Q.polKit;
  const fx = o.fx === 'base' ? [P.baseFxText(p)] : o.fx === 'power' ? Q.powerLines(s, p) : [P.polFxOf(s, p).map((f) => P.fxLine(f.k, f.v)).join(dot())];
  const st = o.on ? uxpStamp(t('施行中', 'In force'), { kind: 'good' }) : null;
  st?.show();
  const card = uxpCard({
    pic: el('span.uxd-pol-pic', polIco(p)),
    name: dText(p.name),
    tags: [st?.el ?? null, o.rec ? uxTape(el('b', t('推奨', 'Rec.')), 'amber') : null, p.kind === 'dept' ? dDept(p.dept) : null],
    foot: el('span.uxd-pol-fx', ...fx.filter(Boolean).map((x) => el('span.uxd-pol-fxl', kIcon('up', { ...LITE, color: '#36e08b' }), el('span', dText(x)))), el('span.uxd-pol-side', kIcon('scales', LITE), el('span', dText(P.sideText(p))))),
    right: o.right ?? null,
    onTap: o.onTap,
    selected: o.selected,
    off: o.off,
    cls: `uxd-pol-card${o.on ? ' is-on' : ''}`,
    attrs: { 'data-policy': p.id },
  });
  return card;
}

// ---------------------------------------------------------------- マインちゃんの問い（全社方針の 1 つ目）
/** 方針を選ぶ引き出し（時間が止まる）。mine：マインちゃんが聞く（1 回だけ）。then：閉じたあと（選んだ・あとで） */
export function openPolicyPickUx(ctx: Ctx, o: { mine?: boolean; then?: () => void } = {}) {
  const P = Q.polKit;
  const s = ctx.s();
  ctx.root.querySelector('.isl-pol')?.remove();
  const cur = P.corpOf(s)[0];
  let sel: string | null = cur ?? null;
  let done = false;
  const later = () => {
    if (o.mine) s.flags.policyAsked = true;
    ctx.save();
  };
  const dr = uxpDrawer({
    root: ctx.root,
    title: o.mine ? t('社長の価値観を聞かせて', 'Your values, please') : t('全社方針', 'Company policy'),
    ico: 'flag',
    cls: 'isl-pol uxd-pol-dr',
    note: t('提案の推奨と並びが、この方針で変わる。', 'This shapes which proposals are recommended and how they’re ordered.'),
    decide: { label: t('この方針にする', 'Set this policy'), onDecide: () => go() },
    side: uxKey(o.mine ? t('あとで決める', 'Decide later') : t('閉じる', 'Close'), () => dr.close(), { kind: 'weak', cls: 'isl-pol-later' }),
    onClose: () => {
      if (!done) later();
      o.then?.();
    },
  });
  if (o.mine) dr.body.append(el('div.uxd-pol-mine', dFace({ hero: null }, 64), el('div.uxd-pol-say', uxTape(el('b', t('マインちゃん', 'Mine-chan')), 'dark'), el('p', dText(P.askLine())))));
  const list = el('div.uxp-list.uxd-pol-list');
  const ids = P.POLICIES.filter((p) => p.kind === 'corp' && (P.START_IDS.includes(p.id) || P.isOpen(s, p.id))).map((p) => p.id);
  const cards: HTMLElement[] = [];
  for (const id of ids) {
    const p = P.POLICY_OF[id];
    const c = polCard(s, p, { on: id === cur, fx: 'base', selected: id === sel, onTap: () => pick(id, c) });
    cards.push(c);
    list.append(c);
  }
  dr.body.append(list);
  function pick(id: string, c: HTMLElement) {
    sel = id;
    cards.forEach((x) => uxpSelect(x, x === c, x === c));
    dr.setDecide({ on: true, name: dText(P.policyName(id)) });
  }
  if (sel) dr.setDecide({ on: true, name: dText(P.policyName(sel)) });
  function go() {
    if (!sel) return;
    done = true;
    P.setPolicy(ctx.s(), sel);
    ctx.sfx?.('tap');
    ctx.toast(t(`全社方針は「${P.policyName(sel)}」`, `Company policy set to “${P.policyName(sel)}”`));
    Q.after(ctx);
    dr.close();
  }
}

// ---------------------------------------------------------------- 受け箱の上の札
/** 経営企画の「受け箱」の上の 1 枚：いまの全社方針・事業別の方針の数と「方針を見る」 */
export function policyCardUx(ctx: Ctx): HTMLElement {
  const P = Q.polKit;
  const s = ctx.s();
  const corp = P.corpOf(s).map((id) => P.POLICY_OF[id]);
  const n = P.slotsOf(s);
  const free = corp.length < n && P.openPolicies(s, 'corp').length > corp.length;
  const gift = P.slotPending(s) > 0;
  const lamps = el('span.uxd-pol-slots', { role: 'img', 'aria-label': t(`全社方針 ${corp.length} / ${n} 枠`, `Company ${corp.length} / ${n}`) }, Array.from({ length: n }, (_, i) => uxLamp('good', i < corp.length)), el('span.ux-num', `${corp.length}/${n}`));
  const go = uxKey(t('方針を見る', 'Policies'), () => Q.polOpenView(ctx), { kind: gift ? 'main' : '', cls: `uxd-pol-go isl-pol-change${gift ? ' is-glow' : ''}`, ico: 'flag' });
  return el(
    'div.uxd-polbox.ux-root',
    uxpHead(t('経営方針', 'Management policy'), { kind: 'amber', ico: 'flag', right: lamps }),
    el('div.uxd-polbox-row', el('div.uxd-polbox-cur', ...corp.map((p) => el('span.uxd-polbox-p', polIco(p), el('b', dText(p.name))))), go),
    el('p.uxd-polbox-n', t(`事業別 ${P.presDepts(s).filter((d) => P.deptPolicyOf(s, d)).length} 部門・選べる方針 ${P.openPolicies(s).length} / ${P.POLICIES.length}`, `${P.presDepts(s).filter((d) => P.deptPolicyOf(s, d)).length} division policies · ${P.openPolicies(s).length} / ${P.POLICIES.length} unlocked`)),
    gift ? el('p.uxd-polbox-gift', uxLamp('', true, true), kIcon('gift', { ...LITE, color: '#ffb81f' }), t('全社方針の枠 +1 が受け取れます', 'A free +1 policy slot is ready')) : free ? el('p.uxd-polbox-free', uxLamp('cyan', true), t('空いた枠があります', 'A slot is free')) : null,
  );
}

// ---------------------------------------------------------------- 方針の画面
const TIER_EN: Record<string, string> = { C: 'Common', U: 'Uncommon', R: 'Rare', E: 'Epic', L: 'Legendary' };
/** 方針の説明（束 R）：「手法：中身」の 1 文を、手法と中身の 2 行に */
export function noteLines(note: string): string[] {
  const n = dText(note);
  const i = n.search(/[：:]/);
  return i > 0 ? [n.slice(0, i).trim(), n.slice(i + 1).trim()].filter(Boolean) : [n];
}
/** 副次効果の 1 つ（「経理の士気 +3」）を表の行［名前, 値］に。値の形でなければ名前だけ */
export function sideFact(x: string): [string, string] {
  const m = x.trim().match(/^(.*?)\s*([+−-][\d.]+%?|×[\d.]+|▼)$/);
  return m ? [m[1], m[2]] : [x.trim(), ''];
}
/** 方針の画面（札の中身）。器は今の札（open）のまま。束 R：一覧の窓（絵・名前・効き目の数字 1 つ）→ 押すと説明の窓 */
export function policyViewBody(ctx: Ctx, body: HTMLElement) {
  const P = Q.polKit;
  const s = ctx.s();
  body.classList.add('isl-pv', 'uxd-pv', 'ux-root');
  const lock = P.meetingsOn(s);
  /** 効き目の表：主要な効き目（いまの強さ）と副次効果 */
  const facts = (p: PolicyDef, now: boolean): [string, string][] => [
    ...(now ? P.polFxOf(s, p).map((f) => [dText(P.fxName(f.k)), P.fxVal(f.k, f.v)] as [string, string]) : p.fx.map((f) => [dText(P.fxName(f.k)), P.fxVal(f.k, f.v)] as [string, string])),
    ...dText(P.sideText(p))
      .split(dot())
      .filter(Boolean)
      .map(sideFact),
  ];
  /** 行の数字：主要な効き目の 1 つ目 */
  const fxNum = (p: PolicyDef) => {
    const f = P.polFxOf(s, p)[0];
    return f ? P.fxVal(f.k, f.v) : null;
  };
  const polInfo = (p: PolicyDef, row: HTMLElement, o: { now?: boolean; main?: Parameters<typeof uxInfo>[0]['main']; locked?: boolean } = {}) =>
    uxInfo({
      ico: o.locked ? kIcon('lock', { ...LITE, scale: 2 }) : polIco(p),
      title: dText(p.name),
      lines: o.locked ? [dText(P.openText(s, p))] : noteLines(p.note),
      facts: o.locked ? [] : facts(p, !!o.now),
      main: o.main,
      from: row,
    });
  // 全社方針：見出し（枠のランプ＝要点）・選び直す・「？」
  const n = P.slotsOf(s);
  const corp = P.corpOf(s);
  const lamps = el('span.uxd-pol-slots', Array.from({ length: n }, (_, i) => uxLamp('good', i < corp.length)), el('span.ux-num', `${corp.length}/${n}`));
  const help = uxHelp(t('経営方針', 'Policies'), [
    lock ? t('方針は毎年、年初の経営会議で決める。空いた枠と方針の無い部門は、いつでも埋められる。', 'Policies are set at each opening board meeting. Empty slots and divisions without one can be filled anytime.') : t('方針はいつでも変えられる。Rare からは年初の経営会議で決める。', 'You can change policies anytime. From Rare, they’re set at the opening board meeting.'),
    t('主な効き目は＋だけ。部門のレベルと部長の能力で強くなる。副次効果には＋も−もある。', 'Main effects are positive and grow with division level and the head’s ability. Side effects cut both ways.'),
    t('枠は上のランクの町に初めて進出するたびに 1 つ増える（Legendary で 5 つ）。', 'You gain a slot each time you first reach a higher-rank town (5 at Legendary).'),
  ]);
  body.append(uxpHead(t('全社方針', 'Company'), { kind: 'amber', ico: 'flag', note: lamps, right: el('span.uxd-pv-keys', help, uxKey(t('選び直す', 'Choose'), () => Q.polOpenCorp(ctx), { cls: 'uxd-pv-pick isl-pv-pick' })) }));
  const rows: HTMLElement[] = [];
  for (const id of corp) {
    const p = P.POLICY_OF[id];
    rows.push(uxRow({ ico: polIco(p), name: dText(p.name), value: fxNum(p), lamp: 'good', attrs: { 'data-policy': p.id }, onPick: (row) => polInfo(p, row, { now: true }) }));
  }
  for (let k = corp.length; k < n; k++) rows.push(uxRow({ ico: 'flag', name: t('空き', 'Free slot'), lamp: { kind: 'cyan', on: true, blink: true }, cls: 'uxd-pv-free', onPick: () => Q.polOpenCorp(ctx) }));
  // 特別なパネル「全社方針の枠 +1」
  const tier = P.slotNextTier(s);
  if (tier) {
    rows.push(
      uxRow({
        ico: kIcon('gift', { ...LITE, color: '#ffb81f', scale: 2 }),
        name: t('枠 +1', 'Slot +1'),
        lamp: { kind: '', on: true, blink: true },
        cls: 'uxd-pv-gift',
        onPick: (row) =>
          uxInfo({
            ico: kIcon('gift', { ...LITE, color: '#ffb81f', scale: 2 }),
            title: t('全社方針の枠 +1', 'Company policy slot +1'),
            lines: [t(`${TIER_EN[tier]} の町に進出した特典。お金も RP も要らない。`, `Reward for reaching a ${TIER_EN[tier]} town. Free.`)],
            facts: [[t('枠', 'Slots'), `${n} → ${n + 1}`]],
            from: row,
            main: {
              label: t('受け取る', 'Claim'),
              cls: 'uxd-pv-claim isl-pv-gift',
              onPick: (info) => {
                const m = P.claimSlot(s);
                if (m == null) return;
                info.drop();
                ctx.sfx?.('okay');
                ctx.toast(t(`全社方針の枠が ${m} つに`, `${m} company policy slots`));
                ctx.save();
                Q.after(ctx);
                Q.polOpenView(ctx);
              },
            },
          }),
      }),
    );
  }
  // まだの枠：1 行にまとめる（押すと、枠ごとの開き方の表）
  const locked = P.slotLocked(s).filter((x) => x.n > n + P.slotPending(s));
  if (locked.length) {
    const span = locked.length > 1 ? `${locked[0].n}〜${locked[locked.length - 1].n}` : `${locked[0].n}`;
    rows.push(
      uxRow({
        ico: 'lock',
        name: t(`${span} 枠目`, `Slot ${span}`),
        dim: true,
        cls: 'uxd-pv-lock',
        onPick: (row) =>
          uxInfo({
            ico: 'lock',
            title: t('まだの枠', 'Locked slots'),
            lines: [t('上のランクの町に初めて進出すると開く。', 'Opens when you first reach a higher-rank town.')],
            facts: locked.map((x) => [t(`${x.n} 枠目`, `Slot ${x.n}`), x.why ? dText(x.why) : TIER_EN[x.tier]] as [string, string]),
            from: row,
          }),
      }),
    );
  }
  body.append(uxRows(rows));
  // 事業別の方針：部門ごとに 1 行（部門の札・方針の名前・効き目の数字）
  body.append(uxpHead(t('事業別', 'Divisions'), { kind: 'amber', ico: 'list' }));
  const ds = P.presDepts(s);
  if (!ds.length) body.append(uxpEmpty(t('まだありません', 'None yet'), { ico: 'flag', sub: t('スキルツリーの「経営方針」と石板で開く', 'Unlock via “Policy” panels and tablets') }));
  const drows: HTMLElement[] = [];
  for (const d of ds) {
    const id = P.deptPolicyOf(s, d);
    const p = id ? P.POLICY_OF[id] : null;
    const H = Q.headOf(s, d);
    const can = P.canSetDept(s, d) || !lock;
    const pick = () => Q.polOpenDept(ctx, d);
    const row = uxRow({
      ico: p ? polIco(p) : 'flag',
      // 束 R（R9a）：行の名前は部門だけ（方針の名前は絵と、行を押した説明の窓の題で。字を減らす）
      name: el('span.uxd-pv-dn', dDept(d)),
      value: p ? fxNum(p) : null,
      dim: !p,
      cls: 'uxd-pv-dept isl-pv-dept',
      attrs: { 'data-dept': d },
      onPick: (r) => {
        if (!p) return can ? pick() : uxInfo({ ico: 'flag', title: Q.DEPT[d].name, lines: [t('年初の経営会議で決める。', 'Set at the opening board meeting.')], from: r });
        const fs = facts(p, true).slice(0, 4);
        fs.push([t('部長', 'Head'), H ? Q.heroNm(H.hero) : t('なし', 'None')]);
        uxInfo({ ico: polIco(p), title: dText(p.name), lines: noteLines(p.note), facts: fs, main: can ? { label: t('変える', 'Change'), ico: 'flag', onPick: (i) => (i.drop(), pick()) } : undefined, from: r });
      },
    });
    row.style.setProperty('--d', Q.DEPT[d].color);
    drows.push(row);
  }
  if (drows.length) body.append(uxRows(drows));
  // 開放の一覧：1 行（押すと、絵と名前の棚の窓。棚の札を押すとその方針の説明の窓。「一覧」で棚へもどる）
  const shelf = (row: HTMLElement) => {
    const info = uxInfo({ ico: 'list', title: t('開いた方針', 'Unlocked policies'), from: row, cls: 'is-tall uxd-pv-shelf' });
    const cells = P.POLICIES.map((p) => {
      const ok = P.isOpen(s, p.id);
      return uxRow({
        ico: ok ? polIco(p) : 'lock',
        name: dText(p.name),
        dim: !ok,
        cls: `uxd-pv-item isl-pv-item ${ok ? 'is-open' : 'is-lock'}`,
        attrs: { 'data-policy': p.id },
        onPick: () =>
          uxInfo({
            ico: ok ? polIco(p) : kIcon('lock', { ...LITE, scale: 2 }),
            title: dText(p.name),
            lines: ok ? noteLines(p.note) : [dText(P.openText(s, p))],
            facts: ok ? facts(p, false) : [],
            side: { label: t('一覧', 'List'), onPick: () => shelf(row) },
            from: row,
          }),
      });
    });
    info.body.append(uxRows(cells, { grid: true }));
  };
  body.append(uxRows([uxRow({ ico: 'list', name: t('開いた方針', 'Unlocked'), value: `${P.openPolicies(s).length}/${P.POLICIES.length}`, cls: 'uxd-pv-open', onPick: shelf })]));
}
export function openPolicyViewUx(ctx: Ctx) {
  Q.open(ctx, t('経営方針', 'Management policy'), (body: HTMLElement) => policyViewBody(ctx, body));
}

// ---------------------------------------------------------------- 全社方針・事業別の方針を選ぶ引き出し
/** 全社方針を選ぶ（枠の数まで。会議が始まったあとは、いまの方針を外せない＝空いた枠を埋めるだけ） */
export function openCorpPickUx(ctx: Ctx) {
  const P = Q.polKit;
  const s = ctx.s();
  const n = P.slotsOf(s);
  const keep = P.meetingsOn(s) ? P.corpOf(s) : [];
  let pick = [...P.corpOf(s)];
  ctx.root.querySelector('.isl-pol')?.remove();
  const lamps = el('span.uxd-pol-slots');
  const dr = uxpDrawer({
    root: ctx.root,
    title: t('全社方針を選ぶ', 'Company policies'),
    ico: 'flag',
    cls: 'isl-pol uxd-pol-dr',
    note: keep.length ? t('いまの方針は年初の経営会議まで替えられない。空いた枠に足せる。', 'Current policies stay until the opening board meeting; fill empty slots.') : t('効き目は重なる。', 'Effects stack.'),
    decide: { label: t('決める', 'Set'), onDecide: () => go() },
    side: lamps,
  });
  const list = el('div.uxp-list.uxd-pol-list');
  const cards: HTMLElement[] = [];
  for (const p of P.openPolicies(s, 'corp')) {
    const c = polCard(s, p, {
      on: P.corpOf(s).includes(p.id),
      fx: 'now',
      selected: pick.includes(p.id),
      off: keep.includes(p.id),
      onTap: keep.includes(p.id)
        ? undefined
        : () => {
            if (pick.includes(p.id)) pick = pick.filter((x) => x !== p.id);
            else if (pick.length < n) pick.push(p.id);
            else pick = [...pick.slice(0, n - 1), p.id].filter((x, i, a) => a.indexOf(x) === i);
            for (const k of keep) if (!pick.includes(k)) pick.unshift(k);
            ctx.sfx?.('tap');
            draw(p.id);
          },
    });
    cards.push(c);
    list.append(c);
  }
  dr.body.append(list);
  function draw(hit?: string) {
    lamps.replaceChildren(...Array.from({ length: n }, (_, i) => uxLamp('good', i < pick.length)), el('span.ux-num', `${pick.length}/${n}`));
    cards.forEach((c) => uxpSelect(c, pick.includes(c.dataset.policy!), !!hit && c.dataset.policy === hit && pick.includes(hit)));
    dr.setDecide({ on: pick.length > 0, name: pick.map((x) => dText(P.policyName(x))).join(dot()) });
  }
  draw();
  function go() {
    if (P.canSetCorp(s, pick) && P.setCorp(s, pick)) {
      ctx.toast(t(`全社方針：${pick.map(P.policyName).join(dot())}`, `Company policies: ${pick.map(P.policyName).join(dot())}`));
      ctx.save();
      Q.after(ctx);
    }
    uxSfx('confirm');
    dr.close();
  }
}
/** 事業別の方針を選ぶ（推奨の札つき） */
export function openDeptPickUx(ctx: Ctx, d: DeptId) {
  const P = Q.polKit;
  const s = ctx.s();
  const cur = P.deptPolicyOf(s, d);
  const rec = P.recDept(s, d);
  ctx.root.querySelector('.isl-pol')?.remove();
  let sel: string | null = cur ?? rec ?? null;
  const dr = uxpDrawer({
    root: ctx.root,
    title: t(`${Q.DEPT[d].name}の方針`, `${Q.DEPT[d].name} policy`),
    ico: 'flag',
    cls: 'isl-pol uxd-pol-dr',
    decide: { label: t('この方針にする', 'Set this policy'), onDecide: () => go() },
    side: uxKey(t('閉じる', 'Close'), () => dr.close(), { kind: 'weak', cls: 'isl-pol-later' }),
  });
  const list = el('div.uxp-list.uxd-pol-list');
  const cards: HTMLElement[] = [];
  for (const p of P.openPolicies(s, 'dept', d)) {
    const c = polCard(s, p, { on: p.id === cur, rec: p.id === rec, fx: 'now', selected: p.id === sel, onTap: () => pick(p.id, c) });
    cards.push(c);
    list.append(c);
  }
  dr.body.append(list);
  function pick(id: string, c: HTMLElement) {
    sel = id;
    cards.forEach((x) => uxpSelect(x, x === c, x === c));
    dr.setDecide({ on: true, name: dText(P.POLICY_OF[id].name) });
  }
  if (sel) dr.setDecide({ on: true, name: dText(P.POLICY_OF[sel].name) });
  function go() {
    if (sel && P.setDept(s, d, sel)) {
      ctx.toast(t(`${Q.DEPT[d].name}は「${P.POLICY_OF[sel].name}」`, `${Q.DEPT[d].name} policy set to “${P.POLICY_OF[sel].name}”`));
      ctx.save();
      Q.after(ctx);
    }
    uxSfx('confirm');
    dr.close();
  }
}
