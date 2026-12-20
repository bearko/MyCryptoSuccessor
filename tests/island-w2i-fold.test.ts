// 束 Q（W2I・R4-02・R4-05）：長い画面をたたむ型（uix/screens/fold.ts・foldspec.ts）と、まとめた画面を部分ごとに 1 画面にする作り（p1/screens.ts・p1/parts.ts）
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { foldOrder, moreText, CALM } from '../src/island/uix/screens/fold';
import { FOLD_SPECS } from '../src/island/uix/screens/foldspec';
import { partRow } from '../src/island/uix/screens/together';
import { SUB_DEFS, partShort, type ScreenId } from '../src/island/p1/menus';

const src = (f: string) => readFileSync(new URL(`../src/island/${f}`, import.meta.url), 'utf8');

describe('並べ方とたたみ方（foldOrder）', () => {
  const f = (hot = false, done = false, pin = false) => ({ hot, done, pin });
  it('手を打つ物 → ふつう → 済んだ物（同じ組の中は今の順）', () => {
    const r = foldOrder([f(), f(false, true), f(true), f(), f(true)], 9);
    expect(r.order).toEqual([2, 4, 0, 3, 1]);
    expect(r.shown).toBe(5);
  });
  it('はじめは keep 行まで。残りは「ほか N 件」', () => {
    const r = foldOrder(Array.from({ length: 20 }, () => f()), 3);
    expect(r.shown).toBe(3);
    expect(moreText(17)).toContain('17');
  });
  it('たたむのが 1 行だけなら、たたまない（「ほか 1 件」は出さない）', () => {
    expect(foldOrder([f(), f(), f(), f()], 3).shown).toBe(4);
  });
  it('手を打つ物が多すぎるときは、それも「ほか N 件」へ（先頭に並ぶだけ）', () => {
    const r = foldOrder(Array.from({ length: 12 }, () => f(true)), 3);
    expect(r.shown).toBe(3);
  });
  it('チュートリアル・案内が光らせた行は、たたんだ側にあっても見せる', () => {
    const flags = [f(), f(), f(), f(), f(), f(false, false, true)];
    const r = foldOrder(flags, 2);
    expect(r.order[0]).toBe(5);
    expect(r.shown).toBeGreaterThanOrEqual(1);
    const flags2 = [f(), f(), f(), f(), f(false, true), f(false, true, false)];
    flags2[4] = f(false, true, true);
    const r2 = foldOrder(flags2, 2);
    expect(r2.order.slice(0, r2.shown)).toContain(4);
  });
  it('手を打つ物が無いときの 1 行', () => {
    expect(CALM()).toBe('いまは手を打つ所がありません');
  });
});

describe('当てる画面（指示書の表の 10 画面）には決まりがある', () => {
  // staff・hire・growth・pay は束 R（R4）で、budget・props は束 R（R5a）で外した（要点 1 つと一覧の窓・説明の窓。island-uix3h.test.ts・island-uix3k.test.ts・island-uix3d.test.ts）
  // 束 R（R6a）：市場データ・見通し・設備投資は、窓の階層（行 → 説明の窓）に作り直したので、たたむ型の決まりを外した
  const MUST: ScreenId[] = ['buy', 'bom', 'patent', 'org', 'side', 'ceo'];
  it.each(MUST)('%s', (id) => {
    expect(FOLD_SPECS[id], id).toBeTruthy();
  });
  it('手を打つ物の 1 行は、名前と数を入れて短く（60 字まで）', () => {
    for (const [id, sp] of Object.entries(FOLD_SPECS)) {
      if (!sp.say) continue;
      const line = sp.say(3, 'ながいなまえのしょうひん');
      expect(line.length, id).toBeLessThanOrEqual(60);
    }
  });
  it('調達：切れている素材の札の主のキー（1 ロット）を、答えのキーが代わりに押す', () => {
    expect(FOLD_SPECS.buy.press).toBe('.ux-key--main');
    expect(FOLD_SPECS.buy.lists?.[0].hot).toBe('.ux-key--main');
  });
  it('持ち場の ①→④ の順は並べ替えない（束 R・R4：持ち場の画面には、たたむ型を当てない）', () => {
    expect(FOLD_SPECS.staff).toBeUndefined();
  });
});

describe('まとめた画面：部分ごとに 1 画面（切り替えの行）', () => {
  it('部分が 2 つ以上のサブタブは、どれも短い名前がある（1 行に均等に並ぶ）', () => {
    for (const subs of Object.values(SUB_DEFS()))
      for (const x of subs) {
        if (x.parts.length < 2) continue;
        for (const p of x.parts) {
          const nm = partShort(p);
          expect(nm, `${x.key}:${p}`).not.toBe('');
          if (x.parts.length <= 4) expect([...nm].length, `${x.key}:${p}`).toBeLessThanOrEqual(5);
        }
      }
  });
  it('4 つまでは均等・5 つ（設定）は横に送る', () => {
    expect(partRow(2)).toBe('even');
    expect(partRow(5)).toBe('scroll');
  });
  it('本体はサブタブの画面を 1 行で開く（チュートリアルのあいだは 1 つ目だけ・たたまない）', () => {
    const m = src('p1/main.ts');
    expect(m).toContain('return openParts(ctx, x.name, parts, (p) => SCREEN[p](), part, !!tutStep());');
    const p = src('p1/parts.ts');
    expect(p).toMatch(/withScreenId\(tut \? null : id/);
  });
  it('画面は描くたびに たたむ（中身を作り直す画面も、持ったまま描き直す画面も）', () => {
    const s = src('p1/screens.ts');
    expect(s.match(/foldBody\(ctx, sh\.body, fid\)/g)?.length).toBe(2);
    expect(s).toContain('foldBody(ctx, sec, p.id);');
  });
});

describe('持ち越し：月次報告の「とばす」・決裁カードの「あとで」は下の段の左', () => {
  it('月次報告：下の段は 戻る・とばす・一言・主のキー の順', () => {
    expect(src('uix/screens/report.ts')).toContain("el('div.uxs-rp-foot', backKey, skipKey, tip, nextKey)");
  });
  it('決裁カード：あとで・くわしく・決めるキー の順（あとでは閉じて受け箱に残す）', () => {
    const c = src('uix/screens/card.ts');
    expect(c).toContain("el('span.uxp-foot-main.uxd-foot-keys', laterKey, moreKey, decide)");
    expect(c).toMatch(/laterKey = uxKey\(t\('あとで', 'Later'\), \(\) => !busy && o\.quiet\(\)/);
  });
});
