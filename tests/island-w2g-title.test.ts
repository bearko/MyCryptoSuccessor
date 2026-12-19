// 束 Q・W2G：題の画面と、起動の見え方（docs/ISLAND_UIX.md「画面：題の画面」）。
// 最初の絵が JS を待たずに出ること・題の画面が最初の絵を引き継ぐこと・題の画面のあいだ本体が始まらないこと・
// ［はじめる］のあと、町の全景の上で最初の会話が出る（建築の一覧を先に開かない）こと・点検の道具が題の画面を通れること。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TUT } from '../src/island/p1/tut';
import { contLine, titleMode } from '../src/island/uix/screens/title';
import { uxo } from '../src/island/uix/screens/o-slots';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const MAIN = read('src/island/p1/main.ts');
const ENTRY = read('src/island/main.ts');
const HTML = read('index.html');
const TITLE = read('src/island/uix/screens/title.ts');
// 束 Q（W4D）：クレジットの中身は creditLines（エンディングのスタッフロールと同じ物）
const CREDITS = TITLE;
const CSS = read('src/island/uix/screens/title.css').replace(/\/\*[\s\S]*?\*\//g, '');

describe('最初の絵（index.html）', () => {
  it('JS と CSS を待たずに、暗い地・題字・読み込みの印が出る（白い画面を出さない）', () => {
    const head = HTML.slice(0, HTML.indexOf('</head>'));
    expect(head).toMatch(/<style>[\s\S]*html,body\{margin:0;background:#0b0d17\}/);
    const body = HTML.slice(HTML.indexOf('<body'));
    // 最初の絵は body のいちばん先（canvas と本体の script より前）
    expect(body.indexOf('id="isl-splash"')).toBeGreaterThan(0);
    expect(body.indexOf('id="isl-splash"')).toBeLessThan(body.indexOf('<canvas'));
    // 題字は HTML の中に直接（ビルドで data: の URL に替わる）・大きさを先に決める（位置がずれない）
    expect(body).toMatch(/<img class="sp-logo" src="__LOGO__" width="240" height="64"/);
    expect(read('vite.config.ts')).toContain("html.replace('__LOGO__', `data:image/png;base64,");
    // 動きを減らす設定では、読み込みの印もまたたかない
    expect(head).toContain('@media (prefers-reduced-motion:reduce){#isl-splash .sp-bar i{animation:none!important}}');
    expect(head).toContain('<meta name="theme-color" content="#0b0d17" />');
  });
  it('読み込みの印は進む（2：入口が動いた → 4：本体が動いた → 題の画面）。入口の import の形は前のまま', () => {
    expect(ENTRY).toContain('step(2);');
    expect(MAIN).toContain("document.getElementById('isl-splash')?.setAttribute('data-n', '4');");
    expect(ENTRY).toContain("const start = () => (q.get('test') === '2' && q.get('mode') === 'free' ? import('./free') : import('./p1/main'));");
    expect(ENTRY).toContain("const loadUx = () => import('./uix/boot').then(() => import('./uix/screens/s-boot'));");
    expect(ENTRY).toContain('else loadUxRetry().then(start).catch(fail);');
  });
});

describe('題の画面（uix/screens/title.ts）', () => {
  it('差し込み口：s-boot が入れ、本体は地図と帯がそろってから 1 行で渡す', () => {
    expect(Object.keys(uxo)).toEqual([]);
    expect(read('src/island/uix/screens/s-boot.ts')).toContain('uxo.title = openTitleUx;');
    expect(MAIN).toContain('return uxo.title({ splash: document.getElementById(\'isl-splash\'), skip, cont: titleCont(), version, play: startPlay, restart: () => (restart(), startPlay()) });');
    expect(MAIN).toMatch(/\.catch\(\(\) => undefined\)\n {2}\.then\(bootReady\);/);
    // 地図の絵と書体が届くのを少し待ってから出す（題の画面の中で町が描き足されたり、字が入れ替わったりしない。上限 2.5 秒）
    expect(MAIN).toContain('if ((fontsOk && !loading()) || performance.now() - t0 > TITLE_WAIT_MS) return void showTitle(false);');
    expect(MAIN).toContain('const TITLE_WAIT_MS = 2500;');
    expect(read('vite.config.ts')).toContain("rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true");
    // 画面の束は本体のモジュールを読まない
    for (const m of TITLE.matchAll(/^import (type )?[^;]*? from '([^']+)';/gms)) if (/^\.\.\/\.\.\//.test(m[2]) && !m[1]) expect(m[2]).toBe('../../../i18n');
  });
  it('セーブが無ければ［はじめる］、あれば［つづきから］（町・年月・順位）と［はじめから］', () => {
    expect(titleMode({ cont: null })).toBe('start');
    expect(titleMode({ cont: { town: 'タオックス', year: 1, month: 3, rank: 2 } })).toBe('continue');
    expect(contLine({ town: 'タオックス', year: 1, month: 3, rank: 2 })).toBe('タオックス · 1 年目 3 月 · エリア 2 位');
    expect(contLine({ town: 'タオックス', year: null, month: null, rank: null })).toBe('タオックス · 開業準備');
    expect(MAIN).toContain("if (tutOf(s) === 0 && !s.buildings.some((b) => b.owner === 'me')) return null;");
    // ［はじめから］は確かめてから（危ない操作の見た目）
    expect(TITLE).toContain("{ kind: 'danger', attrs: { 'data-title': 'restart' } }");
  });
  it('ひと言・クレジット・版・言語・音・曲', () => {
    expect(TITLE).toContain("t('偉人たちと会社を育てる。最後に経営を託されるのは、あなた。'");
    expect(read('docs/PLATFORM.md')).toContain('最後に経営を託されるのは、あなた。');
    for (const k of ['My Crypto Heroes（© MCH Co.,Ltd.）', 'こじもこ', 'SIL Open Font License 1.1', '非公式の二次創作']) expect(CREDITS).toContain(k);
    expect(TITLE).toContain('creditLines()');
    expect(TITLE).toContain("uxScene('title')");
    expect(TITLE).toContain('setLang(isEn ? ');
    expect(TITLE).toContain('uxSetVol({ mute: !on })');
    expect(TITLE).toContain('`v${v.version}`');
  });
  it('CSS：管制卓の決まり（html.is-uxc の内側・角を丸めない・字は 16px 以上・class と動きの名前は uxo-）', () => {
    const flat = CSS.replace(/@(media|supports)[^{]*\{/g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
    for (const m of flat.matchAll(/(^|\})\s*([^{}@]+)\{/g)) for (const sel of m[2].split(',')) if (sel.trim()) expect(sel.trim()).toMatch(/^html\.is-uxc[ .:#]/);
    expect(CSS).not.toMatch(/border-radius\s*:\s*[1-9.]/);
    expect(CSS).not.toMatch(/backdrop-filter|blur\(/);
    for (const m of CSS.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)) expect(Number(m[1]) * (m[2] === 'rem' ? 16 : 1)).toBeGreaterThanOrEqual(16);
    for (const m of CSS.matchAll(/@keyframes\s+([\w-]+)/g)) expect(m[1]).toMatch(/^uxo-/);
    for (const m of CSS.matchAll(/\.(ux[a-z]-[\w-]+)/g)) expect(m[1]).toMatch(/^uxo-/);
    // 題字の位置と大きさは index.html の値のまま（題の画面の CSS では動かさない）
    expect(CSS).not.toContain('.sp-logo');
  });
});

describe('始まり方（p1/main.ts）', () => {
  it('題の画面のあいだ：時間は止まり、手引き・会話・カード・発掘の時計は動かない', () => {
    // 題の画面が出ていれば、ほかの条件（石板・発掘ほか）を見る前に止める
    expect(MAIN).toMatch(/const uiHold = \(\) => titleUp \|\| /);
    expect(MAIN).toContain('if (!titleUp) tutTick();');
    expect(MAIN).toMatch(/layout\(\);\n {2}if \(titleUp\) return;\n {2}sectorChecks\(\);/);
    expect(MAIN).toMatch(/modal: titleUp \|\| !!root\.querySelector\('\.isl-modal'\)/);
    expect(MAIN).toContain('if (titleUp || placing || menu || pop');
    expect(MAIN).toMatch(/if \(s\.digRun && !titleUp[ )&]/);
  });
  it('［はじめる］のあと：建築の一覧を先に開かない（最初の会話の最後のキーで開く）。手引きの最初の段の番号と id は変えない', () => {
    expect(MAIN).not.toContain("// 始めたばかりなら、建築の一覧を開いておく\nif (!s.buildings.some((b) => b.owner === 'me')) openBuildTab();");
    expect(MAIN).toContain("if (s.buildings.some((b) => b.owner === 'me') || tutOf(s) === 0) return;");
    expect(TUT[0].id).toBe('workshop');
    expect(TUT[0].intro?.pages.length).toBeGreaterThan(0);
    // 束 Q（W2A）：最初の会話の最後のキーは「空き地を見る」→ 地図の光る空き地へ（建築の一覧は開かない。押すとその場で建つ）
    const act = TUT[0].act;
    expect(Array.isArray(act) && act[1]).toBe('spot');
    expect(TUT[0].spot).toBe('workshop');
  });
  it('題の画面を出さない印（?title=0）・いつも出す印（?title=1）・同じタブの読み直し・確かめ用の口', () => {
    expect(MAIN).toContain("if (v === '0') return true;");
    expect(MAIN).toContain("if (v === '1') return false;");
    expect(MAIN).toContain('sessionStorage.setItem(TITLE_PASSED, \'1\');');
    expect(MAIN).toMatch(/title: \(\) => \{\n {4}if \(titleUp\) return false;/);
  });
});

describe('点検の道具（scripts/qa）', () => {
  it('セーブを入れて開く道具は、既定で題の画面を飛ばす。チュートリアルの通しと本番の確かめは、題の画面を押して通る', () => {
    const lib = read('scripts/qa/lib.mjs');
    expect(lib).toContain("if (!u.searchParams.has('title')) u.searchParams.set('title', title ? '1' : '0');");
    expect(lib).toContain('if (o.title) await passTitle(page);');
    expect(read('scripts/qa/tut-run.mjs')).toContain('title: true });');
    expect(read('scripts/qa/prod-smoke.mjs')).toContain("await page.waitForSelector('.uxo-title', { state: 'detached', timeout: 30_000 });");
  });
});

describe('ホーム画面のアイコンとリンクの絵（R10-17）', () => {
  it('manifest の色は板の色。アイコンは 192・512・丸く切られる用の 512 を別々に', () => {
    // アイコンは prebuild（scripts/sync-assets.mjs）が毎回作る（public/icons/ は .gitignore）
    expect(read('scripts/sync-assets.mjs')).toContain("readFileSync(join(root, 'public', 'island', 'b', 'workshop', 'rd.png'))");
    const m = JSON.parse(read('public/manifest.webmanifest'));
    expect(m.background_color).toBe('#0b0d17');
    expect(m.theme_color).toBe('#0b0d17');
    expect(m.icons.map((i: { src: string; purpose: string }) => `${i.src}:${i.purpose}`)).toEqual(['icons/icon-192.png:any', 'icons/icon-512.png:any', 'icons/icon-512-maskable.png:maskable']);
    // PNG の大きさ（IHDR）
    const size = (f: string) => {
      const b = readFileSync(new URL(`../public/${f}`, import.meta.url));
      return [b.readUInt32BE(16), b.readUInt32BE(20)];
    };
    expect(size('icons/icon-192.png')).toEqual([192, 192]);
    expect(size('icons/icon-512.png')).toEqual([512, 512]);
    expect(size('icons/icon-512-maskable.png')).toEqual([512, 512]);
  });
});
