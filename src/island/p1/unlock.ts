/**
 * 束 Q（W3C）：Rare の解放を 3 回に分ける（DOM なし：budget.ts・deleg.ts・policy.ts・land.ts・unlockui.ts・自動プレイ・テストが使う）。
 * 所見 R1-16・表 2 の 9。前は Rare の町に着いた日に、部長（全部門）・提案・予算・経営会議・全社方針の枠が一度に開いていた。
 *
 * | 段 | いつ | 開く物 |
 * |---|---|---|
 * | 1 | Rare の町に着いた日 | 事業部長の席 3 つ（社長が選ぶ）・提案のカード |
 * | 2 | 着いて 1 か月より後の、最初の四半期の締め | 予算（部長の実行も）・経営会議（1 回目）・席 +3 |
 * | 3 | Rare の町を 1 つ制覇（か、着いて 6 か月） | 全社方針（Rare の枠 +1・年初の発表会）・残りの席ぜんぶ |
 *
 * - 記録は s.flags.rare（無くてよい項目・版は上げない）。会社がはじめて Rare の町に出店した日に land.ts が書く（rareArrive）。
 * - 記録の無いセーブで、もう Rare 以上にいるもの（古いセーブ・テストで作った状態）は、全部開いた状態として読む（段 3）。
 *   Epic 以上に出店していれば、いつも段 3（都で席が閉じていると詰む）。
 * - 部門が開くランク（DEPTS の opens）・任せ方の段（data.ts の L0）の数字は変えない。Rare の中の順番だけ。
 * 仕様は docs/ISLAND_PHASE1.md「Rare の解放は 3 回に分ける（束 Q・W3C）」。
 */
import { t } from '../../i18n';
import { DEPT, DEPTS, SECTORS, type DeptId, type Tier } from './data';
import { topTierOf } from './company';

/** 1 か月の日数（model.ts の DAYS と同じ。循環を避けて写す） */
const MONTH = 30;
/** 段 2 は「着いてこの日数より後の」四半期の締め */
export const RARE_Q_MIN = MONTH;
/** 段 3 の待ちの上限（着いてこの日数で、制覇していなくても開く） */
export const RARE_ALL_DAYS = 6 * MONTH;
/** 段ごとの事業部長の席の数（段 3 は全部門） */
export const RARE_SEATS: Record<1 | 2, number> = { 1: 3, 2: 6 };

export type RareStep = 0 | 1 | 2 | 3;
/** 止める（段 I1・I2・K の仕組みのテストと比べる計測）：止めると、Rare に着いた日に全部開く（前と同じ） */
export const RARE_OFF = { on: false };
/** この会社は Rare を 3 回で開くか（記録があり、止めていない） */
export const rareStaged = (s: { flags?: { rare?: RareRec } }) => !RARE_OFF.on && !!s.flags?.rare;
/** 記録（s.flags.rare） */
export interface RareRec {
  /** はじめて Rare の町に出店した日（会社の日） */
  at: number;
  /** 知らせた段（お祝いの札・会話。1〜3） */
  seen?: number;
}
type Src = { tier?: Tier; land?: { mine: string[]; cur?: string; recs?: Record<string, { snap?: unknown }> } | null; day: number; cleared?: boolean; flags?: { rare?: RareRec } };

const RANK: Tier[] = ['C', 'U', 'R', 'E', 'L'];
const tierOfSector = (id: string): Tier => SECTORS.find((x) => x.id === id)?.tier ?? 'C';

/** 段 2 の日：着いて RARE_Q_MIN 日より後の、最初の会社の四半期の締め（会社の月は最初から 30 日ごと・3 か月で 1 四半期） */
export const rareQDay = (at: number) => Math.ceil((at + RARE_Q_MIN) / (3 * MONTH)) * 3 * MONTH;
/** 段 3 の日（制覇していなくても開く日） */
export const rareAllDay = (at: number) => at + RARE_ALL_DAYS;

/** Rare の町を 1 つでも制覇した（いまのセクタ・ランドの写しの記録から） */
export function rareWon(s: Src): boolean {
  const cur = s.land?.cur;
  if (s.cleared && cur && tierOfSector(cur) === 'R') return true;
  for (const [id, r] of Object.entries(s.land?.recs ?? {})) {
    if (id === cur) continue;
    const snap = r.snap as { cleared?: boolean } | undefined;
    if (snap?.cleared && tierOfSector(id) === 'R') return true;
  }
  return false;
}

/** いまの段（0：Rare より前） */
export function rareStep(s: Src): RareStep {
  const top = RANK.indexOf(topTierOf(s as { tier?: Tier; land?: { mine: string[] } }));
  if (top < 2) return 0;
  if (top > 2) return 3;
  const r = s.flags?.rare;
  if (!r || RARE_OFF.on) return 3;
  if (s.day >= rareAllDay(r.at) || rareWon(s)) return 3;
  if (s.day >= rareQDay(r.at)) return 2;
  return 1;
}
/** 予算（と、部長の実行・経営会議）が開いているか。Rare より前は、ほかの判定（budget.ts の BUDGET.from）に任せる */
export const rareBudgetOk = (s: Src) => rareStep(s) !== 1;
/** 全社方針（Rare の枠 +1・発表会）が開いているか */
export const rarePolicyOk = (s: Src) => {
  const k = rareStep(s);
  return k === 0 || k === 3;
};

/** 事業部長の席の数（段 3・Rare より前は null＝席の数で止めない） */
export function seatCap(s: Src): number | null {
  const k = rareStep(s);
  return k === 1 || k === 2 ? RARE_SEATS[k] : null;
}
/** いま部長のいる部門の数（経営企画は社長なので数えない） */
export const seatsUsed = (s: { staff: { heads?: DeptId[] }[] }) => new Set(s.staff.flatMap((x) => x.heads ?? []).filter((d) => d !== 'strategy')).size;

/** 席がいっぱいのときに「いつ開くか」：q＝次の四半期・win＝Rare の町を 1 つ制覇 */
export type SeatWait = 'q' | 'win';
/**
 * 部門の事業部長の席（deleg.ts の headLeft が、予算の判定の前に 1 行で呼ぶ）。
 * undefined：この仕組みでは決めない（Rare より前・段 3・経営企画）／0：置ける／'q'・'win'：席がいっぱい（いつ開くか）
 */
export function seatWait(s: Src & { staff: { heads?: DeptId[] }[] }, d: DeptId): 0 | SeatWait | undefined {
  if (d === 'strategy') return undefined;
  const cap = seatCap(s);
  if (cap == null) return undefined;
  if (s.staff.some((x) => x.heads?.includes(d))) return 0;
  if (seatsUsed(s) < cap) return 0;
  return rareStep(s) === 1 ? 'q' : 'win';
}
/** 「🔒 次の四半期に開きます」など（stage.ts の rankLockText から） */
export const seatWaitText = (w: SeatWait) =>
  w === 'q' ? t('🔒 次の四半期に開きます', '🔒 Opens next quarter') : t('🔒 Rare の町を 1 つ制覇すると開きます', '🔒 Opens when you conquer a Rare town');

/** 予算の画面の「いつ開くか」（開いていれば null） */
export function budgetWaitText(s: Src): string | null {
  if (rareStep(s) !== 1) return null;
  const r = s.flags!.rare!;
  const m = Math.max(1, Math.ceil((rareQDay(r.at) - s.day) / MONTH));
  return t(`次の四半期の締め（あと ${m} か月）に開きます`, `Opens at the next quarter close (${m} mo.)`);
}
/** 全社方針の枠（Rare の進出のぶん）の「いつ開くか」（開いていれば null） */
export function policyWaitText(s: Src): string | null {
  return rarePolicyOk(s) ? null : t('Rare の町を 1 つ制覇すると取れる（着いて 6 か月でも）', 'Conquer a Rare town (or wait 6 months)');
}

/**
 * はじめて Rare の町に出店した（land.ts の進出が、出店の記録に足した直後に 1 行で呼ぶ）。
 * 会社として Rare 以上の町がほかに無ければ、着いた日を残す（段 1 から）。2 つ目の Rare の町・Epic 以上へは何もしない
 */
export function rareArrive(s: Src & { flags: { rare?: RareRec } }, target: string): void {
  if (tierOfSector(target) !== 'R' || s.flags.rare) return;
  const before = (s.land?.mine ?? []).filter((id) => id !== target);
  if (before.some((id) => RANK.indexOf(tierOfSector(id)) >= 2) || RANK.indexOf(s.tier ?? 'C') > 2) return;
  s.flags.rare = { at: s.day };
}

/** まだ知らせていない段（無ければ 0）。知らせたら rareSeen */
export function rareNews(s: Src): RareStep {
  const r = s.flags?.rare;
  if (!r || RARE_OFF.on) return 0;
  const k = rareStep(s);
  return k > (r.seen ?? 0) ? k : 0;
}
export function rareSeen(s: Src, k: RareStep) {
  const r = s.flags?.rare;
  if (r) r.seen = Math.max(r.seen ?? 0, k);
}

/**
 * おすすめの 3 部門（段 1 の札）：いちばん手のかかっている部門＝持ち場に付いている人・受け箱の提案・空いたリーダーの席の多い順（同じなら部門の並び）
 */
export function rareRecDepts(s: Src & { staff: { task?: string | null; heads?: DeptId[] }[]; deleg?: { inbox?: { dept?: DeptId }[] } | null }, open: DeptId[], n = 3): DeptId[] {
  const POST: Record<string, DeptId> = { buy: 'logistics', craft: 'logistics', transport: 'logistics', shop: 'logistics', explore: 'logistics', intel: 'marketing', dig: 'rnd', side: 'hr' };
  const score = (d: DeptId) => s.staff.filter((x) => x.task && POST[x.task] === d).length * 2 + (s.deleg?.inbox ?? []).filter((p) => p.dept === d).length + (d === 'hr' ? 1 : 0);
  const order = DEPTS.map((x) => x.id);
  return open
    .filter((d) => d !== 'strategy' && !s.staff.some((x) => x.heads?.includes(d)))
    .sort((a, b) => score(b) - score(a) || order.indexOf(a) - order.indexOf(b))
    .slice(0, n);
}
/** 部門の名前を「・」でつなぐ */
export const deptNames = (ds: DeptId[]) => ds.map((d) => DEPT[d].name).join(t('・', ', '));
/** Rare に着いて 1 か月のうち（段 1 の札のほかの説明を待たせる：営業の紹介） */
export const rareSoon = (s: Src) => {
  const r = s.flags?.rare;
  return !!r && rareStep(s) === 1 && s.day < r.at + MONTH;
};
