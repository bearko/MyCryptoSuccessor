/**
 * 束 Q（W4T）：教えを受け取る場面の文（DOM なし・テストつき：tests/island-lesson-say.test.ts）。
 * - 偉人の一言（その人の声：voice.json の一人称・社長の呼び方・語尾の型。summary.ts の voiceSentence）→ その人の言葉（教えの中身）→
 *   マインちゃんがノートに書き写す（図鑑の頁がめくれる。絵は uix/screens/hero.ts の lessonPageUx）。
 * - はじめの BIG_N 個までは時間を止めて見せる（会話の器）。あとは今までどおり軽いお知らせ（とばせる）。
 * - 社長の判断が当たった月の一言（所見 R8-14）：承認した提案が見込みどおりに効いた月に、いちばん当たった 1 人が、社長の判断にふれて 1 行。
 * 1 枚 60 字まで・文は 2 つまで（mine.ts の TALK_MAX）。
 */
import { isEn, t } from '../../i18n';
import { lessonText } from './lesson';
import { addressOf, registerOf, ticOf, voiceSentence } from './summary';
import { talkLen, TALK_MAX } from './mine';
import { baseId, lineOf } from './voice';
import type { LessonGot } from './lesson';
import type { P1State, Report } from './model';
import type { TutPage } from './tut';

/** 時間を止めて見せる受け取りの場面の数（はじめの 3 つ） */
export const BIG_N = 3;
/** この教えを、時間を止めて大きく見せるか（はじめの BIG_N 個まで） */
export const lessonBig = (s: Pick<P1State, 'lessons'>) => (s.lessons?.big ?? 0) < BIG_N;

/** 声に合わせる：「わたし」→ 一人称、「社長」→ 呼び方、語尾 → その人の型 */
export function voiced(hero: number, polite: string): string {
  if (isEn) return polite;
  const { to, fp } = addressOf(hero);
  return voiceSentence(polite, registerOf(hero)).split('わたし').join(fp).split('社長').join(to); // i18n-ja（日本語の声だけ）
}

/** 受け取ったときの一言（ていねいの型で書いて、声に合わせる）。via・節目ごと */
function preface(g: Pick<LessonGot, 'via' | 'ms'> | null): string {
  const k = g?.via === 'ms' ? (g.ms ?? '') : (g?.via ?? 'meet');
  switch (k) {
    case 'conquer':
      return t('はじめての制覇、お見事です。わたしの流儀を一つ、社長に預けます。', 'Your first conquest — well done. Let me leave you one of my ways of working.');
    case 'lead':
      return t('チームを任されたからには、わたしの流儀も一つ預けます。', 'You trusted me with a team. In return, here is one of my ways of working.');
    case 'head':
      return t('部門をまるごと預かります。代わりに、わたしの流儀を一つ預けます。', 'You gave me a whole division. Let me give you something too.');
    case 'board':
      return t('はじめての経営会議を見届けて、わたしの流儀を一つ預けます。', 'That was your first board meeting. Take one of my ways of working.');
    case 'envoy':
      return t('約束を守る社長に、わたしの流儀を一つ預けます。', 'You kept your word to the envoy. Take one of my ways of working.');
    case 'capital':
      return t('都まで来た社長に、わたしの流儀を一つ預けます。', 'You made it to the capital. Take one of my ways of working.');
    case 'prop':
      return t('あの承認は、社長の判断です。わたしの流儀を一つ預けます。', 'Approving that was your call. Take one of my ways of working.');
    default:
      return t('一緒に仕事を重ねたので、わたしの流儀を一つ預けます。', 'We’ve worked side by side a long time. Take one of my ways of working.');
  }
}

/**
 * 受け取る場面の枚（会話の器へ渡す。マインちゃんの枚には呼ぶ側が頁の絵 el を足す）：偉人の一言 → その人の言葉 → マインちゃんが書き写す。
 * n：受け継いだ数（図鑑の頁の番号）
 */
export function lessonScene(s: P1State, hero: number): TutPage[] {
  const x = lessonText(hero);
  if (!x) return [];
  const got = Object.values(s.lessons?.got ?? {}).find((g) => g.hero === hero) ?? null;
  const n = lessonPageNo(s, hero);
  const role = t('教え', 'Lesson');
  // 口ぐせ：前置きが 1 文で、足しても 60 字に収まるときだけ頭に（声の無い英語では足さない）
  const pre = voiced(hero, preface(got));
  const tic = isEn ? null : ticOf(hero, s.day);
  const ns = (x: string) => x.split(/(?<=[。！？])/).filter((q) => talkLen(q) > 5).length;
  const tx = tic && ns(pre) + Math.max(1, ns(tic)) <= 2 ? `${tic}${/[。！？]$/.test(tic) ? '' : '。'}${pre}` : pre; // i18n-ja（口ぐせは日本語だけ）
  return [
    { who: hero, role, text: talkLen(tx) <= TALK_MAX ? tx : pre },
    { who: hero, role, text: x.body, stop: true },
    { face: 'sparkle', text: t(`「${x.name}」、ノートに書き写したよ！ 教えの図鑑の ${n} 頁目だね。`, `“${x.name}” — copied into my notebook! Page ${n} of your lessons.`) },
  ];
}
/** 図鑑の頁の番号（受け取った順で何番目か。1 から） */
export function lessonPageNo(s: Pick<P1State, 'lessons'>, hero: number): number {
  const b = baseId(hero);
  const xs = Object.entries(s.lessons?.got ?? {}).sort((a, c) => a[1].day - c[1].day || Number(a[0]) - Number(c[0]));
  const i = xs.findIndex(([k]) => k === String(b));
  return i < 0 ? xs.length + 1 : i + 1;
}
/** 受け取る場面の最後のキー */
export const lessonOk = () => t('ノートを閉じる', 'Close the notebook');

/**
 * 社長の判断が当たった月の一言（R8-14）：その月の報告の、承認した提案の結果のうち、見込みの向きにいちばん大きく動いた 1 件（会社にいる人）。
 * 返り値：話す人と 2 行（その人の成功のセリフ・社長の判断にふれる 1 行）。無ければ null。skip：その月に教えを受け取った人（場面と重ねない）
 */
export function judgeHit(s: P1State, r: Report | undefined, skip: number[] = []): { hero: number; win: string | null; call: string } | null {
  const here = new Set(s.staff.map((x) => x.hero));
  const best = (r?.deleg?.results ?? [])
    .filter((x) => x.est > 0 && x.real > 0 && here.has(x.hero) && !skip.includes(x.hero))
    .sort((a, b) => b.real / b.est - a.real / a.est || a.hero - b.hero)[0];
  if (!best) return null;
  const hero = best.hero;
  const k = (s.day + hero) % 3;
  const call = [
    t('あの場で首を縦に振ったのは社長です。次もお任せください。', 'You were the one who said yes. Leave the next one to me too.'),
    t('読みが当たったのは、決めた社長のおかげです。', 'The read was right — and the call was yours.'),
    t('承認があったから、動けます。社長の判断どおりです。', 'I could move because you approved. Just as you judged.'),
  ][k];
  return { hero, win: lineOf(hero, 'success', s.day), call: voiced(hero, call) };
}
