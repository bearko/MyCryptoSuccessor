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
import { uxpCard, uxpDrawer, uxpEmpty, uxpFace, uxpHead, uxpPaper, uxpSelect } from '../sparts';
import type { Ctx } from '../../p1/screens';
import type { DeptId, DutyId } from '../../p1/data';
import type { P1State, Staff } from '../../p1/model';
import type { PickRole, Proposal, Role } from '../../p1/deleg';
import type { Left } from '../../p1/stage';
import { Q } from './d-deps';
import { LITE, dDept, dIco, dRich, dText } from './d-kit';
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
        t(`部長がいると業務がすべて自動で回り、月に 1 回、提案を持ってくる。部門の効き目に小さな補正（出来しだい ±）。`, 'With a head, every task runs on its own and a proposal arrives monthly. A small ± to the department’s effects.'),
        t(`リーダーは部長の下で出来 +${Math.round(K.DELEG.q.underHead * 100)}%。`, `Leaders under a head get +${Math.round(K.DELEG.q.underHead * 100)}% quality.`),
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
function propCardUx(ctx: Ctx, s: P1State, p: Proposal): HTMLElement {
  const K = Q.delegKit;
  const d = Q.DEPT[p.dept];
  const held = p.status === 'held' ? uxTape(el('b', p.note === 'money' ? t('資金不足で保留', 'Held: not enough funds') : p.note === 'rp' ? t('研究ポイント不足で保留', 'Held: not enough RP') : t('保留', 'On hold')), p.note ? 'amber' : 'dark') : null;
  const cost = p.act.k === 'hire' ? t(`費用：雇うのは無料・月給 ${Q.money(p.cost || 0)}`, `Cost: free to hire, monthly wage applies`) : p.rp ? t(`費用：研究ポイント ${p.rp}（いま ${s.rp ?? 0}）`, `Cost: ${p.rp} RP (you have ${s.rp ?? 0})`) : p.cost > 0 ? t(`費用：${Q.money(p.cost)}（払ったあとの資金 ${Q.money(s.money - p.cost)}）`, `Cost: ${Q.money(p.cost)} (funds after: ${Q.money(s.money - p.cost)})`) : t('費用：無料', 'Cost: free');
  const c = el(
    `div.uxd-pp.isl-prop${p.status === 'held' ? '.is-held' : ''}`,
    { 'data-prop': String(p.id) },
    el('div.uxd-pp-head', uxpFace(Q.heroIcon(p.hero, 64), { win: 48 }), el('div.uxd-pp-who', el('span.uxd-pp-role', dDept(p.dept), el('b', t(`${d.name}部長`, `${d.name} head`))), el('span', dText(Q.heroNm(p.hero)))), held),
    el('b.uxd-pp-title', dText(K.actName(s, p.act))),
    uxpPaper({ plain: true, cls: 'uxd-pp-why' }, el('p', dRich(K.propWhy(s, p)))),
    el('p.uxd-pp-est', kIcon('up', { ...LITE, color: '#36e08b' }), el('span', dText(K.propEst(p)))),
    el(`p.uxd-pp-cost${p.cost > s.money ? '.is-short' : ''}`, kIcon('coin', LITE), el('span', cost)),
    el(
      'div.uxd-dl-keys.uxd-pp-keys',
      uxKey(t('提案書を見る', 'See the proposal'), () => K.propSee(ctx, s, p), { ico: 'note', cls: 'uxd-pp-see' }),
      uxKey(t('却下', 'Reject'), () => {
        K.reject(s, p.id);
        ctx.sfx?.('tap');
        Q.after(ctx);
      }, { kind: 'weak' }),
      uxKey(t('保留', 'Hold'), () => {
        K.hold(s, p.id);
        Q.after(ctx);
      }, { kind: 'weak' }),
    ),
  );
  c.style.setProperty('--d', d.color);
  return c;
}
/** 部長の提案の受け箱の中身（器は今の札 open のまま） */
export function propsBody(ctx: Ctx, body: HTMLElement) {
  const K = Q.delegKit;
  const s = ctx.s();
  body.classList.add('isl-dl', 'uxd-dl', 'ux-root');
  body.append(K.policyCard(ctx));
  K.withdrawStale(s);
  const gone = K.goneBox(s);
  if (gone) body.append(gone);
  const hasCards = K.cardInbox(s).some((x) => x.src !== 'head') || !!s.cards?.trust?.length;
  if (hasCards) body.append(K.cardInboxCard(ctx));
  const here = s.sector ?? 'c1';
  const inbox = (s.deleg?.inbox ?? []).filter((p) => (p.sector ?? here) === here);
  body.append(uxpHead(t('部長の提案', 'Proposals from your heads'), { kind: 'amber', ico: 'people', right: el('span.ux-num.uxd-dl-cnt', String(inbox.length)) }));
  if (!inbox.length) {
    const hasHead = Object.keys(Q.DEPT).some((d) => K.headOf(s, d as DeptId));
    body.append(uxpEmpty(hasHead ? t('いまは提案がありません（月の締めで届きます）', 'No proposals right now (they arrive at the monthly close)') : t(`事業部長を置くと（${K.stageName(K.L0.headFrom)} の町から。部門の画面の上の「担当」）、ここに提案が届きます`, `Place a division head (from a ${K.stageName(K.L0.headFrom)} town, via “Lead” on a department’s band) to get proposals here`), { ico: 'note' }));
  }
  const grid = el('div.uxd-pp-grid');
  for (const p of K.policySort(s, inbox)) grid.append(propCardUx(ctx, s, p));
  body.append(grid, el('p.uxd-dl-dim', t('事業部長は、月に 1 回、いま打てる手の中から効き目の見込みが大きいものを持ってきます。部長の出来が高いほど、見込みの誤差が小さくなります。承認すると、すぐに実行します。', 'Each month your heads bring the move they expect to pay off most. Better heads misjudge less. Approving carries it out right away.')));
  if (!hasCards) body.append(K.cardInboxCard(ctx));
  const done = (s.deleg?.done ?? []).filter((x) => (x.p.sector ?? here) === here);
  if (done.length) {
    body.append(uxpHead(t('承認した提案（翌月の報告で結果）', 'Approved (results in next month’s report)'), { kind: 'dark', ico: 'check' }));
    body.append(uxpPaper({ plain: true, cls: 'uxd-dl-paper' }, ...done.map((x) => el('p.uxd-dl-done', kIcon('check', { ...LITE, color: '#14804c' }), el('span', x.p.src ? t(`${Q.heroNm(x.p.hero)}：${K.actName(s, x.p.act)}`, `${Q.heroNm(x.p.hero)}: ${K.actName(s, x.p.act)}`) : t(`${Q.DEPT[x.p.dept].name}部長：${K.actName(s, x.p.act)}`, `${Q.DEPT[x.p.dept].name} head: ${K.actName(s, x.p.act)}`))))));
  }
  const last = [...s.reports].reverse().find((r) => r.deleg);
  if (last?.deleg) {
    body.append(uxpHead(t(`担当の報告（${last.month} か月目）`, `Delegation report (month ${last.month})`), { kind: 'dark', ico: 'note' }));
    body.append(
      uxpPaper(
        { plain: true, cls: 'uxd-dl-paper' },
        ...last.deleg.results.map((x) => el(`p.uxd-dl-res.${x.real >= 0 ? 'is-good' : 'is-warn'}`, t(`提案の結果：${dText(K.resultText(s, x))}`, `Result: ${dText(K.resultText(s, x))}`))),
        ...last.deleg.duties.map((x) => el('p', dIco(K.DUTY[x.id].icon, { ...LITE, color: '#1a1c2e', hi: '#1a1c2e', lo: '#8a7f5c' }, 'gear'), t(`${K.DUTY[x.id].name}（${Q.heroNm(x.hero)}・${K.qText(x.q)}）：${K.dutyLine(x)}`, `${K.DUTY[x.id].name} (${Q.heroNm(x.hero)}, ${K.qText(x.q)}): ${K.dutyLine(x)}`))),
      ),
    );
  }
  // セクター長（任せきり）。段 UIX4r：町ごとの札（r の画面）
  if (uxr.sectorHeads) {
    body.append(uxr.sectorHeads(s));
    return;
  }
  const ok = K.sectorHeadOk(s);
  const lines = K.sectorLines(s);
  body.append(
    el(
      'section.uxd-dl-role.isl-prop-sector',
      uxpHead(t('セクター長（セクタを任せる）', 'Sector heads (whole sectors)'), { kind: 'dark', ico: 'people' }),
      el('p.uxd-dl-dim', ok.ready ? t(`新しく任命する条件：事業部長が ${ok.need} 部門以上（いま ${ok.heads}）`, `To appoint: ${ok.need}+ division heads (now ${ok.heads})`) : t(`新しく任命する条件：事業部長が ${ok.need} 部門以上（いま ${ok.heads}。準備中：いまは条件なしで任命できます）`, `To appoint: ${ok.need}+ division heads (now ${ok.heads}; coming soon — no condition for now)`)),
      lines.length ? lines.map((l: string) => el('p.uxd-dl-sec', kIcon('office', LITE), el('span', dText(l)))) : el('p.uxd-dl-dim', t('ほかのセクタに出店して離れるときに、セクター長を選びます（ランドマップ）。', 'You pick a sector head when you leave a sector you opened in (land map).')),
      el('p.uxd-dl-dim', t('セクター長のいるセクタは任せきり：会社に事業部長がいれば、そのセクタでも部長たちが提案を出し、セクター長が自分で承認します（1 件ごとに利益の 1 割をそのセクタへ投資）。', 'Sectors with a head run on their own: if the company has division heads, their proposals there are approved by the sector head (each puts 10% of the profit back into that sector).')),
    ),
  );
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
