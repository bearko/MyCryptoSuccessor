// 束 Q・W2G（R6-08・R7-10）：オフラインの保存を、遊び始めてから・小さく分けて。1 回の訪問で地図の絵まで保存する。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CORE, htmlBundles, splitPrecache } from '../scripts/precache';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SW = read('scripts/sw-template.js');
const CLIENT = read('src/island/swclient.ts');

const HTML = `<script type="module" crossorigin src="./assets/index-A.js"></script>
<link rel="preload" as="style" crossorigin href="./assets/boot-B.css">
<link rel="modulepreload" crossorigin href="./assets/main-C.js">`;

describe('保存する物の分け方（scripts/precache.ts）', () => {
  it('入口の HTML が読む束を拾う', () => {
    expect(htmlBundles(HTML).sort()).toEqual(['assets/boot-B.css', 'assets/index-A.js', 'assets/main-C.js']);
  });
  it('install（core）は起動の束・地面と道・題字・書体・アイコン。残り（later）は小さい順で、大きなアトラスは最後', () => {
    const files = [
      { f: 'index.html', size: 8000 },
      { f: 'assets/index-A.js', size: 9000 },
      { f: 'assets/boot-B.css', size: 150000 },
      { f: 'assets/main-C.js', size: 1200000 },
      { f: 'assets/tree-D.js', size: 55000 },
      { f: 'assets/dotgothic16-1-400-normal-E.woff2', size: 6000 },
      { f: 'island/tiles/grass.png', size: 900 },
      { f: 'island/story/logo@2x.png', size: 1800 },
      { f: 'island/b/workshop/rd.png', size: 30000 },
      { f: 'mch-atlas/hero-0.png', size: 1780000 },
      { f: 'mch-atlas/ext-2.png', size: 2070000 },
      { f: 'icons/icon-192.png', size: 9000 },
      { f: 'manifest.webmanifest', size: 440 },
    ];
    const { core, later } = splitPrecache(files, HTML);
    expect(core[0]).toBe('./');
    expect(core).not.toContain('index.html');
    for (const f of ['assets/index-A.js', 'assets/boot-B.css', 'assets/main-C.js', 'assets/dotgothic16-1-400-normal-E.woff2', 'island/tiles/grass.png', 'island/story/logo@2x.png', 'icons/icon-192.png', 'manifest.webmanifest']) expect(core).toContain(f);
    expect(later.map((x) => x[0])).toEqual(['island/b/workshop/rd.png', 'assets/tree-D.js', 'mch-atlas/hero-0.png', 'mch-atlas/ext-2.png']);
    // 何も落とさない（core と later で全部）
    expect(core.length - 1 + later.length).toBe(files.length - 1);
    expect(CORE.some((re) => re.test('island/b/workshop/rd.png'))).toBe(false);
  });
  it('町の絵（island/）も保存の対象（前は「使ったときだけ」で、1 回目の訪問の絵が残らなかった）', () => {
    expect(read('vite.config.ts')).toContain('/^island\\//');
    expect(read('vite.config.ts')).toContain("const shell = files.filter((f) => SHELL.some((re) => re.test(f)) && !/^assets\\/kit-/.test(f));");
  });
});

describe('サービスワーカー（scripts/sw-template.js）', () => {
  it('install は core を 1 つずつ（1 つ失敗しても全部やり直さない）。ハッシュの付いた束は HTTP のキャッシュを使い、ほかは確かめ直す', () => {
    expect(SW).toContain('.then((cache) => Promise.all(CORE.map((p) => keep(cache, p))))');
    expect(SW).not.toContain("cache: 'reload'");
    expect(SW).not.toContain('cache.addAll(');
    expect(SW).toContain("cache: /^assets\\//.test(path) ? 'default' : 'no-cache'");
  });
  it('ページから：seen（もう読んだ物を写す）と more（残りを約 300KB ずつ。残りの数を返す）', () => {
    expect(SW).toContain("if (d.type === 'seen' && Array.isArray(d.urls))");
    expect(SW).toContain("} else if (d.type === 'more') {");
    expect(SW).toContain("event.source.postMessage({ type: 'more', left, version: VERSION })");
  });
  it('この版の殻を先に見る（前の「使ったときに保存」の古い写しより先）。読めない絵は透明の仮の絵（割れた印を出さない）', () => {
    expect(SW).toContain(".open(SHELL)\n      .then((c) => c.match(req, { ignoreSearch: true }))");
    expect(SW).toContain("if (image) return new Response(BLANK, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });");
    // 1×1 の透明な PNG
    const b64 = /atob\('([^']+)'\)/.exec(SW)?.[1] ?? '';
    const png = Buffer.from(b64, 'base64');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(1);
    expect(png.readUInt32BE(20)).toBe(1);
    expect(png[25]).toBe(6); // RGBA
  });
  it('古い版の殻は activate で消す・すぐ引き継ぐ（古いサービスワーカーからの切り替わり）', () => {
    expect(SW).toContain(".filter((k) => k.startsWith('mcs-shell-') && k !== SHELL)");
    expect(SW).toContain('self.skipWaiting()');
    expect(SW).toContain('self.clients.claim()');
  });
});

describe('登録（src/island/swclient.ts）', () => {
  it('遊び始めてから（mcs:play のあと、手が空いたとき）。題の画面のまま 1 分でも登録する', () => {
    expect(read('src/island/main.ts')).toContain('if (import.meta.env.PROD) startSw();');
    expect(read('src/island/main.ts')).not.toContain("navigator.serviceWorker.register('./sw.js')");
    expect(CLIENT).toContain("addEventListener('mcs:play', () => setTimeout(go, 2000), { once: true });");
    expect(CLIENT).toContain('setTimeout(go, 60_000);');
    expect(read('src/island/p1/main.ts')).toContain("window.dispatchEvent(new Event('mcs:play'));");
  });
  it('隠れているあいだ・データを節約する設定では、残りの保存を休む。読んだ物の記録は 250 件で止めない', () => {
    expect(CLIENT).toContain('await visible();');
    expect(CLIENT).toContain('if (saveData()) return;');
    expect(CLIENT).toContain('performance.setResourceTimingBufferSize?.(2000);');
  });
});
