// 束 Q（W2C）：月次報告の 1 枚（src/island/p1/monthsum.ts）。順位の札・理由の 1 行（上がった・下がった・最初の月）・流れの単位・古い報告を軽く
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deserializeP1, type P1State, type Report } from '../src/island/p1/model';
import { flowSum, monthSum, rankSum, whyLine } from '../src/island/p1/monthsum';
import { boughtAsGoods } from '../src/island/p1/planmoves';
import { REPORT_KEEP, slimReports } from '../src/island/p1/reportslim';
import { isLatest, reportIndex } from '../src/island/uix/screens/report';

const load = (): P1State => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/save-w2c-r1mid.json', import.meta.url), 'utf8')) as Record<string, string>;
  return deserializeP1(raw['mycryptoisland.p1.v2'])!;
};
const area = (me: number, others: number[]) => [...others.map((v, k) => ({ name: `他社${k}`, sales: v, me: false })), { name: 'me', sales: me, me: true }].sort((a, b) => b.sales - a.sales);

describe('順位の札', () => {
  it('順位が動かない月は、1 位との差が縮んだことを主役に', () => {
    const prev = { rank: 5, revenue: 10000, area: area(10000, [65000, 40000, 30000, 20000]) } as Report;
    const now = { rank: 5, revenue: 24000, area: area(24000, [65000, 40000, 30000, 28000]) } as Report;
    const r = rankSum(now, prev);
    expect(r.head).toContain('差が縮んだ');
    expect(r.head).toContain('6.5 倍');
    expect(r.head).toContain('2.7 倍');
    expect(r.next).toEqual({ rank: 4, gap: 4000 });
    expect(r.tone).toBe('good');
  });
  it('上がった・下がった', () => {
    const a = { rank: 3, revenue: 1, area: area(1, [3, 2]) } as Report;
    const b = { rank: 1, revenue: 9, area: area(9, [3, 2]) } as Report;
    expect(rankSum(b, a).head).toContain('3 位 → 1 位');
    expect(rankSum(a, b).tone).toBe('bad');
  });
});

describe('理由の 1 行', () => {
  it('最初の月：開業の費用を分けて評価する', () => {
    const s = load();
    const r = { ...s.reports[s.reports.length - 1], profit: -1196, cash: { preopen: 3600 } } as Report;
    const w = whyLine(s, r, null);
    expect(w.text).toContain('開業の費用');
    expect(w.text).toContain('+2,404 G');
    expect(w.tone).toBe('good');
  });
  it('上がった月：売れた数が増えた', () => {
    const s = load();
    const last = s.reports[s.reports.length - 1];
    const prev = { ...last, revenue: last.revenue * 0.5, flow: { ...last.flow!, sold: Math.round(last.flow!.sold / 2) } } as Report;
    const w = whyLine(s, last, prev);
    expect(w.tone).toBe('good');
  });
  it('下がった月：理由が bad で出る', () => {
    const s = load();
    const last = s.reports[s.reports.length - 1];
    const prev = { ...last, revenue: last.revenue * 2, flow: { ...last.flow!, sold: last.flow!.sold * 2 } } as Report;
    const w = whyLine(s, last, prev);
    expect(w.tone).toBe('bad');
    expect(w.text.length).toBeGreaterThan(5);
  });
});

describe('流れの 4 段', () => {
  it('単位は商品の数（調達は作れる商品の数に直す）。能力は実績以上', () => {
    const s = load();
    const r = s.reports[s.reports.length - 1];
    const f = flowSum(s, r, true);
    expect(f.map((x) => x.stage)).toEqual(['buy', 'craft', 'haul', 'sell']);
    expect(f[0].got).toBe(Math.round(boughtAsGoods(s, r.flow!.bought)));
    for (const x of f) if (x.cap != null) expect(x.cap).toBeGreaterThanOrEqual(x.got);
    // 古い報告は能力を出さない
    expect(flowSum(s, s.reports[0], false).every((x) => x.cap == null)).toBe(true);
  });
  it('1 枚の中身がそろう', () => {
    const s = load();
    const r = s.reports[s.reports.length - 1];
    const m = monthSum(s, r, s.reports[s.reports.length - 2] ?? null, 'craft');
    expect(m.jam).toBe('craft');
    expect(m.goal.need).toBe(2);
  });
});

describe('渡された報告が写しでも、同じ月の報告として扱う（所見 W5Q1-02）', () => {
  it('はじめての月次報告に「先月」は無い。2 か月目からは 1 つ前が先月。いちばん新しい報告かは月で見る', () => {
    const a = { month: 1, revenue: 7920, rank: 5 } as Report;
    const b = { month: 2, revenue: 9000, rank: 4 } as Report;
    // p1/report.ts は、他社の名前を今の言葉に直した写しを渡す（同じ物ではない）
    expect(readFileSync(new URL('../src/island/p1/report.ts', import.meta.url), 'utf8')).toContain('uxs.report!(ctx, { ...r, area:');
    expect(reportIndex([a], { ...a })).toBe(0);
    expect(reportIndex([a, b], { ...b })).toBe(1);
    expect(reportIndex([a, b], { ...a })).toBe(0);
    // まだ一覧に入っていない新しい月
    expect(reportIndex([a], { ...b })).toBe(-1);
    expect(isLatest({ reports: [a, b] }, { ...b })).toBe(true);
    expect(isLatest({ reports: [a, b] }, { ...a })).toBe(false);
    expect(isLatest({ reports: [] }, a)).toBe(false);
    // 画面は、この 2 つで「先月」と「いちばん新しい報告か」を決める（同じ物かで比べない）
    const ui = readFileSync(new URL('../src/island/uix/screens/report.ts', import.meta.url), 'utf8');
    expect(ui).toContain('const idx = reportIndex(s.reports, r);');
    expect(ui).not.toContain('r === s.reports[s.reports.length - 1]');
    // 1 枚の中身：写しを渡しても「いちばん新しい報告」として、流れの能力が出る
    const s = load();
    const last = s.reports[s.reports.length - 1];
    const m1 = monthSum(s, last, s.reports[s.reports.length - 2] ?? null, 'sell');
    const m2 = monthSum(s, { ...last }, s.reports[s.reports.length - 2] ?? null, 'sell');
    expect(m2.flow).toEqual(m1.flow);
    expect(m2.first).toBe(false);
    expect(rankSum({ ...a, area: area(7920, [25031, 30000, 40000, 50000]) } as Report, null).head).toContain('はじめての順位');
  });
});

describe('古い報告を軽く（R6-17）', () => {
  it('直近 12 か月は全部、それより前は見出しの数字だけ。数字は合う', () => {
    const s = load();
    const base = s.reports[s.reports.length - 1];
    s.reports = Array.from({ length: 20 }, (_, k) => ({ ...structuredClone(base), month: k + 1, revenue: 1000 + k }));
    const before = JSON.stringify(s).length;
    slimReports(s);
    expect(s.reports.length).toBe(20);
    expect(JSON.stringify(s).length).toBeLessThan(before);
    const old = s.reports[0];
    expect(old.revenue).toBe(1000);
    expect(old.profit).toBe(base.profit);
    expect(old.rank).toBe(base.rank);
    expect(old.money).toEqual(base.money);
    expect(s.reports[20 - REPORT_KEEP]).toEqual({ ...base, month: 20 - REPORT_KEEP + 1, revenue: 1000 + 20 - REPORT_KEEP });
    // 2 回かけても同じ
    const once = JSON.stringify(s.reports);
    slimReports(s);
    expect(JSON.stringify(s.reports)).toBe(once);
  });
});
