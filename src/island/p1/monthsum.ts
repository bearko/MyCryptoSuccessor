/**
 * 束 Q（W2C）：月次報告の 1 枚（DOM なし：uix/screens/reportone.ts・テストが使う）。docs/ISLAND_PHASE1.md「月次報告（1 枚）」。
 * 開いた 1 枚で全部：① 順位の札（動かない月は「差が縮んだ」を主役に）② 売上と利益（最初の月は開業の費用を分ける）③ 評価と理由の 1 行
 * ④ 流れの 4 段（能力の棒と実績の水位。単位は商品の数）⑤ やっておきました ⑥ 次の一手（画面の側で planMoves）⑦ 制覇まで・次の節目。
 * くわしい 4〜5 枚（売上・順位・推移・SCM・各部）は「くわしく」の奥に、今のまま残す。
 */
import { t } from '../../i18n';
import { TOP_STREAK } from './data';
import { buyCut, stageCaps, type P1State, type Report, type Stage } from './model';
import { boughtAsGoods, monthNote, type MoveGo } from './planmoves';
import { didCount, didLines } from './headrun';
import { handDid } from './handover';
import { budgetOpen } from './budget';
import { quarterNow } from './acct';
import { landslideNote } from './goallamps';
import { allocLine, nextMax, surplusLine } from './surplus';

export const STAGES: Stage[] = ['buy', 'craft', 'haul', 'sell'];
export type Tone = 'good' | 'bad' | 'even';
export interface RankSum {
  now: number;
  prev: number | null;
  /** 1 位の売上が自社の何倍か（先月・今月。自社が 1 位なら null） */
  topX: { from: number | null; to: number } | null;
  /** 1 つ上の順位まで、あと何 G（1 位なら null） */
  next: { rank: number; gap: number } | null;
  /** 1 位のとき：2 位との差 */
  lead: number | null;
  /** 札の主役の 1 行 */
  head: string;
  tone: Tone;
}
export interface FlowSum {
  stage: Stage;
  /** 能力（商品の数／月。いちばん新しい報告だけ。古い報告は null） */
  cap: number | null;
  /** 実績（商品の数） */
  got: number;
}
export interface MonthSum {
  first: boolean;
  rank: RankSum;
  sales: { now: number; prev: number | null; profit: number; preopen: number; profitEx: number };
  why: { text: string; tone: Tone; go?: MoveGo; short: string };
  /** 束 R（R2）：いちばん上の知らせ 1 行（20 字まで）。順位が動いた月は順位、ほかは理由 */
  news: { text: string; tone: Tone };
  flow: FlowSum[];
  /** 課題の段（赤く・数字を大きく） */
  jam: Stage;
  did: string[];
  didMore: number;
  goal: { streak: number; need: number; got: number; all: number; present: boolean; done: boolean };
  /** 次の節目（制覇・経営会議）まであと何か月と、その名前 */
  mile: { months: number; what: string } | null;
  /** 束 Q（W3A）：足す行（圧勝・余っている資金・町の声。monthNoteHooks に足す。go：押した先の鍵） */
  notes: MonthNote[];
}
export interface MonthNote {
  /** 束 R（R2）：一覧の行の名前（2〜6 字） */
  label: string;
  text: string;
  tone: Tone;
  /** 押すキーの字と行き先の鍵（画面の側が開く：'surplus'） */
  key?: { label: string; go: string };
}
/** 束 Q（W3A）：月次報告の 1 枚に行を足す口（ほかの束も、ここへ関数を 1 つ足す） */
const JAM_NAME = (k: Stage) => ({ buy: t('① 調達', '① Buy'), craft: t('② 製造', '② Craft'), haul: t('③ 物流', '③ Haul'), sell: t('④ 販売', '④ Sell') })[k];
export const monthNoteHooks: ((s: P1State, r: Report, latest: boolean) => MonthNote | null)[] = [
  // 束 Q（W3G）：棒（今月の実績）がいちばん短い段と、詰まり（能力で見る）の段が違う月は、そのわけを 1 行で（棒と言い方をそろえる）。
  // ① 調達：手で絞っている（売れる数に合わせ中）か、手元の素材を使った月。ほかの段：棒は実績・詰まりは能力
  (s, r, latest) => {
    const jam = r.stall?.stage ?? r.bottleneck;
    if (!jam || !r.flow) return null;
    const f = flowSum(s, r, false);
    const low = [...f].sort((a, b) => a.got - b.got)[0];
    if (!low || low.stage === jam || f.some((x) => x.stage === jam && x.got <= low.got)) return null;
    if (low.stage === 'buy') return latest && buyCut(stageCaps(s)) ? { text: t('① 調達は売れる数に合わせて絞り中（詰まりではない）', '① Buying is throttled to sales (not a jam)'), tone: 'even' } : { text: t('① 調達が少ないのは、手元の素材を使ったから', '① Less bought: stored materials were used'), tone: 'even' };
    return { text: t(`棒は今月の実績、詰まりは能力（${JAM_NAME(jam)}）で見ています`, `Bars = this month; the jam (${JAM_NAME(jam)}) is by capacity`), tone: 'even' };
  },
  (s, r) => {
    const x = landslideNote(r, s);
    return x ? { label: t('圧勝', 'Landslide'), text: x, tone: 'good' } : null;
  },
  // 余った資金（いちばん新しい報告だけ）と、毎月の割り振りの結果
  (_s, r) => {
    const x = allocLine(r.alloc);
    return x ? { label: t('割り振り', 'Split'), text: x, tone: 'even' } : null;
  },
  (s, _r, latest) => {
    if (!latest || (typeof s.tut === 'number' && s.tut < 99)) return null;
    const x = surplusLine(s, nextMax(s));
    return x ? { label: t('余った資金', 'Spare funds'), text: x, tone: 'even', key: { label: t('行き先を選ぶ', 'Choose where'), go: 'surplus' } } : null;
  },
];

const g = (v: number) => `${Math.round(v).toLocaleString('en-US')} G`;
const x1 = (v: number) => (v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));

/** ① 順位の札 */
export function rankSum(r: Pick<Report, 'rank' | 'area' | 'revenue'>, prev: Pick<Report, 'rank' | 'area' | 'revenue'> | null): RankSum {
  const meK = r.area.findIndex((x) => x.me);
  const mine = meK >= 0 ? r.area[meK].sales : r.revenue;
  const topOf = (a: Pick<Report, 'area' | 'revenue'>) => {
    const k = a.area.findIndex((x) => x.me);
    const me = k >= 0 ? a.area[k].sales : a.revenue;
    const top = Math.max(0, ...a.area.filter((x) => !x.me).map((x) => x.sales));
    return k === 0 || me <= 0 ? null : top / me;
  };
  const to = topOf(r);
  const from = prev ? topOf(prev) : null;
  const topX = to != null ? { from, to } : null;
  const next = meK > 0 ? { rank: meK, gap: Math.max(0, r.area[meK - 1].sales - mine) } : null;
  const lead = meK === 0 && r.area.length > 1 ? Math.max(0, mine - r.area[1].sales) : null;
  const pv = prev?.rank ?? null;
  let head: string;
  let tone: Tone = 'even';
  if (pv != null && r.rank < pv) {
    head = t(`${pv} 位 → ${r.rank} 位に上がった！`, `Up from #${pv} to #${r.rank}!`);
    tone = 'good';
  } else if (pv != null && r.rank > pv) {
    head = t(`${pv} 位 → ${r.rank} 位に下がった`, `Down from #${pv} to #${r.rank}`);
    tone = 'bad';
  } else if (r.rank === 1) {
    head = lead != null ? t(`1 位を守った（2 位に ${g(lead)} の差）`, `Held #1 (${g(lead)} ahead of #2)`) : t('1 位', '#1');
    tone = 'good';
  } else if (topX && topX.from != null && topX.to < topX.from - 0.05) {
    // 順位が動かない月は、差が縮んだことを主役に
    head = t(`差が縮んだ：1 位まで ${x1(topX.from)} 倍 → ${x1(topX.to)} 倍`, `Gap closing: #1 is ${x1(topX.from)}× → ${x1(topX.to)}× you`);
    tone = 'good';
  } else if (topX && topX.from != null && topX.to > topX.from + 0.05) {
    head = t(`差が開いた：1 位まで ${x1(topX.from)} 倍 → ${x1(topX.to)} 倍`, `Gap widening: #1 is ${x1(topX.from)}× → ${x1(topX.to)}× you`);
    tone = 'bad';
  } else head = pv == null ? t(`はじめての順位は ${r.rank} 位`, `First ranking: #${r.rank}`) : t(`${r.rank} 位をキープ`, `Held #${r.rank}`);
  return { now: r.rank, prev: pv, topX, next, lead, head, tone };
}

/** ③ 評価と理由の 1 行（上がった・下がったわけを 1 つ。最初の月は開業の費用を除いた評価）。short：一覧のいちばん上に出す短い形（20 字まで） */
export function whyLine(s: P1State, r: Report, prev: Report | null): MonthSum['why'] {
  const pre = Math.round(r.cash?.preopen ?? 0);
  if (!prev) {
    const ex = r.profit + pre;
    if (pre > 0) return ex >= 0 ? { text: t(`上々のすべり出し！ 開業の費用 ${g(pre)} を除けば +${g(ex)}`, `A good start! Excluding ${g(pre)} of opening costs: +${g(ex)}`), short: t('開業の費用を除けば黒字', 'In the black, before opening costs'), tone: 'good' } : { text: t(`開業の費用 ${g(pre)} を除いても ${g(ex)}。売り場を増やそう`, `Even excluding ${g(pre)} of opening costs: ${g(ex)}. Add more selling space`), short: t('売り場を増やそう', 'Add more selling space'), tone: 'bad' };
    return r.profit >= 0 ? { text: t('はじめての月で黒字です！', 'In the black in your first month!'), short: t('はじめての月で黒字', 'In the black from month one'), tone: 'good' } : { text: t('はじめての月は赤字。売り場を増やそう', 'A loss in the first month. Add more selling space'), short: t('売り場を増やそう', 'Add more selling space'), tone: 'bad' };
  }
  const note = monthNote(s, r);
  if (note.why) {
    const short = /他社|rival/i.test(note.why.text) ? t('他社が反撃してきた', 'A rival struck back') : /売れた数|Units sold/.test(note.why.text) ? t('売れた数が減った', 'Fewer units sold') : t('作業が止まっていた', 'Work stood still');
    return { text: note.why.text, short, tone: 'bad', go: note.why.go };
  }
  const d = r.revenue - prev.revenue;
  const f = r.flow;
  const pf = prev.flow;
  if (d > prev.revenue * 0.03) {
    if (note.last && note.last.tone === 'good') return { text: note.last.text, short: t('先月の一手が効いた', 'Last month’s move worked'), tone: 'good' };
    if (f && pf && f.sold > pf.sold) return { text: t(`売れた数が ${pf.sold} → ${f.sold} 個に増えました`, `Units sold rose from ${pf.sold} to ${f.sold}`), short: t('売れた数が増えた', 'More units sold'), tone: 'good' };
    return { text: t(`売上が ${g(d)} 増えました`, `Sales up ${g(d)}`), short: t('売上が増えた', 'Sales went up'), tone: 'good' };
  }
  if (d < -prev.revenue * 0.03) {
    if (f && pf && f.sold < pf.sold) return { text: t(`売れた数が ${pf.sold} → ${f.sold} 個に減りました`, `Units sold fell from ${pf.sold} to ${f.sold}`), short: t('売れた数が減った', 'Fewer units sold'), tone: 'bad' };
    return { text: t(`売上が ${g(-d)} 減りました`, `Sales down ${g(-d)}`), short: t('売上が減った', 'Sales went down'), tone: 'bad' };
  }
  return { text: note.last?.text ?? t('先月とほぼ同じ売上でした', 'Sales about the same as last month'), short: t('先月とほぼ同じ', 'About the same'), tone: 'even' };
}

/**
 * 束 R（R2）：いちばん上の知らせ 1 行（20 字まで）。
 * 順位が動いた・1 位を守った月は順位。下がったわけがある月はわけ。ほかは、1 位との差・理由の短い形
 */
export function newsLine(rank: RankSum, why: MonthSum['why']): MonthSum['news'] {
  if (rank.prev != null && rank.now < rank.prev) return { text: t(`${rank.now} 位に上がった`, `Up to #${rank.now}`), tone: 'good' };
  if (rank.prev != null && rank.now > rank.prev) return { text: t(`${rank.now} 位に下がった`, `Down to #${rank.now}`), tone: 'bad' };
  if (why.tone === 'bad') return { text: why.short, tone: 'bad' };
  if (rank.now === 1 && rank.prev === 1) return { text: t('1 位を守った', 'Held #1'), tone: 'good' };
  if (rank.topX && rank.topX.from != null && rank.topX.to < rank.topX.from - 0.05) return { text: t('1 位との差が縮んだ', 'Closing on #1'), tone: 'good' };
  if (rank.topX && rank.topX.from != null && rank.topX.to > rank.topX.from + 0.05) return { text: t('1 位との差が開いた', '#1 pulled away'), tone: 'bad' };
  return { text: why.short, tone: why.tone };
}

/** ④ 流れの 4 段（単位は商品の数。能力はいちばん新しい報告だけ） */
export function flowSum(s: P1State, r: Report, latest: boolean): FlowSum[] {
  const f = r.flow ?? { bought: 0, made: 0, hauled: 0, sold: 0 };
  const got: Record<Stage, number> = { buy: boughtAsGoods(s, f.bought), craft: f.made, haul: f.hauled, sell: f.sold };
  let caps: Record<Stage, number> | null = null;
  if (latest) {
    try {
      const c = stageCaps(s);
      caps = { buy: c.buy.perMonth, craft: c.craft.perMonth, haul: c.haul.perMonth, sell: c.sell.perMonth };
    } catch {
      caps = null;
    }
  }
  return STAGES.map((st) => ({ stage: st, got: Math.round(got[st]), cap: caps && Number.isFinite(caps[st]) ? Math.max(Math.round(caps[st]), Math.round(got[st])) : null }));
}

/** ⑦ 次の節目 */
function mileOf(s: P1State, streak: number, done: boolean, present: boolean): MonthSum['mile'] {
  if (!done && streak > 0 && streak < TOP_STREAK) return { months: TOP_STREAK - streak, what: present ? t('制覇', 'conquest') : t('1 位を守り切る', 'holding #1') };
  if (budgetOpen(s)) {
    const q = quarterNow(s);
    const left = 3 - q.inQ + 1;
    return { months: left, what: t('経営会議', 'the board meeting') };
  }
  return null;
}

/** 月次報告の 1 枚の中身。jam：課題の段（案内の層と同じ。呼ぶ側が決める） */
export function monthSum(s: P1State, r: Report, prev: Report | null, jam: Stage): MonthSum {
  // 写し（他社の名前を今の言葉に直した物）でも、同じ月なら いちばん新しい報告（所見 W5Q1-02）
  const last = s.reports[s.reports.length - 1];
  const latest = !!last && (r === last || r.month === last.month);
  const pre = Math.round(r.cash?.preopen ?? 0);
  const streak = r.streak ?? (r.rank === 1 ? 1 : 0);
  const gl = r.goal;
  const present = !gl || gl.present;
  const done = streak >= TOP_STREAK && present;
  const rank = rankSum(r, prev);
  const why = whyLine(s, r, prev);
  return {
    first: !prev,
    rank,
    sales: { now: r.revenue, prev: prev?.revenue ?? null, profit: r.profit, preopen: pre, profitEx: r.profit + pre },
    why,
    news: newsLine(rank, why),
    flow: flowSum(s, r, latest),
    jam,
    did: [...handDid(r), ...didLines(s, r, 3)], // 束 Q（W3C）：任せた人の 1 行を先頭に
    didMore: Math.max(0, didCount(r) - 3),
    goal: { streak: Math.min(streak, TOP_STREAK), need: TOP_STREAK, got: gl?.got ?? 0, all: gl?.all ?? 0, present, done },
    mile: latest ? mileOf(s, streak, done, present) : null,
    notes: monthNoteHooks.map((f) => f(s, r, latest)).filter((x): x is MonthNote => !!x),
  };
}
