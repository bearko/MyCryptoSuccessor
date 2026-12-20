/**
 * 束 Q（W7F・所見 W5Q4-05）：部長の席が空いている月の「次の一手」：「◯◯を物流の部長にする」（DOM なし）。
 * Rare で着いた日の札を閉じた人・古いセーブの人は、部長を選ぶ道が行に一度も出ず、提案・経営会議が始まらなかった。
 * - 席が開いていて（deleg.ts の headLeft が 0）、部長がまだいない部門を、HEAD_ORDER の順に 1 つ。
 * - 人は任命の画面のおすすめ（pickList・pickBest）と同じ人。押すと任命の画面（その部門・その人が選ばれた形）。
 * - 手引きのあいだ・席が開く前（Common・Uncommon）は出さない。経営企画は社長の席なので出さない。
 */
import { t } from '../../i18n';
import { DEPT, type DeptId } from './data';
import { headLeft, headOf, heroNm, pickBest, pickList } from './deleg';
import type { P1State } from './model';
import type { Move } from './planmoves';

/** 部長を勧める部門の順（流れの太さに効く部門から） */
export const HEAD_ORDER: DeptId[] = ['logistics', 'marketing', 'sales', 'systems', 'support', 'rnd', 'hr', 'general', 'accounting', 'legal'];
/** 止める（計測で前と比べるとき） */
export const HEAD_MOVE_OFF = { on: false };

export function headMove(s: P1State): Move | null {
  if (HEAD_MOVE_OFF.on || (typeof s.tut === 'number' && s.tut < 99)) return null;
  for (const d of HEAD_ORDER) {
    if (headLeft(s, d) !== 0 || headOf(s, d)) continue;
    const hero = pickBest(pickList(s, { kind: 'head', dept: d }, null, false));
    if (hero == null) continue;
    const nm = DEPT[d].name;
    return {
      id: `head:${d}`,
      src: 'first',
      stage: 'goal',
      title: t(`${heroNm(hero)}を${nm}の部長にする`, `Make ${heroNm(hero)} head of ${nm}`),
      why: t('部長がいると、提案と経営会議が始まります', 'With a head, proposals and board meetings begin'),
      cost: { money: 0, rp: 0, monthly: 0 },
      units: 0,
      size: null,
      trade: [],
      go: { k: 'head', dept: d, hero },
    };
  }
  return null;
}
