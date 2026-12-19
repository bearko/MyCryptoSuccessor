/**
 * R10-04：地図のドットをくっきり見せる拡大率の段。
 * 絵は 1 ドット＝絵の 1px で作ってある。拡大率×dpr（＝1 ドットが端末の何画素か）を 1/4・1/2・1・2・3・4・6 の段にそろえると、
 * 1 以上は整数倍（補間なし）、1/2 と 1/4 はちょうど 2×2・4×4 の平均になり、にじまない。
 * ピンチの途中は自由な拡大率（指を離したら近い段へ吸いつく）。縮小した全体表示（段より小さい所）は自由のまま。
 */

/** 1 ドット＝端末の何画素か、の段 */
export const CRISP_Z = [0.25, 0.5, 1, 2, 3, 4, 6] as const;
/** 町の中の拡大率の範囲（以前と同じ 0.25〜2 の近く） */
const ZOOM_MIN = 0.2;
const ZOOM_MAX = 2;

/**
 * canvas の細かさ：端末の画素の比が整数（1・2・3）ならそのまま（3 の端末でも 1 ドット＝1 画素にできるように）。
 * 端数の端末は以前と同じく 2 まで
 */
export function crispDpr(dpr: number): number {
  const d = dpr || 1;
  const r = Math.round(d);
  if (Math.abs(d - r) < 0.02 && r >= 1 && r <= 3) return r;
  return Math.min(2, d);
}

/** 町の中の拡大率の段（ホイール・＋／−・吸いつく先） */
export function crispSteps(dpr: number): number[] {
  return CRISP_Z.map((z) => z / dpr).filter((zm) => zm >= ZOOM_MIN - 1e-9 && zm <= ZOOM_MAX + 1e-9);
}

/** いちばん近い段（比で近い方）。段のいちばん下より十分小さい（全体表示）ときは、そのまま */
export function snapZoom(zoom: number, dpr: number): number {
  const st = crispSteps(dpr);
  if (!st.length || zoom < st[0] * 0.8) return zoom;
  let best = st[0];
  for (const z of st) if (Math.abs(Math.log(z / zoom)) < Math.abs(Math.log(best / zoom))) best = z;
  return best;
}

/** その拡大率が段の上か（くっきり描ける） */
export const onStep = (zoom: number, dpr: number) => crispSteps(dpr).some((z) => Math.abs(z - zoom) < 1e-6);

/**
 * 開いたときの拡大率。スマホ（幅 600 未満）：
 * - dpr 3 は 1 ドット＝端末の 1 画素（1/3 倍。見える広さは以前の 0.3 とほぼ同じ・くっきり）。
 * - dpr 2 は 1 ドット＝端末の 1/2 画素（0.25 倍＝2×2 の平均。見える広さは横 7.8 マス）。1 画素（0.5 倍）にすると横 3.9 マスしか見えず、
 *   自社のお店と他社を見わたせない。経営の遊びは見わたせることを先に取り、くっきりの段へは ＋ か つまむ操作 1 回で寄れるようにした（まとめ役の決め）。
 * PC は dpr 1 で 1/2 画素・dpr 2 で 1 画素（以前と同じ 0.5）。
 */
export const PHONE_Z: Record<number, number> = { 1: 0.5, 2: 0.5, 3: 1 };
export function homeZoom(dpr: number, narrow: boolean): number {
  if (narrow) return snapZoom((PHONE_Z[Math.round(dpr)] ?? 0.5) / dpr, dpr);
  return snapZoom(0.5, dpr);
}

/** 画面の画素にそろえた平行移動（拡大率×dpr が段のとき、絵の画素が端末の画素の格子に乗るように） */
export const snapPx = (v: number, dpr: number) => Math.round(v * dpr) / dpr;
