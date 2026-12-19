/**
 * 島づくりの描画（Canvas 2D）。1 マスは横 200・縦 110 のひし形で、隣のマスへは横 ±100・縦 +55。
 * 絵の基準点は「下端から 31 上、手前のマスの横の真ん中」（docs/ISLAND_MVP.md）。
 */
import { DEF, artId, type Def } from './defs';
import { cells, frontCell, groundAt, type Building, type Dir, type State } from './sim';

const BASE = `${import.meta.env.BASE_URL}island/`;
const cache = new Map<string, HTMLImageElement>();
/** 読み込み中の絵の数（毎コマ全部の絵を調べないように数で持つ） */
let pending = 0;
export function image(path: string): HTMLImageElement {
  let im = cache.get(path);
  if (!im) {
    im = new Image();
    pending++;
    const done = () => {
      pending--;
      im!.removeEventListener('load', done);
      im!.removeEventListener('error', done);
    };
    im.addEventListener('load', done);
    im.addEventListener('error', done);
    im.src = BASE + path;
    cache.set(path, im);
  }
  return im;
}
/** 絵（読み込んだ画像か、作っておいた canvas） */
export type Pic = HTMLImageElement | HTMLCanvasElement;
const isImg = (im: Pic): im is HTMLImageElement => 'naturalWidth' in im;
const ok = (im: Pic) => (isImg(im) ? im.complete && im.naturalWidth > 0 : im.width > 0);
const picW = (im: Pic) => (isImg(im) ? im.naturalWidth : im.width);
const picH = (im: Pic) => (isImg(im) ? im.naturalHeight : im.height);
const tints = new Map<string, HTMLCanvasElement>();
/**
 * 色を加工した絵を 1 度だけ作って覚える（R6-22：空き店舗・廃墟に、描くたびに filter をかけていた）。
 * 読み込み前は元の絵を返す（その回は加工なし）
 */
export function tinted(im: HTMLImageElement, filter: string): Pic {
  if (!ok(im) || typeof document === 'undefined') return im;
  const key = `${im.src}|${filter}`;
  let cv = tints.get(key);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = im.naturalWidth;
    cv.height = im.naturalHeight;
    const g = cv.getContext('2d')!;
    g.filter = filter;
    g.drawImage(im, 0, 0);
    tints.set(key, cv);
  }
  return cv;
}

export const art = (id: string, dir: Dir) => image(`b/${artId(id)}/${dir === 'rd' || dir === 'ld' ? 'rd' : 'lu'}.png`);
/** 建物の絵（段で絵が替わる建物は def.art。段 FACTORY1a） */
export const artOf = (def: Def, dir: Dir) => image(`b/${def.art ?? artId(def.id)}/${dir === 'rd' || dir === 'ld' ? 'rd' : 'lu'}.png`);
export const mirrored = (dir: Dir) => dir === 'ld' || dir === 'ru';

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Effect {
  uid: number;
  start: number;
}

export interface Ghost {
  def: Def;
  i: number;
  j: number;
  dir: Dir;
  ok: boolean;
}

/** マスの真ん中（ワールド座標） */
export const center = (i: number, j: number) => ({ x: (i - j) * 100, y: (i + j) * 55 });

/** 画面の点 → マス */
export function pick(cam: Camera, w: number, h: number, sx: number, sy: number): [number, number] {
  const wx = (sx - w / 2) / cam.zoom + cam.x;
  const wy = (sy - h / 2) / cam.zoom + cam.y;
  const u = (wx / 100 + wy / 55) / 2;
  const v = (wy / 55 - wx / 100) / 2;
  return [Math.round(u), Math.round(v)];
}

/** 2×2 の絵の幅（docs/ISLAND_MVP.md。基準点は手前の角＝横の真ん中 200） */
export const ART_W4 = 400;

/** 絵を基準点で置く。dir が左下・右上なら左右反転 */
export function drawArt(ctx: CanvasRenderingContext2D, im: Pic, def: Def, b: { i: number; j: number; dir: Dir }, sx = 0, sw?: number) {
  if (!ok(im)) return;
  const w = sw ?? picW(im);
  const h = picH(im);
  // 段 FACTORY1a：2×2 の建物に 2×2 の絵がまだ無い（1×2 の絵を借りている）ときは、1×2 の絵を奥と手前に 2 棟並べる（仮の絵。docs/ISLAND_ART_TODO.md）
  if (def.size === 4 && w < ART_W4) {
    const half: Def = { ...def, size: 2 };
    const along = b.dir === 'rd' || b.dir === 'lu';
    drawArt(ctx, im, half, b, sx, sw);
    drawArt(ctx, im, half, along ? { ...b, i: b.i + 1 } : { ...b, j: b.j + 1 }, sx, sw);
    return;
  }
  const [fi, fj] = frontCell(def, b.i, b.j, b.dir);
  const c = center(fi, fj);
  const flip = mirrored(b.dir);
  // 2 マスの絵は、手前のマスが左（反転すると右）にある。2×2 は手前の角が横の真ん中
  const ax = def.size === 4 ? w / 2 : def.size === 2 ? (flip ? w - 100 : 100) : 100;
  const x = c.x - ax;
  const y = c.y + 55 - (h - 31);
  if (flip) {
    ctx.save();
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(im, sx, 0, w, h, 0, 0, w, h);
    ctx.restore();
  } else ctx.drawImage(im, sx, 0, w, h, x, y, w, h);
}

/**
 * 描く順の深さ（奥から手前へ）：手前のマスの (i+j)×1000+i。2×2（段 FACTORY1a）は真ん中で数える
 * （手前のマスで数えると、横の 2 マスの前に建つ同じ列の建物・人より後に描いて、前後が崩れる）
 */
export function depthOf(def: Def, i: number, j: number, dir: Dir): number {
  if (def.size === 4) return (i + j + 1) * 1000 + i + 0.5;
  const [fi, fj] = frontCell(def, i, j, dir);
  return (fi + fj) * 1000 + fi;
}

/** 1 マスの絵（土台・足場・キラキラ）をマスに置く */
export function drawCell(ctx: CanvasRenderingContext2D, im: HTMLImageElement, i: number, j: number, frame = 0) {
  if (!ok(im)) return;
  const h = im.naturalHeight;
  const c = center(i, j);
  ctx.drawImage(im, frame * 200, 0, 200, h, c.x - 100, c.y + 55 - (h - 31), 200, h);
}

const SCAFFOLD_FRAMES = { 3: 9, 4: 12, 5: 15 } as const;
const SPARKLE_FRAMES = 18;
const SPARKLE_MS = 70;

export function levels(def: Def): 3 | 4 | 5 {
  if (def.tall) return 5;
  return def.size === 1 ? 3 : 4;
}
/** 工事の足場の今のコマ（k：0〜1 の進み） */
export function scaffoldAt(ctx: CanvasRenderingContext2D, def: Def, i: number, j: number, k: number) {
  const lv = levels(def);
  const total = SCAFFOLD_FRAMES[lv];
  const frame = Math.max(0, Math.min(total - 1, Math.floor(k * total)));
  drawCell(ctx, image('fx/lot.png'), i, j);
  drawCell(ctx, image(`fx/scaffold${lv}.png`), i, j, frame);
}

export function diamond(ctx: CanvasRenderingContext2D, i: number, j: number, fill: string) {
  const c = center(i, j);
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - 55);
  ctx.lineTo(c.x + 100, c.y);
  ctx.lineTo(c.x, c.y + 55);
  ctx.lineTo(c.x - 100, c.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** dpr＝画面の画素の細かさ。canvas の大きさは CSS の dpr 倍なので、描くときも dpr 倍にする（w・h・pick は CSS の座標） */
export function draw(ctx: CanvasRenderingContext2D, s: State, cam: Camera, w: number, h: number, dpr: number, now: number, fx: Effect[], ghost: Ghost | null, selected: number | null) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#2f6fae';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  ctx.imageSmoothingEnabled = cam.zoom < 1;

  // 見えているマスだけ
  const pad = 400;
  const left = cam.x - w / 2 / cam.zoom - pad;
  const right = cam.x + w / 2 / cam.zoom + pad;
  const topY = cam.y - h / 2 / cam.zoom - pad;
  const bottom = cam.y + h / 2 / cam.zoom + pad;
  const visible = (i: number, j: number) => {
    const c = center(i, j);
    return c.x > left && c.x < right && c.y > topY && c.y < bottom;
  };

  const water = image(`tiles/water${Math.floor(now / 700) % 2}.png`);
  const tile = { grass: image('tiles/grass.png'), sand: image('tiles/sand.png'), water };
  // 地面：奥から手前へ
  for (let d = 0; d < s.n * 2 - 1; d++) {
    for (let i = 0; i <= d; i++) {
      const j = d - i;
      if (i >= s.n || j >= s.n || !visible(i, j)) continue;
      const g = groundAt(s, i, j);
      if (g) drawCell(ctx, tile[g], i, j);
    }
  }
  // まわりの海（島の外は 2 マスだけ。その先は背景の色）
  for (let i = -2; i < s.n + 2; i++)
    for (let j = -2; j < s.n + 2; j++) if ((i < 0 || j < 0 || i >= s.n || j >= s.n) && visible(i, j)) drawCell(ctx, water, i, j);

  // 置こうとしている場所の色
  if (ghost) for (const [x, y] of cells(ghost.def, ghost.i, ghost.j, ghost.dir)) diamond(ctx, x, y, ghost.ok ? 'rgba(120,255,160,0.35)' : 'rgba(255,90,90,0.4)');
  const sel = selected != null ? s.buildings.find((b) => b.uid === selected) : null;
  if (sel) for (const [x, y] of cells(DEF[sel.id], sel.i, sel.j, sel.dir)) diamond(ctx, x, y, 'rgba(255,230,120,0.35)');

  // 建物：手前のマスの奥行きの順
  type Item = { depth: number; draw: () => void };
  const items: Item[] = [];
  for (const b of s.buildings) {
    const def = DEF[b.id];
    const [fi, fj] = frontCell(def, b.i, b.j, b.dir);
    if (!visible(fi, fj)) continue;
    const depth = (fi + fj) * 1000 + fi;
    const effect = fx.find((e) => e.uid === b.uid);
    items.push({ depth, draw: () => drawBuilding(ctx, b, def, now, effect) });
  }
  if (ghost) {
    const [fi, fj] = frontCell(ghost.def, ghost.i, ghost.j, ghost.dir);
    items.push({
      depth: (fi + fj) * 1000 + fi + 0.5,
      draw: () => {
        ctx.globalAlpha = 0.7;
        drawArt(ctx, art(ghost.def.id, ghost.dir), ghost.def, ghost);
        ctx.globalAlpha = 1;
      },
    });
  }
  items.sort((a, b) => a.depth - b.depth);
  for (const it of items) it.draw();
  ctx.restore();
}

export function drawBuilding(ctx: CanvasRenderingContext2D, b: Pick<Building, 'uid' | 'id' | 'i' | 'j' | 'dir' | 'left'>, def: Def, now: number, effect?: Effect) {
  if (b.left > 0) {
    // 工事中：更地の上に、進み具合に合わせた段まで足場を組む
    for (const [x, y] of cells(def, b.i, b.j, b.dir)) scaffoldAt(ctx, def, x, y, 1 - b.left / def.days);
    return;
  }
  const f = effect ? Math.floor((now - effect.start) / SPARKLE_MS) : -1;
  const sparkle = f >= 0 && f < SPARKLE_FRAMES;
  if (sparkle) for (const [x, y] of cells(def, b.i, b.j, b.dir)) drawCell(ctx, image('fx/sparkle_back.png'), x, y, f);
  drawArt(ctx, def.art ? artOf(def, b.dir) : art(b.id, b.dir), def, b);
  if (sparkle) for (const [x, y] of cells(def, b.i, b.j, b.dir)) drawCell(ctx, image('fx/sparkle_front.png'), x, y, f);
}

export const effectDone = (e: Effect, now: number) => now - e.start > SPARKLE_FRAMES * SPARKLE_MS;

/** 絵が読み込み途中か（読み終わるまでは毎フレーム描き直す） */
export const loading = () => pending > 0;
/** 海の揺れのコマ（変わったときだけ描き直す） */
export const waterFrame = (now: number) => Math.floor(now / 700) % 2;
