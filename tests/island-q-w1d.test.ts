// 束 Q・W1D：毎月かならず通る所の不具合の再発止め。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { SUB_DEFS, opensFirst } from '../src/island/p1/menus';
import { loadKeep } from '../src/island/p1/savekeep';
import { plainStem, voiceSentence } from '../src/island/p1/summary';
import { ghostClick, safe } from '../src/island/uix/screens/s-press';

const src = (f: string) => readFileSync(new URL(`../src/island/${f}`, import.meta.url), 'utf8');
const g = globalThis as unknown as { addEventListener?: unknown; removeEventListener?: unknown; dispatchEvent?: unknown };
const keep = { add: g.addEventListener, rm: g.removeEventListener, ds: g.dispatchEvent };
afterEach(() => {
  g.addEventListener = keep.add;
  g.removeEventListener = keep.rm;
  g.dispatchEvent = keep.ds;
});
/** 窓の代わり（node には window が無い）：グローバルの addEventListener を 1 つの EventTarget につなぐ */
function fakeWindow() {
  const w = new EventTarget();
  g.addEventListener = w.addEventListener.bind(w);
  g.removeEventListener = w.removeEventListener.bind(w);
  return w;
}

describe('R1-04・K-1：守り（safe）の中からコードで押した click を呑まない', () => {
  it('呑むのはブラウザが届けた click だけ', () => {
    expect(ghostClick({ isTrusted: true })).toBe(true);
    expect(ghostClick({ isTrusted: false })).toBe(false);
    expect(ghostClick({})).toBe(false);
  });
  it('safe の中で x.click() のように押すと、その click は届く（月次報告の最後の「地図へもどる」→ 見出しの「とばす」）', () => {
    const w = fakeWindow();
    let passed = false;
    safe(() => {
      // dispatchEvent は、だれかが preventDefault したら false（＝守りに呑まれた）
      passed = w.dispatchEvent(new Event('click', { cancelable: true }));
    })();
    expect(passed).toBe(true);
  });
  it('月次報告の close() は、見出しのキーを押すか、札を閉じる', () => {
    const RP = src('uix/screens/report.ts');
    expect(RP).toMatch(/const close = \(\) => \{\s*if \(dead\) return;\s*if \(x\) x\.click\(\);\s*else D\.closeSheet\(\);/);
    expect(src('uix/screens/s-press.ts')).toContain('if (!ghostClick(e)) return;');
  });
});

describe('R1-05：下の帯の「経営企画」で、サブタブの行が見えて選べる', () => {
  it('全画面のスキルツリーは、部門を押したときに最初に開かない（ほかのサブタブは開く）', () => {
    expect(opensFirst('tree')).toBe(false);
    expect(SUB_DEFS().strategy[0].key).toBe('tree');
    for (const x of SUB_DEFS().strategy.slice(1)) expect(opensFirst(x.key), x.key).toBe(true);
    for (const m of ['logistics', 'hr', 'rnd'] as const) expect(opensFirst(SUB_DEFS()[m][0].key), m).toBe(true);
  });
  it('pickMenu は opensFirst を見る。案内の「スキルを」はスキルツリーを直に開く', () => {
    const M = src('p1/main.ts');
    expect(M).toContain('if (!ts && !opensFirst(first.key)) {');
    expect(M).toContain("else if (go === 'skills') goSub('strategy', 'tree');");
  });
});

describe('R7-02：DOM の append に null を渡さない（字の「null」が出る）', () => {
  it('企業ランキングのエリアの知らせは、あるときだけ足す', () => {
    const R = src('uix/screens/ranking.ts');
    // 束 R（R6a）：知らせは行（反撃・セール）になった。あるときだけ一覧を足す
    expect(R).toContain('...(alertRows.length ? [uxRows(alertRows, { cls: \'uxk-rk-alerts\' })] : []), r.el);');
  });
  it('企業ランキングに「null!」で DOM へ渡す所が無い', () => {
    expect(src('uix/screens/ranking.ts')).not.toContain('null!');
  });
});

describe('R7-01・R3-20：発掘のあいだに月が締まったら、町に戻る前に必ずその月の報告を出す', () => {
  const DG = src('p1/digui.ts');
  const M = src('p1/main.ts');
  it('月をまたいだ札：おすすめのキーは出さず、「工房で作る」は報告へ', () => {
    expect(DG).toContain('rec: rec && !cross ? {');
    expect(DG).toContain('make: cross ? () => (closeDig(), cross()) : () => p.hooks.make?.(key)');
  });
  it('札のほかの出口から町に戻っても、まだ出していないまとめ報告を出す', () => {
    expect(M).toContain('digSummaryDue = end.crossed ? end : null;');
    expect(M).toMatch(/function showDigSummary\(end: RunEnd\) \{\n\s*digSummaryDue = null;/);
    expect(M).toMatch(/const due = digSummaryDue;\s*if \(due && !digOpen\(\)\) showDigSummary\(due\);/);
  });
});

describe('R7-03：読めないセーブは控えに残してから新しく始める', () => {
  const mem = (init: Record<string, string> = {}) => {
    const m = new Map(Object.entries(init));
    return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null };
  };
  const parse = (raw: string) => {
    const o = JSON.parse(raw) as { v?: number };
    return o.v === 1 ? o : null;
  };
  it('読めたら控えを作らない・無ければ何もしない', () => {
    const st = mem({ k: '{"v":1}' });
    expect(loadKeep(st, 'k', parse, 5)).toEqual({ state: { v: 1 }, broken: null });
    expect(loadKeep(mem(), 'k', parse, 5)).toEqual({ state: null, broken: null });
    expect(st.m.size).toBe(1);
  });
  it('切れた JSON・新しい版：元の文字を控えへ写す（元のキーも消さない）。控えは新しい 2 つまで', () => {
    const st = mem({ k: '{"v":1' });
    const r = loadKeep(st, 'k', parse, 10);
    expect(r).toEqual({ state: null, broken: 'k.broken-10' });
    expect(st.m.get('k.broken-10')).toBe('{"v":1');
    st.m.set('k', '{"v":29}');
    loadKeep(st, 'k', parse, 20);
    st.m.set('k', '{"v":30}');
    loadKeep(st, 'k', parse, 30);
    expect([...st.m.keys()].filter((k) => k.includes('broken')).sort()).toEqual(['k.broken-20', 'k.broken-30']);
    expect(st.m.get('k.broken-30')).toBe('{"v":30}');
  });
  it('本体は loadKeep で読み、読めなかったら知らせる', () => {
    const M = src('p1/main.ts');
    expect(M).toContain('const r = loadKeep(localStorage, SAVE, deserializeP1, Date.now(), saveNewer);');
    expect(M).toContain('if (brokenSave) setTimeout(() => toast(');
  });
});

describe('作られるセリフの活用（「要ります」→「要りる」の崩れ）', () => {
  it('五段・一段・する・来る・居る', () => {
    const cases: [string, string, string][] = [
      ['要り', '要る', '要ら'],
      ['あり', 'ある', 'あら'],
      ['なり', 'なる', 'なら'],
      ['かかり', 'かかる', 'かから'],
      ['打ち', '打つ', '打た'],
      ['進み', '進む', '進ま'],
      ['行き', '行く', '行か'],
      ['使い', '使う', '使わ'],
      ['確認し', '確認する', '確認し'],
      ['増えてき', '増えてくる', '増えてこ'],
      ['でき', 'できる', 'でき'],
      ['上げ', '上げる', '上げ'],
      ['見', '見る', '見'],
      ['人がい', '人がいる', '人がい'],
    ];
    for (const [st, dict, neg] of cases) {
      expect(plainStem(st, false), st).toBe(dict);
      expect(plainStem(st, true), st).toBe(neg);
    }
  });
  it('部長の語尾（束 R：ヒーローは丁寧語のまま。ため口になるのはマインちゃんだけ）：「要ります」→ マインちゃん「要る」・「要りる」が出ない', () => {
    const x = '次の施策に予算から 187,500 G が要ります。';
    for (const reg of ['assert', 'terse', 'rough', 'genki', 'tosa'] as const) {
      const v = voiceSentence(x, reg);
      expect(v, reg).not.toContain('要りる');
      expect(v, reg).toContain('要ります');
    }
    expect(voiceSentence(x, 'mine')).toContain('要る');
    expect(voiceSentence(x, 'mine')).not.toContain('要りる');
    expect(voiceSentence('在庫が足りません。', 'terse')).toBe('在庫が足りません。');
    expect(voiceSentence('人手が要りません。', 'mine')).toBe('人手が要らないよ！');
    expect(voiceSentence('売上が上がります。', 'rough')).toBe('売上が上がりますぜ。');
    expect(voiceSentence('来月にはあふれます。', 'assert')).toBe('来月にはあふれますぞ。');
    expect(voiceSentence('作業中にひらめきました。', 'mine')).toBe('作業中にひらめいたよ！');
    expect(voiceSentence('どう使いましょう？', 'mine')).toBe('どう使おう？');
  });
});

describe('K-2：チュートリアル「調達係を雇う」の「雇う」に光る枠', () => {
  it('おすすめの人の「雇う」に is-hot（束 R・R4：説明の窓の主のキー＝GUIDE_SEL の .isl-picker .is-hot。行も .isl-sheet .is-hot）', () => {
    expect(src('uix/screens/staff.ts')).toContain("cls: `uxh-hire${rec ? ' is-hot' : ''}`");
    expect(src('uix/screens/c-dress.ts')).toContain("'.isl-picker .is-hot'");
    expect(src('uix/screens/c-dress.ts')).toContain("'.isl-sheet .is-hot'");
  });
});
