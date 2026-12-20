// 束 R（読みやすさ）R1：窓の階層の部品（uix/win.ts・win.css。class の頭は uxv-）と、その見本のトロフィー。
// 一覧の 1 行は 絵・名前・数字 1 つ・状態の印 1 つだけ・説明の窓は 2 文まで（1 文 30 字まで）・表は 5 行まで・棚の札は 絵＋名前（＋印）だけ。
// CSS は html.is-uxc の内側・角なし・日本語 16px 以上・押せる物 44px 以上（行は 48px）・字の後ろに模様を敷かない。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FACTS_MAX, INFO_IN_MS, INFO_LINES_MAX, INFO_LINE_MAX, INFO_OUT_MS, INFO_SIDE_AT, infoLineIssues, keepVisible, sideFits, sidePlace } from '../src/island/uix/win';
import { TROPHIES } from '../src/island/p1/trophy';

const src = (f: string) => readFileSync(new URL(`../src/island/${f}`, import.meta.url), 'utf8');
const noComment = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const WIN = src('uix/win.ts');
const CSS = noComment(src('uix/win.css'));
/** 関数の本体（次の export まで） */
const body = (code: string, head: string) => {
  const a = code.indexOf(head);
  const b = code.indexOf('\nexport ', a + 1);
  return code.slice(a, b < 0 ? undefined : b);
};

describe('説明の窓の文の決まり（2 文まで・1 文 30 字まで）', () => {
  it('合っていれば空・こえたら理由を返す（開発のときだけ console.warn。本番では何もしない）', () => {
    expect(INFO_LINES_MAX).toBe(2);
    expect(INFO_LINE_MAX).toBe(30);
    expect(infoLineIssues([])).toEqual([]);
    expect(infoLineIssues(['はじめて事業部長を置き、部門を任せる'])).toEqual([]);
    expect(infoLineIssues(['あ', 'い', 'う'])).toHaveLength(1);
    expect(infoLineIssues(['あ'.repeat(31)])).toHaveLength(1);
    // 空白は数えない・英語の文には字数の決まりを当てない
    expect(infoLineIssues(['あ '.repeat(30)])).toEqual([]);
    expect(infoLineIssues(['Conquer the Epic lands with no division head, on your own orders'])).toEqual([]);
    const info = body(WIN, 'export function uxInfo(');
    expect(info).toContain('if (!o.long && import.meta.env.DEV) {');
    expect(info).toContain("console.warn('[uxInfo] max 2 lines, 30 chars each'");
  });
  it('トロフィーの条件の文は、どれも説明の窓の決まりの中（日本語）', () => {
    for (const d of TROPHIES) expect(infoLineIssues([d.cond()]), d.id).toEqual([]);
  });
  it('数字の表は 5 行まで（こえた分は出さない）', () => {
    expect(FACTS_MAX).toBe(5);
    expect(body(WIN, 'export function uxFacts(')).toContain('rows.slice(0, FACTS_MAX)');
  });
});

describe('置き場所（DOM なしの芯）', () => {
  it('PC：一覧の右に空きがあれば右、無ければ左、どちらも無ければ画面の右端に重ねる', () => {
    expect(INFO_SIDE_AT).toBe(900);
    expect(sidePlace({ left: 50, right: 810 }, 1280)).toEqual({ left: 818, width: 400 });
    expect(sidePlace({ left: 50, right: 1000 }, 1280)).toEqual({ left: 872, width: 400 });
    expect(sidePlace({ left: 0, right: 0 }, 300)).toEqual({ left: 8, width: 284 });
    // 右に空きが無く、札の左に空きがあれば左に並べる（札が右寄りの画面）
    expect(sidePlace({ left: 500, right: 1100 }, 1280)).toEqual({ left: 92, width: 400 });
    expect(sidePlace({ left: 360, right: 1100 }, 1280)).toEqual({ left: 8, width: 344 });
    // 左も 320px に足りなければ、今までどおり右端に重ねる
    expect(sidePlace({ left: 300, right: 1100 }, 1280)).toEqual({ left: 872, width: 400 });
  });
  it('PC：右にも左にも窓の幅ぶん（320px）の空きが無ければ、横に置かず下から出す（一覧の数字を隠さない）', () => {
    expect(sideFits({ left: 50, right: 810 }, 1280)).toBe(true);
    expect(sideFits({ left: 500, right: 1100 }, 1280)).toBe(true);
    // 札が広い画面（進出の確かめ・担当の任命・お店）：左右とも 320px に足りない → 下から
    expect(sideFits({ left: 204, right: 960 }, 1280)).toBe(false);
    expect(sideFits({ left: 300, right: 1100 }, 1280)).toBe(false);
    // 一覧の板が見つからないときは、今までどおり横
    expect(sideFits(null, 1280)).toBe(true);
    // スマホの幅は、いつも下から
    expect(sideFits({ left: 0, right: 0 }, 800)).toBe(false);
    // 置き場所を決める前に、横に置けるかを見る
    expect(WIN).toContain('const side = typeof innerWidth === \'number\' && sideFits(');
  });
  it('スマホ：選んだ行が説明の窓に隠れるときだけ、隠れない所まで一覧を送る', () => {
    expect(keepVisible(300, 500)).toBe(0);
    expect(keepVisible(600, 500)).toBe(112);
    expect(keepVisible(490, 500)).toBe(2);
  });
});

describe('部品の形', () => {
  it('一覧の 1 行：絵・名前・数字 1 つ・状態の印 1 つ（と、行のその場のキー 1 つ・▶）だけ。行の全体が押せる', () => {
    const row = body(WIN, 'export function uxRow(');
    const kids = [...row.matchAll(/el\('(?:span|i)\.(uxv-[\w-]+)'/g)].map((m) => m[1]);
    expect(kids).toEqual(['uxv-ico', 'uxv-name', 'uxv-key', 'uxv-go']);
    expect(row).toContain("uxpNum(String(o.value), 'uxv-val')");
    expect(row).toContain('lampEl(o.lamp)');
    expect(row).toContain("{ role: 'button', tabindex: 0, ...(o.attrs ?? {}) }");
    expect(row).toContain('press(row, () => {');
    // 開いている窓の行をもう一度押したら閉じる
    expect(row).toContain('if (current && current.from === row) return current.close();');
  });
  it('棚の札（grid）は 絵＋名前（＋印）だけ：数字と行のキーは外す', () => {
    expect(body(WIN, 'export function uxRows(')).toContain("if (o.grid) for (const r of rows) r.querySelectorAll(':scope > .uxv-val, :scope > .uxv-key').forEach((x) => x.remove());");
    expect(CSS).toMatch(/\.uxv-rows\.is-grid \{[^}]*grid-template-columns: repeat\(auto-fill, minmax\(max\(100px, calc\(\(100% - 40px\) \/ 6\)\), 1fr\)\)/);
  });
  it('説明の窓は選ぶ引き出しの上に作る（目印 .isl-picker：時間が止まる・手引きが待つ）。1 度に 1 つ。キーは主 1・弱 1 まで', () => {
    const info = body(WIN, 'export function uxInfo(');
    expect(info).toContain('const d: UxpDrawer = uxpDrawer({');
    expect(info).toContain('if (current) current.drop();');
    expect(info).toContain("decide: o.main ? { label: o.main.label");
    expect(info).toContain("kind: 'weak', cls: 'uxv-side'");
    expect(info).toContain('mark(from, true);');
    expect(info).toContain('mark(from, false);');
    // 3 段目：確かめの窓（説明の窓の上）
    expect(info).toContain("el('div.uxp-drawer-over.uxv-confirm'");
    // 「？」は長い説明の置き場（字数の決まりを当てない）
    expect(body(WIN, 'export function uxHelp(')).toContain('uxInfo({ title, lines, long: true');
  });
  it('出る 200ms・しまう 150ms。動きを減らすときは出すだけ', () => {
    expect([INFO_IN_MS, INFO_OUT_MS]).toEqual([200, 150]);
    expect(CSS).toContain('animation-duration: 200ms;');
    expect(CSS).toContain('animation-duration: 150ms;');
    expect(CSS).toMatch(/html\.is-uxc\.is-calm \.uxv-info \.uxp-drawer-box,[\s\S]*?animation: none;/);
  });
});

describe('CSS の決まり（win.css）', () => {
  const flat = CSS.replace(/@(media|supports)[^{]*\{/g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  it('セレクタは全部 html.is-uxc の内側。頭は uxv-（土台の uxp-・ux- は使ってよい）。@keyframes も uxv-', () => {
    for (const m of flat.matchAll(/(^|\})\s*([^{}@]+)\{/g)) for (const sel of m[2].split(',')) if (sel.trim()) expect(sel.trim()).toMatch(/^html\.is-uxc[ .:]/);
    for (const m of CSS.matchAll(/\.(ux[a-z]*-[\w-]+)/g)) expect(m[1]).toMatch(/^(uxv|uxp|ux)-/);
    for (const m of CSS.matchAll(/@keyframes\s+([\w-]+)/g)) expect(m[1]).toMatch(/^uxv-/);
    // uxv- は win.css だけ（ほかの画面は部品を使う。自分の画面の窓を作らない）
    const others = ['uix/sparts.css', 'uix/parts.css', 'uix/screens/h-screens.css'].filter((f) => /\.uxv-[\w-]/.test(noComment(src(f))));
    expect(others).toEqual([]);
  });
  it('角なし・ぼかさない・字の後ろに模様を敷かない', () => {
    expect(CSS).not.toMatch(/border-radius\s*:\s*[1-9.]/);
    expect(CSS).not.toMatch(/backdrop-filter|filter\s*:\s*(blur|drop-shadow)/);
    expect(CSS).not.toMatch(/repeating-linear-gradient|--ux-dz/);
  });
  it('日本語は 16px 以上（字の大きさは --ux-t1 か 16px 以上）・行は 48px・「？」は 44px 以上', () => {
    for (const m of CSS.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)) expect(Number(m[1]) * (m[2] === 'rem' ? 16 : 1)).toBeGreaterThanOrEqual(16);
    expect(CSS).toMatch(/\.uxv-row \{[^}]*min-height: 48px;/);
    expect(CSS).toMatch(/\.uxv-help \{[^}]*min-width: 44px;[^}]*min-height: 44px;/);
  });
  it('選んだ行は 色・枠・▶ の向き の 3 つで示す。スマホの説明の窓は画面の半分まで', () => {
    expect(CSS).toMatch(/\.uxv-row\.is-sel \{[^}]*background: var\(--ux-k3\);[^}]*var\(--ux-amber\)/);
    expect(CSS).toMatch(/\.uxv-row\.is-sel > \.uxv-go \{[^}]*transform: rotate\(90deg\);/);
    expect(CSS).toMatch(/\.uxv-info \.uxp-drawer-box \{[^}]*max-height: 50dvh;/);
  });
  it('土台といっしょに読む（boot.ts）', () => {
    expect(src('uix/boot.ts')).toContain("import './sparts.css';\nimport './win.css';");
  });
});

describe('見本：トロフィー', () => {
  const TR = src('uix/screens/trophy.ts');
  it('1 段目は記章の棚（絵と名前だけ）・頭は取った数と計器と「？」。注記の文は出さない', () => {
    const open = body(TR, 'export function openTrophiesUx(');
    expect(open).toContain('uxRows(rows, { grid: true');
    expect(open).toContain('uxHelp(');
    expect(open).not.toMatch(/uxh-note|d\.cond\(\)/);
  });
  it('記章を押すと説明の窓：条件の 1 文・表（取った日／ゲームの何か月目／名前の由来）。まだの物は条件だけ・キーは無し', () => {
    const info = TR.slice(TR.indexOf('function trophyInfo('), TR.indexOf('export function openTrophiesUx('));
    expect(info).toContain('lines: [d.cond()],');
    expect(info).toContain('facts: r');
    expect(info).toContain(': undefined,');
    expect(info).not.toMatch(/main:|side:/);
  });
  it('取ったときの帯を押すと、棚が開いてその記章の説明の窓', () => {
    expect(TR).toContain("e.addEventListener('click', () => (focusNext = d.id));");
    expect(TR).toContain('if (focusNext) {');
  });
});

describe('同じ形：教えの図鑑・遺物の展示館', () => {
  const HE = src('uix/screens/hero.ts');
  const TR = src('uix/screens/trophy.ts');
  it('教えの図鑑：要点 1 つ（受け継いだ数）と一覧（型の印＋教えの名前）。押すと説明の窓（教えの言葉・もと・だれから・いつ）。注記は「？」へ', () => {
    const open = body(HE, 'export function openLessonsUx(');
    expect(open).toContain("el('div.isl-modal.isl-ls-modal.uxh-lsm')");
    expect(open).toContain('ico: typeMark(r.type),');
    expect(open).toContain('name: x?.name ?? H.heroName(r.hero),');
    expect(open).toContain("[t('だれから', 'From'), H.heroName(r.hero)],");
    expect(open).toContain('uxHelp(');
    expect(open).not.toMatch(/uxh-note/);
    // 説明の窓は図鑑の窓の中に出す（図鑑の上に重なる。Esc は説明の窓から閉じる）
    expect(open).toContain('const info = (o: Parameters<typeof uxInfo>[0]) => uxInfo({ ...o, root: m });');
  });
  it('展示館：上は数字 2 つ（価値・来館）と「くわしく」。入館料・節目・推移は「くわしく」の窓、価値の式は「？」。枠は絵と名前だけ', () => {
    const scr = TR.slice(TR.indexOf('function museumScreen('), TR.indexOf('function museumHelp('));
    expect(scr.match(/uxpStat\(/g)).toHaveLength(2);
    expect(scr).toContain("uxKey(el('b', t('くわしく', 'Details')), (b) => museumInfo(ctx, b)");
    expect(scr).toContain('uxRows(rows, { grid: true })');
    expect(scr).not.toMatch(/uxh-note|uxpBars|MB\.fee/);
    const more = TR.slice(TR.indexOf('function museumInfo('), TR.indexOf('function relicInfo('));
    for (const x of ['MB.fee', 'H.museumMarks(s)', 'H.museumKnown(s)', 'H.museumHist(s.reports)', 'uxpBars(']) expect(more, x).toContain(x);
    // 飾った枠は説明の窓（入れ替える＝選ぶ引き出し・外す）、空いた枠はそのまま選ぶ引き出し
    expect(scr).toContain('onPick: (r) => (id != null ? relicInfo(ctx, k, id, r) : pickRelic(ctx, k)),');
  });
  it('たたむ型（答えの 1 行）は、手を打つ物の無いトロフィー・展示館には当てない', () => {
    const spec = src('uix/screens/foldspec.ts');
    expect(spec).not.toMatch(/^\s*trophy:/m);
    expect(spec).not.toMatch(/^\s*museum:/m);
  });
  it('窓（.isl-modal）の直下に置いても、窓の枠の形が付かない', () => {
    expect(CSS).toMatch(/\.uxp-drawer\.uxv-info \{[^}]*border: 0;[^}]*border-radius: 0;/);
  });
});
