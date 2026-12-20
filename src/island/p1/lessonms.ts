/**
 * 束 Q（W4T）：教えを「章ごとに必ず受け取れて、終章で手札になる」形にする（DOM なし・テストつき：tests/island-lesson-ms.test.ts）。
 * - 節目の保証（lessonMilestones）：はじめての制覇・はじめてのチームリーダー・はじめての部長・はじめての経営会議・使者との約束を 1 回守る、で 1 つずつ。
 *   都に着いた（capital）は口だけ（lessonGrant(s, 'capital', 都の長)。都の束がつなぐ）。いまの 2 つの条件（提案が効いた・4 回かかわった）は lesson.ts のまま。
 *   判定は「いまの状態と記録」だけで決めるので、古いセーブでも、もう過ぎた節目は次に開いたとき（次の日）に受け取れる。
 * - 町の教え：石板のノウハウ（data.ts の TABLET_KNOW）を、偉人の教えと同じ図鑑に並べる（読んだ石板＝受け取った町の教え。効き目は方針の側にあるので、ここでは数えない）。
 * - 終章で使う口：lessonHand（手札にできる教え。受け取った順）・handPick（3 枚。足りなければ町の教えで補う）・longestWith（いっしょに長く働いた順）。
 * 効き目の数字（LESSON.fx・型ごとに LESSON.cap まで）は変えない。節目の教えも偉人の教えなので、型ごとの上限の中で効く。
 */
import { t } from '../../i18n';
import { SECTOR_CHIEF, SECTORS, TABLET, TABLET_KNOW, type LessonType } from './data';
import { hasLesson, lessonText, lessonTypeOf, LESSON_OFF, newLessons, type LessonGot, type LessonState } from './lesson';
import { baseId } from './voice';
import type { P1State } from './model';

/** 節目（変えない：セーブの s.lessons.ms と got[].ms に残る） */
export type MsKey = 'conquer' | 'lead' | 'head' | 'board' | 'envoy' | 'capital';
/** 状態から判定する節目（capital は都の束が lessonGrant で呼ぶ） */
export const MS_AUTO: MsKey[] = ['conquer', 'lead', 'head', 'board', 'envoy'];
export const MS_KEYS: MsKey[] = [...MS_AUTO, 'capital'];

const L = (s: P1State): LessonState => (s.lessons ??= newLessons());
const tierOf = (s: P1State) => s.tier ?? 'C';
const reportsAny = (s: P1State, f: (r: P1State['reports'][number]) => boolean) => s.reports.some(f);

/** 節目を過ぎたか（いまの状態と記録から。古いセーブでも決まる） */
export function msPassed(s: P1State, k: MsKey): boolean {
  switch (k) {
    case 'conquer':
      return !!s.cleared || !!s.flags.clearSeen || tierOf(s) !== 'C' || (s.resets?.length ?? 0) > 0 || Object.values(s.land?.recs ?? {}).some((r) => !!(r?.snap as { cleared?: boolean } | undefined)?.cleared);
    case 'lead':
      return s.staff.some((x) => x.task === 'lead') || reportsAny(s, (r) => !!r.deleg?.duties?.some((d) => d.by === 'leader')) || msPassed(s, 'head');
    case 'head':
      return !!s.flags.headEver || s.staff.some((x) => !!x.heads?.length) || reportsAny(s, (r) => !!r.deleg?.heads?.length);
    case 'board': {
      const b = s.board;
      return !!b && ((b.stat?.held ?? 0) > 0 || (b.stat?.auto ?? 0) > 0 || (b.last?.length ?? 0) > 0);
    }
    case 'envoy': {
      const d = s.diplo;
      return !!d && ((d.stat?.reqDone ?? 0) > 0 || (d.stat?.tradeN ?? 0) > 0 || d.trades.some((x) => x.kept > 0));
    }
    case 'capital':
      return !!L(s).ms?.capital;
  }
}

/** 教えを渡せるヒーローか（調査に教えがある・まだ受け継いでいない） */
const canTeach = (s: P1State, hero: number | null | undefined): hero is number => hero != null && lessonTypeOf(hero) != null && !hasLesson(s, hero);

/**
 * いっしょに長く働いた順（いま会社にいる人。同じ人物のレプリカは 1 人）：いっしょに働いた月数 → かかわった回数 → 雇った順。
 * 月数の記録（s.lessons.tog）は束 Q からなので、古いセーブは雇った順に近い
 */
export function togetherOrder(s: P1State): number[] {
  const S = s.lessons;
  const seen = new Set<number>();
  const rows: { hero: number; tog: number; met: number; i: number }[] = [];
  s.staff.forEach((st, i) => {
    const b = baseId(st.hero);
    const k = b ?? st.hero;
    if (seen.has(k)) return;
    seen.add(k);
    rows.push({ hero: st.hero, tog: S?.tog?.[String(k)] ?? 0, met: S?.met?.[String(k)] ?? 0, i });
  });
  rows.sort((a, b) => b.tog - a.tog || b.met - a.met || a.i - b.i);
  return rows.map((x) => x.hero);
}
/**
 * 終章（F4 ハンコ・F5 託す）：いっしょに長く働いた偉人を n 人まで（教えのある人＝偉人。見習いなど教えの無い人は入れない）。
 * いない偉人は出さない。3 人に満たないこともある（呼ぶ側は、マインちゃんと見習いの 3 人で補う）
 */
export function longestWith(s: P1State, n = 5): number[] {
  return togetherOrder(s)
    .filter((h) => lessonTypeOf(h) != null)
    .slice(0, n);
}

/** 節目ごとの、渡す人の候補（先頭から。いない・渡せない人は飛ばす） */
function msCands(s: P1State, k: MsKey): number[] {
  const order = togetherOrder(s);
  const rank = new Map(order.map((h, i) => [h, i]));
  const byTog = (xs: number[]) => [...new Set(xs)].sort((a, b) => (rank.get(a) ?? 1e9) - (rank.get(b) ?? 1e9));
  const here = new Set(s.staff.map((x) => x.hero));
  const last = s.reports[s.reports.length - 1];
  switch (k) {
    case 'conquer':
      // 最初に雇った偉人（雇った順）
      return s.staff.map((x) => x.hero);
    case 'lead': {
      const now = s.staff.filter((x) => x.task === 'lead').map((x) => x.hero);
      const was = (last?.deleg?.duties ?? []).filter((d) => d.by === 'leader' && here.has(d.hero)).map((d) => d.hero);
      return [...now, ...was];
    }
    case 'head': {
      const now = s.staff.filter((x) => !!x.heads?.length).map((x) => x.hero);
      const was = (last?.deleg?.heads ?? []).filter((d) => here.has(d.hero)).map((d) => d.hero);
      return [...now, ...was];
    }
    case 'board':
      // いちばん長く働いた部長（いなければ、リーダー）
      return [...byTog(s.staff.filter((x) => !!x.heads?.length).map((x) => x.hero)), ...byTog(s.staff.filter((x) => x.task === 'lead').map((x) => x.hero))];
    case 'envoy':
      // 交渉の型の人（長く働いた順）
      return byTog(s.staff.filter((x) => lessonTypeOf(x.hero) === 'deal').map((x) => x.hero));
    case 'capital':
      return [];
  }
}

/** 渡す：記録して、知らせる列に入れる（節目の名前を残す） */
function give(s: P1State, k: MsKey, hero: number, late = false) {
  const S = L(s);
  const b = String(baseId(hero));
  // late：古いセーブを開いて、前に過ぎていた節目のぶんを渡した（いつ・どの町かは分からないので残さない）
  const g: LessonGot = { hero, day: s.day, month: s.reports[s.reports.length - 1]?.month ?? 0, via: 'ms', ms: k, ...(late ? { late: true } : s.sector ? { sec: s.sector } : {}) };
  S.got[b] = g;
  delete S.met[b];
  delete S.last[b];
  S.n = Object.keys(S.got).length;
  S.fresh.push(hero);
  (S.ms ??= {})[k] = hero;
}

/**
 * 節目の教えを 1 つ渡す（その節目でまだなら）。prefer：渡したい人（都の長など。会社にいなくてもよい）→ 節目の候補 → いっしょに長く働いた順。
 * 渡せる人がいなければ何もしない（あとで、渡せる人が来たら渡す）。返り値は渡したヒーロー
 */
export function lessonGrant(s: P1State, k: MsKey, prefer?: number | null, late = false): number | null {
  if (LESSON_OFF.on || L(s).ms?.[k] != null) return null;
  const pick = [prefer, ...msCands(s, k), ...togetherOrder(s)].find((h) => canTeach(s, h));
  if (pick == null) return null;
  give(s, k, pick, late);
  return pick;
}

/**
 * 毎日（model.ts の step の終わり）と、セーブを開いたとき：過ぎた節目で、まだ渡していない物を渡す。返り値は渡したヒーロー。
 * late：セーブを開いたとき（前に過ぎていた節目。いつ・どの町かを残さない・過ぎたこととして軽いお知らせだけ：束 Q・W5F）
 */
export function lessonMilestones(s: P1State, late = false): number[] {
  if (LESSON_OFF.on) return [];
  const out: number[] = [];
  for (const k of MS_AUTO) {
    if (s.lessons?.ms?.[k] != null || !msPassed(s, k)) continue;
    const h = lessonGrant(s, k, null, late);
    if (h != null) out.push(h);
  }
  return out;
}

/** 節目の名前（図鑑の「どうして受け継いだか」） */
export function msName(k: string): string {
  const T: Record<MsKey, () => string> = {
    conquer: () => t('はじめて町を制覇した日に', 'on the day of your first conquest'),
    lead: () => t('はじめてチームを任せた日に', 'when you first trusted them with a team'),
    head: () => t('はじめて部門を預けた日に', 'when you first gave them a division'),
    board: () => t('はじめての経営会議のあとに', 'after your first board meeting'),
    envoy: () => t('使者との約束を守った日に', 'when you kept your word to an envoy'),
    capital: () => t('都に着いた日に', 'on the day you reached the capital'),
  };
  return T[k as MsKey]?.() ?? '';
}

// ---------------------------------------------------------------- 町の教え（石板のノウハウ）

/** 町の教えのある石板（TABLET_KNOW の並び。都の石板が足されても、ここに入れば数える） */
export const townIds = (): string[] => Object.keys(TABLET_KNOW).filter((id) => !!TABLET[id]);
export interface TownLesson {
  /** 石板の id・町（セクタの id）・町の長（絵を借りるヒーロー）・石板の題・ノウハウの一節・読んだ順（0 から） */
  id: string;
  sector: string;
  chief: number | null;
  title: string;
  body: string;
  order: number;
}
/** 受け取った町の教え（読んだ石板のうち、ノウハウのある物。読んだ順） */
export function townLessons(s: Pick<P1State, 'tablets'>): TownLesson[] {
  const ids = new Set(townIds());
  return (s.tablets ?? [])
    .filter((id, i, a) => ids.has(id) && a.indexOf(id) === i)
    .map((id, order) => {
      const tb = TABLET[id];
      return { id, sector: tb.sector, chief: SECTOR_CHIEF[tb.sector] ?? null, title: tb.title, body: TABLET_KNOW[id], order };
    });
}
/** 町の名前（無ければ空） */
export const secName = (id: string | undefined): string => (id ? (SECTORS.find((x) => x.id === id)?.name ?? '') : '');
/** 受け継いだ教えの数（偉人の教え＋町の教え。トロフィー・終章の数） */
export const lessonTotal = (s: P1State) => (s.lessons?.n ?? 0) + townLessons(s).length;
/** 束 W4S のトロフィー（教えの数）の条件：偉人の教え＋町の教えが n 以上 */
export const lessonTrophy = (s: P1State, n: number) => lessonTotal(s) >= n;

// ---------------------------------------------------------------- 終章の手札

export interface HandCard {
  /** hero＝偉人の教え・town＝町の教え */
  kind: 'hero' | 'town';
  /** 変わらない鍵（hero:調査の id ／ town:石板の id） */
  key: string;
  /** 話す人（偉人の教えは教えてくれたヒーロー・町の教えは町の長の絵を借りるヒーロー） */
  who: number | null;
  /** 型（町の教えは null） */
  type: LessonType | null;
  /** 教えの名前・その人の言葉（町の教えは石板の題・ノウハウの一節）。日本語は lesson.json を読んでから（loadLessons） */
  name: string;
  body: string;
  /** 受け取った日（町の教えは読んだ日が残っていないので null）・町 */
  day: number | null;
  sec: string | null;
  /** 偉人の教えの、どうして残ったか（prop・meet・ms）と節目 */
  via?: LessonGot['via'];
  ms?: string;
}
/**
 * 終章（F3 白紙の提案書）の手札：偉人の教え（受け取った順）→ 町の教え（読んだ順）。
 * 日本語の文は lesson.json を読んでから（先に `await loadLessons()`）。教えが 0 個でも空の配列で返す
 */
export function lessonHand(s: P1State): HandCard[] {
  const hero: HandCard[] = Object.entries(s.lessons?.got ?? {})
    .sort((a, b) => a[1].day - b[1].day || Number(a[0]) - Number(b[0]))
    .flatMap(([k, g]) => {
      const x = lessonText(g.hero);
      return x ? [{ kind: 'hero' as const, key: `hero:${k}`, who: g.hero, type: x.type, name: x.name, body: x.body, day: g.day, sec: g.sec ?? null, via: g.via, ...(g.ms ? { ms: g.ms } : {}) }] : [];
    });
  const town: HandCard[] = townLessons(s).map((x) => ({ kind: 'town' as const, key: `town:${x.id}`, who: x.chief, type: null, name: x.title, body: x.body, day: null, sec: x.sector }));
  return [...hero, ...town];
}
/**
 * 机に置く n 枚（終章 F3 の既定・自動で置くとき）：偉人の教えを、型がなるべくばらけるように受け取った順から → 足りなければ町の教えで補う。
 * 町の教えも足りなければ、あるだけ（0 枚もある。呼ぶ側は「マインちゃんと見習いの 3 人」の版へ）
 */
export function handPick(s: P1State, n = 3): HandCard[] {
  const all = lessonHand(s);
  const heroes = all.filter((x) => x.kind === 'hero');
  const out: HandCard[] = [];
  const types = new Set<LessonType | null>();
  for (const c of heroes) if (out.length < n && !types.has(c.type)) (out.push(c), types.add(c.type));
  for (const c of heroes) if (out.length < n && !out.includes(c)) out.push(c);
  for (const c of all) if (out.length < n && c.kind === 'town') out.push(c);
  return out;
}
