/**
 * 束 Q（W1A）：打ち手の層（src/island/p1/planmoves.ts）。
 * 「案内がうそを言わない・黙ってお金を使わない・止まっている所を指す・制覇まで連れていく」の決まりを、DOM なしで確かめる。
 * - 見習い明けから、毎月「いちばんの案」だけを実行して 8 か月：工房がまる 1 か月止まった月 0・売上が前の月の 85% を下回る月 0（シード 3 つ）
 * - 所見 R3-03 の再現（tests/fixtures/save-r3-month1-end.json）：ただ 1 台の作業台を黙って替える予約が入らない
 * - 止まり → 手空きの人を置く／雇える人が尽きたら「雇う」を出さない／作りすぎの印は「人」ではない／1 位を 2 か月守ったら発表への手が先頭 ほか
 * - 所見 R2-03 の行き止まり（tests/fixtures/save-r2-nostore-m12.json）：置き場所が素材でいっぱい・資金がマイナスでも、費用なしで流れを戻す手が出る
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aptitude, sku } from '../src/island/p1/data';
import { assign, clearWaiting, deserializeP1, heroStats, hire, hireClerk, fullUse, grantFirst, liveSkus, myShops, myWorkshop, newP1, poolUsed, procMats, procQty, serializeP1, setProcQty, stallOf, step, type P1State, type Report } from '../src/island/p1/model';
import { coreOfCard, newCards, type Card } from '../src/island/p1/card';
import { newDeleg } from '../src/island/p1/deleg';
import { planOf } from '../src/island/p1/plan';
import { marksDue, marksOf } from '../src/island/p1/mapmarks';
import { benchSku, boughtAsGoods, canPay, cashLow, costText, digDue, dryShop, lastMoveResult, logMove, makerFor, monthNote, moveChanges, moveOfPlan, noteStops, planAll, planMoves, planReset, planStage, procNeed, realJam, runMove, shopInWork, shopsEnough, runnable, shelfComing, staleMoves, stallNow, stopText, topStop, type GoodsBal, type Move } from '../src/island/p1/planmoves';
import { fixOf, playTutorial } from '../scripts/island/weak';

/** 見習い明け（チュートリアルを案内のとおりに終えた 2 か月目の頭） */
function fresh(seed = 1, awake = true): P1State {
  const s = newP1(seed);
  const e = playTutorial(s, () => undefined);
  if (e) throw new Error(e);
  // その日たまたま休んでいる人がいると、止まりの理由が「休み」になる。決まりを 1 つずつ見るテストでは全員起きていることにする
  if (awake) for (const st of s.staff) st.resting = false;
  return s;
}
const head = (s: P1State): Move | undefined => planMoves(s)[0];

describe('打ち手の層：いちばんの案だけで 8 か月', () => {
  it.each([1, 2, 3])('シード %i：工房がまる 1 か月止まらない・売上が前の月の 85% を下回らない', (seed) => {
    // 見習い明けの状態そのまま（だれかが休んでいても、そのまま）
    const s = fresh(seed, false);
    const act = () => {
      const fx = fixOf(s);
      if (fx?.run && s.money >= fx.cost && (s.rp ?? 0) >= fx.rp) fx.run();
    };
    act();
    let prev = s.reports[s.reports.length - 1].revenue;
    let stopped = 0;
    let days = 0;
    const months: { rev: number; ratio: number; stopped: number; days: number }[] = [];
    for (let guard = 0; guard < 30 * 9 && months.length < 8; guard++) {
      const d = step(s);
      days++;
      if (!s.slots.some((sl) => sl.running)) stopped++;
      if (!d.report) continue;
      const r: Report = d.report;
      months.push({ rev: r.revenue, ratio: r.revenue / Math.max(1, prev), stopped, days });
      prev = r.revenue;
      stopped = 0;
      days = 0;
      act();
    }
    expect(months.length).toBe(8);
    // 工房がまる 1 か月止まった月は無い
    expect(months.filter((m) => m.stopped >= m.days).length).toBe(0);
    // 売上が前の月の 85% を下回った月は無い
    expect(months.filter((m) => m.ratio < 0.85).map((m) => Math.round(m.ratio * 100))).toEqual([]);
    // 8 か月で売上は伸びている
    expect(months[7].rev).toBeGreaterThan(months[0].rev);
  });
});

describe('月に 1 回の発掘を、案内の手に入れる（所見 W5Q1-04）', () => {
  /** 見習い明け・発掘との出会いが済んだ会社（月が進んでいる） */
  function met(): P1State {
    const s = fresh(1);
    s.flags.digMeet = 'done';
    s.monthPause = false;
    if (s.dig) delete s.dig.last;
    // 出会いで、最初の荒れ地の発掘許可が下りている
    s.dig!.sites[0].permit = true;
    planReset();
    return s;
  }
  it('月が進んでいるあいだ・今月まだ掘っていない：先頭が「◯◯を掘る」（今月の発掘）。掘ったら出ない・次の月にまた出る', () => {
    const s = met();
    expect(digDue(s)).toBe(true);
    const m = head(s)!;
    expect(m.id).toBe('dig');
    expect(m.why).toContain('今月の発掘がまだです');
    expect(m.go).toMatchObject({ k: 'site' });
    expect(m.free).toBe(true);
    // 今月掘った
    s.dig!.last = s.day;
    planReset();
    expect(digDue(s)).toBe(false);
    expect(head(s)?.id).not.toBe('dig');
    // 次の月（30 日あと）
    s.day += 30;
    planReset();
    expect(digDue(s)).toBe(true);
  });
  it('掘れる荒れ地が無いときは、発表への手（次の荒れ地の発掘許可）が、その月の発掘の手になる', () => {
    const s = met();
    for (const x of s.dig!.sites) x.permit = false;
    planReset();
    const m = head(s)!;
    expect(m.id).toBe('permit');
    expect(m.why).toContain('今月の発掘がまだです');
  });
  it('計画中（月末ポーズ）は出さない（掘り始めると月が始まる）。出会いの前・発掘中・手引きのあいだも出さない', () => {
    const s = met();
    s.monthPause = true;
    planReset();
    expect(digDue(s)).toBe(false);
    expect(planMoves(s, 8).map((x) => x.id)).not.toContain('dig');
    s.monthPause = false;
    s.flags.digMeet = undefined;
    expect(digDue(s)).toBe(false);
    s.flags.digMeet = 'tap';
    expect(digDue(s)).toBe(false);
    s.flags.digMeet = 'done';
    s.tut = 3;
    expect(digDue(s)).toBe(false);
  });
  it('月が進んでいるあいだは、今月の発掘が止まりを直す手より先（閉まったお店が毎月 1 つ残る人は、32 か月たっても「掘る」が先頭に来なかった）', () => {
    const s = met();
    const shop = myShops(s)[0];
    s.shops[shop.uid].staff = null;
    s.shops[shop.uid].part = 0;
    planReset();
    const ids = planMoves(s, 6).map((x) => x.id);
    expect(ids[0]).toBe('dig');
    expect(planMoves(s, 2)[1].src).toBe('stall');
    // 掘ったあとは、止まりを直す手が先頭
    s.dig!.last = s.day;
    planReset();
    expect(planMoves(s, 1)[0].src).toBe('stall');
  });
  it('計画中：掘れる荒れ地が無い月は、掘れるようにする手（次の荒れ地の許可・深い層のパネル）が計画の手の先頭。掘れる月は、計画の手に発掘を入れない', () => {
    const s = met();
    const shop = myShops(s)[0];
    s.shops[shop.uid].staff = null;
    s.shops[shop.uid].part = 0;
    s.monthPause = true;
    planReset();
    // 掘れる荒れ地がある：計画の手は止まりから（「掘る」は月が始まってから）
    expect(planMoves(s, 1)[0].src).toBe('stall');
    // 掘れる荒れ地が無い：次の荒れ地の許可が先頭
    for (const x of s.dig!.sites) x.permit = false;
    planReset();
    const m = planMoves(s, 1)[0];
    expect(m.id).toBe('permit');
    expect(m.why).toContain('今月の発掘がまだです');
  });
  it('お店が作る力に比べて多すぎるときは、次のお店を勧めない（職人のいる作業台 1 つにつき 3 軒まで・最低 2 軒。Common の町だけ）', () => {
    const s = met();
    const one = s.buildings.find((b) => b.owner === 'me' && b.id === 'general_store')!;
    const workers = s.slots.filter((sl) => sl.worker != null).length;
    expect(workers).toBeGreaterThan(0);
    expect(shopsEnough(s)).toBe(false);
    // 職人のいる作業台 × 3 軒まで増やす
    const cap = Math.max(2, workers * 3);
    while (myShops(s).length < cap) {
      const uid = Math.max(...s.buildings.map((b) => b.uid)) + 1;
      s.buildings.push({ ...one, uid, i: one.i, j: one.j });
      s.shops[uid] = { ...s.shops[one.uid], shelves: [...s.shops[one.uid].shelves] };
    }
    expect(shopsEnough(s)).toBe(true);
    planReset();
    expect(planAll(s).map((x) => x.id)).not.toContain('build:general_store');
    // 上のランクの町では、この歯止めは掛けない（輸入品・ほかの町からの品で売り場を埋められる）
    expect(shopsEnough({ ...s, tier: 'U' })).toBe(false);
  });
});

describe('買い付けの弁：たまっているのが一部の商品だけなら、ほかの商品の素材は買う（束 Q）', () => {
  /** 作業台 2 つで、棚に並べている 2 つの商品を作っている会社 */
  function two(): { s: P1State; a: ReturnType<typeof sku>; b: ReturnType<typeof sku> } {
    const s = fresh(1);
    const a = sku('Sensu', 'C');
    const b = sku('Scissors', 'C');
    const w = s.slots[0].worker ?? s.staff[0].hero;
    s.slots = [{ ...s.slots[0], sku: a, worker: w }, { ...s.slots[0], sku: b, worker: w }];
    s.shops[myShops(s)[0].uid].shelves = [a, b];
    return { s, a, b };
  }
  it('liveSkus：たまっていない商品だけを返す。全部たまっている・どれもたまっていない・作っている商品が 1 つ のときは null（今までどおり）', () => {
    const { s, a, b } = two();
    const shelf = new Set([a, b]);
    s.stock = { [a]: 30, [b]: 480 };
    expect([...liveSkus(s, shelf, 400)!]).toEqual([a]);
    s.stock = { [a]: 300, [b]: 480 };
    expect(liveSkus(s, shelf, 400)).toBeNull();
    s.stock = { [a]: 30, [b]: 40 };
    expect(liveSkus(s, shelf, 400)).toBeNull();
    // 棚に並べていない商品は数えない（作っている商品が 1 つの扱い）
    s.stock = { [a]: 30, [b]: 480 };
    expect(liveSkus(s, new Set([b]), 400)).toBeNull();
    // 人のいない作業台の商品も数えない
    s.slots[0].worker = null;
    expect(liveSkus(s, shelf, 400)).toBeNull();
  });
  it('fullUse の only：その商品の作業台が使う素材だけ（たまっている商品のぶんは入らない）', () => {
    const { s, a, b } = two();
    const all = fullUse(s);
    const onlyA = fullUse(s, false, new Set([a]));
    const onlyB = fullUse(s, false, new Set([b]));
    const mats = new Set([...Object.keys(onlyA), ...Object.keys(onlyB)]);
    expect(mats.size).toBeGreaterThan(0);
    for (const m of mats) expect((onlyA as Record<string, number>)[m] ?? 0).toBeLessThanOrEqual((all as Record<string, number>)[m] ?? 0);
    expect(Object.keys(onlyA).sort()).not.toEqual(Object.keys(onlyB).sort());
  });
});

describe('打ち手の層：主力を黙って止めない（所見 R3-03）', () => {
  /** R3 の保存の写し（1 月の締めに「自分で改善する」を押したあと）を、押す前の状態に戻す */
  function before(): P1State {
    const raw = JSON.parse(readFileSync(new URL('./fixtures/save-r3-month1-end.json', import.meta.url), 'utf8')) as Record<string, string>;
    const s = deserializeP1(raw['mycryptoisland.p1.v2'])!;
    expect(s).toBeTruthy();
    // 写しには、黙って入った予約（作業台 1：センス → 鋏）と、増えた棚が入っている
    expect(s.deleg?.pend).toEqual({ 0: 'Scissors:C' });
    const shop = myShops(s)[0];
    expect(s.shops[shop.uid].shelves).toEqual(['Sensu:C', null]);
    delete s.deleg!.pend[0];
    s.shops[shop.uid].shelves = ['Sensu:C'];
    shop.inv = { ...shop.inv, shelves: 0 };
    s.money += 3000;
    s.tut = 99;
    planReset();
    return s;
  }
  it('いちばんの案は「棚を足して鋏」。ただ 1 台の作業台（センス）は替えず、作業台を足して作る', () => {
    const s = before();
    const m = head(s)!;
    expect(m.id).toBe('stock:Scissors');
    expect(m.plan).toBeTruthy();
    // 作業台 1（センスをただ 1 台で作っている）を替える手は入っていない
    expect(m.plan!.steps.some((st) => st.k === 'make' && st.slot === 0)).toBe(false);
    expect(m.plan!.steps.map((st) => st.k)).toEqual(expect.arrayContaining(['shelf', 'bench', 'make']));
    expect(m.stops ?? null).toBeNull();
    // 変わることは全部、実行の前に並ぶ（棚・作業台・人・作る物）。費用はキーの字に入る
    const lines = moveChanges(s, m).map((x) => x.text).join('\n');
    expect(lines).toContain('棚を 2 段');
    expect(lines).toContain('作業台 2 を足す');
    expect(lines).toContain('糸切り鋏');
    expect(m.cost.money).toBeGreaterThanOrEqual(3000 + 5000);
    expect(costText(m)).toMatch(/G$/);
    // 作業台を替える道は、別の案として並ぶ（止まる商品を赤で言う）
    const alt = m.alts?.[0];
    expect(alt?.stops).toBe('Sensu:C');
    expect(moveChanges(s, alt!).filter((x) => x.warn).map((x) => x.text).join('\n')).toContain('作らなくなる');
  });
  it('実行しても、黙って入る予約は無い。知らせは実際に起きたことの文', () => {
    const s = before();
    const m = head(s)!;
    const money = s.money;
    const r = runMove(s, m);
    expect(r.ok).toBe(true);
    expect(Object.keys(s.deleg?.pend ?? {})).toEqual([]);
    expect(s.slots[0].sku).toBe('Sensu:C');
    expect(benchSku(s, 1)).toBe('Scissors:C');
    expect(s.slots[1].worker).not.toBeNull();
    expect(money - s.money).toBeGreaterThanOrEqual(m.cost.money);
    // 棚が増えた・作業台を足した・だれが何を作るか
    expect(r.did.join(' / ')).toContain('棚を 2 段');
    expect(r.did.join(' / ')).toContain('作業台 2');
    // 先月の一手として覚える
    expect(s.flags.planLog?.[0].id).toBe('stock:Scissors');
  });
  it('makerFor：同じ商品を 2 台で作っていれば、その 1 台を替える（どの商品も止まらない）', () => {
    const s = before();
    runMove(s, head(s)!);
    // 作業台 2 もセンスにする（同じ商品が 2 台）
    s.slots[1].sku = 'Sensu:C';
    planReset();
    const mk = makerFor(s, sku('Scissors', 'C'));
    expect(mk.k).toBe('dup');
    expect(mk.steps[0]).toMatchObject({ k: 'make', x: 'Scissors:C' });
  });
});

describe('打ち手の層：止まっている所を指す', () => {
  it('見習いのあいだは何も出さない・見習い明けは 3 つまで', () => {
    const s = newP1(1);
    expect(planMoves(s)).toEqual([]);
    const f = fresh();
    expect(planMoves(f).length).toBeGreaterThan(0);
    expect(planMoves(f).length).toBeLessThanOrEqual(3);
    expect(planAll(f).length).toBeGreaterThanOrEqual(planMoves(f).length);
  });
  it('調達係がいなくて手空きの人がいれば「置く」（費用なし・1 押し）。雇うは出さない', () => {
    const s = fresh();
    const buyer = s.staff.find((x) => x.task === 'buy')!;
    assign(s, buyer.hero, null);
    for (const k of Object.keys(s.mats)) s.mats[k as keyof typeof s.mats] = 0;
    s.buyTrip = null;
    for (const sl of s.slots) sl.running = false;
    planReset();
    expect(stallOf(s)).toMatchObject({ stage: 'buy', why: 'none' });
    const m = head(s)!;
    expect(m.id).toBe('assign:buy');
    expect(m.free).toBe(true);
    expect(m.cost).toEqual({ money: 0, rp: 0, monthly: 0 });
    expect(planStage(s)).toBe('buy');
    expect(runMove(s, m).ok).toBe(true);
    expect(s.staff.some((x) => x.task === 'buy')).toBe(true);
  });
  it('手空きの人も雇える候補もいなければ、「雇う」を出さない（行き止まりにしない）', () => {
    const s = fresh();
    const buyer = s.staff.find((x) => x.task === 'buy')!;
    s.staff = s.staff.filter((x) => x !== buyer);
    s.hirePool = [];
    for (const k of Object.keys(s.mats)) s.mats[k as keyof typeof s.mats] = 0;
    s.buyTrip = null;
    for (const sl of s.slots) sl.running = false;
    planReset();
    expect(planAll(s).some((m) => m.id.startsWith('hire:') && !m.block)).toBe(false);
  });
  it('作りすぎ（できた品がたまって買い付けを控えている）の印は「人」ではなく置き場所。押した先はサプライチェーン', () => {
    const s = fresh();
    s.stock['Sensu:C'] = 2000;
    for (const k of Object.keys(s.mats)) s.mats[k as keyof typeof s.mats] = 0;
    s.buyTrip = null;
    for (const sl of s.slots) sl.running = false;
    planReset();
    const st = stallOf(s);
    expect(st?.why === 'backlog' || st?.why === 'full').toBe(true);
    const mk = marksOf(s).find((x) => x.uid === myWorkshop(s)!.uid)!;
    expect(mk.kind).toBe('full');
    expect(mk.go).toEqual({ k: 'screen', id: 'supply' });
    // 月の途中の一瞬の止まりでは、札と案内を替えない（上の帯の札がちらつかない）。まる 3 日続いたら、止まりとして案内する
    expect(stallNow(s)).toBeNull();
    for (let k = 0; k < 3; k++) noteStops(s);
    planReset();
    expect(stallNow(s)?.why).toBe(st?.why);
    // いちばんの案は、運ぶ人を足す手ではない
    expect(planAll(s).some((m) => m.id === 'hire:transport' || m.id === 'assign:transport')).toBe(false);
    expect(head(s)?.src).toBe('stall');
    // 計画中（月末ポーズ）は、いまの止まりをそのまま案内する
    delete s.flags.stops;
    s.monthPause = true;
    planReset();
    expect(stallNow(s)?.why).toBe(st?.why);
  });
  it('棚が空のお店があるあいだは「お店を建てる」を出さない', () => {
    const s = fresh();
    const shop = myShops(s)[0];
    s.shops[shop.uid].shelves = ['Sensu:C', null];
    planReset();
    expect(planAll(s).some((m) => m.id === 'build:general_store')).toBe(false);
  });
  it('2 つ目からの町は、着いた日から印を出す（最初の町の見習い明けは今までどおり）', () => {
    const s = fresh();
    expect(marksDue(s)).toBe(true);
    const t2 = { ...s, reports: [], sector: 'c2' } as P1State;
    expect(marksDue(t2)).toBe(true);
    const t1 = { ...s, reports: [], sector: 'c1', tut: 3 } as P1State;
    expect(marksDue(t1)).toBe(false);
  });
});

describe('打ち手の層：制覇まで連れていく（発表への手）', () => {
  it('1 位を 2 か月守って発表がまだなら、発表への手が先頭。札の段は goal', () => {
    const s = fresh();
    s.flags.digMeet = 'done';
    grantFirst(s);
    s.topStreak = 2;
    planReset();
    expect(clearWaiting(s)).toBe(true);
    expect(planStage(s)).toBe('goal');
    const m = head(s)!;
    expect(m.src).toBe('goal');
    // 掘れる荒れ地があるあいだは「掘る」（行き先は荒れ地の吹き出し）
    expect(m.id).toBe('dig');
    expect(m.go?.k).toBe('site');
  });
  it('掘れる荒れ地が無くなったら、次の一歩（深い層の許可のパネル・次の荒れ地の許可）を出す', () => {
    const s = fresh();
    s.flags.digMeet = 'done';
    grantFirst(s);
    s.topStreak = 2;
    // 許可のある荒れ地を「いまの許可では掘れない」ことにする（2 層ぶん掘り終えた）
    const d = s.dig!;
    for (const st of d.sites) if (st.permit && st.depth) st.depth = st.depth.map(() => 2);
    s.rp = 0;
    planReset();
    const ms = planAll(s).filter((m) => m.src === 'goal');
    expect(ms.length).toBeGreaterThan(0);
    // 研究ポイントが無いので、払える手（次の荒れ地の許可）が先
    expect(ms[0].id).toBe('permit');
    expect(ms[0].cost.money).toBeGreaterThan(0);
    expect(moveChanges(s, ms[0]).map((x) => x.text).join('')).toContain('発掘許可');
    expect(runMove(s, ms[0]).ok).toBe(true);
    expect(s.dig!.sites.filter((x) => x.permit).length).toBe(2);
  });
});

describe('打ち手の層：先月の一手と結果・効かなかった手を外す・止まっていた日数', () => {
  it('先月の一手 → 結果（売れた数の変わり方）', () => {
    const s = fresh();
    const m = head(s)!;
    const sold0 = s.reports[s.reports.length - 1].flow!.sold;
    expect(runMove(s, m).ok).toBe(true);
    expect(lastMoveResult(s)).toBeNull();
    for (let k = 0; k < 40 && s.reports.length < 2; k++) step(s);
    const r = lastMoveResult(s)!;
    expect(r.title).toBe(m.title);
    expect(r.d).toBe(s.reports[1].flow!.sold - sold0);
  });
  it('同じ手を 2 か月続けて打って、どちらも効かなかったら外す', () => {
    const s = fresh();
    const m = head(s)!;
    // 2 か月続けて同じ手を打ったことにして、売れた数は変わらなかったことにする
    const r0 = s.reports[0];
    s.reports.push({ ...r0, month: 2 }, { ...r0, month: 3 });
    s.flags.planLog = [];
    logMove(s, m);
    s.flags.planLog![0].rep = 2;
    s.flags.planLog!.push({ ...s.flags.planLog![0], rep: 1 });
    s.reports.push({ ...r0, month: 4 });
    planReset();
    expect(staleMoves(s).has(m.id)).toBe(true);
    expect(planAll(s).some((x) => x.id === m.id)).toBe(false);
  });
  it('止まっていた作業台を理由つきで数える（作りすぎ・素材）', () => {
    const s = fresh();
    for (const k of Object.keys(s.mats)) s.mats[k as keyof typeof s.mats] = 0;
    s.buyTrip = null;
    for (const sl of s.slots) sl.running = false;
    s.stock = {};
    delete s.flags.stops;
    for (let k = 0; k < 3; k++) noteStops(s);
    const p = topStop(s, 'now')!;
    expect(p.days).toBe(3);
    expect(p.x).toBe('Sensu:C');
    expect(p.why).toBe('mats');
    expect(stopText(p)).toMatch(/センスの台が 3 日止まった：.+が足りない/);
    // 工房に品がたまっているときは「作りすぎ」と言う（素材の名前だけを言わない）
    s.stock['Sensu:C'] = 2000;
    delete s.flags.stops;
    noteStops(s);
    expect(topStop(s, 'now')!.why).toBe('backlog');
  });
  it('古いセーブ（新しい項目が無い）を読める。書き出して読み直しても同じ手が出る', () => {
    const s = fresh();
    runMove(s, head(s)!);
    const o = JSON.parse(serializeP1(s)) as { flags: Record<string, unknown> };
    delete o.flags.planLog;
    delete o.flags.stops;
    const old = deserializeP1(JSON.stringify(o))!;
    expect(old.flags.planLog).toBeUndefined();
    expect(planMoves(old).length).toBeGreaterThan(0);
    expect(lastMoveResult(old)).toBeNull();
    expect(topStop(old)).toBeNull();
    const back = deserializeP1(serializeP1(s))!;
    expect(back.flags.planLog?.[0].id).toBe(s.flags.planLog?.[0].id);
    expect(planMoves(back).map((m) => m.id)).toEqual(planMoves(s).map((m) => m.id));
  });
});

describe('打ち手の層：置き場所が素材でいっぱい・資金がマイナス（所見 R2-03 の行き止まり）', () => {
  /** R2 の保存の写し：倉庫を建てない人の 12 か月目。置き場所 171 / 120（素材だけ）・作業台 3 台とも止まり・先月の売上 0・資金 −53,259 G */
  const deadlock = (): P1State => {
    const s = deserializeP1(readFileSync(new URL('./fixtures/save-r2-nostore-m12.json', import.meta.url), 'utf8'))!;
    expect(s).toBeTruthy();
    planReset();
    return s;
  };
  it('札は ① 調達（止まっている段）。いちばんの案は、費用なしの「いまある素材を使い切る」', () => {
    const s = deadlock();
    expect(s.money).toBeLessThan(0);
    expect(s.reports[s.reports.length - 1].revenue).toBe(0);
    expect(stallOf(s)).toEqual({ stage: 'buy', why: 'full' });
    // 止まりの記録が無い前の版のセーブでも、先月まる 1 か月作れていなければ「続く止まり」
    expect(s.flags.stops).toBeUndefined();
    expect(stallNow(s)).toEqual({ stage: 'buy', why: 'full' });
    expect(planStage(s)).toBe('buy');
    const m = head(s)!;
    expect(m.id).toMatch(/^useup:/);
    expect(m.src).toBe('stall');
    expect(m.why).toMatch(/置き場所がいっぱい/);
    expect(m.cost).toEqual({ money: 0, rp: 0, monthly: 0 });
    expect(m.block).toBeUndefined();
    expect(runnable(m)).toBe(true);
    expect(costText(m)).toBe('費用なし');
    // 黙っては替えない（1 押しではなく、確かめの 1 枚を通る）。そのあいだ作らない商品を赤で出す
    expect(m.free).toBeFalsy();
    const ch = moveChanges(s, m);
    expect(ch[0].text).toMatch(/作業台 \d で「.+」を \d+ 個作る/);
    expect(ch.some((c) => c.warn && /作りません（作り終えたら戻ります）/.test(c.text))).toBe(true);
    // 倉庫（払えない）は、うしろに理由つきで残る
    const wh = planAll(s).find((x) => x.id === 'build:warehouse')!;
    expect(wh.block).toMatch(/資金があと [\d,]+ G 足りません/);
    expect(planAll(s).indexOf(wh)).toBeGreaterThan(0);
    // 費用の無い手（研究ポイントのパネル・棚の品を替える）は、資金がマイナスでも「資金が足りません」と言わない
    const free = planAll(s).filter((x) => x.cost.money <= 0);
    expect(free.length).toBeGreaterThan(1);
    for (const x of free) expect(x.block ?? '').not.toMatch(/資金/);
    expect(canPay(s, { cost: { money: 0, rp: 0, monthly: 0 } })).toBe(true);
    expect(canPay(s, { cost: { money: 1, rp: 0, monthly: 0 } })).toBe(false);
  });
  it('実行すると流れが戻る：次の締めまでに、作った数・売上が 0 から戻り、置き場所が空く', () => {
    const s = deadlock();
    const used0 = poolUsed(s);
    const m = head(s)!;
    const bench = (m.plan!.steps[0] as { slot: number }).slot;
    const cur = s.slots[bench].sku;
    const r = runMove(s, m);
    expect(r.ok).toBe(true);
    expect(r.did.join('')).toMatch(/素材を使い切り/);
    // 作り終えたら、いまの商品に戻る（黙って作る物を替えたままにしない）
    expect(s.slots[bench].back).toBe(cur);
    let rep: Report | undefined;
    for (let d = 0; d < 31 && !rep; d++) rep = step(s).report ?? undefined;
    expect(rep).toBeTruthy();
    expect(rep!.flow!.made).toBeGreaterThan(0);
    expect(rep!.revenue).toBeGreaterThan(0);
    expect(poolUsed(s)).toBeLessThan(used0);
    expect(s.slots[bench].sku).toBe(cur);
  });
  it('お金が足りなくて流れが止まっているあいだは、人事（バイト）への案内を出し続ける', () => {
    const s = fresh();
    s.money = -100;
    for (const k of Object.keys(s.mats)) s.mats[k as keyof typeof s.mats] = 0;
    s.stock = {};
    s.buyTrip = null;
    for (const sl of s.slots) sl.running = false;
    for (let k = 0; k < 3; k++) noteStops(s);
    planReset();
    expect(stallNow(s)).toEqual({ stage: 'buy', why: 'money' });
    let m = head(s)!;
    expect(m.id).toBe('cash');
    expect(m.go).toEqual({ k: 'screen', id: 'staff' });
    expect(m.title).toMatch(/だれかに他店でバイト/);
    // もう 1 人バイトに出ていても、止まっているあいだは案内を続ける
    s.staff.find((x) => x.task === 'transport')!.task = 'side';
    planReset();
    expect(stallNow(s)).toEqual({ stage: 'buy', why: 'money' });
    m = head(s)!;
    expect(m.id).toBe('cash');
    expect(m.title).toMatch(/もう 1 人/);
  });
  it('資金が少ない：手空きの人がいれば、他店でバイトをしてもらう（費用なし・1 押し。実行すると持ち場が変わる）', () => {
    const s = fresh();
    const buyer = s.staff.find((x) => x.task === 'buy')!;
    assign(s, buyer.hero, null);
    s.money = 100;
    planReset();
    expect(cashLow(s)).toBe(true);
    const m = planAll(s).find((x) => x.id === 'cash')!;
    expect(m).toBeTruthy();
    expect(m.free).toBe(true);
    expect(m.cost).toEqual({ money: 0, rp: 0, monthly: 0 });
    expect(planAll(s).filter((x) => !x.block)[0].id === 'cash' || planAll(s)[0].id === 'cash').toBe(true);
    const r = runMove(s, m);
    expect(r.ok).toBe(true);
    expect(s.staff.find((x) => x.hero === buyer.hero)!.task).toBe('side');
    expect(r.did.length).toBeGreaterThan(0);
  });
});

describe('打ち手の層：月次報告の一言・棒の単位・棚の知らせ・調達の量', () => {
  it('買った素材の数を「その素材で作れる商品の数」に直す（調達の棒だけ単位が違わない）', () => {
    const s = fresh();
    // センス：木材 6 個で 80 個（1 ロット）
    expect(s.slots[0].sku).toBe('Sensu:C');
    expect(boughtAsGoods(s, 60)).toBe(800);
    s.slots[0].sku = null;
    expect(boughtAsGoods(s, 60)).toBe(60);
  });
  it('空いた棚に、これから並ぶ商品（作業台の予約は「次のロットから」）', () => {
    const s = fresh();
    const shop = myShops(s)[0];
    expect(shelfComing(s, shop.uid)).toEqual([]);
    s.shops[shop.uid].shelves = ['Sensu:C', null];
    (s.deleg ??= newDeleg()).pend[0] = 'Scissors:C';
    expect(shelfComing(s, shop.uid)).toEqual([{ x: 'Scissors:C', bench: 0, later: true }]);
    // 予約ではなく、もう作っている商品は later でない
    delete s.deleg.pend[0];
    s.slots[0].sku = 'Scissors:C';
    expect(shelfComing(s, shop.uid)).toEqual([{ x: 'Scissors:C', bench: 0, later: false }]);
  });
  it('下がった月に理由の 1 行（止まっていた日数）と、そこへ行く先。先月の一手 → 結果', () => {
    const s = fresh();
    const r0 = s.reports[0];
    expect(monthNote(s, r0)).toEqual({});
    // 2 か月目：売上が落ち、センスの台が 12 日止まっていた（素材が足りない）
    const r1: Report = { ...r0, month: (r0.month ?? 1) + 1, revenue: Math.round(r0.revenue * 0.6), flow: { ...r0.flow!, sold: Math.round(r0.flow!.sold * 0.6) } };
    s.reports.push(r1);
    for (const k of Object.keys(s.mats)) s.mats[k as keyof typeof s.mats] = 0;
    s.stock = {};
    s.buyTrip = null;
    for (const sl of s.slots) sl.running = false;
    delete s.flags.stops;
    s.reports.pop();
    for (let k = 0; k < 12; k++) noteStops(s);
    s.reports.push(r1);
    noteStops(s);
    const note = monthNote(s, r1);
    expect(note.why?.text).toMatch(/センスの台が 12 日止まった/);
    expect(note.why?.go).toEqual({ k: 'screen', id: 'buy' });
    // いちばん新しい報告でなければ出さない
    expect(monthNote(s, r0)).toEqual({});
    // 先月の一手
    s.flags.planLog = [{ id: 'skill:host', title: 'パネル「接客の研修」を開放する', at: s.sector ?? 'c1', units: 50, rep: 1, sold: r0.flow!.sold }];
    const last = monthNote(s, r1).last!;
    expect(last.text).toMatch(/先月の一手「パネル「接客の研修」を開放する」→ 売れた数 −\d+ 個（見込み \+50・効きませんでした）/);
    expect(last.tone).toBe('bad');
  });
  it('提案書の Plan からの手（建物の吹き出し・地図の印の指示）：費用が入り、止まる商品は赤で出る', () => {
    const s = fresh();
    const plan = planOf(s, [{ k: 'skill', id: 'host' }]);
    const m = moveOfPlan(s, plan, { id: 'x:host', title: 'パネルを開放する', why: 'ためし' });
    expect(m.cost.money).toBeGreaterThan(0);
    expect(costText(m)).toMatch(/G$/);
    expect(runnable(m)).toBe(s.money >= m.cost.money);
    // ただ 1 台の作業台を替える Plan：止まる商品（drop）を「作らなくなります」と書く
    const swap = moveOfPlan(s, { ...plan, steps: [{ k: 'make', slot: 0, x: 'Scissors:C' }], acts: [], drop: 'Sensu:C' }, { id: 'x:swap', title: '替える', why: 'ためし' });
    expect(swap.stops).toBe('Sensu:C');
    expect(swap.trade.join('')).toMatch(/「センス」は作らなくなります/);
    expect(moveChanges(s, swap).filter((c) => c.warn).length).toBeGreaterThan(0);
  });
  it('作りすぎ：調達の月の量を、売れる数に合わせる（費用なし。実行すると量が変わり、知らせは起きたことの文）', () => {
    const s = fresh();
    s.stock['Sensu:C'] = 2000;
    for (const k of Object.keys(s.mats)) s.mats[k as keyof typeof s.mats] = 0;
    s.buyTrip = null;
    for (const sl of s.slots) sl.running = false;
    for (let k = 0; k < 3; k++) noteStops(s);
    planReset();
    const m = planAll(s).find((x) => x.id === 'proc:match');
    expect(m).toBeTruthy();
    expect(m!.cost).toEqual({ money: 0, rp: 0, monthly: 0 });
    expect(runnable(m!)).toBe(true);
    const mat = procMats(s)[0].m;
    const q0 = procQty(s, mat);
    expect(m!.proc![mat]).toBeLessThan(q0);
    expect(moveChanges(s, m!)[0].text).toMatch(/の月の量：\d+ 個 → \d+ 個/);
    const r = runMove(s, m!);
    expect(r.ok).toBe(true);
    expect(r.did[0]).toMatch(/調達の月の量を、売れる数に合わせました/);
    expect(procQty(s, mat)).toBe(m!.proc![mat]);
  });
});

describe('打ち手の層：建てたお店を開ける・売る棚を増やす・運ぶ力（月 1 手でも伸びが止まらない）', () => {
  /** 見習い明けから、毎月「いちばんの案」だけを実行して n か月（月の頭に 1 手）。打った手の id を返す */
  function play(s: P1State, n: number, until?: (id: string) => boolean): string[] {
    const ids: string[] = [];
    for (let m = 0; m < n; m++) {
      const mv = head(s);
      const fx = fixOf(s);
      if (mv && fx?.run && s.money >= fx.cost && (s.rp ?? 0) >= fx.rp) {
        if (until?.(mv.id)) return ids;
        fx.run();
        ids.push(mv.id);
      }
      for (let k = 0; k < 40; k++) if (step(s).report) break;
      planReset();
    }
    return ids;
  }
  it('お店を建てたあと、売り場に人がいなければ「人を置く」が先頭（閉まったお店を残さない）', () => {
    const s = fresh(1, false);
    const done = play(s, 6, (id) => id === 'hire:shop' || id === 'assign:shop' || id.startsWith('part:'));
    expect(done).toContain('build:general_store');
    const closed = myShops(s).filter((b) => b.left <= 0 && s.shops[b.uid].staff == null && s.shops[b.uid].part <= 0);
    expect(closed.length).toBe(1);
    const m = head(s)!;
    expect(m.src).toBe('stall');
    expect(m.why).toMatch(/売り場に人がいません（お店が閉まっています）/);
    expect(['hire:shop', 'assign:shop', `part:${closed[0].uid}`]).toContain(m.id);
    // 閉まったお店があるあいだ、次のお店は「いちばんの案」にしない
    expect(m.id).not.toBe('build:general_store');
    // 束 Q（W3H の 2 回目）：「店員を雇う」は人材登用を開く手（販売に向いている人が先頭）。画面で「雇う」を押すと、その日に店員に付く（hireClerk）
    if (m.id === 'hire:shop') {
      expect(m.go).toEqual({ k: 'screen', id: 'hire', task: 'shop' });
      const c = [...s.hirePool].sort((a, b) => aptitude(heroStats(b), 'shop') - aptitude(heroStats(a), 'shop'))[0];
      expect(hire(s, c)).toBeNull();
      expect(hireClerk(s, c)).toBe(closed[0].uid);
    } else expect(runMove(s, m).ok).toBe(true);
    const sh = s.shops[closed[0].uid];
    expect(sh.staff != null || sh.part > 0).toBe(true);
  });
  it('工事中のお店があるあいだは、次のお店を建てる手を出さない（建てた直後に同じ「2 軒目のお店を建てる」が出つづけない。所見 W5Q1-01）', () => {
    const s = fresh(1);
    const ids = () => {
      planReset();
      return planMoves(s, 8).map((m) => m.id);
    };
    expect(ids()).toContain('build:general_store');
    expect(shopInWork(s)).toBe(false);
    // 2 軒目を建て始めた（工事中）
    const mine = myShops(s)[0];
    s.buildings.push({ ...mine, uid: s.nextUid++, i: mine.i + 1, left: 5 });
    expect(shopInWork(s)).toBe(true);
    expect(ids()).not.toContain('build:general_store');
    // 完成したら、また出せる（閉まっているお店に人を置く手が先）
    s.buildings[s.buildings.length - 1].left = 0;
    expect(shopInWork(s)).toBe(false);
  });
  it('2 軒目のお店にも、棚を足して、もう作っている商品を並べる手が出る。実行すると、題のとおりの商品が並ぶ', () => {
    const s = fresh(1, false);
    play(s, 8, (id) => /^stock:.+@\d+$/.test(id));
    const m = head(s)!;
    expect(m.id).toMatch(/^stock:.+@\d+$/);
    const uid = Number(m.id.split('@')[1]);
    const x = m.plan!.goods![0];
    expect(m.title).toContain('棚を 1 段足して');
    expect(m.cost.money).toBeGreaterThan(0);
    expect(m.free).toBeFalsy();
    // もう作っている商品（作業台は増やさない・替えない）
    expect(s.slots.some((sl) => sl.sku === x && sl.worker != null)).toBe(true);
    expect(m.plan!.steps.map((st) => st.k)).toEqual(['shelf']);
    expect(s.shops[uid].shelves).not.toContain(x);
    const n0 = s.shops[uid].shelves.length;
    const r = runMove(s, m);
    expect(r.ok).toBe(true);
    expect(r.did.join('')).toMatch(/の棚を \d 段に/);
    expect(s.shops[uid].shelves.length).toBe(n0 + 1);
    // 題で言った商品が、その棚に並ぶ（棚は製造に合わせて並ぶ。遅くとも次の日）
    step(s);
    expect(s.shops[uid].shelves).toContain(x);
  });
  it('宣伝（期間が終わると効き目も終わる手）は、続く手のうしろ', () => {
    const s = fresh(1, false);
    play(s, 6);
    const now = planAll(s).filter((m) => m.stage === 'sell' && m.src === 'jam' && !m.block && !m.thin);
    const ad = now.findIndex((m) => m.id.startsWith('ad:'));
    if (ad >= 0) expect(now.slice(ad).every((m) => m.id.startsWith('ad:'))).toBe(true);
    // 宣伝より見込みの数が小さくても、続く手が先
    const durable = now.filter((m) => !m.id.startsWith('ad:'));
    if (ad >= 0 && durable.length) expect(now.indexOf(durable[durable.length - 1])).toBeLessThan(ad);
  });
  it('調達の月の量は、在庫の月数で増減する（主力は 1 倍より下げない・3 か月ぶん以上ある商品のぶんは買わない）', () => {
    const s = fresh();
    // センス（木材 6 個で 80 個）は、よろず屋の主力。糸切り鋏（鉄 5 個で 80 個）は主力でない商品として見る
    expect(s.shops[myShops(s)[0].uid].shelves[0]).toBe('Sensu:C');
    const row = (x: string, all: number): GoodsBal => ({ x: x as GoodsBal['x'], make: 800, sell: 100, at: 0, all, benches: [0], shelved: true });
    // 主力：0.5 か月ぶん → 1.5 倍（150 個ぶん＝1.875 ロット）／2.5 か月ぶん → 1 倍より下げない／5 か月ぶん → それでも 1 倍
    expect(procNeed(s, [row('Sensu:C', 50)]).wood).toBe(Math.ceil(1.875 * 6));
    expect(procNeed(s, [row('Sensu:C', 250)]).wood).toBe(Math.ceil(1.25 * 6));
    expect(procNeed(s, [row('Sensu:C', 500)]).wood).toBe(Math.ceil(1.25 * 6));
    // 主力でない商品：0.5 か月 → 1.5 倍／1.5 か月 → 1 倍／2.5 か月 → 0.5 倍（最低 1 ロット）／3.5 か月 → 買わない（0 個）
    expect(procNeed(s, [row('Scissors:C', 50)]).iron).toBe(Math.ceil(1.875 * 5));
    expect(procNeed(s, [row('Scissors:C', 150)]).iron).toBe(Math.ceil(1.25 * 5));
    expect(procNeed(s, [row('Scissors:C', 250)]).iron).toBe(5);
    expect(procNeed(s, [row('Scissors:C', 350)]).iron).toBe(0);
    // 作業台の無い商品は数えない
    expect(procNeed(s, [{ ...row('Scissors:C', 50), benches: [] }])).toEqual({});
  });
  it('手で決めた調達の量が、いま要る量より少なくなったら「合わせ直す」が出る（お店や商品を増やしたあと）', () => {
    const s = fresh();
    expect(planAll(s).some((m) => m.id === 'proc:match')).toBe(false);
    const mat = procMats(s)[0].m;
    setProcQty(s, mat, 1);
    planReset();
    // 束 Q（W3G）：合わせ直しの鍵は 'proc:rematch'（「合わせる」の記録で外されないように）
    const m = planAll(s).find((x) => x.id === 'proc:rematch')!;
    expect(m).toBeTruthy();
    expect(m.title).toMatch(/合わせ直す/);
    expect(m.cost).toEqual({ money: 0, rp: 0, monthly: 0 });
    expect(m.proc![mat]).toBeGreaterThan(1);
    expect(runMove(s, m).ok).toBe(true);
    expect(procQty(s, mat)).toBe(m.proc![mat]);
    planReset();
    expect(planAll(s).some((x) => x.id === 'proc:match' || x.id === 'proc:rematch')).toBe(false);
  });
  it('工房に品がたまっているのに棚がからのお店があるときは、運ぶ力が細い（③ 物流）。お店に品があれば、運ぶ人を足す手は出さない', () => {
    const s = fresh();
    const shop = myShops(s)[0];
    const sh = s.shops[shop.uid];
    expect(dryShop(s)).toBe(false);
    // お店に品がある・工房にも品がたまっている：売る力の話（運ぶ人を足しても、たまる数が増えるだけ。所見 R2-14）
    s.stock['Sensu:C'] = 2000;
    for (const k of Object.keys(s.mats)) s.mats[k as keyof typeof s.mats] = 0;
    s.buyTrip = null;
    for (const sl of s.slots) sl.running = false;
    for (let k = 0; k < 3; k++) noteStops(s);
    planReset();
    expect(realJam(s)).not.toBe('haul');
    expect(planAll(s).some((m) => m.src === 'stall' && m.stage === 'haul')).toBe(false);
    // 棚も裏もから：品はあるのに届いていない
    sh.shelf = {};
    sh.storage = {};
    s.trips = [];
    planReset();
    expect(dryShop(s)).toBe(true);
    // 地図の印（品が無いお店）の行き先は、直せる画面（サプライチェーン）。お店の画面を開くだけにしない
    expect(marksOf(s).find((x) => x.uid === shop.uid && x.kind === 'sell')?.go).toEqual({ k: 'screen', id: 'supply' });
    expect(realJam(s)).toBe('haul');
    expect(planStage(s)).toBe('haul');
    // 運ぶ力の手が、止まりの手として出る（売る手より先）。費用の無い手（調達の量を合わせる）が先頭に来ることはある
    const all = planAll(s);
    const haul = all.find((m) => m.src === 'stall' && m.stage === 'haul')!;
    expect(haul).toBeTruthy();
    expect(haul.why).toMatch(/棚がからのお店があります（運ぶのが追いついていません）/);
    const sell = all.findIndex((m) => m.src === 'stall' && m.stage === 'sell' && !!m.block === !!haul.block && !!m.thin === !!haul.thin);
    if (sell >= 0) expect(all.indexOf(haul)).toBeLessThan(sell);
  });
});

describe('案内の文の誤り（所見 R1 の付録）', () => {
  it('提案カードの「原因」は、見せている「対応」に合わせて書く（原因は発掘・対応はチラシ配り、にならない）', () => {
    const s = fresh();
    s.cards = newCards();
    const hero = s.staff[0].hero;
    // 見込みのいちばん大きい選択肢は発掘（issue.what = permit）だが、見せている選択肢は宣伝
    const c: Card = { id: 1, src: 'idle', kind: 'idle', hero, q: 0.95, dept: 'marketing', mk: 0, sector: s.sector ?? 'c1', day: s.day, issue: { k: 'idle', what: 'permit' }, pop: false, choices: [
      { act: { k: 'do', a: { k: 'ad', id: 'flyer' } }, est: 5000, unit: 'ad', cost: 1500, kind: 'ad', rec: true },
      { act: { k: 'skip' }, cost: 0 },
    ] };
    const core = coreOfCard(s, c, 0)!;
    expect(core).toBeTruthy();
    expect(core.cause.what).toMatch(/宣伝/);
    expect(core.cause.what).not.toMatch(/発掘|出土品/);
    // 発掘の選択肢を見せているときは、発掘の原因のまま
    const d: Card = { ...c, choices: [{ act: { k: 'do', a: { k: 'permit', site: 1 } }, est: 3, unit: 'finds', cost: 2000, kind: 'permit', rec: true }, { act: { k: 'skip' }, cost: 0 }] };
    const core2 = coreOfCard(s, d, 0);
    if (core2) expect(core2.cause.what).toMatch(/発掘/);
  });
  it('人材登用：その人の得意な仕事の行と、「候補のなかで調達がいちばん得意」の札で、言い方がぶつからない', () => {
    const ST = readFileSync(new URL('../src/island/uix/screens/staff.ts', import.meta.url), 'utf8');
    // 束 R（R4）：札の字はやめて、おすすめの人の行を光らせる（is-hot）。言い方がぶつかる「いちばん向いている」も出さない
    expect(ST).toContain("cls: `uxh-cand${rec ? ' is-rec is-hot' : ''}`");
    expect(ST).not.toContain("t('いちばん向いている', 'Best at')");
    const TUT = readFileSync(new URL('../src/island/p1/tut.ts', import.meta.url), 'utf8');
    expect(TUT).toContain('[[調達]]のいちばん得意な人');
  });
});

describe('束 Q（W3G）：調達の段・アンコモン以上の町の手（押して実行できる）', () => {
  /** 作業台 1 で、ルートの無い布の要る商品を作っている会社（布は手元に無い） */
  function noCloth(money: number): P1State {
    const s = fresh(1);
    s.slots[0].sku = sku('Ribbon', 'C');
    s.mats.cloth = 0;
    s.money = money;
    s.rp = money > 0 ? 500 : 0;
    planReset();
    return s;
  }
  it('ルートの無い素材で止まる作業台がある：「布のルートを開く」（パネル）を出し、押すとその日から布を買える', () => {
    const s = noCloth(500000);
    expect(s.routes.includes('cloth')).toBe(false);
    const m = planAll(s).find((x) => x.id === 'route:cloth');
    expect(m, planAll(s).map((x) => x.id).join(',')).toBeTruthy();
    expect(m!.title).toContain('布のルートを開く');
    expect(runnable(m!)).toBe(true);
    expect(moveChanges(s, m!).map((c) => c.text).join('／')).toContain('布のルート');
    expect(runMove(s, m!).ok).toBe(true);
    expect(s.routes.includes('cloth')).toBe(true);
    planReset();
    expect(planAll(s).some((x) => x.id === 'route:cloth')).toBe(false);
  });
  it('パネルを取るお金が無い：手空きの人にルートを開拓してもらう（費用なし・1 押し）', () => {
    const s = noCloth(0);
    const st = s.staff.find((x) => x.task !== 'craft')!;
    assign(s, st.hero, null);
    planReset();
    const m = planAll(s).find((x) => x.id === 'route:cloth');
    expect(m, planAll(s).map((x) => x.id).join(',')).toBeTruthy();
    expect(m!.free).toBe(true);
    expect(m!.title).toContain('開拓');
    expect(moveChanges(s, m!).map((c) => c.text).join('／')).toContain('開拓');
    expect(runMove(s, m!).ok).toBe(true);
    expect(s.staff.find((x) => x.hero === st.hero)?.task).toBe('explore');
  });
  it('前は「調達を見直す」（画面を開くだけ）だった止まり（route）でも、押して実行できる手が先に出る', () => {
    const s = noCloth(500000);
    s.slots.forEach((sl) => (sl.sku = sku('Ribbon', 'C')));
    planReset();
    const ms = planAll(s);
    const i = ms.findIndex((x) => x.id === 'route:cloth');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(ms.findIndex((x) => x.id === 'buy:route')).toBe(-1);
  });
  /** アンコモンの町の会社（作業台 1 の職人は、アンコモンを作れる適性） */
  function uTown(): P1State {
    const s = fresh(1);
    s.tier = 'U';
    s.money = 500000;
    s.rp = 500;
    const w = s.staff.find((x) => x.hero === s.slots[0].worker)!;
    w.stats = { ...w.stats, phy: 60, int: 60, agi: 60 };
    s.slots[0].sku = sku('Lantern', 'C');
    s.routes.push('gem');
    planReset();
    return s;
  }
  it('アンコモンの町：開発がまだなら「◯◯のアンコモンを開発する」（魔法の釜ごと）。押すと開発が始まり、次の開発は済むまで出さない', () => {
    const s = uTown();
    const x = benchSku(s, 0)!;
    const key = x.split(':')[0];
    const m = planAll(s).find((y) => y.id === `dev:${key}`);
    expect(m, planAll(s).map((y) => y.id).join(',')).toBeTruthy();
    expect(moveChanges(s, m!).some((c) => c.text.includes('開発'))).toBe(true);
    expect(runMove(s, m!).ok).toBe(true);
    expect(s.skills.includes('pot')).toBe(true);
    expect(s.lab?.key).toBe(key);
    planReset();
    expect(planAll(s).some((y) => y.id.startsWith('dev:'))).toBe(false);
  });
  it('開発が済んだ：作業台の作る物をアンコモンに替える手（費用なし）', () => {
    const s = uTown();
    const key = benchSku(s, 0)!.split(':')[0];
    s.skills.push('pot');
    s.dev.push(key);
    planReset();
    const m = planAll(s).find((y) => y.id === `upgrade:${key}`);
    expect(m, planAll(s).map((y) => y.id).join(',')).toBeTruthy();
    expect(runMove(s, m!).ok).toBe(true);
    expect(benchSku(s, 0)).toBe(sku(key, 'U'));
  });
  it('コモンの町では、開発の手を出さない', () => {
    const s = fresh(1);
    s.money = 500000;
    planReset();
    expect(planAll(s).some((y) => y.id.startsWith('dev:') || y.id.startsWith('upgrade:') || y.id.startsWith('line:'))).toBe(false);
  });
});

describe('束 Q（W3G）：調達を手で絞っているとき、棒と「詰まり」の言い方をそろえる', () => {
  it('手で決めた量で絞った ① 調達は「絞り中」（buyCut）。詰まりの判定は別の段・月次報告の流れの窓に「絞り中」の 1 文', async () => {
    const { buyCut, jamOf, stageCaps: caps } = await import('../src/island/p1/model');
    const { monthSum } = await import('../src/island/p1/monthsum');
    const s = fresh();
    for (const o of procMats(s)) setProcQty(s, o.m, 1);
    planReset();
    const c = caps(s);
    expect(buyCut(c)).toBe(true);
    expect(jamOf(s)).not.toBe('buy');
    const r = { ...s.reports[s.reports.length - 1], flow: { bought: 0, made: 50, hauled: 50, sold: 50 }, bottleneck: jamOf(s) } as Report;
    s.reports[s.reports.length - 1] = r;
    const m = monthSum(s, r, null, jamOf(s));
    expect(m.flowWhy).toContain('絞り中');
    // 自動の量に戻せば、印は出ない。棒の ① 調達がいちばん短いままなら「手元の素材を使ったから」の 1 行
    for (const o of procMats(s)) setProcQty(s, o.m, null as unknown as number);
    expect(buyCut(caps(s))).toBe(false);
    const m2 = monthSum(s, r, null, jamOf(s));
    expect(m2.flowWhy).toContain('手元の素材');
    // 詰まりの段の棒がいちばん短ければ、1 行は出ない
    const r3 = { ...r, flow: { bought: 999, made: 1, hauled: 999, sold: 999 }, bottleneck: 'craft' } as Report;
    expect(monthSum(s, r3, null, 'craft').flowWhy).toBeNull();
  });
});
