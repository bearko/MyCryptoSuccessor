/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { splitPrecache } from './scripts/precache';

/** Files the service worker keeps for offline play (core at install, the rest a little at a time while playing). Other files are cached on first use. */
const SHELL = [/^index\.html$/, /^assets\//, /^mch-atlas\//, /^icons\//, /^manifest\.webmanifest$/, /^mch\/Image\/(Icons|Characters|LandSectors)\//, /^island\//];
/** Writes dist/sw.js from scripts/sw-template.js with the precache lists and a content hash. */
function pwa(): Plugin {
  let outDir = 'dist';
  return {
    name: 'mcs-pwa',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
      const files = walk(outDir)
        .map((f) => relative(outDir, f).split(sep).join('/'))
        .filter((f) => f !== 'sw.js')
        .sort();
      // 段 UIX5a：新しい画面の束と分かれた書体のファイルも保存する（はじめて開いたあと、通信が無くても同じ見た目で遊べるように）。
      // 見本帳の kit（src/island/uix/kit.ts のチャンク）だけは、使ったときに覚える（sw-template.js の「初めて使ったときに保存」）
      const shell = files.filter((f) => SHELL.some((re) => re.test(f)) && !/^assets\/kit-/.test(f));
      const hash = createHash('sha256');
      for (const f of shell) hash.update(f).update(readFileSync(join(outDir, f)));
      const { core, later } = splitPrecache(
        shell.map((f) => ({ f, size: statSync(join(outDir, f)).size })),
        readFileSync(join(outDir, 'index.html'), 'utf8'),
      );
      const sw = readFileSync('scripts/sw-template.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__CORE__', JSON.stringify(core))
        .replace('__LATER__', JSON.stringify(later));
      writeFileSync(join(outDir, 'sw.js'), sw);
    },
  };
}

/**
 * 束 Q・W2E：あとから足す地図の絵（public/island/props/*.png・b/<id>/rd.png）の一覧を、組み立てのときに作る（virtual:island-art）。
 * 絵がまだ無いときに読みにいかない（404 を出さない）ため。絵が届いたら、組み立て直すだけで使われる
 */
function islandArt(): Plugin {
  const id = 'virtual:island-art';
  return {
    name: 'mcs-island-art',
    resolveId: (x) => (x === id ? `\0${id}` : null),
    load(x) {
      if (x !== `\0${id}`) return null;
      const root = 'public/island';
      const list: string[] = [];
      try {
        for (const f of readdirSync(join(root, 'props'))) if (f.endsWith('.png')) list.push(`props/${f}`);
        for (const d of readdirSync(join(root, 'b'))) for (const f of readdirSync(join(root, 'b', d))) if (f.endsWith('.png')) list.push(`b/${d}/${f}`);
      } catch {
        /* 絵のフォルダが無い（テストの一部）ときは空 */
      }
      return `export default new Set(${JSON.stringify(list.sort())});`;
    },
  };
}

/**
 * 段 UIX1a：新しい画面（方向 C「管制卓」）の書体（@fontsource/dotgothic16・@fontsource/jersey-10。SIL Open Font License。文は public/fonts/）。
 * unicode-range で分かれた woff2 を自前で配る（外部の CDN からは読まない）。古いブラウザ向けの woff は配らない：CSS から外す。
 * 書体は src/island/uix/boot.ts が読む。ブラウザは、画面に出た字を含むファイルだけを取りに行く（サービスワーカーは全部を事前に保存する）。
 */
function uxFonts(): Plugin {
  return {
    name: 'mcs-ux-fonts',
    enforce: 'pre',
    transform(code, id) {
      if (!/@fontsource[\\/][^?]+\.css/.test(id)) return null;
      return { code: code.replace(/,\s*url\([^)]*\.woff\)\s*format\('woff'\)/g, ''), map: null };
    },
  };
}

/**
 * 段 UIX5a：起動で読む束を、入口の HTML で先に取りにいく（`<link rel="modulepreload">`・CSS は `<link rel="preload" as="style">`）。
 * 入口（src/island/main.ts）は、新しい画面の値と部品（boot）→ 画面の束（s-boot）→ 本体（p1/main）→ 上と下の帯（mapui）の順に読む。
 * 読む順（JS を動かす順・CSS を当てる順）はそのままで、取りにいくのだけを並べて早める（いちばん大きい本体の JS が、前の束を待たずに届く）。
 * CSS は preload なので、当てるのは今までどおり入口が stylesheet を足したとき（重なりの順は変わらない）。
 */
const START = ['src/island/uix/boot.ts', 'src/island/uix/screens/s-boot.ts', 'src/island/p1/main.ts', 'src/island/uix/screens/mapui.ts'];
function startPreload(): Plugin {
  return {
    name: 'mcs-start-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return;
        const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
        const byFile = new Map(chunks.map((c) => [c.fileName, c]));
        const js: string[] = [];
        const css: string[] = [];
        const add = (file: string) => {
          const c = byFile.get(file);
          if (!c || js.includes(file) || c.isEntry) return;
          for (const d of c.imports) add(d);
          js.push(file);
          for (const f of (c as { viteMetadata?: { importedCss?: Set<string> } }).viteMetadata?.importedCss ?? []) if (!css.includes(f)) css.push(f);
        };
        for (const id of START) {
          const c = chunks.find((x) => x.facadeModuleId?.split(sep).join('/').endsWith(id));
          if (c) add(c.fileName);
        }
        // 束 Q・W2G（R6-20）：最初の画面（題字の下のひと言・版・上の帯の数字）の書体のうち、どの画面でも使う英数字の 2 つを先に取りにいく（字の入れ替わりを減らす）
        const fonts = Object.keys(bundle).filter((f) => /^assets\/(jersey-10|dotgothic16)-latin-400-normal-[^/]+\.woff2$/.test(f));
        return [
          ...fonts.map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `./${f}` }, injectTo: 'head' as const })),
          ...css.map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'style', crossorigin: true, href: `./${f}` }, injectTo: 'head' as const })),
          ...js.map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${f}` }, injectTo: 'head' as const })),
        ];
      },
    },
  };
}

/**
 * The site's address for link previews (og:image and og:url must be absolute): SITE_URL if set,
 * else the Cloudflare domain when built on Workers Builds (WORKERS_CI), else relative paths.
 */
const CLOUDFLARE_SITE_URL = 'https://successor.bearko.games';

function siteUrl(): Plugin {
  const domain = process.env.SITE_URL || (process.env.WORKERS_CI ? CLOUDFLARE_SITE_URL : '');
  const base = domain ? `${domain.replace(/\/+$/, '')}/` : './';
  return {
    name: 'mcs-site-url',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', base),
  };
}

/**
 * 束 Q・W2G：最初の絵（index.html の #isl-splash）の題字を、HTML の中に直接書く（data: の URL。1.8KB）。
 * 開いた最初のコマから題字が出る（絵の通信を待たない）。絵は public/island/story/logo@2x.png（題の画面も同じ物を使う）
 */
function splashLogo(): Plugin {
  return {
    name: 'mcs-splash-logo',
    transformIndexHtml: (html) => html.replace('__LOGO__', `data:image/png;base64,${readFileSync('public/island/story/logo@2x.png').toString('base64')}`),
  };
}

export default defineConfig({
  // Relative base so the build works from any sub-path (static hosting).
  base: './',
  build: {
    assetsInlineLimit: 0,
  },
  plugins: [uxFonts(), pwa(), siteUrl(), splashLogo(), islandArt(), startPreload()],
  test: {
    // CI の機械は手元より遅く、町を何年ぶんも回すテストが既定の 5 秒を超えることがある
    // CI は 2 CPU で並列に回すので、性質のテスト（何か月も回す）が 60 秒を超えることがある
    testTimeout: 180_000,
    // ほかの作業の一時的な worktree（.claude/worktrees）のテストを拾わない
    exclude: ['**/node_modules/**', '**/dist/**', '.claude/**'],
  },
});
