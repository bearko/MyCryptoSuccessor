// 束 Q・W1F：壊れない（QA）・読める・そろっている の再発止め。
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as M from '../src/island/p1/model';
import { loadKeep } from '../src/island/p1/savekeep';
import { repairTop, saveNewer, SAVE_V_MAX } from '../src/island/p1/savefix';

/* eslint-disable @typescript-eslint/no-explicit-any */
const fixture = (f: string) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');
/** 手元にある場面ごとのセーブ（CI には無い：あれば足す） */
const QA = '/mnt/user-data/outputs/succ-q/saves/v1';
const qaSaves = ['c1_m3', 'u1_mid', 'r1_mid', 'e1_mid'].filter((n) => existsSync(`${QA}/${n}.json`)).map((n) => readFileSync(`${QA}/${n}.json`, 'utf8'));

function played(days: number, tier: 'C' | 'U' = 'C', sector = 'c1') {
  const s = M.newP1(7, tier, sector);
  for (let d = 0; d < days; d++) M.step(s);
  return M.serializeP1(s);
}
/** 読んで、画面が開いた直後の計算と 35 日を回す（月の締めを通る） */
function runs(json: string) {
  const s = M.deserializeP1(json);
  expect(s).not.toBeNull();
  M.stageCaps(s!);
  M.market(s!);
  for (let d = 0; d < 35; d++) M.step(s!);
  expect(Number.isFinite(s!.money)).toBe(true);
  return s!;
}

describe('R7-03：セーブの読み込みの守り', () => {
  const healthy = [fixture('save-before-sales1.json'), played(40), ...qaSaves];
  it('ふつうのセーブ（古い版を含む）は、守りがあってもなくても同じに読める', () => {
    for (const j of healthy) {
      const a = M.deserializeP1(j);
      const b = M.deserializeP1(j, false);
      expect(a).not.toBeNull();
      expect(M.serializeP1(a!)).toBe(M.serializeP1(b!));
    }
  });
  it('欠けた・null・型ちがいの項目は補って、止まらずに遊べる', () => {
    const base = JSON.parse(played(40));
    const cases: [string, (o: any) => void][] = [
      ['rivals 欠け', (o) => delete o.rivals],
      ['staff 欠け', (o) => delete o.staff],
      ['shops 欠け', (o) => delete o.shops],
      ['buildings null', (o) => (o.buildings = null)],
      ['routes 型ちがい', (o) => (o.routes = {})],
      ['missions null', (o) => (o.missions = null)],
      ['stock 欠け', (o) => delete o.stock],
      ['tablets 型ちがい', (o) => (o.tablets = {})],
      ['tier 型ちがい', (o) => (o.tier = 1)],
      ['buyTrip 型ちがい', (o) => (o.buyTrip = 0)],
      ['pol 型ちがい', (o) => (o.pol = [])],
      ['cards 型ちがい', (o) => (o.cards = 3)],
      ['unitsU NaN', (o) => (o.unitsU = 'x')],
    ];
    for (const [how, f] of cases) {
      const o = structuredClone(base);
      f(o);
      expect(() => runs(JSON.stringify(o)), how).not.toThrow();
    }
  });
  it('日付・資金が壊れたセーブは読めない（控えを残して新しく始める側へ）', () => {
    const base = JSON.parse(played(5));
    expect(M.deserializeP1(JSON.stringify({ ...base, day: undefined }))).toBeNull();
    expect(M.deserializeP1(JSON.stringify({ ...base, money: 'x' }))).toBeNull();
  });
  it('repairTop：移し替えが埋める項目・null でよい項目には触らない', () => {
    const o: any = { rp: undefined, lab: null, dev: null, routes: 'x' };
    delete o.rp;
    const fixed = repairTop(o, { rp: 3, lab: null, dev: [], routes: [] }, { required: new Set(['rp', 'lab', 'dev', 'routes']), nullable: new Set(['lab']), migrated: new Set(['rp']) });
    expect(fixed.sort()).toEqual(['dev', 'routes']);
    expect('rp' in o).toBe(false);
  });
  it('版が新しいセーブは「新しい」と分かり、控えも上書きもしない', () => {
    const raw = JSON.stringify({ ...JSON.parse(played(1)), v: SAVE_V_MAX + 1 });
    expect(saveNewer(raw)).toBe(SAVE_V_MAX + 1);
    expect(saveNewer(played(1))).toBeNull();
    expect(saveNewer('{')).toBeNull();
    const m = new Map<string, string>([['k', raw]]);
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null };
    const r = loadKeep(store, 'k', M.deserializeP1, 1, saveNewer);
    expect(r).toEqual({ state: null, broken: null, newer: SAVE_V_MAX + 1 });
    expect([...m.keys()]).toEqual(['k']);
  });
});

describe('R7-07：2 つの画面で同じセーブ', () => {
  it('ほかの画面があとから書いたら stale になる（自分が書いたあとは stale でない）', async () => {
    const { saveMark } = await import('../src/island/p1/savekeep');
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    const a = saveMark(store, 'k', 'a');
    const b = saveMark(store, 'k', 'b');
    expect(a.stale()).toBe(false);
    a.wrote();
    expect(a.stale()).toBe(false);
    // B は A が書く前に開いた：A が書いたあとは古い
    expect(b.stale()).toBe(true);
    const c = saveMark(store, 'k', 'c');
    expect(c.stale()).toBe(false);
  });
});

describe('R7-05：毎コマの処理で例外が出ても止まらない', () => {
  const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
  it('frame は try … finally で次のコマを呼び、例外では保存を止める', () => {
    const f = main.slice(main.indexOf('function frame(now: number)'), main.indexOf('function frameBody('));
    expect(f).toMatch(/try \{[\s\S]*frameBody\(now\)[\s\S]*catch[\s\S]*stopSave\('error'\)[\s\S]*finally \{\s*requestAnimationFrame\(frame\)/);
    expect(main).toMatch(/function save\(\) \{\s*if \(saveStop\) return;/);
  });
});

describe('R7-06：ランクアップの災害の演出の途中で読み直す', () => {
  const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
  it('会話も画面も無いときの確かめ（sectorChecks）で、まだの演出を出し直してから到着の案内へ', () => {
    const f = main.slice(main.indexOf('function sectorChecks()'), main.indexOf('const lands: [Tier'));
    // 演出のあとは、章の場面（まだ見ていない物）をはさんでから到着の案内へ（束 Q-2d の重ねで足した）
    expect(f).toMatch(/const rs = pendingReset\(s\);\s*if \(rs\) \{[\s\S]*playDisaster\(root, s, rs,[\s\S]*arrive\(target,[\s\S]*true\)\)?;/);
    // 演出のあとの到着の案内が待っているあいだ、もう 1 つ重ねて出さない
    expect(f).toContain('if (!talkQ.length) showIntro(introPages(s));');
  });
});

describe('R7-08：横持ちの札', () => {
  it('札の CSS と時間を止める条件が同じ高さ・向き', async () => {
    const { ROTATE_QUERY } = await import('../src/island/p1/rotateq');
    const css = readFileSync(new URL('../src/island/uix/screens/rotate.css', import.meta.url), 'utf8');
    expect(css).toContain(`@media ${ROTATE_QUERY}`);
    const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
    // 題の画面・石板を読んでいるあいだの止め方（束 Q-2g・2b）が前に付いても、横持ちの札は同じ組の頭にいる
    expect(main).toMatch(/const uiHold = \(\) => (titleUp \|\| tabletOpen\(\) \|\| \()?!s\.digRun && \(rotateHeld\(\) \|\|/);
  });
});

describe('R7-09・R4-16：下の帯の名前が重ならない', () => {
  it('グループと部門の名前（英語と日本語）がそれぞれ別々', async () => {
    const { vi } = await import('vitest');
    const g = globalThis as { MCW_LANG?: string };
    for (const lang of ['ja', 'en']) {
      g.MCW_LANG = lang;
      vi.resetModules();
      const D = await import('../src/island/p1/data');
      const names = [...D.DEPT_GROUPS.map((x) => x.name), ...D.DEPTS.map((d) => d.short ?? d.name)];
      expect(new Set(names).size, `${lang}: ${names.join(',')}`).toBe(names.length);
    }
    delete g.MCW_LANG;
    vi.resetModules();
  });
});

describe('R4-16：他社の名前は今の言葉で', () => {
  it('順位の行に他社の id が入り、出すときは id から引く（古い記録は残った名前）', () => {
    const s = M.newP1(3);
    const rows = M.areaRanking(s, 100, Object.fromEntries(s.rivals.map((r) => [r.id, 50])));
    const rv = rows.find((r) => !r.me)!;
    expect(rv.id).toBeTruthy();
    expect(M.rankName({ ...rv, name: '古い名前' })).toBe(rv.name);
    expect(M.rankName({ name: '古い名前', sales: 1, me: false })).toBe('古い名前');
  });
});

describe('R7-04・R4-12：部門の帯は 1 行で、パネルのキーは縮めない', () => {
  it('部長のキーと次の節目だけが縮む', () => {
    const css = readFileSync(new URL('../src/island/uix/screens/c-skin.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.isl-dband :is\(\.isl-dband-name, \.isl-dband-lv, \.isl-dband-go\) \{\s*flex: none;/);
    expect(css).toMatch(/button\.isl-dband-lead \{\s*flex: 0 1 auto;\s*min-width: 44px;\s*overflow: hidden;/);
  });
});

describe('R7 の付録：保存できないときは知らせる', () => {
  it('save() の失敗は 30 秒に 1 回まで、次の番でお知らせを出す', () => {
    const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
    const f = main.slice(main.indexOf('function save() {'), main.indexOf('let saveFailed = 0;'));
    expect(f).toMatch(/catch \{[\s\S]*if \(now - saveFailed > 30000\) setTimeout\(\(\) => toast\(t\('保存できません。/);
  });
});

describe('R4-07・R4-08：読める数字', () => {
  const css = (f: string) => readFileSync(new URL(`../src/island/uix/${f}`, import.meta.url), 'utf8');
  it('紙の上の良い知らせは濃い緑（広い #isl-ui .is-good より強い決まり）', () => {
    expect(css('screens/report.css')).toMatch(/#isl-ui :is\(\.uxs-rp-page, \.uxp-paper\) \.is-good \{\s*color: #0f6e40;/);
  });
  it('桁の窓：頭の 0 は出さず、区切りは数字と同じ明るさ', () => {
    const p = css('parts.css');
    expect(p).toMatch(/\.ux-odo-d\.is-lead > span \{ visibility: hidden; \}/);
    expect(p).toMatch(/\.ux-odo-sep \{[^}]*color: var\(--ux-paper\);/);
  });
});

describe('R4-13・R4-14：古い見た目の字の大きさ', () => {
  const skin = readFileSync(new URL('../src/island/uix/screens/c-skin.css', import.meta.url), 'utf8');
  it('ブランド力・炎上の札・場所の見込み・目標との比べは 16px（1rem）', () => {
    expect(skin).toMatch(/\.isl-sheet-body:has\(> \.isl-brand-top\) :is\(h3, p, small, li, b, span\)[^{]*,\s*html\.is-uxc #isl-ui \.isl-flame :is\(h3, p, small, b\) \{\s*font-size: 1rem;/);
    expect(skin).toMatch(/:is\(\.isl-site-head small, \.isl-site-row, \.isl-cv-bullet\) \{\s*font-size: 1rem;/);
  });
  it('炎上の札に絵文字の 🙇・🧯 を使わない', () => {
    const cs = readFileSync(new URL('../src/island/p1/csui.ts', import.meta.url), 'utf8');
    expect(cs).not.toMatch(/🙇|🧯/);
  });
});

describe('R4-19：文字 130% の上の帯', () => {
  it('スマホの 130% では日付と計画中を短い言い方に（長い・短いの 2 つを持つ）', () => {
    const hud = readFileSync(new URL('../src/island/uix/screens/hud.ts', import.meta.url), 'utf8');
    expect(hud).toContain("dateShort.textContent = day ? `${day.month}/${day.day}` : dt;");
    const css = readFileSync(new URL('../src/island/uix/screens/hud.css', import.meta.url), 'utf8');
    expect(css).toMatch(/html\.is-uxc\.is-t130 #isl-ui\.uxm-on \.uxm-date \.uxm-long \{ display: none; \}/);
  });
});

describe('R4-15：最初から は危ない操作の形', () => {
  // 束 R（R6a）：セーブは設定の一覧の窓。「最初から」は危ないキー（赤）で、押すと確かめの窓
  it('セーブの窓の「最初から」は危ない操作の形', () => {
    const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
    const f = main.slice(main.indexOf('function openSettingsUx('), main.indexOf('function restart()'));
    expect(f).toMatch(/label: t\('最初から', 'Start over'\), danger: true, confirm: t\('いまの会社は消えます。'/);
    const sys = readFileSync(new URL('../src/island/uix/screens/sys.ts', import.meta.url), 'utf8');
    expect(sys).toContain("kind: r.danger ? 'danger' : 'weak'");
  });
});

describe('R4-05：横に送れる列の端の印', () => {
  it('edgeState：隠れた向きだけ', async () => {
    const { edgeState } = await import('../src/island/uix/screens/hscroll');
    expect(edgeState(0, 548, 342)).toEqual({ l: false, r: true });
    expect(edgeState(100, 548, 342)).toEqual({ l: true, r: true });
    expect(edgeState(206, 548, 342)).toEqual({ l: true, r: false });
    expect(edgeState(0, 300, 342)).toEqual({ l: false, r: false });
  });
  it('部分の切り替え・建築の種類・決算書の四半期に付ける', () => {
    const src = (f: string) => readFileSync(new URL(`../src/island/uix/screens/${f}`, import.meta.url), 'utf8');
    expect(src('together.ts')).toContain('edgeHint(jump);');
    expect(src('build.ts')).toContain('edgeHint(cats);');
    // 束 R（R6a）：決算書の四半期は、前・次のキーで送る（横に送る列は無くした）
  });
});

describe('R4-09：カードの主のキーは 1 行', () => {
  it('カードの下の帯は折り返し、注記もキーも幅いっぱい', () => {
    const css = readFileSync(new URL('../src/island/uix/screens/d-card.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.uxd-card > \.uxp-foot \{[^}]*flex-wrap: wrap;/);
    expect(css).toMatch(/\.uxd-card > \.uxp-foot \.uxp-foot-main \{\s*flex: 1 1 100%;/);
  });
});

describe('R4-20：札を開いているときのお知らせ', () => {
  it('札・窓のあいだは 1 枚だけ（前の分は数の札「+N」。W7F で「（ほか N 件）」の字から替えた）', () => {
    const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
    expect(main).toMatch(/const crowded = sheetOpen\(\) \|\| !!root\.querySelector\('\.isl-modal'\);[\s\S]*?h\('b', 'isl-toast-more ux-num', `\+\$\{more\}`\)/);
  });
});
