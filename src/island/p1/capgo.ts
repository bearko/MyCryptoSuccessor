/**
 * 束 Q（W5F・所見 W5Q2-06）：都の 2 幕の「社長の手」から、その画面へ連れていく。
 * 「次の一手」の行（nextstep.ts の { k: 'capTask' }）と、都の総力戦の札の「社長の手」の行（capitalui.ts の CAP_GO）が同じ道を通る。
 * 本体（main.ts）は画面を開く手だけを渡す（ここは画面の DOM を持たない）。
 */
import type { DeptId } from './data';
import type { P1State, Stage } from './model';
import { t } from '../../i18n';
import { CAPITAL } from './data';
import { CAPITAL_ID, CAP_READY, capRatio, tasksDone } from './capital';
import { idleBatchMove, planMoves, runMove, runnable, widenMove, type Move } from './planmoves';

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

/**
 * 束 Q（W3H の 5 回目）：都の準備。2 幕の信用がそろって、まだ「王者に挑む」を押していないあいだ、都の売上が王者の CAP_READY に届くまで、
 * 工程を太くする手（作る力 → 調達 → 売り場。planmoves.ts の widenMove）を出す。資金が大きく余っていれば（1 億 G をこえる）、
 * 同じ見方の手を CAP_BUNDLE 回続けて打つ 1 手（月 2 手でも準備が進むように）。なぜの 1 行は「王者まで売上あと N%」
 */
export const CAP_BUNDLE = 3;
/**
 * 準備の 1 手：案内の並び（止まっている所 → 1 位との差を縮める手 → 細い工程の手）の先頭のうち、その場で打てて手元が薄くならない物。
 * 無ければ、処理量のいちばん小さい工程を太くする手（widenMove）
 */
function prepOne(s: P1State, why: string): Move | null {
  const ok = (x: Move) => runnable(x) && !x.thin && x.cost.money <= s.money && x.cost.rp <= (s.rp ?? 0);
  // 止まっている所（置き場所がいっぱい・人がいない ほか）を先に
  const stop = planMoves(s, 8).find((x) => x.src === 'stall' && ok(x));
  if (stop) return { ...stop, why };
  // 先月の流れで、実際に細い所：作った数が売れた数に届かない → 作る力（作業台・工房）、作った物が余る → 売り場
  const f = s.reports[s.reports.length - 1]?.flow;
  const first: Stage[] = f && f.made < f.sold * 1.05 ? ['craft', 'buy', 'sell'] : ['sell', 'craft', 'buy'];
  const m = widenMove(s, why, first);
  if (m) return { ...m, why };
  const n = planMoves(s, 8).find((x) => ok(x) && x.id !== 'dig' && x.id !== 'present' && x.src !== 'goal');
  return n ? { ...n, why } : null;
}
export function capPrepMove(s: P1State): Move | null {
  const c = s.capital;
  if (!c || s.tier !== 'L' || (s.sector ?? 'c1') !== CAPITAL_ID || c.act !== 2 || c.go || tasksDone(c) < CAPITAL.tasks) return null;
  const r = capRatio(s.reports[s.reports.length - 1]);
  if (r >= CAP_READY) return null;
  const why = t(`王者まで売上あと ${Math.max(1, Math.round((1 - r) * 100))}%`, `${Math.max(1, Math.round((1 - r) * 100))}% behind the champion in sales`);
  const m = prepOne(s, why);
  if (!m) return null;
  if (s.money <= 1e8) return { ...m, why };
  return {
    ...m,
    id: 'cap:prep',
    why,
    title: t(`王者に備えて、工程をまとめて太くする`, `Ready for the champion: widen several stages`),
    run: (x) => {
      const did: string[] = [];
      for (let k = 0; k < CAP_BUNDLE; k++) {
        const y = k === 0 ? m : prepOne(x, why);
        if (!y) break;
        const r2 = runMove(x, y);
        if (!r2.ok) break;
        did.push(...r2.did);
      }
      return did.length ? { ok: true, did } : { ok: false, err: 'gone', did };
    },
  };
}
