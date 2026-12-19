/**
 * 束 Q・W2E：地図の建物に重ねる小さな絵（持ち主・会社の育ち・状態）。どれも絵の画素と同じ細かさ（1 ドット＝絵の 1px）で、
 * 四角の積み重ねで描く（なめらかな線を混ぜない）。束 W2F の絵（public/island/props/flag_*.png ほか）があればそちらを使う。
 *
 * - R10-02：自社の建物は屋根に社旗（2 コマ）、他社の店は会社の色の三角の小旗。持ち主の縁は建物のあと、手前の 2 辺だけに引く（土台に隠れない）。
 * - R10-06：本店（工房）は会社のランクで旗が増える（Common 1 本 → Rare 2 本・Epic は金の竿頭）。お店は設備投資の段で、のぼりと植木鉢が増える。
 * - R10-16：店員・職人がいない／休憩中の建物は暗く（窓の明かりが消えた見え方）。
 */
import ART from 'virtual:island-art';
import { image, type Pic } from '../render';

/** その絵があるか（組み立てのときの一覧。無い絵は読みにいかない） */
export const hasArt = (path: string) => ART.has(path);
/** 組み立てのときにあった絵の一覧 */
export const ART_LIST: ReadonlySet<string> = ART;
/** 読めている絵だけ（無ければ null。コードの絵で描く） */
export function prop(name: string): HTMLImageElement | null {
  if (!ART.has(`props/${name}.png`)) return null;
  const im = image(`props/${name}.png`);
  return im.complete && im.naturalWidth > 0 ? im : null;
}

const roofCache = new Map<string, number>();
/**
 * 絵の屋根のいちばん上（絵の上端からの px）。横の位置 at（0〜1）の幅 1/8 で、はじめて不透明になる行。1 度だけ調べて覚える。
 * 読めていない・調べられないときは 30
 */
export function roofTop(im: Pic, at = 0.5): number {
  const key = `${'src' in im ? im.src : `cv${im.width}x${im.height}`}|${at}`;
  const hit = roofCache.get(key);
  if (hit != null) return hit;
  let top = 30;
  try {
    const w = 'naturalWidth' in im ? im.naturalWidth : im.width;
    const h = 'naturalHeight' in im ? im.naturalHeight : im.height;
    if (!w || !h || typeof document === 'undefined') return top;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(im, 0, 0);
    const rw = Math.max(4, Math.ceil(w / 8));
    const x0 = Math.max(0, Math.min(w - rw, Math.floor(w * at - rw / 2)));
    const d = g.getImageData(x0, 0, rw, h).data;
    outer: for (let y = 0; y < h; y++) for (let x = 0; x < rw; x++) if (d[(y * rw + x) * 4 + 3] > 128) {
      top = y;
      break outer;
    }
  } catch {
    /* 読めない（別の源の絵）ときは決まった値 */
  }
  roofCache.set(key, top);
  return top;
}

const sprites = new Map<string, HTMLCanvasElement>();
/**
 * 小さな絵を 1 度だけ描いて覚え、以後は 1 回の drawImage で貼る（R6-05：旗 1 本で四角 10 個を塗っていた）。
 * paint は (ox, oy) を根もととして描く。w×h の中に収まること
 */
function stamp(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, w: number, h: number, ox: number, oy: number, paint: (g: CanvasRenderingContext2D) => void) {
  if (typeof document === 'undefined') return paint(ctx);
  let cv = sprites.get(key);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d')!;
    g.translate(ox, oy);
    paint(g);
    sprites.set(key, cv);
  }
  ctx.drawImage(cv, Math.round(x) - ox, Math.round(y) - oy);
}

/** 四角を絵の画素にそろえて塗る */
function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

const INK = '#14161f';

/**
 * 旗（竿＋布。2 コマで布がはためく）。x, y：竿の根もと。color：布の色・mark：布の真ん中の印の色。gold：竿頭を金に
 */
export function flag(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, mark: string, frame: number, gold = false, h = 34) {
  const im = prop(gold ? 'flag_gold' : 'flag_own');
  if (im) {
    // 束 W2F の絵：横に 2 コマ並んだ 1 枚（無ければコードの旗）
    const two = im.naturalWidth >= im.naturalHeight * 1.5;
    const fw = two ? im.naturalWidth / 2 : im.naturalWidth;
    ctx.drawImage(im, two ? (frame % 2) * fw : 0, 0, fw, im.naturalHeight, Math.round(x - 2), Math.round(y - im.naturalHeight), fw, im.naturalHeight);
    return;
  }
  stamp(ctx, `f|${color}|${mark}|${frame % 2}|${gold}|${h}`, x, y, 32, h + 8, 3, h + 6, (g) => {
    // 竿
    px(g, -1, -h, 4, h, INK);
    px(g, 0, -h + 1, 2, h - 1, '#8a6a44');
    px(g, -2, -h - 4, 6, 5, INK);
    px(g, -1, -h - 3, 4, 3, gold ? '#ffd65a' : '#c9ced6');
    // 布（24×15。2 コマ目は右半分が 2px 下がる）
    const fx = 3;
    const fy = -h + 1;
    const dip = frame % 2 ? 2 : 0;
    px(g, fx, fy - 1, 12, 17, INK);
    px(g, fx + 12, fy - 1 + dip, 13, 17, INK);
    px(g, fx, fy, 11, 15, color);
    px(g, fx + 11, fy + dip, 13, 15, color);
    // 布の明るい筋と印
    px(g, fx, fy, 11, 2, 'rgba(255,255,255,0.35)');
    px(g, fx + 9, fy + 5 + (dip >> 1), 6, 5, mark);
  });
}

/** 他社の三角の小旗（会社の色）。x, y：竿の根もと */
export function pennant(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, frame: number) {
  const h = 26;
  stamp(ctx, `p|${color}|${frame % 2}`, x, y, 28, h + 4, 2, h + 2, (g) => {
    px(g, -1, -h, 4, h, INK);
    px(g, 0, -h + 1, 2, h - 1, '#6b5a48');
    // 三角（行ごとに短く。2 コマ目は先が 1 行下がる）
    const rows = 12;
    const dip = frame % 2;
    for (let r = 0; r < rows; r++) {
      const len = Math.max(2, Math.round(20 * (1 - Math.abs(r - (rows - 1) / 2 - dip * 0.5) / (rows / 2))));
      px(g, 3, -h + 1 + r, len + 1, 1, INK);
      if (r > 0 && r < rows - 1) px(g, 3, -h + 1 + r, len, 1, color);
    }
  });
}

/**
 * お店の前ののぼり（設備投資の段の合計 lv で増える）：1 段〜左に 1 本・4 段〜右にも 1 本。x, y：手前のマスの真ん中
 */
export function shopDeco(ctx: CanvasRenderingContext2D, x: number, y: number, lv: number, color: string, frame: number) {
  if (lv <= 0) return;
  const nobori = (bx: number, by: number) =>
    stamp(ctx, `n|${color}|${frame % 2}`, bx, by, 16, 50, 2, 48, (g) => {
      px(g, -1, -46, 3, 46, INK);
      px(g, 2, -44 + (frame % 2), 10, 30, INK);
      px(g, 3, -43 + (frame % 2), 8, 28, color);
      px(g, 4, -38 + (frame % 2), 6, 2, '#ffffff');
      px(g, 4, -32 + (frame % 2), 6, 2, '#ffffff');
    });
  // 土台の手前の左右の角の近く（建物の正面にかからない所）
  nobori(x - 72, y + 14);
  if (lv >= 4) nobori(x + 60, y + 14);
}

/**
 * 持ち主の縁：建物のマスのうち、手前の 2 辺（左下・右下）で外側に面した辺だけ。lw：線の太さ（ワールド座標）
 */
export function frontEdges(ctx: CanvasRenderingContext2D, cs: [number, number][], color: string, lw: number) {
  const has = (i: number, j: number) => cs.some(([x, y]) => x === i && y === j);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'square';
  ctx.beginPath();
  for (const [i, j] of cs) {
    const cx = (i - j) * 100;
    const cy = (i + j) * 55;
    // 右下の辺（となりは i+1）・左下の辺（となりは j+1）
    if (!has(i + 1, j)) {
      ctx.moveTo(cx, cy + 55);
      ctx.lineTo(cx + 100, cy);
    }
    if (!has(i, j + 1)) {
      ctx.moveTo(cx - 100, cy);
      ctx.lineTo(cx, cy + 55);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * R10-07：煙突の煙。灰色の四角の塊が 3 つ、1.8 秒で上って薄れる（絵の画素にそろえる）。p：煙の出る所（屋根の上）
 */
export function smoke(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, now: number, seed: number) {
  const T = 1800;
  for (let k = 0; k < 3; k++) {
    const f = ((now + seed * 97 + (k * T) / 3) % T) / T;
    const sz = 6 + Math.round(f * 8) * 2;
    const x = p.x - 4 + Math.round(Math.sin(f * 3 + k) * 4 + f * 14);
    const y = p.y - 14 - Math.round(f * 46);
    ctx.globalAlpha = 0.55 * (1 - f);
    px(ctx, x - sz / 2, y - sz / 2, sz, sz, '#d9dde3');
    px(ctx, x - sz / 2, y + sz / 2 - 2, sz, 2, '#9aa0aa');
  }
  ctx.globalAlpha = 1;
}
