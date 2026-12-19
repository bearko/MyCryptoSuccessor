/**
 * 束 Q（W2C）：小さな提案は部長が実行する（DOM なし：card.ts の enqueue・月次報告の「やっておきました」・自動プレイ・テストが使う）。
 * 仕様は docs/ISLAND_PHASE1.md「部長が実行する小さな提案」。
 *
 * - 部長（いなければチームリーダー）のいる部門の提案で、推奨の手が「小さい」もの（1 回の費用＋毎月の費用が資金の 1% 未満・その部門の今月の予算の残りの内・
 *   研究ポイントを使わない・払っても会社に残すお金を割らない）は、社長に聞かずに、締めの日に担当の部長が実行する。費用はその部門の予算から。
 * - 社長に上がる（カードになる）のは、引き換えのある提案だけ：big＝額が大きい（資金の 1% 以上・研究ポイントを使う）／budget＝予算を超える／
 *   policy＝全社方針に反する／split＝2 人の部長の意見が割れる（同じ課題に、別の部門が別の手を出した）。
 * - 部長がいない会社（Common・Uncommon。提案のカードが開く前）・設定「小さな提案も自分で決める」が入のときは、今のまま。
 * - 実行した手は AutoRec（by: 'head'）に残し、月次報告の「やっておきました」に 3 行まで（防いだ事故を、その人の声で）。
 */
import { isEn, t } from '../../i18n';
import { DUTIES, type DeptId } from './data';
import { actName, headOf, heroNm, runnerOf, type PropAct } from './deleg';
import { budgetOpen, deptBudget, headReserve, restOf } from './budget';
import { propsOpen } from './stage';
import { actTheme } from './brief';
import { tiltOf } from './policy';
import { voiced } from './lessonsay';
import type { P1State, Report } from './model';
import type { AutoRec, CardSrc, Choice, Draft } from './card';

/** 小さな提案の境（資金に対する割合）。これ未満で予算の内なら部長が実行する */
export const HEADRUN = { share: 0.01 } as const;
/** 部長が実行してよい出どころ（現場の手当て・問い合わせ・炎上の予告・他社の巻き返しへの宣伝）。部長の提案（head）・予算の頼み・できごと・外交・組み合わせ・相談・税は社長へ */
export const HEAD_SRC: readonly CardSrc[] = ['clerk', 'crafter', 'buyer', 'idle', 'stall', 'stock', 'hr', 'cs', 'flame', 'rally'];
/** 社長に上がった理由 */
export type UpWhy = 'big' | 'budget' | 'policy' | 'split';
/** 部長が実行するか・社長に上げるか（null：この仕組みの外＝今のまま） */
export type HeadCall = { run: true; dept: DeptId; hero: number; k: number; cost: number } | { run: false; why: UpWhy };

/**
 * この会社で、部長が小さな提案を実行する仕組みが動いているか（Rare から・設定が切）。チュートリアルは最初の町だけなので、Rare からは見ない
 * （自動プレイは手引きを通らず s.tut が 0 のまま。見ると計測で動かない）
 */
export const headRunOn = (s: P1State) => propsOpen(s) && budgetOpen(s) && !s.flags.selfDecide;

/** 担当：その部門の部長。いなければ、その部門の業務を回しているチームリーダー（返事・採用の担当など）。どちらもいなければ null */
export function runnerFor(s: P1State, d: DeptId): number | null {
  const h = headOf(s, d);
  if (h) return h.hero;
  for (const x of DUTIES) if (x.dept === d) {
    const r = runnerOf(s, x.id);
    if (r) return r.st.hero;
  }
  return null;
}
/** 推奨の手の選択肢の番号（手のある推奨。無ければ -1） */
export function recIndex(d: Pick<Draft, 'choices'>): number {
  return d.choices.findIndex((c) => c.rec && c.act.k !== 'skip' && c.act.k !== 'hold' && c.act.k !== 'reject' && c.act.k !== 'open');
}
/** 選択肢の手（PropAct。返事・お詫びなど手でないものは null） */
const actOf = (c: Choice): PropAct | null => (c.act.k === 'do' ? c.act.a : null);
/** 1 回の費用＋毎月の費用（小さいかの物差し） */
export const callCost = (c: Pick<Choice, 'cost' | 'monthly'>) => Math.max(0, c.cost) + Math.max(0, c.monthly ?? 0);

/**
 * 部長が実行するか・社長に上げるか。split：同じ課題に別の部門が別の手を出している（cardsMonth が先に調べる）。
 * 手の無い提案（知らせ）・推奨の無い提案・部長のいない部門・仕組みの外は null（今のまま）
 */
export function headCall(s: P1State, d: Draft, split = false): HeadCall | null {
  if (!headRunOn(s) || !HEAD_SRC.includes(d.src) || d.note || !d.dept) return null;
  const k = recIndex(d);
  if (k < 0) return null;
  // 人事に担当がいなければ、その人手を使う現場（物流）の部長が手配する（費用は物流の予算から）
  const dept: DeptId = runnerFor(s, d.dept) == null && d.src === 'hr' && runnerFor(s, 'logistics') != null ? 'logistics' : d.dept;
  const head = runnerFor(s, dept);
  if (head == null) return null;
  const ch = d.choices[k];
  const cost = callCost(ch);
  if (split) return { run: false, why: 'split' };
  if ((ch.rp ?? 0) > 0 || cost >= s.money * HEADRUN.share) return { run: false, why: 'big' };
  if (cost > restOf(s, dept) || (cost > 0 && s.money - cost < headReserve(s))) return { run: false, why: 'budget' };
  const a = actOf(ch);
  if (a && tiltOf(s, actTheme(a), dept) < 1) return { run: false, why: 'policy' };
  return { run: true, dept, hero: head, k, cost };
}

/** 課題のかぎ（同じ課題に 2 つの部門が別の手を出しているかを見る） */
function issueKey(d: Draft): string | null {
  if (d.iss) return d.iss.key;
  const i = d.issue;
  return i.k === 'sell' ? 'sell' : i.k === 'craft' ? 'craft' : i.k === 'buy' ? 'buy' : i.k === 'haul' ? 'haul' : i.k === 'hire' ? i.stage : i.k === 'stall' ? i.stage : i.k === 'idle' ? (i.stage ?? null) : null;
}
const actKey = (d: Draft) => {
  const k = recIndex(d);
  const c = k >= 0 ? d.choices[k] : null;
  return c ? JSON.stringify(c.act) : '';
};
const recAct = (d: Draft): PropAct | null => {
  const k = recIndex(d);
  return k >= 0 ? actOf(d.choices[k]) : null;
};
/** 2 つの手が同じ物を取り合うか（同じ種類・同じお店や作業台・同じ人） */
export const clashes = (a: PropAct, b: PropAct) => a.k === b.k || ('uid' in a && 'uid' in b && a.uid === b.uid) || ('hero' in a && 'hero' in b && a.hero === b.hero);
/** 意見が割れている提案（同じ課題に、別の部門の部長が別の手を推している）。月の締めで一度だけ調べる */
export function splitDrafts(ds: Draft[]): Set<Draft> {
  const out = new Set<Draft>();
  const by = new Map<string, Draft[]>();
  for (const d of ds) {
    if (!HEAD_SRC.includes(d.src) || !d.dept || recIndex(d) < 0) continue;
    const key = issueKey(d);
    if (!key) continue;
    by.set(key, [...(by.get(key) ?? []), d]);
  }
  // 割れる＝別の部門が、同じ物（同じ種類の手・同じお店・同じ人）に別の手を推している。打ち合わない手（棚と宣伝など）は両方やれるので割れない
  for (const xs of by.values())
    for (let i = 0; i < xs.length; i++)
      for (let j = i + 1; j < xs.length; j++) {
        const a = recAct(xs[i]);
        const b = recAct(xs[j]);
        if (xs[i].dept !== xs[j].dept && a && b && actKey(xs[i]) !== actKey(xs[j]) && clashes(a, b)) out.add(xs[i]).add(xs[j]);
      }
  return out;
}

/** 実行した額を、その部門の今月の予算から使ったことにする */
export function chargeHead(s: P1State, dept: DeptId, cost: number) {
  if (cost > 0) deptBudget(s, dept).used += Math.round(cost);
}

// ---------------------------------------------------------------- 「やっておきました」の行

/** 防いだ事故（課題の種類 → 何が起きかけていたか） */
function averted(src: CardSrc, fix: AutoRec['fix']): string {
  switch (fix) {
    case 'buy':
      return t('素材が切れかけていたので', 'Materials were running low, so');
    case 'craft':
      return t('作業台が止まりかけていたので', 'A bench was about to stall, so');
    case 'haul':
      return t('荷が工房にたまっていたので', 'Goods were piling up at the workshop, so');
    case 'sell':
      return t('棚が空きかけていたので', 'Shelves were running empty, so');
    case 'store':
      return t('置き場所が埋まりかけていたので', 'Storage was filling up, so');
    case 'staff':
      return t('売り場に人がいない日があったので', 'A shop had days with no one at the counter, so');
    case 'cs':
      return t('お客さんの問い合わせが来ていたので', 'A customer had written in, so');
    case 'flame':
      return t('炎上しかけていたので', 'A backlash was brewing, so');
    case 'rally':
      return t('他社が巻き返してきたので', 'A rival struck back, so');
    default:
      return src === 'hr' ? t('人手が足りなかったので', 'We were short-handed, so') : t('手が空いていたので', 'There was slack, so');
  }
}
/** 「やっておきました」の 1 行（その人の声で。60 字くらいまで）。例「張遼：素材が切れかけていたので、鉄を前倒しで手配しました。」 */
export function didLine(s: P1State, x: AutoRec): string {
  const what = x.what ?? (x.act.k === 'skill' && !x.act.id ? '' : actName(s, x.act));
  const body = isEn ? `${averted(x.src, x.fix)} I took care of it: ${what}.` : `${averted(x.src, x.fix)}、${what}を済ませておきました。`; // i18n-ja
  const who = heroNm(x.hero);
  const v = voiced(x.hero, body);
  return t(`${who}：${v}`, `${who}: ${v}`);
}
/** 月次報告の「やっておきました」（その月に部長が実行した手。新しい順に max 行） */
export function didLines(s: P1State, r: Pick<Report, 'cards'>, max = 3): string[] {
  const xs = (r.cards?.auto ?? []).filter((x) => x.by === 'head');
  return xs.slice(0, max).map((x) => didLine(s, x));
}
/** 部長が実行した数（「ほか N 件」に使う） */
export const didCount = (r: Pick<Report, 'cards'>) => (r.cards?.auto ?? []).filter((x) => x.by === 'head').length;

/** 社長に上がった理由の 1 行（カードの上） */
export function upText(why: UpWhy, cost = 0): string {
  switch (why) {
    case 'big':
      return t(`額が大きいので、社長の判断を（${Math.round(cost).toLocaleString('en-US')} G）`, `A big spend — your call (${Math.round(cost).toLocaleString('en-US')} G)`);
    case 'budget':
      return t('部門の予算を超えるので、社長の判断を', 'Over the division’s budget — your call');
    case 'policy':
      return t('全社方針に反する手なので、社長の判断を', 'Goes against company policy — your call');
    case 'split':
      return t('部長たちの意見が割れているので、社長の判断を', 'The heads disagree — your call');
  }
}
/** 実行した手の記録に付ける課題の種類（行の言い分け） */
export function fixOf(d: Pick<Draft, 'issue' | 'src'>): AutoRec['fix'] {
  const i = d.issue;
  if (i.k === 'store') return 'store';
  if (i.k === 'staff') return 'staff';
  if (i.k === 'cs') return 'cs';
  if (i.k === 'flame') return 'flame';
  if (i.k === 'rally') return 'rally';
  if (i.k === 'sell' || i.k === 'craft' || i.k === 'buy' || i.k === 'haul') return i.k;
  if (i.k === 'stall' || i.k === 'hire') return i.stage;
  if (i.k === 'idle') return i.stage ?? undefined;
  return undefined;
}
/** 部長の名前（無ければ空） */
export const headName = (s: P1State, d: DeptId) => {
  const h = headOf(s, d);
  return h ? heroNm(h.hero) : '';
};

/** 設定の行「小さな提案も自分で決める」（部長と提案が開いてから。既定は切） */
export function selfDecideRows(s: P1State, save: () => void): { k: 'switch'; id: string; label: string; value: boolean; note: string; set: (x: boolean) => void }[] {
  if (!propsOpen(s) || !budgetOpen(s)) return [];
  return [
    {
      k: 'switch',
      id: 'selfDecide',
      label: t('小さな提案も自分で決める', 'Decide small proposals myself'),
      value: !!s.flags.selfDecide,
      note: t('切：資金の 1% 未満で予算の内の手は、部長が実行して月次報告で知らせる', 'Off: heads carry out moves under 1% of funds and within budget, and report monthly'),
      set: (x) => {
        s.flags.selfDecide = x || undefined;
        save();
      },
    },
  ];
}
