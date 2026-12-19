/**
 * 束 Q（W3C）：任せた人の 1 行（DOM なし：model.ts の月の締めが 1 行で呼ぶ・monthsum.ts が月次報告の「やっておきました」に出す・テスト）。
 * 所見 R8-22（はじめて任せる節目が操作の説明で通りすぎる）・R8-13（Rare に着くまで偉人がほとんどしゃべらない）。
 *
 * - 月の締めで、節目を 1 つだけ選び、その人が自分の声で 1 行（lessonsay.ts の voiced：一人称・社長の呼び方・語尾）。月に 1 行まで。
 * - 節目（強い順）：はじめての部長（任せた翌月）・はじめてのチームリーダー（同）・はじめての制覇の翌月・はじめて雇った月・
 *   レベルが上がった月（Rare より前・3 か月に 1 回まで）。レベル以外は 1 回ずつ。
 * - 記録は s.flags.hand（無くてよい項目）と、報告の r.hand（無くてよい項目。文は読むときに作る：言葉の切り替えに合わせる）。
 * - 古いセーブ（記録が無い）で、もう過ぎた節目は、はじめの締めで「済んだ」にして言わない（遅れて出さない）。
 */
import { t } from '../../i18n';
import { heroNm, headDepts, headOf } from './deleg';
import { voiced } from './lessonsay';
import type { P1State, Report } from './model';
import { conqueredC } from './model';
import { heroStage } from './stage';

export type HandKind = 'head' | 'lead' | 'conquer' | 'hire' | 'level';
/** 記録（s.flags.hand） */
export interface HandRec {
  /** 言った節目（level は何度でも） */
  said: HandKind[];
  /** 最後に言った報告の番号（s.reports.length） */
  last?: number;
  /** レベルを言った報告の番号 */
  lvAt?: number;
  /** はじめての制覇に気づいた報告の番号（翌月に言う） */
  cAt?: number;
  /** 見たヒーローのレベル（上がったかを見る） */
  lv: Record<number, number>;
}
/** 最初の 3 人（見習い）は「雇った」に数えない */
const START = [10001, 10002, 10003];
/** レベルの 1 行の間（報告の数） */
export const LEVEL_GAP = 3;

const lines: Record<HandKind, () => string> = {
  head: () => t('預かった部門、わたしの流儀で回し始めました。社長は大きな判断だけを。', 'I’ve started running the division my way. Leave only the big calls to you.'),
  lead: () => t('任された持ち場、3 日で回るようにしました。', 'The post you gave me runs smoothly now — took three days.'),
  conquer: () => t('この町の 1 位、社長と取った最初の勝ちですね。', 'Number one in this town — our first win together.'),
  hire: () => t('呼ばれたからには、すぐに役に立ってみせます。', 'You called me here. I’ll prove useful right away.'),
  level: () => t('腕が上がりました。次はもっと速く回せます。', 'My skills have grown. I’ll work faster next time.'),
};
/** 1 行の文（その人の声で） */
export const handText = (hero: number, k: HandKind) => voiced(hero, lines[k]());
/** 月次報告の「やっておきました」の 1 行 */
export const handDid = (r: Pick<Report, 'hand'>): string[] => (r.hand ? [t(`${heroNm(r.hand.hero)}「${handText(r.hand.hero, r.hand.k)}」`, `${heroNm(r.hand.hero)}: “${handText(r.hand.hero, r.hand.k)}”`)] : []);

/** 節目ごとの話し手（いま会社にいる人。いなければ null） */
function speaker(s: P1State, k: HandKind, rec: HandRec): number | null {
  const has = (h: number) => s.staff.some((x) => x.hero === h);
  if (k === 'head') {
    const d = headDepts(s).find((x) => x !== 'strategy');
    return d ? (headOf(s, d)?.hero ?? null) : null;
  }
  if (k === 'lead') return s.staff.find((x) => x.task === 'lead' && !String(x.target ?? '').startsWith('H:'))?.hero ?? null;
  if (k === 'conquer') return [...s.staff].sort((a, b) => (b.level ?? 1) - (a.level ?? 1) || a.hero - b.hero)[0]?.hero ?? null;
  if (k === 'hire') return [...s.staff].reverse().find((x) => !START.includes(x.hero))?.hero ?? null;
  const up = s.staff.filter((x) => (x.level ?? 1) > (rec.lv[x.hero] ?? x.level ?? 1));
  return up.length && has(up[0].hero) ? up[0].hero : null;
}
/** その節目が来ているか（状態から） */
function due(s: P1State, k: HandKind): boolean {
  if (k === 'head') return headDepts(s).some((d) => d !== 'strategy');
  if (k === 'lead') return s.staff.some((x) => x.task === 'lead' && !String(x.target ?? '').startsWith('H:'));
  if (k === 'conquer') return conqueredC(s);
  if (k === 'hire') return s.staff.some((x) => !START.includes(x.hero));
  return true;
}
const ORDER: HandKind[] = ['head', 'lead', 'conquer', 'hire', 'level'];

/**
 * 月の締め（model.ts の step。月次報告 r を作った直後）：言う節目を 1 つ選んで r.hand に。月に 1 行まで。
 * はじめての締め（記録が無い）は、過ぎた節目を「済んだ」にするだけ（古いセーブで遅れて言わない。新しい会社の 1 か月目は何も過ぎていない）
 */
export function handMonth(s: P1State, r: Report): void {
  if (typeof s.tut === 'number' && s.tut < 99) return;
  const fresh = !s.flags.hand;
  const rec: HandRec = (s.flags.hand ??= { said: [], lv: {} });
  const n = s.reports.length;
  const lvNow = () => Object.fromEntries(s.staff.map((x) => [x.hero, x.level ?? 1]));
  if (fresh && n > 2) {
    rec.said = ORDER.filter((k) => k !== 'level' && due(s, k));
    rec.lv = lvNow();
    return;
  }
  if (rec.last === n) return;
  for (const k of ORDER) {
    if (k !== 'level' && (rec.said.includes(k) || !due(s, k))) continue;
    if (k === 'conquer' && (rec.cAt ??= n) === n) continue;
    if (k === 'level' && (heroStage(s) === 'R' || (rec.lvAt != null && n - rec.lvAt < LEVEL_GAP))) continue;
    const hero = speaker(s, k, rec);
    if (hero == null) continue;
    r.hand = { hero, k };
    rec.last = n;
    if (k === 'level') rec.lvAt = n;
    else rec.said.push(k);
    break;
  }
  rec.lv = lvNow();
}
