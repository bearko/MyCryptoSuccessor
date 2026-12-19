// 束 Q・W1E（所見 R5-01）：押した瞬間に、どのキーも沈む・光る
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { legacyPressable } from '../src/island/uix/legacy';

const css = (f: string) => readFileSync(new URL(`../src/island/uix/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const fake = (cls: string, attrs: Record<string, string> = {}, inside = '') => ({
  className: cls,
  getAttribute: (n: string) => attrs[n] ?? null,
  hasAttribute: (n: string) => n in attrs,
  closest: (s: string) => (inside && s.split(',').some((x) => x.trim() === inside) ? {} : null),
});

describe('いまの入口のボタンに押した印を付けるか（legacyPressable）', () => {
  it('目印の class（ux-x・ux-front・ux-switch）が付いていても印を付ける', () => {
    for (const c of ['isl-btn ux-x', 'isl-btn is-on ux-front', 'ux-switch', 'isl-sub', 'isl-dband-lead']) expect(legacyPressable(fake(c))).toBe(true);
  });
  it('自分で沈むキー・押せない物・レバーの中には付けない', () => {
    expect(legacyPressable(fake('ux-key', { 'data-ux-key': '' }))).toBe(false);
    expect(legacyPressable(fake('isl-btn', { 'aria-disabled': 'true' }))).toBe(false);
    expect(legacyPressable({ ...fake('isl-btn'), disabled: true })).toBe(false);
    expect(legacyPressable(fake('isl-btn', {}, '.ux-lever-wrap'))).toBe(false);
    expect(legacyPressable(null)).toBe(false);
  });
});

describe('押した印の CSS が、印そのものに打ち消されない', () => {
  it('is-ux-down を見る規則は [class*=\'ux-\'] で除かない（is-ux-down 自身が当たってしまう）', () => {
    for (const f of ['legacy.css', 'parts.css', 'screens/hud.css']) {
      for (const rule of css(f).split('}')) {
        const sel = rule.split('{')[0];
        if (sel.includes('is-ux-down')) expect(sel, `${f}: ${sel.trim()}`).not.toMatch(/\[class\*=['"]ux-['"]\]/);
      }
    }
  });
  it('上の帯の札：顔（.uxm-face）は札より前にあるので、となりの要素（+）では見ない', () => {
    expect(css('screens/hud.css')).not.toMatch(/\.isl-stat\.is-ux-down\s*\+\s*\.uxm-face/);
    expect(css('screens/hud.css')).toMatch(/:has\(> \.isl-stat\.is-ux-down\) > \.uxm-face/);
  });
  it('スイッチ・吹き出しのセリフ送り・選ばれている物にも、押しているあいだの形がある', () => {
    expect(css('parts.css')).toMatch(/\.ux-switch\.is-ux-down \.ux-switch-knob/);
    expect(css('parts.css')).toMatch(/\.ux-pop-say\.is-ux-down/);
    expect(css('legacy.css')).toMatch(/\.is-ux-down:where\(\.is-on/);
  });
});

describe('束 Q・W1E（R5-16）：振動の入り切りと、振動を足した所', () => {
  const src = (f: string) => readFileSync(new URL(`../src/island/${f}`, import.meta.url), 'utf8');
  it('振動は設定で切れる（既定は入）。動きを減らすときも止める', () => {
    expect(src('uix/parts.ts')).toMatch(/if \(isCalm\(\) \|\| !prefs\.buzz\) return;/);
    expect(src('uix/settings.ts')).toContain("setPrefs({ buzz: v })");
  });
  it('建てる・受け取る・トロフィー・月の締め・掘る 1 打に短い振動', () => {
    const main = src('p1/main.ts');
    expect(main).toMatch(/ux\.buzz\?\.\(12\);\n\s+if \(!P1B\[placing\.id\]\.cost\) sfx\.play\('place'\)/);
    expect(main).toMatch(/sfx\.play\('clear'\);\n\s+ux\.buzz\?\.\(12\);/);
    expect(main).toMatch(/sfx\.play\('win'\);\n\s+ux\.buzz\?\.\(\[10, 40, 20\]\);/);
    expect(src('uix/legacy.ts')).toContain('ux.buzz = vibrate;');
    expect(src('uix/screens/report.ts')).toMatch(/uxSfx\('bell'\);[\s\S]{0,80}vibrate\(10\);/);
    expect(src('uix/screens/dig.ts')).toContain('if (list.length) vibrate(6);');
  });
});

describe('束 Q・W1E（R5-17）：動きを減らすは 1 つ（html の is-calm）', () => {
  it('本体の 5 か所は、is-calm を見て、端末の設定を直接見ない', () => {
    // 設定の「動きを減らす」（自動＝端末の設定・入・切）は、uix/prefs.ts が html の is-calm の 1 つにまとめる。
    // 本体は is-calm だけを読む（見た目の入り切り is-uxc では分けない：tests/island-uix5a.test.ts）
    for (const f of ['p1/ticker.ts', 'p1/render.ts', 'p1/slideui.ts', 'p1/main.ts', 'fx/layer.ts']) {
      const src = readFileSync(new URL(`../src/island/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      for (const line of src.split('\n').filter((l) => l.includes('prefers-reduced-motion'))) {
        // テロップは、端末の設定が変わったときに組み直すためだけに matchMedia を持つ（読むのは is-calm）
        expect(f === 'p1/ticker.ts' && /const reduce = matchMedia/.test(line), `${f}: ${line.trim()}`).toBe(true);
      }
      expect(src, f).toContain("classList.contains('is-calm')");
      expect(src, f).not.toContain("classList.contains('is-uxc')");
    }
    expect(readFileSync(new URL('../src/island/p1/ticker.ts', import.meta.url), 'utf8')).toMatch(/const calm = \(\) => document\.documentElement\.classList\.contains\('is-calm'\);/);
  });
});

describe('束 Q・W1E（R10-11）：走査線は地図の絵に乗せない', () => {
  it('地図の見えている所（上の帯の下〜下の帯の上・横の帯の左）を窓にする', async () => {
    const { mapHole, inside, holePath } = await import('../src/island/uix/front');
    expect(mapHole(170.4, 730, 390, 390, 844)).toEqual({ x: 0, y: 171, w: 390, h: 559 });
    expect(mapHole(120, 800, 1100, 1280, 800)).toEqual({ x: 0, y: 120, w: 1100, h: 680 });
    expect(mapHole(400, 405, 390, 390, 844)).toBeNull();
    // 地図の窓の中の主役は、窓を重ねない（evenodd で線が戻る）
    const map = { x: 0, y: 171, w: 390, h: 559 };
    expect(inside({ x: 300, y: 600, w: 80, h: 80 }, map)).toBe(true);
    expect(inside({ x: 300, y: 700, w: 80, h: 80 }, map)).toBe(false);
    expect(holePath(390, 844, [map])).toBe('M0 0H390V844H0ZM0 171h390v559h-390Z');
    const f = readFileSync(new URL('../src/island/uix/front.ts', import.meta.url), 'utf8');
    expect(f).toContain(":scope > .isl-sheet, :scope > .isl-modal, :scope > .isl-dig");
  });
});
