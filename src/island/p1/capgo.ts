/**
 * 束 Q（W5F・所見 W5Q2-06）：都の 2 幕の「社長の手」から、その画面へ連れていく。
 * 「次の一手」の行（nextstep.ts の { k: 'capTask' }）と、都の総力戦の札の「社長の手」の行（capitalui.ts の CAP_GO）が同じ道を通る。
 * 本体（main.ts）は画面を開く手だけを渡す（ここは画面の DOM を持たない）。
 */
import type { DeptId } from './data';
import { craftCheck, poolCap, poolUsed, type P1State, type Stage, type StageIf } from './model';
import { t } from '../../i18n';
import { CAPITAL } from './data';
import { CAPITAL_ID, CAP_READY, capReady, setPrepProbe, tasksDone } from './capital';
import { factoryMove, idleBatchMove, planMoves, runMove, runnable, storeMove, thinNow, widenMove, type Move } from './planmoves';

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
/** 置き場所の手（倉庫を建てる・倉庫の強化・物置の整理・拠点の保管棚） */
const roomIf = (w: StageIf) => (w.move.kind === 'build' && w.move.id === 'warehouse') || (w.move.kind === 'invest' && ['rack', 'stockroom', 'dock'].includes(w.move.id));
/** 作る力の手（職人を置く・作業台を増やす） */
const benchIf = (w: StageIf) => w.move.kind === 'person' || (w.move.kind === 'invest' && w.move.id === 'bench');
/** 調達の手（調達係） */
const buyerIf = (w: StageIf) => w.move.kind === 'person';
/**
 * 準備の 1 手：調べで分かった詰まりに合わせて選ぶ（束 Q・W3H の 5 回目の直し）。
 * (a) 置き場所がいっぱいで、作業台が素材切れで止まる（または作った数が売れた数に届かない）→ 置き場所（倉庫・強化）。素材切れで置き場所に空き → 調達係
 * (b) 作業台は動いていて、作った数が売れた数に届かない → 作業台・職人
 * (c) 作った数が売れた数をこえる → 売り場
 * どれでもないとき（どれも打てないとき）だけ、道具・パネルほか（widenMove のふだんの並び）
 */
function prepOne(s: P1State, why: string): Move | null {
  const ok = (x: Move) => runnable(x) && !x.thin && x.cost.money <= s.money && x.cost.rp <= (s.rp ?? 0);
  const manned = s.slots.filter((sl) => sl.sku && sl.worker != null);
  const matStop = manned.some((sl) => !sl.running && craftCheck(s, sl.sku!, sl.worker) === 'mats');
  const full = poolUsed(s) >= poolCap(s) * 0.9;
  const f = s.reports[s.reports.length - 1]?.flow;
  const pick = (first: Stage[], only?: (w: StageIf) => boolean) => widenMove(s, why, first, only);
  let m: Move | null = null;
  // 都の工房は 1 日に数百個の素材を使う（物置は数日ぶん）。置き場所が埋まっていれば、作業台が止まる前に広げる
  if (full && (matStop || !f || f.made < f.sold)) {
    // 倉庫を建てる・強化する（建てる手は置くモードへ。費用は小さい）
    const sm = storeMove(s, 'jam', why);
    if (sm && !sm.block && !thinNow(s, sm.cost.money, sm.cost.monthly)) return { ...sm, why };
    m = pick(['buy', 'craft'], roomIf);
  }
  if (m) {
    /* 置き場所 */
  } else if (matStop) m = pick(['buy'], buyerIf);
  else if (f && f.made < f.sold) {
    // 束 Q（W3H の 6 回目）：作業台の投資が終わっていれば、工房の建て替え（町工場・大工場）。建てる手は置くモードへ
    const fx = factoryMove(s, 'jam', why);
    if (fx && !fx.block) return fx;
    m = pick(['craft'], benchIf);
  }
  else if (f && f.made > f.sold) m = pick(['sell']);
  if (!m) {
    // 止まっている所（人がいない ほか）
    const stop = planMoves(s, 8).find((x) => x.src === 'stall' && ok(x));
    if (stop) return { ...stop, why };
  }
  m ??= widenMove(s, why, f && f.made < f.sold * 1.05 ? ['craft', 'buy', 'sell'] : ['sell', 'craft', 'buy']);
  if (m) return { ...m, why };
  const n = planMoves(s, 8).find((x) => ok(x) && x.id !== 'dig' && x.id !== 'present' && x.src !== 'goal');
  return n ? { ...n, why } : null;
}
/**
 * 束 Q（W3H の 7 回目）：都の 3 幕のあいだ、作業台が素材切れで止まっているとき、素材を直す手（2 幕の準備の (a) と同じ選び方）。
 * 置き場所がいっぱい → 倉庫を建てる・強化、空きがある → 調達係を足す、無ければ調達の止まりを直す手・調達を太くする手。素材切れが無ければ null
 */
export function capSupplyMove(s: P1State): Move | null {
  const c = s.capital;
  if (!c || s.tier !== 'L' || (s.sector ?? 'c1') !== CAPITAL_ID || c.act !== 3 || c.won) return null;
  const stop = s.slots.filter((sl) => sl.sku && sl.worker != null && !sl.running && craftCheck(s, sl.sku, sl.worker) === 'mats').length;
  if (!stop) return null;
  const why = t(`作業台 ${stop} 台が素材切れで止まっています`, `${stop} bench${stop > 1 ? 'es are' : ' is'} out of materials`);
  const ok = (x: Move) => runnable(x) && !x.thin && x.cost.money <= s.money && x.cost.rp <= (s.rp ?? 0);
  if (poolUsed(s) >= poolCap(s) * 0.9) {
    const sm = storeMove(s, 'stall', why);
    if (sm && !sm.block && !thinNow(s, sm.cost.money, sm.cost.monthly)) return { ...sm, why };
    const r = widenMove(s, why, ['buy', 'craft'], roomIf);
    if (r) return { ...r, why };
  }
  const b = widenMove(s, why, ['buy'], buyerIf);
  if (b) return { ...b, why };
  const st = planMoves(s, 8).find((x) => (x.src === 'stall' || x.stage === 'buy') && x.stage === 'buy' && ok(x));
  if (st) return { ...st, why };
  const w = widenMove(s, why, ['buy']);
  return w ? { ...w, why } : null;
}
export function capPrepMove(s: P1State): Move | null {
  const c = s.capital;
  if (!c || s.tier !== 'L' || (s.sector ?? 'c1') !== CAPITAL_ID || c.act !== 2 || c.go || tasksDone(c) < CAPITAL.tasks) return null;
  const r = capReady(s);
  if (r >= CAP_READY) return null;
  const why = t(`王者まで売上あと ${Math.max(1, Math.round((1 - r) * 100))}%`, `${Math.max(1, Math.round((1 - r) * 100))}% behind the champion in sales`);
  const m = prepOne(s, why);
  if (!m) return null;
  if (s.money <= 1e8 || !runnable(m)) return { ...m, why };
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

// 束 Q（W3H の 5 回目の直し）：締めで「準備の手が無い月」を数えるのに使う（capital.ts の capStart）
// 束 Q（W3H の 7 回目・所見 W5Q4-07）：待ちの月に数えるのは、作る力・売り場を上げる手（建て替え・作業台・職人・お店・待機中の人を置く）を出せる月だけ。
// 倉庫だけ・パネルだけの月は「準備の手が無い月」
setPrepProbe((s) => {
  const m = capPrepMove(s);
  return !!m && (m.stage === 'craft' || m.stage === 'sell') && !m.id.startsWith('skill:') && !m.id.startsWith('level:');
});
