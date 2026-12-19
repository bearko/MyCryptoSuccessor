/**
 * 最初の 1 か月のチュートリアル（見習い期間。マインちゃんの案内）。
 * 1 画面 1 メッセージ、1 段 1 要素。文は 2 文まで、最後は次にすること。固有名詞は [[ ]] で囲むと色がつく。
 * 束 Q（W2A）：最初の 3 分で初売上・5 分で発掘。序章（物語の器の場面 p1・看板）→ 地図の空き地を押すと工房が建つ → 3 人に任せる
 * （会話のキー 1 つずつ。選ぶ紙は出さない）→ 素材はマインちゃんが頼んでおく → お店（ここで ⏩）→ 運ぶ → 20 秒の見学で初売上 →
 * 発掘の下見（新しい段 digTry）→ 締め → ランキング → おしまい（次の一手の行へ）。
 * サプライチェーン・スキルツリー・人材登用（もとの段 scm・recruit・hire）は 2 か月目、素材が減ってきたら「買う人を雇おう」
 * の流れ（LEARN。p1/nextstep.ts の learnDue）で教える。docs/ISLAND_PHASE1.md「チュートリアル」。
 *
 * 進み具合は P1State.tut（段の番号、TUT_DONE で終わり）。各段は done() が真になったら次へ進む。
 */
import { t } from '../../i18n';
import { sku, type Mat } from './data';
import { DAYS, assign, myShops, order, recipeOf, setShelf, startCraft, type P1State } from './model';
import { lowMat } from './orders';

export const TUT_DONE = 99;

/** 吹き出しのボタンで開く画面（main.ts が実際の関数に結びつける） */
export type TutGo = 'build' | 'workshop' | 'shop' | 'staff' | 'hire' | 'buy' | 'scm' | 'ranking' | 'skills' | 'hr' | 'spot' | 'dig';

/** マインちゃんの会話の 1 枚。show：一緒に見せる絵 */

export interface TutPage {
  text: string;
  show?: 'crew' | 'cycle' | 'gift' | 'make';
  /** 一緒に枠で囲んで見せる画面の中の部分（CSS セレクタ） */
  focus?: string;
  /** show: 'gift' のときの中身（無ければ「人材の募集」） */
  gift?: { icon: string; title: string; note: string };
  /** show: 'crew' のとき、前に出すヒーロー（ほかは少し暗く） */
  hero?: number;
  /** その枚だけに出すボタン（押すと会話を閉じて実行。到着の案内の「市場データを開く」） */
  button?: [string, () => void];
  /** 話す人（ヒーローの id。無ければマインちゃん）。研究成果の発表の町の長 */
  who?: number;
  /** 話す人の肩書き（「町の長」など。who のときに名前の前に出す） */
  role?: string;
  /** 上に出す絵（到着の案内のお題のエクステなど。作るたびに新しい要素を返す） */
  el?: () => HTMLElement;
  /** 段 UI4：話す人が使者（ランドの id。顔は仮の絵＝ランドの色と紋、名前は role） */
  crest?: string;
  /** 束 Q（W2B）：マインちゃんの表情（気持ちに合わせて選ぶ。無ければ、最後の枚は笑顔・ほかは話す絵） */
  face?: MineFace;
  /** 束 Q（W2B）：名前と絵を指定した人（役人・他社の店主など）。img：絵のパス（public からの）か、ヒーローの id（その絵を借りる） */
  npc?: { name: string; img: string | number; role?: string };
  /** 束 Q（W2B）：声だけ（話す人の絵を出さない。名前の札は出す） */
  noFace?: boolean;
  /** 束 Q（W2B）：「とばす」がここで止まる（大事な選択・見せたい 1 枚）。button・focus のある枚でも止まる */
  stop?: boolean;
}
/** 束 Q（W2B）：マインちゃんの表情の名前（絵は uix/screens/talk.ts の MINE_FACE。素材は scripts/sync-assets.mjs で配る） */
export type MineFace = 'talk' | 'smile' | 'cross' | 'up' | 'wave' | 'face' | 'wink' | 'joy' | 'sparkle' | 'cry' | 'teary' | 'greet';

/** 束 Q（W2A）：段の中の、会話で決める 1 手 */
export interface TutAct {
  id: string;
  when: (s: P1State) => boolean;
  pages: TutPage[];
  ok: string;
  run: (s: P1State) => void;
}

export interface TutStep {
  id: string;
  /** 右上の「ミッション」に出す、いまやること（短く） */
  goal: (s: P1State) => string;
  /** 小さなチェック（全部そろうと進む段の、途中の手ごたえ） */
  checks?: [string, (s: P1State, seen: Set<string>) => boolean][];
  /** 段をクリアしたときのマインちゃんのひとこと */
  praise?: string;
  /** 下の帯で、光らせる所のほかに開けてよいメニュー（チュートリアル中はほかをロック） */
  open?: string[];
  /** 地図の上の吹き出しの一言（いまやること） */
  say: (s: P1State) => string;
  /** 吹き出しのボタン（段の途中で変わるものは関数で） */
  act?: [string, TutGo] | ((s: P1State) => [string, TutGo]);
  /** 光らせる場所：下の帯の部門のタブ（'strategy'）・小メニュー（'strategy:build'）・⏩（'speed'） */
  hl?: string | ((s: P1State) => string);
  /** この段に入るときに、カメラを寄せて見せる建物（できたもの・売れるところ） */
  focus?: 'workshop' | 'shop';
  /** 「建築」で光らせる建物 */
  card?: string;
  /** 画面を開いたときのマインちゃんの一言（画面の名前 → 文） */
  tips?: Partial<Record<string, (s: P1State) => string>>;
  /** この段に入ったときの会話（1 枚ずつ。最後の枚のボタンが ok で、run があればそれを・無ければ act の画面を開く） */
  intro?: { pages: TutPage[]; ok: string; run?: (s: P1State) => void };
  /** 束 Q（W2A）：会話のあとに続く 1 手（when が真になったら 1 回だけ出す会話。ok で run） */
  acts?: TutAct[];
  /** 束 Q（W2A）：段に入ったときに 1 回（何度呼ばれても同じになる手だけ。例：最初の素材の注文） */
  enter?: (s: P1State) => void;
  /** 束 Q（W2A）：地図の光る空き地を押すと建つ（建築の一覧を開かない）。tutSpot の場所 */
  spot?: string;
  /** 束 Q（W2A）：⏩ を押すまで時間を止めておく（⏩ をやって覚える） */
  holdFF?: boolean;
  /** 段の条件を満たしたとき、画面を開いたまま出す会話（ok で画面を閉じる） */
  sheetTalk?: { pages: TutPage[]; ok: string };
  /** 会話のあと画面へ飛ばず、下の帯のタブ → サブタブを自分で押してもらう（hl のタブとサブタブを順に案内する） */
  lesson?: boolean;
  /** 段に入ったら（クリアの演出のあと）、会話なしで act の画面を開く */
  autoGo?: boolean;
  /** この画面を開いているあいだ、右上の ✕ を光らせる（見終わったら閉じて次へ、の画面） */
  closeOn?: string[];
  /**
   * この段に入るときに、マインちゃんが研究ポイント（RP）の説明をする（「前の世界の研究ノート」）。
   * 数を返すと、足りないぶんの RP を足す（開始時の 30 RP を持っていない古いセーブだけ。0 なら足さない）
   */
  rpTalk?: (s: P1State) => number;
  /** 次の段へ進む条件。seen：この段に入ってから開いて閉じた画面 */
  done: (s: P1State, seen: Set<string>) => boolean;
}

/** 月の締めまでの日数（開店前は 30） */
const monthLeft = (s: P1State) => (s.open == null ? DAYS : DAYS - ((s.day - s.open) % DAYS));

/** 段の吹き出しのボタン・光らせる場所（関数でも文字でも） */
export const actOf = (st: TutStep, s: P1State) => (typeof st.act === 'function' ? st.act(s) : st.act);
export const hlOf = (st: TutStep, s: P1State) => (typeof st.hl === 'function' ? st.hl(s) : st.hl) ?? '';

const anyShop = (s: P1State) => s.buildings.some((b) => b.owner === 'me' && (b.id === 'general_store' || b.id === 'import' || b.id === 'boutique'));

/** 見習い期間に作る物（持ってきた素材で作れる） */
export const FIRST_SKU = sku('Sensu', 'C');
/** 最初の素材の注文：作る物の素材を 1 ロット（いままで手で頼んでいたのと同じ量・同じ費用） */
export function firstOrder(s: P1State): void {
  // 月の締めで proc.bought は 0 に戻る：締めたあとのセーブでは頼まない
  if (s.proc.bought > 0 || s.reports.length > 0) return;
  const x = s.slots.find((sl) => sl.sku)?.sku ?? FIRST_SKU;
  const m = (lowMat(s) ?? (Object.keys(recipeOf(x))[0] as Mat)) as Mat;
  order(s, m, 1);
}
/**
 * 束 Q（W2A）：見習い期間のあいだ、素材が減ってきたらマインちゃんが 1 ロットずつ頼み足す（調達係が 1 か月目にしていた分。
 * 1 か月目の作る量と売上を変えない）。手引きを終えたら頼まない（2 か月目の「買う人を雇おう」へ）
 */
export function keepMats(s: P1State): boolean {
  if (typeof s.tut !== 'number' || s.tut >= TUT_DONE || s.proc.bought <= 0) return false;
  if (s.staff.some((x) => x.task === 'buy') || (s.orders ?? []).length) return false;
  const xs = s.slots.filter((sl) => sl.sku).map((sl) => sl.sku!);
  const low = xs.flatMap((x) => Object.entries(recipeOf(x)).filter(([m, q]) => (s.mats[m as Mat] ?? 0) < (q ?? 0) * 2).map(([m]) => m as Mat));
  if (!low.length) return false;
  return order(s, low[0], 1) === null;
}
/** お店を任せる：棚 1 にいま作っている物・店員に MCHタクティシャン（主力を選ぶ紙は出さない） */
export function firstShop(s: P1State): void {
  const b = myShops(s)[0];
  if (!b) return;
  const sh = s.shops[b.uid];
  if (sh && !sh.shelves[0]) setShelf(s, b.uid, 0, s.slots.find((sl) => sl.sku)?.sku ?? FIRST_SKU);
  if (sh && sh.staff == null && sh.part <= 0) assign(s, 10002, 'shop', b.uid);
}
/** 下見の発掘：はじめの研究パネル（発掘の追加申請 15 RP）が取れるだけの研究ポイントは必ず出す */
export const TRY_RP = 15;

export const TUT: TutStep[] = [
  {
    id: 'workshop',
    goal: (_s) => t('工房を建てる', 'Build the workshop'),
    praise: t('工房が建ったよ！', 'The workshop is up!'),
    // 序章（物語の器の場面 p1・看板）のあと。P-3：2 枚
    intro: {
      pages: [
        { text: t('発掘の許可はね、町を立て直す会社にしか出ないの。だから、まずは[[工房]]！', 'Dig permits only go to companies that rebuild towns. So first, the [[workshop]]!') },
        { text: t('持ってこられたのは、工房の道具と私のノートだけ。光っている空き地に建て直そう。', 'All we brought were the workshop tools and my notebook. Let’s rebuild on the glowing lot.') },
      ],
      ok: t('空き地を見る', 'Show the lot'),
    },
    say: () => t('光っている空き地をタップすると、[[工房]]が建つよ！', 'Tap the glowing lot and the [[workshop]] goes up!'),
    act: [t('空き地へ', 'To the lot'), 'spot'],
    spot: 'workshop',
    card: 'workshop',
    done: (s) => s.buildings.some((b) => b.owner === 'me' && b.id === 'workshop'),
  },
  {
    // 工房は待たずに建つ（地図で押したとき）。建築の一覧から建てたときだけ工事を待つ
    id: 'wsWait',
    focus: 'workshop',
    goal: (_s) => t('工房の完成を待つ', 'Wait for the workshop'),
    say: () => t('工事中だよ。光っている [[⏩]] で、時間を早められるよ。', 'Under construction. The glowing [[⏩]] speeds time up.'),
    hl: 'speed',
    done: (s) => s.buildings.some((b) => b.owner === 'me' && b.id === 'workshop' && b.left <= 0),
  },
  {
    id: 'craft',
    focus: 'workshop',
    goal: (_s) => t('作業台を任せる', 'Staff the bench'),
    praise: t('センスを作り始めたよ！', 'Sensu crafting has started!'),
    // P-4：3 人の札に一言ずつ（枚は増やさない）。任せる → 作る の 2 手（選ぶ紙は出さない）
    intro: {
      pages: [
        { text: t('[[工房]]ができたね！ 前の世界から、見習いの[[3 人]]もついてきてくれたよ。', 'The [[workshop]] is ready! And three [[apprentices]] followed us from the old world.'), show: 'crew' },
        { text: t('まずは器用な[[MCHアーティスト]]に、作業台を任せよう！', 'First, let’s give the bench to the handy [[MCH Artist]]!'), show: 'crew', hero: 10003 },
      ],
      ok: t('MCHアーティストに任せる', 'Give it to MCH Artist'),
      run: (s) => void (s.slots[0] && s.slots[0].worker == null && assign(s, 10003, 'craft', 0)),
    },
    acts: [
      {
        id: 'make',
        when: (s) => s.slots.some((sl) => sl.worker != null) && !s.slots.some((sl) => !!sl.sku),
        pages: [{ text: t('作るのは[[センス]]。[[エクステ]]（この国の道具や品）の 1 つで、持ってきた素材で作れるよ！', 'We’ll make [[Sensu]] — one of this land’s [[Extensions]] (tools and goods). Our materials are enough!'), show: 'make' }],
        ok: t('センスを作る', 'Make Sensu'),
        run: (s) => {
          const k = s.slots.findIndex((sl) => sl.worker != null);
          if (k >= 0) startCraft(s, k, FIRST_SKU);
        },
      },
    ],
    say: (s) =>
      s.slots.some((sl) => sl.worker != null)
        ? t('地図の[[工房]]をタップして「工房を開く」から、作る物を選ぼう！', 'Tap the [[workshop]], then Open workshop, and pick what to make!')
        : t('地図の[[工房]]をタップして「工房を開く」から、作業台に人を置こう！', 'Tap the [[workshop]], then Open workshop, and staff the bench!'),
    act: [t('工房の場所へ', 'Show the workshop'), 'workshop'],
    tips: {
      workshop: (s) =>
        s.slots[0].worker == null
          ? t('光っている「[[職人を置く]]」のキーを押して、[[MCHアーティスト]]に決めよう！', 'Press the glowing [[Assign crafter]] key and confirm [[MCH Artist]]!')
          : t('次は作るもの。光っている「[[作る物を選ぶ]]」を押そう。持ってきた素材で作れる[[センス]]がおすすめだよ！', 'Now what to make. Press the glowing [[Choose item]] key. [[Sensu]] works with the materials we brought!'),
    },
    done: (s) => s.slots.some((sl) => sl.worker != null && !!sl.sku),
  },
  {
    // 1 か月目は手で注文させない：いままでと同じ量・同じ費用の最初の注文を、マインちゃんが済ませる（素材の注文は 2 か月目、減ってきた日に）
    id: 'mats',
    goal: (_s) => t('素材を用意する', 'Get materials'),
    praise: t('素材は、問屋さんに[[1 ロット]]頼んでおいたよ！', 'I ordered [[1 lot]] of materials from the wholesaler!'),
    enter: firstOrder,
    say: () => t('作るのに使う[[素材]]を、「物流」→「調達」で 1 ロット注文しよう！', 'Order 1 lot of [[materials]] under Logistics → Buy!'),
    done: (s) => s.proc.bought > 0 || s.reports.length > 0,
  },
  {
    id: 'shop',
    goal: (_s) => t('お店を建てる', 'Build a shop'),
    praise: t('お店の工事が始まったよ！', 'Shop construction has started!'),
    say: () => t('作ったエクステは[[お店]]で売るよ。光っている空き地をタップして、よろず屋を建てよう！', 'Extensions sell in a [[shop]]. Tap the glowing lot to build a general store!'),
    act: [t('空き地へ', 'To the lot'), 'spot'],
    spot: 'general_store',
    card: 'general_store',
    done: anyShop,
  },
  {
    id: 'shopWait',
    focus: 'shop',
    goal: (_s) => t('⏩ で工事を進める', 'Speed up with ⏩'),
    praise: t('お店が完成！', 'The shop is ready!'),
    // ⏩ をやって覚える：押すまで時間は止まっている（R3-26）
    say: () => t('工事には何日かかかるよ。光っている[[⏩]]を押すと、時間が早く進むよ！', 'Building takes a few days. Press the glowing [[⏩]] to speed time up!'),
    hl: 'speed',
    holdFF: true,
    done: (s) => myShops(s).length > 0,
  },
  {
    id: 'sell',
    focus: 'shop',
    goal: (_s) => t('店番を任せる', 'Staff the shop'),
    praise: t('開店準備ばっちり！', 'The shop is all set!'),
    intro: {
      pages: [{ text: t('[[お店]]ができたね！ センスを並べて、話し上手の[[MCHタクティシャン]]に店番を頼もう。', 'The [[shop]] is ready! Let’s shelve the Sensu and ask the smooth-talking [[MCH Tactician]] to mind it.'), show: 'crew', hero: 10002 }],
      ok: t('MCHタクティシャンに任せる', 'Give it to MCH Tactician'),
      run: firstShop,
    },
    say: () => t('地図の[[お店]]をタップして、店内の[[＋]]から並べる物と店員を決めよう！', 'Tap the [[shop]] and use the [[+]] spots inside to set goods and a clerk!'),
    act: [t('お店の場所へ', 'Show the shop'), 'shop'],
    tips: {
      shop: () => t('光っている四角をタップして、並べる物と[[店員]]を決めよう！', 'Tap the glowing squares to set goods and the [[clerk]]!'),
    },
    done: (s) => myShops(s).some((b) => !!s.shops[b.uid].shelves[0] && (s.shops[b.uid].staff != null || s.shops[b.uid].part > 0)),
  },
  {
    id: 'haul',
    goal: (_s) => t('運ぶ人を決める', 'Choose who carries goods'),
    praise: t('荷車が走り出したよ！', 'The cart is on its way!'),
    intro: {
      pages: [{ text: t('工房の品を、お店まで運ぶ人も要るね。力持ちの[[MCHウォーリアー]]に頼もう！', 'Someone has to carry goods to the shop. Let’s ask the strong [[MCH Warrior]]!'), show: 'crew', hero: 10001 }],
      ok: t('MCHウォーリアーに頼む', 'Ask MCH Warrior'),
      run: (s) => void (s.staff.some((x) => x.task === 'transport') || assign(s, 10001, 'transport')),
    },
    say: () => t('「人事」→「ヒーローの配置」で、[[③ 物流]]に[[MCHウォーリアー]]を置こう！', 'Put [[MCH Warrior]] on [[③ Haul]] under HR → Assign heroes!'),
    hl: 'hr:staff',
    act: [t('配置を開く', 'Open Staff'), 'staff'],
    tips: {
      staff: () => t('③ 物流の光っている四角をタップして、[[MCHウォーリアー]]を選ぼう！', 'Tap the glowing square under ③ Haul and choose [[MCH Warrior]]!'),
    },
    done: (s) => s.staff.some((x) => x.task === 'transport'),
  },
  {
    // 20 秒の見学（字幕が自動で進む・押すと早送り・「とばす」）。main.ts の startTour
    id: 'firstSale',
    focus: 'shop',
    goal: () => t('売れるまでを見る', 'Watch the first sale'),
    say: () => t('エクステが売れるまでを、一緒に見てみよう！', 'Let’s watch an Extension get sold!'),
    done: (s) => !!s.flags.tour,
  },
  {
    // 束 Q（W2A）：発掘の下見（P-6 の気持ち）。時間を止めて 3 マスなぞる → 本番 15 秒（残りは最初の 1 打から減る）
    id: 'digTry',
    goal: () => t('荒れ地を掘ってみる', 'Try digging'),
    praise: t('昔の品だ……！ ノートに書いとくね。', 'Old goods…! I’ll note it down.'),
    intro: {
      pages: [
        { text: t('売れるのを待つあいだに……ちょっと荒れ地をのぞかない？ 昔の品が眠ってるかも！', 'While we wait for sales… shall we peek at the wasteland? Old goods might be sleeping there!'), face: 'sparkle' },
      ],
      ok: t('掘ってみる', 'Let’s dig'),
    },
    say: () => t('光っている[[荒れ地]]をのぞいて、指でなぞって掘ってみよう！', 'Peek at the glowing [[wasteland]] and trace to dig!'),
    act: [t('荒れ地へ', 'To the wasteland'), 'dig'],
    done: (s) => s.flags.digTry === 'done' || !s.dig,
  },
  {
    id: 'month',
    goal: (s) => t(`1 か月目を締める（あと ${monthLeft(s)} 日）`, `Close month one (${monthLeft(s)} days left)`),
    praise: t('1 か月、おつかれさま！', 'Month one, done!'),
    say: () => t('あとは月末まで見守ろう。光っている[[⏩]]で早送りできるよ。', 'Now watch until the month ends. The glowing [[⏩]] speeds things up.'),
    hl: 'speed',
    open: ['logistics', 'hr'],
    done: (s) => s.reports.length > 0,
  },
  {
    id: 'ranking',
    goal: (_s) => t('企業ランキングを見る', 'Check the company ranking'),
    praise: t('ライバルが分かったね！', 'Now you know your rivals!'),
    intro: {
      pages: [{ text: t('1 か月目、おつかれさま！ 目標は、[[エリア 1 位]]を 2 か月続けて[[町を制覇]]すること。', 'Month one, done! The goal: hold [[#1 in the area]] for two months and [[conquer the town]].') }],
      ok: t('ランキングを見る', 'See the ranking'),
    },
    say: () => t('「マーケティング」→「企業ランキング」を見てみよう。', 'Check Marketing → Ranking.'),
    act: [t('ランキングを見る', 'See the ranking'), 'ranking'],
    hl: 'marketing:ranking',
    tips: {
      ranking: () => t('上にいる会社が、いまのライバル。ひとつずつ抜いていこう！', 'The companies above you are your rivals. Pass them one by one!'),
    },
    done: (_s, seen) => seen.has('ranking'),
  },
];

/** 最後の会話（見習い期間のおしまい。P-6）。「あなたの思うままに」で手を離さない：次の一手の行を指して終わる */
export const TUT_END: TutPage[] = [
  { text: t('見習い期間はここまで！ 迷ったら、右上の[[次の一手]]を押してね。', 'That’s the apprentice month! If you’re unsure, tap [[Next move]] at the top right.'), focus: '.isl-nextline' },
  { text: t('[[看板]]の名前を、このランドに轟かせよう！ 光る[[懐中時計]]か [[▶]] で次の月へ。', 'Let’s make our [[sign]] known across this land! The glowing [[pocket watch]] or [[▶]] starts the next month.'), focus: '.isl-next-month' },
];

/**
 * 束 Q（W2A）：2 か月目の「買う人を雇おう」（もとの段 scm・recruit・hire）。素材が減ってきた日に 1 回（p1/nextstep.ts の learnDue）。
 * 会話のあとは、次の一手の行が 研究 → 雇う → 置く を順に指す
 */
export const LEARN_TALK = (): TutPage[] => [
  { text: t('[[素材]]が減ってきたよ。買う人がいないから、このままだと工房が止まっちゃう。', 'Our [[materials]] are running low. With no buyer, the workshop will stop.'), show: 'cycle' },
  { text: t('[[買い付ける人]]を雇えば、素材は毎日届くよ。研究 → 雇う → 置く の順にやろう！', 'Hire a [[buyer]] and materials arrive every day. Research → hire → assign!') },
];

/** 束 Q（W2A）：「買う人を雇おう」の途中の、画面の中の一言（もとの段 recruit・hire の tips） */
export const LEARN_TIPS: Partial<Record<string, (s: P1State) => string>> = {
  skills: (s) => (s.skills.includes('hire') ? t('研究できた！ 右上の [[✕]] で戻ると、次は雇う人を選ぶよ。', 'Researched! Close with [[✕]] and pick someone to hire next.') : t('光っている[[人材の募集]]の「研究する 30 RP」を押そう！', 'Press Research 30 RP on the glowing [[Recruiting]] panel!')),
  hire: () => t('光っているのが、候補のなかで[[調達]]がいちばん得意なヒーロー。「雇う」を押そう！', 'The glowing card is the best [[buyer]] among the candidates. Tap Hire!'),
  staff: () => t('① 調達の光っている四角をタップして、雇ったヒーローを選ぼう！', 'Tap the glowing square under ① Buy and choose your new hero!'),
};

/**
 * 段の並びを変えたら上げる。セーブの段の番号が古い並びのものなら、条件を見て今いるべき段に置き直す
 * （古い番号のままだと、まだ工房で何も作っていないのに「素材」の段になる、などが起きる）。
 */
export const TUT_VERSION = 5;

/** いまの段で、地図で指さす建物（中を開いてほしいとき） */
export const pointOf = (st: TutStep | undefined): 'workshop' | 'shop' | null => (st?.id === 'craft' ? 'workshop' : st?.id === 'sell' ? 'shop' : null);

export function tutFix(s: P1State) {
  if (typeof s.tut !== 'number' || s.tut >= TUT_DONE || s.tutV === TUT_VERSION) {
    s.tutV = TUT_VERSION;
    return;
  }
  // 束 Q（W2A・版 5）：1 か月目を締めたあとの古いセーブは、発掘の下見を済んだことにする（2 か月目の役所の手紙で発掘に出会う）
  if ((s.tutV ?? 0) < 5 && s.reports.length > 0) s.flags.digTry ??= 'done';
  let k = 0;
  while (k < TUT.length && TUT[k].done(s, new Set())) k++;
  s.tut = k;
  s.tutV = TUT_VERSION;
}

/** 以前のセーブ（チュートリアルが無かったころ）：工房があれば案内は済み */
export function tutOf(s: P1State): number {
  if (typeof s.tut === 'number') return s.tut;
  return s.buildings.some((b) => b.owner === 'me' && b.id === 'workshop') ? TUT_DONE : 0;
}
