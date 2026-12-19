// 束 Q（W3F）：現場の時間（p1/fieldwork.ts。docs/ISLAND_PHASE1.md「現場の時間」）
// 出る数（ひと月 2〜4・同時 2 まで・計画中は出ない・放っておくと消える）・手引きの月は最初の売上のあと 1 個だけ・
// 効き目は建物だけ（evMul の uid）・全部やっても月の売上 +5% まで・やらなくても数字が変わらない（ゲームの乱数を使わない）・古いセーブ
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIELD } from '../src/island/p1/data';
import { evMul } from '../src/island/p1/events';
import { FIELD_KINDS, fieldCands, fieldDone, fieldOf, fieldTick, fxOf, fxShare, monthLine, monthPlan, resultLine, type FieldKind } from '../src/island/p1/fieldwork';
import { date, deserializeP1, monthRevenue, myShops, myWorkshop, serializeP1, step, type P1State } from '../src/island/p1/model';
import { runOnce } from '../scripts/island/sim';

/** 最初の町の 3 か月目くらい（自動プレイの最短の写し。お店・作業台・売上あり） */
let townSave: string | null = null;
function town(): P1State {
  if (!townSave)
    runOnce('rta', 1, {
      onlyFirst: true,
      onMonth: (s, _sector, m) => {
        if (!townSave && m >= 3 && myShops(s).length && (s.reports[s.reports.length - 1]?.revenue ?? 0) > 0 && s.slots.some((x) => x.running)) townSave = serializeP1(s);
      },
    });
  const s = deserializeP1(townSave!)!;
  s.tut = 99;
  s.monthPause = false;
  s.field = undefined;
  return s;
}
/** 1 日進めて、現場の印の 1 日 */
function day(s: P1State) {
  step(s);
  return fieldTick(s, false);
}
const PERFECT = (k: FieldKind) => ({ hits: FIELD.taps[k], great: FIELD.taps[k] });

describe('現場の時間：出る数', () => {
  it('ひと月の出す数は 2〜4・出す日は月の中の決めた日の間（種と月で決まる）', () => {
    for (let m = 0; m < 40; m++) {
      const p = monthPlan(7, `c1:${m}`);
      expect(p.length).toBeGreaterThanOrEqual(FIELD.month.min);
      expect(p.length).toBeLessThanOrEqual(FIELD.month.max);
      for (const d of p) expect(d >= FIELD.month.from && d <= FIELD.month.to).toBe(true);
      expect([...p].sort((a, b) => a - b)).toEqual(p);
      expect(monthPlan(7, `c1:${m}`)).toEqual(p);
    }
  });

  it('自動で 3 か月：ひと月 2〜4 個・同時に 2 個まで・計画中は出ない・放っておくと消える', () => {
    const s = town();
    const per = new Map<string, number>();
    const alive = new Map<number, number>();
    for (let k = 0; k < 90; k++) {
      // 月の頭の 2 日は計画中（月末ポーズ）にしておく
      const dm = date(s)?.day ?? 0;
      const r = (() => {
        step(s);
        const d2 = date(s)?.day ?? 0;
        s.monthPause = d2 <= 2;
        return fieldTick(s, false);
      })();
      for (const x of r.born) {
        expect(s.monthPause).toBe(false);
        const mk = fieldOf(s).mk;
        per.set(mk, (per.get(mk) ?? 0) + 1);
        alive.set(x.id, s.day);
      }
      for (const x of r.gone) alive.delete(x.id);
      expect(fieldOf(s).spots.length).toBeLessThanOrEqual(FIELD.month.at);
      // 残る日数をこえた印は無い
      for (const x of fieldOf(s).spots) expect(s.day - x.day).toBeLessThan(FIELD.month.life);
      void dm;
    }
    const counts = [...per.values()];
    expect(counts.length).toBeGreaterThanOrEqual(3);
    for (const n of counts) expect(n).toBeLessThanOrEqual(FIELD.month.max);
    // 出せる建物のある月は 2 個以上
    expect(counts.filter((n) => n >= FIELD.month.min).length).toBeGreaterThanOrEqual(counts.length - 1);
  }, 120_000);

  it('設定で「出さない」にすると出ない・出ていた印も消える', () => {
    const s = town();
    s.flags.fieldMarks = false;
    for (let k = 0; k < 40; k++) expect(day(s).born.length).toBe(0);
    s.flags.fieldMarks = true;
    let n = 0;
    for (let k = 0; k < 40 && !n; k++) n += day(s).born.length;
    expect(n).toBeGreaterThan(0);
    s.flags.fieldMarks = false;
    const r = fieldTick(s);
    expect(r.gone.length).toBeGreaterThan(0);
    expect(fieldOf(s).spots.length).toBe(0);
  }, 120_000);

  it('手引きの月：最初の売上の前は出さない。あとは 1 個だけ（教える 1 行つき）', () => {
    const s = town();
    s.tut = 30;
    s.flags.firstSale = false;
    // 日を進めると売れて最初の売上の印が立つので、ここは印の 1 日だけ
    for (let k = 0; k < 5; k++) {
      s.day++;
      expect(fieldTick(s).born.length).toBe(0);
    }
    s.flags.firstSale = true;
    const born = [];
    for (let k = 0; k < 20; k++) born.push(...day(s).born);
    expect(born.length).toBe(1);
    expect(born[0].teach).toBe(true);
  }, 120_000);
});

describe('現場の時間：効き目', () => {
  it('追い風は、その建物だけに効く（evMul の uid）', () => {
    const s = town();
    const [a] = myShops(s);
    s.events = { next: null, last: null, lastGood: null, fx: [{ k: 'demand', mul: 1.15, until: s.day + 3, sector: s.sector ?? 'c1', ev: 'field', uid: a.uid }], pend: [], stat: { tier: {}, kind: {}, good: 0, bad: 0, ev: 0 } };
    expect(evMul(s, 'demand', undefined, a.uid)).toBeCloseTo(1.15);
    expect(evMul(s, 'demand', undefined, a.uid + 999)).toBe(1);
    expect(evMul(s, 'demand')).toBe(1);
  });

  it('4 種 × 効き目の上限：ひと月に全部やっても（どの順でも・全部ぴったり）月の売上の見込み +5% まで', () => {
    // 上限の見込み（月の売上の割合）：1 回あたりの追い風のいちばん大きいもの × ひと月の最大の数 は 5% をこえうるので、上限で日数を削る
    const one = Math.max(...FIELD_KINDS.map((k) => { const f = fxOf(k, PERFECT(k)); return fxShare(f.k, f.mul, f.days); }));
    expect(one).toBeLessThanOrEqual(FIELD.cap);
    const s0 = town();
    const base = serializeP1(s0);
    let worst = 0;
    const seqs: FieldKind[][] = [];
    for (const a of FIELD_KINDS) for (const b of FIELD_KINDS) for (const c of FIELD_KINDS) for (const d of FIELD_KINDS) seqs.push([a, b, c, d]);
    for (const seq of seqs.filter((_, k) => k % 7 === 0 || k < 8)) {
      const s = deserializeP1(base)!;
      s.tut = 99;
      const F = fieldOf(s);
      fieldTick(s);
      let used = 0;
      for (const k of seq) {
        const uid = k === 'stock' || k === 'call' ? myShops(s)[0].uid : myWorkshop(s)!.uid;
        F.spots.push({ id: F.next++, kind: k, uid, day: s.day, until: s.day + 5 });
        const r = fieldDone(s, F.next - 1, PERFECT(k))!;
        expect(r).not.toBeNull();
        used += (r.fx ? fxShare(r.fx.k, r.fx.mul, r.fx.days) : 0) + r.yen / Math.max(1, s.reports[s.reports.length - 1].revenue, monthRevenue(s));
      }
      expect(F.used).toBeLessThanOrEqual(FIELD.cap + 1e-9);
      worst = Math.max(worst, used);
    }
    expect(worst).toBeLessThanOrEqual(FIELD.cap + 1e-6);
  }, 120_000);

  it('じっさいに 1 か月：出た印を全部（ぴったりで）手伝っても、月の売上の増えは +5% 以内', () => {
    const a = town();
    const b = deserializeP1(serializeP1(a))!;
    b.tut = 99;
    b.monthPause = false;
    const sales = (s: P1State) => (s.books ? 0 : 0) + monthRevenue(s) + (s.events?.yen ?? 0);
    const close0 = a.reports.length;
    let did = 0;
    for (let k = 0; k < 40 && a.reports.length === close0; k++) {
      step(a);
      step(b);
      const r = fieldTick(b);
      for (const x of r.born) if (fieldDone(b, x.id, PERFECT(x.kind))) did++;
    }
    expect(did).toBeGreaterThanOrEqual(1);
    const ra = a.reports[a.reports.length - 1].revenue;
    const rb = b.reports[b.reports.length - 1].revenue + (b.reports[b.reports.length - 1].evYen ?? 0);
    expect(ra).toBeGreaterThan(0);
    expect(rb / ra).toBeLessThanOrEqual(1 + FIELD.cap + 0.005);
    void sales;
  }, 120_000);

  it('やらなくても損をしない：印が出て消えるだけなら、ゲームの数字は手伝いの無い回と同じ（ゲームの乱数を使わない）', () => {
    // 両方とも同じ読み直しを通す（読み直しで足される古いセーブの直しをそろえる）
    const a = deserializeP1(serializeP1(town()))!;
    const b = deserializeP1(serializeP1(a))!;
    const a2 = deserializeP1(serializeP1(a))!;
    for (let k = 0; k < 45; k++) {
      step(a2);
      step(b);
      fieldTick(b);
    }
    const strip = (s: P1State) => {
      const o = JSON.parse(serializeP1(s));
      delete o.field;
      return o;
    };
    // 項目の並びは読み直しで変わるので、中身でくらべる
    expect(strip(b)).toEqual(strip(a2));
  }, 120_000);

  it('途中でやめた（play が null）：何も変わらず、印は残る', () => {
    const s = town();
    const F = fieldOf(s);
    fieldTick(s);
    const uid = myShops(s)[0].uid;
    F.spots.push({ id: F.next++, kind: 'call', uid, day: s.day, until: s.day + 5 });
    const before = serializeP1(s);
    expect(fieldDone(s, F.next - 1, null)).toBeNull();
    expect(serializeP1(s)).toBe(before);
  }, 120_000);

  it('結果の 1 行と月の 1 行', () => {
    const s = town();
    const F = fieldOf(s);
    fieldTick(s);
    const uid = myShops(s)[0].uid;
    F.spots.push({ id: F.next++, kind: 'call', uid, day: s.day, until: s.day + 5 });
    const r = fieldDone(s, F.next - 1, PERFECT('call'))!;
    expect(r.ppl).toBeGreaterThanOrEqual(FIELD.callPpl[0]);
    expect(r.ppl).toBeLessThanOrEqual(FIELD.callPpl[1]);
    expect(r.fx?.days).toBe(FIELD.fx.call.great);
    expect(resultLine(r)).toContain('人');
    expect(monthLine(F.mon)).toContain('呼び込み');
    expect(fieldCands(s).some((x) => x.uid === uid)).toBe(false);
  }, 120_000);
});

describe('現場の時間：セーブと本体', () => {
  it('古いセーブ（field が無い）を読める・field を入れて書いて読める', () => {
    const s = town();
    const o = JSON.parse(serializeP1(s));
    delete o.field;
    const back = deserializeP1(JSON.stringify(o))!;
    expect(back).not.toBeNull();
    expect(fieldOf(back).spots).toEqual([]);
    fieldTick(back);
    const again = deserializeP1(serializeP1(back))!;
    expect(again.field?.mk).toBe(back.field?.mk);
  }, 120_000);

  it('本体（p1/main.ts）に足したのは、読み込みの 1 行だけ', () => {
    const src = readFileSync('src/island/p1/main.ts', 'utf8');
    const lines = src.split('\n').filter((l) => l.includes('fieldwork') && !l.trim().startsWith('//'));
    expect(lines.length).toBe(1);
  });
});
