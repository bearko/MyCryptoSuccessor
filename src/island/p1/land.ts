/**
 * ランドセクタの行き来（関所の先）。
 * 会社（資金・ヒーロー・スキル・ブランド力・開発した商品・調達ランク）は共有し、地図・建物・お店・素材・他社はセクタごと。
 * いま経営していないセクタは、セクタマネージャーが運営する（company.ts の runSector）。
 * docs/ISLAND_PHASE1.md「ランドマップとセクタ」。
 */
import { shapeOf } from './template';
import { t } from '../../i18n';
import { csMove } from './cs';
import { diploMoved } from './diplo';
import { ADS, BRAND, LETTER_NEED, MANAGER, P1B, SECTOR_CHIEF, SECTORS, TOP_STREAK, hasArea, type Mat, type Sku, type Task, type Tier } from './data';
import { brandAdd, book, newLand, sectorDef, sectorState, TIER_NAME, type SectorRec } from './company';
import { adWide, assign, trimForSector, dropStaleArea, ensureDig, fitEquipment, groundOf, hasLetter, letterProgress, newP1, postFree, SECTOR_TASKS, staffOf, syncFacilities, syncGround, type P1State, type Report } from './model';
import { rankUpTier, resetForTier } from './reset';
import { ensureCapital } from './capital';
import { lessonGrant } from './lessonms';
import { rareArrive } from './unlock';

/** セクタごとに持つもの（セクタを離れるときに写しを取り、戻ったら戻す） */
export const SECTOR_KEYS = [
  'seed',
  'n',
  'open',
  'buildings',
  'nextUid',
  'mats',
  'slots',
  'stock',
  'shops',
  'trips',
  'rivals',
  'demand',
  'monthSales',
  'rivalSales',
  'monthCost',
  'alone',
  'reports',
  'cleared',
  'gateOpen',
  'ads',
  'intel',
  'rivalProd',
  'rivalLast',
  'monthUnits',
  'ws',
  'matUsed',
  'matUsedLast',
  'util',
  'utilLast',
  'buyTrip',
  'orders',
  'sector',
  'tier',
  'arrived',
  'known',
  'topStreak',
  'rally',
  // 他社の巻き返し（Uncommon のセール。版 9）
  'comeback',
  'dustShop',
  'yday',
  // 発掘場（荒れ地 4 か所の進み具合と発掘許可。docs/ISLAND_PHASE1.md「地層の発掘と研究ポイント」）
  'dig',
  // 商圏の取り合い（Rare の町 ②。版 13）
  'area',
] as const;

/** いまのセクタに自社の建物があるか（あれば、離れるときにマネージャーが要る） */
export const hasBusiness = (s: P1State) => s.buildings.some((b) => b.owner === 'me' && P1B[b.id]);

/** セクタの担当：ほかのセクタでマネージャーをしていない人 */
export const isAway = (s: P1State, hero: number) => staffOf(s, hero)?.task === 'manager';

export function recOf(s: P1State, id: string): SectorRec {
  const land = (s.land ??= newLand(s.sector ?? 'c1'));
  return (land.recs[id] ??= { id, invest: MANAGER.invest, capital: 0, log: [] });
}

/**
 * まだ出店していないセクタの町の種。ランドの元の種（最初のセクタの seed）から決めるので、
 * どのセクタから進出しても、つながった地図で先に見えていた町と同じ町になる。
 */
export function townSeed(s: P1State, id: string): number {
  const land = s.land;
  let base = land?.seed;
  if (base == null) {
    const first = land && land.cur !== 'c1' ? (land.recs.c1?.snap?.seed as number | undefined) : undefined;
    base = first ?? s.seed;
    if (land) land.seed = base;
  }
  return Math.floor(base * 7 + id.charCodeAt(0) * 131 + id.charCodeAt(1) * 17);
}

/** 出店許可申請（入国料） */
export const feeOf = (id: string) => sectorDef(id).fee;
/** その出店で払う費用：ランクアップの災害が起きる出店（会社として初めて上のランク）は取らない（徴収がその代わり。発掘 v2 の 7 段目） */
export const moveFee = (s: Pick<P1State, 'land'>, id: string) => (s.land && sectorState(s.land, id) !== 'open' ? 0 : rankUpTier(s, id) ? 0 : feeOf(id));

/**
 * 調査依頼状が無いので出店できない理由（ランドマップ・隣のセクタの札・進出のボタン・助言で同じ文）。tier は出店したいセクタのランク。
 * 発掘 v2 の 5 段目：Uncommon の調査依頼状は Common の 2 つの町で発表したら（LETTER_NEED）。「いま 1 / 2」。
 * Rare の町 ①：Rare の調査依頼状は Uncommon の 2 つの町で発表したら（同じ流儀）。段 H1：Epic の調査依頼状は Rare の 2 つの町で発表したら
 */
export function letterLock(s: Pick<P1State, 'presented' | 'letters'>, tier: Tier = 'U'): string {
  const [a, b] = letterProgress(s, tier) ?? [LETTER_NEED, LETTER_NEED];
  const from = TIER_NAME[TIER_DOWN[tier] ?? 'C'];
  return t(`🔒 調査依頼状が要る（${from} の ${b} つの町で研究を発表しよう。いま ${a} / ${b}）`, `🔒 Needs a survey request (present findings in ${b} ${from} towns — now ${a} / ${b})`);
}
/** 1 つ下のランク（その依頼状のための発表を数えるランク） */
const TIER_DOWN: Partial<Record<Tier, Tier>> = { U: 'C', R: 'U', E: 'R', L: 'E' };
/** そのセクタに出店できない理由（依頼状が無い）。セクタの id から */
export const letterLockOf = (s: Pick<P1State, 'presented' | 'letters'>, id: string) => letterLock(s, sectorDef(id).tier);
/** まだ出店していない開いたセクタで、そのランクの調査依頼状が無い（Uncommon 以上。押せないボタンに letterLockOf を出す） */
export const letterLocked = (s: P1State, id: string) => !!s.land && sectorState(s.land, id) === 'open' && !hasLetter(s, sectorDef(id).tier);

export type MoveErr = 'no-land' | 'here' | 'cloud' | 'locked' | 'soon' | 'letter' | 'money' | 'manager' | 'busy';

/**
 * ほかのセクタへ移る。いまのセクタに建物があれば manager（ヒーロー）を指名する。
 * 初めてのセクタは出店許可申請の費用を払い、まっさらな区画から始める。
 * Uncommon 以上のセクタへの出店（新規）は、そのランクの調査依頼状が要る（'letter'。Common のセクタのお題をそろえて発表するともらえる）。
 */
export function moveTo(s: P1State, target: string, manager: number | null): MoveErr | null {
  const land = s.land;
  if (!land) return 'no-land';
  const st = sectorState(land, target);
  if (st === 'here') return 'here';
  if (st === 'cloud' || st === 'locked' || st === 'soon') return st;
  const fresh = st === 'open';
  if (fresh && !hasLetter(s, sectorDef(target).tier)) return 'letter';
  // 会社として初めて上のランクへ：ランクアップの災害と徴収（出店許可申請の費用は取らない）
  const up = fresh ? rankUpTier(s, target) : null;
  const fee = fresh && !up ? feeOf(target) : 0;
  if (s.money < fee) return 'money';
  const cur = land.cur;
  const business = hasBusiness(s);
  if (business && manager == null) return 'manager';
  if (manager != null) {
    const m = staffOf(s, manager);
    if (!m) return 'manager';
    if (m.task === 'manager' || m.task === 'train') return 'busy';
  }

  // ---- いまのセクタを離れる
  // 束 Q（W3A）：前の町の型で開業のために、離れる町の最後の形を覚える（template.ts）
  if (fresh) s.flags.tplShape = shapeOf(s) ?? s.flags.tplShape;
  const rec = recOf(s, cur);
  // 調達係の帰り道の素材は、そのまま届いたことに
  if (s.buyTrip) {
    for (const [m, n] of Object.entries(s.buyTrip.cargo) as [Mat, number][]) s.mats[m] = (s.mats[m] ?? 0) + (n ?? 0);
    s.buyTrip = null;
  }
  // このセクタで担当していた仕事（戻ったら、空いていれば元に戻す）
  rec.jobs = s.staff.filter((x) => x.task && SECTOR_TASKS.includes(x.task)).map((x) => ({ hero: x.hero, task: x.task as string, target: x.target }));
  for (const j of rec.jobs) assign(s, j.hero, null);
  if (manager != null) {
    assign(s, manager, null);
    const m = staffOf(s, manager)!;
    m.task = 'manager';
    m.target = cur;
    // 段 UI5b：役職は兼任しない（事業部長の役職は外れる。固有の能力 multiRole のヒーローは残る）
    trimForSector(m);
  }
  rec.manager = manager;
  // 離れたときの売上と費用（最後の月の報告）。まだ締めが無ければ、マネージャーの売上は 0
  const last = s.reports[s.reports.length - 1];
  // 段 TRADE1b：離れた月の出来高（商品ごとの月の数）も覚える（となりの町が輸入するときの元。以前の報告には無い＝輸入の相手になれない）
  rec.base = last && last.revenue > 0 ? { rev: last.revenue, matRate: ((last.costs.materials ?? 0) + (last.costs.duty ?? 0)) / last.revenue, fixed: (last.costs.upkeep ?? 0) + (last.costs.part ?? 0) + (last.costs.ads ?? 0), ...(last.units ? { units: { ...last.units } } : {}) } : undefined;
  if (!business) rec.base = undefined;
  // 段 M1：ランド・全店に効く宣伝は会社のもの（町の写しに入れず、行き先へ持っていく）
  const wide: Record<string, number> = {};
  for (const a of ADS) if (adWide(a) && s.ads[a.id] != null) wide[a.id] = s.ads[a.id] ?? 0;
  for (const k of Object.keys(wide)) delete s.ads[k];
  rec.snap = JSON.parse(JSON.stringify(Object.fromEntries(SECTOR_KEYS.map((k) => [k, s[k as keyof P1State]]))));
  // ランクアップの災害：すべてのセクタの建物が廃墟に・所持金は全額徴収 → 支度金・お金のパネルは未取得へ（reset.ts）
  const reset = up ? resetForTier(s, up, target) : null;

  // ---- 行き先へ
  const back = land.recs[target];
  if (!fresh && back?.snap) {
    const snap = back.snap as Partial<P1State>;
    Object.assign(s, snap);
    // 地面はセーブ・写しに入れない（復興の小道を通すのに、先にこのセクタの地面にしておく）
    s.ground = groundOf(s.n);
    // 以前の写し：発掘場が無い（そのセクタの新しい発掘場から）・版 2 の発掘場（荒れ地 4 か所に作り直す）
    ensureDig(s);
    // 以前の写し：制覇の月数・反撃は無い（もう 1 位なら制覇のまま）
    s.topStreak = snap.topStreak ?? (snap.cleared ? TOP_STREAK : 0);
    s.rally = snap.rally ?? 0;
    s.comeback = snap.comeback ?? null;
    // 商圏の取り合いは Rare・Epic の町だけ（写しに area が無い町＝Common・Uncommon で、前の Rare・Epic の町の商圏を引き継がない。
    // Rare・Epic の町の写しに無ければ、次の日にいまの他社の店から作り直す）
    s.area = hasArea(s.tier) ? snap.area : undefined;
    dropStaleArea(s);
    // マネージャーが投資したぶん、お客さんが増えている
    if (back.base && back.capital > 0) {
      const grow = Math.min(2, 1 + (back.capital * MANAGER.roi) / back.base.rev);
      for (const k of Object.keys(s.demand)) s.demand[k] = (s.demand[k] ?? 0) * grow;
    }
    // 任せていた復興の支援金の残りは、本社へ戻す（戻ってきたので、ここからは手で直す）
    if (back.revive?.fund) {
      s.money += back.revive.fund;
      book(s, 'build', -back.revive.fund);
      back.revive.fund = 0;
      back.revive.out = false;
    }
    // 任せた担当が直した建物：お店の札・作業台をそろえる
    syncFacilities(s);
    // マネージャーは本社の仕事に戻る
    if (back.manager != null) {
      const m = staffOf(s, back.manager);
      if (m && m.task === 'manager') {
        m.task = null;
        m.target = null;
      }
    }
    // 前の担当を、空いていれば元に戻す
    // （離れているあいだに修行を終えた職人は、元の持ち場が空いていれば。うしろに並んでいるので、前の担当が先に戻る）
    for (const j of back.jobs ?? []) {
      const x = staffOf(s, j.hero);
      if (x && x.task == null && (!j.train || postFree(s, j.hero, j.task as Task, j.target))) assign(s, j.hero, j.task as never, j.target);
    }
    // 設備は建物の設備投資の段で数える（以前の写しで、スキルで増やした作業台・棚が残っていれば外す）
    s.ground = groundOf(s.n);
    fitEquipment(s);
    back.snap = undefined;
    back.jobs = undefined;
    back.base = undefined;
    back.manager = null;
    back.capital = 0;
  } else {
    const def = sectorDef(target);
    const next = newP1(townSeed(s, target), def.tier, target);
    for (const k of SECTOR_KEYS) (s as unknown as Record<string, unknown>)[k] = (next as unknown as Record<string, unknown>)[k];
    // 関所はもう開いている（ランドは会社ぜんたいで開く）
    s.gateOpen = true;
    s.arrived = s.day;
    if (fee > 0) {
      s.money -= fee;
      book(s, 'fees', fee);
    }
    land.mine.push(target);
    rareArrive(s, target); // 束 Q（W3C）：はじめての Rare の町なら、解放の 3 回を数え始める（unlock.ts）
    // 段 H1：災害で失わずに運んできた骨董は、新しい町の倉庫へ（Epic の町ではそのまま棚に並べられる）
    for (const [k, n] of Object.entries(reset?.keep ?? {})) s.stock[k as Sku] = (s.stock[k as Sku] ?? 0) + n;
    brandAdd(s, BRAND.enter[def.tier], t(`${def.name}に出店`, `Opened in ${def.name}`));
  }
  // 段 M1：ランド・全店の宣伝を行き先でも続ける
  for (const [k, v] of Object.entries(wide)) s.ads[k] = v;
  // カスタマーサポート（段 G）：前の町の問い合わせ・炎上のおそれは消える（顧客満足度・炎上の熱さは会社のもの）
  csMove(s);
  // 外交（段 UI4）：移った日を含む締めの月は、交易の約束を休む
  diploMoved(s);
  s.ground = groundOf(s.n);
  // 復興した荒れ地の小道
  syncGround(s);
  land.cur = target;
  // 束 Q・W4C：Legendary の都に初めて着いた：3 幕の総力戦を始める（仕切り直しはしない）。都の長（ワシントンの影）の教えを 1 つ
  const capNew = !s.capital && sectorDef(target).tier === 'L';
  ensureCapital(s);
  if (capNew) lessonGrant(s, 'capital', SECTOR_CHIEF[target] ?? null);
  return null;
}

// ---------------------------------------------------------------- KGI（セクタ 1 位）の達成

/** そのセクタの記録（いまいるセクタは s、離れたセクタは写し） */
function sectorView(s: P1State, id: string): { cleared: boolean; reports: Report[] } | null {
  if (!s.land || s.land.cur === id) return s.land || id === (s.sector ?? 'c1') ? { cleared: s.cleared, reports: s.reports } : null;
  const snap = s.land.recs[id]?.snap as { cleared?: boolean; reports?: Report[] } | undefined;
  return snap ? { cleared: !!snap.cleared, reports: snap.reports ?? [] } : null;
}
/** そのセクタを制覇した（2 か月続けて 1 位。👑） */
export const crowned = (s: P1State, id: string) => !!sectorView(s, id)?.cleared;
/** そのセクタの最新の順位（月の締めが無ければ null） */
export function lastRank(s: P1State, id: string): number | null {
  const r = sectorView(s, id)?.reports;
  return r?.length ? r[r.length - 1].rank : null;
}
/** そのランクの遊べるセクタ（準備中・雲を除く） */
export const playable = (tier: Tier) => SECTORS.filter((x) => x.tier === tier && !x.cloud && !x.soon);
/** そのランクのセクタすべてで 1 位（ランド制覇） */
export const landCleared = (s: P1State, tier: Tier) => !!s.land && playable(tier).length > 0 && playable(tier).every((x) => crowned(s, x.id));
