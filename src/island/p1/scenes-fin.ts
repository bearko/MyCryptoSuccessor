/**
 * 束 Q（W4D）：終章「Successor」とエンディングの文（findings/R8_story.md 8 章・9 章）。
 * 会話の場面（F1・F2・F5・F7）の枚と、専用の画面（F3 白紙の提案書・F4 逆向きのハンコ・F6 分ける・F8 題・E1〜E4）に出す決まった文を、ここに集める。
 * 偉人の行（その人の声）は p1/finalelines.ts。流れの決まりは p1/finale.ts。
 * - マインちゃんは「あなた」。「社長」と呼ぶのは F7 の最後の 1 行が初めて（tests/island-finale.test.ts が見張る）。
 * - 1 枚 60 字まで・文は 2 つまで。会社にいない偉人の名前は出さない（ここには偉人の名前を書かない）。
 * - 起動の束の物を値で読まない（scenes.ts と同じ束。cast.ts の写しだけ）。
 * あゆみの見出し（FIN）：見たあとは研究ノートの「あゆみ」から見直せる（本体の playScene が、id が fin で始まる場面を終章の短い版へ回す）。
 */
import { t } from '../../i18n';
import type { StoryPage, StoryScene } from './story';
import { WARRIOR, mine, officer } from './scenes/cast';

/** 都の長（ジョージ・ワシントンの影＝レプリカ）の絵 */
export const CHIEF_IMG = 15004;
/** 都の長 */
export const capital = (text: string, o: Partial<StoryPage> = {}): StoryPage => ({ who: CHIEF_IMG, role: t('都の長', 'Head of the capital'), text, ...o });

/** 会話の枚を作るときに本体の側から渡す物（上の絵・話す人・店の名前） */
export interface FinTalkCtx {
  store: string;
  /** F1：お題の絵 4 つ */
  topics?: () => HTMLElement;
  /** F5：空いた席（k：何枚目か。都の長の影がうすれ、最後の枚で看板が掛かる） */
  seat?: (k: number) => HTMLElement;
  /** F7：石板に写す研究ノート */
  tablet?: () => HTMLElement;
  /** F5：託す 3 人の行（話す人と文。偉人の声は finalelines.ts） */
  entrust: { who: number; role: string; text: string }[];
}

// ---------------------------------------------------------------- 会話の場面

/** F1 最後の発表（5 枚。話す人が替わる。上にお題の絵） */
export const f1Pages = (c: FinTalkCtx): StoryPage[] => [
  mine(t('発表します。世界が 9 つに分かれたわけ。——[[Lime]]が、栄えすぎたからです。', 'Here is my report. Why the world split into nine: because [[Lime]] prospered too much.'), 'sparkle', { el: c.topics, stop: true }),
  mine(t('そして『4 つしか無い』は、まちがいでした。5 つは霧の向こうで、灯を待っています。', 'And “only four exist” was wrong. Five more wait beyond the mist, watching for a light.'), 'talk', { el: c.topics }),
  capital(t('よく調べましたね。では最後に、この都になぜ王がいないと思いますか。', 'You studied well. One last question: why do you think this capital has no king?')),
  capital(t('栄えをひとりで持つと、大地が鳴るからです。だから、いちばん高い席は空けてあります。', 'Because when one holds all the prosperity, the land groans. So the highest seat is kept empty.'), { stop: true }),
  mine(t('……ひとりで持つと、鳴る。じゃあ、いまの私たちは——', '…Hold it alone, and it groans. Then what about us, right now—'), 'face'),
];
/** F2 鳴る大地（3 枚。画面は揺れの専用の場面の上） */
export const f2Pages = (): StoryPage[] => [
  mine(t('……揺れてる。どこにも進出してないのに。', '…It’s shaking. And we haven’t expanded anywhere.'), 'face'),
  capital(t('あなたの会社が、この国でいちばん重くなった。それだけのことです。', 'Your company has become the heaviest thing in this land. That is all.')),
  mine(t('提案書！ みんな、提案書を出して！ いつもみたいに！', 'Proposals! Everyone, bring your proposals! Like always!'), 'up', { stop: true }),
];
/** F5 託す（6 枚：都の長 → 偉人 3 人 → 都の長が席を譲る → 看板が掛かる。上に空いた席） */
export function f5Pages(c: FinTalkCtx): StoryPage[] {
  const seat = (k: number) => (c.seat ? () => c.seat!(k) : undefined);
  return [
    capital(t('約束は守るためにある。あなたは、この国の約束を守りました。', 'Promises exist to be kept. You kept this land’s promise.'), { el: seat(0) }),
    ...c.entrust.slice(0, 3).map((x, i): StoryPage => ({ who: x.who, role: x.role, text: x.text, el: seat(1 + i) })),
    capital(t(`役目を果たしたら、席は次に譲る。この席は今日から、[[${c.store}]]の看板のものです。`, `When your duty is done, you yield your seat. From today, this seat belongs to the sign of [[${c.store}]].`), { el: seat(4), stop: true }),
    mine(t('看板、掛かったね。……似合ってるよ。', 'The sign is up. …It suits this place.'), 'smile', { el: seat(5) }),
  ];
}
/** F7 ノートを置く（3 枚。最後の 1 行で、マインちゃんがはじめて「社長」と呼ぶ） */
export const f7Pages = (c: Partial<FinTalkCtx>): StoryPage[] => [
  mine(t('掘れば分かるって、ずっと思ってた。でも分かったことは、書いて渡さなきゃ、だね。', 'I always thought digging would tell me everything. But what you learn, you have to write down and pass on.'), 'talk', { el: c.tablet }),
  mine(t('ノートは石板に写して、置いていくよ。いつか誰かが、もう一度ここから始められるように。', 'I’ll copy my notebook onto a tablet and leave it here. So someone, someday, can begin again from here.'), 'smile', { el: c.tablet }),
  mine(t('行こう。——社長。', 'Let’s go. —Boss.'), 'smile', { el: c.tablet, stop: true }),
];
/** 会話のキー（最後の枚） */
export const finOk = {
  f1: () => t('つづける', 'Continue'),
  f2: () => t('提案書を開く', 'Open the proposal'),
  f5: () => t('席を見る', 'Look at the seat'),
  f7: () => t('つづける', 'Continue'),
};

// ---------------------------------------------------------------- F3 白紙の提案書

export const F3 = {
  head: () => t('提案書', 'Proposal'),
  by: (store: string) => t(`提案者　社長（${store}）`, `Proposed by: the Chief (${store})`),
  blank: () => t('（白紙）', '(blank)'),
  hint: () => t('受け継いだ教えから 3 枚を選んで、机に出そう', 'Choose 3 lessons you inherited and lay them on the desk'),
  hintBack: () => t('置いた札を押すと、手札にもどせます', 'Tap a placed card to take it back'),
  ok: () => t('この 3 枚で出す', 'Submit these 3'),
  title: () => t('Lime を、分けて続ける提案', 'A proposal to share Lime, and keep it going'),
  /** 題の下の行（何枚目・教えの名前） */
  row: (k: number, name: string) => t(`${['一', '二', '三'][k] ?? k + 1}、${name}`, `${k + 1}. ${name}`),
  hand: () => t('受け継いだ教え', 'Lessons you inherited'),
  /** 手札の札の「だれから」（会社にいない偉人は名前を出さない） */
  fromGone: () => t('前の仲間から', 'From a former colleague'),
  fromTown: (town: string) => t(`${town}の石板`, `${town} tablet`),
  fromCrew: () => t('見習いの流儀', 'An apprentice’s way'),
  /** 代わりに言う行（教えの主が会社にいない・町の教え） */
  mineGone: () => t('前にいた仲間の教えだね。……ちゃんと、ここに残ってる。', 'A lesson from someone who used to be with us. …It’s still here.'),
  mineTown: (town: string) => t(`${town}の石板の教えだよ。町の人が書き残してくれたの。`, `A lesson from the ${town} tablet. The townsfolk wrote it down for us.`),
  chiefGone: () => t('去った者の流儀も、書き残せば続きます。', 'Even the ways of those who left live on, if written down.'),
  chiefTown: () => t('町の昔が書き残した知恵です。あなたが読み、拾い上げた。', 'Wisdom the old towns wrote down. You read it, and picked it up.'),
  /** 3 枚そろった */
  full: () => t('揺れが、しずまっていく……。題が組み上がった。', 'The shaking is settling… The title has come together.'),
};

// ---------------------------------------------------------------- F4 逆向きのハンコ

export const F4 = {
  open: () => t('まず皆の話を聞こう。——この提案に、異のある者は。', 'First, let us hear everyone. —Does anyone object to this proposal?'),
  none: () => t('異議なし。承認の印を。', 'No objections. Seal of approval.'),
  more: (n: number) => t(`ほか ${n} 名も、判を押した`, `…and ${n} more pressed their seals`),
  mine: () => t('……私も、押していい？ 研究ノートの印しか、持ってないけど。', '…Can I press one too? All I have is my research-notebook stamp.'),
  mineSeal: () => t('ノート', 'Notes'),
  done: () => t('承認', 'Approved'),
  hint: () => t('押すと、次の人へ', 'Tap for the next person'),
  next: () => t('つづける', 'Continue'),
};

// ---------------------------------------------------------------- F6 分ける

export const F6 = {
  title: () => t('分け合いの帳面　最後の 1 冊', 'The Ledger of Sharing — the Final Volume'),
  open: () => t('最後の 1 冊にござる。こたびは、徴収ではありませぬ。', 'This is the final volume. This time, it is no levy.'),
  art1: (store: string) => t(`第 1 条　[[${store}]]は、Lime の町々の店を、町に預ける。`, `Art. 1  [[${store}]] entrusts its shops in the towns of Lime to the towns.`),
  art2: () => t('第 2 条　預け先の筆頭は、見習いの 3 人とする。', 'Art. 2  First among those entrusted are the three apprentices.'),
  art3: () => t('第 3 条　帳面は閉じず、次の者へ渡す。', 'Art. 3  This ledger is not closed, but handed to whoever comes next.'),
  heirs: () => t('預け先', 'Entrusted to'),
  signer: () => t('預ける者', 'Entrusted by'),
  seal: () => t('印', 'Seal'),
  crew: () => t('預かった看板、3 人でぴかぴかにしとくっす！', 'We’ll keep the sign you left us shining, all three of us!'),
  done: () => t('帳尻、きっちり合いました。……長いお勤め、ご苦労にござった。', 'The accounts balance exactly. …A long service — well done.'),
  clear: () => t('揺れが止まり、都の霧が晴れた。', 'The shaking stopped. The mist over the capital cleared.'),
  /** 遊び手の物は何も失わない（物語の上の出来事） */
  keep: () => t('資金・店・人は、そのまま。このあとも続けて遊べます。', 'Your funds, shops and people stay as they are. You can keep playing afterward.'),
  sign: () => t('サインする', 'Sign'),
  next: () => t('つづける', 'Continue'),
};
/** F6 の話す人（ページの形。画面の中の吹き出しに使う） */
export const f6Voice = {
  officer: (text: string) => officer(text),
  crew: (text: string): StoryPage => ({ who: WARRIOR, role: t('見習い', 'Apprentice'), text }),
};

// ---------------------------------------------------------------- F8 題・エンディング

export const F8 = {
  name: () => 'My Crypto Successor',
  sub: () => t('受け継いだのは、あなた。', 'The one who inherits: you.'),
  skip: () => t('押すと、とばせます', 'Tap to skip'),
};
export const ENDING = {
  /** E1 */
  ayumi: () => t('あゆみ', 'Your journey'),
  row: (y: number, m: number) => t(`${y} 年目 ${m} 月に制覇`, `Conquered in year ${y}, month ${m}`),
  rowNone: () => t('制覇', 'Conquered'),
  heir: (name: string) => t(`預けた相手：${name}`, `Entrusted to ${name}`),
  credits: () => t('クレジット', 'Credits'),
  thanks: () => t('遊んでくれて、ありがとう。', 'Thank you for playing.'),
  /** E2 その後（5 枚・1 枚 1 行） */
  after: (first: string) => [
    t(`${first}では、見習いの 3 人が看板を磨いている。`, `In ${first}, the three apprentices are polishing the sign.`),
    t('復興局の役人は、帳面を静かに閉じた。帳尻は、合っている。', 'The officer of the Recovery Office quietly closed the ledger. The accounts balance.'),
    t('町の長の影たちは、家の前で見送っている。これからも、見守るために。', 'The shadows of the town heads watch from their doorways. They will keep watching over us.'),
    t('太陽の塔の上。霧の向こうで、返事の光が 5 つ。', 'Atop the Tower of the Sun. Beyond the mist, five lights answer.'),
    t('港。マインちゃんは、ノートの新しい 1 冊を抱えて船へ。', 'The harbor. Mine-chan boards the ship, hugging a brand-new notebook.'),
  ],
  afterHead: () => t('その後', 'Afterward'),
  /** E3 記録の 1 枚 */
  card: () => t('記録', 'Record'),
  store: () => t('店の名前', 'Store'),
  time: () => t('かかった年月', 'Time taken'),
  timeV: (y: number, m: number) => (y > 0 ? t(`${y} 年 ${m} か月`, `${y} yr ${m} mo`) : t(`${m} か月`, `${m} mo`)),
  towns: () => t('制覇した町', 'Towns conquered'),
  lessons: () => t('受け継いだ教え', 'Lessons inherited'),
  tablets: () => t('石板', 'Tablets'),
  heroes: () => t('いっしょに働いた偉人', 'Great figures who worked with you'),
  top: () => t('いちばん長く働いた 3 人', 'Longest at your side'),
  unit: (n: number) => t(`${n} 人`, `${n}`),
  cleared: () => t('Lime 復興　完了', 'Lime restored'),
  /** E4 次の国の予告 */
  world: () => t('世界地図', 'World map'),
  worldLine: () => t('霧の向こうに、灯が 5 つ。', 'Beyond the mist, five lights.'),
  next: () => t('次の国：準備中', 'Next land: in preparation'),
  back: () => t('Lime にもどる', 'Back to Lime'),
  go: () => t('つぎへ', 'Next'),
  skip: () => t('とばす', 'Skip'),
};
/** 場面をとばすキー（専用の画面の右上） */
export const finSkip = () => t('場面をとばす', 'Skip scene');

// ---------------------------------------------------------------- あゆみの見出し（見直す口）

const never = () => false;
/**
 * あゆみに出す 2 行：終章（短い版：F2 と F6 を省く）とエンディング。ふだんの遊びでは出さない（dev。始めるのは都の制覇のあとの startFinale）。
 * 見た記録は finaleui.ts が付ける。枚（pages）は本体が終章へ回せなかったときの控え（F7 の 3 枚）
 */
export const FIN: StoryScene[] = [
  { id: 'fin', chapter: 6, dev: true, title: () => t('Successor', 'Successor'), on: { k: 'fn', test: never }, pages: () => f7Pages({}) },
  { id: 'fin-end', chapter: 6, dev: true, title: () => t('エンディング', 'Ending'), on: { k: 'fn', test: never }, pages: () => f7Pages({}) },
];
