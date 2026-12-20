/**
 * 束 Q（W5F・所見 W5Q2-06）：都の 2 幕の「社長の手」から、その画面へ連れていく。
 * 「次の一手」の行（nextstep.ts の { k: 'capTask' }）と、都の総力戦の札の「社長の手」の行（capitalui.ts の CAP_GO）が同じ道を通る。
 * 本体（main.ts）は画面を開く手だけを渡す（ここは画面の DOM を持たない）。
 */
import type { DeptId } from './data';

export interface CapGoHands {
  /** 部門の画面（部門・サブタブ） */
  sub: (m: DeptId, key: string) => void;
  /** 置くモード（置けるマスから） */
  build: (id: string) => void;
  /** 全社方針の画面 */
  policy: () => void;
  /** 都の荒れ地を掘る（今月の発掘・許可の申請） */
  dig: () => void;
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
