/**
 * 束 Q（W5F・所見 W5Q2-06）：都の 2 幕の「社長の手」から、その画面へ連れていく。
 * 「次の一手」の行（nextstep.ts の { k: 'capTask' }）と、都の総力戦の札の「社長の手」の行（capitalui.ts の CAP_GO）が同じ道を通る。
 * 本体（main.ts）は画面を開く手だけを渡す（ここは画面の DOM を持たない）。
 */
import type { DeptId } from './data';
import { craftCheck, invLv, investCost, myWorkshop, wsAny, poolCap, poolUsed, startUp, upCheck, upSpots, type P1State, type Stage, type StageIf } from './model';
import { t } from '../../i18n';
import { CAPITAL, FACTORY, INVEST } from './data';
import { CAPITAL_ID, CAP_READY, capReady, inCapital, setBuildProbe, setPrepProbe, tasksDone } from './capital';
import { factoryMove, idleBatchMove, personMove, planMoves, runMove, runnable, stepMove, storeMove, thinNow, widenMove, type Move } from './planmoves';
import type { Step } from './plan';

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
  // 束 Q（W8C）：作業台の投資・職人・工房の建て替えが残っていれば、それが先（作る数が都の売上の頭打ち）
  const cb = capBuildStep(s, why);
  if (cb) return { ...cb, why };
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
/**
 * 束 Q（W8C・所見 W5Q4-07）：都の工房を太くする次の 1 歩（作る力）。都で王者に届かない、ただ 1 つの原因は作る数（作業台 3 台・月 5,400 個で頭打ち）。
 * 自動プレイの通常の方針は、着いた月に作業台の投資 2 段と工房の建て替え（町工場 → 大工場・作業台 5 台）を済ませて、声援なしで勝つ。
 * 並び：空いた持ち場に待機中の人 → 人のいない作業台に人（いなければ雇う）→ 作業台の投資（2 段まで。足した台に人と作る物）→ 工房の建て替え。
 * 都では建て替えの「2 か月の詰まり」を待たない（着いたときに資金が十分ある。値段は 3 万 G・12 万 G）。建て替えの場所は、置くモードの最初の場所（その場で広げる置き方から）。
 * その場で打てて、払っても手元が薄くならない物だけ。無ければ null
 */
export function capBuildStep(s: P1State, why: string): Move | null {
  const ws = myWorkshop(s);
  if (!ws || !inCapital(s)) return null;
  const ok = (m: Move | null): m is Move => !!m && runnable(m) && m.cost.money <= s.money && m.cost.rp <= (s.rp ?? 0) && !thinNow(s, m.cost.money, m.cost.monthly);
  const bm = idleBatchMove(s);
  if (ok(bm)) return { ...bm, why };
  for (let k = 0; k < s.slots.length; k++) {
    if (s.slots[k].worker != null) continue;
    const m = personMove(s, 'craft', 'jam', why, 0, k);
    if (ok(m)) return m;
  }
  if (invLv(ws, 'bench') < FACTORY.needBench && investCost(ws, 'bench') != null) {
    const slot = s.slots.length;
    const p = personMove(s, 'craft', 'jam', why, 0, slot);
    const steps: Step[] = [{ k: 'bench' }, ...(p?.plan?.steps ?? [])];
    const m = stepMove(s, { id: 'invest:bench', src: 'jam', stage: 'craft', why, title: t(`作業台を 1 台足す（${slot} → ${slot + 1} 台）`, `Add a workbench (${slot} → ${slot + 1})`) }, steps);
    if (ok(m)) return m;
  }
  // 調達係：作業台が 4 台をこえたら 2 人、先月の締めで調達がいちばん細い（か素材切れで止まった台がある）なら作業台 2 台に 1 人まで
  //（建て替えのあとは素材が先に細くなる。調達係 1 人のまま作業台 5 台にすると、作る数が月 1,200〜5,000 個に落ちた：W8C の通し）
  const buyers = s.staff.filter((x) => x.task === 'buy').length;
  const bn = s.reports[s.reports.length - 1]?.bottleneck;
  const starve = s.slots.some((sl) => sl.sku && sl.worker != null && !sl.running && craftCheck(s, sl.sku, sl.worker) === 'mats');
  const wantBuy = Math.max(1, s.slots.length >= 4 ? 2 : 1, bn === 'buy' || starve ? Math.ceil(s.slots.length / 2) : 0);
  if (buyers < wantBuy) {
    const m = personMove(s, 'buy', 'jam', why, 0);
    if (ok(m)) return m;
  }
  const up = upCheck(s);
  if (up.lv && !up.err && !thinNow(s, up.cost)) {
    const lv = up.lv;
    const title = facTitle(lv);
    return {
      id: `factory:${lv}`,
      src: 'jam',
      stage: 'craft',
      why,
      title,
      cost: { money: up.cost, rp: 0, monthly: 0 },
      units: 0,
      size: null,
      trade: [],
      run: (x) => {
        const sp = upSpots(x, lv)[0];
        const e = sp ? startUp(x, sp.i, sp.j, sp.dir) : 'room';
        return e ? { ok: false, err: e === 'money' ? 'money' : 'gone', did: [] } : { ok: true, did: [title] };
      },
    };
  }
  return null;
}
const facName = (lv: 1 | 2) => (lv === 2 ? t('大工場', 'a big factory') : t('町工場', 'a town factory'));
const facTitle = (lv: 1 | 2) => t(`工房を${facName(lv)}に建て替え始める（作業台 +${FACTORY.bench[lv] - FACTORY.bench[lv - 1]}）`, `Start rebuilding the workshop into ${facName(lv)} (+${FACTORY.bench[lv] - FACTORY.bench[lv - 1]} bench)`);
/** 1 押しで打つ歩の上限（人を置く・作業台 2 段・建て替え） */
export const CAP_BOOST_MAX = 8;
/**
 * 束 Q（W8C）：都の工房をまとめて太くする 1 手（capBuildStep を、打てなくなるまで続けて打つ）。都の 1〜3 幕（勝つまで）。
 * ひと月に 1〜2 手しか打たない人でも、2〜3 手で作業台 5 台に届くように（自動プレイは着いた月にまとめて打つ）。打つ物が無ければ null
 */
export function capBoostMove(s: P1State): Move | null {
  const c = s.capital;
  if (!c || !inCapital(s) || c.act >= 4 || c.won) return null;
  const ws = myWorkshop(s);
  if (!ws) return null;
  const now = s.slots.length;
  const r = capReady(s);
  const why = s.reports.length && r < CAP_READY ? t(`王者まで売上あと ${Math.max(1, Math.round((1 - r) * 100))}%：作る数が足りません`, `${Math.max(1, Math.round((1 - r) * 100))}% behind the champion: you make too few goods`) : t('都の売上は、作る数で決まります', 'Capital sales depend on how much you make');
  const first = capBuildStep(s, why);
  if (!first) return null;
  // この 1 手で届く作業台の数と、始める建て替え（見込み。打つときに 1 歩ずつ確かめる）
  const inv = invLv(ws, 'bench');
  const benchUp = Math.max(0, FACTORY.needBench - inv);
  const up = upCheck(s);
  const facLv = up.lv && (!up.err || (up.err === 'bench' && benchUp > 0 && upSpots(s, up.lv).length > 0)) ? up.lv : null;
  const after = 1 + Math.min(FACTORY.needBench, inv + benchUp) + FACTORY.bench[facLv ?? ws.lv ?? 0];
  const empty = s.slots.filter((x) => x.worker == null).length + benchUp;
  const title = facLv
    ? t(`工房を${facName(facLv)}に建て替える（作業台 ${now} → ${after} 台）`, `Rebuild the workshop into ${facName(facLv)} (benches ${now} → ${after})`)
    : benchUp > 0
      ? t(`作業台を足して職人を置く（作業台 ${now} → ${after} 台）`, `Add workbenches and crafters (${now} → ${after})`)
      : empty > 0
        ? t(`人のいない作業台に職人を置く（${empty} 台）`, `Put crafters on ${empty} empty bench${empty > 1 ? 'es' : ''}`)
        : first.title;
  const trade: string[] = [];
  if (benchUp > 0) trade.push(t(`作業台の投資 ${benchUp} 段（足した台に人と作る物）`, `${benchUp} bench upgrade${benchUp > 1 ? 's' : ''} (with a crafter and goods)`));
  if (empty > 0) trade.push(t(`人のいない作業台 ${empty} 台に職人（待機中の人から。いなければ雇います）`, `Crafters on ${empty} empty bench${empty > 1 ? 'es' : ''} (idle staff first, else hires)`));
  if (facLv) trade.push(t(`建て替えの工事は ${FACTORY.days[facLv]} 日。そのあいだも工房は動きます。いまの場所で広げます（広げられなければ近くへ移ります）`, `Rebuilding takes ${FACTORY.days[facLv]} days; the workshop keeps running. It grows where it stands (or moves nearby if it can’t)`));
  if (facLv) trade.push(t('素材が多く要ります（調達係・倉庫も）', 'Needs more materials (buyers and storage too)'));
  const cost = (INVEST.bench?.cost.slice(inv, FACTORY.needBench) ?? []).reduce((a, x) => a + x, 0) + (facLv ? FACTORY.cost[facLv] : 0);
  return {
    ...first,
    id: 'cap:boost',
    src: 'jam',
    stage: 'craft',
    why,
    title,
    trade,
    cost: { money: Math.max(first.cost.money, cost), rp: 0, monthly: first.cost.monthly },
    plan: undefined,
    free: undefined,
    run: (x) => {
      const did: string[] = [];
      for (let k = 0; k < CAP_BOOST_MAX; k++) {
        const y = capBuildStep(x, why);
        if (!y) break;
        const r2 = runMove(x, y);
        if (!r2.ok) break;
        did.push(...(r2.did.length ? r2.did : [y.title]));
      }
      return did.length ? { ok: true, did } : { ok: false, err: 'gone', did };
    },
  };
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
// 束 Q（W8C）：作業台が素材切れで止まっている月は、素材の手（調達係・置き場所）も作る数を上げる手に数える（工房の建て替えのあとは、素材が先に細くなる）
setPrepProbe((s) => {
  const m = capPrepMove(s);
  if (!m || m.id.startsWith('skill:') || m.id.startsWith('level:')) return false;
  if (m.stage === 'craft' || m.stage === 'sell') return true;
  return m.stage === 'buy' && s.slots.some((sl) => sl.sku && sl.worker != null && !sl.running && craftCheck(s, sl.sku, sl.worker) === 'mats');
});

// 束 Q（W8C）：工房を太くしている途中（建て替えの工事中か、工房の手が残っている）は、3 幕を待つ月に数える（capital.ts の capStart）
setBuildProbe((s) => !!wsAny(s)?.up || !!capBuildStep(s, ''));
