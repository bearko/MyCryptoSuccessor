/**
 * 束 Q（W3A・R1-14・R2-10）：余った資金の行き先（DOM なし・テストつき）。値段は上げない（新しい換算は作らない）。
 * - 余り：資金が「3 か月ぶんの費用（給料・維持費・アルバイト）＋いちばん高い次の一手の費用」をこえた分。
 * - 行き先は今ある仕組みの 3 つ：研究への寄付（model.ts の donate）／置いてきた町の復興への出資（reset.ts の delegate：任せている町へ支援金を足す）
 *   ／町を変える大きな建物（建築の「大型施設」の枠）。
 * - 毎月の割り振り（flags.surplusPct。0〜50%・既定 0＝今までと同じ）：月の締めで、余りのその割合を、研究と復興へ半分ずつ回す
 *   （寄付は今の値段の式で 1 回ずつ・復興は任せている町の足りない額まで）。
 * 画面：月次報告の 1 枚の行（monthsum.ts の monthNoteHooks）・次の一手の ▾ の行・割り振りの 1 枚（uix/screens/surplus.ts）。
 * docs/ISLAND_PHASE1.md「余った資金の行き先（束 Q・W3A）」
 */
import { t } from '../../i18n';
import { SHOP, P1B } from './data';
import { DAYS, donate, donateLock, nextDonateCost, upkeepOf, wageMul, type P1State } from './model';
import { delegate, fundShort, reviveView, ruinedSectors } from './reset';
import { planMoves } from './planmoves';

/** 割り振りの段（%） */
export const SURPLUS_STEPS = [0, 10, 20, 30, 40, 50] as const;
export const SURPLUS = {
  /** 何か月ぶんの費用を手元に残すか */
  months: 3,
  /** 割り振りの上限（%） */
  maxPct: 50,
};

/** ひと月の費用（給料・維持費・アルバイト） */
export function monthlyCost(s: P1State): number {
  const wages = s.staff.reduce((a, x) => a + x.wage, 0) * wageMul(s);
  const upkeep = s.buildings.filter((b) => b.owner === 'me' && b.left <= 0).reduce((a, b) => a + upkeepOf(s, b), 0);
  const part = Object.values(s.shops).reduce((a, sh) => a + (sh.part ?? 0), 0) * SHOP.partTimeWage * DAYS;
  return Math.round(wages + upkeep + part);
}
/**
 * 余り（G。無ければ 0）。next：いちばん高い次の一手の費用（呼ぶ側が打ち手の層から渡す。渡さなければ 0）
 */
export function surplusOf(s: P1State, next = 0): number {
  const keep = monthlyCost(s) * SURPLUS.months + Math.max(0, next);
  return Math.max(0, Math.round(s.money - keep));
}

/** 復興に出資できる町（任せている町で、まだ直しきれていない町。足りない額の多い順） */
export function reviveTargets(s: P1State): { id: string; short: number; hero: number }[] {
  const out: { id: string; short: number; hero: number }[] = [];
  for (const id of ruinedSectors(s)) {
    const v = reviveView(s, id);
    if (!v || v.hero == null || v.ruins <= 0) continue;
    const short = fundShort(s, id);
    if (short > 0) out.push({ id, short, hero: v.hero });
  }
  return out.sort((a, b) => b.short - a.short);
}
/** 大きな建物（建築の「大型施設」の枠）のうち、いま建てられる物の値段（いちばん安い物。無ければ null） */
export function bigCost(): number | null {
  const xs = ['department', 'harbor'].map((id) => P1B[id]?.cost).filter((x): x is number => x != null);
  return xs.length ? Math.min(...xs) : null;
}

export interface SurplusRun {
  /** 研究へ（払った額・受け取った RP） */
  rnd: { cost: number; rp: number };
  /** 復興へ（出資した額・町の数） */
  revive: { fund: number; towns: number };
}
/**
 * 毎月の割り振り（月の締めのあと。pct が 0 なら何もしない＝今までと同じ）。余りの pct% を、研究と復興へ半分ずつ。
 * 復興に出資できる町が無ければ、全部を研究へ。寄付は今の値段の式で、予算の中で 1 回ずつ（1 回分に満たなければしない）
 */
export function allocate(s: P1State, next = 0, pct = s.flags.surplusPct ?? 0): SurplusRun | null {
  const p = Math.max(0, Math.min(SURPLUS.maxPct, pct));
  if (!p) return null;
  const budget = Math.floor((surplusOf(s, next) * p) / 100);
  if (budget <= 0) return null;
  const towns = reviveTargets(s);
  let forRevive = towns.length ? Math.floor(budget / 2) : 0;
  let forRnd = budget - forRevive;
  const out: SurplusRun = { rnd: { cost: 0, rp: 0 }, revive: { fund: 0, towns: 0 } };
  for (const x of towns) {
    if (forRevive <= 0) break;
    const f = Math.min(forRevive, x.short);
    if (delegate(s, x.id, x.hero, f) == null) {
      out.revive.fund += f;
      out.revive.towns++;
      forRevive -= f;
    }
  }
  // 復興で使いきれなかった分は研究へ
  forRnd += forRevive;
  for (let k = 0; k < 200 && forRnd >= nextDonateCost(s) && donateLock(s) == null; k++) {
    const r = donate(s);
    if (typeof r === 'string') break;
    out.rnd.cost += r.cost;
    out.rnd.rp += r.rp;
    forRnd -= r.cost;
  }
  return out.rnd.cost || out.revive.fund ? out : null;
}

/** 月次報告・次の一手の 1 行（余りが無ければ null） */
export function surplusLine(s: P1State, next = 0): string | null {
  const v = surplusOf(s, next);
  if (v <= 0) return null;
  const g = `${v.toLocaleString('en-US')} G`;
  return t(`余っている資金 ${g}：研究・置いてきた町・大きな建物へ`, `Spare funds ${g}: research, towns left behind, or a big building`);
}
/** 割り振りの 1 行（月次報告。割り振りを決めた月の結果） */
export function allocLine(r: SurplusRun | null | undefined): string | null {
  if (!r) return null;
  const xs: string[] = [];
  if (r.rnd.cost) xs.push(t(`研究へ ${r.rnd.cost.toLocaleString('en-US')} G（+${r.rnd.rp} RP）`, `research ${r.rnd.cost.toLocaleString('en-US')} G (+${r.rnd.rp} RP)`));
  if (r.revive.fund) xs.push(t(`置いてきた町 ${r.revive.towns} つの復興へ ${r.revive.fund.toLocaleString('en-US')} G`, `${r.revive.fund.toLocaleString('en-US')} G to rebuild ${r.revive.towns} town(s)`));
  return xs.length ? t(`毎月の割り振り：${xs.join('・')}`, `Monthly split: ${xs.join(', ')}`) : null;
}
/** いちばん高い次の一手の費用（打ち手の層の先頭 3 つ。打てない手も数える：貯めている途中の手） */
export const nextMax = (s: P1State) => Math.max(0, ...planMoves(s, 3).map((m) => m.cost.money));
