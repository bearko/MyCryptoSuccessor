/**
 * 発掘場と研究ノートの表示のための純粋な関数（DOM を持たない。tests/island-p1-digui.test.ts で確かめる）。
 * 画面は digui.ts。仕様は docs/ISLAND_PHASE1.md「地層の発掘と研究ポイント」の「15 秒の発掘」「発掘場の画面」「研究ノート」。
 */
import { t } from '../../i18n';
import { digRpLv, isResearch, rpCost, DIG, DIG_BALANCE, DIG_CREW_HEROES, DIG_PANELS, DIG_SITES, DUNGEON_FINDS, PRODUCT, isAntique, relicOf, relicSells, relicTier, RESEARCH_NEED, SKILL, TABLETS, levelCost, maxLv, type Skill, type Tablet, type Tier } from './data';
import { sectorDef } from './company';
import {
  autoRate,
  crewCap,
  crewMul,
  crewRule,
  crewSize,
  deepLayers,
  digBranchOpen,
  digDepthLayer,
  digPower,
  DRILL_FUEL,
  hasAuto,
  layerOpen,
  lvOf,
  researchCap,
  researchCapped,
  reachCount,
  ringOpen,
  sessionSec,
  skillLock,
  skillTier,
  standSite,
  digSite,
  extName,
  date,
  jamOf,
  monthRevenue,
  myShops,
  crackOf,
  peekView,
  researchLeft,
  researchOf,
  topicProgress,
  siteProgress,
  depthLimit,
  dungeonDepth,
  extRank,
  layersOf,
  siteName,
  siteState,
  type DigErr,
  type DigGot,
  type DigHit,
  type PeekView,
  type P1State,
  type Stage,
} from './model';

/** マス 1 つの見え方（正面の壁） */
export interface CellView {
  x: number;
  y: number;
  /** いまの層（はがした枚数。0 が手前。いちばん奥まで掘ったら層の数） */
  layer: number;
  /** face：叩ける面／dug：いちばん奥まで掘った穴／locked：深い層の許可が要る（その層の面に 🔒）／wait：2 × 2 のものを、ほかのマスと待っている */
  state: 'face' | 'dug' | 'locked' | 'wait';
  /** ひび（いまの層の残りの硬さで 0：無傷・1・2・3：あと少し） */
  crack: 0 | 1 | 2 | 3;
  /** いまの 1 打の強さで、あと何回打てば 1 枚はがれるか（はがれない・待っていれば 0） */
  taps: number;
  /** ひびの隙間から見えるもの（無ければ null） */
  peek: PeekView | null;
  /** 面の色（いまの層の色。穴は荒れ地のいちばん奥の層の色） */
  color: string;
}

/** マス (x, y) の見え方 */
export function cellView(s: P1State, x: number, y: number): CellView {
  const L = digSite(s)!;
  const k = y * L.w + x;
  const st = siteState(s, L.site)!;
  const d = st.depth[k];
  const layers = layersOf(L);
  if (d >= L.depth) return { x, y, layer: d, state: 'dug', crack: 0, taps: 0, peek: null, color: layers[L.depth - 1].color };
  const left = st.hp[k];
  const hard = L.cells[k].hard[d];
  const state = !layerOpen(s, L, d) ? 'locked' : left <= 0 ? 'wait' : 'face';
  return { x, y, layer: d, state, crack: crackOf(left, hard), taps: left > 0 ? Math.ceil(left / digPower(s) - 1e-9) : 0, peek: peekView(s, x, y), color: layers[d].color };
}
/** いまの許可で掘れない最初の層（「🔒 深い層の許可が要る」の層。全部掘れるなら null） */
export function lockedLayer(s: P1State): number | null {
  const L = digSite(s);
  if (!L) return null;
  const n = depthLimit(s, L);
  return n < layersOf(L).length ? n : null;
}
/**
 * 壁に、ひびの隙間から形が分かるほど（40% 以上）見えているマスがある（初めての覗き見のマインちゃんの一言）。
 * 無傷のマスの細いひび（12%）・ランタンのうっすら（10〜20%）では出さない：叩いて割れ目が広がったとき
 */
export function anyPeek(s: P1State, min = 0.4): boolean {
  const L = digSite(s);
  if (!L) return false;
  for (let y = 0; y < L.h; y++)
    for (let x = 0; x < L.w; x++) {
      const v = cellView(s, x, y).peek;
      if (v && !v.hint && v.frac >= min) return true;
    }
  return false;
}

/**
 * 発掘場のパネルの上の 1 行（小さく）：作業時間・1 打の強さ・掘れる層（「岩盤まで」）・研究 Lv の上限
 */
export interface DigSpec {
  sec: number;
  power: number;
  /** 掘れるいちばん深い層の名前 */
  deep: string;
  cap: number;
}
export function digSpec(s: P1State): DigSpec | null {
  const L = digSite(s);
  if (!L) return null;
  const layers = layersOf(L);
  return { sec: sessionSec(s), power: digPower(s), deep: layers[Math.min(layers.length, depthLimit(s, L)) - 1].name, cap: researchCap(s) };
}
export const digSpecText = (x: DigSpec): string[] => [t(`⏱ ${x.sec} 秒`, `⏱ ${x.sec} s`), t(`⛏ 1 打 ${x.power}`, `⛏ Power ${x.power}`), t(`${x.deep}まで`, `to ${x.deep}`), t(`研究 Lv 上限 ${x.cap}`, `Research cap Lv${x.cap}`)];
/** ロープの札 */
export const DEEP_LOCK = () => t('🔒 深い層の許可が要る（スキル → 発掘）', '🔒 Needs a deep-layer permit (Skills → Digging)');

/**
 * 発掘作業の終わりの札の「次の強化のおすすめ」：発掘の枝で、いま取れる（先に要るもの・外周がそろっている）パネルのうち、
 * 次の Lv がいちばん安いもの（未取得なら開放）。「発掘の追加申請 Lv2（4,000 G）で 21 秒に」。無ければ null。
 * prefer：このパネルを先に（「深い層の許可が要る」マスを押した作業のあとは、深い層の許可）
 */
export interface DigRec {
  id: string;
  lv: number;
  cost: number;
  text: string;
}
export function digRec(s: P1State, prefer?: string): DigRec | null {
  if (!digBranchOpen(s)) return null;
  const cand: { k: Skill; lv: number; cost: number }[] = [];
  for (const id of DIG_PANELS) {
    const k = SKILL[id];
    const lv = lvOf(s, id);
    if (lv >= maxLv(k) || !ringOpen(s, skillTier(k))) continue;
    if (lv === 0) {
      const e = skillLock(s, k);
      if (e !== null && e !== 'money' && e !== 'rp') continue;
    }
    // 研究パネル（RP）は資金ではなく RP が足りるもの。値段は RP（おすすめの並びは RP の安い順）
    cand.push({ k, lv: isResearch(k) ? digRpLv(k) : lv + 1, cost: isResearch(k) ? rpCost(k) : levelCost(k, lv + 1) });
  }
  if (!cand.length) return null;
  cand.sort((a, b) => a.cost - b.cost);
  // prefer がまだ取れなければ、その先に要るパネル（根もとへたどる）を先に
  const chain = (id: string | undefined): string[] => (id && SKILL[id] ? [id, ...(SKILL[id].requires ?? []).flatMap((r) => chain(r))] : []);
  const pick = chain(prefer).map((id) => cand.find((x) => x.k.id === id)).find((x) => !!x) ?? cand[0];
  return { id: pick.k.id, lv: pick.lv, cost: pick.cost, text: recText(s, pick.k, pick.lv, pick.cost) };
}
const TR = DIG_BALANCE.tree;
const lvAt = (xs: number[], lv: number) => xs[Math.min(xs.length, lv) - 1];
/** おすすめの文：「発掘の追加申請 Lv2（4,000 G）で 21 秒に」 */
function recText(s: P1State, k: Skill, lv: number, cost: number): string {
  const head = isResearch(k) ? t(`${k.name}（${cost.toLocaleString('en-US')} RP）`, `${k.name} (${cost.toLocaleString('en-US')} RP)`) : t(`${k.name} Lv${lv}（${cost.toLocaleString('en-US')} G）`, `${k.name} Lv${lv} (${cost.toLocaleString('en-US')} G)`);
  const L = digSite(s);
  const cur = lvOf(s, k.id);
  switch (k.id) {
    case 'dig_ext':
    case 'u_dig_ext2': {
      const add = (k.id === 'dig_ext' ? TR.ext : TR.ext2);
      const sec = Math.min(TR.maxSec, sessionSec(s) - (cur ? lvAt(add, cur) : 0) + lvAt(add, lv));
      return t(`${head}で ${sec} 秒に`, `${head}: ${sec} s per run`);
    }
    case 'dig_power':
    case 'u_dig_power2': {
      const add = k.id === 'dig_power' ? TR.power : TR.power2;
      const p = digPower(s) - (cur ? lvAt(add, cur) : 0) + lvAt(add, lv);
      return p > digPower(s) ? t(`${head}で 1 打の強さ ${p} に`, `${head}: strike power ${p}`) : t(`${head}で 会心 ${Math.round(lvAt(TR.crit, lv) * 100)}%`, `${head}: ${Math.round(lvAt(TR.crit, lv) * 100)}% critical`);
    }
    case 'dig_speed':
      return t(`${head}で ${DIG_BALANCE.repeatMs - lvAt(TR.repeat, lv)} ms ごとに打つ`, `${head}: strike every ${DIG_BALANCE.repeatMs - lvAt(TR.repeat, lv)} ms`);
    case 'dig_reach':
      return t(`${head}で 効く範囲 ${reachCount(lv)} マス`, `${head}: ${reachCount(lv)} cells per strike`);
    case 'dig_pierce':
      return t(`${head}で 貫通 ${Math.round(lvAt(TR.pierce, lv) * 100)}%`, `${head}: pierce ${Math.round(lvAt(TR.pierce, lv) * 100)}%`);
    case 'dig_deep': {
      const tier = L?.tier ?? 'C';
      const n = Math.max(TR.deep[tier][Math.min(5, lv)], deepLayers(s, tier));
      const name = DIG[tier].layers[Math.min(DIG[tier].layers.length, n) - 1].name;
      return t(`${head}で ${name}まで掘れる`, `${head}: dig down to ${name}`);
    }
    case 'dig_study':
      return lv <= 2 ? t(`${head}で 研究 Lv 上限 ${TR.cap[lv]}`, `${head}: research cap Lv${TR.cap[lv]}`) : t(`${head}で 深い層の研究 ×${TR.deepMul[lv]}`, `${head}: deep-layer research ×${TR.deepMul[lv]}`);
    case 'dig_office':
      return t(`${head}で 発掘隊 ${TR.office[lv]} 人まで`, `${head}: crew up to ${TR.office[lv]}`);
    case 'dig_lamp':
      return t(`${head}で ${lvAt(TR.lamp, lv)} 枚手前から見える`, `${head}: glimpse finds ${lvAt(TR.lamp, lv)} layers ahead`);
    case 'dig_blast':
      return t(`${head}で 爆弾 ${lvAt(TR.bombs, lv)} 個・威力 ${lvAt(TR.power, lv)}・${lvAt(TR.blastSize, lv)} × ${lvAt(TR.blastSize, lv)}`, `${head}: ${lvAt(TR.bombs, lv)} bombs, power ${lvAt(TR.power, lv)}, ${lvAt(TR.blastSize, lv)} × ${lvAt(TR.blastSize, lv)}`);
    case 'dig_drill':
      return t(`${head}で 奥へ ${lvAt(TR.drill, lv)} 層`, `${head}: ${lvAt(TR.drill, lv)} layers deeper`);
    default: {
      const line = k.note.split(t('（', ' ('))[0];
      return t(`${head}：${line}`, `${head}: ${line}`);
    }
  }
}

/**
 * 発掘画面の小さな帯：荒れ地の名前・日付（ゲーム内。時間が流れていることが分かる）・今月の売上・RP・今回の出土（新発見・Lv↑）・
 * 掘った割合・いまの層・お題の進み（SCM の詰まりは発掘作業のあいだは出さない）
 */
export interface DigStatus {
  /** 荒れ地の名前（「北の荒れ地」） */
  name: string;
  /** 日付（「1 年目 2 月 12 日」） */
  date: string;
  /** 今月の売上 */
  sales: number;
  /** 掘った割合（0〜100） */
  pct: number;
  rp: number;
  /** 今回の作業の新発見・研究 Lv ↑ */
  found: number;
  lvUp: number;
  layer: string;
  topics: [number, number];
  /** SCM のいちばん細い段（お店が無ければ null） */
  jam: Stage | null;
  /** 段 UX1（C-4）：今回の作業で増えた RP・はがしたマス（累計と今回を同じ言葉で混ぜない） */
  rpNow: number;
  cellsNow: number;
  /** ダンジョン：この作業でいちばん深くはがした層・最深記録・掘れる層の数・層の数 */
  dungeon?: { deep: number; best: number; limit: number; all: number };
}
export function digStatus(s: P1State): DigStatus | null {
  const L = digSite(s);
  if (!L || !s.dig) return null;
  const d = date(s);
  return {
    name: siteName(s, L.site),
    date: d ? t(`${d.year} 年目 ${d.month} 月 ${d.day} 日`, `Y${d.year} M${d.month} D${d.day}`) : t(`開業準備 ${s.day + 1} 日目`, `Prep day ${s.day + 1}`),
    sales: monthRevenue(s),
    pct: Math.round(siteProgress(s, L.site) * 100),
    rp: s.rp ?? 0,
    // 段 UX1（C-4）：今回の作業で増えた RP・はがしたマス（帯の「研 N（今回 +M）」「掘った N%（今回 M マス）」。終了の札と同じ値）
    rpNow: s.digRun?.got.rp ?? 0,
    cellsNow: s.digRun?.got.cells ?? 0,
    found: s.digRun?.got.found ?? 0,
    lvUp: s.digRun?.got.lv ?? 0,
    layer: layersOf(L)[digDepthLayer(s)].name,
    topics: topicProgress(s),
    jam: myShops(s).length ? jamOf(s) : null,
    ...(L.dungeon && s.dig.dungeon ? { dungeon: { deep: s.digRun ? (s.digRun.deep ?? 0) : (s.dig.dungeon.last ?? 0), best: s.dig.dungeon.best, limit: dungeonDepth(s), all: L.depth } } : {}),
  };
}

/** 発掘作業の残り時間のバー：残りの秒（小数 1 桁）・残りの割合・残り 5 秒で赤く点滅（warn）・残り 3 秒で音（tick） */
export function runBar(s: Pick<P1State, 'digRun'>): { sec: string; frac: number; warn: boolean; tick: boolean } | null {
  const r = s.digRun;
  if (!r) return null;
  const sec = r.left / 1000;
  return { sec: (Math.ceil(sec * 10) / 10).toFixed(1), frac: r.total > 0 ? r.left / r.total : 0, warn: sec <= 5, tick: sec <= 3 };
}

// ---------------------------------------------------------------- なぞって掘る（段 DIG3）

/** なぞって掘る：いま当てているマスと、次に打つ時刻（performance.now のミリ秒） */
export interface Aim {
  x: number;
  y: number;
  next: number;
}
/**
 * 1 フレームぶん（純粋な関数）：hover（カーソル・指の下のマス）が無ければ止まる。マスが変わればすぐ 1 打、
 * 同じマスなら repeatMs ごとに 1 打（Lv0 で 170 ms ＝ 0.5 秒に約 3 回）。strike が true のとき、そのマスを打つ
 */
export function aimStep(aim: Aim | null, hover: [number, number] | null, now: number, repeatMs: number): { aim: Aim | null; strike: boolean } {
  if (!hover) return { aim: null, strike: false };
  if (!aim || aim.x !== hover[0] || aim.y !== hover[1]) return { aim: { x: hover[0], y: hover[1], next: now + repeatMs }, strike: true };
  if (now >= aim.next) return { aim: { x: aim.x, y: aim.y, next: Math.max(now, aim.next) + repeatMs }, strike: true };
  return { aim, strike: false };
}
/** ポインタの下の要素 → 壁のマスの座標。マスでなければ null（閉じるボタン・帯・出土品の札・隊員の上では掘らない） */
export function cellOf(el: Element | null): [number, number] | null {
  const c = el?.closest?.('.isl-dig-cell') as HTMLElement | null;
  if (!c || c.dataset.x == null || c.dataset.y == null) return null;
  return [Number(c.dataset.x), Number(c.dataset.y)];
}

/** 発掘終了の札の行（今回の出土）：新発見・研究 Lv ↑・RP・素材・はがした層 */
export function gotLines(g: DigGot): [string, string][] {
  return [
    [t('新発見', 'New finds'), `${g.found}`],
    [t('研究 Lv ↑', 'Research Lv ↑'), `${g.lv}`],
    [t('研究ポイント', 'RP'), `+${g.rp}`],
    [t('素材', 'Materials'), `+${g.mat}`],
    [t('はがした層', 'Layers peeled'), `${g.cells}`],
    // 復刻品のレシピが開いた（研究 Lv3）
    ...(g.recipes?.length ? [[t('新レシピ', 'New recipes'), `${g.recipes.length}`] as [string, string]] : []),
  ];
}

/** 打てない理由の文（画面に出す。選べないものには理由）。money は燃料代（cost） */
export function digErrText(e: DigErr, cost = DRILL_FUEL): string {
  switch (e) {
    case 'no-run':
      return t('発掘作業は終わった。荒れ地をタップすると、もう一度掘れるよ', 'The dig is over. Tap a wasteland to dig again');
    case 'wait':
      return t('大きな遺物（2 × 2）が埋まっている。まわりのマスも同じ深さまで掘ろう', 'A large relic (2 × 2) is buried here. Dig the other cells to the same depth');
    case 'dug':
      return t('このマスはいちばん奥まで掘った', 'This cell is dug to the back');
    case 'no-site':
      return t('このセクターには荒れ地が無い（Rare 以降は準備中）', 'No wasteland in this sector (Rare and up: coming soon)');
    case 'deep':
      return t('この奥の層は国の許可が要る（スキル → 発掘の「深い層の許可」）', 'Deeper layers need a national permit (Skills → Digging: Deep-layer permit)');
    case 'no-drill':
      return t('掘削ドリルが無い（スキル → 発掘の「掘削ドリル」）', 'No drill (Skills → Digging: Drill)');
    case 'money':
      return t(`燃料代 ${cost.toLocaleString('en-US')} G が足りない`, `Not enough funds (${cost.toLocaleString('en-US')} G)`);
    case 'out':
      return '';
  }
  return '';
}

/** パネル全体で掘れない理由（掘れるなら null）：荒れ地が無い・発掘作業が終わった */
export function digBlock(s: P1State): DigErr | null {
  if (!digSite(s) || !s.dig) return 'no-site';
  if (!s.digRun) return 'no-run';
  return null;
}

/**
 * 出土の演出の大きさ（憲章 3「手応えの演出は 1 つだけ大きく」）：
 * chip（打っただけ）→ crumble（1 枚はがれた）→ mat（素材）→ ext（エクステ。画面の中央に出て研究ノートへ吸い込まれる）→ tablet（石板の小さな窓）→
 * epic（Epic 以上の大きな遺物（2 × 2）。画面全体）→ topic（お題。画面全体）
 */
export type DigFx = 'chip' | 'crumble' | 'mat' | 'ext' | 'rare' | 'tablet' | 'epic' | 'topic';
const FX_ORDER: DigFx[] = ['chip', 'crumble', 'mat', 'ext', 'rare', 'tablet', 'epic', 'topic'];
export function fxOf(hit: DigHit): DigFx {
  if (!hit.broke) return 'chip';
  const it = hit.item;
  if (!it) return 'crumble';
  if (it.kind === 'mat') return 'mat';
  if (it.kind === 'tablet') return 'tablet';
  if (it.topic) return 'topic';
  if (hit.span && hit.span.w * hit.span.h > 1) return 'epic';
  // ダンジョンの奥の Rare：中くらいの演出（Epic 以上は 2 × 2 で画面全体）
  return extRank(it.id) === 'R' ? 'rare' : 'ext';
}
/** いくつかのマスを一度に崩したとき（発破）：いちばん大きい演出 */
export const biggestFx = (hits: DigHit[]): DigFx => hits.map(fxOf).reduce<DigFx>((a, b) => (FX_ORDER.indexOf(b) > FX_ORDER.indexOf(a) ? b : a), 'chip');

/** エクステが出たときの札（新発見／研究 Lv の上がり／もう 1 つ） */
export function findLabel(hit: DigHit): string {
  if (hit.item?.kind !== 'ext') return '';
  if (hit.item.topic) return t('お題を発見！', 'Found a target!');
  if (hit.first) return t('新発見！', 'New find!');
  if (hit.lv) return t(`研究 Lv${hit.lv}`, `Research Lv${hit.lv}`);
  return t('研究ノートへ', 'To the notebook');
}

/**
 * 段 DIG3：発掘隊（シャドーヒーロー）の見え方：隊員の数と上限・1 打の強さ（digPower × 手際）・作業中の 1 日に打つ数（人数 × DIG_BALANCE.tree.crewDay）・
 * 行動規則の段と一言・隊員の仮の絵（ヒーローの id。DIG_CREW_HEROES）
 */
export interface CrewInfo {
  n: number;
  cap: number;
  power: number;
  perDay: number;
  rule: number;
  ruleText: string;
  heroes: number[];
}
export function crewInfo(s: P1State): CrewInfo {
  const n = crewSize(s);
  const rule = crewRule(s);
  return { n, cap: crewCap(s), power: Math.round(digPower(s) * crewMul(s) * 100) / 100, perDay: Math.round(n * DIG_BALANCE.tree.crewDay * 10) / 10, rule, ruleText: CREW_RULE_TEXT()[Math.min(5, rule)], heroes: DIG_CREW_HEROES.slice(0, n) };
}
/** 発掘隊の行動規則の一言（Lv0〜5） */
export const CREW_RULE_TEXT = () => [t('いない', 'none'), t('手前から順に', 'front first'), t('硬いマスを避ける', 'avoids hard cells'), t('出土品の気配を優先', 'goes for visible finds'), t('爆弾の近くを優先', 'goes for bombs'), t('深い層へ', 'digs deep')];
/** 発掘隊の人数 / 上限（発掘隊の役所） */
export const crewCount = (s: P1State): [number, number] => [crewSize(s), crewCap(s)];
/**
 * 常駐（自動化）：作業していない日に掘る荒れ地と、1 日に打つ数（隊員の数 × 常駐の速さ）。
 * 常駐が無い・隊がいない・掘れる荒れ地が無ければ null。heroes は隊員の仮の絵（地図に描く）
 */
export function standing(s: P1State): { site: number; perDay: number; heroes: number[] } | null {
  if (!s.dig || !hasAuto(s)) return null;
  const n = crewSize(s);
  const k = standSite(s);
  if (n <= 0 || k < 0) return null;
  return { site: k, perDay: Math.round(n * DIG_BALANCE.tree.crewDay * autoRate(s) * 10) / 10, heroes: DIG_CREW_HEROES.slice(0, n) };
}

/** 研究 Lv の ★（★ が Lv、☆ が残り。5 つ） */
export const stars = (lv: number) => '★'.repeat(lv) + '☆'.repeat(Math.max(0, 5 - lv));

// ---------------------------------------------------------------- 研究ノート

/** 研究ノートのタブ（発掘場のあるセクタ）：いまのセクタが先頭、次に出店したセクタ、残りはランドの順 */
export interface NoteTab {
  id: string;
  name: string;
  here: boolean;
  visited: boolean;
}
export function noteTabs(s: P1State): NoteTab[] {
  const cur = s.sector ?? 'c1';
  const mine = s.land?.mine ?? [cur];
  const ids = Object.keys(DIG_SITES);
  const rank = (id: string) => (id === cur ? 0 : mine.includes(id) ? 1 : 2);
  const out = ids
    .map((id, k) => ({ id, k }))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.k - b.k)
    .map(({ id }) => ({ id, name: sectorDef(id).name, here: id === cur, visited: id === cur || mine.includes(id) }));
  // ダンジョン（どこかのセクタで入り口が見つかったら）：見つかったセクタのダンジョンの奥の出土品をまとめて
  if (s.dungeons?.length) out.push({ id: DUNGEON_TAB, name: t('⛏ ダンジョン', '⛏ Dungeons'), here: false, visited: true });
  return out;
}
/** 研究ノートの「ダンジョン」のタブの id */
export const DUNGEON_TAB = 'dungeon';
/** ダンジョンの奥の出土品（入り口が見つかったセクタごと・上のランクごと。見つけたか・研究 Lv） */
export function dungeonNotes(s: P1State): { sector: string; name: string; here: boolean; best: number | null; ranks: { tier: Tier; items: NoteEntry[] }[] }[] {
  return (s.dungeons ?? []).map((sector) => {
    const pools = DUNGEON_FINDS[sector] ?? {};
    const one = (id: number): NoteEntry => ({ id, name: extName(id), topic: false, n: Math.floor(s.research?.[id] ?? 0), lv: researchOf(s, id), left: researchLeft(s, id), capped: researchCapped(s, id) });
    const ranks = (Object.keys(pools) as Tier[]).map((tier) => ({ tier, items: (pools[tier] ?? []).map(one) }));
    const here = sector === (s.sector ?? 'c1') && !!s.dig?.dungeon;
    return { sector, name: sectorDef(sector).name, here, best: here ? s.dig!.dungeon!.best : null, ranks };
  });
}
/**
 * ダンジョンの上のランクの遺物の注記（研究ノート）：Rare の復刻品は Rare の町に進出してから（Rare の町 ①）。
 * ダンジョンの Rare 以上は Epic の町で骨董として売れる（段 H1）。Epic の復刻品は Epic の町に進出してから。Legendary はまだ
 */
export const RARE_RELIC_NOTE = (rareOpen = false, epicOpen = false) =>
  epicOpen
    ? t('ダンジョンの Rare・Epic の遺物は研究 Lv3 で復刻品のレシピになり、Epic の町で骨董として高く売れる（Rare の町では売れない）。倉庫に貯めておいたぶんも、Epic の町でそのまま並べられる。Legendary の復刻は、Legendary の都が開いてから。', 'Dungeon Rare and Epic relics give revival recipes at research Lv3 and sell high as antiques in Epic towns (not in Rare towns). Ones you stored can go straight onto Epic-town shelves. Legendary revivals come once the Legendary capital opens.')
    : rareOpen
      ? t('ダンジョンの Rare の遺物も研究 Lv3 で復刻品のレシピになるが、Rare の町では売れない（Epic の町で骨董として売れる）。作って倉庫に貯めておけば、Epic の町でそのまま並べられる。Epic の復刻は、Epic の町に進出してから。', 'Dungeon Rare relics also give revival recipes at research Lv3, but they do not sell in Rare towns (they sell as antiques in Epic towns). Make and store them, and they go straight onto Epic-town shelves. Epic revivals come once you expand into an Epic town.')
      : t('Rare の復刻は、Rare の町に進出してから。ダンジョンの Rare 以上は Rare の町では売れず、Epic の町で骨董として売れる。いまは遺物の展示館で飾ると価値が大きい。', 'Rare revivals come once you expand into a Rare town. Dungeon Rare-and-up relics do not sell in Rare towns; they sell as antiques in Epic towns. For now they are worth a lot in the relic museum.');

/** 研究ノートの 1 行（エクステ） */
export interface NoteEntry {
  id: number;
  name: string;
  topic: boolean;
  /** 掘った数（0 は未発見＝シルエット） */
  n: number;
  lv: number;
  /** 次の研究 Lv まであと何個（Lv5・上限なら 0） */
  left: number;
  /** 研究 Lv の上限で止まっている（数は貯めている） */
  capped?: boolean;
}
/** そのセクタのお題（上の層から）とお題以外 */
export function noteEntries(s: P1State, sector: string): NoteEntry[] {
  const site = DIG_SITES[sector];
  if (!site) return [];
  const one = (id: number, topic: boolean): NoteEntry => ({ id, name: extName(id), topic, n: Math.floor(s.research?.[id] ?? 0), lv: researchOf(s, id), left: researchLeft(s, id), capped: researchCapped(s, id) });
  return [...site.topics.map((id) => one(id, true)), ...site.finds.map((id) => one(id, false))];
}
/** 研究ノートの復刻品の 1 行（研究 Lv3 で開く／開いた）。復刻品の無い遺物は null。[文, 開いた] */
export function relicLine(e: Pick<NoteEntry, 'id' | 'lv'>, rareOpen = false, epicOpen = false): [string, boolean] | null {
  const rk = extRank(e.id);
  if (rk === 'L') return [t('復刻は Legendary の都が開いてから', 'Revival once the Legendary capital opens'), false];
  // 段 H1：Epic の復刻品は Epic の町に進出してから（研究 Lv3 で開く）
  if (rk === 'E' && relicOf(e.id) && !epicOpen) return [t('復刻は Epic の町に進出してから', 'Revival once you expand into an Epic town'), false];
  // Rare の町 ①：Rare の復刻品は Rare の町に進出してから（研究 Lv3 で開く）
  if (rk === 'R' && relicOf(e.id) && !rareOpen) return [t('復刻は Rare の町に進出してから', 'Revival once you expand into a Rare town'), false];
  if (!relicOf(e.id)) return rk === 'R' || rk === 'E' ? [t('復刻品は無い', 'No revival'), false] : null;
  return e.lv >= DIG_BALANCE.relic.openLv ? [t('復刻品：作れる', 'Revival: can make'), true] : [t(`Lv${DIG_BALANCE.relic.openLv} で復刻品のレシピ`, `Revival recipe at Lv${DIG_BALANCE.relic.openLv}`), false];
}
/**
 * 売れるシリーズの札（MARKET_SERIES。Rare・Epic の復刻品があるエクステだけ）：[文, 売れる]。
 * - Epic の町の中（段 H1）：骨董は「骨董として人気」（緑）・Rare と Epic の荒れ地のシリーズは「Epic の町で売れる」（緑）
 * - Rare の町では「この町では売れない（Epic の町で骨董として売れる）」、ほかの町・研究ノートでは「Rare の町では売れない（…）」
 * - Epic の復刻品（Epic の荒れ地のシリーズ）は「Epic の町で売れる」（緑）
 */
export function seriesTag(ext: number, tier?: Tier): [string, boolean] | null {
  const p = relicOf(ext);
  if (!p?.relic?.rare) return null;
  if (tier === 'E') {
    if (isAntique(p, 'E')) return [t('骨董として人気（Epic の町で高く売れる）', 'Popular as an antique (sells high in Epic towns)'), true];
    return relicSells(p, 'E') ? [t('Epic の町で売れる', 'Sells in Epic towns'), true] : [t('この町では売れない', 'Does not sell in this town'), false];
  }
  if (relicTier(p) === 'E') return tier === 'R' ? [t('この町では売れない（Epic の町で売れる）', 'Does not sell in this town (sells in Epic towns)'), false] : [t('Epic の町で売れる', 'Sells in Epic towns'), true];
  if (relicSells(p, 'R')) return [t('Rare の町で売れる', 'Sells in Rare towns'), true];
  return tier === 'R'
    ? [t('この町では売れない（Epic の町で骨董として売れる）', 'Does not sell in this town (sells as an antique in Epic towns)'), false]
    : [t('Rare の町では売れない（Epic の町で骨董として売れる）', 'Does not sell in Rare towns (sells as an antique in Epic towns)'), false];
}
/** 棚に並べようとして止めたときの文（この町で売れない）。key を渡すと、Epic の復刻品は「Epic の町で売れる」 */
export const UNSELLABLE_TEXT = (key?: string) =>
  key && relicTier(PRODUCT[key]) === 'E'
    ? t('この町では売れない（Epic の町で売れる）。作って倉庫に貯めておけます。', 'Does not sell in this town (it sells in Epic towns). You can still make it and keep it in storage.')
    : t('この町では売れない（Epic の町で骨董として売れる）。作って倉庫に貯めておけば、Epic の町でそのまま並べられます。', 'Does not sell in this town (it sells as an antique in Epic towns). Make it and keep it in storage — it goes straight onto Epic-town shelves.');
/** ダンジョンで Rare 以上を見つけた演出の 1 行 */
export const EPIC_VALUE_TEXT = () => t('Epic の町で骨董として売れる', 'Sells as an antique in Epic towns');

/** 「次のレベルまで」の文 */
export function nextLvText(e: NoteEntry): string {
  if (!e.n) return t('まだ見つけていない', 'Not found yet');
  if (e.lv >= RESEARCH_NEED.length) return t('研究 Lv 最大', 'Research maxed');
  if (e.capped) return t('上限（研究の目利きで上がる）', 'Capped (raise with Keen research)');
  return t(`次のレベルまで あと ${e.left} 個`, `${e.left} more to next level`);
}
/** そのセクタの石板（読んだか） */
export function noteTablets(s: P1State, sector: string): { tab: Tablet; read: boolean }[] {
  return TABLETS.filter((x) => x.sector === sector).map((tab) => ({ tab, read: (s.tablets ?? []).includes(tab.id) }));
}
/** 研究ノートの見出し：見つけた種類 / 全部（発掘場のあるセクタすべて。同じエクステは 1 つに数える） */
export function noteTotals(s: P1State): { found: number; all: number; tablets: number; allTablets: number } {
  const ids = new Set(Object.values(DIG_SITES).flatMap((x) => [...x.topics, ...x.finds]));
  const found = [...ids].filter((id) => (s.research?.[id] ?? 0) > 0).length;
  const real = TABLETS.filter((x) => !x.soon);
  return { found, all: ids.size, tablets: real.filter((x) => (s.tablets ?? []).includes(x.id)).length, allTablets: real.length };
}
