/**
 * 束 Q（W3A・R1-08・R1-09）：町の制覇までの「3 つの灯」・圧勝・依頼の自動受け（DOM なし・テストつき）。
 * 制覇の条件そのもの（1 位を TOP_STREAK か月続ける＋研究成果の発表）は変えない。灯は、その条件を 3 つに分けて見せるだけ：
 *   ① 1 位を取る（いま 1 位）② 1 位を守る（TOP_STREAK か月。圧勝ならその月で）③ 研究成果を発表する（お題のある町だけ。無い町は点いたまま）
 * 圧勝：月の締めで 1 位、かつ売上が 2 位の MARKET.landslide 倍以上（model.ts の endMonth が landslideOf を呼ぶ）。Legendary の都には当てない。
 * 画面：上の帯の札（p1/goalui.ts → uix/screens/hud.ts）・次の一手の行（p1/nextstep.ts）・月次報告の 1 枚（p1/monthsum.ts の notes）。
 * docs/ISLAND_PHASE1.md「制覇までの 3 つの灯（束 Q・W3A）」
 */
import { t } from '../../i18n';
import { MARKET, MISSIONS, TOP_STREAK } from './data';
import { MISSION_MAX, clearGoal, offeredMissions, accept, type P1State } from './model';
import { inCapital } from './capital';

/** 圧勝の判定（rank：その月の順位表。売上の多い順）。1 位でなければ・2 位がいなければ・都なら null。圧勝なら 2 位の何倍か */
export function landslideOf(s: Pick<P1State, 'sector' | 'tier'>, rank: { sales: number; me: boolean }[]): number | null {
  if (inCapital(s)) return null;
  if (rank.length < 2 || !rank[0].me) return null;
  const me = rank[0].sales;
  const second = rank[1].sales;
  if (me <= 0 || second <= 0) return null;
  const x = me / second;
  return x >= MARKET.landslide ? Math.round(x * 10) / 10 : null;
}

export interface Lamps {
  /** ① 1 位を取る ② 1 位を守る ③ 研究成果を発表する */
  on: [boolean, boolean, boolean];
  /** いまの「1 位を守る」は圧勝で満たした（先月の締め） */
  landslide: number | null;
  /** 1 位は守ったのに、発表がまだ（発表待ち） */
  wait: boolean;
  /** 発表まで、あと何のお題（掘り出していない数） */
  left: number;
  /** この町を制覇した */
  done: boolean;
  /** いま続けて 1 位の月 */
  streak: number;
}

const inTut = (s: Pick<P1State, 'tut'>) => typeof s.tut === 'number' && s.tut < 99;

/** 3 つの灯（手引きのあいだ・都・物語を終えたあと・町が無いときは null） */
export function lampsOf(s: P1State): Lamps | null {
  if (inTut(s) || inCapital(s) || s.finale?.done) return null;
  const g = clearGoal(s);
  const done = !!s.cleared;
  const last = s.reports[s.reports.length - 1];
  const on: [boolean, boolean, boolean] = [done || g.streak >= 1, done || g.top, done || g.present];
  return {
    on,
    landslide: last?.landslide != null && g.top ? last.landslide : null,
    wait: !done && g.top && !g.present,
    left: Math.max(0, g.all - g.got),
    done,
    streak: Math.min(g.streak, TOP_STREAK),
  };
}
/** 点いている灯の数 */
export const lampsLit = (l: Lamps) => l.on.filter(Boolean).length;

/** 灯 3 つの行（次の一手の ▾ の中。済み ✓ ／ まだ） */
export function lampItems(l: Lamps): { label: string; st: 'done' | 'booked' | 'todo' }[] {
  const keep = l.landslide != null ? t(`1 位を守る（圧勝：2 位の ${l.landslide} 倍）`, `Hold #1 (landslide: ${l.landslide}× #2)`) : t(`1 位を守る（${l.streak} / ${TOP_STREAK} か月）`, `Hold #1 (${l.streak} / ${TOP_STREAK} mo)`);
  return [
    { label: t('1 位を取る', 'Take #1'), st: l.on[0] ? 'done' : 'todo' },
    { label: keep, st: l.on[1] ? 'done' : 'todo' },
    { label: l.on[2] ? t('研究成果を発表する', 'Present findings') : l.left > 0 ? t(`研究成果を発表する（あと お題 ${l.left} つ）`, `Present findings (${l.left} targets left)`) : t('研究成果を発表する（お題はそろった）', 'Present findings (targets found)'), st: l.on[2] ? 'done' : l.left === 0 ? 'booked' : 'todo' },
  ];
}
/** 札の短い字（「制覇まで ●●○」の添え：圧勝・発表待ち・制覇） */
export function lampTag(l: Lamps): 'done' | 'landslide' | 'wait' | '' {
  // 圧勝の月は「圧勝」を先に（発表がまだなら 3 つ目の灯が点滅して待つ：画面の側が灯から読む）
  return l.done ? 'done' : l.landslide != null ? 'landslide' : l.wait ? 'wait' : '';
}
/** 月次報告の 1 枚に足す行（圧勝の月だけ） */
export function landslideNote(r: { landslide?: number }, s: Pick<P1State, 'cleared'>): string | null {
  if (r.landslide == null) return null;
  return s.cleared ? t(`圧勝！ 2 位の ${r.landslide} 倍の売上で、この町を制覇`, `Landslide! ${r.landslide}× #2 in sales — town conquered`) : t(`圧勝！ 2 位の ${r.landslide} 倍の売上。「1 位を守る」はこの月で満たしました`, `Landslide! ${r.landslide}× #2 in sales. “Hold #1” is done this month`);
}

// ---------------------------------------------------------------- 依頼の自動受け（R1-08）

/**
 * 次の依頼を 1 つ受ける（町に着いたとき・前の依頼を済ませたとき。同時に受けられる数 MISSION_MAX は今のまま）。
 * 選び方は依頼の画面の「まだ受けていない依頼」の先頭（いまの町の依頼が先）。自動化を覚える依頼（teach）は自分で受けるので選ばない。
 * 受けた依頼の id（受けなかったら null）。受けた時点で条件を満たしていれば、その場で済み（赤い点・受け取る）
 */
export function autoAccept(s: P1State): string | null {
  if (inTut(s) || inCapital(s)) return null;
  if (MISSIONS.filter((m) => s.missions[m.id] === 'accepted').length >= MISSION_MAX) return null;
  const m = offeredMissions(s).find((x) => !x.teach) ?? MISSIONS.find((x) => !s.missions[x.id] && !x.teach && (!x.sector || x.sector === s.sector));
  if (!m) return null;
  return accept(s, m.id) == null ? m.id : null;
}
/** 受け取れる依頼がある（次の一手の行の赤い点） */
export const missionDot = (s: P1State) => MISSIONS.some((m) => s.missions[m.id] === 'done');
