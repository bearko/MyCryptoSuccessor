/**
 * 束 Q（W2C・所見 R1-11）：経営会議は 1 人 1 問（DOM なし：uix/screens/board.ts・テストが使う）。docs/ISLAND_PHASE1.md「経営会議（1 人 1 問）」。
 * - 話すのは、動きのあった部長・セクター長 3 人まで（前期の目標の結果・予算が足りない・要求がある・施策を打った順）。残りは 1 行ずつの一覧（押すとその人の 1 画面）。
 * - 1 人 1 画面：顔・成果 1 行（目標に対して）・来期の賭け 1 つ（目標を据え置く／+10%／+20%。いまある「目標の上乗せ」）。
 *   届けば、その人の士気 +BOARD.morale.hit と、かかわった回数（教えのきっかけ）。届かなければ士気 BOARD.morale.miss。
 * - 予算の選択は、予算が足りない部門（増額の要求がある）だけ「増やす／据え置く」。余っているあいだは出さない（推奨のまま）。
 * 1 人の字は 200 字まで。
 */
import { t } from '../../i18n';
import { BOARD } from './data';
import { canRaise, roleOf, type BoardItem, type BoardPick } from './board';
import { heroNm } from './deleg';

const g = (v: number) => `${Math.round(v).toLocaleString('en-US')} G`;
/** 1 人の字の上限 */
export const BET_MAX = 200;
/** 話す人の上限 */
export const SPEAK_MAX = 3;

/** 動きの大きさ（話す順を決める） */
export function moveScore(it: BoardItem): number {
  let v = 0;
  if (it.prev) v += it.prev.raise > 0 ? 4 : 2;
  if (it.ask.up) v += 3;
  if (it.other) v += 2;
  if ('acts' in it.was && it.was.acts > 0) v += 1;
  if (!('acts' in it.was) && it.was.profit !== 0) v += 1;
  return v;
}
/** 話す人（まだ決めていない人のうち、動きの大きい順に max 人。並びは議題の順のまま） */
export function speakers(items: BoardItem[], max = SPEAK_MAX): BoardItem[] {
  const open = items.filter((x) => !x.done);
  const top = new Set([...open].sort((a, b) => moveScore(b) - moveScore(a) || items.indexOf(a) - items.indexOf(b)).slice(0, max));
  return open.filter((x) => top.has(x));
}
/** 成果の 1 行（目標に対して） */
export function resultLine(it: BoardItem): string {
  const p = it.prev;
  if (p && p.targetRep > 0) return p.okRep ? t(`前期は目標 ${g(p.targetRep)} に対して ${g(p.claimed)} でした。届きました。`, `Last quarter: ${g(p.claimed)} vs a ${g(p.targetRep)} target. Met.`) : t(`前期は目標 ${g(p.targetRep)} に対して ${g(p.claimed)} でした。届きませんでした。`, `Last quarter: ${g(p.claimed)} vs a ${g(p.targetRep)} target. Missed.`);
  if ('acts' in it.was) return it.was.acts > 0 ? t(`前期は施策を ${it.was.acts} 件進めました（${it.was.names.slice(0, 1).join('')}ほか）。`, `Last quarter: ${it.was.acts} moves (${it.was.names.slice(0, 1).join('')} and more).`) : t('前期は打てる施策がありませんでした。', 'No moves last quarter.');
  return t(`前期の利益は ${g(it.was.profit)} でした（本社へ ${g(it.was.toHQ)}）。`, `Last quarter: profit ${g(it.was.profit)} (${g(it.was.toHQ)} to HQ).`);
}
/** 賭けの選択肢（据え置く・+10%・+20%）。押せないもの（見込みが 0）は off */
export function betOpts(it: BoardItem): { k: BoardPick['plan']; name: string; val: string; off: boolean }[] {
  const ok = canRaise(it);
  return ([0, 1, 2] as const).map((k) => ({
    k,
    name: k === 0 ? t('据え置く', 'Keep') : t(`目標 +${Math.round(BOARD.plan[k] * 100)}%`, `Target +${Math.round(BOARD.plan[k] * 100)}%`),
    val: !ok ? (k ? t('見込みが無い', 'No forecast') : t('目標なし', 'No target')) : t(`${g(it.plan.rep * (1 + BOARD.plan[k]))}`, `${g(it.plan.rep * (1 + BOARD.plan[k]))}`),
    off: k > 0 && !ok,
  }));
}
/** 賭けの問い（その人の言葉。届いたら・届かなかったら） */
export function betAsk(it: BoardItem): string {
  if (!canRaise(it)) return t('来期は見込みが立ちません。目標は据え置きでお願いします。', 'No forecast for next quarter, so the target stays.');
  return t(`来期の目標 ${g(it.plan.rep)}、上乗せしますか？ 届けば士気 +${BOARD.morale.hit}、届かなければ ${BOARD.morale.miss}。`, `Next target ${g(it.plan.rep)} — raise it? Hit it: morale +${BOARD.morale.hit}. Miss: ${BOARD.morale.miss}.`);
}
/** 予算の選択（足りない部門だけ）：増やす＝推奨の要求のまま（0）・据え置く（2：増額の要求のときは今の額のまま）。余っていれば null */
export function budgetAsk(it: BoardItem): { more: BoardPick['budget']; keep: BoardPick['budget']; text: string } | null {
  if (!it.ask.up || it.kind !== 'dept') return null;
  return { more: 0, keep: 2, text: t(`予算が足りません。${g(it.ask.cur)} → ${g(it.ask.amt)} に増やしますか？`, `Budget is short. Raise ${g(it.ask.cur)} → ${g(it.ask.amt)}?`) };
}
/** 一覧の 1 行（話さない人） */
export function rowLine(it: BoardItem): string {
  return t(`${heroNm(it.hero)}（${roleOf(it)}）：${resultLine(it)}`, `${heroNm(it.hero)} (${roleOf(it)}): ${resultLine(it)}`);
}
/** 1 人の画面の字（上限を確かめる） */
export function betChars(it: BoardItem): number {
  const b = budgetAsk(it);
  return [heroNm(it.hero), roleOf(it), resultLine(it), betAsk(it), ...betOpts(it).map((x) => x.name + x.val), b ? b.text + t('増やす据え置く', 'RaiseKeep') : ''].join('').length;
}
