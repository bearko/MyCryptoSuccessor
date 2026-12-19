#!/usr/bin/env node
// Builds the game catalog from the My Crypto Heroes asset database
// (https://github.com/bearko/mycryptoheroes) and copies only the files the game uses.
//
//   node scripts/sync-assets.mjs
//
// Source directory: $MCH_ASSETS_DIR, else vendor/mycryptoheroes (git submodule).
// Outputs: public/mch/** (copied assets), public/mch-atlas/*.png (sprite sheets),
// public/icons/*.png (app icons, drawn from public/island/b/workshop/rd.png) and src/generated/catalog.json.
// Only what the island (src/island/) shows is copied; the rest of the database stays out of dist/.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pngjs from 'pngjs';

const { PNG } = pngjs;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, process.env.MCH_ASSETS_DIR ?? 'vendor/mycryptoheroes');
const outPublic = join(root, 'public', 'mch');
const outAtlas = join(root, 'public', 'mch-atlas');
const outCatalog = join(root, 'src', 'generated', 'catalog.json');

if (!existsSync(join(src, 'Data'))) {
  console.error(`[sync-assets] asset database not found at ${src}`);
  console.error('Run `git submodule update --init` or set MCH_ASSETS_DIR.');
  process.exit(1);
}

const readJson = (p) => JSON.parse(readFileSync(join(src, p), 'utf8'));
const copied = new Set();
/** Copies a file from the asset DB and returns its URL path relative to the site root. */
function use(relPath) {
  if (!copied.has(relPath)) {
    const from = join(src, relPath);
    if (!existsSync(from)) throw new Error(`missing asset: ${relPath}`);
    const to = join(outPublic, relPath);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
    copied.add(relPath);
  }
  return `mch/${relPath}`;
}

rmSync(outPublic, { recursive: true, force: true });
rmSync(outAtlas, { recursive: true, force: true });

// ---------------------------------------------------------------- sprite atlases
// 64×64 pixel-art sprites (extensions, heroes) are packed into sheets of 16×16 cells.
// A sprite is referenced as "#<sheet>/<cell>", e.g. "#ext-0/37".
const CELL = 64;
const SHEET_COLS = { ext: 16, hero: 16 };
const atlasQueues = {};
const spriteRefs = new Map();
/** Queues a 64×64 sprite for an atlas and returns its reference (or a plain file for odd sizes). */
function sprite(kind, relPath) {
  const known = spriteRefs.get(relPath);
  if (known) return known;
  const ref = packSprite(kind, relPath);
  spriteRefs.set(relPath, ref);
  return ref;
}

function packSprite(kind, relPath) {
  const png = PNG.sync.read(readFileSync(join(src, relPath)));
  if (png.width !== CELL || png.height !== CELL) return use(relPath);
  const queue = (atlasQueues[kind] ??= []);
  const index = queue.length;
  const perSheet = SHEET_COLS[kind] ** 2;
  queue.push(png);
  return `#${kind}-${Math.floor(index / perSheet)}/${index % perSheet}`;
}

/**
 * Writes a generated image under mch-atlas/ with a content hash in its name and returns its URL.
 * The cell numbers in the catalog change whenever a sheet's contents do, so a sheet must never be
 * served from an old cache under the same name (the service worker serves these cache-first).
 */
function writeHashed(name, buf) {
  const file = `${name}.${createHash('sha256').update(buf).digest('hex').slice(0, 10)}.png`;
  mkdirSync(outAtlas, { recursive: true });
  writeFileSync(join(outAtlas, file), buf);
  return `mch-atlas/${file}`;
}

function writeAtlases() {
  const sheets = {};
  mkdirSync(outAtlas, { recursive: true });
  for (const [kind, pngs] of Object.entries(atlasQueues)) {
    const cols = SHEET_COLS[kind];
    const perSheet = cols * cols;
    for (let page = 0; page * perSheet < pngs.length; page++) {
      const cells = pngs.slice(page * perSheet, (page + 1) * perSheet);
      const rows = Math.ceil(cells.length / cols);
      const sheet = new PNG({ width: cols * CELL, height: rows * CELL });
      cells.forEach((png, i) => {
        PNG.bitblt(png, sheet, 0, 0, CELL, CELL, (i % cols) * CELL, Math.floor(i / cols) * CELL);
      });
      const name = `${kind}-${page}`;
      sheets[name] = { url: writeHashed(name, PNG.sync.write(sheet, { deflateLevel: 9 })), cols, rows, cell: CELL };
    }
  }
  return sheets;
}


// What the game uses right now is packed first, so the first sheet of each atlas covers it.
const content = JSON.parse(readFileSync(join(root, 'src', 'game', 'content.json'), 'utf8'));
const firstBy = (isFirst) => (a, b) => Number(isFirst(b)) - Number(isFirst(a));

/** English names from the database, tidied: a few still use Japanese punctuation or text. */
const EN_FIXES = { 'ディープ・ヨシュカ': 'Deep Yoshka' };
const en = (name) => {
  const text = EN_FIXES[name] ?? name ?? '';
  return text.replaceAll('・', '·').replaceAll('（', ' (').replaceAll('）', ')').replace('<破>', '<Ha>');
};

// ---------------------------------------------------------------- extensions (all series)
// Every Legacy and Modern extension, grouped by series. Which series the game uses is decided
// in src/game/catalog.ts. "真" re-releases (ids 55xx/56xx) are flagged with `shin`.
const activeKeys = content.activeSeries.map((s) => s.key);
const isActiveExt = (e) => e.category === 'legacy' && activeKeys.includes(e.series.name.en);
const extensions = readJson('Data/Extensions/extensions.json')
  .filter((e) => e.category === 'legacy' || e.category === 'modern')
  .sort((a, b) => a.id - b.id)
  .sort(firstBy(isActiveExt));
const seriesMap = new Map();
for (const e of extensions) {
  const key = `${e.category}:${e.series.name.en}`;
  if (!seriesMap.has(key)) {
    seriesMap.set(key, { key: e.series.name.en, name: e.series.name.ja, nameEn: en(e.series.name.en), expansion: e.category, items: [] });
  }
  seriesMap.get(key).items.push({
    id: e.id,
    name: e.name.ja,
    nameEn: en(e.name.en),
    rarity: e.rarity.name,
    shin: e.category === 'legacy' && e.id >= 5500,
    skill: e.active_skill?.name?.ja ?? '',
    skillEn: en(e.active_skill?.name?.en),
    stats: e.max_level_stats,
    image: sprite('ext', e.image_file_path),
  });
}
const series = [...seriesMap.values()].sort((a, b) => a.items[0].id - b.items[0].id);
for (const s of series) s.items.sort((a, b) => a.id - b.id);

/**
 * Horizontal centre of a sprite's body (mean x of its opaque pixels, 0–64). Sprites are not
 * centred in their 64px cell; the game stands and mirrors heroes on this line so turning
 * around does not make them jump sideways.
 */
function bodyCenterX(relPath) {
  const png = PNG.sync.read(readFileSync(join(src, relPath)));
  let sum = 0;
  let n = 0;
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      if (png.data[(y * png.width + x) * 4 + 3] > 0) {
        sum += x + 0.5;
        n++;
      }
    }
  }
  return n ? Math.round((sum / n / png.width) * CELL * 10) / 10 : CELL / 2;
}

// ---------------------------------------------------------------- heroes (all usable)
// Original, novice and replica heroes (staff and visitors on the island).
// Characters in content.json's excludedHeroIds (third-party copyrights) are never written to the
// catalog or the sprite sheets.
const excludedHeroes = new Set(content.excludedHeroIds);
const heroSource = readJson('Data/Heroes/heroes.json').filter((h) => !excludedHeroes.has(h.id));
const heroes = heroSource
  .filter((h) => ['original', 'novice', 'replica'].includes(h.category))
  .sort(firstBy((h) => h.category === 'original'))
  .map((h) => ({
    id: h.id,
    name: h.name.ja,
    nameEn: en(h.name.en),
    rarity: h.rarity?.name ?? null,
    category: h.category,
    faction: h.faction?.name?.ja ?? '',
    passive: h.passive?.name?.ja ?? '',
    passiveEn: en(h.passive?.name?.en),
    attributes: (h.attributes ?? []).map((a) => a.name.ja),
    // 島づくりの従業員の適性（HP はスタミナ）。最大レベルの値
    stats: h.max_level_stats ? { hp: h.max_level_stats.hp, phy: h.max_level_stats.phy, int: h.max_level_stats.int, agi: h.max_level_stats.agi } : null,
    // ヒーローの育成（段 E1）：Lv1 の値。最大 Lv との比で、どの能力値がよく伸びるか（伸びの個性）を決める
    initial: h.initial_stats ? { hp: h.initial_stats.hp, phy: h.initial_stats.phy, int: h.initial_stats.int, agi: h.initial_stats.agi } : null,
    image: sprite('hero', h.image_file_path),
    cx: bodyCenterX(h.image_file_path),
  }));

// ---------------------------------------------------------------- window views
// Battle backgrounds are 1000×1500; the shop screen's window only shows a 2:1 strip, so a small
// box-filtered crop is written instead of shipping the full image.
const WINDOW_W = 320;
const WINDOW_H = 160;
function windowCrop(relPath, key) {
  const png = PNG.sync.read(readFileSync(join(src, relPath)));
  const cropH = Math.round(png.width / 2);
  const y0 = Math.round(png.height * 0.3);
  const out = new PNG({ width: WINDOW_W, height: WINDOW_H });
  const sx = png.width / WINDOW_W;
  const sy = cropH / WINDOW_H;
  for (let y = 0; y < WINDOW_H; y++) {
    for (let x = 0; x < WINDOW_W; x++) {
      const acc = [0, 0, 0, 0];
      let n = 0;
      for (let v = Math.floor(y0 + y * sy); v < Math.floor(y0 + (y + 1) * sy); v++) {
        for (let u = Math.floor(x * sx); u < Math.floor((x + 1) * sx); u++) {
          const i = (v * png.width + u) * 4;
          for (let c = 0; c < 4; c++) acc[c] += png.data[i + c];
          n++;
        }
      }
      const o = (y * WINDOW_W + x) * 4;
      for (let c = 0; c < 4; c++) out.data[o + c] = Math.round(acc[c] / Math.max(1, n));
    }
  }
  return writeHashed(`window-${key}`, PNG.sync.write(out, { deflateLevel: 9 }));
}

// Scenery seen through the shop screen's window.
const windowView = windowCrop('Image/Backgrounds/1056.png', 'default');

// The story's title card (src/island/uix/screens/story.ts): a battle background box-filtered down by 5
// and reduced to 16 colours (median cut), so it reads as pixel art behind the chapter title.
const TITLE_SCALE = 5;
const TITLE_COLORS = 16;
function quantize(px, n) {
  let boxes = [px];
  while (boxes.length < n) {
    let bi = -1;
    let bc = 0;
    let br = -1;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255;
        let hi = 0;
        for (const p of b) {
          if (p[c] < lo) lo = p[c];
          if (p[c] > hi) hi = p[c];
        }
        if (hi - lo > br) [br, bi, bc] = [hi - lo, i, c];
      }
    });
    if (bi < 0 || br <= 0) break;
    const b = boxes[bi].sort((x, y) => x[bc] - y[bc]);
    const mid = b.length >> 1;
    boxes.splice(bi, 1, b.slice(0, mid), b.slice(mid));
  }
  return boxes.map((b) => [0, 1, 2].map((c) => Math.round(b.reduce((a, p) => a + p[c], 0) / b.length)));
}
function titleCard(relPath, key) {
  const png = PNG.sync.read(readFileSync(join(src, relPath)));
  const w = Math.floor(png.width / TITLE_SCALE);
  const h = Math.floor(png.height / TITLE_SCALE);
  const px = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const acc = [0, 0, 0];
      for (let v = 0; v < TITLE_SCALE; v++) {
        for (let u = 0; u < TITLE_SCALE; u++) {
          const i = ((y * TITLE_SCALE + v) * png.width + x * TITLE_SCALE + u) * 4;
          for (let c = 0; c < 3; c++) acc[c] += png.data[i + c];
        }
      }
      px.push(acc.map((a) => Math.round(a / TITLE_SCALE / TITLE_SCALE)));
    }
  }
  const pal = quantize(px.slice(), TITLE_COLORS);
  const out = new PNG({ width: w, height: h });
  px.forEach((p, i) => {
    let best = pal[0];
    let bd = Infinity;
    for (const q of pal) {
      const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
      if (d < bd) [bd, best] = [d, q];
    }
    out.data.set([...best, 255], i * 4);
  });
  return writeHashed(`title-${key}`, PNG.sync.write(out, { deflateLevel: 9 }));
}
const titleBg = titleCard('Image/Backgrounds/2405.png', '2405');

// Files the island refers to by path (src/island/): the guide's portraits, the workshop screen's
// background, the GUM coin and emblem, the land sector art of Lime, and sounds.
const FILES = [
  'Image/Characters/navi_ain_speak_00_talk.png',
  'Image/Characters/navi_ain_cross_01_smile.png',
  // The guide's faces in conversations (src/island/uix/screens/talk.ts MINE_FACE) and the mouth/blink frames of the talking pose
  ...['01_arms_crossed', '02_both_arms_up', '03_wave', '04_hands_to_face', '05_wink', '06_smile', '08_sparkle', '09_cry', '10_teary', 'greeting_02_greet', 'speak_01_talk', 'speak_02_blink'].map((f) => `Image/Characters/navi_ain_${f}.png`),
  'Image/CraftBackgrounds/Base/100.webp',
  'Image/CraftBackgrounds/Base/200.gif',
  'Image/CraftBackgrounds/Stages/201.gif',
  'Image/Icons/gum.png',
  'Image/Icons/emblem.webp',
  ...['1_Common', '2_Uncommon', '3_Rare', '4_Epic', '5_Legendary'].map((r) => `Image/LandSectors/04_Lime_${r}.png`),
  // The world map at the end of the story (src/island/p1/finaleui.ts WORLD): the crest of each of the 9 lands
  ...['01_Ocean', '02_Strawberry', '03_Tangerine', '05_Graphite', '06_Grape', '07_Sage', '08_Blueberry', '09_Ruby'].map((l) => `Image/LandSectors/${l}_1_Common.png`),
  // src/island/p1/sfx.ts
  'Audio/SE/Actions/open_treasure.mp3',
  'Audio/SE/Actions/cp-mining-complete.mp3',
  // src/island/p1/sfx.ts: the board meeting (approve, raise, reject or cut, bulk approval and targets met)
  'Audio/SE/Actions/insp.mp3',
  'Audio/SE/Battle/4_buff.mp3',
  'Audio/SE/Battle/1_single_damage.mp3',
  'Audio/SE/Jingles/win.mp3',
];
for (const f of FILES) use(f);

// BGM played through src/audio.ts.
const audio = {
  // The island's main theme (a 1:48 track filed under SE in the database)
  bgmCraft: use('Audio/SE/Actions/craft.mp3'),
  // While digging
  bgmDig: use('Audio/BGM/land.mp3'),
  // The board meeting, from the entrance to the summary (stage I2)
  bgmBoard: use('Audio/BGM/9on9.mp3'),
};

const atlases = writeAtlases();

const catalog = {
  generatedFrom: 'https://github.com/bearko/mycryptoheroes',
  atlases,
  series,
  heroes,
  windowView,
  titleBg,
  audio,
};

mkdirSync(dirname(outCatalog), { recursive: true });
writeFileSync(outCatalog, JSON.stringify(catalog, null, 1));

// ---------------------------------------------------------------- app icons (PWA / home screen)
// 束 Q・W2G（R10-17）：工房の絵（public/island/b/workshop/rd.png）をドットのまま（512＝2 倍・192＝等倍。縮める・にじませるはしない）、
// 板の色 #0b0d17 の地に琥珀の縁。丸く切られる用（maskable）は縁なしで別のファイル。仮の絵（docs/ISLAND_ART_TODO.md）
const outIcons = join(root, 'public', 'icons');
mkdirSync(outIcons, { recursive: true });
const ICON_BG = [0x0b, 0x0d, 0x17, 0xff];
const ICON_AMBER = [0xff, 0xb8, 0x1f, 0xff];
const ICON_AMBER_LO = [0x7a, 0x3f, 0x06, 0xff];
/** 絵の透明でない所の外枠 */
function iconBox(png) {
  let x0 = png.width, y0 = png.height, x1 = -1, y1 = -1;
  for (let y = 0; y < png.height; y++)
    for (let x = 0; x < png.width; x++)
      if (png.data[(y * png.width + x) * 4 + 3] > 0) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
const iconCanvas = (size) => {
  const out = new PNG({ width: size, height: size });
  for (let i = 0; i < size * size; i++) out.data.set(ICON_BG, i * 4);
  return out;
};
/** 縁：外から inset の所に、内向きに太さ w の四角 */
function iconFrame(out, inset, w, color) {
  const n = out.width;
  for (let y = inset; y < n - inset; y++)
    for (let x = inset; x < n - inset; x++) {
      const d = Math.min(x - inset, y - inset, n - 1 - inset - x, n - 1 - inset - y);
      if (d < w) out.data.set(color, (y * n + x) * 4);
    }
}
/** 絵の (sx, sy, w, h) を scale 倍（最近傍）で (dx, dy) に重ねる（半透明は地と混ぜる） */
function iconPut(out, art, sx, sy, w, h, scale, dx, dy) {
  for (let y = 0; y < h * scale; y++)
    for (let x = 0; x < w * scale; x++) {
      const si = ((sy + Math.floor(y / scale)) * art.width + sx + Math.floor(x / scale)) * 4;
      const a = art.data[si + 3] / 255;
      if (!a) continue;
      const di = ((y + dy) * out.width + x + dx) * 4;
      for (let c = 0; c < 3; c++) out.data[di + c] = Math.round(art.data[si + c] * a + out.data[di + c] * (1 - a));
    }
}
const shop = PNG.sync.read(readFileSync(join(root, 'public', 'island', 'b', 'workshop', 'rd.png')));
const box = iconBox(shop);
for (const [name, frame] of [['icon-512.png', true], ['icon-512-maskable.png', false]]) {
  const out = iconCanvas(512);
  if (frame) {
    iconFrame(out, 16, 12, ICON_AMBER);
    iconFrame(out, 28, 6, ICON_AMBER_LO);
  }
  iconPut(out, shop, box.x, box.y, box.w, box.h, 2, Math.floor((512 - box.w * 2) / 2), Math.floor((512 - box.h * 2) / 2) + 8);
  writeFileSync(join(outIcons, name), PNG.sync.write(out, { deflateLevel: 9 }));
}
{
  // 192：等倍。縁の内側（166px）に入るよう、土台の外の角を左右で少し切る
  const out = iconCanvas(192);
  iconFrame(out, 4, 6, ICON_AMBER);
  iconFrame(out, 10, 3, ICON_AMBER_LO);
  const inner = 192 - 2 * (4 + 6 + 3);
  const cx = Math.max(0, Math.floor((box.w - inner) / 2));
  const w = Math.min(inner, box.w);
  const h = Math.min(inner, box.h);
  iconPut(out, shop, box.x + cx, box.y, w, h, 1, Math.floor((192 - w) / 2), Math.floor((192 - h) / 2) + 2);
  writeFileSync(join(outIcons, 'icon-192.png'), PNG.sync.write(out, { deflateLevel: 9 }));
}
console.log(
  `[sync-assets] ${series.length} series / ${extensions.length} extensions, ${heroes.length} heroes, ` +
    `${Object.keys(atlases).length} atlas sheets, ${copied.size} other files`,
);
