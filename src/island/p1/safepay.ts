/**
 * 束 Q（W3H）：「払うと資金が危ない」の決まり（1 つだけ）。
 * - 推奨の札（card.ts の markRec・受け箱に入れるときの見直し・shownRec）は、払ったあとの資金がひと月の費用を切る手に付けない。
 * - 案内の手の並び（planmoves.ts の thin：その手前に回す）と、確かめの 1 枚の「残る資金」の赤（uix/screens/moveconfirm.ts）も同じ決まり・同じ言い方。
 * ひと月の費用＝毎月かならず出ていくお金。次の大きい方：
 *   ① 給料・維持費（deleg.ts の reserveOf）＋部門の予算で雇っている従業員の給料（予算の額そのものは使える上限で、毎月出ていくとは限らないので数えない）
 *   ② 先月の締めの費用のうち、毎月くり返す物（仕入れ・給料・アルバイト・維持費・関税。建築と宣伝は 1 回きりなので除く）
 * 毎月の費用が増える手は、その分も足す。
 */
import { t } from '../../i18n';
import { reserveOf } from './deleg';
import { budgetOpen, crewWageMonth } from './budget';
import type { P1State } from './model';

/** ひと月の費用（G） */
export function monthFixed(s: P1State): number {
  const bud = budgetOpen(s) && s.budget ? Object.values(s.budget.depts).reduce((a, B) => a + (B?.crew ?? 0) * crewWageMonth(), 0) : 0;
  const c = s.reports[s.reports.length - 1]?.costs;
  const last = c ? c.materials + c.wages + c.part + c.upkeep + (c.duty ?? 0) : 0;
  return Math.max(reserveOf(s) + bud, Math.round(last));
}
/** 払うと、手元の資金がひと月の費用を切る（cost：いま払う額・monthly：増える毎月の費用） */
export function payThin(s: P1State, cost: number, monthly = 0): boolean {
  if (cost <= 0 && monthly <= 0) return false;
  return s.money - cost < monthFixed(s) + Math.max(0, monthly);
}
/** 言い方（カードの選択肢の添え書き。確かめの 1 枚の「残る資金」の注 uix/screens/moveconfirm.ts も同じ文：起動の束を増やさないよう、そちらは文をじかに持つ） */
export const thinNote = () => t('ひと月の費用を下回ります', 'Below one month of costs');
