/**
 * 束 Q（QA キット）：場面ごとのセーブ一式を作る（tests/qa-saves.test.ts から呼ぶ。docs/QA_KIT.md）。
 *
 * 自動プレイ（scripts/island/sim.ts の runOnce）を 1 回だけ通しで回し、月の締め（onMonth）と日々（onDay）で状態の写しを取っておき、
 * 回し終えてから節目のセーブを選ぶ。選んだ写しは読み込み（deserializeP1）を通して settle（src/island/p1/qa.ts）でそろえる。
 * 自動プレイの進み方そのものは変えない（写しを取るだけ。計測と同じ道を通る）。
 *
 * 段：
 * - 計画（plan）：月の締めの直後。月次報告を閉じたあとと同じく月末ポーズ（monthPause）で止まっている（時間は流れない）。
 * - 進行中（run）：開くと時間が流れる。着いた日（工房を建て始めたところ）と、月の途中（月の頭の写しを RUN_DAY 日ぶん、
 *   手を出さずに進めたもの。自動プレイは月の 10 日目ごろはいつも発掘作業の途中なので、途中の日の写しは取らない）。
 */
import { boardDue } from '../../src/island/p1/board';
import { cardInbox } from '../../src/island/p1/card';
import { sectorDef } from '../../src/island/p1/company';
import { csOn } from '../../src/island/p1/cs';
import { headDepts } from '../../src/island/p1/deleg';
import { menuDepts } from '../../src/island/p1/dept';
import { date, deserializeP1, myShops, serializeP1, step, type P1State } from '../../src/island/p1/model';
import { pending, settle, storageOf } from '../../src/island/p1/qa';
import { runOnce, type PolicyId, type RunResult } from '../island/sim';

export type { PolicyId };

export type Phase = 'plan' | 'run';

/** 取っておく写し（選ぶのに使う数字つき） */
interface Cand {
  raw: string;
  phase: Phase;
  sector: string;
  /** その町で何回目の月の締めのあとか（進行中は、いまの月。着いた日は 0） */
  m: number;
  day: number;
  cleared: boolean;
  inbox: number;
  budget: boolean;
  board: boolean;
  heads: number;
  /** 法務・M&A・外交の動いている種類の数 */
  epic: number;
}
interface Stay {
  id: string;
  tier: string;
  /** 着いてからの数日（工房を建て始めた日から ARRIVE_DAYS 日ぶん。1 つ目がねらい） */
  arrive: Cand[];
  /** 月の締めの直後（その町の月ごと） */
  plans: Cand[];
}
/** 通しで取っておいた写しの全部（raw に書き出しておけば、自動プレイを回し直さずにセーブを選び直せる） */
export interface Collected {
  policy: PolicyId;
  seed: number;
  stays: Stay[];
  route: { id: string; town: string; tier: string; arrived: number; months: number | null; left: number | null }[];
  done: boolean;
  stop?: string;
  days: number;
  ms: number;
}

export interface SaveMeta {
  name: string;
  /** この節目のねらい */
  want: string;
  phase: Phase;
  /** 計画（月の頭で止まっている）／進行中 */
  phaseName: string;
  sector: string;
  town: string;
  tier: string;
  /** その町の年・月・日（開店前は null：開業準備） */
  year: number | null;
  month: number | null;
  day: number | null;
  /** 会社のはじめからの日 */
  dayAll: number;
  /** その町の月の締めの回数 */
  reports: number;
  money: number;
  /** 自社の建物の数（工房・お店・倉庫ほか）・うちお店 */
  buildings: number;
  shops: number;
  staff: number;
  /** 開いている部門（下の帯） */
  depts: string[];
  /** 受け箱（上の帯の数と同じ数え方）：部長の提案・ヒーローからのカード・問い合わせ */
  inbox: { total: number; props: number; cards: number; cs: number };
  cleared: boolean;
  /** セーブの大きさ（バイト） */
  size: number;
  /** settle が「見た」にしたもの */
  settled: string[];
  /** 開いたときに出るもの（空でなければ、理由つきで残したもの） */
  pending: string[];
  /** 進行中のセーブ：このあと何日、何も出ないのを確かめたか */
  quietDays?: number;
  note?: string;
}
export interface MadeSave {
  meta: SaveMeta;
  /** セーブ本体（localStorage の mycryptoisland.p1.v2 に入れる文字列） */
  json: string;
  /** localStorage に入れる値の組（セーブ本体＋セーブの外の印） */
  ls: Record<string, string>;
}
export interface MadeSaves {
  policy: PolicyId;
  seed: number;
  saves: MadeSave[];
  missing: { name: string; why: string }[];
  /** 通しのあらまし（町ごとの着いた日・月数） */
  route: { id: string; town: string; tier: string; arrived: number; months: number | null; left: number | null }[];
  done: boolean;
  stop?: string;
  days: number;
  ms: number;
}

/** 受け箱の数（main.ts の inboxCount と同じ数え方） */
export function inboxOf(s: P1State) {
  const here = s.sector ?? 'c1';
  const props = (s.deleg?.inbox ?? []).filter((p) => (p.sector ?? here) === here).length;
  const cards = cardInbox(s).filter((x) => x.src !== 'head').length;
  const cs = menuDepts(s).includes('support') && csOn(s) ? (s.cs?.inbox.length ?? 0) : 0;
  return { total: props + cards + cs, props, cards, cs };
}
/** 法務・M&A・外交の動いている種類の数（Epic の町の「動いている」月を選ぶ） */
function epicScore(s: P1State): number {
  const L = s.legal;
  const ma = s.area?.ma;
  const D = s.diplo;
  return (L?.supply ? 1 : 0) + (L?.patents.length ? 1 : 0) + (L?.suits.length ? 1 : 0) + (ma?.deals.length ? 1 : 0) + (ma?.bought.length ? 0.5 : 0) + (D?.lands.length ? 1 : 0) + (D?.trades.length ? 1 : 0) + (D?.reqs.length ? 1 : 0);
}
const candOf = (s: P1State, phase: Phase, sector: string, m: number): Cand => ({
  raw: serializeP1(s),
  phase,
  sector,
  m,
  day: s.day,
  cleared: !!s.cleared,
  inbox: inboxOf(s).total,
  budget: !!s.budget,
  board: Object.keys(s.board?.goals ?? {}).length > 0,
  heads: headDepts(s).length,
  epic: epicScore(s),
});

/** 進行中のセーブ：このあと days 日、時間を止めて出るもの（カード・会話・会議）が無いか。出る日があれば、その日と中身 */
function quietFor(json: string, days: number): { ok: boolean; at?: number; what?: string[] } {
  const c = deserializeP1(json);
  if (!c) return { ok: false, at: 0, what: ['読めない'] };
  for (let k = 1; k <= days; k++) {
    const r = step(c);
    if (r.report) return { ok: false, at: k, what: ['月の締め'] };
    const p = pending(c);
    if (p.length) return { ok: false, at: k, what: p };
  }
  return { ok: true };
}

/**
 * 写しをそろえて、セーブ 1 つにする。
 * advance：月の頭の写しを、そろえたあと、手を出さずに何日か進めて「進行中」にする（画面で ▶ を押して見ているのと同じ：model.ts の step）
 */
function finish(name: string, want: string, c: Cand, note?: string, advance = 0): MadeSave | { why: string } {
  const s = deserializeP1(c.raw);
  if (!s) return { why: '写しを読めない' };
  const did = settle(s);
  const phase: Phase = advance > 0 ? 'run' : c.phase;
  // 計画の段：月次報告を閉じたあとと同じく、月末ポーズで止まっている（main.ts の showReport）。進行中：止めない
  s.monthPause = phase === 'plan';
  for (let k = 0; k < advance; k++) {
    if (step(s).report) return { why: `${k + 1} 日進めたところで月の締めが来た` };
    if (boardDue(s)) return { why: `${k + 1} 日進めたところで経営会議が開く` };
  }
  // 進めているあいだに届いたカード・お知らせも「見た」に
  if (advance > 0) for (const x of settle(s)) if (!did.includes(x)) did.push(x);
  const json = serializeP1(s);
  // 読み込みを通しても同じ（2 回目は何も変わらない）こと・開いたとき何も出ないことを、もう一度読んで確かめる
  const back = deserializeP1(json);
  if (!back) return { why: 'そろえた写しを読めない' };
  const again = settle(back);
  const left = pending(back);
  const d = date(s);
  const def = sectorDef(s.sector ?? 'c1');
  const meta: SaveMeta = {
    name,
    want,
    phase,
    phaseName: phase === 'plan' ? '計画（月の頭で止まっている）' : '進行中',
    sector: def.id,
    town: def.name,
    tier: def.tier,
    year: d?.year ?? null,
    month: d?.month ?? null,
    day: d?.day ?? null,
    dayAll: s.day,
    reports: s.reports.length,
    money: Math.round(s.money),
    buildings: s.buildings.filter((b) => b.owner === 'me').length,
    shops: myShops(s).length,
    staff: s.staff.length,
    depts: menuDepts(s),
    inbox: inboxOf(s),
    cleared: !!s.cleared,
    size: Buffer.byteLength(json, 'utf8'),
    settled: did,
    pending: [...left, ...again.map((x) => `2 回目の settle が動いた：${x}`)],
    ...(note ? { note } : {}),
  };
  if (phase === 'run') {
    const q = quietFor(json, QUIET_DAYS);
    if (!q.ok) return { why: `このあと ${q.at} 日目に出るものがある（${(q.what ?? []).join('・')}）` };
    meta.quietDays = QUIET_DAYS;
  }
  return { meta, json, ls: storageOf(s) };
}
/** 進行中のセーブで、開いたあと何も出ないのを確かめる日数（標準の速さで 1 日 1.2 秒：6 日で 7 秒ほど） */
export const QUIET_DAYS = 6;
/** 月の途中のセーブ：月の頭の写しを進める日数（月の 11 日になる） */
export const RUN_DAY = 10;

export interface MakeOpts {
  policy?: PolicyId;
  seed?: number;
  /** 最初の町だけ（道具の確かめ用。c1_* だけが取れる） */
  onlyFirst?: boolean;
}

/** 着いた日の写しを取る日数（1 つ目が使えないとき＝数日のうちに会話が出るときの控え） */
export const ARRIVE_DAYS = 6;

/** 自動プレイを 1 回通しで回して、写しを取っておく（進み方は変えない） */
export function collect(o: MakeOpts = {}): Collected {
  const policy = o.policy ?? 'normal';
  const seed = o.seed ?? 1;
  const t0 = performance.now();
  const stays: Stay[] = [];
  let cur: Stay | null = null;
  const stayOf = (sector: string): Stay => {
    if (!cur || cur.id !== sector) {
      cur = { id: sector, tier: sectorDef(sector).tier, arrive: [], plans: [] };
      stays.push(cur);
    }
    return cur;
  };
  const res: RunResult = runOnce(policy, seed, {
    onlyFirst: !!o.onlyFirst,
    onMonth: (s, sector, m) => {
      stayOf(sector).plans.push(candOf(s, 'plan', sector, m));
    },
    onDay: (s, sector) => {
      const st = stayOf(sector);
      // 着いた日：工房を建て始めたところ（何も無いと、起動のときに建築の一覧が開いて地図が隠れる）
      if (st.id !== 'c1' && st.arrive.length < ARRIVE_DAYS && s.open == null && s.buildings.some((b) => b.owner === 'me')) st.arrive.push(candOf(s, 'run', st.id, 0));
    },
  });
  return {
    policy,
    seed,
    stays,
    route: res.sectors.map((r) => ({ id: r.id, town: sectorDef(r.id).name, tier: r.tier, arrived: r.arrived, months: r.months, left: r.left })),
    done: res.done,
    ...(res.stop ? { stop: res.stop } : {}),
    days: res.days,
    ms: Math.round(performance.now() - t0),
  };
}

export const makeSaves = (o: MakeOpts = {}): MadeSaves => select(collect(o), o);

/** 取っておいた写しから、節目のセーブを選んでそろえる */
export function select(col: Collected, o: MakeOpts = {}): MadeSaves {
  const { stays } = col;
  const res = { done: col.done, stop: col.stop };
  const saves: MadeSave[] = [];
  const missing: { name: string; why: string }[] = [];
  /** 候補を順に試して、最初にそろったものを採る */
  const take = (name: string, want: string, cands: (Cand | null | undefined)[], none: string, note?: (c: Cand, k: number) => string | undefined, advance = 0) => {
    const xs = cands.filter((c): c is Cand => !!c);
    if (!xs.length) return void missing.push({ name, why: none });
    const whys: string[] = [];
    for (let k = 0; k < xs.length; k++) {
      const r = finish(name, want, xs[k], note?.(xs[k], k), advance);
      if ('meta' in r) return void saves.push(r);
      whys.push(r.why);
    }
    missing.push({ name, why: `候補 ${xs.length} 個がどれも使えない（${[...new Set(whys)].join('／')}）` });
  };
  /** Epic の町で、法務・M&A・外交のうち何が動いているか（動いていないものは、そう書く） */
  const epicNote = (c: Cand): string => {
    const s = deserializeP1(c.raw);
    if (!s) return '';
    const L = s.legal;
    const ma = s.area?.ma;
    const D = s.diplo;
    const on = [L?.supply ? '仕入れの契約' : '', L?.patents.length ? `特許 ${L.patents.length}` : '', L?.suits.length ? `争い ${L.suits.length}` : '', ma?.deals.length ? `M&A の話 ${ma.deals.length}` : '', D?.lands.length ? `外交 ${D.lands.length} ランド` : ''].filter(Boolean);
    const off = [L?.supply || L?.patents.length || L?.suits.length ? '' : '法務', ma?.deals.length || ma?.bought.length ? '' : 'M&A', D?.lands.length ? '' : '外交'].filter(Boolean);
    return `月の頭の時点で動いているもの：${on.join('・') || 'なし'}${off.length ? `。この方針の自動プレイでは ${off.join('・')} は起きていない（画面は islandDebug の diploDemo などで出せる）` : ''}`;
  };
  /** 着いた日の控えを使ったときの一言 */
  const lateNote = (_c: Cand, k: number) => (k > 0 ? `着いた日の写しは数日のうちに会話が出るので、${k} 日あとの写しを使った` : undefined);
  /** まんなかに近い順 */
  const midFirst = (xs: Cand[]): Cand[] => {
    const mid = (xs.length - 1) / 2;
    return xs.map((c, k) => ({ c, d: Math.abs(k - mid) })).sort((a, b) => a.d - b.d).map((x) => x.c);
  };
  const tierStays = (tier: string) => stays.filter((x) => x.tier === tier);
  const c1 = stays.find((x) => x.id === 'c1');
  const cs = tierStays('C');
  const u1 = tierStays('U')[0];
  const r1 = tierStays('R')[0];
  const e1 = tierStays('E')[0];
  const lastStay = stays[stays.length - 1];

  take('c1_m2', 'チュートリアル直後・2 か月目の頭', [c1?.plans[0]], '最初の月の締めまで届かなかった');
  take('c1_m3', '最初の町・3 か月目の頭', [c1?.plans[1]], '2 か月目の締めまで届かなかった');
  take('c1_m4', '最初の町・4 か月目の頭', [c1?.plans[2]], '3 か月目の締めまで届かなかった');
  take('c1_clear', '最初の町を制覇した月', [c1?.plans.find((c) => c.cleared)], '最初の町を制覇しなかった');
  take('c2_start', '2 つ目の町に着いた月', cs[1]?.arrive ?? [], '2 つ目の町へ進まなかった', lateNote);
  {
    // 通常の方針が回る Common の町は 3 つ（最初の町 ＋ 2 つ）。その最後の町の、まんなかの月の途中
    const st = cs[cs.length - 1];
    // 制覇した月（次の町へ移る月）は外す
    const xs = st && cs.length >= 2 ? midFirst(st.plans.filter((c) => !c.cleared)) : [];
    take('c_mid', `Common の ${cs.length} つ目の町・月の途中`, xs, 'Common の 2 つ目より先の町が無い', () => (cs.length < 4 ? `この方針が回る Common の町は ${cs.length} つ（4 つ目は無い）ので、最後の町で取った` : undefined), RUN_DAY);
  }
  take('u1_start', '最初の Uncommon の町に着いた月（1 回目のランクアップの災害のあと）', u1?.arrive ?? [], 'Uncommon の町へ進まなかった', lateNote);
  take('u1_mid', '最初の Uncommon の町のまんなか・月の頭', u1 ? midFirst(u1.plans) : [], 'Uncommon の町へ進まなかった');
  take('r1_start', '最初の Rare の町に着いた月（部長と提案が開く）', r1?.arrive ?? [], 'Rare の町へ進まなかった', lateNote);
  {
    // 受け箱に提案があり、予算と経営会議が動いている月（無ければ、まんなかの月）
    const xs = r1 ? midFirst(r1.plans) : [];
    const best = xs.filter((c) => c.inbox > 0 && c.budget && c.board);
    const rest = xs.filter((c) => !best.includes(c));
    take('r1_mid', '最初の Rare の町・受け箱に提案がある月の頭（予算と経営会議が動いている）', [...best, ...rest], 'Rare の町へ進まなかった', (c) =>
      best.includes(c) ? undefined : `ねらいの月が無かった（受け箱 ${c.inbox}・予算 ${c.budget ? 'あり' : 'なし'}・会議の目標 ${c.board ? 'あり' : 'なし'}）`,
    );
  }
  take('e1_start', '最初の Epic の町に着いた月', e1?.arrive ?? [], 'Epic の町へ進まなかった', lateNote);
  {
    // 法務・M&A・外交の動いている種類がいちばん多い月の途中（制覇した月＝通しの最後は e_clear なので外す）
    const xs = e1 ? e1.plans.filter((c) => !c.cleared).sort((a, b) => b.epic - a.epic || b.m - a.m) : [];
    take('e1_mid', '最初の Epic の町・月の途中（法務・M&A・外交が動いている）', xs, 'Epic の町へ進まなかった', (c) => epicNote(c), RUN_DAY);
  }
  {
    // 通しの最後：最後の町を制覇した月の締め（自動プレイはここで終わる）
    const end = lastStay?.plans.filter((c) => c.cleared).pop();
    const ok = !!end && lastStay.tier === 'E' && res.done;
    take('e_clear', '通しの最後（Epic の町を制覇した月の頭）', ok ? [end] : [], o.onlyFirst ? '最初の町だけの回' : `通しが Epic の制覇まで届かなかった（${res.stop ?? '途中'}）`);
  }
  return { policy: col.policy, seed: col.seed, saves, missing, route: col.route, done: col.done, ...(col.stop ? { stop: col.stop } : {}), days: col.days, ms: col.ms };
}

/** index.json の中身（一覧・取れなかった節目・通しのあらまし） */
export function indexOf(r: MadeSaves) {
  return {
    about: 'My Crypto Successor：場面ごとのセーブ一式（束 Q の QA キット）。使い方は kit/README.md（リポジトリでは docs/QA_KIT.md）',
    made: { policy: r.policy, seed: r.seed, days: r.days, done: r.done, ...(r.stop ? { stop: r.stop } : {}), ms: r.ms },
    keys: { save: Object.keys(r.saves[0]?.ls ?? {})[0] ?? null, others: Object.keys(r.saves[0]?.ls ?? {}).slice(1) },
    saves: r.saves.map((x) => x.meta),
    missing: r.missing,
    route: r.route,
  };
}
