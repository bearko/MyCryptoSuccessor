// 束 Q（W2A）：最初の 30 分の作り直し（手引きの並び・版の移し替え・序章・次の一手・おかえり・文の長さ）
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assign, build, deserializeP1, myShops, myWorkshop, newP1, serializeP1, step, tutSpot, type P1State } from '../src/island/p1/model';
import { firstOrder, firstShop, FIRST_SKU, LEARN_TALK, TRY_RP, TUT, TUT_DONE, TUT_END, TUT_VERSION, tutFix } from '../src/island/p1/tut';
import { TUT_STEPS } from '../src/island/platform';
import { isNewStart, prologueStage, PRO_WAIT_MS } from '../src/island/p1/prologue';
import { PRO } from '../src/island/p1/scenes-pro';
import { AWAY_MS, goalItems, hasBuyer, learnDue, learnItems, learnOn, learnPart, matsLow, nextStep, welcomeText } from '../src/island/p1/nextstep';
import { TALK_MAX, talkLen, TOUR } from '../src/island/p1/mine';
import { finishNow } from '../src/island/p1/model';
import type { Move } from '../src/island/p1/planmoves';
import { planReset } from '../src/island/p1/planmoves';
import { ensureCapital } from '../src/island/p1/capital';

/** 手引きの会話の文：1 枚 60 字まで・文は 2 つまで（5 字までの合いの手は数えない） */
const sentences = (x: string) => x.replace(/\[\[|\]\]/g, '').split(/[。！？!?]+/).map((y) => y.trim()).filter((y) => [...y.replace(/[\s…―—「」（）]/g, '')].length > 5);

/** 新しい手引きのとおりに、初売上の手前まで（工房 → 任せる → 作る → 素材 → お店 → 店番 → 運ぶ） */
function playTo(s: P1State, stop: string) {
  const ids = TUT.map((x) => x.id);
  const at = () => ids[s.tut ?? 0];
  const adv = () => {
    while ((s.tut ?? 0) < TUT.length && TUT[s.tut ?? 0].done(s, new Set(['ranking']))) s.tut = (s.tut ?? 0) + 1;
  };
  s.tut = 0;
  const w = tutSpot(s, 'workshop')!;
  const ws = build(s, 'workshop', ...w);
  if (typeof ws === 'string') throw new Error(ws);
  finishNow(s, ws);
  adv();
  if (at() === stop) return;
  TUT[s.tut!].intro?.run?.(s);
  TUT[s.tut!].acts?.[0].run(s);
  adv();
  if (at() === stop) return;
  TUT[s.tut!].enter?.(s);
  adv();
  if (at() === stop) return;
  const sp = tutSpot(s, 'general_store')!;
  build(s, 'general_store', ...sp);
  adv();
  for (let k = 0; k < 20 && !myShops(s).length; k++) step(s);
  adv();
  if (at() === stop) return;
  firstShop(s);
  adv();
  if (at() === stop) return;
  TUT[s.tut!].intro?.run?.(s);
  adv();
}

describe('手引きの並び（束 Q・W2A）', () => {
  it('段の id は今の物だけ（足したのは digTry）。共通基盤の番号と id は変えず、digTry は空いた 47', () => {
    for (const x of TUT.slice(1)) expect(TUT_STEPS[x.id], x.id).toBeTruthy();
    expect(TUT_STEPS.digTry).toEqual([47, 'dig_try']);
    for (const [k, v] of Object.entries({ start: [0, 'start'], intro: [3, 'intro_done'], wsWait: [10, 'ws_wait'], craft: [15, 'craft'], mats: [20, 'mats'], shop: [25, 'shop'], shopWait: [30, 'shop_wait'], sell: [35, 'sell'], haul: [40, 'haul'], firstSale: [45, 'first_sale'], scm: [50, 'scm'], recruit: [55, 'recruit'], hire: [60, 'hire'], month: [65, 'month'], ranking: [75, 'ranking'], done: [90, 'done'] })) expect(TUT_STEPS[k], k).toEqual(v);
    const nums = Object.values(TUT_STEPS).map((v) => v[0]);
    expect(new Set(nums).size).toBe(nums.length);
    expect(nums.every((n) => n < 91 || n > 99 || n === 90)).toBe(true);
    expect(TUT_VERSION).toBe(5);
  });
  it('工房は地図で押すと待たずに建つ・3 人に会話のキーで任せる・素材はマインちゃんが頼む（手で注文しない）・お店は会話のキーで店番と棚', () => {
    const s = newP1(3);
    playTo(s, 'firstSale');
    expect(TUT[s.tut!].id).toBe('firstSale');
    expect(myWorkshop(s)).toBeTruthy();
    expect(s.slots[0].worker).toBe(10003);
    expect(s.slots[0].sku).toBe(FIRST_SKU);
    expect(s.proc.bought).toBeGreaterThan(0);
    const sh = s.shops[myShops(s)[0].uid];
    expect(sh.shelves[0]).toBe(FIRST_SKU);
    expect(sh.staff).toBe(10002);
    expect(s.staff.find((x) => x.hero === 10001)?.task).toBe('transport');
  });
  it('1 か月目のお金の出入りは今と同じ：最初の注文（1 ロット）・建築費。手で頼んだときと同じ額', () => {
    const a = newP1(5);
    playTo(a, 'shop');
    const b = newP1(5);
    playTo(b, 'mats');
    // 手で：工房に職人と作る物 → 素材を 1 ロット（いままでの手引きと同じ）
    const before = b.money;
    firstOrder(b);
    expect(before - b.money).toBe(30000 - a.money - 0);
    // もう 1 度呼んでも、2 回は頼まない
    const m = b.money;
    firstOrder(b);
    expect(b.money).toBe(m);
  });
  it('古い並び（版 4）の途中のセーブは、いまの進みに近い段から続く（段 15・35・50・60 あたり）', () => {
    const mk = () => {
      const s = newP1(7);
      playTo(s, 'firstSale');
      return s;
    };
    // 旧 craft の途中（工房だけ）
    const a = newP1(7);
    a.tut = 2;
    a.tutV = 4;
    const w = tutSpot(a, 'workshop')!;
    const ws = build(a, 'workshop', ...w);
    if (typeof ws !== 'string') finishNow(a, ws);
    tutFix(a);
    expect(TUT[a.tut!].id).toBe('craft');
    // 旧 sell・旧 scm（初売上の見学のあと）・旧 hire（調達係あり）
    const b = mk();
    b.tutV = 4;
    b.tut = 6;
    tutFix(b);
    expect(TUT[b.tut!].id).toBe('firstSale');
    const c = mk();
    c.flags.tour = true;
    c.tutV = 4;
    c.tut = 9;
    tutFix(c);
    expect(TUT[c.tut!].id).toBe('digTry');
    const d = mk();
    d.flags.tour = true;
    d.flags.digTry = undefined;
    d.tutV = 4;
    d.tut = 11;
    tutFix(d);
    expect(TUT[d.tut!].id).toBe('digTry');
    expect(d.tutV).toBe(5);
    // 1 か月目を締めたあと（旧 14＝おしまいの会話の前）：下見は済んだことにして、ランキングの段から
    const f = mk();
    f.flags.tour = true;
    for (let k = 0; k < 60 && !f.reports.length; k++) step(f);
    f.tutV = 4;
    f.tut = 14;
    tutFix(f);
    expect(f.flags.digTry).toBe('done');
    expect(TUT[f.tut!].id).toBe('ranking');
    // 書き出して読み直しても同じ
    const e = deserializeP1(serializeP1(d))!;
    expect(e.tut).toBe(d.tut);
  });
  it('発掘の下見：はじめの研究パネルが取れるだけ（15 RP）', () => {
    expect(TRY_RP).toBe(15);
  });
});

describe('文の長さ（1 枚 60 字・文 2 つ）', () => {
  const pages = [...TUT.flatMap((x) => [...(x.intro?.pages ?? []), ...(x.acts ?? []).flatMap((a) => a.pages)]), ...TUT_END, ...LEARN_TALK(), ...PRO.flatMap((sc) => sc.pages(newP1(1)))];
  it.each(pages.map((p) => [p.text.slice(0, 20), p.text]))('%s', (_k, text) => {
    expect(talkLen(text)).toBeLessThanOrEqual(TALK_MAX);
    expect(sentences(text).length).toBeLessThanOrEqual(2);
  });
  it('見学の字幕は短い（20 秒の自動の見学）', () => {
    for (const x of TOUR) {
      expect(talkLen(x.say)).toBeLessThanOrEqual(32);
      if (x.then) expect(talkLen(x.then)).toBeLessThanOrEqual(32);
    }
  });
  it('マインちゃんは社長と呼ばない（序章・手引き）', () => {
    for (const p of pages) expect(p.text).not.toContain('社長');
  });
});

describe('序章（看板）', () => {
  it('新しく始めたときだけ：場面 → 看板 → 手引き。途中のセーブ・名前を決めたあとは出さない', () => {
    const s = newP1(1);
    expect(isNewStart(s)).toBe(true);
    expect(prologueStage(s, false, false, 0)).toBe('wait');
    expect(prologueStage(s, false, false, PRO_WAIT_MS + 1)).toBe(null);
    expect(prologueStage(s, false, true, 0)).toBe('scene');
    expect(prologueStage(s, true, true, 0)).toBe('sign');
    s.storeName = 'くまこ商店';
    expect(prologueStage(s, true, true, 0)).toBe(null);
    const t = newP1(1);
    playTo(t, 'craft');
    expect(prologueStage(t, false, true, 0)).toBe(null);
  });
  it('序章で決めた名前は、セーブに残る（協定書のサインに、はじめから入る：disaster.ts の storeName）', () => {
    const s = newP1(1);
    s.storeName = 'くまこ商店';
    expect(deserializeP1(serializeP1(s))!.storeName).toBe('くまこ商店');
    // 古いセーブ（名前なし）は、協定書で決める（今のまま）
    const old = newP1(1);
    expect(deserializeP1(serializeP1(old))!.storeName ?? null).toBeFalsy();
  });
});

/** 手引きを終えた 2 か月目の町（調達係なし） */
function month2(): P1State {
  const s = newP1(11);
  playTo(s, 'firstSale');
  s.flags.tour = true;
  s.flags.digTry = 'done';
  for (let k = 0; k < 60 && !s.reports.length; k++) step(s);
  s.tut = TUT_DONE;
  s.monthPause = false;
  return s;
}
const noMoves = () => [] as Move[];
const oneMove = (title: string) => () => [{ id: 'x', src: 'jam', stage: 'sell', title, why: 'なぜ', cost: { money: 0, rp: 0, monthly: 0 }, units: 0, size: null, trade: [] } as Move];

describe('次の一手（束 Q・W2A）', () => {
  it('手引きのあいだは出さない', () => {
    expect(nextStep(newP1(1))).toBeNull();
  });
  it('最初の町の 2 か月目・素材切れ：「買う人を雇う」が 研究 → 雇う → 置く を順に指す', () => {
    const s = month2();
    s.mats = {};
    expect(matsLow(s)).toBe(true);
    expect(learnDue(s)).toBe(true);
    s.flags.learn = 'go';
    expect(learnOn(s)).toBe(true);
    let n = nextStep(s, noMoves)!;
    expect(n.kind).toBe('learn');
    expect(n.go).toEqual({ k: 'learn', part: 'skill' });
    // 束 R（R2）：題はいまの一歩そのもの（研究の段は「人材の募集を研究する」。括弧の補足はやめた）
    expect(n.title).toBe('人材の募集を研究する');
    expect(learnItems(s).map((x) => x.st)).toEqual(['todo', 'todo', 'todo']);
    s.skills.push('hire');
    expect(learnPart(s)).toBe('hire');
    expect(nextStep(s, noMoves)!.title).toBe('買う人を雇う');
    expect(learnItems(s).map((x) => x.st)).toEqual(['done', 'todo', 'todo']);
    const pick = s.hirePool[0];
    s.staff.push({ ...s.staff[0], hero: pick, task: null } as P1State['staff'][number]);
    expect(learnPart(s)).toBe('staff');
    n = nextStep(s, noMoves)!;
    expect(n.go).toEqual({ k: 'learn', part: 'staff' });
    // 題は、いまの一歩（雇ったあとは「置く」。所見 W5Q1-07 の 4）
    expect(n.title).toBe('雇った人を ① 調達に置く');
    // 人を雇ったことのある会社には、この会話をもう出さない（古いセーブ・後の町・都で出ていた。所見 W5Q1-07 の 11）
    const old = { ...s, flags: { ...s.flags, learn: undefined } } as P1State;
    expect(learnDue(old)).toBe(false);
    s.staff[s.staff.length - 1].task = 'buy';
    expect(hasBuyer(s)).toBe(true);
    expect(learnOn(s)).toBe(false);
    expect(learnDue(s)).toBe(false);
  });
  it('「買う人を雇おう」は、2 か月目の計画の最初に話す（素材が減っている・報告の細い所が ① 調達）。所見 W5Q2-03', () => {
    const s = month2();
    // 計画中（1 か月目の締めのあと）・素材が減っている → 出す（前は、月が動きだすまで出さなかった）
    s.monthPause = true;
    s.mats = {};
    expect(matsLow(s)).toBe(true);
    expect(learnDue(s)).toBe(true);
    // 素材は足りているが、月次報告の細い所が ① 調達 → 出す
    const full = month2();
    full.monthPause = true;
    for (const k of Object.keys(full.mats)) (full.mats as Record<string, number>)[k] = 999;
    expect(matsLow(full)).toBe(false);
    full.reports[full.reports.length - 1].bottleneck = 'buy';
    expect(learnDue(full)).toBe(true);
    // 素材も足りていて、細い所も別 → 計画中は出さない（2 か月目の締めを過ぎて、月が動いていれば出す）
    full.reports[full.reports.length - 1].bottleneck = 'sell';
    expect(learnDue(full)).toBe(false);
    full.monthPause = false;
    full.reports.push({ ...full.reports[0] });
    expect(learnDue(full)).toBe(true);
  });
  it('人が足りない・止まっている：打ち手の層のいちばん効く手を出す（同じ決まりを 2 つ作らない）', () => {
    const s = month2();
    s.flags.learn = 'done';
    const n = nextStep(s, oneMove('作業台を増やす'))!;
    expect(n.kind).toBe('move');
    expect(n.title).toBe('作業台を増やす');
    expect(n.go?.k).toBe('move');
  });
  it('資金がマイナス：立て直す札へ', () => {
    const s = month2();
    s.flags.learn = 'done';
    s.money = -100;
    expect(nextStep(s, oneMove('x'))!.go).toEqual({ k: 'rescue' });
  });
  it('順調（効く手が無い）：町の制覇までの残り（1 位 N / 2 か月・発表の準備）。空にならない', () => {
    const s = month2();
    s.flags.learn = 'done';
    const n = nextStep(s, noMoves)!;
    expect(n.kind).toBe('goal');
    expect(n.items.length).toBeGreaterThan(0);
    expect(goalItems(s)[0].label).toMatch(/1 位|#1/);
  });
  it('制覇の直前（1 位を 2 か月・お題がそろった）：町の長に発表へ', () => {
    const s = month2();
    s.flags.learn = 'done';
    s.topStreak = 2;
    const n = nextStep(s, noMoves)!;
    expect(n.kind).toBe('goal');
    expect(n.items[0].st).toBe('done');
  });
  it('都（Legendary）では、いまの幕が次の一手（押すと都の札）。その下に、いま効く手を 2 つまで。物語を終えたら「Lime 復興 完了」（題だけ・押すと あゆみ）', () => {
    const s = newP1(13, 'L', 'l1');
    s.tut = TUT_DONE;
    s.flags.learn = 'done';
    expect(ensureCapital(s)?.act).toBe(1);
    const n = nextStep(s, () => [{ id: 'a', title: '手 A' }, { id: 'b', title: '手 B' }, { id: 'c', title: '手 C' }] as Move[])!;
    expect(n.kind).toBe('goal');
    expect(n.title).toMatch(/^都の総力戦：1 幕/);
    expect(n.go).toEqual({ k: 'capital' });
    expect(n.items.map((x) => x.label).slice(1)).toEqual(['手 A', '手 B']);
    expect(n.plain).toBeFalsy();
    // 資金がマイナスのときは、都でも立て直しが先
    s.money = -1;
    expect(nextStep(s, noMoves)!.go).toEqual({ k: 'rescue' });
    s.money = 1000;
    // 物語を終えたあと
    s.finale = { part: 12, day: s.day, done: true, doneDay: s.day };
    const f = nextStep(s, noMoves)!;
    expect(f.title).toBe('Lime 復興 完了');
    expect(f.plain).toBe(true);
    expect(f.go).toEqual({ k: 'ayumi' });
  });
  it('都の 3 幕：今月のカードを出すまでは「カードを出す」（押すと都の札）。出したあとは、都の売上を伸ばす手（先月の王者との差つき）。王者に勝ったあとは発表の準備。所見 W5Q1-09', () => {
    const s = newP1(13, 'L', 'l1');
    s.tut = TUT_DONE;
    s.flags.learn = 'done';
    const c = ensureCapital(s)!;
    c.act = 3;
    c.duel = { champ: 'x', round: 2, wins: 0, losses: 1, move: 'ads', card: null, log: [{ move: 'ads', card: 'brand', fit: 'good', mine: 104, champ: 300, win: false, sales: 80, cheer: 1 }], try: 0 };
    const moves = () => [{ id: 'a', title: '調達係を置く', why: '① 調達が細い' }, { id: 'b', title: '手 B' }] as Move[];
    const a = nextStep(s, moves)!;
    expect(a.title).toBe('都の総力戦：今月のカードを出す');
    expect(a.go).toEqual({ k: 'capital' });
    expect(a.items.map((x) => x.label)).toContain('先月は王者まで あと 196 G');
    // カードを出したあと：売上を伸ばす手が次の一手（押すと確かめの 1 枚）
    c.duel.card = 'brand';
    const b = nextStep(s, moves)!;
    expect(b.kind).toBe('move');
    expect(b.title).toBe('調達係を置く');
    expect(b.go).toMatchObject({ k: 'move' });
    expect(b.items.map((x) => x.label)).toEqual(['先月は王者まで あと 196 G', '① 調達が細い', '手 B']);
    // 打てる手が無ければ、都の札のまま
    expect(nextStep(s, noMoves)!.go).toEqual({ k: 'capital' });
    // 王者に勝ったあと：発表の準備（掘る・発表する）の手が次の一手
    c.won = true;
    const w = nextStep(s, () => [{ id: 'dig', title: '荒れ地を掘る（今月の発掘）' }] as Move[])!;
    expect(w.title).toBe('荒れ地を掘る（今月の発掘）');
    expect(w.items[0].label).toMatch(/王者に勝った/);
  });
  it('発掘との出会いの途中は、行がそこへ連れていく：月が進んでいるあいだ「光っている荒れ地を掘る」、掘ったあと「スキルツリーで研究パネルを開く」。計画中は先に知らせるだけ。所見 W5Q1-04', () => {
    const s = month2();
    s.flags.learn = 'done';
    s.monthPause = false;
    s.flags.digMeet = 'tap';
    const a = nextStep(s, oneMove('小型トラックを入れる'))!;
    expect(a.title).toBe('光っている荒れ地を掘る');
    expect(a.go).toEqual({ k: 'meet' });
    // 掘っているあいだは出さない
    s.digRun = { site: 0 } as P1State['digRun'];
    expect(nextStep(s, oneMove('小型トラックを入れる'))!.go).not.toEqual({ k: 'meet' });
    s.digRun = undefined as unknown as P1State['digRun'];
    // 計画中：計画の手が先。月が始まったあとの発掘を、行の下に知らせる
    s.monthPause = true;
    const b = nextStep(s, oneMove('小型トラックを入れる'))!;
    expect(b.title).toBe('小型トラックを入れる');
    expect(b.items.map((x) => x.label)).toContain('月が始まったら荒れ地を掘る');
    // 掘ったあと：スキルツリーへ
    s.monthPause = false;
    s.flags.digMeet = 'skill';
    const c = nextStep(s, noMoves)!;
    expect(c.title).toBe('スキルツリーで研究パネルを開く');
    expect(c.go).toEqual({ k: 'meet' });
    // 出会いが済んだら、ふつうの次の一手
    s.flags.digMeet = 'done';
    expect(nextStep(s, oneMove('小型トラックを入れる'))!.title).toBe('小型トラックを入れる');
  });
  it('町を制覇したあとは、次の町への道が次の一手（関所を開く → ランドマップ）。所見 W5Q1-05', () => {
    const s = month2();
    s.flags.learn = 'done';
    s.cleared = true;
    const a = nextStep(s, oneMove('小型トラックを入れる'))!;
    expect(a.title).toBe('関所を開いて、次の町へ');
    expect(a.go).toEqual({ k: 'gate' });
    expect(a.items[0].label).toMatch(/^通行料 [\d,]+ G/);
    expect(a.items.map((x) => x.label)).toContain('小型トラックを入れる');
    // 関所を開けたあと（ランドが開いている）
    s.gateOpen = true;
    const b = nextStep(s, noMoves)!;
    expect(b.title).toBe('ランドマップで、次の町を選ぶ');
    expect(b.go).toEqual({ k: 'land' });
    // 資金がマイナスなら、立て直しが先
    s.money = -1;
    expect(nextStep(s, noMoves)!.go).toEqual({ k: 'rescue' });
  });
  it('新しい町：工房が工事中ならお店を建てる手。両方とも工事中なら「完成を待つ（あと N 日）」。所見 W5Q1-06', () => {
    const s = newP1(13, 'C', 'c2');
    s.tut = TUT_DONE;
    s.flags.learn = 'done';
    expect(nextStep(s)!.title).toBe('工房を建てる');
    // 工房を建て始めた（工事中）
    s.buildings.push({ uid: s.nextUid++, id: 'workshop', i: 1, j: 1, dir: 'rd', left: 7, owner: 'me' });
    planReset();
    const a = nextStep(s)!;
    expect(a.kind).toBe('move');
    expect(a.title).toBe('お店を建てる');
    // お店も建て始めた
    s.buildings.push({ uid: s.nextUid++, id: 'general_store', i: 3, j: 1, dir: 'rd', left: 5.2, owner: 'me' });
    planReset();
    s.monthPause = true;
    const b = nextStep(s)!;
    expect(b.title).toBe('よろず屋の完成まで あと 6 日');
    expect(b.plain).toBe(true);
    expect(b.go).toEqual({ k: 'month' });
    s.monthPause = false;
    expect(nextStep(s)!.go).toBeNull();
  });
  it('都でも、工房がまだ無いあいだは「工房を建てる」が先（旗艦店は工房のあと）。所見 W5Q1-08', () => {
    const s = newP1(13, 'L', 'l1');
    s.tut = TUT_DONE;
    s.flags.learn = 'done';
    expect(ensureCapital(s)?.act).toBe(1);
    planReset();
    const a = nextStep(s)!;
    expect(a.kind).toBe('move');
    expect(a.title).toBe('工房を建てる');
  });
  it('新しい町の最初の月（月次報告なし）でも空にならない', () => {
    const s = newP1(13, 'C', 'c2');
    s.tut = TUT_DONE;
    s.staff.forEach((x, k) => k === 0 && assign(s, x.hero, 'buy'));
    const n = nextStep(s, noMoves);
    expect(n).not.toBeNull();
    expect(n!.title.length).toBeGreaterThan(0);
  });
  it('月末ポーズで効く手が無い：次の月へ', () => {
    const s = month2();
    s.flags.learn = 'done';
    s.monthPause = true;
    expect(nextStep(s, noMoves)!.go).toEqual({ k: 'month' });
  });
});

describe('おかえり', () => {
  it('30 分以上あけて開いたときだけ。順位の変化を 1 行で', () => {
    const s = month2();
    const r = s.reports[s.reports.length - 1].rank;
    const prev = { at: 0, rep: 1, rank: r + 1 };
    expect(welcomeText(s, prev, AWAY_MS - 1, '鋏を並べる')).toBeNull();
    const x = welcomeText(s, prev, AWAY_MS + 1, '鋏を並べる')!;
    expect(x).toContain('おかえりなさい');
    expect(x).toContain(`${r + 1} 位 → ${r} 位`);
    expect(x).toContain('次の一手：鋏を並べる');
    expect(welcomeText(newP1(1), prev, AWAY_MS + 1, null)).toBeNull();
  });
});

describe('本体のつなぎ（ソースの決まり）', () => {
  const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
  it('次の一手の行・序章の看板・発掘の下見・おかえりは、新しい画面とファイルへ（本体は差し込むだけ）', () => {
    expect(main).toContain('uxc.nextLine!({');
    expect(main).toContain('uxc.sign({');
    const boot = readFileSync(new URL('../src/island/uix/screens/c-boot.ts', import.meta.url), 'utf8');
    expect(boot).toContain('uxc.nextLine = nextLineEl;');
    expect(boot).toContain('uxc.sign = openSignUx;');
    expect(main).toContain("from './nextstep'");
    expect(main).toContain('startTryDig');
    expect(main).toContain('welcomeBack()');
  });
});
