/**
 * R10-03：町の建物の見た目を、町のランクと町の個性で変える（絵の選び方だけ。ゲームの数字は変えない）。
 *
 * - 対象は町の住宅（家・平屋・車庫つきの家・和風の家・アパート・洋館）だけ。世帯の数・位置・需要・地図の広さはそのまま。
 * - 選び方に遊びの乱数（シードの列）は使わない。町の id とマスの位置から決める（同じ町はいつも同じ見た目。古いセーブでも同じ）。
 * - ランク：Common は住宅地のまま、Uncommon から商店・宿、Rare は 3〜5 階の建物、Epic は高い建物が混じる（割合も上がる）。
 * - 町の個性（町の札の文）：港町に灯台、お祭りの町に屋台村と社、金物の町に武器屋・防具屋…を 1〜3 棟（目印）。
 * - 絵は 1 マスの幅（200px）のものだけ（2 マスの絵は隣のマスにはみ出すので使わない）。プレイヤーの建物・他社の店の絵は使わない。
 */
import { t } from '../../i18n';

export const LOOK_HOMES = new Set(['house', 'cottage', 'garage_house', 'japanese_house', 'apartment', 'manor']);

/** ランクごとの町並み（住宅のうち、この割合をこの絵に） */
const TIER_LOOK: Record<string, { share: number; pool: string[] }> = {
  C: { share: 0, pool: [] },
  U: { share: 0.16, pool: ['inn', 'izakaya', 'library', 'realty', 'media', 'soba'] },
  R: { share: 0.26, pool: ['hotel', 'trading', 'bank', 'library', 'radio', 'inn', 'media'] },
  E: { share: 0.36, pool: ['tower', 'hq', 'hotel', 'trading', 'bank', 'radio'] },
  L: { share: 0.45, pool: ['tower', 'hq', 'hotel', 'bank', 'trading'] },
};

/** 町ごとの目印（前から順に 1 棟ずつ。edge：海ぎわ＝地図のふちに近い住宅に置く） */
const MARKS: Record<string, { ids: string[]; edge?: boolean }> = {
  c2: { ids: ['shrine_turtle', 'rest_area'] }, // 湖の町
  c3: { ids: ['weapon', 'armor'] }, // 金物好きの丘の町
  c4: { ids: ['realty', 'library'] }, // 人が多い町
  c5: { ids: ['food_stalls', 'shrine_rooster', 'food_stalls'] }, // お祭りの町
  c6: { ids: ['shrine_bull', 'rest_area'] }, // のどかな田舎
  c7: { ids: ['shrine_snake', 'soba'] }, // 桜の町（和の品）
  c8: { ids: ['izakaya'] }, // 商売敵の多い町
  u1: { ids: ['lighthouse', 'shrine_turtle'], edge: true }, // 港町
  u2: { ids: ['weapon', 'armor', 'weapon'] }, // 金物の町
  u3: { ids: ['trading', 'bank', 'food_stalls'] }, // 商人の坂の町
  u4: { ids: ['realty', 'shrine_dog'] }, // 織物の町
  u5: { ids: ['hotel', 'bank', 'tower'] }, // いちばんの大都市
  r1: { ids: ['shrine_dragon', 'library', 'rest_area'] }, // 9 つのランドへの門の町
  r2: { ids: ['food_stalls', 'trading', 'food_stalls'] }, // 霞の大きな市場
  r3: { ids: ['underground', 'assembly', 'weapon'] }, // 深い坑道の上の町
  r4: { ids: ['lighthouse', 'trading', 'hotel'], edge: true }, // 港と市場の町
  e1: { ids: ['assembly', 'library', 'shrine_elephant'] }, // 分け合って立て直した町
  e2: { ids: ['shrine_bull', 'rest_area', 'library'] }, // 畑を立て直した国
  e3: { ids: ['tower', 'tower', 'lighthouse'] }, // 太陽の塔の都
};

/** 町の id とマスから決まる 0〜1 の値（遊びの乱数は使わない） */
export function cellHash(sector: string, i: number, j: number, salt = 0): number {
  let h = 2166136261 ^ salt;
  const str = `${sector}:${i}:${j}`;
  for (let k = 0; k < str.length; k++) {
    h ^= str.charCodeAt(k);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

type B = { uid: number; id: string; i: number; j: number; owner: string };
let memo: { key: string; map: Map<number, string> } = { key: '', map: new Map() };

/**
 * 町の住宅の見た目（絵の id）。変えないものは入っていない。skip：専用の絵がある住宅（町の長の家など）
 */
export function townLooks(sector: string, tier: string, n: number, buildings: readonly B[], skip: (b: B) => boolean = () => false): Map<number, string> {
  const homes = buildings.filter((b) => b.owner === 'town' && LOOK_HOMES.has(b.id) && !skip(b));
  let sum = 0;
  for (const b of homes) sum = (sum + b.uid * 31 + b.i * 7 + b.j) | 0;
  const key = `${sector}:${tier}:${n}:${homes.length}:${sum}`;
  if (memo.key === key) return memo.map;
  const map = new Map<number, string>();
  // 目印：海ぎわの町はふちに近い住宅から、ほかは決まった値の小さい住宅から
  const mk = MARKS[sector];
  if (mk) {
    const edge = (b: B) => Math.min(b.i, b.j, n - 1 - b.i, n - 1 - b.j);
    const order = [...homes].sort((a, b) => (mk.edge ? edge(a) - edge(b) : 0) || cellHash(sector, a.i, a.j, 7) - cellHash(sector, b.i, b.j, 7));
    // 目印どうしは 3 マス以上はなす（固まらないように）
    const used: B[] = [];
    for (const id of mk.ids) {
      const b = order.find((x) => !used.includes(x) && used.every((u) => Math.abs(u.i - x.i) + Math.abs(u.j - x.j) >= 3));
      if (!b) break;
      used.push(b);
      map.set(b.uid, id);
    }
  }
  // ランクの町並み
  const tl = TIER_LOOK[tier];
  if (tl && tl.share > 0)
    for (const b of homes) {
      if (map.has(b.uid)) continue;
      if (cellHash(sector, b.i, b.j, 1) >= tl.share) continue;
      map.set(b.uid, tl.pool[Math.floor(cellHash(sector, b.i, b.j, 2) * tl.pool.length)]);
    }
  memo = { key, map };
  return map;
}

/** 見た目の名前（吹き出しの題に。住まいとして数えることは本文で言う） */
export function lookName(id: string, name: (id: string) => string | undefined): string {
  return name(id) ?? t('町の建物', 'Town building');
}
