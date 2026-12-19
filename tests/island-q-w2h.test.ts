// 束 Q（W2H）：スマホの配置の作り直し（中身が見える・親指が届く・入口が 1 つ）と、色の役割・閉じ方
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { subDefs, subTiny } from '../src/island/p1/menus';
import { deptKeyText, phoneMode, scrollToShow, PHONE_MAX, SHORT_MAX } from '../src/island/uix/screens/phonebar';

const rd = (f: string) => readFileSync(new URL(`../src/island/${f}`, import.meta.url), 'utf8');

describe('置き方の決まり（DOM なし）', () => {
  it('スマホは幅 600 未満だけ。札を開いて高さ 700 未満なら上の帯を隠す', () => {
    expect(PHONE_MAX).toBe(599);
    expect(SHORT_MAX).toBe(699);
    expect(phoneMode(390, 844, false)).toEqual({ phone: true, sheet: false, short: false });
    expect(phoneMode(390, 844, true)).toEqual({ phone: true, sheet: true, short: false });
    expect(phoneMode(360, 640, true)).toEqual({ phone: true, sheet: true, short: true });
    expect(phoneMode(360, 640, false).short).toBe(false);
    // PC・横持ち（844×390）は今の置き方のまま
    expect(phoneMode(1280, 800, true)).toEqual({ phone: false, sheet: false, short: false });
    expect(phoneMode(844, 390, true).phone).toBe(false);
  });
  it('選んでいるサブタブが見える位置へ送る', () => {
    expect(scrollToShow(10, 60, 300, 0)).toBe(0);
    expect(scrollToShow(320, 60, 300, 0)).toBe(104);
    expect(scrollToShow(40, 60, 300, 100)).toBe(16);
    expect(scrollToShow(150, 60, 300, 100)).toBe(100);
  });
  it('部門のキーの字：頭の絵を落として「›」', () => {
    expect(deptKeyText('🧑‍💼 人事')).toBe('人事 ›');
    expect(deptKeyText('📦 物流')).toBe('物流 ›');
    expect(deptKeyText('HR')).toBe('HR ›');
  });
  it('サブタブのいちばん短い名前：人事は 4 つが 2 字（配置・育成・登用・給与）、法務も 1 行', () => {
    const tiny = (m: Parameters<typeof subDefs>[0]) => subDefs(m, ['logistics', 'hr', 'rnd', 'strategy', 'marketing', 'systems', 'legal', 'sales', 'accounting']).map((x) => subTiny(m, x.key, x.short));
    expect(tiny('hr')).toEqual(['配置', '育成', '登用', '給与']);
    expect(tiny('legal')).toEqual(['M&A', '契約', '特許', '争い']);
    for (const m of ['logistics', 'hr', 'rnd', 'marketing', 'legal', 'systems', 'accounting'] as const) for (const x of tiny(m)) expect([...x].length).toBeLessThanOrEqual(4);
  });
});

describe('本体への差し込みは小さく', () => {
  it('layout() の頭で uxm.lay を呼ぶ・サブタブに短い名前（is-tiny）を足すだけ', () => {
    const m = rd('p1/main.ts');
    const i = m.indexOf('function layout() {');
    expect(m.slice(i, i + 60)).toContain('uxm.lay?.();');
    expect(m).toContain("h('b', 'is-tiny', subTiny(menu as Menu, x.key, x.short))");
    expect(rd('uix/screens/mapui.ts')).toContain('uxm.lay = () => phone.lay();');
  });
});

describe('色の役割（R4-03）・入口は 1 つ（R4-04）', () => {
  const css = rd('uix/screens/phonebar.css');
  it('選んでいるタブ・サブタブ・速さは琥珀の面にしない（沈んだ明るい面＋ランプ）。経営企画はほかのキーと同じ面', () => {
    expect(css).toMatch(/\.isl-sub\.is-on \{\s*background: var\(--ux-k4\);/);
    expect(css).toMatch(/\.isl-tab\.is-on \.uxm-cap,[\s\S]*?\{\s*background: var\(--ux-k4\);/);
    expect(css).toMatch(/\.isl-tab\.is-center \{\s*--ux-face: var\(--ux-k3\);/);
    expect(css).toMatch(/\.isl-speed \.isl-btn\.is-on::after \{\s*background: var\(--ux-k4\);/);
  });
  it('計画中の貼り札は字だけ（点滅しない・▶ N 月へ を書かない）。一時停止は「止めています」の字', () => {
    const hud = rd('uix/screens/hud.ts');
    expect(hud).not.toContain('計画中 ▶');
    expect(hud).toContain("t('止めています', 'Paused')");
    expect(hud).not.toContain("'span.ux-tape.ux-tape--amber.uxm-plan'");
    expect(css).toMatch(/\.uxm-plan \{[^}]*animation: none;/);
  });
  it('スマホの札の上の帯の小さな主のキーは琥珀の面にしない（琥珀の面は札の中の主の操作に譲る）', () => {
    const i = css.indexOf('.uxm-hudnext:not([hidden]) {');
    const body = css.slice(i, css.indexOf('}', i));
    expect(body).toContain('background: var(--ux-k1);');
    expect(body).toContain('min-height: 44px;');
  });
});

describe('スマホの配置（A・B）', () => {
  const css = rd('uix/screens/phonebar.css');
  it('行動の帯は 52px・主のキーは幅 160px 以上・高さ 44px 以上で浮かせない', () => {
    expect(css).toMatch(/:not\(\.uxm-sheet\) \.uxm-act \{[^}]*height: 52px;/);
    expect(css).toMatch(/\.uxm-act \.isl-next-month \{[^}]*min-width: 160px;[^}]*min-height: 44px;[^}]*animation: none;/);
  });
  it('札のサブタブは見出しの下に 1 行（44px）。1 つだけなら段を出さない。部門の帯は引き出し', () => {
    expect(css).toMatch(/\.isl-sheet-box > \.isl-subs \{[^}]*flex-wrap: nowrap;/);
    expect(css).toMatch(/\.isl-subs\.uxm-one \{\s*display: none;/);
    expect(css).toMatch(/\.isl-sheet-box > \.isl-dband \{\s*display: none;/);
    expect(css).toMatch(/\.uxm-band-open > \.isl-dband:not\(\[hidden\]\) \{\s*display: flex;/);
  });
  it('札の高さは部門を移っても同じ（上の帯の下から下の帯の上まで）', () => {
    expect(css).toMatch(/> \.isl-sheet:not\(\.uxs-rp\) > \.isl-sheet-box \{\s*height: 100%;/);
  });
  it('下の帯は 64px＋セーフエリア（キー 56px：面 48＋縁 8）', () => {
    expect(css).toMatch(/\.uxm-phone \.isl-tabbar,[\s\S]*?margin-bottom: var\(--ux-safe-b\);\s*padding: 4px 4px 4px;/);
    expect(css).toMatch(/\.uxm-cap,[\s\S]*?min-height: 48px;/);
  });
  it('「動きを減らす」は is-calm だけを読む', () => {
    expect(css).not.toContain('is-uxc.is-uxc');
    for (const m of css.matchAll(/prefers-reduced-motion/g)) expect(m).toBeNull();
    expect(css).toContain('html.is-uxc.is-calm #isl-ui.uxm-on.uxm-fresh .uxm-freshnews');
  });
});

describe('閉じ方（R4-11）', () => {
  it('✕ は見出しの最後のキーで探す（前に部門のキー・「▶ N 月へ」が入っても、光らせる・押すのは ✕）', () => {
    expect(rd('p1/screens.ts')).toContain("querySelector('.isl-sheet-head > .isl-btn:last-child')");
    expect(rd('p1/digui.ts')).toContain("querySelector<HTMLButtonElement>('.isl-sheet-head > .isl-btn:last-child')");
    expect(rd('uix/screens/tree.ts')).toContain("querySelector('.isl-sheet-head > .isl-btn:last-child')");
    expect(rd('uix/screens/phonebar.ts')).toContain('head.insertBefore(k, head.lastElementChild)');
  });
  it('建物の吹き出し・図鑑の ✕ も 44×44', () => {
    const css = rd('uix/screens/phonebar.css');
    expect(css).toMatch(/\.ux-pop-x \{\s*width: 44px;\s*min-width: 44px;/);
    expect(css).toMatch(/\.uxh-lsm-x \{\s*width: 44px;\s*min-width: 44px;/);
  });
});

describe('琥珀の面は 1 画面に 1 つ（PC・吹き出し）', () => {
  it('PC で札を開いているあいだの懐中時計と、吹き出しのあいだの行動の帯の主のキーは、弱いキー', () => {
    const css = rd('uix/screens/phonebar.css');
    expect(css).toMatch(/\.is-rail:has\(> \.isl-sheet\) > \.isl-next-month \{[^}]*background: var\(--ux-k1\);/);
    expect(css).toMatch(/\.uxm-popping \.uxm-act \.isl-next-month \{\s*background: var\(--ux-k1\);/);
  });
  it('印も主のキーも無いとき、行動の帯は出さない', () => {
    expect(rd('uix/screens/phonebar.ts')).toContain("act.classList.toggle('is-empty'");
    expect(rd('uix/screens/phonebar.css')).toContain(':not(.uxm-fresh) .uxm-act.is-empty');
  });
});
