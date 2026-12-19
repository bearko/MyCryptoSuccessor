/**
 * 束 Q（W3C）：最初の町の「はじめての手」（DOM なし：planmoves.ts の decide が 1 行で混ぜる・テストが使う）。所見 R1-16（最初の町は手引きのあと 5 か月、新しい物が出ない）。
 * まだ使ったことのない仕組みへ誘う手を、決まった頃合いに 1 つだけ、案内の打ち手の並びに混ぜる（「はじめて」の札つき。次の一手の行と確かめの札にそのまま乗る）。
 *
 * | 手 | 頃合い（最初の町の何か月目） | 使ったことがある（出さない） |
 * |---|---|---|
 * | 宣伝を 1 回打つ | 3〜6 か月目の、④ 販売がいちばん細い月（お店に客が足りない） | 宣伝を打ったことがある |
 * | 2 軒目のお店 | 4〜5 か月目 | お店が 2 軒以上 |
 * | 市場調査を見る | はじめて 1 位を取った報告の次の月から 2 か月 | 市場データを開いたことがある |
 * | 出土品の展示館 | はじめての発表のあと（復興した土地があるとき） | 展示館がある |
 *
 * - 出すのは 1 か月に 1 つ（頃合いの早い順に、いちばん早いもの 1 つだけ）。各手は頃合いの 2 か月を過ぎたら出さない（展示館は町にいるあいだ）。
 * - 仕組みの開き方・数字は変えない（誘うだけ）。止まっている所を直す手（src: 'stall'）より前には出さない（並べる所は planmoves.ts）。
 * - 自動プレイの「案内に従う人」（scripts/island/weak.ts）は FIRSTS_OFF で出さずに読む（計測の結果を変えない）。
 */
import { t } from '../../i18n';
import { P1B } from './data';
import { myShops, revivedSites, type P1State } from './model';
import { planStage, type Move } from './planmoves';

export type FirstId = 'ad' | 'shop2' | 'data' | 'museum';
/** 出さない（自動プレイの「案内に従う人」・比べるテスト） */
export const FIRSTS_OFF = { on: false };
/** 手の札の頭（「はじめて：」） */
export const FIRST_TAG = () => t('はじめて', 'First time');

/** 最初の町のいまの月（1 か月目＝手引きの月） */
const monthOf = (s: P1State) => s.reports.length + 1;
const firstTown = (s: P1State) => (s.sector ?? 'c1') === 'c1' && (s.tier ?? 'C') === 'C';

/** 使ったことがあるか（状態から） */
export function firstUsed(s: P1State, id: FirstId): boolean {
  if (id === 'ad') return Object.keys(s.ads ?? {}).length > 0;
  if (id === 'shop2') return myShops(s).length + s.buildings.filter((b) => b.owner === 'me' && P1B[b.id]?.kind === 'shop' && b.left > 0).length >= 2;
  if (id === 'data') return !!s.flags.data;
  return !!s.museum?.at;
}
/** 頃合いの始まりの月（まだ来ない・決まらないなら null） */
export function firstStart(s: P1State, id: FirstId): number | null {
  if (id === 'ad') return planStage(s) === 'sell' ? 3 : null;
  if (id === 'shop2') return 4;
  if (id === 'data') {
    const k = s.reports.findIndex((r) => r.rank === 1);
    return k < 0 ? null : k + 2;
  }
  // 展示館：はじめての発表のあと、復興した土地があるとき（始まりの月は「いま」）
  return s.presented.length > 0 && revivedSites(s).length > 0 ? monthOf(s) : null;
}
const SPAN: Record<FirstId, number> = { ad: 4, shop2: 2, data: 2, museum: 99 };
const ORDER: FirstId[] = ['ad', 'shop2', 'data', 'museum'];

/** いま出す「はじめての手」の id（無ければ null）。1 か月に 1 つ：頃合いに入っているもののうち、始まりのいちばん早いもの */
export function firstDue(s: P1State): FirstId | null {
  if (FIRSTS_OFF.on || !firstTown(s) || (typeof s.tut === 'number' && s.tut < 99)) return null;
  const m = monthOf(s);
  if (m < 2 || m > 8) return null;
  const xs = ORDER.map((id) => ({ id, at: firstStart(s, id) }))
    .filter((x): x is { id: FirstId; at: number } => x.at != null && x.at <= m && m < x.at + SPAN[x.id] && !firstUsed(s, x.id))
    .sort((a, b) => a.at - b.at || ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  return xs[0]?.id ?? null;
}

/** 同じねらいの手が案内にもうあれば、その手（見込み・費用・引き換え）に「はじめて」の札と説明を付けて 1 つにする（2 軒目のお店） */
const SAME: Partial<Record<FirstId, string>> = { shop2: 'build:general_store' };
/** 案内の手の並び（jams）から、はじめての手に合わせて外す手の id */
export const firstDrops = (m: Move | null) => (m?.id === 'first:shop2' ? [SAME.shop2!] : []);
/** 手の中身（説明は why の 1 枚：60 字・文 2 つまで）。others：案内のほかの手（同じねらいの手を取りこむ） */
export function firstMove(s: P1State, others: Move[] = []): Move | null {
  const m = firstMoveOf(s);
  const id = m ? (Object.keys(SAME) as FirstId[]).find((k) => `first:${k}` === m.id) : undefined;
  const same = id ? others.find((x) => x.id === SAME[id]) : undefined;
  return m && same ? { ...same, id: m.id, src: 'first', title: m.title, why: m.why } : m;
}
function firstMoveOf(s: P1State): Move | null {
  const id = firstDue(s);
  if (!id) return null;
  const tag = FIRST_TAG();
  const base = { cost: { money: 0, rp: 0, monthly: 0 }, units: 0, size: null, trade: [] as string[], src: 'first' as const };
  if (id === 'ad')
    return { ...base, id: 'first:ad', stage: 'sell', title: t(`${tag}：宣伝を 1 回打つ`, `${tag}: run one ad`), why: t('お店に来る人が足りない月は、宣伝が効くよ。打つと、町を歩く人が増えるのが見えるの。', 'When shoppers run short, ads help. Run one and watch more people walk the streets.'), go: { k: 'screen', id: 'ads' } };
  if (id === 'shop2') {
    const c = P1B.general_store;
    return {
      ...base,
      id: 'first:shop2',
      stage: 'sell',
      title: t(`${tag}：2 軒目のお店を建てる`, `${tag}: build a second shop`),
      why: t('売り場が詰まったら、2 軒目だよ。置くときは、地図の色で場所の見込みを見くらべてね。', 'Shops full? Time for a second. When placing, compare spots by the map colors.'),
      cost: { money: c.cost, rp: 0, monthly: c.upkeep ?? 0 },
      go: { k: 'build', id: 'general_store' },
    };
  }
  if (id === 'data')
    return { ...base, id: 'first:data', stage: 'sell', title: t(`${tag}：市場調査で、次に売れる物を見る`, `${tag}: check market research for the next seller`), why: t('1 位、おめでとう！ 次は市場調査で、まだ足りない品を 1 つ選んでみよう。', 'Congrats on #1! Next, use market research to pick one item the town lacks.'), go: { k: 'screen', id: 'data' } };
  const c = P1B.museum;
  return {
    ...base,
    id: 'first:museum',
    stage: 'goal',
    title: t(`${tag}：出土品の展示館を建てる`, `${tag}: build the relic museum`),
    why: t('発表を聞いた町の人が、出土品を見たいって。復興した土地に展示館を建てられるよ。', 'After your talk, townsfolk want to see the finds. Build a museum on revived land.'),
    cost: { money: c.cost, rp: 0, monthly: c.upkeep ?? 0 },
    go: { k: 'build', id: 'museum' },
  };
}
