// 束 Q・W1D：毎月かならず通る所の不具合の再発止め。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { SUB_DEFS, opensFirst } from '../src/island/p1/menus';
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
    expect(M).toContain('if (!target && !opensFirst(first.key)) {');
    expect(M).toContain("else if (go === 'skills') goSub('strategy', 'tree');");
  });
});
