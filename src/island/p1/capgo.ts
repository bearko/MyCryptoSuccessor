/**
 * 束 Q（W5F・所見 W5Q2-06）：都の 2 幕の「社長の手」から、その画面へ連れていく。
 * 「次の一手」の行（nextstep.ts の { k: 'capTask' }）と、都の総力戦の札の「社長の手」の行（capitalui.ts の CAP_GO）が同じ道を通る。
 * 本体（main.ts）は画面を開く手だけを渡す（ここは画面の DOM を持たない）。
 */
import type { DeptId } from './data';
import type { P1State } from './model';
import { idleBatchMove, planMoves, runMove, runnable, type Move } from './planmoves';

/**
 * 都の止まっている所（作業台に職人がいない・調達係がいない・お店に人がいない）へ、手空きの人を置く手（その場で打てる・費用なし）。
 * 都に着いたときは、前の町の持ち場を離れた人が 10 人ほど手空きになる。1 人ずつだと計画の手が何か月もかかるので、行はまとめて置く（所見 W5Q2-07 の付け足し）
 */
export const idleStalls = (s: P1State, n = 8): Move[] => planMoves(s, n).filter((m) => m.src === 'stall' && !!m.free && runnable(m));
/** 止まっている所がなくなるまで（max か所まで）置く。置いた手の題 */
export function placeIdle(s: P1State, max = 12): string[] {
  const did: string[] = [];
  // 束 Q（W3H の 4 回目）：空いている持ち場へのまとめての配置を先に
  const bm = idleBatchMove(s);
  if (bm && runMove(s, bm).ok) did.push(bm.title);
  for (let k = 0; k < max; k++) {
    const m = idleStalls(s)[0];
    if (!m || !runMove(s, m).ok) break;
    did.push(m.title);
  }
  return did;
}

export interface CapGoHands {
  /** 部門の画面（部門・サブタブ） */
  sub: (m: DeptId, key: string) => void;
  /** 置くモード（置けるマスから） */
  build: (id: string) => void;
  /** 全社方針の画面 */
  policy: () => void;
  /** 都の荒れ地を掘る（今月の発掘・許可の申請） */
  dig: () => void;
  /** 職場の環境：まだ研究していない総務のパネルへ寄ったスキルツリー（無ければ false：職場の画面へ） */
  panel?: () => boolean;
}
/** 課題ごとの行き先 */
export function capTaskGo(d: DeptId, h: CapGoHands): void {
  switch (d) {
    case 'strategy':
      return h.policy();
    case 'hr':
      return h.sub('hr', 'hire');
    case 'sales':
      return h.build('general_store');
    case 'logistics':
      return h.build('warehouse');
    case 'systems':
      return h.sub('systems', 'invest');
    case 'general':
      // 職場の画面の主のキーは「総務のパネル」（スキルツリー）。行からは、研究できるパネルへじかに寄る（押す手を 1 つ減らす）
      if (h.panel?.()) return;
      return h.sub('general', 'env');
    case 'legal':
      return h.sub('legal', 'contract');
    case 'rnd':
      return h.dig();
    case 'marketing':
      return h.sub('marketing', 'ads');
    case 'support':
      return h.sub('support', 'inbox');
    case 'accounting':
      return h.sub('accounting', 'books');
  }
}
