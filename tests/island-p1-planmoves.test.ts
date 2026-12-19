/**
 * 束 Q（W1A）：打ち手の層（src/island/p1/planmoves.ts）。
 * 「案内がうそを言わない・黙ってお金を使わない・止まっている所を指す・制覇まで連れていく」の決まりを、DOM なしで確かめる。
 * - 見習い明けから、毎月「いちばんの案」だけを実行して 8 か月：工房がまる 1 か月止まった月 0・売上が前の月の 85% を下回る月 0（シード 3 つ）
 * - 所見 R3-03 の再現（tests/fixtures/save-r3-month1-end.json）：ただ 1 台の作業台を黙って替える予約が入らない
 * - 止まり → 手空きの人を置く／雇える人が尽きたら「雇う」を出さない／作りすぎの印は「人」ではない／1 位を 2 か月守ったら発表への手が先頭 ほか
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sku } from '../src/island/p1/data';
import { assign, clearWaiting, deserializeP1, grantFirst, myShops, myWorkshop, newP1, serializeP1, stallOf, step, type P1State, type Report } from '../src/island/p1/model';
import { marksDue, marksOf } from '../src/island/p1/mapmarks';
import { benchSku, costText, lastMoveResult, logMove, makerFor, moveChanges, noteStops, planAll, planMoves, planReset, planStage, runMove, staleMoves, stopText, topStop, type Move } from '../src/island/p1/planmoves';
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
    // いちばんの案は、運ぶ人を足す手ではない
    expect(planAll(s).some((m) => m.id === 'hire:transport' || m.id === 'assign:transport')).toBe(false);
    expect(head(s)?.src).toBe('stall');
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
