/**
 * 段 UIX3h：ヒーローの人事票・育成・昇格・教えの図鑑・組み合わせ図鑑。方向 C「管制卓」。入のときだけ（docs/ISLAND_UIX.md「画面：ヒーローの人事票と育成」）。
 * 出す中身・計算・押す先は今の画面（p1/growthui.ts の growthCard・itemsCard・playPromotion・openGrowth、p1/p2ui.ts の fitBlock・dexCard、
 * p1/lessonui.ts の lessonCard・openLessons・lessonPopEl）と同じ。本体の関数は束（H）から使う。
 *
 * - 人事票（選ぶ引き出しの器）：顔（2 倍）・段の札・Lv と経験値・いまの仕事・スタミナ・士気・能力の縦の棒・史実の適性・パッシブ。
 *   「担当を外す」は取り返しのつかない操作ではないが、持ち場が止まるので、今の引き出しと同じ 2 回押し（1 回目で「もう一度で外す」・3 秒で戻る）
 * - 育成：強化アイテムの棚・受け継いだ教え（型ごとの縦の棒）・組み合わせ図鑑・ヒーローごとの人事票の札（Lv・経験値の計器・パッシブ・昇格のキー）
 * - 昇格：段の札がめくれて上がる（もとの段 → 新しい段）・顔・「昇格！」・マインちゃんの一言（押すと閉じる）
 * - 教えの図鑑：型ごとの縦の棒（上限の線）・受け継いだ教え（紙）・まだの人（影）
 */
import { isEn, t } from '../../../i18n';
import { el, type Kid } from '../dom';
import { shake, uxKey, uxLamp, uxMeter } from '../parts';
import { sparks } from '../fx';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import { uxpDrawer, uxpPaper, uxpStamp, uxpStat } from '../sparts';
import { openInfo, uxHelp, uxInfo, uxRow, uxRows } from '../win';
import { H } from './h-deps';
import { aptBars, bestLine, bestTask, enter, face, hIcon, keepOpen, keyLabel, lite, liveDraw, mid, rankChip, rarOf, rarTag, sect, hEmpty } from './h-kit';
import { moraleTag } from './hr';
import type { Ctx } from '../../p1/screens';
import type { HeroRarity, LessonType, PromoItem } from '../../p1/data';
import type { P1State, Staff } from '../../p1/model';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）
/** 教えの型の絵（今の絵文字の代わり。色だけにしない：型の名前を必ず添える） */
export const LESSON_ICO: Record<LessonType, string> = { decide: 'target', speed: 'bolt', steady: 'brick', novel: 'bulb', people: 'people', customer: 'cart', numbers: 'bars', deal: 'share' };
/** 組み合わせの種類の絵 */
export const DUO_ICO: Record<string, string> = { ally: 'share', kin: 'pair', mentor: 'book', rival: 'arrow', tension: 'bolt' };
/** 外すの 2 回押し：1 回目から戻るまで */
export const RELEASE_MS = 3000;
/** 昇格の札がめくれる（もとの段が縮んで、新しい段が開く） */
export const PROMO_FLIP_MS = 420;

// ================================================================= 人事票（1 人）
/** ヒーローの人事票を引き出しで開く（スタッフの名簿・そのほかの仕事・育成の札から） */
export function openHeroSheet(ctx: Ctx, hero: number) {
  const s = ctx.s();
  const st = H.staffOf(s, hero);
  if (!st) return;
  const d = uxpDrawer({ root: ctx.root, title: t('人事票', 'Profile'), cls: 'uxh-sheet' });
  d.body.append(...sheetBody(ctx, s, st, d.close));
}

function sheetBody(ctx: Ctx, s: P1State, st: Staff, close: () => void): HTMLElement[] {
  const rar = rarOf(st);
  const need = H.xpNeed(st.level ?? 1);
  const cap = H.atCap(st);
  const xp = uxMeter(cap ? 1 : (st.xp ?? 0) / need, cap ? '' : 'cyan');
  const sta = st.stamina / st.stats.hp;
  const sm = uxMeter(sta, sta > 0.3 ? 'good' : '');
  sm.el.classList.add(sta > 0.3 ? 'is-ok' : 'is-low');
  const out: HTMLElement[] = [];
  out.push(
    el(
      'div.uxh-prof',
      el('span.uxh-prof-pic', face(st.hero, 128, { scale: 2, breathe: st.task == null })),
      el(
        'span.uxh-prof-b',
        el('span.uxh-name', el('b', H.heroName(st.hero)), rarTag(rar)),
        el('span.uxh-prof-lv', el('b.ux-num', `Lv ${st.level ?? 1}`), el('span.ux-num.uxh-dim', `/ ${H.capOf(st)}`)),
        xp.el,
        el('span.uxh-dim', cap ? t('上限 Lv（経験値は入りません）', 'Level cap (no more XP)') : t(`経験値 ${Math.floor(st.xp ?? 0)} / ${need}`, `XP ${Math.floor(st.xp ?? 0)} / ${need}`)),
        el('span.uxh-prof-job', hIcon('compass', lite), el('span', H.jobLabel(ctx.s(), st))),
        el('span.uxh-sta', el('span.uxh-sta-k', t('スタミナ', 'Stamina')), sm.el, el('span.ux-num.uxh-dim', st.resting ? t('休憩中', 'Resting') : `${Math.round(st.stamina)}/${st.stats.hp}`)),
        moraleTag(st),
      ),
    ),
  );
  out.push(el('section.uxh-sec', sect(t('能力（仕事ごとの向き不向き）', 'Aptitude by job'), 'bars', { kind: 'dark', right: bestLine(st.stats, t('いちばん', 'Best')) }), aptBars(st.stats).el));
  const fb = fitPanel(s, st.hero, !!st.resting);
  if (fb) out.push(fb);
  out.push(passives(st));
  // 担当を外す：今の引き出しと同じ 2 回押し（止まる持ち場があるとき、外すと止まる）
  const keys: Kid[] = [];
  const canFree = st.task != null && st.task !== 'train' && st.task !== 'manager' && st.task !== 'lead';
  if (canFree) {
    let armed = 0;
    const lab = el('b', t('担当を外す', 'Unassign'));
    const k = uxKey([hIcon('close', lite), lab], () => {
      if (!armed) {
        armed = window.setTimeout(() => {
          armed = 0;
          lab.textContent = t('担当を外す', 'Unassign');
          k.classList.remove('is-armed');
        }, RELEASE_MS);
        lab.textContent = t('もう一度で外す', 'Tap again to unassign');
        k.classList.add('is-armed');
        uxSfx('deny');
        shake(k);
        return;
      }
      clearTimeout(armed);
      if (!H.releaseHero(ctx.s(), st.hero)) return;
      close();
      H.after(ctx);
    }, { kind: 'danger', ico: null, cls: 'uxh-free', attrs: { 'data-ux-quiet': '' } });
    keys.push(k);
  }
  keys.push(uxKey(keyLabel('rankup', t('育成', 'Growth')), () => (close(), H.openGrowth(ctx, st.hero)), { kind: 'weak', ico: null }));
  keys.push(uxKey(keyLabel('coin', t('給与・労務', 'Pay & welfare')), () => (close(), H.openPayroll(ctx)), { kind: 'weak', ico: null }));
  out.push(el('div.uxh-keys.uxh-prof-keys', keys));
  return out;
}

/** 史実の適性（向いている役の札・根拠・ひとこと・部門と役職ごとの 16 の札・組み合わせの数）。調査の無いヒーローは null（今の fitBlock と同じ） */
export function fitPanel(s: P1State, hero: number, resting = false): HTMLElement | null {
  const best = H.bestFits(hero);
  if (!best.length) return null;
  const chip = (k: (typeof best)[number], short = false) => {
    const g = H.gradeOf(hero, k);
    if (!g) return null;
    const e = el(`span.uxh-grade.is-${g.toLowerCase()}`, { title: H.whyOf(hero, k) || undefined }, short ? null : el('span', H.fitName(k)), el('b.ux-num', g));
    e.style.setProperty('--hc', H.GRADE_COLOR[g]);
    return e;
  };
  const box = el('section.uxh-sec.uxh-fit', sect(t('史実の適性', 'Historical fit'), 'book', { kind: 'dark' }), el('div.uxh-fit-best', best.map((k) => chip(k))));
  const top = best.find((k) => H.whyOf(hero, k));
  if (top) box.append(el('p.uxh-note', H.fitLine(hero, top)));
  const say = H.lineOf(hero, resting ? 'tired' : 'greet', s.day >> 4);
  if (say) box.append(uxpPaper({ plain: true, cls: 'uxh-say' }, el('p', t(`「${say}」`, `“${say}”`))));
  const det = el('details.uxh-fit-all', el('summary', t('部門・役職ごとの適性', 'Fit by department and role')));
  const grid = el('div.uxh-fit-grid');
  for (const k of H.FIT_KEYS) {
    const c = chip(k);
    if (!c) continue;
    const w = H.whyOf(hero, k);
    grid.append(el('div.uxh-fit-cell', c, w ? el('span.uxh-dim', w) : null));
  }
  det.append(grid);
  box.append(det);
  const ds = H.duosOfHero(hero);
  if (ds.length) box.append(el('p.uxh-dim', t(`組み合わせ：${ds.filter((d) => s.duo?.found[d.id]).length} / ${ds.length} を見つけた`, `Pairings: found ${ds.filter((d) => s.duo?.found[d.id]).length} / ${ds.length}`)));
  return box;
}

/** パッシブ（開いたもの・次の節目の予告） */
function passives(st: Staff): HTMLElement {
  const pct = (v: number) => Math.round(v * 1000) / 10;
  const row = (slot: number, k: Parameters<typeof H.passiveName>[2], tier: number | null, at?: number) =>
    el(
      `div.uxh-pas${tier == null ? '.is-next' : ''}`,
      uxLamp('good', tier != null),
      el('span.uxh-pas-b', el('b', H.passiveName(st.hero, slot, k, isEn) + (tier != null && tier > 1 ? ` ${'+'.repeat(Math.min(5, tier - 1))}` : '')), el('span.uxh-dim', H.PASSIVES[k].note(pct(H.passiveValue(k, tier ?? 1))))),
      tier == null && at ? el('span.uxh-pas-at.ux-tape', el('b', t(`Lv ${at} で`, `Lv ${at}`))) : null,
    );
  const list = el('div.uxh-pas-list');
  (st.passives ?? []).forEach((p, k) => list.append(row(k, p.k, p.tier)));
  const nx = H.nextPassive(st);
  if (nx) list.append(row(nx.slot, nx.k, null, nx.at));
  if (!(st.passives ?? []).length && !nx) list.append(el('p.uxh-dim', t('パッシブはありません', 'No passives')));
  return el('section.uxh-sec', sect(t('パッシブ', 'Passives'), 'star4', { kind: 'dark' }), list);
}

// ================================================================= ヒーローの育成
/** 強化アイテムの絵（仮の絵：CSS の菱形。段の色） */
export function itemIco(k: PromoItem, big = false): HTMLElement {
  const e = el(`span.uxh-item.is-${k.toLowerCase()}${big ? '.is-big' : ''}`, { title: H.PROMO_ITEM[k].name, 'aria-hidden': 'true' });
  e.style.setProperty('--hc', H.HERO_RARITY[k].color);
  return e;
}
/** 昇格できない理由・できるときの一言（今の promoText と同じ） */
function promoText(s: P1State, st: Staff): string {
  const e = H.promoLock(st, s.heroItems);
  const next = H.promoItemOf(st);
  if (e === 'top') return t('最高のレアリティです', 'Highest rarity');
  if (e === 'born') return t('これ以上は、生まれつきの Legendary だけ', 'Only born-Legendary heroes go further');
  if (e === 'cap') return t(`Lv ${H.capOf(st)} に届くと昇格できます`, `Reach Lv ${H.capOf(st)} to promote`);
  if (e === 'item' && next) return t(`「${H.PROMO_ITEM[next].name}」が要ります（いま 0）`, `Needs a ${H.PROMO_ITEM[next].name} (you have 0)`);
  return next ? t(`「${H.PROMO_ITEM[next].name}」を 1 つ使って ${H.HERO_RARITY[next].name} へ`, `Use a ${H.PROMO_ITEM[next].name} → ${H.HERO_RARITY[next].name}`) : '';
}

let growthFocus: number | undefined;
export function openGrowthUx(ctx: Ctx, focus?: number) {
  growthFocus = focus;
  keepOpen(ctx, t('ヒーローの育成', 'Hero growth'), growthScreen);
}

/**
 * 束 R（R4）：一覧の窓。要点（昇格できる人数）と「？」・持ち物の 3 行（強化アイテム・教え・組み合わせ図鑑）・ヒーローごとの 1 行（顔・名前・Lv・昇格できる印）。
 * 行を押すと説明の窓（昇格の一言・Lv と経験値・得意な仕事・主のキー「昇格する」・弱いキー「人事票」）。
 */
function growthScreen(ctx: Ctx, body: HTMLElement) {
  const page = el('div.uxh-page.uxh-grow');
  body.append(page);
  let scrolled = false;
  return liveDraw(page, (anim: boolean) => {
    const s = ctx.s();
    const motion = anim && !isCalm();
    const out: HTMLElement[] = [];
    // ---- ヒーローごと（昇格できる人 → Lv の高い順）
    const list = [...s.staff].sort((a, b) => Number(!H.promoLock(b, s.heroItems)) - Number(!H.promoLock(a, s.heroItems)) || (b.level ?? 1) - (a.level ?? 1));
    const canN = list.filter((x) => !H.promoLock(x, s.heroItems)).length;
    // ---- 要点：昇格できる人数（と「？」）
    out.push(
      el(
        'div.uxh-top',
        uxpStat(t('昇格できる', 'Can promote'), canN, { key: 'uxh.gr.can', unit: t('人', ''), digits: 2, size: 's', tone: canN ? 'amber' : '' }).el,
        uxHelp(t('ヒーローの育成', 'Hero growth'), [
          t('働くと経験値が入り、Lv が上がるほど能力が少しずつ上がる。', 'Heroes gain XP by working; each level raises their stats a little.'),
          t('Lv の節目でパッシブが開く。上限 Lv に届いたら、強化アイテムで昇格（レアリティが 1 段上がる）。', 'Passives open at milestone levels. At the level cap, a promotion item raises their rarity one step.'),
        ]),
      ),
    );
    // ---- 持ち物：強化アイテム・受け継いだ教え（段 S1）・組み合わせ図鑑（段 P2）
    const items = H.PROMO_ITEMS.reduce((a, k) => a + (s.heroItems?.[k] ?? 0), 0);
    const d = H.lessonDex(s);
    const duoN = H.duoFoundN(s);
    out.push(
      uxRows([
        uxRow({ ico: itemIco(H.PROMO_ITEMS[0]), name: t('強化アイテム', 'Promotion items'), value: items, cls: 'uxh-g-items', onPick: (row) => itemsInfo(s, row) }),
        uxRow({ ico: hIcon('book', lite), name: t('受け継いだ教え', 'Lessons'), value: d.got.length + H.townLessons(s).length, cls: 'uxh-g-ls isl-ls-open', onPick: () => openLessonsUx(ctx) }),
        uxRow({ ico: hIcon('pair', lite), name: t('組み合わせ図鑑', 'Pairings'), value: `${duoN}/${H.DUOS.length}`, cls: 'uxh-g-dex', onPick: (row) => dexInfo(s, row) }),
      ]),
    );
    const rows = list.map((st) => growthRow(ctx, s, st));
    out.push(el('section.uxh-sec', sect(t('ヒーロー', 'Heroes'), 'people', { kind: 'dark' }), list.length ? uxRows(rows, { cls: 'uxh-grow-list' }) : hEmpty(t('まだいません', 'None yet'), { ico: 'people' })));
    page.replaceChildren(...out);
    const op = openInfo();
    const opId = op?.from?.dataset.hero;
    if (op && !op.closed && opId) {
      const r = rows.find((c) => c.dataset.hero === opId);
      if (r) op.setFrom(r);
    }
    if (motion) enter(rows);
    if (!scrolled && growthFocus != null) {
      scrolled = true;
      const f = rows.find((r) => r.dataset.hero === String(growthFocus));
      if (f) requestAnimationFrame(() => (f.scrollIntoView({ block: 'center' }), growthInfo(ctx, growthFocus!, f)));
    }
  });
}

/** 強化アイテムの説明の窓（段ごとの数・入り方） */
function itemsInfo(s: P1State, row: HTMLElement) {
  uxInfo({
    ico: itemIco(H.PROMO_ITEMS[0], true),
    title: t('強化アイテム', 'Promotion items'),
    lines: [t('発表・制覇・依頼・ダンジョンの奥で手に入る。', 'From findings, conquests, requests and deep dungeons.'), t('ランクアップの災害でも失わない。', 'Never lost in rank-up disasters.')],
    facts: H.PROMO_ITEMS.map((k) => [H.PROMO_ITEM[k].name, `×${s.heroItems?.[k] ?? 0}`] as const),
    from: row,
  });
}
/** 組み合わせ図鑑の説明の窓（見つけた組み合わせの名前と、まだの数） */
function dexInfo(s: P1State, row: HTMLElement) {
  const found = H.duoDex(s).filter((r) => r.found);
  const info = uxInfo({
    long: true,
    cls: 'is-tall',
    ico: 'people',
    title: t('組み合わせ図鑑', 'Pairings'),
    lines: [t('史実でつながる人が、同じ会社や町にそろうと見つかる。', 'Found when historically linked heroes work together.')],
    facts: [[t('見つけた', 'Found'), `${found.length} / ${H.DUOS.length}`]],
    from: row,
  });
  info.body.append(dexPanel(s));
}

/** ヒーローの 1 行（顔・名前・Lv・昇格できる印）。今の目印 data-hero・is-focus */
function growthRow(ctx: Ctx, s: P1State, st: Staff): HTMLElement {
  const can = !H.promoLock(st, s.heroItems);
  return uxRow({
    ico: face(st.hero, 40),
    name: H.heroName(st.hero),
    value: `Lv ${st.level ?? 1}`,
    lamp: can ? { kind: 'good', on: true, blink: true, text: t('昇格', 'Up') } : H.atCap(st) ? { text: t('上限', 'Cap') } : null,
    cls: `uxh-grow-row${can ? ' uxh-can' : ''}${st.hero === growthFocus ? ' is-focus' : ''}`,
    attrs: { 'data-hero': st.hero },
    onPick: (row) => growthInfo(ctx, st.hero, row),
  });
}

/** ヒーローの説明の窓（育成）：顔・段・昇格の一言・Lv と経験値・得意な仕事。主のキー「昇格する」（今の目印 isl-hpromo-go）・弱いキー「人事票」 */
function growthInfo(ctx: Ctx, hero: number, row: HTMLElement) {
  const s = ctx.s();
  const st = H.staffOf(s, hero);
  if (!st) return;
  const rar = rarOf(st);
  const cap = H.atCap(st);
  const need = H.xpNeed(st.level ?? 1);
  const next = H.promoItemOf(st);
  const can = !H.promoLock(st, s.heroItems) && !!next;
  const b = bestTask(st.stats);
  const pic = face(st.hero, 64);
  const info = uxInfo({
    ico: pic,
    title: H.heroName(st.hero),
    lines: [promoText(s, st)].filter(Boolean),
    facts: [
      [t('Lv', 'Level'), `${st.level ?? 1} / ${H.capOf(st)}`],
      [t('経験値', 'XP'), cap ? t('上限', 'Cap') : `${Math.floor(st.xp ?? 0)} / ${need}`],
      [t('得意', 'Best at'), el('span.uxh-ci-best', el('b', b.name), rankChip(b.apt))],
      [t('パッシブ', 'Passives'), String((st.passives ?? []).length)],
    ],
    from: row,
    cls: 'uxh-grow-info',
    main: can && next
      ? {
          label: t(`昇格する（${H.HERO_RARITY[next].name}へ）`, `Promote (to ${H.HERO_RARITY[next].name})`),
          ico: 'up',
          cls: 'uxh-promo isl-hpromo-go',
          onPick: (inf) => {
            const r = H.promote(ctx.s(), st.hero);
            if (typeof r !== 'object') return;
            ctx.sfx?.('levelup');
            const from = mid(inf.mainKey ?? pic);
            inf.drop();
            H.after(ctx);
            playPromotionUx(ctx.root, st.hero, r.from, r.to, undefined, from);
          },
        }
      : undefined,
    side: { label: t('人事票', 'Profile'), onPick: (inf) => (inf.drop(), openHeroSheet(ctx, st.hero)) },
  });
  info.body.querySelector('.uxv-top')?.append(el('div.uxh-ci-best', rarTag(rar)));
}

// ================================================================= 昇格の演出
/**
 * 昇格：暗い幕・顔（3 倍）・段の札がめくれて上がる（もとの段が縮み、新しい段が開いて打たれる）・「昇格！」・マインちゃんの一言。押すと閉じる。
 * 動きを減らすときは、めくりも火花もなく、新しい段の札がすぐ出る
 */
export function playPromotionUx(root: HTMLElement, hero: number, from: HeroRarity, to: HeroRarity, done?: () => void, origin?: { x: number; y: number }) {
  const a = rarTag(from, true);
  const b = rarTag(to, true);
  const flip = el('span.uxh-pf-flip', a, b);
  const stamp = uxpStamp(t('昇格', 'Promoted'), { kind: 'good' });
  const line =
    to === 'LL'
      ? t(`すごい！ ${H.heroName(hero)}がリミテッド・レジェンドに！`, `Amazing! ${H.heroName(hero)} is now Limited Legendary!`)
      : t(`${H.heroName(hero)}が${H.HERO_RARITY[to].name}に昇格！ 上限 Lv ${H.HERO_GROWTH.cap[to]}`, `${H.heroName(hero)} is now ${H.HERO_RARITY[to].name}! Level cap ${H.HERO_GROWTH.cap[to]}`);
  const mine = el('img.uxh-pf-mine', { src: H.assetUrl('mch/Image/Characters/navi_ain_speak_00_talk.png'), alt: '' });
  const box = el(
    'div.uxh-pf-box.ux-plate',
    el('div.ux-screws'),
    el('span.uxh-pf-face', face(hero, 192, { scale: 3 })),
    el('b.uxh-pf-title', t('昇格！', 'Promoted!')),
    el('span.uxh-pf-badges', el('span.uxh-pf-from', rarTag(from, true)), hIcon('next', { ...lite, scale: 2 }), flip, stamp.el),
    el('div.uxh-pf-say', mine, uxpPaper({ plain: true }, el('p', line))),
    el('span.uxh-dim', t('タップで進む', 'Tap to continue')),
  );
  const ov = el(`div.isl-hpfx.uxh-pf.is-${to.toLowerCase()}`, { role: 'dialog', 'aria-label': line }, box);
  ov.style.setProperty('--hc', H.HERO_RARITY[to].color);
  const close = () => {
    ov.remove();
    done?.();
  };
  ov.addEventListener('click', close);
  root.append(ov);
  uxSfx('rankup');
  if (isCalm()) {
    flip.classList.add('is-done');
    stamp.show();
    return;
  }
  if (origin) sparks(origin, 12);
  setTimeout(() => {
    flip.classList.add('is-turn');
    uxSfx('page', { step: 4 });
  }, 360);
  setTimeout(() => {
    flip.classList.add('is-done');
    stamp.hit(box);
    sparks(mid(flip), 18, [H.HERO_RARITY[to].color, '#fffdf3', '#ffb81f']);
  }, 360 + PROMO_FLIP_MS);
}

// ================================================================= 教え（段 S1）
const typeChip = (k: LessonType, n?: number) => {
  const e = el('span.uxh-ltype', hIcon(LESSON_ICO[k], lite), el('span', H.lessonTypeName(k)), n != null ? el('b.ux-num', String(n)) : null);
  e.style.setProperty('--hc', H.LESSON_COLOR[k]);
  return e;
};
/** 教えの型の印（型の色の面 ＋ 型の絵。色だけにしない：絵が型ごとに違う） */
const typeMark = (k: LessonType) => {
  const e = el('span.uxh-lmark', hIcon(LESSON_ICO[k], { ...lite, scale: 2 }));
  e.style.setProperty('--hc', H.LESSON_COLOR[k]);
  return e;
};

/**
 * 教えの図鑑（今と同じく、ほかの窓と同じ層の窓 .isl-modal に出す。閉じるキー・外・Esc で閉じる）。
 * 束 R・R1：1 段目は 要点（受け継いだ数）と一覧（型の印＋教えの名前）だけ。押すと説明の窓（教えの言葉・もと・だれから・いつ）。
 * まだの人は顔の影と名前と「あと N 回」。型ごとの数は、押すと効き目。説明の注記は見出しの「？」へ
 */
export function openLessonsUx(ctx: Ctx, focus?: number) {
  ctx.root.querySelector('.isl-ls-modal')?.remove();
  const s = ctx.s();
  const d = H.lessonDex(s);
  const m = el('div.isl-modal.isl-ls-modal.uxh-lsm');
  const close = () => {
    openInfo()?.drop();
    m.remove();
    removeEventListener('keydown', onKey);
    uxSfx('close');
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  const town = H.townLessons(s);
  const townAll = H.townIds().length;
  const counts = H.lessonCounts(s);
  const sep = t('・', ' · ');
  const help = uxHelp(t('教えの図鑑', 'Lessons'), [
    t('偉人と仕事を重ねると、その人の流儀が社長に残る。', 'Work with the greats and their way stays with you.'),
    t('町の教えは石板に刻まれた昔の Lime の知恵。', 'Town lessons are old Lime’s wisdom, carved on tablets.'),
    t(`教えは型ごとに ${H.LESSON.cap} つまで、社長の判断を少し強くする。`, `Lessons make your calls a little stronger, up to ${H.LESSON.cap} per type.`),
    t(`ほかに ${d.rest} 人の偉人が教えを持っている。`, `${d.rest} more greats have lessons to share.`),
  ], { root: m });
  const body = el('div.uxh-lsm-body');
  const panel = el('div.uxh-lsm-panel.ux-plate', { role: 'dialog', 'aria-label': t('教えの図鑑', 'Lessons') }, el('div.ux-screws'), el('div.uxh-lsm-head', hIcon('book', { ...lite, scale: 2 }), el('h2', t('教えの図鑑', 'Lessons')), help, uxKey('', close, { ico: 'close', cls: 'uxh-lsm-x', attrs: { 'aria-label': t('閉じる', 'Close') } })), body);
  m.append(panel);
  m.addEventListener('click', (e) => {
    if (e.target === m) close();
  });
  addEventListener('keydown', onKey);
  ctx.root.append(m);
  ctx.sfx?.('page');
  uxSfx('open');
  const when = (g: { day: number; sec?: string; late?: boolean }) =>
    g.late ? t('前の記録から', 'Earlier records') : [H.secName(g.sec) ?? '', t(`${Math.floor(g.day / 30) + 1} か月目`, `Month ${Math.floor(g.day / 30) + 1}`)].filter(Boolean).join(sep);
  const why = (g: { via: string; ms?: string }) => (g.via === 'ms' ? H.msName(g.ms ?? '') : g.via === 'prop' ? t('提案が当たった月', 'An approval paid off') : t('いっしょに働いて', 'Working side by side'));
  const info = (o: Parameters<typeof uxInfo>[0]) => uxInfo({ ...o, root: m });
  // 要点 1 つ（受け継いだ数）
  body.append(el('div.uxh-lsm-top', el('b.ux-num.uxh-big', String(d.got.length + town.length)), el('span', t('受け継いだ教え', 'Lessons inherited'))));
  // 偉人の教え：型の印 ＋ 教えの名前
  const got = d.got.map((r) => {
    const x = H.lessonText(r.hero);
    const g = r.got!;
    return uxRow({
      ico: typeMark(r.type),
      name: x?.name ?? H.heroName(r.hero),
      cls: 'uxh-lsv',
      attrs: { 'data-lesson': String(r.hero) },
      onPick: (row) =>
        info({
          ico: face(r.hero, 64),
          title: x?.name ?? H.heroName(r.hero),
          lines: [x?.body ? t(`「${x.body}」`, `“${x.body}”`) : '', x?.root ? t(`もと：${x.root}`, `From: ${x.root}`) : ''].filter(Boolean),
          facts: [
            [t('だれから', 'From'), H.heroName(r.hero)],
            [t('型', 'Type'), H.lessonTypeName(r.type)],
            [t('いつ', 'When'), when(g)],
            [t('きっかけ', 'How'), why(g)],
          ],
          from: row,
          long: true,
        }),
    });
  });
  body.append(el('section.uxh-sec', sect(t(`偉人 ${d.got.length} / ${d.total}`, `Greats ${d.got.length} / ${d.total}`), 'check', { kind: 'dark' }), got.length ? uxRows(got) : hEmpty(t('はじめて町を制覇した日に、最初に雇った偉人が教えてくれる。', 'The first great you hired shares one the day you conquer your first town.'), { ico: 'book' })));
  // 町の教え：石板の絵 ＋ 題
  const tw = town.map((x) =>
    uxRow({
      ico: 'slab',
      name: x.title,
      cls: 'uxh-lsv',
      onPick: (row) => info({ ico: x.chief != null ? face(x.chief, 64) : 'slab', title: x.title, lines: [x.body], facts: [[t('石板', 'Tablet'), H.secName(x.sector) ?? '']], from: row, long: true }),
    }),
  );
  body.append(el('section.uxh-sec', sect(t(`町 ${town.length} / ${townAll}`, `Towns ${town.length} / ${townAll}`), 'book', { kind: 'dark' }), tw.length ? uxRows(tw) : hEmpty(t('発掘で見つけた石板を読むと、ここに残る。', 'Read tablets you dig up to keep them here.'), { ico: 'book' })));
  // まだの人：顔の影 ＋ 名前 ＋ あと N 回
  const near = d.near.map((r) => {
    const left = Math.max(0, H.LESSON.need - r.met);
    return uxRow({
      ico: face(r.hero, 40, { off: true }),
      name: H.heroName(r.hero),
      value: left > 0 ? t(`${left} 回`, `${left}`) : null,
      lamp: left > 0 ? null : { kind: 'good', on: true, blink: true },
      dim: true,
      cls: 'uxh-lsv',
      onPick: (row) =>
        info({
          ico: face(r.hero, 64, { off: true }),
          title: H.heroName(r.hero),
          lines: [left > 0 ? t(`あと ${left} 回いっしょに働くと聞ける。`, `${left} more jobs together.`) : t('次の月の締めで聞けそう。', 'Likely at the next month-end.'), t('提案を承認して当たれば、すぐ聞ける。', 'Or right away if an approved proposal pays off.')],
          facts: [[t('型', 'Type'), H.lessonTypeName(r.type)]],
          from: row,
        }),
    });
  });
  if (near.length) body.append(el('section.uxh-sec', sect(t(`まだ ${near.length}`, `Not yet ${near.length}`), 'people', { kind: 'dark' }), uxRows(near)));
  // 型ごとの数：押すと効き目
  const types = H.LESSON_TYPES.map((k) =>
    uxRow({
      ico: typeMark(k),
      name: H.lessonTypeName(k),
      value: String(counts[k]),
      dim: !counts[k],
      cls: 'uxh-lsv',
      onPick: (row) =>
        info({
          ico: typeMark(k),
          title: H.lessonTypeName(k),
          lines: [counts[k] ? H.fxLine(k, H.lessonLive(s, k)) : H.fxLine(k)],
          facts: [[t('受け継いだ数', 'Inherited'), t(`${counts[k]} / ${H.LESSON.cap}`, `${counts[k]} / ${H.LESSON.cap}`)]],
          from: row,
          long: true,
        }),
    }),
  );
  body.append(el('section.uxh-sec', sect(t('型ごと', 'By type'), 'bars', { kind: 'dark' }), uxRows(types)));
  if (!isCalm()) enter([...got, ...tw, ...near]);
  // 束 Q（W3H）：お知らせから来たときは、その教えの行へ送って、説明の窓を開く
  const row = focus != null ? body.querySelector<HTMLElement>(`[data-lesson="${focus}"]`) : null;
  if (row) {
    row.scrollIntoView({ block: 'center' });
    row.click();
  }
}

/**
 * 受け継いだときのお知らせ（トーストの列に入れる。押すと図鑑のその教え）。今の目印 .isl-toast.isl-ls-pop。帯の着せ替え（c-dress）が組み直さないよう、ランプを先頭に置く。
 * 束 Q（W3H）：2 行まで（1 行目：顔・名前・教え「◯◯」／2 行目：型の札と効き目）。偉人の言葉は図鑑と受け取る場面の会話で読める（開いている画面の題とタブを長く隠さない）
 */
export function lessonPopUx(hero: number, onOpen?: () => void): HTMLElement {
  const x = H.lessonText(hero);
  const e = el(
    'div.isl-toast.isl-ls-pop.uxh-lspop',
    uxLamp('good', true),
    face(hero, 32),
    el('span.uxh-lspop-t', x ? [el('b', t(`${H.heroName(hero)}　教え「${x.name}」`, `${H.heroName(hero)} · lesson “${x.name}”`)), el('span.uxh-lspop-fx', typeChip(x.type), el('span', H.fxLine(x.type)))] : el('b', H.heroName(hero))),
  );
  if (onOpen) {
    e.classList.add('is-tap');
    e.addEventListener('click', onOpen);
  }
  if (!isCalm()) requestAnimationFrame(() => sparks(mid(e), 10, ['#36e08b', '#fffdf3', '#ffb81f']));
  return e;
}
/** 束 Q（W3H）：2 つ以上たまった教え（古いセーブを開いた・同じ日に重なった）は 1 つにまとめる。押すと図鑑 */
export function lessonsPopUx(heroes: number[], onOpen?: () => void): HTMLElement {
  const e = el(
    'div.isl-toast.isl-ls-pop.uxh-lspop.uxh-lspop-n',
    uxLamp('good', true),
    face(heroes[0], 32),
    el('span.uxh-lspop-t', el('b', t(`教えを ${heroes.length} つ受け継いだ`, `${heroes.length} lessons inherited`)), el('span.uxh-dim', heroes.slice(0, 3).map((h) => H.heroName(h)).join(t('・', ', ')) + (heroes.length > 3 ? t(' ほか', ' and more') : ''))),
  );
  if (onOpen) {
    e.classList.add('is-tap');
    e.addEventListener('click', onOpen);
  }
  if (!isCalm()) requestAnimationFrame(() => sparks(mid(e), 10, ['#36e08b', '#fffdf3', '#ffb81f']));
  return e;
}

/**
 * 束 Q（W4T）：受け取る場面の「図鑑の頁が 1 枚めくれる」絵（会話の器の上の絵 el。マインちゃんの枚）。
 * 前の頁（地の紙）の上に、新しい頁が左を軸にめくれて重なる（LPAGE_MS）。めくれたら紙の音。動きを減らすときは、めくれずに置かれる
 */
export const LPAGE_MS = 420;
export function lessonPageUx(hero: number, n: number): HTMLElement {
  const x = H.lessonText(hero);
  const calm = isCalm();
  const page = uxpPaper(
    { cls: `uxh-lpage-p${calm ? '' : '.is-flip'}` },
    el('div.uxh-lpage-h', el('span.ux-num', t(`教えの図鑑　${n} 頁`, `Lessons · page ${n}`)), x ? typeChip(x.type) : null),
    el('div.uxh-ls-row-h', face(hero, 40), el('b', H.heroName(hero))),
    x ? el('b.uxh-ls-name', x.name) : null,
    x?.body ? el('p', t(`「${x.body}」`, `“${x.body}”`)) : null,
    x ? el('p.uxh-ls-root', H.fxLine(x.type)) : null,
  );
  const box = el('div.uxh-lpage', { 'aria-label': t(`教えの図鑑の ${n} 頁`, `Lessons page ${n}`) }, el('div.uxh-lpage-under'), page);
  setTimeout(() => {
    if (!box.isConnected) return;
    uxSfx('page');
    if (!calm) sparks(mid(page), 10, ['#ffb81f', '#fffdf3']);
  }, calm ? 0 : LPAGE_MS);
  return box;
}
/** 束 Q（W4T。R8-14）：社長の判断が当たった月の一言（トーストの列）。顔・名前・その人の成功のセリフ・社長の判断にふれる 1 行 */
export function callPopUx(hero: number, win: string | null, call: string, onOpen?: () => void): HTMLElement {
  const e = el('div.isl-toast.isl-call-pop.uxh-lspop', uxLamp('good', true), face(hero, 40), el('span.uxh-lspop-t', win ? el('span.uxh-dim', t(`${H.heroName(hero)}「${win}」`, `${H.heroName(hero)}: “${win}”`)) : el('span.uxh-dim', H.heroName(hero)), el('b', call)));
  if (onOpen) {
    e.classList.add('is-tap');
    e.addEventListener('click', onOpen);
  }
  return e;
}

// ================================================================= 組み合わせ図鑑（段 P2）
/** 見つけた組み合わせ（顔・名前・関係・条件・効き目・史実の一言・期限）。まだの物は数だけ（影の札） */
export function dexPanel(s: P1State): HTMLElement {
  const n = H.duoFoundN(s);
  const list = el('div.uxh-dex');
  let hidden = 0;
  for (const r of H.duoDex(s)) {
    if (!r.found) {
      hidden++;
      continue;
    }
    const d = r.def;
    const rec = s.duo?.found[d.id];
    const sep = t('・', ' · ');
    list.append(
      el(
        `div.uxh-dex-row.is-${d.kind}`,
        el('span.uxh-dex-faces', d.heroes.map((id) => face(id, 40))),
        el(
          'span.uxh-dex-b',
          el('b.uxh-it', hIcon(DUO_ICO[d.kind] ?? 'pair', lite), el('span', d.name())),
          el('span', `${H.kindName(d.kind)}${sep}${H.condName(d.cond)}${H.fxText(d.kind) ? `${sep}${H.fxText(d.kind)}` : ''}`),
          el('span.uxh-dim', d.note()),
          rec?.off ? el('span.is-good', t('いつもの効き目は止めてある', 'Usual effect turned off')) : rec?.until != null && rec.until > s.day ? el('span.is-good', t(`期限つきの効き目：あと ${rec.until - s.day} 日`, `Timed effect: ${rec.until - s.day} days left`)) : null,
        ),
      ),
    );
  }
  if (hidden) list.append(el('div.uxh-dex-row.is-hidden', el('span.uxh-dex-q.ux-num', '???'), el('span.uxh-dim', t(`まだ見つけていない組み合わせ ${hidden}`, `${hidden} pairings yet to find`))));
  // 束 R（R4）：見出しと説明の段落は、図鑑の説明の窓（題・1 文・見つけた数）へ。ここは見つけた組み合わせの並びだけ
  return el('section.uxh-dexp', { 'aria-label': t(`組み合わせ ${n} / ${H.DUOS.length}`, `Pairings ${n} / ${H.DUOS.length}`) }, list);
}
