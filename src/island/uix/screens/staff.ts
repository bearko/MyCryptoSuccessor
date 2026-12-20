/**
 * 段 UIX3h：ヒーローの配置（持ち場）・人材登用。方向 C「管制卓」（docs/ISLAND_UIX.md「画面：職人と採用」）。
 * 束 R（R4）で「一覧の窓 → 説明の窓」の形に（docs/ISLAND_UIX.md「窓の階層」。部品は uix/win.ts）。押す先・計算は前と同じ。
 *
 * ヒーローの配置
 * - 上：要点 1 つ（待機中の人数）と「？」（仕事ごとの説明）
 * - 持ち場 ① 調達 → ② 製造 → ③ 物流 → ④ 販売：節の見出し（埋まった数のランプ）と、枠の札（顔と名前。空きは「＋」。お店は店の名前）。
 *   札を押すと、今の選ぶ引き出し（向いている順・付け替え・外す）。手引きの目印 is-hot・is-empty・data-task は札に付ける
 * - 役目・ほかの仕事：1 行ずつ。待機中：顔と名前の札（押して選ぶ → 枠を押すと置く）
 * - 下に貼りつく帯：主のキー「雇う」1 つ（給与・育成は上のタブ）
 * 人材登用
 * - 要点 1 つ（候補の人数）と「？」・待機中の人を置く（今の目印 .isl-btn.is-on・チュートリアルで is-guide）・名簿の顔の列
 * - カリスマ度の 1 行（押すと説明の窓）・候補の行（顔・名前・得意な仕事のランク）
 * - 候補の行を押すと説明の窓：大きい顔・段・契約金・月給・能力の縦の棒・主のキー「雇う」（.uxh-hire。手引きのおすすめは is-hot）
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { coinsFly } from '../fx';
import { isCalm } from '../prefs';
import { shake, uxKey, uxLamp } from '../parts';
import { uxSfx } from '../sound';
import { uxpFoot, uxpGap, uxpPaper, uxpStamp, uxpStat } from '../sparts';
import { openInfo, uxHelp, uxInfo, uxRow, uxRows } from '../win';
import { H } from './h-deps';
import { aptBars, bestTask, enter, face, flyTo, hIcon, ink, keepOpen, keyLabel, lite, liveDraw, mid, rankChip, rarTag, sect, hEmpty } from './h-kit';
import { openCharismaUx } from './hr';
import { openHeroSheet } from './hero';
import './h-screens.css';
import type { Ctx } from '../../p1/screens';
import type { Task } from '../../p1/data';
import type { P1State, Staff } from '../../p1/model';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）
/** 持ち場の枠の鍵（置いた枠に印を打つため、描き直しの前後で比べる） */
export const slotKey = (task: Task, target: number | string | null, k = 0) => `${task}:${target ?? ''}:${k}`;
/** 前と今の枠の中身から、新しく人が入った枠の鍵 */
export function newlyPut(before: Map<string, number | null>, now: Map<string, number | null>): string[] {
  const out: string[] = [];
  for (const [k, v] of now) if (v != null && before.has(k) && before.get(k) !== v) out.push(k);
  return out;
}
/** チュートリアル（調達係を雇う段）：調達にいちばん向いている候補（今の画面と同じ選び方。見習いの 3 人のほかに誰もいないときだけ） */
export const APPRENTICES = [10001, 10002, 10003];

/** 待機中のヒーローを選んでから枠を押すと、そのまま割り当てる（今の holding と同じ） */
let holding: number | null = null;
/** 前に描いたときの枠の中身（置いた枠に「配置」を打つ。まとめた画面は描き直しのたびに作り直すので、外に覚える） */
let lastSlots = new Map<string, number | null>();

// ================================================================= ヒーローの配置
export function openStaffUx(ctx: Ctx) {
  holding = null;
  lastSlots = new Map();
  keepOpen(ctx, t('ヒーローの配置', 'Hero assignment'), staffScreen);
}

/**
 * 束 R（R4）：一覧の窓。上に要点 1 つ（待機中の人数）と「？」。持ち場は ①→④ の節ごとに、枠の札（顔と名前だけ）を棚に並べる。
 * 枠を押すと、今の選ぶ引き出し（向いている順・外す）が 2 段目。待機中の人は棚の札（押すと選ぶ → 枠を押して置く）。
 * 役目・そのほかの仕事は 1 行ずつ（押すと任せる画面・人事票）。仕事ごとの説明は「？」の窓へ
 */
function staffScreen(ctx: Ctx, body: HTMLElement) {
  const root = el('div.uxh-st');
  const tipBox = el('div.uxh-tip');
  const page = el('div.uxh-page');
  const foot = el('div.uxh-footbox');
  root.append(tipBox, page, foot);
  body.append(root);
  const before = () => lastSlots;
  const redraw = () => H.after(ctx);

  return liveDraw(root, (anim: boolean) => {
    const s = ctx.s();
    const motion = anim && !isCalm();
    tipBox.replaceChildren();
    H.mineTip(ctx, 'staff', tipBox);
    const now = new Map<string, number | null>();
    const slotEls = new Map<string, HTMLElement>();
    const out: HTMLElement[] = [];

    const put = (task: Task, target: number | string | null, title: string, current: number | null, remove?: () => void) => () => {
      if (holding != null) {
        if (task === 'buy') for (const x of s.staff) if (x.task === 'buy' && x.hero !== holding) H.assign(s, x.hero, null);
        if (remove && current != null) remove();
        H.assign(s, holding, task, target);
        holding = null;
        redraw();
        return;
      }
      H.pickHero(ctx.root, s, {
        title,
        task,
        current,
        onPick: (v) => {
          if (task === 'buy') for (const x of s.staff) if (x.task === 'buy' && x.hero !== v) H.assign(s, x.hero, null);
          if (v == null) {
            if (current != null) H.assign(s, current, null);
          } else {
            if (remove && current != null && current !== v) remove();
            H.assign(s, v, task, target);
          }
          redraw();
        },
      });
    };
    const slot = (key: string, o: { label: string; task: Task; hero: number | null; hot?: boolean; onTap: () => void }) => {
      now.set(key, o.hero);
      const e = slotEl(s, o);
      slotEls.set(key, e);
      return e;
    };

    // ---- 要点：待機中の人数（と「？」）
    const free = s.staff.filter((x) => x.task == null);
    out.push(
      el(
        'div.uxh-top',
        uxpStat(t('待機中', 'Free'), free.length, { key: 'uxh.st.free', unit: t('人', ''), digits: 2, size: 's', tone: free.length ? 'amber' : '' }).el,
        uxHelp(t('ヒーローの配置', 'Hero assignment'), [
          t('① 調達 → ② 製造 → ③ 物流 → ④ 販売 の枠に人を置くと、サイクルが自動で回る。', 'Staff ① Buy → ② Craft → ③ Haul → ④ Sell and the cycle runs by itself.'),
          t('枠を押すと、向いている人の順に出る。待機中の人を押してから枠を押しても置ける。', 'Tap a slot to see the best fits, or tap a free hero, then a slot.'),
          t('調達は INT 寄りのバランス、製造は 3 つの能力のバランス、物流は PHY、販売は INT が効く。', 'Buying likes balance leaning INT, crafting all three, hauling PHY, selling INT.'),
        ]),
      ),
    );

    // ---- 持ち場（①→④ の節。枠は顔と名前の札）
    const hot = holding != null;
    const lanes = el('div.uxh-lanes.isl-lanes');
    const lane = (n: string, title: string, slots: HTMLElement[], filled: number, total: number) =>
      el('section.uxh-lane', sect([el('b.ux-num.uxh-lane-n', n), el('b', title)], 'people', { kind: 'dark', right: el('span.uxh-lane-c', uxLamp(filled ? 'good' : '', filled > 0), el('span.ux-num', `${filled}/${total}`)) }), uxRows(slots, { grid: true, cls: 'uxh-slots' }));
    // ① 調達
    const buyer = s.staff.find((x) => x.task === 'buy');
    lanes.append(
      lane(
        '①',
        t('調達', 'Buy'),
        [
          slot(slotKey('buy', null), {
            label: t('調達係', 'Buyer'),
            task: 'buy',
            hero: buyer?.hero ?? null,
            hot: hot || ((ctx.step?.() ?? ctx.learn?.()) === 'hire' && !buyer),
            onTap: put('buy', null, t('調達の担当', 'Buyer'), buyer?.hero ?? null),
          }),
        ],
        buyer ? 1 : 0,
        1,
      ),
    );
    // ② 製造
    lanes.append(
      lane(
        '②',
        t('製造', 'Craft'),
        s.slots.map((sl, k) =>
          slot(slotKey('craft', k), {
            label: t(`作業台 ${k + 1}`, `Bench ${k + 1}`),
            task: 'craft',
            hero: sl.worker,
            hot,
            onTap: put('craft', k, t(`作業台 ${k + 1} の職人`, `Crafter for bench ${k + 1}`), sl.worker),
          }),
        ),
        s.slots.filter((x) => x.worker != null).length,
        s.slots.length,
      ),
    );
    // ③ 物流：今いる運搬係＋空きの枠（3 人まで）
    const haulers = s.staff.filter((x) => x.task === 'transport');
    const hs = haulers.map((x, k) =>
      slot(slotKey('transport', null, k), {
        label: t('運搬係', 'Hauler'),
        task: 'transport',
        hero: x.hero,
        hot,
        onTap: put('transport', null, t('物流の担当', 'Hauler'), x.hero, () => H.assign(s, x.hero, null)),
      }),
    );
    if (haulers.length < H.MAX_HAULERS)
      hs.push(
        slot(slotKey('transport', null, haulers.length), {
          label: t('運搬係', 'Hauler'),
          task: 'transport',
          hero: null,
          hot: hot || (ctx.step?.() === 'haul' && !haulers.length),
          onTap: put('transport', null, t('物流の担当', 'Hauler'), null),
        }),
      );
    lanes.append(lane('③', t('物流', 'Haul'), hs, haulers.length, H.MAX_HAULERS));
    // ④ 販売
    const shops = H.myShops(s);
    const clerks = shops.map((b) =>
      slot(slotKey('shop', b.uid), {
        label: H.DEF[b.id].name,
        task: 'shop',
        hero: s.shops[b.uid].staff,
        hot,
        onTap: put('shop', b.uid, t(`${H.DEF[b.id].name}の店員`, `Clerk for ${H.DEF[b.id].name}`), s.shops[b.uid].staff),
      }),
    );
    const sell = lane('④', t('販売', 'Sell'), clerks, shops.filter((b) => s.shops[b.uid].staff != null).length, shops.length);
    if (!shops.length) sell.append(el('p.uxh-dim', t('お店が開いたら置ける', 'Once a shop opens')));
    lanes.append(sell);
    out.push(lanes);

    // ---- 役目（任せ方の 4 段）の列：チュートリアルの 1 か月目は出さない（今のまま。中身は任せる画面の担当）
    if (!ctx.step?.()) {
      const rc = H.rolesCard(ctx, s);
      if (rc) out.push(rc);
    }
    // ---- そのほかの仕事（1 行ずつ。押すと人事票）
    const others = s.staff.filter((x) => x.task === 'explore' || x.task === 'intel' || x.task === 'train');
    if (others.length) {
      const rows = others.map((x) => {
        const train = x.task === 'train' && s.training?.hero === x.hero ? s.training : null;
        return uxRow({
          ico: face(x.hero, 40),
          name: H.heroName(x.hero),
          value: train ? `${Math.round((1 - train.left / train.total) * 100)}%` : null,
          lamp: { text: H.jobLabel(s, x).slice(0, 4) },
          attrs: { 'data-hero': x.hero },
          cls: 'uxh-other',
          onPick: () => openHeroSheet(ctx, x.hero),
        });
      });
      out.push(el('section.uxh-sec', sect(t('ほかの仕事', 'Other jobs'), 'compass'), uxRows(rows, { cls: 'uxh-others' })));
    }
    // ---- 待機中の名簿（棚の札。押すと選ぶ → 枠を押して置く）
    const bench = el('section.uxh-sec.uxh-bench.isl-bench-free', sect(t('待機中', 'Free'), 'people', { kind: 'dark' }));
    if (!free.length) bench.append(hEmpty(t('全員が仕事中', 'Everyone is working'), { ico: 'people' }));
    else
      bench.append(
        uxRows(
          free.map((x) =>
            uxRow({
              ico: face(x.hero, 48),
              name: H.heroName(x.hero),
              sel: holding === x.hero,
              cls: 'uxh-bfree',
              attrs: { 'data-hero': x.hero },
              onPick: () => {
                holding = holding === x.hero ? null : x.hero;
                redraw();
              },
            }),
          ),
          { grid: true, cls: 'uxh-roster' },
        ),
      );
    if (holding != null) bench.append(el('div.uxh-hold', hIcon('hire', ink), el('span', t(`${H.heroName(holding)}を置く枠を押す`, `Tap a slot for ${H.heroName(holding)}`)), sheetKey(ctx, holding)));
    out.push(bench);
    page.replaceChildren(...out);

    // ---- 下に貼りつく帯：主のキー 1 つ（給与・育成は上のタブから）
    foot.replaceChildren(uxpFoot(uxKey(keyLabel('hire', t('雇う', 'Hire'), true), () => openHireUx(ctx), { kind: 'main', ico: null, cls: 'uxh-k-hire' })));

    // ---- 動き：はじめて開いたとき＝札が順に入る／置いたとき＝その枠に「配置」が打たれる
    if (motion) enter([...page.querySelectorAll<HTMLElement>('.uxh-slot, .uxh-bfree')]);
    for (const k of newlyPut(before(), now)) {
      const box = slotEls.get(k);
      const stamp = uxpStamp(t('配置', 'Assigned'), { kind: 'good' });
      box?.append(stamp.el);
      if (box) requestAnimationFrame(() => stamp.hit(box));
    }
    lastSlots = now;
  });
}

/** 人事票を開く小さなキー */
const sheetKey = (ctx: Ctx, hero: number) => uxKey(keyLabel('doc', t('人事票', 'Profile')), () => openHeroSheet(ctx, hero), { kind: 'weak', ico: null, cls: 'uxh-k-sheet', attrs: { 'aria-label': t(`${H.heroName(hero)}の人事票`, `${H.heroName(hero)} profile`) } });

/**
 * 持ち場の枠（棚の札：顔と名前。空きは「＋」と、お店なら店の名前）。印は休憩中（月）か、スタミナが少ない（赤いランプ）。
 * 押すと今の選ぶ引き出し（入れ替え・外す）。手引きの目印 is-empty・is-hot・data-task は札に付ける
 */
function slotEl(s: P1State, o: { label: string; task: Task; hero: number | null; hot?: boolean; onTap: () => void }): HTMLElement {
  const st: Staff | null = o.hero != null ? H.staffOf(s, o.hero) : null;
  const low = !!st && st.stamina / st.stats.hp <= 0.3;
  return uxRow({
    ico: st ? face(st.hero, 48, { off: !!st.resting }) : hIcon('plus', { ...lite, scale: 3 }),
    // 空きの札の字は、お店の名前だけ（調達・製造・物流は節の見出しで分かる）
    name: st ? H.heroName(st.hero) : o.task === 'shop' ? o.label : '',
    lamp: st?.resting ? { ico: 'moon' } : low ? { kind: 'bad', on: true, blink: true } : null,
    dim: !st,
    cls: `uxh-slot${st ? '' : ' is-empty'}${o.hot ? ' is-hot' : ''}`,
    attrs: { 'data-task': o.task, 'data-hero': st ? String(st.hero) : null, 'aria-label': st ? t(`${o.label}：${H.heroName(st.hero)}`, `${o.label}: ${H.heroName(st.hero)}`) : t(`${o.label}：空き`, `${o.label}: empty`) },
    onPick: () => o.onTap(),
  });
}
// ================================================================= 人材登用
/** いま雇った人（描き直したあと、名簿の顔に「採用」を打ち、札を飛ばす） */
let justHired: { hero: number; from: DOMRect | null; ghost: HTMLElement | null; fee: number } | null = null;
/** 手引き（買う人を雇う段）で、おすすめの人の説明の窓をもう開いたか（開き直すと、また開く） */
let recShown = false;
/** 束 Q（W5F）：「次の一手」（都で 2 人を雇う）から開いたとき、先頭の候補の説明の窓をもう開いたか（「雇う」がすぐ見えるように、はじめから開く） */
let focusShown = true;

export function openHireUx(ctx: Ctx, opts: { charisma?: boolean; focus?: boolean; task?: Task } = {}) {
  justHired = null;
  recShown = false;
  focusShown = !opts.focus;
  keepOpen(ctx, t('人材登用', 'Recruiting'), (c, body) => hireScreen(c, body, opts));
}

/**
 * 束 R（R4）：一覧の窓。上に要点 1 つ（候補の人数）と「？」・名簿の顔の列・カリスマ度の 1 行・候補の行（顔・名前・得意な仕事・そのランク）。
 * 候補の行を押すと説明の窓（大きい顔・能力の縦の棒・契約金と月給の表・主のキー「雇う」）。キーは窓の下に最初から見えている。
 * 手引きの「買う人を雇おう」では、調達にいちばん向いている人の説明の窓をはじめから開いておく（押す回数は今と同じ 1 回）
 */
function hireScreen(ctx: Ctx, body: HTMLElement, opts: { charisma?: boolean; focus?: boolean; task?: Task }) {
  const root = el('div.uxh-hr');
  const tipBox = el('div.uxh-tip');
  const page = el('div.uxh-page');
  root.append(tipBox, page);
  body.append(root);

  return liveDraw(root, (anim: boolean) => {
    const s = ctx.s();
    const motion = anim && !isCalm();
    tipBox.replaceChildren();
    H.mineTip(ctx, 'hire', tipBox);
    if (!H.has(s, 'hire')) {
      page.replaceChildren(hEmpty(t('スキル「人材の募集」（人材）を習得すると、ヒーローを雇えるようになります。', 'Learn the Recruiting skill (People) to hire heroes.'), { ico: 'lock' }));
      return;
    }
    const out: HTMLElement[] = [];
    const free = s.staff.filter((x) => x.task == null).length;
    const learn = (ctx.step?.() ?? ctx.learn?.()) === 'hire';
    // ---- 要点：候補の人数（と「？」）
    out.push(
      el(
        'div.uxh-top',
        uxpStat(t('候補', 'Candidates'), s.hirePool.length, { key: 'uxh.hr.pool', unit: t('人', ''), digits: 2, size: 's' }).el,
        uxHelp(t('人材登用', 'Recruiting'), [
          t('候補は毎月入れ替わる。', 'Candidates change every month.'),
          t('棒は仕事ごとの向き不向き（G〜S のランクと 100 までの数）。', 'Bars show aptitude per job (rank G–S, up to 100).'),
        ]),
      ),
    );
    // ---- 待機中の人を配置する（今の目印：.isl-btn.is-on。チュートリアルの段では is-guide）
    // 束 Q（W7F・所見 W5Q4-01）：工事中のお店の店員になる人は、開いた日に付く（置く手は要らない）。その人数は「置く」から引き、1 行で知らせる
    const wait = free ? H.clerkWait(s) : null;
    if (wait) out.push(el('p.uxh-wait', { role: 'status' }, t(`${wait.name}が開いた日に店員に付きます`, `Takes the floor at ${wait.name} when it opens`)));
    const left = free - (wait?.n ?? 0);
    if (left > 0) {
      const go = el<HTMLButtonElement>(`button.isl-btn.is-on.uxh-go${learn ? '.is-guide' : ''}`, { type: 'button' }, t(`待機中の ${left} 人を置く`, `Assign ${left} free`));
      go.addEventListener('click', () => openStaffUx(ctx));
      out.push(el('div.uxh-gorow', go));
    }
    // ---- 名簿の顔の列（雇った人が飛んで入る。字は出さない）
    const roster = el('div.uxh-rlist', { 'aria-label': t(`名簿 ${s.staff.length} 人`, `${s.staff.length} on the roster`) });
    const shown = s.staff.slice(-11);
    for (const x of shown) roster.append(el('span.uxh-rface', { 'data-hero': String(x.hero) }, face(x.hero, 40)));
    if (s.staff.length > shown.length) roster.prepend(el('span.uxh-rmore.ux-num', `+${s.staff.length - shown.length}`));
    out.push(el('section.uxh-rbox', el('span.uxh-rbox-k', hIcon('people', lite)), roster));
    // ---- 候補が 0 人のときは、理由と次の一手
    const why = H.hireEmptyLines(s);
    if (why.length) out.push(uxpPaper({ plain: true, cls: 'uxh-why' }, ...why.slice(0, 2).map((x, k) => el(`p${k === 0 ? '.uxh-warn' : ''}`, x))));
    // ---- カリスマ度（雇えるレアリティ）：1 行。押すと説明の窓。チュートリアルの 1 か月目は出さない
    const later = s.reports.length || (s.sector ?? 'c1') !== 'c1';
    if (later && opts.charisma !== false) out.push(uxRows([charismaRow(ctx, s)], { cls: 'uxh-cha-rows1' }));
    // ---- 候補の行（手引きなら、調達にいちばん向いている人を先頭に）
    const recBuy = learn && !s.staff.some((x) => !APPRENTICES.includes(x.hero)) ? [...s.hirePool].sort((a, b) => H.aptitude(H.heroStats(b), 'buy') - H.aptitude(H.heroStats(a), 'buy'))[0] : null;
    // 束 Q（W3H の 2 回目）：「店員を雇う」の行から来たときは、販売に向いている人を先頭に（その人の説明の窓が開く）
    const want = opts.task;
    const pool = [...s.hirePool].sort((x, y) => (x === recBuy ? -1 : y === recBuy ? 1 : want ? H.aptitude(H.heroStats(y), want) - H.aptitude(H.heroStats(x), want) : 0));
    const cands = pool.map((id) => candRow(ctx, s, id, id === recBuy));
    if (pool.length) out.push(el('section.uxh-sec', sect(t('候補', 'Candidates'), 'hire', { kind: 'dark' }), uxRows(cands, { cls: 'uxh-cands' })));
    page.replaceChildren(...out);

    // 開いている説明の窓の行を、作り直した行へ移す
    const op = openInfo();
    const opId = op?.from?.dataset.hero;
    if (op && !op.closed && opId) {
      const r = cands.find((c) => c.dataset.hero === opId);
      if (r) op.setFrom(r);
    }
    // 手引き：おすすめの人の説明の窓をはじめから開く（「雇う」が光る）
    if (recBuy != null && !recShown) {
      recShown = true;
      const r = cands[0];
      requestAnimationFrame(() => r.isConnected && candInfo(ctx, recBuy, true, r));
    } else if (!focusShown && pool.length) {
      // 行から来た：先頭の候補の説明の窓を開く（押すのは「雇う」の 1 回）
      focusShown = true;
      const r = cands[0];
      const id0 = pool[0];
      requestAnimationFrame(() => r.isConnected && candInfo(ctx, id0, false, r));
    }

    if (motion) enter(cands);
    // ---- 雇った：顔が名簿へ飛んで入り、名簿の顔に「採用」が打たれる。契約金は名簿へ金貨が飛ぶ
    if (justHired) {
      const j = justHired;
      justHired = null;
      const target = roster.querySelector<HTMLElement>(`.uxh-rface[data-hero="${j.hero}"]`);
      if (j.from && j.ghost) flyTo(j.from, target, j.ghost);
      if (target) {
        const stamp = uxpStamp(t('採用', 'Hired'), { kind: 'good' });
        target.append(stamp.el);
        setTimeout(() => stamp.hit(roster), isCalm() ? 0 : 240);
      }
      if (j.fee > 0 && j.from) coinsFly(mid(roster), { x: j.from.left + j.from.width / 2, y: j.from.top + 20 }, 6);
    }
  });

  /** 候補の行：顔・名前・得意な仕事のランク（数字 1 つ）・得意な仕事の名前（印）。目印 is-rec・data-hero */
  function candRow(ctx: Ctx, _s: P1State, id: number, rec: boolean): HTMLElement {
    const b = bestTask(H.heroStats(id));
    return uxRow({
      ico: face(id, 48),
      name: H.heroName(id),
      value: `${H.rankOf(b.apt)} ${H.aptShow(b.apt)}`,
      lamp: { text: b.name },
      cls: `uxh-cand${rec ? ' is-rec is-hot' : ''}`,
      attrs: { 'data-hero': id },
      onPick: (row) => candInfo(ctx, id, rec, row),
    });
  }

  /** 候補の説明の窓：大きい顔・段・能力の縦の棒・契約金と月給。主のキー「雇う」（足りなければ「あと N G」） */
  function candInfo(ctx: Ctx, id: number, rec: boolean, row: HTMLElement) {
    const s = ctx.s();
    const fee = H.signFee(s, id);
    const wage = H.wageOf(id);
    const gap = uxpGap(s.money, fee, { hint: '' });
    const pic = face(id, 64);
    const b = bestTask(H.heroStats(id));
    const info = uxInfo({
      ico: pic,
      title: H.heroName(id),
      facts: [
        [t('契約金', 'Fee'), fee > 0 ? H.money(fee) : t('なし', 'None')],
        [t('月給', 'Pay'), H.money(wage)],
      ],
      from: row,
      // is-tall：能力の棒の下の仕事の名前まで、送らずに見える高さに（win.css）
      cls: 'uxh-cand-info is-tall',
      main: {
        label: t('雇う', 'Hire'),
        ico: 'people',
        // 今の目印：雇うキーは .uxh-hire。手引きのおすすめの人は is-hot（光る枠）
        cls: `uxh-hire${rec ? ' is-hot' : ''}`,
        onPick: (inf) => {
          const e = H.hire(ctx.s(), id);
          if (e === 'money') {
            gap.nudge();
            shake(inf.box);
            ctx.toast(t(`契約金 ${H.money(fee)} が足りません`, `Not enough for the ${H.money(fee)} signing fee`));
            return;
          }
          uxSfx(fee > 0 ? 'cash' : 'confirm');
          justHired = { hero: id, from: pic.getBoundingClientRect(), ghost: pic.cloneNode(true) as HTMLElement, fee };
          inf.drop();
          if (!ctx.hired?.(id)) ctx.toast(t(`${H.heroName(id)}が仲間になりました`, `${H.heroName(id)} joined`));
          H.after(ctx);
        },
      },
    });
    // 顔の横：段の札と、いちばん得意な仕事
    info.body.querySelector('.uxv-top')?.append(el('div.uxh-ci-best', rarTag(H.heroRarityOf(id)), el('span', t('得意', 'Best')), el('b', b.name), rankChip(b.apt)));
    info.body.append(aptBars(H.heroStats(id), { height: 100 }).el);
    if (fee > s.money) info.body.append(gap.el);
    return info;
  }
}

/** カリスマ度の 1 行（押すと説明の窓：雇える段・次まで。くわしくは「カリスマ」の画面） */
function charismaRow(ctx: Ctx, s: P1State): HTMLElement {
  const v = H.charismaOf(s);
  const needs = H.charismaNeeds(s);
  return uxRow({
    ico: 'crown',
    name: t('カリスマ度', 'Charisma'),
    value: v,
    lamp: needs.length ? { kind: 'bad', on: true, text: t('不足', 'Low') } : null,
    cls: 'uxh-cha-row',
    onPick: (row) => {
      const top = H.hireCap(s, v);
      const nx = H.HIRE_RARITIES.find((r) => H.capAt(r) > v);
      const facts: [string, string][] = [[t('いま', 'Now'), String(v)]];
      if (nx) facts.push([t(`${H.HERO_RARITY[nx].name}まで`, `To ${H.HERO_RARITY[nx].name}`), t(`あと ${H.capAt(nx) - v}`, `${H.capAt(nx) - v} more`)]);
      uxInfo({
        ico: 'crown',
        title: t('カリスマ度', 'Charisma'),
        lines: [t(`${H.HERO_RARITY[top].name}まで雇える。`, `You can hire up to ${H.HERO_RARITY[top].name}.`), ...needs.slice(0, 1)],
        facts,
        from: row,
        side: { label: t('くわしく', 'More'), onPick: (inf) => (inf.drop(), openCharismaUx(ctx)) },
      });
    },
  });
}

/** 名前だけの小さな札（テスト用に出しておく） */
export const _slotEl = slotEl;
