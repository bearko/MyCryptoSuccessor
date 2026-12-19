/**
 * フェーズ 1 の地図：草地と道路、建物、持ち主の縁（自社は青緑・他社は赤）、運搬の荷車。
 * 絵の置き方は ../render.ts と同じ規格。
 */
import { t } from '../../i18n';
import { drawRef } from '../../render/images';
import { DEF, artId } from '../defs';
import { art, artOf, center, depthOf, diamond, drawArt, drawBuilding, drawCell, image, loading, scaffoldAt, tinted, type Camera, type Effect } from '../render';
import { blitGround } from './groundcache';
import { cells, frontCell, type Dir } from '../sim';
import { PRODUCT, TIERS, skuParts, type Sku } from './data';
import { COIN_KEEP, COIN_MS, PLUS_MS, along, drawRing, drawWalker, floatText, type Anim } from './anim';
import { DUNGEON, cellsOf, craftDays, defOf, isGate, doorOf, wsDef, facilityStatus, ground, isRoad, isVacant, myDepots, myWorkshop, roadPath, siteProgress, speed, staffOf, wasteSpots, type P1State, type Stop } from './model';
import { areaPaint, companyColor } from './trade';
import { bounds, cacheScale, covered, drawBorders, drawWorld, roadAt, type World } from './worldrender';
import { standing } from './digview';
import { RUIN } from './company';
import { chiefHome } from './digmeet';
import { WALKER_ART } from './walkers';
import { townLooks } from './townlook';
import * as deco from './mapdeco';
import { flag, frontEdges, hasArt, pennant, roofTop, shopDeco, smoke } from './mapdeco';
import { borderAt } from './tariff';
import { MAPVIZ_COLOR, areaCells, routeLines, type Heat } from './mapviz';

import { extImage } from './ui';
export interface P1Ghost {
  id: string;
  i: number;
  j: number;
  dir: Dir;
  ok: boolean;
  /** 段 FACTORY1a：工房の建て替え（新しい段の形の影）と、置ける場所の光（マスの番号 j×n+i） */
  up?: { lv: 1 | 2; spots: Set<number> };
  /** お店を置くとき：商圏（近いマスほど濃く） */
  area?: boolean;
  /** 人流解析：お客さんの多い区画（上位 20%）。薄い金色に塗る */
  hot?: Set<number>;
}
/** 段 MAP1：地図に重ねる見える化（main.ts が切り替える。描くデータは mapviz.ts） */
export interface MapViz {
  /** 流れの線（調達・輸送） */
  lines: boolean;
  /** お店の集客エリア（only：その店だけ） */
  area: { only: number | null } | null;
  /** 置くモードの塗り（shop＝見込み客・days＝工房からの日数） */
  heat: { kind: 'shop' | 'days'; data: Heat } | null;
}

function roadMask(s: P1State, i: number, j: number, w: World | null = null) {
  // つながった地図：隣のセクタの道路にもつなぐ
  const r = w ? (x: number, y: number) => roadAt(s, w, x, y) : (x: number, y: number) => isRoad(s, x, y);
  return (r(i, j - 1) ? 1 : 0) | (r(i + 1, j) ? 2 : 0) | (r(i, j + 1) ? 4 : 0) | (r(i - 1, j) ? 8 : 0);
}


const OWN = '#3fd6c4';

/** 小さな荷車（運搬中の便） */
function cart(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#1d1a24';
  ctx.fillRect(x - 15, y - 21, 30, 17);
  ctx.fillStyle = '#c98a4a';
  ctx.fillRect(x - 13, y - 19, 26, 13);
  ctx.fillStyle = '#e8b56a';
  ctx.fillRect(x - 13, y - 19, 26, 4);
  ctx.fillStyle = '#1d1a24';
  ctx.fillRect(x - 11, y - 5, 6, 6);
  ctx.fillRect(x + 5, y - 5, 6, 6);
}

/** reduced-motion（脈打つ演出を止める。テストでは matchMedia が無い） */
const rmq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
// 動きを減らすか：新しい画面（is-uxc）では設定の is-calm（自動＝端末の設定・入・切）1 つに従う。今の画面では端末の設定（所見 R5-17）。
// 呼ぶたびに matchMedia を作らない（R6-05 付録。端末の設定が変わればそのまま追いかける）
const reducedMotion = () => (typeof document !== 'undefined' && document.documentElement.classList.contains('is-uxc') ? document.documentElement.classList.contains('is-calm') : !!rmq?.matches);

/**
 * 段 UX1（B-2）：チュートリアルの「ここに建ててみて！」のマス。縁は画面で 3px の金色、まわりに金色の輪が 1.2 秒ごとに外へ広がる。
 * zoom：画面の px をそろえるため。reduced-motion では輪を出さず縁だけ
 */
export function markRing(ctx: CanvasRenderingContext2D, i: number, j: number, zoom: number, now: number) {
  const c = center(i, j);
  const px = 3 / Math.max(0.1, zoom);
  const ring = (grow: number, alpha: number, width: number) => {
    ctx.strokeStyle = `rgba(255,214,90,${alpha.toFixed(3)})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 55 - grow * 0.55);
    ctx.lineTo(c.x + 100 + grow, c.y);
    ctx.lineTo(c.x, c.y + 55 + grow * 0.55);
    ctx.lineTo(c.x - 100 - grow, c.y);
    ctx.closePath();
    ctx.stroke();
  };
  if (!reducedMotion()) {
    const ph = (now % 1200) / 1200;
    ring(ph * 70, 0.9 * (1 - ph), px * (1.4 - ph * 0.8));
  }
  ring(0, 1, px);
}

/** マスのふちを線で */
function edge(ctx: CanvasRenderingContext2D, i: number, j: number, color: string) {
  const c = center(i, j);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - 55);
  ctx.lineTo(c.x + 100, c.y);
  ctx.lineTo(c.x, c.y + 55);
  ctx.lineTo(c.x - 100, c.y);
  ctx.closePath();
  ctx.stroke();
}

/**
 * 地面の層（R6-05）：rect（ワールド座標）にかかる地面・道路・砂浜・海と、動かない荒れ地を描く。海を描いたら true。
 * groundcache.ts がチャンクごとに 1 度だけ呼ぶ（覚えられないときは drawP1 がその場で呼ぶ）
 */
/** R10-10：草地の色の加工（地面の層と隣の町で同じ） */
export const GRASS_TONE = 'brightness(0.9) saturate(0.75)';
function paintGround(ctx: CanvasRenderingContext2D, s: P1State, world: World | null, rect: { x0: number; y0: number; x1: number; y1: number }, wf: number, live: boolean[]): boolean {
  const water = image(`tiles/water${wf}.png`);
  // R10-10：草地は主役（建物）より 1 段控えめに（明るさ −10%・彩度 −25%。加工した絵は 1 度だけ作る）
  const grass = tinted(image('tiles/grass.png'), GRASS_TONE);
  const sand = image('tiles/sand.png');
  // タイルの絵（200×200）はマスの真ん中から 左右 100・上 114・下 86
  const hit = (cx: number, cy: number, l: number, r: number, t: number, b: number) => cx + r > rect.x0 && cx - l < rect.x1 && cy + b > rect.y0 && cy - t < rect.y1;
  let wet = false;
  for (let d = -4; d < s.n * 2 + 4; d++) {
    for (let i = -2; i <= d + 2; i++) {
      const j = d - i;
      if (i < -2 || j < -2 || i >= s.n + 2 || j >= s.n + 2) continue;
      const c = center(i, j);
      if (!hit(c.x, c.y, 100, 100, 114, 86)) continue;
      const g = ground(s, i, j);
      // まわりの砂浜・水は、隣のセクタがあれば描かない（地図がつながって見える）
      if (!g && covered(world, i, j)) continue;
      if (g === 'road') drawCell(ctx, image(`tiles/road${roadMask(s, i, j, world)}.png`), i, j);
      else if (g === 'grass') drawCell(ctx, grass, i, j);
      else if (i === -1 || j === -1 || i === s.n || j === s.n) drawCell(ctx, sand, i, j);
      else {
        drawCell(ctx, water, i, j);
        wet = true;
      }
    }
  }
  // 荒れ地（動かない物だけ。光っている・復興の演出中は drawP1 がその場で描く）。絵の範囲：左右 210・上 100・下 175
  const wastes = s.dig ? wasteSpots(s.dig.sector) : [];
  wastes.forEach((sp, k) => {
    const c = center(sp[0], sp[1]);
    if (!live[k] && hit(c.x, c.y, 210, 210, 100, 175)) drawWaste(ctx, s, k, sp, 0, false, null);
  });
  return wet;
}

/** 地面の層の作り直しの鍵：町・隣の町・道路・荒れ地の状態（掘った・復興・ダンジョン・発掘中）・その場で描く荒れ地 */
function groundKey(s: P1State, world: World | null, live: boolean[]): string {
  let h = 0;
  const g = s.ground;
  for (let k = 0; k < g.length; k++) if (g[k] === 'road') h = (Math.imul(h, 31) + k + 1) | 0;
  const sites = (s.dig?.sites ?? []).map((st, k) => `${st?.done ? 1 : 0}${st?.revived ? 1 : 0}${s.dig?.dungeon?.site === k ? 1 : 0}${s.digRun?.site === k ? 1 : 0}${live[k] ? 1 : 0}`).join('');
  return `${s.seed}:${s.sector ?? ''}:${s.n}:${world?.key ?? ''}:${h}:${s.dig?.sector ?? ''}:${sites}`;
}

/** 地面の層を最後に描いたときの鍵（同じなら bg を描き直さない） */
let lastBg = '';
/** 地面の層の canvas を作り直した（大きさを変えた）ときに呼ぶ：次の描き直しで必ず描く */
export const invalidateGround = () => void (lastBg = '');
/**
 * world：つながった地図（関所を開けたあと。隣のセクタを描く）。
 * overview：縮小して全体を見ているとき（隣のセクタは覚えておいた絵の細かさ。人・荷車・吹き出しは描かない）
 */
export function drawP1(ctx: CanvasRenderingContext2D, s: P1State, cam: Camera, w: number, h: number, dpr: number, now: number, fx: Effect[], ghost: P1Ghost | null, selected: number | null, cell: [number, number] | null = null, placeable: Set<number> | null = null, anim: Anim | null = null, world: World | null = null, overview: number | null = null, viz: MapViz | null = null, bg: CanvasRenderingContext2D | null = null) {
  // R10-04：1 ドットが端末の何画素か（z）。平行移動は端末の画素にそろえる（絵の画素が画素の格子に乗る）。
  // z が 1・2・3… のときは補間なし（整数倍）。1/2・1/4 は補間ありでちょうど 2×2・4×4 の平均。途中の拡大率（ピンチ中）は補間あり
  const z = cam.zoom * dpr;
  const tx = Math.round((w / 2) * dpr - cam.x * z);
  const ty = Math.round((h / 2) * dpr - cam.y * z);
  const smooth = !(z >= 1 && Math.abs(z - Math.round(z)) < 1e-6);
  // 見えている範囲（ワールド座標）
  const vx0 = cam.x - w / 2 / cam.zoom;
  const vx1 = cam.x + w / 2 / cam.zoom;
  const vy0 = cam.y - h / 2 / cam.zoom;
  const vy1 = cam.y + h / 2 / cam.zoom;
  // R6-05：画面の外を先に切る。物の基準（手前のマスの真ん中）から、絵は上へ高く・左右と下へは少しだけはみ出す
  // （以前は 4 方向に 400 の余白：拡大したときは描いた絵の 7 割が画面の外だった）
  const pad = 400;
  const left = vx0 - 220;
  const right = vx1 + 220;
  const top0 = vy0 - 120;
  const bottom = vy1 + 380;
  const visible = (i: number, j: number) => {
    const c = center(i, j);
    return c.x > left && c.x < right && c.y > top0 && c.y < bottom;
  };
  // つながった地図：いまのセクタより奥のセクタを先に
  const regionVis = (r: { oi: number; oj: number; n: number }) => {
    const b = bounds(r);
    return b.x0 < vx1 && b.x0 + b.w > vx0 && b.y0 < vy1 && b.y0 + b.h > vy0;
  };
  // 荒れ地（2 × 2）：乾いた土・小石・石垣のかけら・枯れ草。発掘中は杭とロープ（仮の絵。docs/ISLAND_ART_TODO.md）
  const wastes = s.dig ? wasteSpots(s.dig.sector) : [];
  // 光っている・復興の演出中の荒れ地は、毎回その場で描く（ほかは地面の層に焼く）
  const reviveT0 = (k: number) => (anim?.revive?.site === k ? anim.revive.t0 : null);
  const live = wastes.map((_, k) => anim?.wasteGlow === k || (reviveT0(k) != null && now - reviveT0(k)! < 2000));
  const wf = Math.floor(now / 700) % 2;
  const gk = groundKey(s, world, live);
  // R6-05：地面の層。bg（地図の下に重ねた別の canvas）があれば、地面・海・奥の町はそちらに描き、
  // カメラ・地面・海のコマが変わったときだけ描き直す（人や荷車だけが動くコマでは地面を描かない）
  const bgKey = `${gk}|${wf}|${tx},${ty},${z}|${w},${h}|${overview ?? ''}|${world ? world.key : ''}`;
  const g = bg ?? ctx;
  if (bg) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }
  if (!bg || bgKey !== lastBg || loading()) {
    g.save();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#2f6fae';
    g.fillRect(0, 0, w, h);
    g.setTransform(z, 0, 0, z, tx, ty);
    g.imageSmoothingEnabled = smooth;
    if (world) drawWorld(g, s, world, 'back', visible, regionVis, now, overview, cacheScale(cam.zoom, dpr));
    // 地面（覚えておいたチャンクを貼る）。読み込み中などで覚えられないときは、その場で描く
    if (!blitGround(g, z, { x0: vx0, y0: vy0, x1: vx1, y1: vy1 }, gk, wf, (c, r, f) => paintGround(c, s, world, r, f, live), () => !loading()))
      paintGround(g, s, world, { x0: left, y0: top0, x1: right, y1: bottom }, wf, live);
    g.restore();
    lastBg = bg && !loading() ? bgKey : '';
  }
  ctx.save();
  ctx.setTransform(z, 0, 0, z, tx, ty);
  ctx.imageSmoothingEnabled = smooth;
  wastes.forEach((sp, k) => {
    if (live[k] && (visible(sp[0], sp[1]) || visible(sp[0] + 1, sp[1] + 1))) drawWaste(ctx, s, k, sp, now, anim?.wasteGlow === k, reviveT0(k));
  });
  // 置くとき：置けないマスは暗く、置く場所は緑（置ける）か赤（置けない）
  if (placeable)
    for (let j = 0; j < s.n; j++)
      for (let i = 0; i < s.n; i++) if (!placeable.has(j * s.n + i) && visible(i, j)) diamond(ctx, i, j, 'rgba(14,18,30,0.55)');

  // 置くとき：荒れ地は赤く（発掘許可をもらって掘りきると建てられる。復興した土地は除く。ダンジョンの入り口は赤いまま）
  if (placeable)
    wastes.forEach(([i0, j0], k) => {
      if (s.dig?.sites[k]?.revived) return;
      for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) if (visible(i0 + di, j0 + dj)) diamond(ctx, i0 + di, j0 + dj, 'rgba(225,60,60,0.42)');
    });

  // 段 FACTORY1a：建て替えの置ける場所の光（新しい形が収まるマス。MAP1 の空き地の塗りと同じく地面の層に。reduced-motion では脈打たない）
  if (ghost?.up) {
    const a = reducedMotion() ? 0.42 : 0.34 + 0.12 * Math.sin(now / 260);
    for (const k of ghost.up.spots) {
      const i = k % s.n;
      const j = Math.floor(k / s.n);
      if (visible(i, j)) diamond(ctx, i, j, hexA(MAPVIZ_COLOR.days[1], a));
    }
  }
  // 人流解析：お客さんの多い区画を薄い金色に（置けないマスの暗さの上に）
  if (ghost?.hot)
    for (const k of ghost.hot) {
      const i = k % s.n;
      const j = Math.floor(k / s.n);
      if (visible(i, j)) diamond(ctx, i, j, 'rgba(255,200,60,0.5)');
    }

  // 段 MAP1：空き地の見込み客（お店）・工房からの日数（倉庫・工房・拠点）の塗り（置くモード。置けるマスだけ）
  if (viz?.heat) {
    const pal = viz.heat.kind === 'shop' ? MAPVIZ_COLOR.heat : MAPVIZ_COLOR.days;
    for (const c of viz.heat.data.cells.values()) {
      const i = c.k % s.n;
      const j = Math.floor(c.k / s.n);
      if (!visible(i, j)) continue;
      // 日数は近い（小さい）ほど明るく：段を逆に
      const b = viz.heat.kind === 'shop' ? viz.heat.data.band(c.est) : 4 - viz.heat.data.band(c.est);
      diamond(ctx, i, j, hexA(pal[b], 0.5));
    }
  }
  // 段 MAP1：お店の集客エリア（自店＝赤の半透明の菱形・被り＝濃く・他店＝青）。置くときはゴーストにも同じ塗り
  // （以前の金色の「近いほど濃い」塗りは、この赤に替えた）
  if (viz?.area || ghost?.area) {
    const ac = areaCells(s, { only: viz?.area && viz.area.only != null ? viz.area.only : null, ghost: ghost?.area ? ghost : null, rivals: true });
    for (const [k, n] of ac.rival) {
      const i = k % s.n;
      const j = Math.floor(k / s.n);
      // ヒートマップの上では他店の塗りは薄く（ふちの線で分かる）
      if (ground(s, i, j) && visible(i, j)) diamond(ctx, i, j, hexA(MAPVIZ_COLOR.rival, viz?.heat ? 0.1 : Math.min(0.5, 0.22 + 0.1 * (n - 1))));
    }
    for (const [k, n] of ac.mine) {
      const i = k % s.n;
      const j = Math.floor(k / s.n);
      if (ground(s, i, j) && visible(i, j)) diamond(ctx, i, j, hexA(MAPVIZ_COLOR.mine, Math.min(0.72, 0.3 + 0.22 * (n - 1))));
    }
    // 建物の下は塗りが隠れるので、範囲のふちを線で（菱形の形が分かる）
    areaEdge(ctx, s, ac.rival, MAPVIZ_COLOR.rival, cam.zoom, visible);
    areaEdge(ctx, s, ac.mine, MAPVIZ_COLOR.mine, cam.zoom, visible);
  }
  // 段 MAP1：サプライチェーンの線（調達＝橙の点線・輸送＝青の点線と「N 日」の札）。地面の層（荷車・人は上を通る）
  // 点線の流れは遊びの時計（anim.clock）で：時間を止めているあいだは流さない（R10-07 の飾りの描き直しで流れて見えないように）
  if (viz?.lines) drawRoutes(ctx, s, cam.zoom, anim?.clock ?? now, visible);

  // 営業（Rare の町 ②）：商圏の塗り分け（マスごとに、お客さんがいちばん行く会社の色。濃いほど取り分が大きい。仮の塗り。docs/ISLAND_ART_TODO.md）
  if (areaOverlay.on && s.area) {
    const key = `${s.day}:${s.buildings.length}:${s.buildings.filter((b) => b.owner === 'me').length}:${s.skills.length}`;
    if (paintCache.key !== key) paintCache = { key, cells: areaPaint(s) };
    for (let j = 0; j < s.n; j++)
      for (let i = 0; i < s.n; i++) {
        const p = paintCache.cells[j * s.n + i];
        if (!p || !visible(i, j)) continue;
        diamond(ctx, i, j, hexA(companyColor(s, p.g), 0.18 + 0.5 * Math.min(1, p.v * 1.3)));
      }
  }
  // チュートリアル：建ててもらう場所（金色に光るマスと「ここに建ててみて！」）
  // 段 UX1（B-2）：地面の層に薄く塗るだけでは荒れ地と見分けにくかった。縁を画面で 3px の金色にし、金色の輪を外へ脈打たせる
  // （reduced-motion では脈打たない）
  if (anim?.mark) {
    const a = 0.35 + 0.25 * Math.sin(now / 220);
    diamond(ctx, anim.mark.i, anim.mark.j, `rgba(255,214,90,${a.toFixed(3)})`);
  }
  const sel = selected != null ? s.buildings.find((b) => b.uid === selected) : null;
  if (sel) for (const [x, y] of cellsOf(sel, false)) diamond(ctx, x, y, 'rgba(255,230,120,0.35)');
  else if (cell) diamond(ctx, cell[0], cell[1], 'rgba(255,230,120,0.45)');

  type Item = { depth: number; draw: () => void };
  const items: Item[] = [];
  const look = artLook(s);
  const crafting = s.slots.some((sl) => sl.running);
  // 止まっている理由（0.25 秒に 1 回。吹き出しと同じ）
  const stops = new Map<number, Stop>();
  for (const x of bubbleList(s)) if (!('kind' in x.st)) stops.set(x.b.uid, x.st.stop);
  for (const b of s.buildings) {
    // 段 FACTORY1a：工房は段の形（町工場 1×2・大工場 2×2）。関所・町の長の家・境の拠点は専用の絵（artLook）
    const def = look(b, defOf(b));
    const [fi, fj] = frontCell(def, b.i, b.j, b.dir);
    // 建て替えの途中：新しい形のマス（いまの形と重ならないマス）に足場。工房は前の形のまま動く（足場は演出。マスは予約）
    if (b.up && !overview) {
      const nd = wsDef(b.up.lv);
      const own = cells(def, b.i, b.j, b.dir);
      const k = 1 - (b.up.left - (anim?.frac ?? 0)) / b.up.days;
      for (const [x, y] of cells(nd, b.up.i, b.up.j, b.up.dir))
        if (!own.some(([p, q]) => p === x && q === y) && visible(x, y)) items.push({ depth: (x + y) * 1000 + x + 0.2, draw: () => scaffoldAt(ctx, nd, x, y, k) });
    }
    if (!visible(fi, fj)) continue;
    const eff = fx.find((e) => e.uid === b.uid);
    items.push({
      depth: depthOf(def, b.i, b.j, b.dir),
      draw: () => {
        // 廃墟（ランクアップの災害。発掘 v2 の 7 段目）：元の建物の絵を暗く・傾けて、瓦礫とひびを重ねる（仮の絵。docs/ISLAND_ART_TODO.md）
        if (b.owner === RUIN) {
          drawRuin(ctx, b, def, now);
          return;
        }
        // 空き店舗（Rare の町 ②：撤退した他社の店の跡）：シャッターを下ろした絵と札（閉まったばかりは、シャッターが下りる）
        if (isVacant(b)) {
          drawVacant(ctx, b, def, now, shutterFx.get(b.uid) ?? null);
          return;
        }
        // R5-04：置いた瞬間の足場の落下・完成の小さな跳ね
        const lift = buildLift(b.uid, now);
        if (lift) {
          ctx.save();
          ctx.translate(0, Math.round(lift));
        }
        drawOwned();
        if (lift) ctx.restore();
      },
    });
    function drawOwned() {
        // R10-16：店員・職人がいない／休憩中は暗く。R10-06：本店（工房）は明るく（地図でいちばん暗い絵だった）
        const st = b.owner === 'me' && b.left <= 0 ? stops.get(b.uid) : undefined;
        const dim = !!st && DIM_STOPS.has(st);
        const ws = b.owner === 'me' && b.id === 'workshop';
        if (b.left <= 0 && !eff && (dim || ws)) drawArt(ctx, tinted(def.art ? artOf(def, b.dir) : art(b.id, b.dir), `${ws ? 'brightness(1.22) saturate(1.1)' : ''} ${dim ? 'brightness(0.6) saturate(0.55)' : ''}`.trim()), def, b);
        else drawBuilding(ctx, b, def, now, eff);
        if (b.owner === 'town' || b.left > 0) return;
        // R10-02：持ち主の縁は建物のあと、手前の 2 辺に（土台に隠れない。画面で 2px）
        const color = b.owner === 'me' ? OWN : companyColor(s, b.owner);
        const cs = cells(def, b.i, b.j, b.dir);
        frontEdges(ctx, cs, color, Math.max(3, 2 / Math.max(0.05, cam.zoom)));
        if (overview) return;
        // 屋根の上：自社は社旗（本店は会社のランクで本数と竿頭）・他社は会社の色の小旗
        const im = def.art ? artOf(def, b.dir) : art(b.id, b.dir);
        if (!im.complete || !im.naturalWidth) return;
        // 旗は屋根の左の 1/4 の所（真ん中は吹き出しが重なる）。絵は左上を原点に、幅 w で描かれている
        const [fi2, fj2] = frontCell(def, b.i, b.j, b.dir);
        const fc = center(fi2, fj2);
        const iw = im.naturalWidth;
        const ax = def.size === 4 ? iw / 2 : def.size === 2 ? (b.dir === 'ld' || b.dir === 'ru' ? iw - 100 : 100) : 100;
        const left = fc.x - ax;
        const y0 = fc.y + 55 - (im.naturalHeight - 31);
        const fl = b.dir === 'ld' || b.dir === 'ru';
        const at = (f: number) => ({ x: left + iw * f, y: y0 + roofTop(im, fl ? 1 - f : f) + 10 });
        const fr = reducedMotion() ? 0 : Math.floor(now / 300) % 2;
        if (b.owner !== 'me') {
          const p = at(0.3);
          pennant(ctx, p.x, p.y, color, fr);
        } else if (ws) {
          const tier = s.tier ?? 'C';
          const gold = tier === 'E' || tier === 'L';
          const p = at(0.28);
          flag(ctx, p.x, p.y, OWN, TIERS[tier as keyof typeof TIERS].color, fr, gold, 40);
          if (tier !== 'C' && tier !== 'U') {
            const q = at(0.72);
            flag(ctx, q.x, q.y, OWN, TIERS[tier as keyof typeof TIERS].color, fr ^ 1, gold, 32);
          }
        } else {
          const p = at(0.3);
          flag(ctx, p.x, p.y, OWN, '#ffffff', fr);
        }
        // 自社の建物：設備投資の段の合計で、手前ののぼりが増える（1 段〜1 本・4 段〜2 本）
        if (b.owner === 'me') shopDeco(ctx, fc.x, fc.y, Object.values(b.inv ?? {}).reduce((a: number, v) => a + (v ?? 0), 0), OWN, fr);
        // R10-07：作っている工房の煙突から煙（計画中・一時停止でも飾りとして流れる。reduced-motion では出さない）
        if (ws && crafting && !reducedMotion()) smoke(ctx, at(0.62), now, b.uid);
    }
  }
  // 荒れ地の旗（発掘許可あり）：建物と同じく奥から手前へ
  wastes.forEach(([i0, j0], k) => {
    const st = s.dig?.sites[k];
    if (!visible(i0, j0)) return;
    // 復興した土地の「復興」の立て札（建物が建っていなければ）・ダンジョンの入り口の門（仮の絵。docs/ISLAND_ART_TODO.md）
    const t0 = anim?.revive?.site === k ? anim.revive.t0 : null;
    if (st?.revived && !s.buildings.some((b) => cellsOf(b).some(([x, y]) => x >= i0 && y >= j0 && x < i0 + 2 && y < j0 + 2))) items.push({ depth: (i0 + j0) * 1000 + i0 + 0.3, draw: () => reviveSign(ctx, i0, j0, t0, now) });
    if (s.dig?.dungeon?.site === k) items.push({ depth: (i0 + j0 + 2) * 1000 + i0 + 0.4, draw: () => dungeonGate(ctx, i0, j0, t0, now, s.digRun?.site === DUNGEON) });
    if (!st?.permit || st.done || s.digRun?.site === k) return;
    items.push({ depth: (i0 + j0) * 1000 + i0 + 0.3, draw: () => wasteFlag(ctx, i0, j0, now) });
    // 段 DIG3：荒れ地の上の進捗の札「⛏ N%」（R1 の「発掘の見える化」の先取り。発掘隊が掘った進みが地図で分かる）
    const pct = Math.round(siteProgress(s, k) * 100);
    if (pct > 0 && !overview) items.push({ depth: (i0 + j0 + 2) * 1000 + i0 + 0.35, draw: () => wasteBadge(ctx, i0, j0, pct) });
  });
  if (ghost) {
    // 段 FACTORY1a：建て替えは新しい段の形の影
    const def = ghost.up ? wsDef(ghost.up.lv) : DEF[ghost.id];
    items.push({
      depth: depthOf(def, ghost.i, ghost.j, ghost.dir) + 0.5,
      draw: () => {
        // 設置面：置けるなら緑、置けないなら赤（下の建物より上に塗る）
        for (const [x, y] of cells(def, ghost.i, ghost.j, ghost.dir)) {
          diamond(ctx, x, y, ghost.ok ? 'rgba(80,235,130,0.62)' : 'rgba(255,60,60,0.62)');
          edge(ctx, x, y, ghost.ok ? '#b8ffd0' : '#ffd0d0');
        }
        ctx.globalAlpha = ghost.ok ? 0.8 : 0.5;
        drawArt(ctx, def.art ? artOf(def, ghost.dir) : image(`b/${artId(ghost.id)}/${ghost.dir === 'rd' || ghost.dir === 'ld' ? 'rd' : 'lu'}.png`), def, ghost);
        ctx.globalAlpha = 1;
      },
    });
  }
  // 運搬中の荷車：工房（か物流拠点）からお店へ、道路をたどって行き来する（段 TRADE1b：工房を建てる前は物流拠点から）
  const ws = overview ? null : myWorkshop(s) ?? myDepots(s)[0] ?? null;
  if (ws) {
    for (const t of s.trips) {
      const to = s.buildings.find((b) => b.uid === t.to);
      const from = (t.from != null ? s.buildings.find((b) => b.uid === t.from) : null) ?? ws;
      if (!to) continue;
      const path = tripPath(s, doorOf(from), doorOf(to));
      // 1 日のうちの進みも入れて、なめらかに（日ごとに飛ばない）
      const k = Math.min(0.999, (t.total - t.left + (anim?.frac ?? 0)) / t.total);
      // 行き（荷物あり）と帰り（空）
      const back = k >= 0.5;
      const f = back ? (1 - k) * 2 : k * 2;
      const p = path.length > 1 ? along(path, f) : { i: path[0]?.[0] ?? from.i, j: path[0]?.[1] ?? from.j, di: 0, dj: 0 };
      if (!visible(Math.round(p.i), Math.round(p.j))) continue;
      // 運搬係が荷車を押して歩く。工房を出るとき・お店に入るときは、ふわっと出入りする
      const q = path.length > 1 ? along(path, Math.max(0, Math.min(1, f + (back ? -0.04 : 0.04)))) : p;
      const c = center(q.i, q.j);
      const alpha = Math.min(1, f / 0.06, (1 - f) / 0.06);
      const di = back ? -p.di : p.di;
      const dj = back ? -p.dj : p.dj;
      items.push({
        depth: (p.i + p.j) * 1000 + p.i + 0.7,
        draw: () => {
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          cart(ctx, c.x, c.y + 20);
          ctx.restore();
          drawWalker(ctx, t.hauler, p.i, p.j, di, dj, (anim?.clock ?? now) / 90, Math.max(0, alpha));
        },
      });
    }
  }
  // 歩いているヒーロー（お客さん・調達係）
  if (anim && !overview) {
    for (const wk of [...anim.crowd, ...anim.walkers]) {
      const f = (anim.clock - wk.t0) / wk.dur;
      if (f < 0 || f > 1) continue;
      const p = along(wk.path, f);
      if (!visible(Math.round(p.i), Math.round(p.j))) continue;
      // 家から出てくるとき・お店に入るときはふわっと
      const alpha = Math.min(1, f / 0.08, (1 - f) / 0.08);
      items.push({ depth: (p.i + p.j) * 1000 + p.i + 0.6, draw: () => drawWalker(ctx, wk.hero, p.i, p.j, p.di, p.dj, (anim.clock - wk.t0) / 90, alpha) });
    }
    // 注文した素材を運んでくる問屋の人
    for (const cu of anim.couriers ?? []) {
      const p = along(cu.path, cu.f);
      if (!visible(Math.round(p.i), Math.round(p.j))) continue;
      const alpha = Math.min(1, cu.f / 0.06, (1 - cu.f) / 0.06);
      const carry = image(`items/${cu.carry}.png`);
      items.push({ depth: (p.i + p.j) * 1000 + p.i + 0.6, draw: () => drawWalker(ctx, cu.hero, p.i, p.j, p.di, p.dj, anim.clock / 90, Math.max(0, alpha), carry) });
    }
    // 発掘隊の常駐（自動化）：作業していない日に掘っている荒れ地に、小さな作業員とつるはしの動き
    // （仮：歩く人の絵（MCH のヒーロー）の流用と、コードで描いたつるはし。docs/ISLAND_ART_TODO.md「常駐の作業員」）
    const sd = !s.digRun ? standing(s) : null;
    const sp = sd ? wastes[sd.site] : null;
    if (sd && sp && (visible(sp[0], sp[1]) || visible(sp[0] + 1, sp[1] + 1))) {
      const SPOTS: [number, number][] = [
        [0.55, 0.75],
        [1.25, 0.6],
        [0.8, 1.35],
        [1.45, 1.3],
        [0.35, 1.2],
      ];
      sd.heroes.slice(0, SPOTS.length).forEach((hero, n) => {
        const [di, dj] = SPOTS[n];
        const i = sp[0] + di;
        const j = sp[1] + dj;
        const ph = now / 170 + n * 1.7;
        items.push({ depth: (i + j) * 1000 + i + 0.6, draw: () => digWorker(ctx, hero, i, j, ph) });
      });
    }
    // 段 TRADE1b：輸入の幹線のトラック（隣町の工房 → 境界 → 境の拠点。週の到着の日に走る。仮の絵：コードの四角。docs/ISLAND_ART_TODO.md「段 TRADE1b」）
    for (const tk of anim.trucks ?? []) {
      const p = along(tk.path, tk.f);
      if (!visible(Math.round(p.i), Math.round(p.j))) continue;
      const c = center(p.i, p.j);
      items.push({ depth: (p.i + p.j) * 1000 + p.i + 0.75, draw: () => truck(ctx, c.x, c.y + 10, tk.back ? -p.di : p.di, tk.back ? -p.dj : p.dj, !tk.back, 1) });
    }
    // 段 TRADE1a：境界の番所（遮断機。荷が通るあいだ上がる。仮の絵：コードで描いた小屋と遮断機。docs/ISLAND_ART_TODO.md「段 TRADE1a」）
    for (const g of anim.gates ?? []) {
      const gi = g.i + g.d[0] * 0.5;
      const gj = g.j + g.d[1] * 0.5;
      if (!visible(Math.round(gi), Math.round(gj))) continue;
      items.push({ depth: (gi + gj) * 1000 + gi + 0.55, draw: () => borderGate(ctx, g.i, g.j, g.d, g.up) });
    }
    const by = anim.buyer;
    if (by && by.path.length > 1) {
      // 行き（0〜0.5）は工房から卸問屋へ、帰り（0.5〜1）は荷物を持って戻る
      const back = by.k > 0.5;
      const f = back ? (1 - by.k) * 2 : by.k * 2;
      const p = along(by.path, f);
      const carry = back && by.carry ? image(`items/${by.carry}.png`) : null;
      items.push({ depth: (p.i + p.j) * 1000 + p.i + 0.6, draw: () => drawWalker(ctx, by.hero, p.i, p.j, back ? -p.di : p.di, back ? -p.dj : p.dj, anim.clock / 90, 1, carry) });
    }
  }
  items.sort((a, b) => a.depth - b.depth);
  for (const it of items) it.draw();
  // 段 TRADE1a：荷が境界を通ったときの関税の金貨「−58 G」（上へ弾けて消える。reduced-motion では作らない：main.ts）
  if (anim && !overview) for (const x of anim.tolls ?? []) tollCoin(ctx, x.i, x.j, x.amt, (anim.clock - x.t) / 1600, cam.zoom);
  // 発掘との出会い：光らせる荒れ地のふちを、建物の上にも金色で（手前の家に隠れないように）
  if (anim?.wasteGlow != null && wastes[anim.wasteGlow]) {
    const [i0, j0] = wastes[anim.wasteGlow];
    const a = 0.45 + 0.35 * Math.sin(now / 220);
    ctx.beginPath();
    [wastePt(i0, j0, 0, 0), wastePt(i0, j0, 1, 0), wastePt(i0, j0, 1, 1), wastePt(i0, j0, 0, 1)].forEach((q, n) => (n ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
    ctx.setLineDash([22, 14]);
    ctx.lineDashOffset = -now / 30;
    ctx.strokeStyle = `rgba(255,214,90,${a.toFixed(3)})`;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // つながった地図：手前のセクタと、セクタのあいだの境界線
  if (world) {
    drawWorld(ctx, s, world, 'front', visible, regionVis, now, overview, cacheScale(cam.zoom, dpr));
    drawBorders(ctx, s, world, cam.zoom);
  }
  // 段 TRADE1b：縮小した地図では、町と町のあいだをトラックが往復する（人・荷車は描かないが、輸入の幹線は見せる。隣の町の絵に隠れないように、いちばん上に）
  if (anim && overview)
    for (const tk of anim.trucks ?? []) {
      const p = along(tk.path, tk.f);
      const c = center(p.i, p.j);
      truck(ctx, c.x, c.y + 10, tk.back ? -p.di : p.di, tk.back ? -p.dj : p.dj, !tk.back, Math.max(1, Math.min(10, 0.6 / Math.max(0.02, cam.zoom))));
    }
  if (anim?.mark) {
    // 段 UX1（B-2）：金色の輪は建物（ゴースト）の上に描く（ゴーストがその場所に重なると地面の塗りは見えない）
    markRing(ctx, anim.mark.i, anim.mark.j, cam.zoom, now);
    const c = center(anim.mark.i, anim.mark.j);
    const y = c.y - 150 - Math.abs(Math.sin(now / 300)) * 10;
    ctx.font = "900 30px 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', system-ui, sans-serif";
    const w = ctx.measureText(anim.mark.label).width + 28;
    ctx.fillStyle = '#ffd65a';
    ctx.strokeStyle = '#0f1626';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.rect(c.x - w / 2, y - 26, w, 52);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(c.x - 12, y + 24);
    ctx.lineTo(c.x, y + 44);
    ctx.lineTo(c.x + 12, y + 24);
    ctx.fill();
    ctx.fillStyle = '#0f1626';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(anim.mark.label, c.x, y + 1);
  }
  // スポットライト：見せたいところのまわりを暗く
  if (anim?.spot) {
    const c = center(anim.spot.i, anim.spot.j);
    const cy = c.y - 30;
    const r = anim.spot.r;
    const g = ctx.createRadialGradient(c.x, cy, r * 0.55, c.x, cy, r * 1.25);
    g.addColorStop(0, 'rgba(8,12,22,0)');
    g.addColorStop(1, 'rgba(8,12,22,0.62)');
    ctx.fillStyle = g;
    ctx.fillRect(left - pad, top0 - pad, right - left + pad * 2, bottom - top0 + pad * 2);
    ctx.strokeStyle = 'rgba(255,214,110,0.75)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -now / 40;
    ctx.beginPath();
    ctx.ellipse(c.x, cy + 10, r * 0.62, r * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
  if (!overview) drawBubbles(ctx, s, cam, w, h, dpr, anim);
}

// ---------------------------------------------------------------- 自社の施設の上の吹き出し

/** 2 行に分けて、吹き出しの幅をせまく */
const STOP: Record<Stop, [string, string]> = {
  sale: [t('セール', 'Big'), t('中！', 'sale!')],
  gateShut: [t('関所', 'Gate'), t('通行止め', 'closed')],
  gateOpen: [t('関所', 'Gate'), t('開通', 'open')],
  noCrafter: [t('職人', 'No'), t('不在', 'crafter')],
  crafterRest: [t('職人', 'Crafter'), t('休憩中', 'resting')],
  noItem: [t('作る物', 'Nothing'), t('未定', 'to make')],
  noMats: [t('素材', 'No'), t('不足', 'materials')],
  full: [t('倉庫', 'Storage'), t('満杯', 'full')],
  noHauler: [t('運搬係', 'No'), t('不在', 'hauler')],
  noProduct: [t('商品', 'No'), t('未定', 'product')],
  noClerk: [t('店員', 'No'), t('不在', 'clerk')],
  clerkRest: [t('店員', 'Clerk'), t('休憩中', 'resting')],
  soldOut: [t('在庫', 'Sold'), t('切れ', 'out')],
  // 段 UI5a（お店の自走）：店長は休み・従業員で営業中
  selfRun: [t('店長は休み', 'Manager off'), t('従業員で営業', 'staff run it')],
};
const BUBBLE = { craft: '#6fd08c', sell: '#f2b544', error: '#e0524f', warn: '#f39a3c', info: '#7cc6f2', line: '#0f1626' };
const FONT = "'Hiragino Kaku Gothic ProN', 'Noto Sans JP', system-ui, sans-serif";

/** 字の幅を覚える（R6-05：描き直しのたびに measureText していた） */
const widths = new Map<string, number>();
function textW(ctx: CanvasRenderingContext2D, text: string, fs: number): number {
  const k = `${fs.toFixed(1)}|${text}`;
  let w = widths.get(k);
  if (w == null) {
    w = ctx.measureText(text).width;
    if (widths.size > 400) widths.clear();
    widths.set(k, w);
  }
  return w;
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 四角い吹き出し（下の辺に小さな三角）。tip＝三角の先（建物の上） */
function bubble(ctx: CanvasRenderingContext2D, tipX: number, tipY: number, bw: number, bh: number, fill: string) {
  const tail = Math.max(4, Math.round(bh * 0.18));
  const x = Math.round(tipX - bw / 2);
  const y = Math.round(tipY - tail - bh);
  ctx.lineWidth = 2;
  ctx.strokeStyle = BUBBLE.line;
  ctx.fillStyle = fill;
  // R10-05：地図の上の印は UI と同じ流儀（角を丸めない・2px の縁）
  roundRect(ctx, x, y, bw, bh, 0);
  ctx.fill();
  ctx.stroke();
  // 三角（下の線の上に重ねて、つなぎ目の線を消す）
  ctx.beginPath();
  ctx.moveTo(tipX - tail, y + bh - 1);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(tipX + tail, y + bh - 1);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(tipX - tail + 1.5, y + bh - 2.5, tail * 2 - 3, 3);
  return { x, y };
}

type BubbleAt = { b: P1State['buildings'][number]; st: NonNullable<ReturnType<typeof facilityStatus>>; def: ReturnType<typeof defOf>; wx: number };
let bubbleMemo: { s: P1State | null; n: number; t: number; list: BubbleAt[] } = { s: null, n: -1, t: 0, list: [] };
/** R6-05：止まっている理由と吹き出しの位置は 0.25 秒に 1 回だけ計算し直す（描き直しのたびに全部の建物を調べていた） */
function bubbleList(s: P1State): BubbleAt[] {
  const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
  if (bubbleMemo.s !== s || bubbleMemo.n !== s.buildings.length || nowMs - bubbleMemo.t > 250 || nowMs < bubbleMemo.t) {
    const list: BubbleAt[] = [];
    for (const b of s.buildings) {
      const st = facilityStatus(s, b);
      if (!st) continue;
      const def = defOf(b);
      const cs = cells(def, b.i, b.j, b.dir).map(([x, y]) => center(x, y));
      list.push({ b, st, def, wx: cs.reduce((a, c) => a + c.x, 0) / cs.length });
    }
    bubbleMemo = { s, n: s.buildings.length, t: nowMs, list };
  }
  return bubbleMemo.list;
}
/** R10-16：建物を暗くする理由（人がいない・休んでいる） */
const DIM_STOPS = new Set<Stop>(['noClerk', 'clerkRest', 'noCrafter', 'crafterRest']);
function drawBubbles(ctx: CanvasRenderingContext2D, s: P1State, cam: Camera, w: number, h: number, dpr: number, anim: Anim | null) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const tileW = 200 * cam.zoom;
  const maxW = tileW * 0.92;
  for (const { b, st, def, wx } of bubbleList(s)) {
    const [fi, fj] = frontCell(def, b.i, b.j, b.dir);
    const im = image(`b/${def.art ?? artId(b.id)}/rd.png`);
    const ah = im.naturalHeight || 200;
    // 絵の上端（キャンバスの上の余白を少し差し引く）
    const wy = center(fi, fj).y + 55 - (ah - 31) + 26;
    const sx = (wx - cam.x) * cam.zoom + w / 2;
    const sy = (wy - cam.y) * cam.zoom + h / 2;
    if (sx < -80 || sx > w + 80 || sy < -40 || sy > h + 120) continue;
    const pad = 4;
    const icon0 = Math.max(22, Math.min(52, tileW * 0.4));
    if ('kind' in st) {
      const n = st.items.length;
      let icon = icon0;
      icon = Math.min(icon, (maxW - pad * 2 - (n - 1) * 2) / n);
      const bw = n * icon + (n - 1) * 2 + pad * 2;
      const bh = icon + pad * 2;
      const { x, y } = bubble(ctx, sx, sy, bw, bh, st.kind === 'craft' ? BUBBLE.craft : BUBBLE.sell);
      st.items.forEach((k: Sku, n2) => {
        const [key, r] = skuParts(k);
        drawRef(ctx, extImage(PRODUCT[key].ext[r]), x + pad + n2 * (icon + 2), y + pad, icon, icon);
      });
      // 製造：1 ロットの秒数で枠を分けて、進んだぶん色を付ける
      if (st.kind === 'craft' && anim) {
        const sl = s.slots.find((q) => q.running && q.sku);
        const wk = sl?.worker != null ? staffOf(s, sl.worker) : null;
        if (sl?.sku && wk && !wk.resting) {
          const sp = speed(wk, 'craft');
          const need = craftDays(s, sl.sku);
          const p = Math.min(1, (sl.progress + sp * anim.frac) / need);
          const secs = ((need / sp) * (anim.dayMs / 1000)) / Math.max(1, anim.speed);
          const parts = Math.max(1, Math.min(12, Math.round(secs)));
          drawRing(ctx, x, y, bw, bh, parts, Math.floor(p * parts + 1e-6));
        }
      }
    } else {
      // 商品の吹き出しと同じ高さで、2 行にして幅をせまく
      const lines = STOP[st.stop];
      // R10-05：字は 12px より小さくしない（以前は既定の拡大率で 10.4px。幅が足りなければ吹き出しのほうを広げる）
      let fs = Math.max(12, Math.min(16, (icon0 + pad * 2 - 8) / 2.3));
      const bh = Math.max(icon0 + pad * 2, Math.ceil(fs * 2.3 + 6));
      ctx.font = `700 ${fs}px ${FONT}`;
      let tw = Math.max(...lines.map((l) => textW(ctx, l, fs)));
      if (tw + 10 > maxW * 1.6) {
        fs = Math.max(12, (fs * (maxW * 1.6 - 10)) / tw);
        ctx.font = `700 ${fs}px ${FONT}`;
        tw = Math.max(...lines.map((l) => textW(ctx, l, fs)));
      }
      const bw = Math.max(tw + 10, bh * 0.9);
      const { x, y } = bubble(ctx, sx, sy, bw, bh, BUBBLE[st.level]);
      ctx.fillStyle = st.level === 'error' ? '#fff' : BUBBLE.line;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      const lh = fs * 1.15;
      lines.forEach((l, k) => ctx.fillText(l, x + bw / 2, y + bh / 2 + (k - 0.5) * lh + 0.5));
    }
    if (!anim) continue;
    // 吹き出しの上：工房は「＋数」、お店は売上の連なり
    const top = sy - (icon0 + pad * 2) - Math.max(4, Math.round((icon0 + pad * 2) * 0.18)) - 4;
    const fs = Math.max(11, Math.min(16, tileW * 0.15));
    for (const pl of anim.plus) {
      if (pl.uid !== b.uid) continue;
      const age = (anim.clock - pl.t) / PLUS_MS;
      if (age < 0 || age > 1) continue;
      floatText(ctx, `+${pl.n}`, sx, top - age * 18, fs + 2, '#b6ffcb', 1 - age * age);
    }
    const coins = anim.coins.get(b.uid);
    if (coins?.length) {
      const live = coins.filter((c) => anim.clock - c.t < COIN_MS).slice(-COIN_KEEP);
      // 新しいものほど下。古いものほど上で薄く
      live.forEach((c, k) => {
        const idx = live.length - 1 - k;
        const age = (anim.clock - c.t) / COIN_MS;
        const rise = Math.min(1, (anim.clock - c.t) / 180) * 6;
        const alpha = (1 - idx / COIN_KEEP) * Math.min(1, (1 - age) * 3);
        floatText(ctx, `+${c.yen.toLocaleString('en-US')} G`, sx, top - idx * (fs + 3) - rise, fs, '#ffe27a', alpha);
      });
    }
  }
  ctx.restore();
}


/** 地図の商圏の塗り分けを出す（営業の画面の「地図で商圏を見る」。main.ts が切り替える） */
export const areaOverlay = { on: false };
let paintCache: { key: string; cells: ({ g: string; v: number } | null)[] } = { key: '', cells: [] };
/** '#rrggbb' → rgba */
function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
}
/**
 * R5-04：建てた手応え（main.ts が入れる。値は performance.now）。drop：置いた瞬間に足場が上から落ちてくる（0.35 秒・最後に小さく弾む）。
 * pop：完成で建物が小さく跳ねる（0.45 秒）。画面を押せば消す（main.ts）。reduced-motion では入れない
 */
export const buildFx = { drop: new Map<number, number>(), pop: new Map<number, number>() };
export const DROP_MS = 350;
export const POP_MS = 450;
/** 建てた手応えの、いまの上下のずれ（ワールド座標。上がマイナス） */
export function buildLift(uid: number, now: number): number {
  const d = buildFx.drop.get(uid);
  if (d != null) {
    const k = (now - d) / DROP_MS;
    if (k < 0) return -90;
    if (k < 0.75) return -90 * (1 - k / 0.75) ** 2;
    if (k < 1) return -10 * Math.sin(((k - 0.75) / 0.25) * Math.PI);
  }
  const p = buildFx.pop.get(uid);
  if (p != null) {
    const k = (now - p) / POP_MS;
    if (k >= 0 && k < 1) return -14 * Math.sin(k * Math.PI);
  }
  return 0;
}
/** 他社の店が撤退した時刻（performance.now。シャッターが下りる演出。main.ts が月の締めで入れる） */
export const shutterFx = new Map<number, number>();
const SHUTTER_MS = 2200;
/**
 * 空き店舗：もとの店の絵を暗くして、入口の前にシャッター（灰色の横じま）を重ね、上に「空き店舗」の札（仮の絵。docs/ISLAND_ART_TODO.md）。
 * t0（撤退した時刻）から SHUTTER_MS のあいだは、シャッターが上から下りてくる
 */
/**
 * 同じ建物の id でも、場面で絵を替える（段 ART1。docs/ISLAND_ART_TODO.md の「済」）：
 * 町の関所（guard を置いている）は関所の絵（開通したら開いた絵）・町の長の家（町の住宅のうち公園にいちばん近いもの）は専用の家・
 * 境界から近い自社の物流拠点（境の拠点）は番所と荷台のついた絵。1 コマに 1 回、判定をまとめて作る
 */
export function artLook(s: P1State): (b: P1State['buildings'][number], def: (typeof DEF)[string]) => (typeof DEF)[string] {
  const home = chiefHome(s)?.uid ?? -1;
  const hubs = new Set<number>();
  for (const d of myDepots(s)) if (d.id === 'logistics' && borderAt(s, d.i, d.j, d.dir).length) hubs.add(d.uid);
  // R10-03：町の住宅の見た目（ランクと町の個性。絵の選び方だけ）
  const looks = townLooks(s.sector ?? 'c1', s.tier ?? 'C', s.n, s.buildings, (b) => b.uid === home);
  return (b, def) => {
    if (def.art) return def;
    if (isGate(b)) return { ...def, art: s.gateOpen ? 'gate_open' : 'gate' };
    if (b.uid === home && def.size !== 2 && def.size !== 4) return { ...def, art: 'chief_home' };
    if (hubs.has(b.uid)) return { ...def, art: 'border_hub' };
    const lk = looks.get(b.uid);
    if (lk) return { ...def, art: lk };
    return def;
  };
}

export function drawVacant(ctx: CanvasRenderingContext2D, b: { uid: number; id: string; i: number; j: number; dir: Dir; left: number; owner: string }, def: (typeof DEF)[string], now: number, t0: number | null) {
  // R10-09：浮いたシャッターの四角をやめ、絵の色を抜くだけ（黒くしない）＋手前に「貸店舗」の立て札（束 W2F の vacant_sign があればそれ）。
  // t0 が Infinity：報告を閉じるのを待っている（まだ開いている店のまま）。閉まったばかりは 2.2 秒で色が抜けていく
  const k = t0 == null ? 1 : t0 === Infinity ? 0 : Math.max(0, Math.min(1, (now - t0) / SHUTTER_MS));
  const tone = `grayscale(${(0.85 * k).toFixed(2)}) brightness(${(1 - 0.12 * k).toFixed(2)})`;
  if (k >= 1 || k <= 0) drawArt(ctx, tinted(def.art ? artOf(def, b.dir) : art(b.id, b.dir), tone), def, b);
  else {
    ctx.save();
    ctx.filter = tone;
    drawBuilding(ctx, { ...b, left: 0 }, def, now);
    ctx.restore();
  }
  const [fi, fj] = frontCell(def, b.i, b.j, b.dir);
  const c = center(fi, fj);
  if (k < 1) {
    // 閉店の札（色が抜けているあいだ）
    if (t0 != null && t0 !== Infinity && now - t0 < SHUTTER_MS * 3) {
      ctx.save();
      ctx.font = `700 22px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e0524f';
      ctx.fillText(t('閉店', 'Closed'), c.x, c.y - 150);
      ctx.restore();
    }
    return;
  }
  // 立て札（手前の左。仮の絵：復興の立て札に字を書く。docs/ISLAND_ART_TODO.md）
  const own = prop('vacant_sign');
  const sign = own ?? prop('revive_sign');
  const sx = Math.round(c.x - 58);
  const sy = Math.round(c.y + 40);
  // 札「空き店舗」（角を丸めない。手が届く店だと分かるように）
  ctx.save();
  ctx.font = `700 22px ${FONT}`;
  ctx.textAlign = 'center';
  const label = t('空き店舗', 'Vacant');
  const lw = ctx.measureText(label).width + 20;
  ctx.fillStyle = 'rgba(250,246,230,0.95)';
  ctx.fillRect(Math.round(c.x - lw / 2), Math.round(c.y - 150), Math.round(lw), 32);
  ctx.strokeStyle = '#3a3f4a';
  ctx.lineWidth = 2;
  ctx.strokeRect(Math.round(c.x - lw / 2), Math.round(c.y - 150), Math.round(lw), 32);
  ctx.fillStyle = '#2a2f38';
  ctx.fillText(label, c.x, c.y - 127);
  ctx.restore();
  if (sign) {
    const w = sign.naturalWidth;
    const h = sign.naturalHeight;
    ctx.drawImage(sign, sx - Math.round(w / 2), sy - h, w, h);
    if (!own) {
      ctx.save();
      ctx.fillStyle = '#4a2f14';
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t('貸店舗', 'To let'), sx, sy - h + h * 0.24);
      ctx.restore();
    }
  }
}

/** 段 MAP1：商圏（マスの集まり）のふち。隣が範囲の外の辺だけ線で結ぶ（画面で 2px） */
function areaEdge(ctx: CanvasRenderingContext2D, s: P1State, cells: Map<number, number>, color: string, zoom: number, visible: (i: number, j: number) => boolean) {
  if (!cells.size) return;
  const inside = (i: number, j: number) => i >= 0 && j >= 0 && i < s.n && j < s.n && cells.has(j * s.n + i);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(4, 2 / Math.max(0.05, zoom));
  ctx.beginPath();
  for (const k of cells.keys()) {
    const i = k % s.n;
    const j = Math.floor(k / s.n);
    if (!visible(i, j)) continue;
    const c = center(i, j);
    const top: [number, number] = [c.x, c.y - 55];
    const right: [number, number] = [c.x + 100, c.y];
    const bottom: [number, number] = [c.x, c.y + 55];
    const left: [number, number] = [c.x - 100, c.y];
    const seg = (a: [number, number], b: [number, number]) => {
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    };
    if (!inside(i, j - 1)) seg(top, right);
    if (!inside(i + 1, j)) seg(right, bottom);
    if (!inside(i, j + 1)) seg(bottom, left);
    if (!inside(i - 1, j)) seg(left, top);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * 段 MAP1：サプライチェーンの線。調達（問屋 → 工房）は橙の点線、輸送（工房／拠点 → 店）は青の点線に「N 日」の小さな札（片道）。
 * 荷が動いている線だけ点線が流れる（reduced-motion では流さない）。線はマスの真ん中を結ぶ（道路の上）
 */
let routeMemo: { s: P1State | null; t: number; lines: ReturnType<typeof routeLines> } = { s: null, t: 0, lines: [] };
function drawRoutes(ctx: CanvasRenderingContext2D, s: P1State, zoom: number, now: number, visible: (i: number, j: number) => boolean) {
  // R6-05：線の形と動きの旗は 0.25 秒に 1 回だけ（routeLines は毎回、鍵の文字列を作って調べていた）
  const tm = typeof performance !== 'undefined' ? performance.now() : now;
  if (routeMemo.s !== s || tm - routeMemo.t > 250 || tm < routeMemo.t) routeMemo = { s, t: tm, lines: routeLines(s) };
  const lines = routeMemo.lines;
  if (!lines.length) return;
  const flow = !reducedMotion();
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 画面で 3px より細くならないように
  const lw = Math.max(7, 3 / Math.max(0.05, zoom));
  for (const l of lines) {
    if (l.cells.length < 2 || !l.cells.some(([i, j]) => visible(i, j))) continue;
    ctx.beginPath();
    l.cells.forEach(([i, j], n) => {
      const c = center(i, j);
      if (n) ctx.lineTo(c.x, c.y);
      else ctx.moveTo(c.x, c.y);
    });
    // 下地（暗い縁）で道路の上でも見えるように
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(15,22,38,0.55)';
    ctx.lineWidth = lw + 4;
    ctx.stroke();
    // 段 TRADE1b：輸入の幹線（隣町の工房 → 境の拠点）は太い青の線
    const w0 = l.feed ? lw * 2 : lw;
    if (l.feed) {
      ctx.lineWidth = w0 + 4;
      ctx.stroke();
    }
    ctx.setLineDash([w0 * 3, w0 * 2]);
    ctx.lineDashOffset = l.moving && flow ? -(now / 18) % (w0 * 5) : 0;
    ctx.strokeStyle = l.kind === 'supply' ? MAPVIZ_COLOR.supply : MAPVIZ_COLOR.haul;
    ctx.lineWidth = w0;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // 「N 日」の札（輸送の線の真ん中。画面で 13px 以上）
  const fs = Math.max(22, 13 / Math.max(0.05, zoom));
  ctx.font = `700 ${fs}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const l of lines) {
    if (l.kind !== 'haul' || l.cells.length < 2) continue;
    const [i, j] = l.cells[Math.floor(l.cells.length / 2)];
    if (!visible(i, j)) continue;
    const c = center(i, j);
    const label = t(`${l.days < 0.95 ? '1' : l.days.toFixed(l.days < 10 ? 1 : 0)} 日`, `${l.days < 0.95 ? '1' : l.days.toFixed(l.days < 10 ? 1 : 0)} d`);
    const w = ctx.measureText(label).width + fs * 0.8;
    const h = fs * 1.4;
    ctx.fillStyle = 'rgba(15,22,38,0.92)';
    ctx.strokeStyle = MAPVIZ_COLOR.haul;
    ctx.lineWidth = Math.max(2, lw * 0.3);
    ctx.beginPath();
    ctx.rect(c.x - w / 2, c.y - h / 2, w, h);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, c.x, c.y + 1);
  }
  ctx.restore();
}

/**
 * 段 TRADE1a：境界の番所。i, j は境界のいまの町の側の道路のマス・d はとなり町の向き。道の脇に小屋、道をふさぐ赤白の遮断機（up で上がる）。
 * 仮の絵（コードで描く）。docs/ISLAND_ART_TODO.md「段 TRADE1a：境の番所」
 */
/** 段 ART1：PixelLab で作った地図の小物（public/island/props）。読めていなければ null（今のコードの絵で描く） */
const prop = (name: string) => deco.prop(name);

function borderGate(ctx: CanvasRenderingContext2D, i: number, j: number, d: [number, number], up: boolean) {
  // 境界の線の上（道の真ん中）と、道を横切る向き
  const p: [number, number] = [Math.abs(d[1]), Math.abs(d[0])];
  const ei = i + d[0] * 0.5;
  const ej = j + d[1] * 0.5;
  const hut = center(ei - p[0] * 0.62, ej - p[1] * 0.62);
  const pivot = center(ei - p[0] * 0.38, ej - p[1] * 0.38);
  const tip = center(ei + p[0] * 0.42, ej + p[1] * 0.42);
  ctx.save();
  // 小屋（1 マスの 3 割ほど）。段 ART1 の絵があればそれ（足もとを小屋の位置に）
  const booth = prop('border_booth');
  if (booth) ctx.drawImage(booth, Math.round(hut.x - booth.naturalWidth / 2), Math.round(hut.y - booth.naturalHeight + 6));
  else {
    ctx.fillStyle = '#1d1a24';
    ctx.fillRect(hut.x - 26, hut.y - 58, 52, 50);
    ctx.fillStyle = '#c98a4a';
    ctx.fillRect(hut.x - 23, hut.y - 46, 46, 36);
    ctx.fillStyle = '#7a3b2a';
    ctx.beginPath();
    ctx.moveTo(hut.x - 32, hut.y - 44);
    ctx.lineTo(hut.x, hut.y - 70);
    ctx.lineTo(hut.x + 32, hut.y - 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd65a';
    ctx.fillRect(hut.x - 8, hut.y - 38, 16, 12);
  }
  // 柱
  ctx.fillStyle = '#1d1a24';
  ctx.fillRect(pivot.x - 6, pivot.y - 34, 12, 34);
  // 遮断機（赤白。上がると斜め上へ）
  const ax = pivot.x;
  const ay = pivot.y - 28;
  const len = Math.hypot(tip.x - pivot.x, tip.y - pivot.y);
  const ang = up ? -Math.PI / 2.6 : Math.atan2(tip.y - pivot.y, tip.x - pivot.x);
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.fillStyle = '#1d1a24';
  ctx.fillRect(-2, -8, len + 4, 16);
  const seg = len / 6;
  for (let k = 0; k < 6; k++) {
    ctx.fillStyle = k % 2 ? '#ffffff' : '#e8473f';
    ctx.fillRect(k * seg, -5, seg, 10);
  }
  ctx.restore();
}
/**
 * 段 TRADE1b：幹線のトラック（仮の絵：コードの四角。荷台に木箱・前に運転席）。di, dj は進む向き・full は荷を積んでいる・k は大きさの倍率。
 * docs/ISLAND_ART_TODO.md「段 TRADE1b：幹線のトラック」
 */
function truck(ctx: CanvasRenderingContext2D, x: number, y: number, di: number, dj: number, full: boolean, k: number) {
  // 画面の上で右へ進むか（i が増える・j が減る向きは右）
  const right = di - dj >= 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(right ? k : -k, k);
  // 段 ART1：PixelLab の絵（右下へ走る向き。左へは反転）。足もと（車輪の下）を (x, y) に
  const im = prop(full ? 'truck_full' : 'truck_empty');
  if (im) {
    ctx.drawImage(im, -Math.round(im.naturalWidth / 2), 4 - im.naturalHeight);
    ctx.restore();
    return;
  }
  ctx.fillStyle = '#1d1a24';
  ctx.fillRect(-34, -40, 70, 34);
  // 荷台（青）
  ctx.fillStyle = '#2f5fae';
  ctx.fillRect(-31, -37, 42, 28);
  ctx.fillStyle = '#7cc6f2';
  ctx.fillRect(-31, -37, 42, 6);
  if (full) {
    ctx.fillStyle = '#c98a4a';
    ctx.fillRect(-27, -50, 15, 14);
    ctx.fillRect(-10, -50, 15, 14);
    ctx.fillStyle = '#7a4f2a';
    ctx.fillRect(-27, -44, 15, 2);
    ctx.fillRect(-10, -44, 15, 2);
  }
  // 運転席
  ctx.fillStyle = '#e8eef7';
  ctx.fillRect(13, -33, 20, 24);
  ctx.fillStyle = '#4f8fe6';
  ctx.fillRect(22, -30, 9, 9);
  // 車輪
  ctx.fillStyle = '#1d1a24';
  ctx.fillRect(-24, -9, 12, 12);
  ctx.fillRect(16, -9, 12, 12);
  ctx.restore();
}
/** 段 TRADE1a：関税の金貨（k は 0〜1 の進み。上へ弾けて薄くなる。字は画面で 13px 以上） */
function tollCoin(ctx: CanvasRenderingContext2D, i: number, j: number, amt: number, k: number, zoom: number) {
  if (k < 0 || k > 1) return;
  const c = center(i, j);
  const y = c.y - 90 - 120 * (1 - (1 - k) * (1 - k));
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, (1 - k) / 0.35));
  const r = 18;
  const coin = prop('toll_coin');
  if (coin) ctx.drawImage(coin, Math.round(c.x - 46 - coin.naturalWidth / 2), Math.round(y - coin.naturalHeight / 2));
  else {
    ctx.fillStyle = '#1d1a24';
    ctx.beginPath();
    ctx.arc(c.x - 46, y, r + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd65a';
    ctx.beginPath();
    ctx.arc(c.x - 46, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b8862a';
    ctx.fillRect(c.x - 50, y - 9, 8, 18);
  }
  const fs = Math.max(30, 13 / Math.max(0.05, zoom));
  ctx.font = `900 ${fs}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const label = `−${Math.round(amt).toLocaleString('en-US')} G`;
  ctx.lineWidth = Math.max(5, fs * 0.18);
  ctx.strokeStyle = '#0f1626';
  ctx.strokeText(label, c.x - 22, y);
  ctx.fillStyle = '#ffd65a';
  ctx.fillText(label, c.x - 22, y);
  ctx.restore();
}

/** 荷車の道（工房・拠点 → お店）。道路は変わらないので覚えておく */
const tripPaths = new Map<string, [number, number][]>();
function tripPath(s: P1State, a: [number, number], b: [number, number]): [number, number][] {
  const key = `${s.seed}:${a}:${b}`;
  let p = tripPaths.get(key);
  if (!p) {
    p = roadPath(s, a, b) ?? [a, b];
    tripPaths.set(key, p);
  }
  return p;
}


// ---------------------------------------------------------------- 荒れ地（仮の絵。PixelLab で作り直す：docs/ISLAND_ART_TODO.md）

/** 荒れ地ごとの決まった乱数（同じ荒れ地はいつも同じ絵） */
function wasteRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
/** 2 × 2 の菱形の中の点（u：右上へ・v：左下へ。0〜1） */
function wastePt(i: number, j: number, u: number, v: number) {
  const c = center(i, j);
  return { x: c.x + (u - v) * 200, y: c.y - 55 + (u + v) * 110 };
}
/** 常駐の作業員：ヒーローの絵（歩く人の流用）と、振り下ろすつるはし（コード描画）・土ぼこり */
function digWorker(ctx: CanvasRenderingContext2D, hero: number, i: number, j: number, ph: number) {
  // 振り上げ（0）→ 振り下ろし（1）。下ろしきったところで小さく跳ねる
  const sw = (Math.sin(ph) + 1) / 2;
  drawWalker(ctx, hero, i, j, 1, 0, sw > 0.85 ? (sw - 0.85) * 4 : 0);
  const c = center(i, j);
  // 段 ART1：発掘隊の絵（walkers.ts）はつるはしを担いでいるので、コードの振りは描かず、跳ねたときの土ぼこりだけ
  if (WALKER_ART.has(hero)) {
    if (sw > 0.8) {
      ctx.fillStyle = `rgba(190,150,96,${((sw - 0.8) * 4).toFixed(2)})`;
      for (let k = 0; k < 4; k++) ctx.fillRect(Math.round(c.x - 22 + k * 10), Math.round(c.y + 2 - (k % 2) * 5), 4, 4);
    }
    return;
  }
  const hx = c.x + 16;
  const hy = c.y - 34;
  const a = -1.9 + sw * 2.2;
  const L = 30;
  const ex = hx + Math.cos(a) * L;
  const ey = hy + Math.sin(a) * L;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#7a4f24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  // つるはしの頭（柄に直角の、灰色の弧）
  const nx = Math.cos(a + Math.PI / 2) * 11;
  const ny = Math.sin(a + Math.PI / 2) * 11;
  ctx.strokeStyle = '#c9ced6';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(ex - nx, ey - ny);
  ctx.quadraticCurveTo(ex + Math.cos(a) * 5, ey + Math.sin(a) * 5, ex + nx, ey + ny);
  ctx.stroke();
  // 土ぼこり（振り下ろしたとき）
  if (sw > 0.8) {
    ctx.fillStyle = `rgba(190,150,96,${((sw - 0.8) * 4).toFixed(2)})`;
    for (let k = 0; k < 4; k++) ctx.fillRect(Math.round(ex - 10 + k * 6), Math.round(ey + 4 - (k % 2) * 5), 4, 4);
  }
  ctx.restore();
}

/**
 * 荒れ地 1 か所（2 × 2）：ひびの入った乾いた土・小石・崩れた石垣のかけら・枯れ草。
 * 発掘中は杭とロープ、掘りきった後はならした土（4 段目で建てられる土地に）。glow：発掘との出会いで光らせる
 */
/** 束 W2F の荒れ地の絵の名前（組み立てのときにあったもの） */
const wastePics = () => [...deco.ART_LIST].filter((f) => /^props\/waste_(?!done)[^/]+\.png$/.test(f)).map((f) => f.slice(6, -4)).sort();
function drawWaste(ctx: CanvasRenderingContext2D, s: P1State, k: number, sp: [number, number], now: number, glow: boolean, fx0: number | null = null) {
  const [i, j] = sp;
  const st = s.dig?.sites[k];
  const done = !!st?.done;
  // 復興した土地：整地された明るい草地（演出のあいだは、ならした土の上に草地がにじみ出る）。ダンジョンの入り口のまわりは踏み固めた石畳
  const fxk = fx0 == null ? 1 : Math.min(1, Math.max(0, (now - fx0 - 500) / 1400));
  if (st?.revived || s.dig?.dungeon?.site === k) {
    const dungeon = s.dig?.dungeon?.site === k;
    if (fxk < 1) {
      drawWaste(ctx, { ...s, dig: { ...s.dig!, sites: s.dig!.sites.map((x, n) => (n === k ? { ...x, revived: false } : x)), dungeon: dungeon ? null : s.dig!.dungeon } }, k, sp, now, false);
      ctx.save();
      ctx.globalAlpha = fxk;
    }
    reviveGround(ctx, i, j, k, dungeon, fxk < 1 ? now : 0);
    if (fxk < 1) ctx.restore();
    return;
  }
  const running = s.digRun?.site === k;
  // 束 W2F の荒れ地の絵（props/waste_*.png。掘りきった後の waste_done は除く）があれば、それを 2×2 に置く（杭・光は下でこれまでどおり）
  const pics = wastePics();
  let pic = false;
  if (pics.length && !done) {
    const im = prop(pics[k % pics.length]);
    if (im) {
      pic = true;
      const c = center(i + 1, j + 1);
      ctx.drawImage(im, Math.round(c.x - im.naturalWidth / 2), Math.round(c.y + 55 - (im.naturalHeight - 31)));
    }
  }
  const r = wasteRng(i * 131 + j * 17 + k * 7 + (s.sector ?? 'c1').charCodeAt(1) * 1009);
  const T = wastePt(i, j, 0, 0);
  const R = wastePt(i, j, 1, 0);
  const B = wastePt(i, j, 1, 1);
  const L = wastePt(i, j, 0, 1);
  const poly = (pts: { x: number; y: number }[]) => {
    ctx.beginPath();
    pts.forEach((p, n) => (n ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  };
  if (!pic) {
    // 地面：乾いた土（掘りきった後は明るく平らに）
    poly([T, R, B, L]);
    ctx.fillStyle = done ? '#c2a476' : '#94734a';
    ctx.fill();
    // 土のむら（明るい斑と暗い斑）。R10-09：なめらかな楕円をやめ、4px の升目にそろえた段々の塊に
    for (let n = 0; n < 14; n++) {
      const p = wastePt(i, j, 0.1 + r() * 0.8, 0.1 + r() * 0.8);
      ctx.fillStyle = done ? (n % 2 ? 'rgba(255,240,200,0.18)' : 'rgba(120,90,50,0.15)') : n % 2 ? 'rgba(190,150,96,0.45)' : 'rgba(70,50,30,0.3)';
      const rx = 18 + r() * 30;
      const ry = 8 + r() * 12;
      for (let yy = -Math.floor(ry / 4) * 4; yy <= ry; yy += 4) {
        const hw = Math.round((rx * Math.sqrt(Math.max(0, 1 - (yy / ry) ** 2))) / 4) * 4;
        if (hw > 0) ctx.fillRect(Math.round(p.x / 4) * 4 - hw, Math.round(p.y / 4) * 4 + yy, hw * 2, 4);
      }
    }
    if (done) {
      // ならした土：熊手の筋
      ctx.strokeStyle = 'rgba(120,92,56,0.45)';
      ctx.lineWidth = 3;
      for (let n = 1; n < 8; n++) {
        const a = wastePt(i, j, n / 8, 0.08);
        const b = wastePt(i, j, n / 8, 0.92);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    } else {
      // ひび（ジグザグの線）
      ctx.strokeStyle = 'rgba(46,30,16,0.75)';
      ctx.lineWidth = 3;
      for (let n = 0; n < 6; n++) {
        let u = 0.15 + r() * 0.7;
        let v = 0.15 + r() * 0.7;
        ctx.beginPath();
        const p0 = wastePt(i, j, u, v);
        ctx.moveTo(p0.x, p0.y);
        for (let m = 0; m < 4; m++) {
          u = Math.min(0.92, Math.max(0.08, u + (r() - 0.5) * 0.22));
          v = Math.min(0.92, Math.max(0.08, v + (r() - 0.5) * 0.22));
          const p = wastePt(i, j, u, v);
          ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
      // 崩れた石垣のかけら（灰色の小さな塊）
      for (let n = 0; n < 5; n++) {
        const p = wastePt(i, j, 0.12 + r() * 0.76, 0.12 + r() * 0.76);
        const w = 14 + r() * 16;
        ctx.fillStyle = '#5e5a57';
        ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y - 9), Math.round(w), 12);
        ctx.fillStyle = '#8d8984';
        ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y - 13), Math.round(w), 5);
        ctx.fillStyle = '#2c2a28';
        ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y + 3), Math.round(w), 2);
      }
      // 小石
      for (let n = 0; n < 16; n++) {
        const p = wastePt(i, j, 0.06 + r() * 0.88, 0.06 + r() * 0.88);
        ctx.fillStyle = n % 3 ? '#b8ab98' : '#6f675d';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 5, 4);
      }
      // 枯れ草（黄土色の短い線の束）
      ctx.strokeStyle = '#c9b06a';
      ctx.lineWidth = 2;
      for (let n = 0; n < 9; n++) {
        const p = wastePt(i, j, 0.08 + r() * 0.84, 0.08 + r() * 0.84);
        for (let m = -1; m <= 1; m++) {
          ctx.beginPath();
          ctx.moveTo(p.x + m * 3, p.y);
          ctx.lineTo(p.x + m * 6, p.y - 10 - r() * 6);
          ctx.stroke();
        }
      }
    }
    // ふち（暗い土の線）
    poly([T, R, B, L]);
    ctx.strokeStyle = 'rgba(52,36,20,0.6)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // 発掘中：四隅と辺の真ん中に杭、そのあいだにロープ
  if (running) {
    const posts = [0, 0.5, 1].flatMap((u) => [0, 0.5, 1].map((v) => [u, v] as [number, number])).filter(([u, v]) => u === 0 || v === 0 || u === 1 || v === 1);
    const ring: [number, number][] = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]];
    const pin = (u: number, v: number) => wastePt(i, j, 0.04 + u * 0.92, 0.04 + v * 0.92);
    const rope = (color: string, w: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ring.forEach(([u, v], n) => {
        const p = pin(u, v);
        if (n) ctx.lineTo(p.x, p.y - 26);
        else ctx.moveTo(p.x, p.y - 26);
      });
      ctx.closePath();
      ctx.stroke();
    };
    rope('#2a1a0c', 6);
    rope('#ffe9a0', 3);
    for (const [u, v] of posts) {
      const p = pin(u, v);
      ctx.fillStyle = '#2a1a0c';
      ctx.fillRect(Math.round(p.x - 5), Math.round(p.y - 36), 10, 38);
      ctx.fillStyle = '#8a5c30';
      ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 34), 6, 34);
      ctx.fillStyle = '#c98a4a';
      ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 34), 2, 34);
    }
  }
  // 発掘との出会い：金色に光らせる
  if (glow) {
    const a = 0.55 + 0.35 * Math.sin(now / 220);
    poly([T, R, B, L]);
    ctx.fillStyle = `rgba(255,214,90,${(a * 0.35).toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,214,90,${a.toFixed(3)})`;
    ctx.lineWidth = 6;
    ctx.stroke();
  }
}
/** 復興した土地の地面（仮の絵。docs/ISLAND_ART_TODO.md）：明るい新しい草地と、ふちの小さな花。ダンジョンの入り口のまわりは石畳 */
function reviveGround(ctx: CanvasRenderingContext2D, i: number, j: number, k: number, dungeon: boolean, now: number) {
  const r = wasteRng(i * 131 + j * 17 + k * 7 + 99);
  const T = wastePt(i, j, 0, 0);
  const R = wastePt(i, j, 1, 0);
  const B = wastePt(i, j, 1, 1);
  const L = wastePt(i, j, 0, 1);
  ctx.beginPath();
  [T, R, B, L].forEach((p, n) => (n ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = dungeon ? '#77706a' : '#86c25a';
  ctx.fill();
  if (dungeon) {
    // 石畳：明るい石と暗い目地
    for (let u = 0; u < 6; u++)
      for (let v = 0; v < 6; v++) {
        const p = wastePt(i, j, (u + 0.5) / 6, (v + 0.5) / 6);
        ctx.fillStyle = (u + v) % 2 ? '#8d867e' : '#69625b';
        ctx.fillRect(Math.round(p.x - 14), Math.round(p.y - 5), 28, 10);
      }
  } else {
    // 草のむらと、刈りそろえた筋・小さな花
    for (let n = 0; n < 16; n++) {
      const p = wastePt(i, j, 0.08 + r() * 0.84, 0.08 + r() * 0.84);
      ctx.fillStyle = n % 2 ? 'rgba(170,230,110,0.45)' : 'rgba(70,140,50,0.3)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 18 + r() * 26, 7 + r() * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let n = 0; n < 10; n++) {
      const p = wastePt(i, j, 0.06 + r() * 0.88, 0.06 + r() * 0.88);
      ctx.fillStyle = n % 3 === 0 ? '#ffe28a' : n % 3 === 1 ? '#ffffff' : '#ff9fb8';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 4, 4);
    }
  }
  // 演出：きらきら（草地が広がるあいだ）
  if (now) {
    for (let n = 0; n < 8; n++) {
      const p = wastePt(i, j, 0.15 + ((n * 37) % 70) / 100, 0.15 + ((n * 53) % 70) / 100);
      const a = 0.5 + 0.5 * Math.sin(now / 120 + n);
      ctx.fillStyle = `rgba(255,250,200,${a.toFixed(2)})`;
      ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 12 - a * 8), 4, 4);
    }
  }
}
/** 「復興」の立て札：木の杭と板・緑のリボン（段 ART1 の絵。読めていなければコードの仮の絵）。字はゲームが書く */
function reviveSign(ctx: CanvasRenderingContext2D, i: number, j: number, t0: number | null, now: number) {
  const p = wastePt(i, j, 0.3, 0.3);
  const rise = t0 == null ? 1 : Math.min(1, Math.max(0, (now - t0 - 1200) / 500));
  if (rise <= 0) return;
  const sign = prop('revive_sign');
  if (sign) {
    // 地面から立ち上がる（下から見えていく）
    const w = sign.naturalWidth;
    const h = sign.naturalHeight;
    const shown = Math.max(1, Math.round(h * rise));
    const x0 = Math.round(p.x - w / 2);
    const y0 = Math.round(p.y + 6 - shown);
    ctx.drawImage(sign, 0, 0, w, shown, x0, y0, w, shown);
    if (rise >= 1) {
      ctx.save();
      ctx.fillStyle = '#4a2f14';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t('復興', 'Revived'), x0 + w * 0.5, y0 + h * 0.24);
      ctx.restore();
    }
    return;
  }
  const y = p.y - 40 * rise;
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(Math.round(p.x - 2), Math.round(y), 4, Math.round(40 * rise) + 2);
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(Math.round(p.x - 24), Math.round(y - 24), 48, 26);
  ctx.fillStyle = '#e8c88a';
  ctx.fillRect(Math.round(p.x - 22), Math.round(y - 22), 44, 22);
  ctx.fillStyle = '#4c9a3a';
  ctx.fillRect(Math.round(p.x - 22), Math.round(y - 22), 44, 6);
  ctx.fillStyle = '#5a3a1a';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(t('復興', 'Revived'), p.x, y - 5);
}
/** ダンジョンの入り口（仮の絵）：石の門と、地下へ続く暗い階段。潜っているあいだは奥が光る */
function dungeonGate(ctx: CanvasRenderingContext2D, i: number, j: number, t0: number | null, now: number, inside: boolean) {
  const c = wastePt(i, j, 0.5, 0.5);
  const rise = t0 == null ? 1 : Math.min(1, Math.max(0, (now - t0 - 800) / 900));
  if (rise <= 0) return;
  // 段 ART1：PixelLab の絵（石畳のひし形の真ん中を荒れ地の真ん中に。せり上がるあいだは下から現れる）
  const gate = prop('dungeon_gate');
  if (gate) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, rise * 1.4);
    ctx.drawImage(gate, Math.round(c.x - 160), Math.round(c.y - 134 + (1 - rise) * 24));
    ctx.restore();
    if (inside) {
      // 潜っているあいだは奥が光る（階段の底）
      const a = 0.3 + 0.25 * Math.sin(now / 200);
      ctx.fillStyle = `rgba(255,200,90,${a.toFixed(2)})`;
      ctx.fillRect(Math.round(c.x + 6), Math.round(c.y + 12), 28, 10);
    }
    return;
  }
  const h0 = 70 * rise;
  // 階段の穴（暗い菱形）
  const hole = [wastePt(i, j, 0.25, 0.3), wastePt(i, j, 0.75, 0.3), wastePt(i, j, 0.75, 0.7), wastePt(i, j, 0.25, 0.7)];
  ctx.beginPath();
  hole.forEach((p, n) => (n ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = '#120e18';
  ctx.fill();
  // 段（だんだん暗く）
  for (let n = 0; n < 4; n++) {
    const a = wastePt(i, j, 0.3, 0.36 + n * 0.08);
    const b = wastePt(i, j, 0.7, 0.36 + n * 0.08);
    ctx.strokeStyle = `rgba(150,140,130,${(0.7 - n * 0.15).toFixed(2)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  if (inside) {
    const a = 0.35 + 0.25 * Math.sin(now / 200);
    ctx.fillStyle = `rgba(255,200,90,${a.toFixed(2)})`;
    ctx.fillRect(Math.round(c.x - 10), Math.round(c.y - 4), 20, 8);
  }
  // 古い門（左右の柱と上の横石）
  const lp = wastePt(i, j, 0.2, 0.75);
  const rp = wastePt(i, j, 0.8, 0.25);
  for (const p of [lp, rp]) {
    ctx.fillStyle = '#2a2622';
    ctx.fillRect(Math.round(p.x - 9), Math.round(p.y - h0), 18, Math.round(h0));
    ctx.fillStyle = '#8a8178';
    ctx.fillRect(Math.round(p.x - 7), Math.round(p.y - h0 + 2), 14, Math.round(h0 - 2));
    ctx.fillStyle = '#a9a096';
    ctx.fillRect(Math.round(p.x - 7), Math.round(p.y - h0 + 2), 4, Math.round(h0 - 2));
  }
  ctx.strokeStyle = '#2a2622';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(lp.x - 12, lp.y - h0);
  ctx.lineTo(rp.x + 12, rp.y - h0);
  ctx.stroke();
  ctx.strokeStyle = '#8a8178';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(lp.x - 10, lp.y - h0);
  ctx.lineTo(rp.x + 10, rp.y - h0);
  ctx.stroke();
}
/** 発掘許可の小さな旗（荒れ地の奥の角） */
/** 段 DIG3：荒れ地の進捗の札（仮：コード描画の小さな札。docs/ISLAND_ART_TODO.md） */
function wasteBadge(ctx: CanvasRenderingContext2D, i: number, j: number, pct: number) {
  const p = wastePt(i, j, 1, 1);
  const text = `⛏ ${pct}%`;
  ctx.save();
  ctx.font = '700 15px sans-serif';
  const w = Math.ceil(ctx.measureText(text).width) + 14;
  const x = Math.round(p.x - w / 2);
  const y = Math.round(p.y - 2);
  ctx.fillStyle = 'rgba(29, 20, 16, 0.85)';
  ctx.beginPath();
  ctx.rect(x, y, w, 22);
  ctx.fill();
  ctx.strokeStyle = pct >= 100 ? '#ffdb57' : '#f2c86a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // 進みのバー（札の下の線）
  ctx.fillStyle = '#f2c86a';
  ctx.fillRect(x + 4, y + 18, Math.round((w - 8) * Math.min(1, pct / 100)), 2);
  ctx.fillStyle = '#fff3d6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, p.x, y + 10);
  ctx.restore();
}
function wasteFlag(ctx: CanvasRenderingContext2D, i: number, j: number, now: number) {
  const p = wastePt(i, j, 0.22, 0.22);
  const wave = Math.sin(now / 300) * 3;
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 64), 4, 66);
  ctx.fillStyle = '#e94b4b';
  ctx.beginPath();
  ctx.moveTo(p.x + 2, p.y - 64);
  ctx.lineTo(p.x + 34, p.y - 54 + wave);
  ctx.lineTo(p.x + 2, p.y - 42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff3d0';
  ctx.fillRect(Math.round(p.x + 9), Math.round(p.y - 57), 8, 6);
}

/**
 * 廃墟（仮の絵）：元の建物の絵を暗く・色あせさせて少し傾け、足もとに瓦礫（石のかけら・折れた板）と地面のひびを重ねる。
 * 持ち主の縁は灰色の点線。docs/ISLAND_ART_TODO.md「廃墟」
 */
export function drawRuin(ctx: CanvasRenderingContext2D, b: { uid: number; id: string; i: number; j: number; dir: Dir; left: number }, def: (typeof DEF)[string], _now: number) {
  const cs = cells(def, b.i, b.j, b.dir);
  const name = def.art ?? artId(b.id);
  // 束 W2F の廃墟の絵（b/<id>_ruin）があればそれ
  if (hasArt(`b/${name}_ruin/rd.png`)) {
    drawArt(ctx, artOf({ ...def, art: `${name}_ruin` }, b.dir), def, b);
    return;
  }
  // R10-09：仮の絵（docs/ISLAND_ART_TODO.md）。回さない。更地の土台の上に、元の絵の下 4 割だけ（崩れた壁）を暗く色あせて。
  // 切り口はぎざぎざ（8px ごとに段）。瓦礫は絵の画素にそろえた四角
  for (const [x, y] of cs) drawCell(ctx, image('fx/lot.png'), x, y);
  const im = tinted(def.art ? artOf(def, b.dir) : art(b.id, b.dir), 'grayscale(0.6) brightness(0.72) sepia(0.3)');
  const ih = 'naturalHeight' in im ? im.naturalHeight : im.height;
  const [fi, fj] = frontCell(def, b.i, b.j, b.dir);
  const c = center(fi, fj);
  if (ih) {
    const y0 = c.y + 55 - (ih - 31);
    const cut = y0 + ih * 0.6;
    const r0 = wasteRng(b.uid * 7919 + 13);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(c.x - 320, c.y + 200);
    ctx.lineTo(c.x - 320, cut);
    for (let x = c.x - 320; x < c.x + 320; x += 8) {
      const yy = Math.round(cut + (r0() - 0.5) * 18);
      ctx.lineTo(x, yy);
      ctx.lineTo(x + 8, yy);
    }
    ctx.lineTo(c.x + 320, c.y + 200);
    ctx.closePath();
    ctx.clip();
    drawArt(ctx, im, def, b);
    ctx.restore();
  }
  // 瓦礫（灰色の石・折れた板）
  const r = wasteRng(b.uid * 7919 + 29);
  for (const [x, y] of cs) {
    const p = center(x, y);
    for (let k = 0; k < 10; k++) {
      const x0 = Math.round(p.x + (r() * 2 - 1) * 60);
      const y0 = Math.round(p.y + (r() * 2 - 1) * 22 + 8);
      const w = 6 + Math.floor(r() * 4) * 2;
      if (k % 3 === 0) {
        ctx.fillStyle = '#2a1d12';
        ctx.fillRect(x0 - 1, y0 - 1, w * 2 + 2, 6);
        ctx.fillStyle = '#7a5434';
        ctx.fillRect(x0, y0, w * 2, 4);
      } else {
        ctx.fillStyle = '#2a2a28';
        ctx.fillRect(x0 - 1, y0 - 1, w + 2, w);
        ctx.fillStyle = k % 2 ? '#8a8a86' : '#6a6a66';
        ctx.fillRect(x0, y0, w, w - 2);
        ctx.fillStyle = '#b0b0aa';
        ctx.fillRect(x0, y0, w, 2);
      }
    }
  }
  // 札：「廃墟」（角を丸めない）
  ctx.save();
  ctx.font = `700 24px ${FONT}`;
  ctx.textAlign = 'center';
  const label = t('廃墟', 'Ruin');
  const w = ctx.measureText(label).width + 24;
  ctx.fillStyle = 'rgba(30,24,20,0.88)';
  ctx.fillRect(Math.round(c.x - w / 2), Math.round(c.y - 132), Math.round(w), 36);
  ctx.fillStyle = '#f0d6a8';
  ctx.fillText(label, c.x, c.y - 106);
  ctx.restore();
}
