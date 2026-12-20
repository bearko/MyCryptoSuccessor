// 束 Q（所見 W5Q1-10）：画面ごとの部品の名前が、ほかの画面とぶつからない。
// 現場の時間（fieldwork.css）が終章（finale.css）と同じ頭文字 uxf- を使い、`.uxf-box { left: 50%; transform…; pointer-events: none }` が
// 終章の箱に当たって、白紙の提案書から先が押せなくなった。CSS は全部の画面でひとつの名前空間なので、名前の重なりをここで見張る。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = new URL('../src/island/', import.meta.url).pathname;
const cssFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? cssFiles(p) : n.endsWith('.css') ? [p] : [];
  });
const noComment = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const FILES = cssFiles(ROOT).map((p) => ({ name: p.slice(ROOT.length), css: noComment(readFileSync(p, 'utf8')) }));

describe('CSS の名前の重なり', () => {
  it('@keyframes の名前は、全部の CSS で 1 回だけ（同じ名前が 2 つあると、あとから読んだ方が勝って別の画面の動きが変わる）', () => {
    const seen = new Map<string, string[]>();
    for (const f of FILES) for (const m of f.css.matchAll(/@keyframes\s+([\w-]+)/g)) seen.set(m[1], [...(seen.get(m[1]) ?? []), f.name]);
    const dup = [...seen].filter(([, v]) => new Set(v).size > 1).map(([k, v]) => `${k}: ${[...new Set(v)].join(' / ')}`);
    expect(dup).toEqual([]);
    expect(seen.size).toBeGreaterThan(100);
  });
  it('終章の頭文字 uxf- は finale.css と ending.css だけ（現場の時間は uxfw-）。エンディングの uxe- は ending.css だけ', () => {
    const uses = (re: RegExp) => FILES.filter((f) => re.test(f.css)).map((f) => f.name).sort();
    expect(uses(/\.uxf-[\w-]/)).toEqual(['uix/screens/ending.css', 'uix/screens/finale.css']);
    expect(uses(/\.uxe-[\w-]/)).toEqual(['uix/screens/ending.css']);
    expect(uses(/\.uxfw-[\w-]/)).toEqual(['uix/screens/fieldwork.css']);
    // 画面の側（DOM を作る所）も、現場の時間は uxfw-
    const fw = readFileSync(join(ROOT, 'uix/screens/fieldwork.ts'), 'utf8') + readFileSync(join(ROOT, 'p1/fieldworkui.ts'), 'utf8');
    expect(fw).not.toMatch(/uxf-/);
    expect(fw).toMatch(/uxfw-win/);
  });
  it('たたむ型（束 Q・W2I）の頭文字は uxfd-（fold.css だけ）。終章の uxf-card・uxf-keep・uxf-more と同じ名前を作らない', () => {
    const uses = (re: RegExp) => FILES.filter((f) => re.test(f.css)).map((f) => f.name).sort();
    expect(uses(/\.uxfd-[\w-]/)).toEqual(['uix/screens/fold.css']);
    const fold = readFileSync(join(ROOT, 'uix/screens/fold.ts'), 'utf8');
    expect(fold).not.toMatch(/uxf-/);
    expect(fold).toMatch(/uxfd-row/);
  });
  it('窓の階層の部品（束 R・R1）の頭文字は uxv-（win.css だけ）。画面の側は部品を使い、自分の窓を作らない', () => {
    const uses = (re: RegExp) => FILES.filter((f) => re.test(f.css)).map((f) => f.name).sort();
    expect(uses(/\.uxv-[\w-]/)).toEqual(['uix/win.css']);
    expect(readFileSync(join(ROOT, 'uix/win.ts'), 'utf8')).toMatch(/div\.uxv-row/);
  });
});
