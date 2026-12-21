/**
 * 束 Q・W4C：Legendary の都「ヤマピーキングダム」の 3 幕の総力戦（DOM なし。画面は capitalui.ts → uix/screens/capital.ts）。
 * docs/ISLAND_PHASE1.md「Legendary の都（3 幕の総力戦）」。数字は data.ts の CAPITAL の 1 か所。テストは tests/island-p1-capital.test.ts。
 *
 * - 都へ入るときは仕切り直しをしない（reset.ts の rankUpTier が 'L' では null）。資金・人・パネル・部門・全社方針を全部持ち込む。
 * - 1 幕「旗を立てる」：都に旗艦店（大型施設のデパート。FLAGSHIP）を 1 つ。置き場所は置くモードのヒートマップで自分で選ぶ。
 *   援軍：出店した町（復興が CAPITAL.aid.half 以上）が、町のランクの数だけ毎月商品を送ってくる（旗艦店の棚の商品。届く日数は境から旗艦店までの道のり）。
 *   旗艦店が開き、最初の援軍が届いたら 2 幕へ。
 * - 2 幕「11 部門の見せ場」：部門ごとに「都の課題」を 1 つ（状態から機械的に判定）。部長を置いている部門は、部長が自分で解いて 3 行で報告する
 *   （CAPITAL.headDays。出来の高い人ほど速い）。置いていない部門は社長が自分の手で。11 のうち CAPITAL.tasks で、次の締めから 3 幕へ。
 * - 3 幕「王者との 3 か月」：売上 1 位の老舗（王者）が毎月 1 手（MOVES）。社長は持っている全社方針のカードから 1 枚を出して返す。
 *   相性（効く・ふつう・効かない）がその月の数え（都の売上 × 相性 × 都の声援）に掛かる。数えが王者の売上を上回れば 1 勝。3 か月のうち 2 勝で制覇の条件。
 *   2 敗したら次の月からもう 3 か月（負けた回数だけ援軍が増え、都の声援が +30% ずつ大きくなり、王者の手は弱まる。行き止まりを作らない）。
 * - 都の制覇 ＝ 3 幕の 2 勝 ＋ 研究成果の発表（お題 4 つのうち 2 つ）。flags.landLegend を立てる（capitalConquer）。
 *   終章の束は capitalCleared(s) で「都を制覇した」を見て、main.ts の onCapitalClear（制覇の瞬間に 1 回）からつなぐ。
 */
import { t } from '../../i18n';
import { CAPITAL, DEPTS, FLAGSHIP, P1B, POLICY_OF, SALES1, TRANSPORT, rivalDef, sku, type DeptId, type PolTheme, type Sku, type Tier } from './data';
import { reviveScale, sectorDef } from './company';
import { allowedDirs, build, canBuild, doorOf, roadLines, roadPath, type P1State, type PBuilding, type Report } from './model';
import { shopHeatAt } from './mapviz';
import type { Dir } from '../sim';
import { headOf, quality } from './deleg';
import { corpOf, meetingsOn, openPolicies, slotsOf } from './policy';
import { envItems } from './ga';

/** 都のセクタの id */
export const CAPITAL_ID = 'l1';

// ---------------------------------------------------------------- 状態

/** 都の課題 1 つの進み。done：済んだ日・by：だれが（部長・社長）・hero：解いた部長・due：部長が解き終える日・seen：3 行の報告を見た */
export interface CapTask {
  done?: number;
  by?: 'head' | 'self';
  hero?: number;
  due?: number;
  seen?: boolean;
  /** 束 Q（W2C）：部長が実行した小さな提案で、「社長の手」の条件を満たした（その課題は部長の手柄にする。capitalDay が読んで消す。無くてよい項目） */
  headMet?: boolean;
}
/** 王者の手 */
export type MoveId = 'sale' | 'poach' | 'ads' | 'novelty';
/** 3 幕の 1 か月の記録 */
export interface DuelLog {
  move: MoveId;
  card: string | null;
  fit: Fit | null;
  mine: number;
  champ: number;
  win: boolean;
  /** 都の売上（数える前）。mine ＝ sales × 相性 × 声援（束 Q・所見 W5Q1-09 から。前の記録には無い） */
  sales?: number;
  /** その月の都の声援の倍率（1 ＝ なし） */
  cheer?: number;
}
/** 3 幕（王者との 3 か月）。round は 1〜3・try は何回目の 3 か月か（0 から） */
export interface CapDuel {
  champ: string;
  round: number;
  wins: number;
  losses: number;
  move: MoveId;
  card: string | null;
  log: DuelLog[];
  try: number;
}
/** 2 幕に入ったときの数（社長の手の課題は「ここから増えたか」で見る） */
export interface CapBase {
  brand: number;
  depots: number;
  shops: number;
  sat: number;
  inv: number;
  topics: number;
  legal: number;
  staff: number;
  env: number;
  corp: string[];
  reports: number;
}
/** 援軍の 1 便（at の日に旗艦店に着く） */
export interface AidShip {
  at: number;
  n: number;
  towns: number;
}
/**
 * 都の総力戦の状態（s.capital。会社のもの・無くてよい項目なのでセーブの版は上げない）。
 * act：1 旗を立てる・2 部門の見せ場・3 王者との 3 か月・4 制覇。shown：題のカードを出した幕。aidNext：次の援軍を出す日
 */
export interface CapitalState {
  act: 1 | 2 | 3 | 4;
  at: number;
  actAt: number;
  shown?: number;
  aidNext?: number;
  aidSent?: number;
  aidGot?: number;
  aidFirst?: number;
  ships?: AidShip[];
  tasks: Partial<Record<DeptId, CapTask>>;
  base?: CapBase;
  duel?: CapDuel;
  /** 3 幕の 2 勝（制覇の 1 つ目の条件を満たした） */
  won?: boolean;
  /** 3 幕で 2 敗して、やり直した回数（援軍が増える） */
  retries?: number;
  cleared?: number;
  /** 都の制覇のお祝いを出した（main.ts の onCapitalClear を 1 回だけ） */
  cheered?: boolean;
  /** 制覇した道：present＝発表の札（制覇のカットインつき）・month＝月の締め */
  via?: 'present' | 'month';
  /** 着いたときの揺れの演出を見た */
  quake?: boolean;
  /** 3 幕の月の結果を、札で見せた数（duel.log の長さ。増えていたら、月の締めのあとに札を開く） */
  logSeen?: number;
  /** 束 Q（W3H の 5 回目）：社長が「王者に挑む」を押した（2 幕の信用がそろっていれば、次の締めから 3 幕） */
  go?: boolean;
  /** 束 Q（W3H の 5 回目）：信用がそろってから、準備のために 3 幕を待った月の数 */
  wait?: number;
  /** 束 Q（W3H の 5 回目の直し）：締めで、準備の手が無かった月が続いた数 */
  dry?: number;
  /** 束 Q（W3H の 7 回目）：待った月の締めの「都の売上 ÷ 3 幕の王者」（上がらなければ待つのをやめる） */
  lastR?: number;
}
export const newCapital = (day: number): CapitalState => ({ act: 1, at: day, actAt: day, tasks: {} });
/** いま都にいる */
export const inCapital = (s: Pick<P1State, 'sector' | 'tier'>) => s.tier === 'L' && (s.sector ?? 'c1') === CAPITAL_ID;
/** 都の総力戦の状態（都に入ったことがあれば） */
export const capOf = (s: Pick<P1State, 'capital'>): CapitalState | null => s.capital ?? null;
/** 都に初めて着いたとき（land.ts の moveTo）：状態を作る。古いセーブ・確かめの口で都にいるのに無ければ作る */
export function ensureCapital(s: P1State): CapitalState | null {
  if (!inCapital(s)) return capOf(s);
  return (s.capital ??= newCapital(s.day));
}

// ---------------------------------------------------------------- 1 幕：旗艦店と援軍

/** 都の旗艦店（建設中も） */
export const flagshipOf = (s: Pick<P1State, 'buildings'>): PBuilding | null => s.buildings.find((b) => b.owner === 'me' && b.id === FLAGSHIP) ?? null;
/** 旗艦店が開いている */
export const flagshipOpen = (s: Pick<P1State, 'buildings'>) => (flagshipOf(s)?.left ?? 1) <= 0;

/**
 * 旗艦店のいちばん見込みの良い場所（置くモードの塗りと同じ見込み客 shopHeatAt。自動プレイ・確かめの口）。
 * 置ける場所が無ければ null
 */
export function bestFlagSpot(s: P1State): [number, number, Dir] | null {
  let best: [number, number, Dir] | null = null;
  let bv = -Infinity;
  for (let j = 0; j < s.n; j++)
    for (let i = 0; i < s.n; i++) {
      const ds = allowedDirs(s, FLAGSHIP, i, j);
      if (!ds.length) continue;
      const v = shopHeatAt(s, i, j).est;
      if (v > bv) {
        bv = v;
        best = [i, j, ds[0]];
      }
    }
  return best;
}
/** 旗艦店を建てる（いちばん見込みの良い場所に。お金・場所が無ければ理由） */
export function buildFlagship(s: P1State): PBuilding | string {
  const at = bestFlagSpot(s);
  if (!at) return 'no-lot';
  return build(s, FLAGSHIP, ...at);
}

/** 援軍を送る町：出店した町（都を除く）のうち、復興が CAPITAL.aid.half 以上の町（被災していない町は 1）。scale は復興の割合 */
export function aidTowns(s: P1State): { id: string; tier: Tier; scale: number }[] {
  const land = s.land;
  if (!land) return [];
  const out: { id: string; tier: Tier; scale: number }[] = [];
  for (const id of land.mine) {
    if (id === CAPITAL_ID || id === land.cur) continue;
    const rec = land.recs[id];
    const scale = rec ? reviveScale(rec) : 1;
    if (scale < CAPITAL.aid.half) continue;
    out.push({ id, tier: sectorDef(id).tier, scale });
  }
  return out;
}
/** 援軍のひと月の数（個）。3 幕でやり直すたびに増える */
export function aidPerMonth(s: P1State): number {
  const mul = 1 + CAPITAL.aid.retry * (s.capital?.retries ?? 0);
  return Math.round(aidTowns(s).reduce((a, x) => a + CAPITAL.aid.per[x.tier] * SALES1.units * x.scale, 0) * mul);
}
/** 援軍が届くまでの日数：地図のふち（境の道）から旗艦店の入口までの道のり ÷ 荷車の速さ（旗艦店が無ければ null） */
export function aidLead(s: P1State): number | null {
  const f = flagshipOf(s);
  if (!f) return null;
  const n = s.n;
  const door = doorOf(f);
  let best = Infinity;
  for (const r of roadLines(n)) {
    for (const edge of [
      [0, r],
      [n - 1, r],
      [r, 0],
      [r, n - 1],
    ] as [number, number][]) {
      const p = roadPath(s, edge, door);
      if (p && p.length < best) best = p.length;
    }
  }
  return Number.isFinite(best) ? Math.max(1, Math.ceil(best / TRANSPORT.cellsPerDay)) : 3;
}
/** 援軍の商品を入れる先：旗艦店の棚の商品 → 都の工房で作っている商品 → 送ってくる町の工房の商品（写しの作業台・離れた月の売れ筋） */
function aidSkus(s: P1State): Sku[] {
  const f = flagshipOf(s);
  const shelves = f ? (s.shops[f.uid]?.shelves ?? []).filter((x): x is Sku => !!x) : [];
  if (shelves.length) return shelves;
  const made = [...new Set(s.slots.map((x) => x.sku).filter((x): x is Sku => !!x))];
  if (made.length) return made;
  const out = new Set<Sku>();
  for (const tw of aidTowns(s)) {
    const rec = s.land?.recs[tw.id];
    const slots = (rec?.snap?.slots as { sku?: Sku | null }[] | undefined) ?? [];
    for (const x of slots) if (x.sku) out.add(x.sku);
    if (!slots.some((x) => x.sku)) {
      const top = Object.entries(rec?.base?.units ?? {}).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0];
      if (top) out.add(sku(top[0], 'C'));
    }
  }
  if (!out.size) out.add(sku('Sensu', 'C'));
  return [...out].slice(0, 3);
}
/** 援軍 1 便を受け取る：旗艦店の裏（開いていれば）か、運ぶ前の商品へ。入れた数（商品が決まらなければ 0＝次の日に持ち越す） */
function landAid(s: P1State, n: number): number {
  const skus = aidSkus(s);
  if (!skus.length || n <= 0) return 0;
  const f = flagshipOf(s);
  const sh = f && f.left <= 0 ? s.shops[f.uid] : null;
  let left = n;
  skus.forEach((x, k) => {
    const m = k === skus.length - 1 ? left : Math.floor(n / skus.length);
    left -= m;
    if (m <= 0) return;
    // 旗艦店の裏へ（棚には syncShelves が並べる）。開く前は運ぶ前の商品へ
    if (sh) sh.storage[x] = (sh.storage[x] ?? 0) + m;
    else s.stock[x] = (s.stock[x] ?? 0) + m;
  });
  return n;
}

// ---------------------------------------------------------------- 2 幕：11 部門の都の課題

/** 都の課題の中身（部門ごと）。what：画面の 1 行・how：社長が自分でやるときの手・done：報告の結果の 1 行 */
export interface TaskDef {
  dept: DeptId;
  what: () => string;
  how: () => string;
  done: () => string;
}
export const TASKS: TaskDef[] = [
  { dept: 'marketing', what: () => t('都でブランド力を +30', 'Brand +30 in the capital'), how: () => t('宣伝・広報で名前を広める', 'Spread the name with ads and PR'), done: () => t('都の通りに、うちの名前が並びました。', 'Our name now lines the capital’s streets.') },
  { dept: 'logistics', what: () => t('都に倉庫か物流拠点を 1 つ', 'A warehouse or depot in the capital'), how: () => t('建築の「物流・倉庫」から建てる', 'Build one from Logistics'), done: () => t('都の荷の流れを、1 本にまとめました。', 'The capital’s goods now flow in one line.') },
  { dept: 'sales', what: () => t('都のお店をもう 1 軒', 'One more shop in the capital'), how: () => t('建築の「お店」から建てる', 'Build one from Shops'), done: () => t('老舗の隣に、もう 1 軒構えました。', 'We set up one more shop beside the old houses.') },
  { dept: 'support', what: () => t('顧客満足度を +3', 'Satisfaction +3'), how: () => t('問い合わせに答える・品切れを減らす', 'Answer inquiries, avoid stock-outs'), done: () => t('都のお客様の声に、ひとつずつ答えました。', 'We answered the capital’s customers one by one.') },
  { dept: 'systems', what: () => t('都の建物に設備投資を 1 つ', 'One upgrade in a capital building'), how: () => t('建物の吹き出しの「設備投資」から', 'Use Upgrades on a building'), done: () => t('都の店の仕組みを、手早く整えました。', 'We streamlined the capital stores’ systems.') },
  { dept: 'rnd', what: () => t('都のお題を 1 つ掘り出す', 'Dig up one capital target'), how: () => t('都の荒れ地を掘る', 'Dig the capital’s wasteland'), done: () => t('都の地層から、極まった道具を 1 つ掘り出しました。', 'One perfected tool from the capital’s strata.') },
  { dept: 'legal', what: () => t('仕入れの契約か特許を 1 つ', 'One supply contract or patent'), how: () => t('法務の画面から結ぶ', 'Sign one from Legal'), done: () => t('都の問屋と、良い契約を結びました。', 'We signed a good deal with a capital wholesaler.') },
  { dept: 'hr', what: () => t('都で 2 人を雇う', 'Hire 2 people in the capital'), how: () => t('人事の画面から雇う', 'Hire from HR'), done: () => t('都の腕利きを 2 人、迎え入れました。', 'We welcomed two capital experts aboard.') },
  { dept: 'general', what: () => t('職場の環境を 1 つ整える', 'Improve the workplace once'), how: () => t('総務のパネルか、工房の休憩所', 'A General Affairs panel or the break room'), done: () => t('都の職場に、休める場所を作りました。', 'We made a place to rest at the capital workplace.') },
  { dept: 'accounting', what: () => t('都で黒字の月を 1 つ', 'One month in the black here'), how: () => t('月の締めで利益をプラスに', 'Close a month with a profit'), done: () => t('都の帳簿、黒で締めておきました。', 'The capital books closed in the black.') },
  { dept: 'strategy', what: () => t('全社方針を 1 枚替える', 'Change one company policy'), how: () => t('経営企画の全社方針から', 'From Strategy’s company policy'), done: () => t('都に合わせて、方針を 1 枚替えました。', 'We swapped one policy to suit the capital.') },
];
export const TASK_OF = Object.fromEntries(TASKS.map((x) => [x.dept, x])) as Record<DeptId, TaskDef>;

/** 2 幕に入ったときの数（社長の手の課題の基準） */
export function baseOf(s: P1State): CapBase {
  return {
    brand: s.brand ?? 0,
    depots: s.buildings.filter((b) => b.owner === 'me' && (P1B[b.id]?.kind === 'warehouse' || P1B[b.id]?.kind === 'depot')).length,
    shops: s.buildings.filter((b) => b.owner === 'me' && P1B[b.id]?.kind === 'shop').length,
    sat: s.cs?.sat ?? 0,
    inv: invTotal(s),
    topics: s.dig?.topics.length ?? 0,
    legal: (s.legal?.tot.contracts ?? 0) + (s.legal?.tot.patents ?? 0),
    staff: s.staff.length,
    env: envItems(s).filter((x) => x.on).reduce((a, x) => a + Math.max(1, x.lv), 0),
    corp: [...corpOf(s)].sort(),
    reports: s.reports.length,
  };
}
/** いまの町の自社の建物の設備投資の段の合計 */
const invTotal = (s: P1State) => s.buildings.filter((b) => b.owner === 'me').reduce((a, b) => a + Object.values(b.inv ?? {}).reduce((x: number, v) => x + (v ?? 0), 0), 0);
/** 社長の手でその課題を満たしたか（2 幕に入ったときの数から増えたか） */
export function selfMet(s: P1State, d: DeptId, b: CapBase): boolean {
  switch (d) {
    case 'marketing':
      return (s.brand ?? 0) >= b.brand + 30;
    case 'logistics':
      return s.buildings.filter((x) => x.owner === 'me' && (P1B[x.id]?.kind === 'warehouse' || P1B[x.id]?.kind === 'depot')).length > b.depots;
    case 'sales':
      return s.buildings.filter((x) => x.owner === 'me' && P1B[x.id]?.kind === 'shop').length > b.shops;
    case 'support':
      return (s.cs?.sat ?? 0) >= b.sat + 3;
    case 'systems':
      return invTotal(s) > b.inv;
    case 'rnd':
      return (s.dig?.topics.length ?? 0) > b.topics;
    case 'legal':
      return (s.legal?.tot.contracts ?? 0) + (s.legal?.tot.patents ?? 0) > b.legal;
    case 'hr':
      return s.staff.length >= b.staff + 2;
    case 'general':
      return envItems(s).filter((x) => x.on).reduce((a, x) => a + Math.max(1, x.lv), 0) > b.env;
    case 'accounting':
      return s.reports.slice(b.reports).some((r: Report) => r.profit > 0);
    case 'strategy':
      return [...corpOf(s)].sort().join() !== b.corp.join();
  }
}
/**
 * 束 Q（W2C）：2 幕のあいだ、まだ済んでいない課題のうち「社長の手」の条件を満たしている部門（部長が小さな提案を実行する前後で比べる。card.ts の enqueue）。
 * 都の 2 幕でなければ空
 */
export function capitalMet(s: P1State): DeptId[] {
  const c = s.capital;
  if (!c || !inCapital(s) || c.act !== 2 || !c.base) return [];
  const b = c.base;
  return DEPTS.map((d) => d.id).filter((d) => c.tasks[d]?.done == null && selfMet(s, d, b));
}
/** 束 Q（W2C）：部長の実行で新しく条件を満たした課題に印を付ける（before：実行の前の capitalMet）。次の capitalDay で、その部門の部長の手柄になる */
export function capitalHeadMet(s: P1State, before: DeptId[]) {
  const c = s.capital;
  if (!c) return;
  for (const d of capitalMet(s)) if (!before.includes(d)) (c.tasks[d] ??= {}).headMet = true;
}
/**
 * 束 Q（W5F・所見 W5Q2-06）：2 幕の行の題にする「社長の手」の順（いちばん早く済む物から）。
 * 雇う・建てる（工事中も数える）は画面で 1〜2 押し。設備・職場・契約も画面で 1 押し。方針は、空いた枠があるか経営会議の前だけ替えられる（あとは年初の発表会）。
 * 掘る・ブランド・満足度・黒字の月は日がかかる
 */
export const FAST_TASKS: DeptId[] = ['hr', 'sales', 'logistics', 'systems', 'general', 'legal', 'strategy', 'rnd', 'marketing', 'support', 'accounting'];
/**
 * 2 幕の行が指す課題：まだ済んでいない・部長を置いていない（部長がいる部門は部長が解く）・部門が開いている・建てる課題は建てられる（お金のほかの理由で止まらない）。
 * 無ければ null。open：部門が開いているか（dept.ts の deptOpen を渡す。capital.ts を dept.ts に依らせない）
 */
export function capTaskPick(s: P1State, open: (d: DeptId) => boolean = () => true): DeptId | null {
  const c = s.capital;
  if (!c || !inCapital(s) || c.act !== 2 || tasksDone(c) >= CAPITAL.tasks) return null;
  for (const d of FAST_TASKS) {
    if (c.tasks[d]?.done != null || headOf(s, d) || !open(d)) continue;
    if (d === 'sales' || d === 'logistics') {
      const e = canBuild(s, d === 'sales' ? 'general_store' : 'warehouse');
      if (e && e !== 'money') continue;
    }
    // 方針：経営会議が始まったあとは、空いた枠を埋めるときだけ替えられる（選んである方針は年初の発表会まで替えられない＝行き止まりにしない）
    if (d === 'strategy' && meetingsOn(s) && corpOf(s).length >= slotsOf(s)) continue;
    return d;
  }
  return null;
}
/** 部長が解き終えるまでの日数（出来 0.7 → 長い・0.97 → 短い） */
export function headDays(q: number): number {
  const [lo, hi] = CAPITAL.headDays;
  const x = Math.max(0, Math.min(1, (q - 0.7) / 0.27));
  return Math.round(hi - (hi - lo) * x);
}
/** 済んだ課題の数 */
export const tasksDone = (c: CapitalState) => DEPTS.filter((d) => c.tasks[d.id]?.done != null).length;
/** 部長の 3 行の報告のうち、まだ見ていないもの（済んだ順） */
export const unseenReports = (c: CapitalState): DeptId[] =>
  DEPTS.map((d) => d.id)
    .filter((d) => c.tasks[d]?.by === 'head' && !c.tasks[d]?.seen)
    .sort((a, b) => (c.tasks[a]!.done ?? 0) - (c.tasks[b]!.done ?? 0));

// ---------------------------------------------------------------- 3 幕：王者との 3 か月

/** 王者の手：pow＝その月の王者のエクステ以外の売上への上乗せ・good／bad＝効く／効かないカードのテーマ */
export const MOVES: Record<MoveId, { name: () => string; say: () => string; pow: number; good: PolTheme[]; bad: PolTheme[] }> = {
  sale: { name: () => t('大安売り', 'Big sale'), say: () => t('暖簾の格で、値を下げてくる', 'They slash prices on the strength of their name'), pow: 0.25, good: ['cost', 'sat'], bad: ['brand'] },
  poach: { name: () => t('引き抜き', 'Poaching'), say: () => t('腕のいい職人に声をかけてくる', 'They try to lure away your best crafters'), pow: 0.2, good: ['people', 'morale', 'workplace'], bad: ['cost', 'flow'] },
  ads: { name: () => t('大型の宣伝', 'Big campaign'), say: () => t('都じゅうに看板を出してくる', 'They put up signboards all over the capital'), pow: 0.3, good: ['brand'], bad: ['rp'] },
  novelty: { name: () => t('新作の暖簾', 'New line'), say: () => t('名前を付けた新作を並べてくる', 'They line up new goods under their name'), pow: 0.2, good: ['rp', 'sell'], bad: ['workplace'] },
};
const MOVE_ORDER: MoveId[] = ['ads', 'sale', 'poach', 'novelty'];
/** n 回目の手（試合の何か月目か・何回目の 3 か月か・種で決まる。同じ 3 か月の中では重ならない） */
export function moveAt(seed: number, tr: number, round: number): MoveId {
  const off = (seed + tr * 3) % MOVE_ORDER.length;
  return MOVE_ORDER[(off + round - 1) % MOVE_ORDER.length];
}
export type Fit = 'good' | 'normal' | 'bad';
/** カード（全社方針）と王者の手の相性 */
export function fitOf(move: MoveId, card: string): Fit {
  const th = POLICY_OF[card]?.themes ?? [];
  const m = MOVES[move];
  if (th.some((x) => m.good.includes(x))) return 'good';
  if (th.some((x) => m.bad.includes(x))) return 'bad';
  return 'normal';
}
/** 出せるカード（持っている全社方針：開いた全社方針） */
export const handOf = (s: P1State): string[] => openPolicies(s, 'corp').map((p) => p.id);
/** その月に出すカードを決める（3 幕のあいだ。持っていないカードは出せない） */
export function playCard(s: P1State, card: string | null): 'act' | 'hand' | null {
  const d = s.capital?.duel;
  if (!d || s.capital?.act !== 3 || s.capital.won) return 'act';
  if (card && !handOf(s).includes(card)) return 'hand';
  d.card = card;
  return null;
}
/** いちばん相性の良いカード（自動プレイ・おすすめの印） */
export function bestCard(s: P1State, move: MoveId): string | null {
  const hand = handOf(s);
  const rank = (c: string) => ({ good: 2, normal: 1, bad: 0 })[fitOf(move, c)];
  return [...hand].sort((a, b) => rank(b) - rank(a) || a.localeCompare(b))[0] ?? null;
}
/** 王者を選ぶ：いちばん新しい締めの、売上がいちばん大きい老舗（締めが無ければ 1 社目） */
function champOf(s: P1State): string {
  const last = s.reports[s.reports.length - 1];
  const live = s.rivals.filter((r) => !r.gone);
  const nm = (id: string) => rivalDef(id)?.name ?? id;
  if (last) {
    const top = [...last.area].filter((x) => !x.me).sort((a, b) => b.sales - a.sales)[0];
    const r = top && live.find((x) => nm(x.id) === top.name);
    if (r) return r.id;
  }
  return live[0]?.id ?? s.rivals[0]?.id ?? '';
}
function startDuel(s: P1State, c: CapitalState, tr: number) {
  c.duel = { champ: champOf(s), round: 1, wins: 0, losses: 0, move: moveAt(s.seed, tr, 1), card: null, log: c.duel?.log ?? [], try: tr };
}
/** 自社の売り場の強さに掛ける、都の倍率（ブランド力）。都の外は 1。3 幕のカードの相性は、月の勝ち負けの数えに掛ける（duelMul） */
export function capitalPull(s: P1State): number {
  if (!inCapital(s)) return 1;
  const B = CAPITAL.brand;
  return 1 + Math.min(B.cap, Math.max(0, (s.brand ?? 0) - B.from) * B.per);
}
/** 都の声援の倍率：3 幕で 2 敗してやり直すたびに +30%（上限 +120%。CAPITAL.duel.cheer・cheerCap）。負けても都の人々は見ている */
export const cheerOf = (c: Pick<CapitalState, 'retries'> | null | undefined) => 1 + Math.min(CAPITAL.duel.cheerCap, CAPITAL.duel.cheer * (c?.retries ?? 0));
/**
 * 3 幕の今月の数え方：都の売上 × カードの相性 × 都の声援（束 Q・所見 W5Q1-09）。
 * 相性を売り場の強さ（需要）に掛けていたときは、品が足りない月にカードを出しても売上が変わらなかった。数えに掛ければ、いつでも同じだけ効く
 */
export function duelMul(s: Pick<P1State, 'capital'>): { fit: number; cheer: number; mul: number } {
  const c = s.capital;
  const d = c?.act === 3 && !c.won ? c.duel : null;
  const fit = d ? (d.card ? CAPITAL.duel.fit[fitOf(d.move, d.card)] : CAPITAL.duel.fit.none) : 1;
  const cheer = d ? cheerOf(c) : 1;
  return { fit, cheer, mul: fit * cheer };
}
/** 3 幕のいちばん新しい月の結果（まだ無ければ null）。gap：王者まであといくら（勝っていれば 0） */
export function duelLast(s: Pick<P1State, 'capital'>): (DuelLog & { gap: number }) | null {
  const d = s.capital?.act === 3 ? s.capital.duel : null;
  const x = d?.log[d.log.length - 1];
  return x ? { ...x, gap: Math.max(0, x.champ - x.mine) } : null;
}
/** 王者の手の上乗せ（その月の王者のエクステ以外の売上。model.ts の rivalBase に足す） */
export function capitalMoveMul(s: P1State, rid: string): number {
  const c = s.capital;
  if (!c || c.act !== 3 || c.won || !inCapital(s) || c.duel?.champ !== rid) return 0;
  // やり直すたびに王者の手は弱まる（行き止まりを作らない。援軍も増える）
  return MOVES[c.duel.move].pow * Math.max(0, 1 - CAPITAL.duel.tire * (c.retries ?? 0));
}
/** 3 幕で 2 勝した（制覇の 1 つ目の条件） */
export const capitalWon = (s: Pick<P1State, 'capital'>) => !!s.capital?.won;
/** 都を制覇した（終章の束が見る 1 か所） */
export const capitalCleared = (s: Pick<P1State, 'capital' | 'flags'>) => !!s.flags.landLegend || s.capital?.act === 4;
/** 束 Q（W5Q3）：都の制覇のお祝いは出したのに、終章がまだ始まっていない（お祝いの札のあいだに閉じて読み直した）。本体は、ここで終章を始め直す */
export const finaleOwed = (s: Pick<P1State, 'capital' | 'flags' | 'finale'>) => capitalCleared(s) && !!s.capital?.cheered && !s.finale;
/** 都の制覇の瞬間（model.ts の endMonth・present から 1 回）：印を立てる */
export function capitalConquer(s: P1State, via: 'present' | 'month' = 'month') {
  const c = s.capital ?? (s.capital = newCapital(s.day));
  c.act = 4;
  c.via ??= via;
  c.cleared ??= s.day;
  s.flags.landLegend = true;
}

// ---------------------------------------------------------------- 日・月

/** その日に起きたこと（画面の知らせ） */
export interface CapDay {
  act?: 2 | 3;
  aid?: number;
  heads?: DeptId[];
  self?: DeptId[];
}
/** 毎日（step から・都にいるとき）：援軍を出す・受け取る／1 幕 → 2 幕／2 幕の課題 */
export function capitalDay(s: P1State): CapDay | null {
  if (!inCapital(s)) return null;
  const c = ensureCapital(s)!;
  const out: CapDay = {};
  // 援軍：旗艦店を置いた日から、every 日ごとに出す
  const f = flagshipOf(s);
  if (f && c.act < 4) {
    c.aidNext ??= s.day;
    if (s.day >= c.aidNext) {
      const n = aidPerMonth(s);
      const lead = aidLead(s) ?? 3;
      if (n > 0) (c.ships ??= []).push({ at: s.day + lead, n, towns: aidTowns(s).length });
      c.aidSent = (c.aidSent ?? 0) + 1;
      c.aidNext = s.day + CAPITAL.aid.every;
    }
  }
  if (c.ships?.length && flagshipOpen(s)) {
    const keep: AidShip[] = [];
    for (const sh of c.ships) {
      const got = sh.at <= s.day ? landAid(s, sh.n) : 0;
      if (got > 0) {
        c.aidGot = (c.aidGot ?? 0) + got;
        c.aidFirst ??= s.day;
        out.aid = (out.aid ?? 0) + got;
      } else keep.push(sh);
    }
    c.ships = keep;
  }
  // 1 幕 → 2 幕：旗艦店が開き、最初の援軍が届いた（援軍を送る町が無いときは、旗艦店が開いたら）
  if (c.act === 1 && flagshipOpen(s) && (c.aidFirst != null || !aidTowns(s).length)) {
    c.act = 2;
    c.actAt = s.day;
    c.base = baseOf(s);
    out.act = 2;
  }
  if (c.act === 2) {
    const b = (c.base ??= baseOf(s));
    for (const d of DEPTS) {
      const x = (c.tasks[d.id] ??= {});
      if (x.done != null) continue;
      const head = headOf(s, d.id);
      if (head && x.due == null) {
        x.due = s.day + headDays(quality(head, d.id));
        x.hero = head.hero;
      }
      if (!head && x.due != null) {
        delete x.due;
        delete x.hero;
      }
      if (selfMet(s, d.id, b)) {
        x.done = s.day;
        delete x.due;
        if (x.headMet && head) {
          // 束 Q（W2C）：部長が自分の判断で実行した手（小さな提案）で満たした → 部長が解いた（3 行の報告が出る）
          x.by = 'head';
          x.hero = head.hero;
          (out.heads ??= []).push(d.id);
        } else {
          x.by = 'self';
          (out.self ??= []).push(d.id);
        }
        delete x.headMet;
      } else if (head && x.due != null && s.day >= x.due) {
        x.done = s.day;
        x.by = 'head';
        x.hero = head.hero;
        (out.heads ??= []).push(d.id);
      }
    }
  }
  return out.act || out.aid || out.heads || out.self ? out : null;
}
/** 都の月の締め（endMonth から・都にいるとき）：3 幕の 1 か月の勝ち負け／2 幕 → 3 幕。報告に載せる記録 */
export function capitalMonth(s: P1State, r: Pick<Report, 'revenue' | 'area'>): DuelLog | null {
  if (!inCapital(s)) return null;
  const c = ensureCapital(s)!;
  let log: DuelLog | null = null;
  if (c.act === 3 && c.duel && !c.won) {
    const d = c.duel;
    const name = rivalDef(d.champ)?.name ?? d.champ;
    const champ = r.area.find((x) => !x.me && x.name === name)?.sales ?? 0;
    // 数え方：都の売上 × カードの相性 × 都の声援（やり直すたびに +30%）
    const k = duelMul(s);
    const mine = r.revenue * k.mul;
    const win = mine > champ;
    log = { move: d.move, card: d.card, fit: d.card ? fitOf(d.move, d.card) : null, mine: Math.round(mine), champ: Math.round(champ), win, sales: Math.round(r.revenue), cheer: k.cheer };
    d.log.push(log);
    if (win) d.wins++;
    else d.losses++;
    const R = CAPITAL.duel;
    if (d.wins >= R.need) c.won = true;
    else if (d.losses > R.rounds - R.need) {
      // 2 敗：次の月からもう 3 か月（負けた回数だけ援軍が増え、都の声援が大きくなり、王者の手は弱まる）
      c.retries = (c.retries ?? 0) + 1;
      startDuel(s, c, d.try + 1);
    } else {
      d.round++;
      d.move = moveAt(s.seed, d.try, d.round);
      d.card = null;
    }
  } else if (c.act === 2 && tasksDone(c) >= CAPITAL.tasks && capStart(s, c, r)) {
    c.act = 3;
    c.actAt = s.day;
    startDuel(s, c, 0);
  }
  return log;
}
/**
 * 束 Q（W3H の 5 回目）：3 幕は、都の売上が王者（いちばん売れている他社）の CAP_READY に届いてから（「効く」カード ×1.15 で並ぶ所）。
 * 届く前でも、社長が「王者に挑む」を押せば挑める（c.go）。押さずに CAP_HOLD か月たてば、届いていなくても始まる（止めたままにしない）。
 * 王者の売上・カードの倍率・声援は変えない（並べる順と、始めるきっかけだけ）
 */
export const CAP_READY = 0.85;
/** 束 Q（W3H の 5 回目の直し）：待つのは 4 か月まで。準備の手が無い月が CAP_DRY 回続いても、行の先頭を「王者に挑む」にして、次の締めで始める */
export const CAP_HOLD = 4;
export const CAP_DRY = 2;
/**
 * 都の売上 ÷ 3 幕の王者の売上（締めの記録から。王者がいなければ 1）。
 * 3 幕では王者が手を打ち、売上が ×(1 + 手の強さ) になる（capitalMoveMul。最初の手は moveAt(seed, 0, 1)：0.2〜0.3）。
 * seed を渡さなければ、いまの王者の売上に対して（手の前）
 */
export function capRatio(r: Pick<Report, 'revenue' | 'area'> | undefined, seed?: number): number {
  if (!r?.area) return 0;
  const top = r.area.filter((x) => !x.me).reduce((a, x) => Math.max(a, x.sales), 0);
  const pow = seed == null ? 0 : MOVES[moveAt(seed, 0, 1)].pow;
  return top > 0 ? r.revenue / (top * (1 + pow)) : 1;
}
/** 3 幕の王者に対する割合（いまの締めの記録で） */
export const capReady = (s: P1State) => capRatio(s.reports[s.reports.length - 1], s.seed);
/** 待ちの上限に来た（行の先頭を「王者に挑む」にする。押さなければ次の締めで始まる） */
export const capDue = (c: CapitalState) => (c.wait ?? 0) >= CAP_HOLD || (c.dry ?? 0) >= CAP_DRY;
/**
 * 準備の手があるかを見る入れ物（capgo.ts が入れる。capgo → capital の向きの import を逆にしないため）。
 * 入っていなければ、準備の手の無い月は数えない（4 か月の上限だけ）
 */
let prepProbe: ((s: P1State) => boolean) | null = null;
export function setPrepProbe(f: ((s: P1State) => boolean) | null) {
  prepProbe = f;
}
/**
 * 束 Q（W8C）：工房を太くしている途中か（建て替えの工事中・作業台の投資・職人・調達係の手が残っている。capgo.ts が入れる）。
 * そのあいだは、割合が上がらない月も待つ（建て替えの直後は素材が追いつかず、売上がいったん下がる）。上限は CAP_HOLD か月のまま
 */
let buildProbe: ((s: P1State) => boolean) | null = null;
export function setBuildProbe(f: ((s: P1State) => boolean) | null) {
  buildProbe = f;
}
/** 2 幕の信用がそろったあとの締め：3 幕を始めるか（待ちの月と、準備の手の無い月を数える） */
function capStart(s: P1State, c: CapitalState, r: Pick<Report, 'revenue' | 'area'>): boolean {
  const ratio = capRatio(r, s.seed);
  if (c.go || ratio >= CAP_READY) return true;
  // 上限に来ていた月の次の締め：押されなくても始める
  if (capDue(c)) return true;
  // 束 Q（W8C）：工房を太くしている途中は待つ（割合が上がらない月も。待ちの上限は同じ）
  if (buildProbe?.(s)) {
    c.wait = 1 + (c.wait ?? 0);
    c.lastR = ratio;
    c.dry = 0;
    return false;
  }
  // 作る力・売り場を上げる手が無い月は、待たずに始める（最後の通し W5Q4-07：倉庫だけの月を 2 か月はさんでも、王者に対する割合は 51% のままで、
  // 負けの数は変わらず月だけ延びた）。待つのは、準備の手で割合が上がるあいだだけ
  if (prepProbe && !prepProbe(s)) return true;
  // 束 Q（W3H の 7 回目・所見 W5Q4-07）：待った月に、3 幕の王者に対する割合が前の月より上がらなければ、待つのをやめる（次の締めで始まる）
  const stuck = c.wait != null && c.wait > 0 && c.lastR != null && ratio <= c.lastR;
  c.wait = (c.wait ?? 0) + 1;
  c.lastR = ratio;
  if (stuck) c.dry = CAP_DRY;
  else if (prepProbe) c.dry = prepProbe(s) ? 0 : (c.dry ?? 0) + 1;
  return false;
}
/** 3 幕の残りの月（いまの 3 か月の中で） */
export const roundsLeft = (d: CapDuel) => CAPITAL.duel.rounds - d.wins - d.losses;

// ---------------------------------------------------------------- 画面の札（いまの幕と進み）

/** 札の 1 行：いまの幕・題・進みの文 */
export function capitalLine(s: P1State): { act: number; title: string; text: string } | null {
  const c = s.capital;
  if (!c || !inCapital(s)) return null;
  if (c.act === 1) {
    const f = flagshipOf(s);
    const towns = aidTowns(s).length;
    const text = !f
      ? t(`旗艦店を建てる・援軍 ${towns} 町`, `Build the flagship · ${towns} towns ready`)
      : f.left > 0
        ? t(`旗艦店の工事 あと ${f.left} 日・援軍 ${towns} 町`, `Flagship: ${f.left} days · ${towns} towns`)
        : t('最初の援軍を待っている', 'Waiting for the first reinforcements');
    return { act: 1, title: t('1 幕　旗を立てる', 'Act 1 · Raise the flag'), text };
  }
  if (c.act === 2) return { act: 2, title: t('2 幕　11 部門の見せ場', 'Act 2 · Eleven departments'), text: t(`都の信用 ${tasksDone(c)} / ${CAPITAL.tasks}`, `Capital trust ${tasksDone(c)} / ${CAPITAL.tasks}`) };
  if (c.act === 3 && c.duel) {
    if (c.won) return { act: 3, title: t('3 幕　王者との 3 か月', 'Act 3 · Three months vs. the champion'), text: t('王者に勝った！ 研究成果を発表すれば都を制覇', 'You beat the champion! Present your findings to take the capital') };
    const d = c.duel;
    return { act: 3, title: t('3 幕　王者との 3 か月', 'Act 3 · Three months vs. the champion'), text: t(`${d.wins} 勝 ${d.losses} 敗・今月の手：${MOVES[d.move].name()}${d.card ? '' : '・カードまだ'}`, `${d.wins}W ${d.losses}L · Move: ${MOVES[d.move].name()}${d.card ? '' : ' (no card yet)'}`) };
  }
  return { act: 4, title: t('都を制覇', 'Capital conquered'), text: t('ランドのまん中で、いちばんの名前に', 'The first name at the heart of the land') };
}
