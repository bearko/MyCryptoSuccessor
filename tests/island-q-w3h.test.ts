/**
 * 束 Q（W3H）：詰まりと小さな不満を消す。
 * B（軽い物）は推奨の付け直し（safeRec）。推奨を選び続ける 12 か月は tests/island-q-w3h-money.test.ts（重い）。
 * A. お店が開いた日に、待機中のいちばん販売に向いている人が店員に付く（手引きのあいだ・待機中の人がいないときは付かない）
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aptitude } from '../src/island/p1/data';
import { allowedDirs, assign, autoCash, build, deserializeP1, freeRanked, heroStats, hire, hireClerk, myShops, newP1, step, type P1State } from '../src/island/p1/model';
import { idleBatchMove, moveKind, planAll, runMove } from '../src/island/p1/planmoves';
import { safeRec, type Choice } from '../src/island/p1/card';
import { monthFixed, payThin } from '../src/island/p1/safepay';
import { staffEmptyShops } from '../src/island/p1/sales';
import { playTutorial } from '../scripts/island/weak';
import { takeLight, type LessonItem } from '../src/island/p1/lessonq';

function fresh(seed = 1): P1State {
  const s = newP1(seed);
  const e = playTutorial(s, () => undefined);
  if (e) throw new Error(e);
  for (const st of s.staff) st.resting = false;
  s.money = 1e7;
  return s;
}
function lot(s: P1State, id: string): [number, number, ReturnType<typeof allowedDirs>[number]] {
  for (let j = 0; j < s.n; j++)
    for (let i = 0; i < s.n; i++) {
      const d = allowedDirs(s, id, i, j);
      if (d.length) return [i, j, d[0]];
    }
  throw new Error('no lot');
}
/** 待機中の人を 2 人以上つくる（持ち場の人を外す） */
function freeTwo(s: P1State) {
  for (const st of s.staff) if (freeRanked(s, 'shop').length < 2 && st.task && st.task !== 'shop') assign(s, st.hero, null);
}
/** 工事が終わるまで進める（開いた日の結果） */
function openIt(s: P1State, uid: number) {
  for (let k = 0; k < 40; k++) {
    const d = step(s);
    if (d.finished.some((b) => b.uid === uid)) return d;
  }
  throw new Error('not finished');
}

describe('A：お店が開いた日に店員が付く', () => {
  it('待機中の人がいれば、販売にいちばん向いている人が付く（知らせの元 clerked）', () => {
    const s = fresh(1);
    freeTwo(s);
    const b = build(s, 'general_store', ...lot(s, 'general_store'));
    if (typeof b === 'string') throw new Error(b);
    // 工事中は付かない
    expect(s.shops[b.uid]?.staff ?? null).toBeNull();
    const d = openIt(s, b.uid);
    // 開いた日の朝の待機中の人のうち、いちばん向いている人
    const hero = s.shops[b.uid].staff;
    expect(hero).not.toBeNull();
    expect(d.clerked).toEqual([{ uid: b.uid, hero }]);
    const best = Math.max(...s.staff.filter((x) => x.task == null && !x.resting).map((x) => aptitude(x.stats, 'shop')), 0);
    expect(aptitude(s.staff.find((x) => x.hero === hero)!.stats, 'shop')).toBeGreaterThanOrEqual(best);
  });
  it('待機中の人がいなければ何もしない（「店員を置く」の手が残る）', () => {
    const s = fresh(2);
    for (const st of s.staff) if (st.task == null) st.resting = true;
    const b = build(s, 'general_store', ...lot(s, 'general_store'));
    if (typeof b === 'string') throw new Error(b);
    // 休みを毎日戻されないように、工事のあいだ休ませ続ける
    for (let k = 0; k < 40; k++) {
      for (const st of s.staff) if (st.task == null) st.resting = true;
      const d = step(s);
      if (d.finished.some((x) => x.uid === b.uid)) {
        expect(d.clerked ?? []).toEqual([]);
        break;
      }
    }
    expect(s.shops[b.uid].staff).toBeNull();
  });
  it('1 か月目の手引きのあいだは付かない', () => {
    const s = fresh(3);
    freeTwo(s);
    s.tut = 40;
    const b = build(s, 'general_store', ...lot(s, 'general_store'));
    if (typeof b === 'string') throw new Error(b);
    const d = openIt(s, b.uid);
    expect(d.clerked ?? []).toEqual([]);
    expect(s.shops[b.uid].staff).toBeNull();
  });
  it('「店員のいないお店に置く」と同じ並び（freeRanked）を使う', () => {
    const s = fresh(1);
    freeTwo(s);
    const top = freeRanked(s, 'shop')[0].hero;
    // 店員のいないお店を 1 つ作って、まとめて置く手で置く
    const sh = myShops(s)[0];
    const prev = s.shops[sh.uid].staff;
    if (prev != null) assign(s, prev, null);
    const top2 = freeRanked(s, 'shop')[0].hero;
    const did = staffEmptyShops(s);
    expect(did[0]?.hero).toBe(top2);
    expect(typeof top).toBe('number');
  });
});

// ---------------------------------------------------------------- B：推奨は、資金を危なくする手に付けない

const r1mid = (): P1State => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/save-w2c-r1mid.json', import.meta.url), 'utf8')) as Record<string, string>;
  return deserializeP1(raw['mycryptoisland.p1.v2'])!;
};
describe('B：推奨の札と資金', () => {
  it('寄付のカード：払うとひと月の費用を切るなら、寄付に推奨を付けない', () => {
    const s = r1mid();
    const cost = 2_000_000;
    s.money = monthFixed(s) + cost - 1;
    const xs: Choice[] = [
      { act: { k: 'donate' }, est: 300_000, unit: 'tax', cost, rec: true },
      { act: { k: 'open', to: 'tax' }, est: 100_000, unit: 'tax', cost: 0 },
      { act: { k: 'skip' }, cost: 0 },
    ];
    expect(payThin(s, cost)).toBe(true);
    // 「見送る」へ（画面を開くだけの手には付けない）
    expect(safeRec(s, xs)).toBe(2);
    // 余裕があれば寄付のまま
    s.money += 10;
    expect(safeRec(s, xs)).toBe(0);
  });
  it('見送ると止まったままのカードは、危ない手しか無ければ推奨なし', () => {
    const s = r1mid();
    s.money = monthFixed(s);
    const xs: Choice[] = [
      { act: { k: 'do', a: { k: 'part', uid: 1 } }, est: 5000, unit: 'G', cost: 1000, rec: true },
      { act: { k: 'skip' }, cost: 0 },
    ];
    expect(safeRec(s, xs, true)).toBe(-1);
    expect(safeRec(s, xs, false)).toBe(1);
  });
});

describe('B：言い方とともに 1 つの決まり', () => {
  it('確かめの 1 枚の「残る資金」の注は、カードの添え書き（thinNote）と同じ文・同じ決まり（m.thin ＝ payThin）', () => {
    const mc = readFileSync(new URL('../src/island/uix/screens/moveconfirm.ts', import.meta.url), 'utf8');
    const sp = readFileSync(new URL('../src/island/p1/safepay.ts', import.meta.url), 'utf8');
    const pm = readFileSync(new URL('../src/island/p1/planmoves.ts', import.meta.url), 'utf8');
    const q = "t('ひと月の費用を下回ります', 'Below one month of costs')";
    expect(mc).toContain(q);
    expect(sp).toContain(q);
    expect(mc).not.toContain('半分を切る');
    // 束 Q（W3H の 3 回目）：並びは thinNow（payThin ＋ 着いたばかりの町は 2 か月ぶん）
    expect(pm).toMatch(/thinNow\(s, m\.cost\.money, m\.cost\.monthly\)\) m\.thin = true/);
    expect(pm).toMatch(/const thinNow = [^\n]*payThin\(s, cost, monthly\)/);
  });
});

// ---------------------------------------------------------------- C：教えのお知らせを短く・まとめる

describe('C：教えのお知らせ', () => {
  it('軽いお知らせが 2 つ以上たまっていたら、1 つにまとめる（場面にする教え・判断の一言は列に残す）', () => {
    const q: LessonItem[] = [
      { k: 'lesson', hero: 1 },
      { k: 'call', hero: 9, win: null, call: 'x' },
      { k: 'lesson', hero: 2 },
      { k: 'lesson', hero: 3 },
    ];
    const light = (h: number) => h !== 3;
    expect(takeLight(q, light)).toEqual([1, 2]);
    expect(q.map((x) => x.hero)).toEqual([9, 3]);
  });
  it('軽いお知らせが 1 つだけ・先頭が場面の教えなら、まとめない', () => {
    const q: LessonItem[] = [{ k: 'lesson', hero: 1 }, { k: 'lesson', hero: 2 }];
    expect(takeLight(q, (h) => h === 1)).toBeNull();
    expect(takeLight(q, (h) => h === 2)).toBeNull();
    expect(q.length).toBe(2);
  });
  it('お知らせは 2 行まで：偉人の言葉を出さない・押すとその教えへ', () => {
    const hero = readFileSync(new URL('../src/island/uix/screens/hero.ts', import.meta.url), 'utf8');
    const pop = hero.slice(hero.indexOf('export function lessonPopUx'), hero.indexOf('export function lessonsPopUx'));
    expect(pop).not.toContain('x.body');
    expect(pop).toContain('教え「${x.name}」');
    const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
    expect(main).toContain('openLessons(ctx, hero)');
    expect(main).toContain('takeLight(lessonQ');
  });
});

describe('D：承認したときの一言が見える', () => {
  it('「💬」の一言は、ためた知らせ・「（ほか N 件）」のまとめに入れず、カードが閉じた直後に最後の 1 つだけ短く出す', () => {
    const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
    const toastFn = main.slice(main.indexOf('function toast(text: string'), main.indexOf('function toastFx('));
    // 先頭で一言を分ける（ためる列 cardToasts・発掘の列に入らない）
    expect(toastFn.indexOf("text.startsWith('💬')")).toBeGreaterThan(-1);
    expect(toastFn.indexOf("text.startsWith('💬')")).toBeLessThan(toastFn.indexOf('holdToasts()'));
    // まとめの数に入れない
    expect(toastFn).toContain('if (old.dataset.voice) continue;');
    // カード・会話が閉じたら出す（最後の 1 つ：voicePend は上書き）・1.5〜2.5 秒
    expect(main).toMatch(/function flushCardToasts\(\) \{\n  voiceFlush\(\);/);
    const ms = Number(/const VOICE_MS = (\d+);/.exec(main)?.[1]);
    expect(ms).toBeGreaterThanOrEqual(1500);
    expect(ms).toBeLessThanOrEqual(2500);
  });
});

// ---------------------------------------------------------------- 2 回目：雇った日に店員が付く・「店員を雇う」の行

describe('雇った日に店員が付く・「店員を雇う」の行', () => {
  /** 待機中の人がいない会社（休ませるのではなく、持ち場に就いている形）：待機中の人を全員バイトに出す */
  const busy = (s: P1State) => {
    for (const st of s.staff) if (st.task == null) st.task = 'side';
  };
  it('雇った日：店員のいない開いたお店があれば、雇った人がその店員に付く。お店が無ければ待機のまま', () => {
    const s = fresh(1);
    s.skills.push('hire');
    const sh = myShops(s)[0];
    const prev = s.shops[sh.uid].staff;
    if (prev != null) assign(s, prev, null);
    busy(s);
    const c = s.hirePool[0];
    expect(hire(s, c)).toBeNull();
    expect(hireClerk(s, c)).toBe(sh.uid);
    expect(s.shops[sh.uid].staff).toBe(c);
    // もう店員のいないお店は無い：次に雇った人は待機のまま
    const c2 = s.hirePool[0];
    expect(hire(s, c2)).toBeNull();
    expect(hireClerk(s, c2)).toBeNull();
  });
  it('手引きのあいだは置かない', () => {
    const s = fresh(2);
    s.skills.push('hire');
    const sh = myShops(s)[0];
    const prev = s.shops[sh.uid].staff;
    if (prev != null) assign(s, prev, null);
    s.tut = 40;
    const c = s.hirePool[0];
    hire(s, c);
    expect(hireClerk(s, c)).toBeNull();
  });
  it('工事中で店員のいないお店があり、待機中の人がいない：次の一手に「店員を雇う」（押すと人材登用・販売に向いている人が先頭）。建てる手の確かめには「店員は雇うと付きます」', () => {
    const s = fresh(3);
    s.skills.push('hire');
    busy(s);
    // 建てる前：建てる手の引き換えに 1 行
    const bm = planAll(s).find((m) => m.go?.k === 'build' && /general_store|import|boutique/.test(m.go.id));
    if (bm) expect(bm.trade).toContain('店員は雇うと付きます');
    const b = build(s, 'general_store', ...lot(s, 'general_store'));
    if (typeof b === 'string') throw new Error(b);
    const m = planAll(s).find((x) => x.id === 'hire:shop');
    expect(m?.title).toBe('店員を雇う');
    expect(m?.plan).toBeUndefined();
    expect(m?.go).toEqual({ k: 'screen', id: 'hire', task: 'shop' });
    // 雇うと待機中になり、開いた日に付く（A）
    const c = [...s.hirePool].sort((x, y) => aptitude(heroStats(y), 'shop') - aptitude(heroStats(x), 'shop'))[0];
    hire(s, c);
    expect(hireClerk(s, c)).toBeNull();
    expect(planAll(s).some((x) => x.id === 'hire:shop')).toBe(false);
    openIt(s, b.uid);
    expect(s.shops[b.uid].staff).toBe(c);
  });
});

describe('自動の仕入れは、締めの支払いのぶんを残す', () => {
  it('autoCash：月の経った日数ぶんの給料・維持費を残した額（締めの日の前には、ひと月ぶん近く残す）', () => {
    const s = fresh(1);
    s.money = 100_000;
    const wages = s.staff.reduce((a, st) => a + st.wage, 0);
    s.day = s.open! + 0;
    const early = autoCash(s);
    s.day = s.open! + 29;
    const late = autoCash(s);
    expect(early).toBeGreaterThan(late);
    expect(100_000 - late).toBeGreaterThanOrEqual(wages * 0.9);
    s.money = 10;
    expect(autoCash(s)).toBe(0);
  });
  it('調達係の買い付けは autoCash の中で（資金を使い切らない）', () => {
    const src = readFileSync(new URL('../src/island/p1/model.ts', import.meta.url), 'utf8');
    expect(src).toContain('Math.floor(autoCash(s) / Math.max(1, matPrice(s, m)))');
    expect(src).toContain('Math.floor(autoCash(s) / Math.max(1, p.base + p.duty))');
  });
});

describe('所見 W5Q3-05：行の題と確かめの 1 枚の束が合う', () => {
  it('作業台を足して作る棚の手は、題も「作業台と棚を足して…作って並べる」', () => {
    const src = readFileSync(new URL('../src/island/p1/planmoves.ts', import.meta.url), 'utf8');
    expect(src).toContain('作業台と棚を足して「${nm}」を作って並べる');
    expect(src).toContain("title: title2, trade");
  });
});

// ---------------------------------------------------------------- 3 回目：いま制覇を止めている物から並べる

describe('3 回目：案内の並び', () => {
  it('同じ種類の手は、品とお店が替わっても同じ手（効かない手を外す鍵）', () => {
    expect(moveKind('stock:Relic-3005@108')).toBe('stock:Relic');
    expect(moveKind('stock:Relic-3117@111')).toBe('stock:Relic');
    expect(moveKind('stock:Scissors@12')).toBe('stock:Scissors');
    expect(moveKind('build:general_store')).toBe('build:general_store');
  });
  it('1 位が取れていない町で販売が細いとき、差を縮める販売の手（販売の手の並びのいちばん上で、払える物）を、流れが止まっている手の次・細い工程の手より先に', () => {
    const src = readFileSync(new URL('../src/island/p1/planmoves.ts', import.meta.url), 'utf8');
    const pool = src.slice(src.indexOf('const gap = gapLead('), src.indexOf('const out: Move[] = [];', src.indexOf('const gap = gapLead(')));
    expect(pool.indexOf('...hard, ...gap, ...stalls.slice(0, 1)')).toBeGreaterThan(-1);
    const fn = src.slice(src.indexOf('function gapLead('), src.indexOf('function decide('));
    expect(fn).toContain("bn !== 'sell'");
    expect(fn).toContain('!(rep.rank > 1)');
    expect(fn).toContain('sells().find(');
    expect(fn).toContain('thinNow(');
  });
});

describe('3 回目：着いたばかりの町の資金', () => {
  it('締めが 2 回済むまでは 2 か月ぶん残す・開いたお店が無ければ宣伝を出さない・手元がひと月の費用を切ったらバイトの手を先に', () => {
    const src = readFileSync(new URL('../src/island/p1/planmoves.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/s\.reports\.length < 2 && cost > 0 && s\.money - cost < 2 \* monthFixed\(s\)/);
    expect(src).toContain("if (noAds && m.id.startsWith('ad:')) continue;");
    expect(src).toContain('(cashLow(s) || s.money < monthFixed(s))');
  });
});

describe('4 回目：待機中の人をまとめて置く・都の依頼状の行', () => {
  it('空いている持ち場が 2 つ以上・待機中の人が 2 人以上なら「待機中の N 人を、空いている持ち場に置く」を先頭に。押すと向いている人から全部付く', () => {
    const s = r1mid();
    // 作業台の職人を 2 人外す（作る物はそのまま）→ 空いた作業台 2 つ・待機中 2 人以上
    const crafters = s.slots.map((sl, k) => ({ sl, k })).filter(({ sl }) => sl.sku && sl.worker != null).slice(0, 2);
    for (const { sl } of crafters) assign(s, sl.worker!, null);
    for (const st of s.staff) st.resting = false;
    const m = idleBatchMove(s);
    expect(m).toBeTruthy();
    expect(m!.title).toMatch(/^待機中の \d+ 人を、空いている持ち場に置く$/);
    // 発表への手（1 位を 2 か月守ったあとの「掘る」など）のすぐ次。1 人ずつ置く手より先
    const ids = planAll(s).map((x) => x.id);
    expect(ids.indexOf('assign:batch')).toBeGreaterThan(-1);
    expect(ids.slice(0, ids.indexOf('assign:batch')).every((id) => ['present', 'dig', 'permit'].includes(id) || id.startsWith('skill:dig'))).toBe(true);
    expect(ids.slice(0, ids.indexOf('assign:batch')).some((id) => id.startsWith('assign:'))).toBe(false);
    expect(runMove(s, m!).ok).toBe(true);
    for (const { k } of crafters) expect(s.slots[k].worker).not.toBeNull();
  });
  it('都が調査依頼状で閉じていれば、制覇したあとの行は依頼状を得る町の名前（進みは札の 1 行。W7F）', () => {
    const src = readFileSync(new URL('../src/island/p1/nextstep.ts', import.meta.url), 'utf8');
    expect(src).toContain("t(`${lt.name}に進出する`");
    expect(src).toContain('都の調査依頼状 ${lt.got} / ${lt.need}');
    expect(src).toContain("go: { k: 'land', id: lt.id }");
    expect(src).toContain('letterLocked(s, CAPITAL_ID)');
  });
});
