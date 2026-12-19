/**
 * 地図の地面の層（R6-05）：地面・道路・砂浜・海・動かない荒れ地を、ワールド座標の升目（チャンク）ごとに 1 度だけ描いて覚えておく。
 * 毎回の描き直しは、見えているチャンクを貼るだけ（地面のタイル 1 枚ずつの drawImage をやめる）。
 *
 * - 細かさ（level）：画面の画素 1 つ ≒ 絵の画素 1 つ。拡大（zoom×dpr ≥ 1）は 1 のまま（貼るときに整数倍で広げる）、
 *   縮小は 1/2・1/4…の段（その段より小さい分だけ、貼るときに縮める）。
 * - 海は 2 コマ。海を含むチャンクだけ、コマごとに覚える。
 * - key（道路・荒れ地の状態・隣の町・町）が変わったら全部捨てる。絵の読み込み中は覚えない（呼ぶ側がその場で描く）。
 * - メモリ：覚えておく画素の合計に上限（見えていないチャンクから古い順に捨てる）。
 */

/**
 * チャンク 1 辺の画素（覚えておく絵の画素）。小さめにする：1 コマで貼る大きな絵の合計が 20MB ほどをこえると、
 * ブラウザが描く命令をためずにその場で塗るようになり、かえって重くなる（測った：516px 四方を 20 枚なら 0.45ms、40 枚で 16.6ms）
 */
export const CHUNK = 256;
/** ふちの余白（縮めて貼るときに、となりのチャンクとの境目に透けた線が出ないように） */
const MARGIN = 2;
/** 覚えておく画素の合計の上限（約 40MB） */
const MAX_PIXELS = 10_000_000;

type Paint = (g: CanvasRenderingContext2D, rect: { x0: number; y0: number; x1: number; y1: number }, wf: number) => boolean;
interface Chunk {
  /** 海のコマごと（海を含まないチャンクは [0] だけ） */
  cv: (HTMLCanvasElement | null)[];
  water: boolean | null;
  used: number;
}

let key = '';
let level = 0;
const chunks = new Map<string, Chunk>();
let pixels = 0;
let tick = 0;
/** 計測用：作ったチャンクの数（テストと確かめの口） */
export const groundStats = { made: 0, blits: 0 };

/** 拡大率×dpr から、覚えておく細かさの段 */
export function groundLevel(z: number): number {
  if (z >= 1) return 1;
  // z 以下でいちばん近い 1/2 の累乗（くっきりの段 1/2・1/4 ではちょうど等倍。ピンチの途中は少し広げて貼る：覚える画素を増やさない）
  let l = 1;
  while (l > z + 1e-9 && l > 1 / 64) l /= 2;
  return l;
}

/** 見えている範囲（ワールド座標）にかかるチャンクの番号 */
export function chunkRange(view: { x0: number; y0: number; x1: number; y1: number }, lv: number) {
  const cw = CHUNK / lv;
  return { cx0: Math.floor(view.x0 / cw), cx1: Math.floor(view.x1 / cw), cy0: Math.floor(view.y0 / cw), cy1: Math.floor(view.y1 / cw), cw };
}

function drop(c: Chunk) {
  for (const cv of c.cv)
    if (cv) {
      pixels -= cv.width * cv.height;
      cv.width = cv.height = 0;
    }
}
/** 全部捨てる（町を移ったときなど。key が変われば自動で捨てる） */
export function resetGround() {
  for (const c of chunks.values()) drop(c);
  chunks.clear();
  pixels = 0;
  key = '';
}

function make(lv: number, cx: number, cy: number, wf: number, paint: Paint, c: Chunk, ready: () => boolean) {
  const cw = CHUNK / lv;
  const m = MARGIN / lv;
  // canvas のまま持つ（ImageBitmap にすると、縮めて貼るたびに縮小の下ごしらえをやり直すブラウザがあり、7 倍重かった）
  const cv = document.createElement('canvas');
  cv.width = cv.height = CHUNK + MARGIN * 2;
  const g = cv.getContext('2d')!;
  const x0 = cx * cw - m;
  const y0 = cy * cw - m;
  g.setTransform(lv, 0, 0, lv, -x0 * lv, -y0 * lv);
  g.imageSmoothingEnabled = lv < 1;
  const water = paint(g, { x0, y0, x1: x0 + cw + m * 2, y1: y0 + cw + m * 2 }, wf);
  // 描いているあいだに初めて使う絵を読み始めた（まだ欠けている）ときは、覚えずにこの回だけ使う
  if (!ready()) return cv;
  c.water = water;
  c.cv[water ? wf : 0] = cv;
  pixels += cv.width * cv.height;
  groundStats.made++;
  return cv;
}

/**
 * 地面の層を貼る。ctx はワールド座標の変換が入っている前提。
 * z：拡大率×dpr。view：見えている範囲（ワールド座標）。ready：絵が読み終わっているか。戻り値 false：覚えられない（呼ぶ側がその場で描く）
 */
export function blitGround(ctx: CanvasRenderingContext2D, z: number, view: { x0: number; y0: number; x1: number; y1: number }, k: string, wf: number, paint: Paint, ready: () => boolean): boolean {
  if (typeof document === 'undefined' || !ready()) return false;
  const lv = groundLevel(z);
  if (k !== key || lv !== level) {
    resetGround();
    key = k;
    level = lv;
  }
  tick++;
  const { cx0, cx1, cy0, cy1, cw } = chunkRange(view, lv);
  for (let cy = cy0; cy <= cy1; cy++)
    for (let cx = cx0; cx <= cx1; cx++) {
      const id = `${cx},${cy}`;
      let c = chunks.get(id);
      if (!c) {
        c = { cv: [null, null], water: null, used: tick };
        chunks.set(id, c);
      }
      c.used = tick;
      let cv = c.water === false ? c.cv[0] : c.cv[wf];
      if (!cv) cv = make(lv, cx, cy, wf, paint, c, ready);
      // 海を含まないチャンクは、どちらのコマでも同じ絵
      if (c.water === false) cv = c.cv[0] ?? cv;
      ctx.drawImage(cv!, MARGIN, MARGIN, CHUNK, CHUNK, cx * cw, cy * cw, cw, cw);
      groundStats.blits++;
    }
  // 上限をこえたら、見えていないチャンクを古い順に捨てる
  if (pixels > MAX_PIXELS) {
    const old = [...chunks.entries()].filter(([, c]) => c.used !== tick).sort((a, b) => a[1].used - b[1].used);
    for (const [id, c] of old) {
      if (pixels <= MAX_PIXELS * 0.8) break;
      drop(c);
      chunks.delete(id);
    }
  }
  return true;
}
