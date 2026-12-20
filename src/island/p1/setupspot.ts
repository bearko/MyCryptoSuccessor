/**
 * 束 Q（W5F・所見 W5Q2-05）：町の立ち上げ（最初の工房・最初のお店）で、置くモードを「置けるマス」から始める決まり。DOM なし・テストつき。
 * - 前は、行の「工房を建てる」→「場所を選ぶ」が地図のまん中（建物の上）で始まり「建物があります」。都では光る空き地も出ず、行だけに従う人は開業準備のまま 290 日たった。
 * - 置くモードの始まり（placeStart）：渡されたマスに置けるならそこ／その種類の最初の建物なら手引きと同じ場所（tutSpot：工房は区画の左下寄り・お店は工房から 7〜10 マス）／
 *   ほかは、目安のマス（画面のまん中）にいちばん近い置けるマス。一度決めた最初の場所は覚えている（flags.spots）ので、「やめる」で閉じても行はもう一度同じ所へ連れていく。
 * - 光る空き地（setupSpot）：手引きのあと、自社の工房が 1 つも無く（工事中も無く）、次の一手が「工房を建てる」のとき。ほかの町の最初の工房と同じ「ここをタップ」。
 * - 開業準備の一言（prepNudgeDue）：開業準備のまま 30 日たっても工房が無ければ、マインちゃんが 1 回だけ空き地へ連れていく（町ごとに 1 回）。
 */
import { t } from '../../i18n';
import { P1B } from './data';
import { allowedDirs, tutSpot, type P1State } from './model';
import type { Dir } from '../sim';

/** 開業準備のまま、この日数たったら一言 */
export const PREP_NUDGE_DAYS = 30;

const inTut = (s: Pick<P1State, 'tut'>) => typeof s.tut === 'number' && s.tut < 99;
/** その種類（工房・お店…）の自社の建物が、工事中も含めて 1 つも無い */
const noneOfKind = (s: P1State, id: string) => {
  const kind = P1B[id]?.kind;
  return !s.buildings.some((b) => b.owner === 'me' && (P1B[b.id]?.kind ?? b.id) === kind);
};

/** 置くモードを始めるマス（置ける所が無ければ null）。at：行き先が決めたマス・near：目安（画面のまん中） */
export function placeStart(s: P1State, id: string, at?: [number, number] | null, near?: [number, number] | null): [number, number, Dir] | null {
  if (at) {
    const ds = allowedDirs(s, id, at[0], at[1]);
    if (ds.length) return [at[0], at[1], ds[0]];
  }
  const kind = P1B[id]?.kind;
  if ((kind === 'workshop' || kind === 'shop') && noneOfKind(s, id)) {
    const sp = tutSpot(s, id);
    if (sp) return sp;
  }
  const c = at ?? near ?? [s.n / 2, s.n / 2];
  let best: [number, number, Dir] | null = null;
  let bd = Infinity;
  for (let j = 0; j < s.n; j++)
    for (let i = 0; i < s.n; i++) {
      const d = Math.hypot(i - c[0], j - c[1]);
      if (d >= bd) continue;
      const ds = allowedDirs(s, id, i, j);
      if (!ds.length) continue;
      bd = d;
      best = [i, j, ds[0]];
    }
  return best;
}

/** 光る空き地（最初の工房）を出すか。lineMove：いまの次の一手の手の id（無ければ null） */
export function setupSpotDue(s: P1State, lineMove: string | null): boolean {
  if (inTut(s) || lineMove !== 'build:workshop') return false;
  return noneOfKind(s, 'workshop');
}
/** 光る空き地のマス（出さないときは null） */
export const setupSpot = (s: P1State, lineMove: string | null): [number, number, Dir] | null => (setupSpotDue(s, lineMove) ? tutSpot(s, 'workshop') : null);

/** 開業準備の一言を出す日か（町ごとに 1 回。出したら flags.prepNudge に町の id を入れる） */
export function prepNudgeDue(s: P1State): boolean {
  if (inTut(s) || s.open != null || !noneOfKind(s, 'workshop')) return false;
  const town = s.sector ?? 'c1';
  if (s.flags.prepNudge === town) return false;
  return s.day - (s.arrived ?? 0) >= PREP_NUDGE_DAYS;
}

/** 開業準備の一言（1 枚・20 字まで） */
export const PREP_NUDGE = () => t('工房がまだ無いよ。空き地はここ！', 'No workshop yet. Here’s an open lot!');
