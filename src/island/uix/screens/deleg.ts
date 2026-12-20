/**
 * 段 UIX3d：任せる（方向 C「管制卓」。入のときだけ。docs/ISLAND_UIX.md「画面：任せる」）。
 * 決まり・文・押した先は今の画面と同じ（deleg.ts ほかを同じ引数で。部長の提案の「提案書を見る」は切り出した propSee）。
 * - 任せ先を選ぶ：選ぶ引き出し（ヒーローの札：顔・名前・レアリティ・Lv・出来・★・史実の適性・役目・いまの仕事・おすすめ）→ 下の主のキー
 * - 部門の担当：役目の札（事業部長・チームリーダー）に、ヒーローの札の並び。「おまかせ中」の札
 * - 部長の提案の受け箱：提案の札（部門の色の帯・顔・理由・見込み・費用・提案書を見る／却下／保留）
 * - 人事の「役目」の列：役目の札とヒーローの札
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxKey, uxLamp, uxMeter, uxTape, uxToggle } from '../parts';
import { uxpCard, uxpDrawer, uxpEmpty, uxpFace, uxpHead, uxpSelect } from '../sparts';
import type { Ctx } from '../../p1/screens';
import type { DeptId, DutyId } from '../../p1/data';
import type { P1State, Staff } from '../../p1/model';
import type { PickRole, Proposal, Role } from '../../p1/deleg';
import type { Left } from '../../p1/stage';
import { Q } from './d-deps';
import { LITE, dDept, dIco, dText } from './d-kit';
import { dotEmoji, kIcon } from './k-icons';
import './d-card.css';
import './d-deleg.css';
import { uxr } from './r-slots';
import { uxHelp, uxInfo, uxRow, uxRows } from '../win';

const stars = (n: number) => `${'★'.repeat(n)}${'☆'.repeat(3 - n)}`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
/** 役目の札（部長・リーダー・セクター長） */
function roleTape(r: Role): HTMLElement {
  const e = uxTape(el('b', dText(Q.delegKit.roleText(r))), r.kind === 'sector' ? 'amber' : r.kind === 'head' ? 'good' : '');
  e.classList.add('uxd-role-tape');
  return e;
}
/** 出来の計器（20 段）と字 */
function qMeter(q: number): HTMLElement {
  const m = uxMeter(Math.max(0, Math.min(1, q)), q >= 0.85 ? 'good' : '');
  return el('span.uxd-dl-q', m.el, el('b', dText(Q.delegKit.qText(q))));
}

// ---------------------------------------------------------------- 任せ先を選ぶ引き出し
export function pickForUx(ctx: Ctx, want: PickRole, title: string, current: number | null, onPick: (hero: number) => void, onClear?: () => void) {
  const K = Q.delegKit;
  const s = ctx.s();
  const dept: DeptId = want.kind === 'head' ? want.dept : K.DUTY[want.duty].dept;
  let showOthers = false;
  let sel: number | null = null;
  const clear =
    onClear && current != null
      ? uxKey(t('外す（自分に戻す）', 'Remove (back to you)'), () => {
          dr.drop();
          onClear();
        }, { kind: 'weak', cls: 'isl-pick-clear' })
      : null;
  const dr = uxpDrawer({
    root: ctx.root,
    title: dText(title),
    note: dText(K.pickNote(dept, want)),
    ico: 'people',
    cls: 'uxd-dl-dr',
    decide: { label: t('この人に任せる', 'Hand it to them'), onDecide: () => go() },
    side: clear,
  });
  const others = K.othersCount(s, want, current);
  const sw = uxToggle({ label: t('役目のある人も出す', 'Show heroes with roles'), value: false, onChange: (v) => ((showOthers = v), render()) });
  const grid = el('div.uxp-list.uxd-dl-list');
  dr.body.append(el('div.uxd-dl-others.isl-pick-others', sw.el, el('span', t(`役目のある人も出す（${others} 人）`, `Show heroes with roles (${others})`))), grid);
  function render() {
    grid.replaceChildren();
    const list = K.pickList(s, want, current, showOthers);
    const best = K.pickBest(list);
    if (!list.length) grid.append(uxpEmpty(t('選べる人がいません', 'Nobody available'), { ico: 'people' }));
    for (const { st, q, grey } of list) {
      const sn = Q.starOf(q, st.level ?? 1);
      const r = K.roleOf(st);
      const ft = K.fitTag(st.hero, dept);
      if (ft) dotEmoji(ft);
      const job = st.hero === current ? t('いまの担当', 'Current') : K.jobLabel(s, st);
      const card = uxpCard({
        pic: uxpFace(Q.heroIcon(st.hero, 64), { win: 56, off: grey }),
        name: dText(Q.heroNm(st.hero)),
        tags: [uxTape(el('b', st.rarity ?? 'C'), 'dark'), el('span.ux-num.uxd-dl-lv', `Lv ${st.level ?? 1}`), r ? roleTape(r) : null],
        desc: el('span.uxd-dl-pd', qMeter(q), el('span.uxd-dl-star', [0, 1, 2].map((i) => uxLamp('', i < sn)), el('span.ux-vh', stars(sn))), ft),
        foot: el('span.uxd-dl-job', st.task == null && !grey ? uxLamp('good', true) : uxLamp('', false), el('span', dText(job))),
        badge: st.hero === best ? t('マインちゃんのおすすめ', 'Mine-chan’s pick') : undefined,
        selected: false,
        off: grey,
        cls: `uxd-dl-pick${st.hero === current ? ' is-cur' : ''}`,
        attrs: { 'data-hero': String(st.hero), ...(st.hero === best ? { 'data-best': '1' } : {}) },
        onTap: (c) => {
          sel = st.hero;
          grid.querySelectorAll<HTMLElement>('.uxp-card').forEach((x) => uxpSelect(x, x === c, x === c));
          dr.setDecide({ on: true, name: dText(Q.heroNm(st.hero)) });
        },
      });
      grid.append(card);
    }
    // はじめにマインちゃんのおすすめを選んでおく（開いてすぐ主のキーで決められる：押す回数は今と同じ。UIX3a の選ぶ引き出しと同じ）
    sel = null;
    dr.setDecide({ on: false, name: null });
    const bc = best != null && best !== current ? grid.querySelector<HTMLElement>(`.uxp-card[data-hero="${best}"]:not(.is-off)`) : null;
    if (bc && best != null) {
      sel = best;
      uxpSelect(bc, true);
      dr.setDecide({ on: true, name: dText(Q.heroNm(best)) });
    }
  }
  render();
  function go() {
    if (sel == null) return;
    const hero = sel;
    dr.drop();
    onPick(hero);
    // 段 P2：着任のあいさつ（史実の調査のあるヒーロー）
    K.sayToast(ctx.toast, hero, 'greet', s.day);
  }
}

// ---------------------------------------------------------------- 部門の担当
/** 束 R（R4）：出来の内訳の表（説明の窓。5 行まで：出来・能力値・Lv・パッシブ・史実の適性か部長の下） */
function personFacts(st: Staff, dept: DeptId, q?: number): [string, string][] {
  const K = Q.delegKit;
  const p = K.qualityParts(st, dept);
  const out: [string, string][] = [
    [t('出来', 'Quality'), pct(q ?? p.total)],
    [t(`能力値（${K.deptAptName(dept)}）`, `${K.deptAptName(dept)}`), pct(p.base)],
    [t('Lv', 'Level'), `+${pct(p.lv)}`],
    [t('パッシブ', 'Passives'), `+${pct(p.passive)}`],
  ];
  if (q != null && q > p.total) out.push([t('部長の下', 'Under head'), `+${pct(q - p.total)}`]);
  else if (Math.abs(p.fit) >= 0.005) out.push([t('史実の適性', 'Historical fit'), `${p.fit > 0 ? '+' : '−'}${pct(Math.abs(p.fit))}`]);
  return out;
}
/** 置けないわけ（ランクで止まっている：「Rare の町を開くと置ける。」／理解度：「理解度 8 で置ける（いま 3・あと 5）」） */
function lockLine(left: Left, at: number, lv: number): string {
  const K = Q.delegKit;
  if (K.rankLocked(left)) {
    const r = dText(K.rankLockText(left));
    return /と$/.test(r) ? t(`${r}置ける。`, r) : r;
  }
  return t(`理解度 ${at} で置ける（いま ${lv}・あと ${left}）`, `Opens at understanding ${at} (now ${lv}, ${left} to go)`);
}
/** 顔の札（行の絵・説明の窓の大きい絵） */
const dFace = (hero: number, win: number) => uxpFace(Q.heroIcon(hero, 64), { win });

/**
 * 部門の担当の画面の中身（器は今の札 open のまま）。束 R（R4）：一覧の窓 → 説明の窓。
 * 1 段目：要点（部門と理解度）と「？」・事業部長の 1 行・業務ごとの 1 行（チームリーダー）。
 * 2 段目：行を押すと説明の窓（いまの担当・出来の内訳の表・置く／替える／外す）。空いた枠は、すぐ選ぶ引き出し。
 */
export function delegBody(ctx: Ctx, dept: DeptId, body: HTMLElement) {
  const K = Q.delegKit;
  const s = ctx.s();
  const d = Q.DEPT[dept];
  const lv = K.deptLevel(s, dept);
  body.classList.add('isl-dl', 'uxd-dl', 'ux-root');
  body.style.setProperty('--d', d.color);
  // ---- 要点：部門と理解度（と「？」：任せ方の説明）
  body.append(
    el(
      'div.uxd-dl-lvrow',
      dDept(dept),
      uxTape(el('b', t(`理解度 ${lv}`, `Understanding ${lv}`)), 'amber'),
      el('i.uxd-dl-gap'),
      uxHelp(t('任せ方', 'Delegating'), [
        dText(t(`${K.stageName(K.L0.leaderFrom)} の町を開くと、理解度 ${K.DELEG.leaderAt} で業務を 1 つずつチームリーダーに任せられる。`, `From a ${K.stageName(K.L0.leaderFrom)} town, at understanding ${K.DELEG.leaderAt} you can hand single tasks to team leaders.`)),
        dText(t(`${K.stageName(K.L0.headFrom)} の町を開くと、部門を丸ごと事業部長に任せられる。任せたあともいつでも外して手に戻せる。`, `From a ${K.stageName(K.L0.headFrom)} town, the whole department to a division head. You can take any of it back at any time.`)),
        t(`部長がいると業務がすべて自動で回り、月に 1 回、提案を持ってくる。部門の効果に小さな補正（出来しだい ±）。`, 'With a head, every task runs on its own and a proposal arrives monthly. A small ± to the department’s effects.'),
        t(`リーダーは部長の下で出来 +${Math.round(K.DELEG.q.underHead * 100)}%。`, `Leaders under a head get +${Math.round(K.DELEG.q.underHead * 100)}% quality.`),
        // 束 R（R9a）：業務ごとの細かい条件（1 業務 1 行）
        ...K.DEPT_DUTIES[dept].filter((id) => K.DUTY[id].more).map((id) => dText(t(`${K.DUTY[id].name}：${K.DUTY[id].more}`, `${K.DUTY[id].name}: ${K.DUTY[id].more}`))),
      ]),
    ),
  );
  // ---- 事業部長（1 行）
  const hl = K.headLeft(s, dept) ?? 0;
  const H = K.headOf(s, dept);
  const n = (s.deleg?.inbox ?? []).filter((p) => p.dept === dept).length;
  const headLock = !H && K.isLocked(hl);
  const headLockText = lockLine(hl, K.DELEG.headAt, lv);
  const setHead = (hero: number | null) => K.done(ctx, K.setHead(s, dept, hero), hero == null ? t('部長を外しました。この部門は手で回します', 'Head dismissed. You run this department by hand') : t(`${Q.heroNm(hero)}を${d.name}部長にしました！`, `${Q.heroNm(hero)} now heads ${d.name}!`));
  const headRow = uxRow({
    ico: H ? dFace(H.hero, 40) : kIcon(headLock ? 'lock' : 'people', LITE),
    name: H ? dText(Q.heroNm(H.hero)) : headLock ? t('まだ置けない', 'Not yet') : t('部長を置く', 'Place a head'),
    value: H ? pct(K.qualityParts(H, dept).total) : null,
    lamp: H ? { kind: 'good', on: true, text: t('おまかせ', 'On') } : null,
    dim: headLock,
    cls: 'uxd-dl-headrow',
    attrs: H ? { 'data-hero': H.hero } : {},
    onPick: (row) => {
      if (!H && !headLock) return K.pickHead(ctx, dept, null, (hero: number) => setHead(hero));
      if (!H) return uxInfo({ ico: 'lock', title: t('事業部長', 'Division head'), lines: [headLockText], from: row });
      uxInfo({
        ico: dFace(H.hero, 64),
        title: dText(Q.heroNm(H.hero)),
        lines: [t(`${d.name}を丸ごと任せている。今月の提案 ${n} 件。`, `Runs all of ${d.name}. Proposals this month: ${n}.`)],
        facts: personFacts(H, dept),
        from: row,
        cls: 'uxd-dl-info',
        main: { label: t('提案を見る', 'Proposals'), ico: 'note', cls: 'uxd-dl-props', onPick: (inf) => (inf.drop(), Q.delegOpenProps(ctx)) },
        side: K.isLocked(hl) ? undefined : { label: t('替える', 'Change'), onPick: (inf) => (inf.drop(), K.pickHead(ctx, dept, H.hero, (hero: number) => setHead(hero), () => setHead(null))) },
      });
    },
  });
  body.append(el('section.uxd-dl-role.isl-dl-head', uxpHead(t('事業部長', 'Division head'), { kind: 'amber', ico: 'people' }), uxRows([headRow], { cls: 'uxd-dl-rows' })));
  // ---- チームリーダー（業務ごとの 1 行）
  const duties = K.DEPT_DUTIES[dept];
  const ll = K.leaderLeft(s, dept) ?? 0;
  const lc = el('section.uxd-dl-role.isl-dl-leads', uxpHead(t('チームリーダー', 'Team leaders'), { kind: 'amber', ico: 'people' }));
  if (!duties.length) lc.append(uxpEmpty(t('任せられる業務はまだない', 'No tasks to hand to leaders yet'), { ico: 'people' }));
  else lc.append(uxRows(duties.map((id) => dutyRow(ctx, s, dept, id, K.isLocked(ll) ? lockLine(ll, K.DELEG.leaderAt, lv) : null)), { cls: 'uxd-dl-rows' }));
  body.append(lc);
}
/** 業務 1 行（絵・業務の名前・いまの出来・だれが回しているかの印）。押すと説明の窓（置く／替える／外す）。lock：置けないわけ */
function dutyRow(ctx: Ctx, s: P1State, dept: DeptId, id: DutyId, lock: string | null): HTMLElement {
  const K = Q.delegKit;
  const def = K.DUTY[id];
  const L = K.leaderOf(s, id);
  const r = K.runnerOf(s, id);
  const auto = !r && K.autoDuty(s, id);
  const stat = s.deleg?.stat[id];
  const who = L ? t('リーダー', 'Leader') : r ? t('部長', 'Head') : auto ? t('自動', 'Auto') : t('手で', 'By hand');
  const pick = () => K.pickFor(ctx, { kind: 'leader', duty: id }, t(`リーダー：${def.name}`, `Leader: ${def.name}`), L?.hero ?? null, (hero: number) => K.done(ctx, K.setLeader(s, id, hero), t(`${Q.heroNm(hero)}をリーダー（${def.name}）にしました！`, `${Q.heroNm(hero)} now leads ${def.name}!`)));
  return uxRow({
    ico: L ? dFace(L.hero, 40) : dIco(def.icon, LITE, 'gear'),
    name: dText(def.name),
    value: r ? pct(r.q) : null,
    lamp: { kind: L || r || auto ? 'good' : '', on: !!(L || r || auto), text: who },
    dim: !!lock && !L,
    cls: `uxd-dl-row${lock ? ' is-lock' : ''}`,
    attrs: { 'data-duty': id },
    onPick: (row) => {
      const lines = [dText(def.note)];
      if (!L && r) lines.push(t(`${Q.heroNm(r.st.hero)}部長がまとめて行う。`, `${Q.heroNm(r.st.hero)} (head) handles it.`));
      else if (!L && auto) lines.push(t('スキルツリーのパネルで自動。', 'Runs on its own (skill-tree panel).'));
      else if (lock && !L) lines.push(lock);
      const facts: [string, string][] = L ? personFacts(L, dept, r?.q).slice(0, 4) : [];
      if (r && stat) facts.push([t('今月', 'This month'), K.dutyLine({ id, hero: r.st.hero, by: r.by, q: r.q, acts: stat.acts, miss: stat.miss, n: stat.n })]);
      uxInfo({
        ico: L ? dFace(L.hero, 64) : dIco(def.icon, LITE, 'gear'),
        title: dText(def.name),
        lines: lines.slice(0, 2),
        facts,
        from: row,
        cls: 'uxd-dl-info',
        main: lock ? undefined : { label: L ? t('替える', 'Change') : t('リーダーを置く', 'Place a leader'), ico: 'people', cls: L ? '' : 'isl-dl-add', onPick: (inf) => (inf.drop(), pick()) },
        side: L && !lock ? { label: t('外す', 'Dismiss'), onPick: (inf) => (inf.drop(), K.done(ctx, K.setLeader(s, id, null), t(`${def.name}を手に戻しました`, `${def.name} is back in your hands`))) } : undefined,
      });
    },
  });
}

// ---------------------------------------------------------------- 部長の提案の受け箱
/** 提案の札（部門の色の帯・顔・理由・見込み・費用・提案書を見る／却下／保留） */
/** 束 R（R5a）：部長の提案の説明の窓（だれから・見込み・費用。主のキー＝提案書を見る・弱いキー＝却下。保留は窓の中の小さなキー） */
function propInfo(ctx: Ctx, s: P1State, p: Proposal, row: HTMLElement) {
  const K = Q.delegKit;
  const cost = p.act.k === 'hire' ? t(`月給 ${Q.money(p.cost || 0)}`, `wage ${Q.money(p.cost || 0)}/mo`) : p.rp ? t(`${p.rp} RP`, `${p.rp} RP`) : p.cost > 0 ? Q.money(p.cost) : t('無料', 'Free');
  const info = uxInfo({
    ico: uxpFace(Q.heroIcon(p.hero, 64), { win: 64 }),
    title: dText(K.actName(s, p.act)),
    lines: [dText(K.propEst(p))],
    facts: [
      [t('だれから', 'From'), t(`${Q.DEPT[p.dept].name}部長・${Q.heroNm(p.hero)}`, `${Q.DEPT[p.dept].name} head · ${Q.heroNm(p.hero)}`)],
      [t('費用', 'Cost'), cost],
      ...(p.cost > 0 && p.act.k !== 'hire' ? [[t('残る資金', 'Funds after'), Q.money(s.money - p.cost)] as [string, string]] : []),
    ],
    main: { label: t('提案書を見る', 'See proposal'), ico: 'note', cls: 'uxd-pp-see', onPick: (i) => (i.drop(), K.propSee(ctx, s, p)) },
    side: {
      label: t('却下', 'Reject'),
      onPick: (i) => {
        i.drop();
        K.reject(s, p.id);
        ctx.sfx?.('tap');
        Q.after(ctx);
      },
    },
    from: row,
  });
  if (p.status !== 'held')
    info.body.append(
      el(
        'div.uxd-ib-keys',
        uxKey(t('保留', 'Hold'), () => {
          info.drop();
          K.hold(s, p.id);
          Q.after(ctx);
        }, { kind: 'weak' }),
      ),
    );
}
/**
 * 部長の提案の受け箱の中身（器は今の札 open のまま）。束 R（R5a）：一覧の窓。
 * 要点＝届いている提案の数と「？」／提案の行（顔・だれから・題・印。押すと今のカード、部長の提案は説明の窓）／
 * そのほかは 1 行ずつ（経営方針・会社の課題・取り下げ・承認した提案・担当の報告・セクター長）で、押すと説明の窓
 */
export function propsBody(ctx: Ctx, body: HTMLElement) {
  const K = Q.delegKit;
  const s = ctx.s();
  body.classList.add('isl-dl', 'uxd-dl', 'ux-root');
  K.withdrawStale(s);
  const V = Q.inboxView(ctx);
  const here = s.sector ?? 'c1';
  const inbox = (s.deleg?.inbox ?? []).filter((p) => (p.sector ?? here) === here);
  const n = V.list.length + inbox.length;
  // 要点：届いている提案の数
  body.append(
    el(
      'div.uxd-dl-top',
      el('b.ux-num.uxd-dl-big', String(n)),
      el('span', t('提案', n === 1 ? 'proposal' : 'proposals')),
      uxHelp(t('受信箱', 'Inbox'), [
        t('月の締めのあとに、持ち場のヒーローや手の空いたヒーローが提案を持ってくる。時間を止めて出すのは月に数枚までで、あふれた物がここに入る。', 'After each close, heroes bring proposals. Only a few pop up each month; the rest wait here.'),
        t('事業部長は月に 1 回、いま打てる手の中から効果の見込みが大きいものを持ってくる。部長の出来が高いほど、見込みの誤差が小さい。承認すると、すぐに実行する。', 'Each month your heads bring the move they expect to pay off most. Better heads misjudge less. Approving carries it out right away.'),
        t('セクター長のいるセクターは任せきり。部長たちの提案をセクター長が自分で承認し、1 件ごとに利益の 1 割をそのセクターへ投資する。', 'Sectors with a head run on their own: the sector head approves proposals and puts 10% of the profit back.'),
      ]),
    ),
  );
  // 提案の行：ヒーローのカード（押すと今のカード）→ 部長の提案（押すと説明の窓）
  const rows: HTMLElement[] = [];
  for (const x of V.list) {
    const row = uxRow({
      ico: x.hero != null ? uxpFace(Q.heroIcon(x.hero, 64), { win: 40 }) : dIco(x.roleIcon, { ...LITE, scale: 2 }, 'person'),
      name: el('span.uxd-ib-nm', el('b', dText(x.title)), x.tag ? el('span.uxd-ib-tag', dText(x.tag)) : null),
      lamp: x.held ? { kind: '', on: true, text: t('資金', 'Funds') } : { kind: 'cyan', on: true },
      cls: 'uxd-ib-card',
      attrs: { 'data-card': String(x.id) },
      onPick: () => x.open(),
    });
    row.style.setProperty('--d', x.color);
    rows.push(row);
  }
  for (const p of K.policySort(s, inbox)) {
    const row = uxRow({
      ico: uxpFace(Q.heroIcon(p.hero, 64), { win: 40 }),
      name: el('span.uxd-ib-nm', el('b', t(`${Q.DEPT[p.dept].name}部長・${Q.heroNm(p.hero)}`, `${Q.DEPT[p.dept].name} head · ${Q.heroNm(p.hero)}`)), el('span.uxd-ib-tag', dText(K.actName(s, p.act)))),
      lamp: p.status === 'held' ? { kind: '', on: true, text: t('保留', 'Held') } : { kind: 'cyan', on: true },
      cls: `uxd-ib-prop${p.status === 'held' ? ' is-held' : ''}`,
      attrs: { 'data-prop': String(p.id) },
      onPick: (r) => propInfo(ctx, s, p, r),
    });
    row.style.setProperty('--d', Q.DEPT[p.dept].color);
    rows.push(row);
  }
  for (const x of V.trusted) rows.push(uxRow({ ico: dIco('🤝', { ...LITE, scale: 2 }), name: dText(x.name), lamp: { kind: 'good', on: true, text: t('委任', 'Trusted') }, key: uxKey(t('戻す', 'Undo'), () => x.undo(), { cls: 'uxd-undo' }), cls: 'uxd-ib-trust' }));
  if (rows.length) body.append(uxRows(rows, { cls: 'uxd-ib-list' }));
  else body.append(uxpEmpty(Object.keys(Q.DEPT).some((d) => K.headOf(s, d as DeptId)) ? t('月の締めで届きます', 'They arrive at the monthly close') : t('月の締めのあとに届きます', 'They arrive after the monthly close'), { ico: 'note' }));
  // そのほか：1 行ずつ
  const more: HTMLElement[] = [];
  const P = Q.polKit;
  const corp = P.corpOf(s);
  const gift = P.slotPending(s) > 0;
  more.push(
    uxRow({
      ico: 'flag',
      name: t('経営方針', 'Policies'),
      value: `${corp.length}/${P.slotsOf(s)}`,
      lamp: gift ? { kind: '', on: true, blink: true } : null,
      cls: 'uxd-polrow isl-pol-change',
      onPick: () => Q.polOpenView(ctx),
    }),
  );
  const iss = Q.issuesView(s);
  if (iss.length) {
    const top = iss[0];
    more.push(
      uxRow({
        ico: dIco(top.icon, { ...LITE, scale: 2 }, 'target'),
        name: t('会社の課題', 'Issues'),
        value: dText(top.name),
        lamp: top.pri === 1 ? { kind: 'bad', on: true } : null,
        cls: 'uxd-ib-iss',
        onPick: (row) =>
          uxInfo({
            ico: 'flag',
            title: t('会社の課題', 'Company issues'),
            lines: [dText(top.loss)],
            facts: iss.slice(0, 5).map((x) => [`P${x.pri} ${dText(x.name)}`, x.lvWord] as [string, string]),
            from: row,
          }),
      }),
    );
  }
  const gone = Q.goneView(s);
  if (gone.length)
    more.push(
      uxRow({
        ico: 'down',
        name: t('取り下げ', 'Withdrawn'),
        value: gone.length,
        dim: true,
        cls: 'uxd-ib-gone',
        onPick: (row) => uxInfo({ ico: 'down', title: t('取り下げた提案', 'Withdrawn'), lines: gone.map((g) => dText(g.text)), long: true, from: row }),
      }),
    );
  const done = (s.deleg?.done ?? []).filter((x) => (x.p.sector ?? here) === here);
  if (done.length)
    more.push(
      uxRow({
        ico: 'check',
        name: t('承認', 'Approved'),
        value: done.length,
        onPick: (row) =>
          uxInfo({
            ico: 'check',
            title: t('承認した提案', 'Approved'),
            lines: [t('結果は翌月の報告で。', 'Results in next month’s report.')],
            facts: done.slice(-5).map((x) => [x.p.src ? Q.heroNm(x.p.hero) : Q.DEPT[x.p.dept].name, el('span', dText(K.actName(s, x.p.act)))] as [string, HTMLElement]),
            from: row,
          }),
      }),
    );
  const last = [...s.reports].reverse().find((r) => r.deleg);
  if (last?.deleg) {
    const R = last.deleg;
    more.push(
      uxRow({
        ico: 'list',
        name: t('担当の報告', 'Delegation report'),
        onPick: (row) =>
          uxInfo({
            ico: 'list',
            title: t(`担当の報告（${last.month} か月目）`, `Delegation report (month ${last.month})`),
            lines: R.results.slice(0, 2).map((x) => dText(K.resultText(s, x)).replace(/（先月から）$/, '')),
            facts: R.duties.slice(0, 5).map((x) => [K.DUTY[x.id].name, el('span', dText(K.dutyLine(x)))] as [string, HTMLElement]),
            long: true,
            cls: 'is-tall',
            from: row,
          }),
      }),
    );
  }
  // セクター長（任せきり）：町ごとの札（r の画面）を説明の窓に入れる
  if (uxr.sectorHeads && K.sectorLines(s).length) {
    const sh = uxr.sectorHeads;
    more.push(
      uxRow({
        ico: 'people',
        name: t('セクター長', 'Sector heads'),
        cls: 'isl-prop-sector',
        onPick: (row) => {
          const info = uxInfo({ ico: 'people', title: t('セクター長', 'Sector heads'), long: true, cls: 'is-tall', from: row });
          info.body.append(sh(s));
        },
      }),
    );
  }
  body.append(uxRows(more, { cls: 'uxd-dl-more' }));
}

// ---------------------------------------------------------------- 人事の「役目」の列
/** 束 R（R4）：1 人 1 行（顔・名前・役目の名前）。押すと、その部門の担当の画面（セクター長は押せない） */
export function rolesCardUx(ctx: Ctx, s: P1State): HTMLElement | null {
  const K = Q.delegKit;
  const rows = s.staff.map((st) => ({ st, r: K.roleOf(st) as Role | null })).filter((x): x is { st: Staff; r: Role } => !!x.r);
  const c = el('div.uxd-roles.isl-roles.ux-root', uxpHead(t('役目', 'Roles'), { kind: 'amber', ico: 'people', right: el('span.ux-num.uxd-dl-cnt', String(rows.length)) }));
  if (!rows.length) {
    c.append(uxpEmpty(t('まだいません', 'None yet'), { ico: 'people', sub: t(`理解度 ${K.DELEG.leaderAt} でリーダー、${K.DELEG.headAt} で部長を置ける`, `Leaders at understanding ${K.DELEG.leaderAt}, heads at ${K.DELEG.headAt}`) }));
    return c;
  }
  const order = { sector: 0, head: 1, leader: 2 } as const;
  rows.sort((a, b) => order[a.r.kind] - order[b.r.kind]);
  c.append(
    uxRows(
      rows.map(({ st, r }) =>
        uxRow({
          ico: uxpFace(Q.heroIcon(st.hero, 64), { win: 40 }),
          name: dText(Q.heroNm(st.hero)),
          // 印は役目の名前だけ（どの部門かは、押して開く担当の画面で）
          lamp: { text: r.kind === 'sector' ? t('セクター長', 'Sector') : r.kind === 'head' ? t('部長', 'Head') : t('リーダー', 'Leader') },
          cls: 'uxd-roles-row',
          attrs: { 'data-hero': st.hero },
          onPick: r.kind !== 'sector' ? () => Q.delegOpen(ctx, r.dept) : undefined,
        }),
      ),
      { cls: 'uxd-roles-list' },
    ),
  );
  return c;
}

/** 部門の担当（器は今の札。題も今のまま） */
export function openDelegUx(ctx: Ctx, dept: DeptId) {
  const d = Q.DEPT[dept];
  Q.open(ctx, t(`${d.icon} ${d.name}の担当`, `${d.icon} ${d.name}: delegation`), (body: HTMLElement) => delegBody(ctx, dept, body));
}
/** 部長の提案の受け箱（器は今の札。題も今のまま） */
export function openPropsUx(ctx: Ctx) {
  Q.open(ctx, t('部長の提案', 'Proposals from your heads'), (body: HTMLElement) => propsBody(ctx, body));
}
