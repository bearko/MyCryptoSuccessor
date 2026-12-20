// 束 Q（W7F）：最後の通し（W5Q4）で見つかった物の直し
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deserializeP1, type P1State } from '../src/island/p1/model';
import { nextStep } from '../src/island/p1/nextstep';

const load = (name: string): P1State => {
  const raw = JSON.parse(readFileSync(new URL(`./fixtures/w7f/${name}`, import.meta.url), 'utf8')) as Record<string, string>;
  return deserializeP1(raw['mycryptoisland.p1.v2'])!;
};

describe('W5Q4-02：町を制覇したあとの「◯◯に進出する」', () => {
  it('行き先はその町を選んだランドマップ。題は町の名前だけ、依頼状の数は札の 1 行', () => {
    const s = load('save-c3-clear.json');
    expect(s.cleared).toBe(true);
    const v = nextStep(s, () => [])!;
    expect(v.title).toBe('キッチョムシティに進出する');
    expect(v.go).toEqual({ k: 'land', id: 'c4' });
    expect(v.items.some((x) => /^都の調査依頼状 \d+ \/ \d+$/.test(x.label))).toBe(true);
    expect(v.items.length).toBeLessThanOrEqual(3);
  });
  it('ランドマップは、差し込み口で渡された町を選んで開き、その町へ寄せる', () => {
    const src = readFileSync(new URL('../src/island/uix/screens/land.ts', import.meta.url), 'utf8');
    expect(src).toContain('export function landPickUx(id: string)');
    expect(src).toContain('if (picked) sel = picked;');
    const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
    expect(main).toContain("if (g.k === 'land') return (g.id && uxw.landPick?.(g.id), goSub('strategy', 'land'));");
  });
  it('選んだ町の名前は 1 行に伸ばさない（となりの名前に重ならない）', () => {
    const css = readFileSync(new URL('../src/island/uix/screens/land.css', import.meta.url), 'utf8');
    const m = /\.uxw-ln-node\.is-sel \.uxw-ln-name > span \{([^}]*)\}/.exec(css);
    expect(m).toBeTruthy();
    expect(m![1]).not.toMatch(/white-space:\s*nowrap/);
    expect(m![1]).not.toMatch(/max-width:\s*none/);
  });
});

describe('W5Q4-01：工事中のお店の店員は、開いた日に付く', () => {
  it('工事中で店員のいないお店があれば、人材登用は「◯◯が開いた日に店員に付きます」で、その人数を「置く」から引く', async () => {
    const { clerkWait } = await import('../src/island/p1/clerkwait');
    const s = load('save-c1-m4.json');
    expect(clerkWait(s)).toBeNull();
    const shop = s.buildings.find((b) => b.owner === 'me' && b.id === 'general_store')!;
    s.buildings.push({ ...shop, uid: 999, i: shop.i + 3, left: 5 });
    expect(clerkWait(s)).toBeNull(); // 待機中の人がいない
    s.staff.push({ ...s.staff[s.staff.length - 1], hero: 1005, task: null, target: null, resting: false });
    expect(clerkWait(s)).toEqual({ name: 'よろず屋 2', n: 1 });
    // 手引きの 1 か月目は付かない（手引きが「置く」を教える）
    expect(clerkWait({ ...s, tut: 3 })).toBeNull();
    const src = readFileSync(new URL('../src/island/uix/screens/staff.ts', import.meta.url), 'utf8');
    expect(src).toContain('const left = free - (wait?.n ?? 0);');
  });
});

describe('W5Q3-02 の残り：作る物を選ぶ一覧', () => {
  it('行の数字の見出しは 1 つ（見込み利益（月）／作れる数）。品名は語の切れ目で折る', () => {
    const ts = readFileSync(new URL('../src/island/uix/screens/picker.ts', import.meta.url), 'utf8');
    expect(ts).toContain("t('見込み利益（月）', 'Est. profit / mo')");
    expect(ts).toContain("t('作れる数', 'Can make')");
    const css = readFileSync(new URL('../src/island/uix/screens/picker.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.uxc-ext-name \{\s*word-break: keep-all;\s*overflow-wrap: anywhere;/);
    expect(css).toMatch(/\.uxc-ext-head \{[^}]*position: sticky;/);
  });
});

describe('W5Q4-05：部長の席が空いている月の行', () => {
  const r1 = (): P1State => {
    const raw = JSON.parse(readFileSync(new URL('./fixtures/save-w2c-r1mid.json', import.meta.url), 'utf8')) as Record<string, string>;
    return deserializeP1(raw['mycryptoisland.p1.v2'])!;
  };
  it('席が空いていれば「◯◯を物流の部長にする」（任命の画面のおすすめと同じ人）。発表とまとめて置く手のすぐ次', async () => {
    const { headMove } = await import('../src/island/p1/headmove');
    const { headOf, pickBest, pickList, setHead } = await import('../src/island/p1/deleg');
    const { planMoves } = await import('../src/island/p1/planmoves');
    const s = r1();
    for (const st of s.staff) delete st.heads;
    const m = headMove(s)!;
    expect(m).toBeTruthy();
    const hero = pickBest(pickList(s, { kind: 'head', dept: 'logistics' }, null, false))!;
    expect(m.go).toEqual({ k: 'head', dept: 'logistics', hero });
    expect(m.title).toMatch(/^.+を物流の部長にする$/);
    expect(m.why).toBe('部長がいると、提案と経営会議が始まります');
    const ids = planMoves(s).map((x) => x.id);
    expect(ids.indexOf('head:logistics')).toBeGreaterThan(-1);
    expect(ids.indexOf('head:logistics')).toBeLessThanOrEqual(2);
    // 置いたら、次の部門へ
    expect(setHead(s, 'logistics', hero)).toBeNull();
    expect(headOf(s, 'logistics')?.hero).toBe(hero);
    expect(headMove(s)?.id).not.toBe('head:logistics');
  });
  it('Common・Uncommon（席が開く前）と手引きのあいだは出さない', async () => {
    const { headMove } = await import('../src/island/p1/headmove');
    expect(headMove(load('save-c3-clear.json'))).toBeNull();
    const s = r1();
    for (const st of s.staff) delete st.heads;
    expect(headMove({ ...s, tut: 3 })).toBeNull();
  });
});

describe('W5Q4-06：経営会議の「判を押す」', () => {
  it('送らないと見えない項目があるあいだは、主のキーは「次の項目へ」（全部見えたら「判を押す」）', () => {
    const src = readFileSync(new URL('../src/island/uix/screens/board.ts', import.meta.url), 'utf8');
    expect(src).toContain("uxKey(t('次の項目へ', 'Next item'), () => nextBlock(panel, card)");
    expect(src).toContain('const all = seenAll(panel);');
    expect(src).toContain('panel.onscroll = foot;');
  });
});

// 最後の通し（W5Q4-07）：都で信用がそろったあと、作る力・売り場を上げる手が無い月は待たずに 3 幕を始める
describe('都：待つのは、準備の手で割合が上がるあいだだけ', () => {
  it('準備の手が無い月は、待たずに始める（capStart）', () => {
    const src = readFileSync(new URL('../src/island/p1/capital.ts', import.meta.url), 'utf8');
    const body = src.slice(src.indexOf('function capStart('), src.indexOf('export const roundsLeft'));
    const due = body.indexOf('if (capDue(c)) return true;');
    const noPrep = body.indexOf('if (prepProbe && !prepProbe(s)) return true;');
    const count = body.indexOf('c.wait = (c.wait ?? 0) + 1;');
    expect(due).toBeGreaterThan(0);
    expect(noPrep).toBeGreaterThan(due);
    expect(count).toBeGreaterThan(noPrep);
  });
});
