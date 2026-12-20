/**
 * 段 UIX3h：トロフィー（記章の棚）・遺物の展示館。方向 C「管制卓」。入のときだけ（docs/ISLAND_UIX.md「画面：トロフィーと図鑑」）。
 * 出す中身・押す先は今の画面（p1/trophyui.ts の openTrophies・trophyEl、p1/museumui.ts の openMuseum）と同じ。本体の関数は束（H）から使う。
 *
 * - トロフィー（束 R・R1：窓の階層の見本）：1 段目は記章の棚（絵と名前だけ。取った物は光る記章とチェックの札・まだの物は影と錠）。
 *   記章を押すと説明の窓（win.ts の uxInfo）：大きい記章・名前・条件の 1 文・表（取った日・何か月目・名前の由来）。説明の注記は見出しの「？」へ。
 *   開くと、取った記章が順に打たれる。取った瞬間の帯は記章が打たれ、押すと棚が開いてその記章の説明の窓が開く
 * - 展示館：数字の札（展示の価値・来館の見込み・入館料・次の節目まで あと N と計器）・入館料の推移（縦の棒）・節目のボーナス・
 *   展示の枠（飾った物・空き・増築で開く錠）。枠を押すと、選ぶ引き出し（飾れる遺物の札・価値の高い順・「外す」）。飾ると「展示」が打たれる
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { sparks } from '../fx';
import { uxKey, uxMeter, uxTape } from '../parts';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import { uxpBars, uxpCard, uxpDrawer, uxpSelect, uxpStamp, uxpStat } from '../sparts';
import { openInfo, uxHelp, uxInfo, uxRow, uxRows } from '../win';
import { H } from './h-deps';
import { enter, hIcon, ink, keepOpen, liveDraw, lite, mid, sect, hEmpty } from './h-kit';
import type { Ctx } from '../../p1/screens';
import type { TrophyDef } from '../../p1/trophy';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）
/** トロフィーの絵（今の絵文字の代わり。表に無いものは記章） */
export const TROPHY_ICO: Record<string, string> = { micromanage: 'search', first_head: 'share', first_duo: 'pair', first_clear: 'flag', epic_clear: 'crown', ch1_levy: 'note', ch3_origin: 'slab', ch4_envoy: 'compass', capital_clear: 'pillar', heir: 'seal' };
export const trophyIco = (id: string) => TROPHY_ICO[id] ?? 'medal';
/** 取った日（今の dateText と同じ） */
export function dateText(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}
/** 記章が打たれる間（開いたとき、取った物を順に。1 つ 140ms・10 個目からは同じ） */
export const stampDelay = (i: number) => 180 + Math.min(i, 10) * 140;

// ================================================================= トロフィー
/** 記章（棚の 1 つ）：取った物は光る面とランプ、まだの物は影 */
function badge(id: string, got: boolean, scale: 2 | 3 | 4 = 2): HTMLElement {
  const k = scale >= 4 ? 2 : 1;
  return el(`span.uxh-badge${got ? '.is-got' : ''}${scale > 2 ? '.is-big' : ''}`, { 'aria-hidden': 'true' }, hIcon('medal', got ? { color: '#ffb81f', hi: '#ffe394', lo: '#b8650d', scale } : { color: '#2f3657', hi: '#4a5486', lo: '#151829', scale }), el('span.uxh-badge-ico', hIcon(trophyIco(id), got ? { color: '#1a1c2e', hi: '#1a1c2e', lo: '#7a3f06', scale: k } : { color: '#4a5486', hi: '#4a5486', lo: '#151829', scale: k })));
}

/** 帯を押して開いたとき、説明の窓を開く記章（棚を描いたあとに開く） */
let focusNext: string | null = null;
/** いま説明の窓を開いている記章 */
let infoId: string | null = null;

/** 記章の説明の窓：大きい記章・名前・条件の 1 文・表（取った日／ゲームの何か月目／名前の由来）。まだの物は条件の 1 文だけ。キーは無し */
function trophyInfo(d: TrophyDef, from: HTMLElement | null) {
  const r = H.trophyBook().got[d.id];
  infoId = d.id;
  uxInfo({
    ico: badge(d.id, !!r, 4),
    title: d.name(),
    lines: [d.cond()],
    facts: r
      ? [
          [t('取った日', 'Earned'), dateText(r.at)],
          [t('ゲーム', 'In game'), t(`${Math.floor(r.day / 30) + 1} か月目`, `Month ${Math.floor(r.day / 30) + 1}`)],
          ...(d.from ? [[t('名前の由来', 'Named after'), d.from()] as const] : []),
        ]
      : undefined,
    from,
    cls: 'uxh-trinfo',
    onClose: () => {
      if (infoId === d.id) infoId = null;
    },
  });
}

export function openTrophiesUx(ctx: Ctx) {
  keepOpen(ctx, t('トロフィー', 'Trophies'), (c, body) => {
    const page = el('div.uxh-page.uxh-tro');
    body.append(page);
    return liveDraw(page, (anim: boolean) => {
      const b = H.trophyBook();
      const all = H.TROPHIES;
      const n = all.filter((x) => b.got[x.id]).length;
      const meter = uxMeter(all.length ? n / all.length : 0, 'good');
      const hits: { card: HTMLElement; stamp: ReturnType<typeof uxpStamp> }[] = [];
      const rows = all.map((d) => {
        const r = b.got[d.id];
        // 1 段目は記章の絵と名前だけ。取った物は光る記章とチェックの札、まだの物は影と錠（色だけにしない）
        const card = uxRow({
          ico: badge(d.id, !!r, 3),
          name: d.name(),
          lamp: r ? null : { ico: 'lock' },
          dim: !r,
          cls: `uxh-trv isl-tr${r ? ' is-got' : ''}`,
          attrs: { 'data-trophy': H.globalId(d.id) },
          onPick: (row) => trophyInfo(d, row),
        });
        if (r) {
          const stamp = uxpStamp('', { kind: 'amber' });
          card.append(stamp.el);
          hits.push({ card, stamp });
        }
        return card;
      });
      const shelf = uxRows(rows, { grid: true, cls: 'uxh-shelfv' });
      page.replaceChildren(
        el(
          'div.uxh-trh',
          badge('', n > 0, 3),
          el('span.uxh-tr-count', el('b.ux-num.uxh-big', `${n}`), el('span.ux-num.uxh-dim', `/ ${all.length}`)),
          el('span.uxh-trh-m', meter.el),
          uxHelp(t('トロフィー', 'Trophies'), [t('遊び方ごとの記録。セーブとは別に、この端末に残る。', 'A record of how you play, kept on this device apart from your save.'), t('bearko.games 共通のトロフィーへの登録は準備中。', 'Linking to shared bearko.games trophies is coming.')]),
        ),
        shelf,
      );
      // 開いたとき：取った記章が順に打たれる（動きを減らすときは、打たれたまま出す）
      if (!anim || isCalm()) for (const h of hits) h.stamp.show();
      else {
        enter(rows);
        hits.forEach((h, i) => setTimeout(() => h.card.isConnected && h.stamp.hit(null), stampDelay(i)));
      }
      // 描き直し：開いている説明の窓の選んだ形を、新しい行へ移す
      const keep = infoId && openInfo();
      if (keep && !keep.closed) keep.setFrom(rows[all.findIndex((x) => x.id === infoId)] ?? null);
      // 帯から来たとき：その記章の説明の窓を開く
      if (focusNext) {
        const k = all.findIndex((x) => x.id === focusNext);
        focusNext = null;
        // 札は幕のあいだに画面へ入る：入るまで待ってから開く（1 秒まで）
        const t0 = performance.now();
        const go = () => {
          if (rows[k].isConnected) return void trophyInfo(all[k], rows[k]);
          if (performance.now() - t0 < 1000) requestAnimationFrame(go);
        };
        if (k >= 0) requestAnimationFrame(go);
      }
      void c;
    });
  });
}

/** 取ったときの帯（今の目印 .isl-toast.isl-tr-pop。トーストの列に入れる）：記章が打たれる。押すと棚が開いて、その記章の説明の窓 */
export function trophyPopUx(d: TrophyDef): HTMLElement {
  const b = badge(d.id, true);
  const e = el('div.isl-toast.isl-tr-pop.uxh-trpop', el('span.uxh-trpop-pic', b), el('span.uxh-trpop-t', uxTape(el('b', t('トロフィー', 'Trophy')), 'amber'), el('b', d.name())));
  // 本体の聞き手（棚を開く）より先に付ける：棚を描いたあと、この記章の説明の窓を開く
  e.addEventListener('click', () => (focusNext = d.id));
  if (!isCalm()) {
    b.classList.add('is-hit');
    requestAnimationFrame(() => requestAnimationFrame(() => e.isConnected && sparks(mid(b), 12)));
  }
  return e;
}

// ================================================================= 遺物の展示館
/** 遺物 1 つのレアリティの札（色と文字。色だけに頼らない） */
function relicRar(id: number): HTMLElement {
  const r = H.extRarity(id) as keyof typeof H.RARITY_JA;
  const e = el(`span.uxh-rrar.is-${H.extRank(id)}`, H.RARITY_JA[r] ?? r);
  e.style.setProperty('--hc', H.RARITY_COLOR[r] ?? '#ccc');
  return e;
}

/** 飾ったばかりの枠（描き直したあと「展示」を打つ） */
let justShown: number | null = null;
export function openMuseumUx(ctx: Ctx) {
  justShown = null;
  keepOpen(ctx, t('遺物の展示館', 'Relic museum'), museumScreen);
}

function museumScreen(ctx: Ctx, body: HTMLElement) {
  const page = el('div.uxh-page.uxh-mus');
  body.classList.add('is-museum');
  body.append(page);
  const MB = H.DIG_BALANCE.museum;
  return liveDraw(page, (anim: boolean) => {
    const s = ctx.s();
    const value = H.museumValue(s);
    const visitors = Math.round(value * MB.visitors);
    const out: HTMLElement[] = [];
    // ---- 上は数字 2 つ（展示の価値・来館の見込み）と「くわしく」・「？」
    out.push(
      el(
        'div.uxh-mus-top',
        el(
          'div.uxp-stats.uxh-stats.uxh-mus-stats',
          uxpStat(t('展示の価値', 'Exhibit value'), value, { key: 'uxh.mus.v', digits: 3, size: 's', tone: 'amber' }).el,
          uxpStat(t('来館／月', 'Visitors / mo'), visitors, { key: 'uxh.mus.vis', unit: t('人', ''), size: 's' }).el,
        ),
        el('div.uxh-mus-keys', uxKey(el('b', t('くわしく', 'Details')), (b) => museumInfo(ctx, b), { cls: 'uxh-mus-more' }), museumHelp()),
      ),
    );
    if (!H.museumOpen(s)) out.push(el('p.uxh-warn', t('工事中。開いた月から来館者が来る。', 'Under construction. Visitors come once it opens.')));
    // ---- 展示の枠（絵と名前だけ。いまの枠 ＋ 次の増築の枠は錠）
    const slots = H.museumSlots(s);
    const items = s.museum?.items ?? [];
    const grid = el('div.uxh-mus-grid.isl-mus-grid');
    let hit: { box: HTMLElement; stamp: ReturnType<typeof uxpStamp> } | null = null;
    const rows: HTMLElement[] = [];
    for (let k = 0; k < Math.min(MB.slots[MB.slots.length - 1], slots + 4); k++) {
      if (k >= slots) {
        rows.push(
          uxRow({
            ico: hIcon('lock', { ...lite, color: '#4a5486', scale: 3 }),
            name: t('増築', 'Extend'),
            dim: true,
            cls: 'uxh-mus-slot isl-mus-slot is-locked',
            onPick: (row) => uxInfo({ ico: 'lock', title: t('展示室の増築で', 'Gallery extension'), lines: [t('地図の展示館の「設備投資」で枠が増える。', 'Add slots from the museum’s investment on the map.')], from: row }),
          }),
        );
        continue;
      }
      const id = items[k] ?? null;
      const row = uxRow({
        ico: id != null ? H.extIcon(id, 48) : hIcon('plus', { ...lite, scale: 3 }),
        name: id != null ? H.extName(id) : t('飾る', 'Display'),
        cls: `uxh-mus-slot isl-mus-slot ${id != null ? 'is-on' : 'is-empty'}`,
        attrs: { 'aria-label': id != null ? t(`枠 ${k + 1}：${H.extName(id)}`, `Slot ${k + 1}: ${H.extName(id)}`) : t(`枠 ${k + 1}：飾る`, `Slot ${k + 1}: display`) },
        // 飾った枠は説明の窓（入れ替える・外す）、空いた枠はそのまま選ぶ引き出し
        onPick: (r) => (id != null ? relicInfo(ctx, k, id, r) : pickRelic(ctx, k)),
      });
      if (justShown === k && id != null) {
        const stamp = uxpStamp(t('展示', 'On display'), { kind: 'amber' });
        row.append(stamp.el);
        hit = { box: row, stamp };
      }
      rows.push(row);
    }
    grid.append(uxRows(rows, { grid: true }));
    out.push(el('section.uxh-sec', sect(t(`展示 ${items.filter((x) => x != null).length} / ${slots}`, `On display ${items.filter((x) => x != null).length} / ${slots}`), 'pillar', { kind: 'dark' }), grid));
    page.replaceChildren(...out);
    if (anim && !isCalm()) enter(rows);
    if (hit) {
      const h0 = hit;
      justShown = null;
      requestAnimationFrame(() => {
        h0.stamp.hit(h0.box);
        sparks(mid(h0.box), 14, ['#ffb81f', '#fffdf3', '#5fe4ff']);
      });
    }
  });
}

/** 展示館の「？」：価値の決まり（長い説明の置き場） */
function museumHelp() {
  const MB = H.DIG_BALANCE.museum;
  return uxHelp(t('展示館', 'Museum'), [
    t(`価値 ＝ レアリティ（C ${MB.val.C}・U ${MB.val.U}・R ${MB.val.R}・E ${MB.val.E}・L ${MB.val.L}）×（1 ＋ ${MB.lvStep} ×（研究 Lv − 1））。`, `Value = rarity (C ${MB.val.C}, U ${MB.val.U}, R ${MB.val.R}, E ${MB.val.E}, L ${MB.val.L}) × (1 + ${MB.lvStep} × (research Lv − 1)).`),
    t(`来館者は価値 1 につき月 ${MB.visitors} 人・入館料 ${MB.fee} G。`, `${MB.visitors} visitors a month per value point, ${MB.fee} G each.`),
  ]);
}

/** 「くわしく」：入館料・次の節目・節目のボーナス・入館料の推移（縦の棒） */
function museumInfo(ctx: Ctx, from: HTMLElement) {
  const s = ctx.s();
  const MB = H.DIG_BALANCE.museum;
  const value = H.museumValue(s);
  const visitors = Math.round(value * MB.visitors);
  const mk = H.museumMarks(s);
  const marks = s.museum?.marks ?? 0;
  const info = uxInfo({
    ico: 'pillar',
    title: t('入館と節目', 'Visits & milestones'),
    lines: [t(`節目を超えるごとに、新商品の認知 +${Math.round(MB.known * 100)}%・ブランド +${MB.brand}。`, `Each milestone: new items known +${Math.round(MB.known * 100)}% faster, brand +${MB.brand}.`)],
    facts: [
      [t('入館料／月', 'Admissions / mo'), `${visitors * MB.fee} G`],
      [t('次の節目', 'Next milestone'), mk.next != null ? t(`${mk.next}（あと ${mk.left}）`, `${mk.next} (${mk.left} to go)`) : t('すべて達成', 'All reached')],
      [t('節目', 'Milestones'), `${marks} / ${MB.marks.length}`],
      [t('新商品の認知', 'Item awareness'), `+${Math.round(H.museumKnown(s) * 100)}%`],
      [t('ブランド力', 'Brand'), `+${marks * MB.brand}`],
    ],
    from,
    cls: 'uxh-mus-info',
  });
  const mh = H.museumHist(s.reports);
  if (mh.length) info.body.append(uxpBars(mh.map((x, k) => ({ label: H.monLab(x.month, k === 0), value: x.income, kind: k === mh.length - 1 ? ('main' as const) : ('' as const) })), { height: 110, cls: 'uxh-hist' }).el);
}

/** 飾った枠の説明の窓：遺物の絵・名前・表（レアリティ・研究・価値）。主のキー「入れ替える」（選ぶ引き出し）・弱いキー「外す」 */
function relicInfo(ctx: Ctx, k: number, id: number, from: HTMLElement) {
  const s = ctx.s();
  uxInfo({
    ico: H.extIcon(id, 64),
    title: H.extName(id),
    facts: [
      [t('レアリティ', 'Rarity'), relicRar(id)],
      [t('研究', 'Research'), H.stars(H.researchOf(s, id))],
      [t('価値', 'Value'), String(H.relicValue(s, id))],
    ],
    main: { label: t('入れ替える', 'Swap'), ico: 'star', onPick: (info) => (info.drop(), pickRelic(ctx, k)) },
    side: {
      label: t('外す', 'Remove'),
      onPick: (info) => {
        H.exhibit(s, k, null);
        info.drop();
        ctx.save();
        ctx.refresh();
        H.refreshSheet();
      },
    },
    from,
  });
}

/** 枠を押した：飾れる遺物（研究ノートの出土品。価値の高い順）を選ぶ引き出し。いま飾っている枠なら「外す」 */
function pickRelic(ctx: Ctx, k: number) {
  const s = ctx.s();
  const items = s.museum?.items ?? [];
  const cur = items[k] ?? null;
  let pick: number | null = null;
  const side = cur != null ? uxKey([hIcon('close', lite), el('b', t('外す', 'Remove'))], () => {
    H.exhibit(s, k, null);
    d.drop();
    ctx.save();
    ctx.refresh();
    H.refreshSheet();
  }, { kind: 'weak', ico: null, cls: 'uxh-mus-off' }) : null;
  const d = uxpDrawer({
    root: ctx.root,
    title: t(`枠 ${k + 1} に飾る遺物を選ぶ`, `Choose a relic for slot ${k + 1}`),
    ico: 'star',
    cls: 'uxh-mus-pick',
    side,
    decide: {
      label: t('飾る', 'Display'),
      onDecide: () => {
        if (pick == null) return;
        const before = s.museum?.marks ?? 0;
        const e = H.exhibit(s, k, pick);
        if (e) {
          ctx.sfx?.('error');
          ctx.toast(e === 'dup' ? t('同じ遺物は 1 枠まで', 'One slot per relic') : t('いまは飾れません', 'Can’t display that now'));
          return;
        }
        ctx.sfx?.('check');
        const gained = (s.museum?.marks ?? 0) - before;
        if (gained > 0) {
          ctx.sfx?.('levelup');
          ctx.toast(t(`展示の価値が節目を超えた！ 新商品の認知の上がり方 +${Math.round(gained * H.DIG_BALANCE.museum.known * 100)}%（ブランド力も）`, `Exhibit milestone! New items become known +${Math.round(gained * H.DIG_BALANCE.museum.known * 100)}% faster (brand up too)`));
        }
        justShown = k;
        d.drop();
        ctx.save();
        ctx.refresh();
        H.refreshSheet();
        // 次の空いた枠へ（続けて飾れるように。今と同じ）
        const next = (s.museum?.items ?? []).findIndex((x, i) => x == null && i < H.museumSlots(s));
        if (next >= 0) setTimeout(() => pickRelic(ctx, next), isCalm() ? 0 : 480);
      },
    },
  });
  const cands = H.exhibitable(s);
  if (!cands.length) {
    d.body.append(hEmpty(t('まだ遺物が無い。荒れ地やダンジョンで掘ってみよう。', 'No relics yet. Dig at a wasteland or a dungeon.'), { ico: 'pick' }));
    return;
  }
  const list = el('div.uxp-list');
  const cards: HTMLElement[] = [];
  for (const id of cands) {
    const at = items.indexOf(id);
    const card = uxpCard({
      pic: H.extIcon(id, 48),
      name: el('span.uxh-name', el('b', H.extName(id)), relicRar(id)),
      desc: el('span.uxh-amber', t(`価値 ${H.relicValue(s, id)}`, `Value ${H.relicValue(s, id)}`)),
      foot: at >= 0 ? el('span.uxh-dim', t(`展示中（枠 ${at + 1}）`, `On display (slot ${at + 1})`)) : undefined,
      off: at >= 0,
      onTap: at >= 0 ? undefined : (c) => {
        pick = id;
        for (const x of cards) uxpSelect(x, x === c, x === c);
        d.setDecide({ on: true, name: el('span', H.extName(id)) });
      },
      attrs: { 'data-relic': String(id) },
      cls: 'uxh-mus-cand',
    });
    cards.push(card);
    list.append(card);
  }
  d.body.append(list);
  uxSfx('tick');
}

/** 小さな見出しの絵（墨） */
export const inkIco = (name: string) => hIcon(name, ink);
