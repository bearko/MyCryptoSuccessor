/**
 * 束 Q（W4D）：終章で偉人が言う行（DOM なし・テストつき：tests/island-finale.test.ts）。
 * - 場面：open（F3 白紙の提案書が開いたとき。いちばん長く働いた人）・f3（自分の教えが机に置かれた）・f4（ハンコ）・f5（託す）。
 * - よく出る 30 人（最初に雇える Common 8・Legendary 21・ナイチンゲール）は、その人だけの行を手で書いた（名前を隠しても誰か分かるように）。
 * - ほかの人は、語尾の型 8 つ × 場面の型を、その人の一人称・社長の呼び方（voice.json。summary.ts の addressOf）で仕上げる。
 *   f4 は、その人の承認のセリフ（voice.json の approved）に「押す側」のひと言を足す。
 * - 見習いの 3 人（教えが足りないときの補い）は、それぞれの口調で。
 * 偉人の決まったセリフは 40 字まで（finale.ts の LINE_MAX）・型に名前を入れた行も 1 枚 60 字まで。英語も人ごと（型の人は場面ごとの文）。
 * 起動の束に入れない（p1/finaleui.ts が、終章を始めるときに読む）。
 */
import { isEn, t } from '../../i18n';
import type { Register } from './voice';

/**
 * その人の声（本体の側で summary.ts の registerOf・addressOf と voice.ts の lineOf・baseId から作って渡す。
 * この束が起動の束のモジュールを値で読むと、起動の束が割れるため）
 */
export interface FinVoice {
  /** 同じ人物のレプリカもひとりの人（手で書いた行の鍵） */
  base: number;
  reg: Register;
  fp: string;
  to: string;
  /** 承認のセリフ（voice.json の approved。無ければ null） */
  approved: string | null;
}

export type FinScene = 'open' | 'f3' | 'f4' | 'f5';
type Lines = Partial<Record<FinScene, () => string>>;

/** 手で書いた行（ヒーローの id → 場面 → 文）。open は一部の人だけ（無ければ型） */
export const HAND_LINES: Record<number, Lines> = {
  // ---- 最初に雇える Common
  1001: {
    f3: () => t('観察すれば分かることです。それはもう、社長の推理ですよ。', 'Elementary. That deduction is yours now, Chief.'),
    f4: () => t('結構。手がかりは揃いました。私も判を押しましょう。', 'Very well. The clues are all in. I’ll add my seal.'),
    f5: () => t('これからは、私が社長の書いたものを読み解く番です。', 'From now on, I’m the one who reads what you write.'),
  },
  1002: {
    f3: () => t('この城の守り方、もう殿のものにござりまする。', 'How to hold this castle — it is yours now, my lord.'),
    f4: () => t('ありがたき幸せ。わたくしの印、しかと押しまする。', 'An honor. I press my seal with all my heart.'),
    f5: () => t('城は殿が守りなされませ。わたくしは、その背を守りまする。', 'You guard the castle now, my lord. I will guard your back.'),
  },
  1003: {
    f3: () => t('数ではない、気迫だ。その気迫、確かに社長に渡した。', 'Not numbers — spirit. That spirit is yours now.'),
    f4: () => t('承知。それがしの判、迷いなく押す。', 'Understood. I seal it without a doubt.'),
    f5: () => t('先陣は社長が切れ。それがしは、その後ろを固める。', 'You lead the charge now. I’ll hold the line behind you.'),
  },
  1004: {
    f3: () => t('足跡を読む目、もう社長に備わっていますね。', 'The eye for reading tracks — you have it now.'),
    f4: () => t('ありがとう。群れの長は、もう社長です。押しますね。', 'Thank you. You lead the pack now. Here’s my seal.'),
    f5: () => t('これからは、社長の残す足跡を私が記録しましょう。', 'From now on, I’ll record the tracks you leave.'),
  },
  1005: {
    f3: () => t('一歩ずつ、正確に。社長はもう、ご自分の足で測れます。', 'Step by step, precisely. You can measure on your own now.'),
    f4: () => t('測り終えました。誤差なし、判を押します。', 'Measured. No error. I’ll seal it.'),
    f5: () => t('地図の続きは、社長が描いてください。私は歩いて確かめます。', 'Draw the rest of the map yourself. I’ll walk it to check.'),
  },
  1006: {
    f3: () => t('調和の数は、もう社長の内で鳴っている。', 'The numbers of harmony now ring within you.'),
    f4: () => t('よろしい。調和は保たれた。わたしも印を押そう。', 'Good. Harmony is kept. I add my seal.'),
    f5: () => t('これより、わたしは社長の定めた決まりに従おう。', 'From now on, I shall follow the rules you set.'),
  },
  1007: {
    f3: () => t('休むことも仕事のうち。社長様、もうお分かりですね。', 'Rest is part of the work. You understand that now.'),
    f4: () => t('心を込めて、押させていただきます。', 'With all my heart, I add my seal.'),
    f5: () => t('これからは社長様が皆を診る番です。私はお傍で支えます。', 'Now you look after everyone. I’ll support you close by.'),
  },
  1008: {
    f3: () => t('まだ倒れちゃいねえ。その根性、ボスのもんだ！', 'Still standing! That grit belongs to you, boss!'),
    f4: () => t('よっしゃ！ ゴングの代わりに一発押すぜ！', 'Alright! Instead of the bell, here’s my seal!'),
    f5: () => t('次のリングはボスが立て。俺はセコンドについてやる！', 'You step into the next ring, boss. I’ll be in your corner!'),
  },
  // ---- Epic（物語の見本の 3 人の 1 人）
  4002: {
    open: () => t('今日は出しません。記録を書くのは、社長の番です。', 'No proposal from me today. It is your turn to write the record.'),
    f3: () => t('数字は、もうご自分で読めますね。……安心しました。', 'You can read the numbers yourself now. …I’m relieved.'),
    f4: () => t('承認します。記録は同じ書式で残しますね。次の方のために。', 'Approved. I’ll keep the record in the same format — for whoever comes next.'),
    f5: () => t('現場は社長が見る番です。私は記録を整えて待っています。', 'It’s your turn to walk the wards. I’ll keep the records ready.'),
  },
  // ---- Legendary
  5001: {
    open: () => t('出さぬ。結論から申せ、と余は言うてきた。今日は、社長が申す番よ。', 'No. I always said, “Give me the conclusion.” Today, you give it.'),
    f3: () => t('余の流儀か。……いや、もう社長のものであったな。', 'My way, is it? …No. It is yours now.'),
    f4: () => t('無い。……で、あるか。余が判を押す側に回るとはな。', 'None. …So be it. To think I’d be the one stamping.'),
    f5: () => t('聞け。余らは去らぬ。ただ、これよりは社長の書いたものを、余らが読む。', 'Hear me. We are not leaving. From now on, we read what you write.'),
  },
  5002: {
    f3: () => t('速さこそ力だ！ もう社長は余より速く決めるぞ！', 'Speed is power! You decide faster than I do now!'),
    f4: () => t('よし、明日の朝には全軍に知らせる！ 判を押す！', 'Right — the whole army hears by morning! Sealed!'),
    f5: () => t('次の戦の地図は社長が描け！ 余は、それを読んで走る！', 'You draw the next campaign map! I’ll read it and run!'),
  },
  5003: {
    f3: () => t('兵糧が先、か。わしの心得、もはや社長の物よ。', 'Supplies first, eh. My creed is yours now.'),
    f4: () => t('よかろう。乱れを治めた者には、判を押さねばな。', 'Very well. One who calmed the chaos deserves my seal.'),
    f5: () => t('才ある者は出自を問わぬ。次は社長が人を見る番よ。', 'Talent knows no birth. Now you judge people yourself.'),
  },
  5004: {
    f3: () => t('約束は守るためにある。社長はもう、それを知っています。', 'Promises are meant to be kept. You know that now.'),
    f4: () => t('まず皆の話を聞きました。異はありません。押します。', 'I’ve heard everyone out. No objection. Sealed.'),
    f5: () => t('役目を果たしました。私の席も、社長に譲りましょう。', 'My duty is done. I’ll yield my seat to you, too.'),
  },
  5005: {
    f3: () => t('まだ完成ではないよ。だから、社長が描き足すんだ。', 'It isn’t finished yet. That’s why you’ll keep drawing.'),
    f4: () => t('ありがたい。この図面に、私の印を添えよう。', 'Wonderful. Let me add my mark to this drawing.'),
    f5: () => t('次の図面は社長が引くといい。私は余白に描きとめるよ。', 'Draw the next plan yourself. I’ll sketch in the margins.'),
  },
  5006: {
    f3: () => t('円卓に上も下もない。社長も、もう円卓の一人だ。', 'The round table has no head. You sit at it now.'),
    f4: () => t('ありがとう、友よ。剣に代えて、判を押そう。', 'Thank you, friend. In place of my sword, my seal.'),
    f5: () => t('これよりは社長が円卓をまとめる番だ。私は席につこう。', 'Now you hold the table together. I’ll take my seat.'),
  },
  5007: {
    f3: () => t('旗は、もう社長が持てます。大丈夫、きっとやれます。', 'You can carry the banner now. It’s all right — you can do it.'),
    f4: () => t('はい！ わたしの印、まっすぐ押します！', 'Yes! I’ll press my seal straight and true!'),
    f5: () => t('さあ、前へ！ これからは社長が旗を掲げる番です。', 'Forward! Now it’s your turn to raise the banner.'),
  },
  5008: {
    open: () => t('出さんぜよ。今日は社長の番じゃ。わしらは、聞く側じゃき。', 'Not me. Today’s your turn. We’re the ones listening.'),
    f3: () => t('わしが結んだ手を、こんどは社長が結ぶがよ。', 'The hands I joined — now you join them.'),
    f4: () => t('ええ提案じゃ、押すぜよ。この国を洗濯し直したがは、社長じゃき。', 'A fine proposal. Sealed. You’re the one who washed this land clean.'),
    f5: () => t('次の海が見えちゅう。霧の向こうで、灯が 5 つ、待ちゆうがよ。', 'I can see the next sea. Past the mist, five lights are waiting.'),
  },
  5009: {
    f3: () => t('人こそ宝です。社長はもう、それを分かっておられる。', 'People are the treasure. You understand that now.'),
    f4: () => t('ありがとうございます。皆と同じく、私も押します。', 'Thank you. Like everyone, I add my seal.'),
    f5: () => t('今度は社長が、頭を下げて良い人を迎える番です。', 'Now it’s your turn to bow and welcome good people.'),
  },
  5010: {
    f3: () => t('もっと単純に考える。社長はもう、それができるね。', 'Think simpler. You can do that now.'),
    f4: () => t('ありがとう。計算は合っている。押そう。', 'Thank you. The math checks out. Sealed.'),
    f5: () => t('次の思考実験は社長がするといい。私は横で面白がるよ。', 'Run the next thought experiment yourself. I’ll enjoy watching.'),
  },
  5011: {
    f3: () => t('……そう見えた。社長どのは、もう争いを鎮められる。', '…So I foresaw. You can calm the quarrels now.'),
    f4: () => t('……よい。わらわも印を押そう。', '…Good. I too shall press my seal.'),
    f5: () => t('これよりは、社長どのの言葉を、わらわが皆に伝えさせよう。', 'From now on, it is your words I will have carried to all.'),
  },
  5012: {
    f3: () => t('同じ型を少しずつ変える。社長の手にも、もう馴染みましたな。', 'Vary one form a little at a time. It’s in your hands now.'),
    f4: () => t('承知しました。期日どおり、判を押します。', 'Understood. Sealed, right on schedule.'),
    f5: () => t('次の楽譜は社長が書いてください。私は弾き手に回ります。', 'Write the next score yourself. I’ll be the one who plays it.'),
  },
  5013: {
    f3: () => t('知らせは早馬で。社長はもう、速く決められる。', 'Send word by fast horse. You decide fast now.'),
    f4: () => t('よし、押す！ 早馬で皆に知らせろ。', 'Good — sealed! Send riders to tell everyone.'),
    f5: () => t('次は社長が十人を率いろ。俺は、その早馬になる。', 'Now you lead the ten. I’ll be your fast rider.'),
  },
  5014: {
    f3: () => t('学ぶのに遅すぎることはない。社長はよく学んだ。', 'It’s never too late to learn. You learned well.'),
    f4: () => t('よろしい。勅令に代えて、余の判を押す。', 'Very well. In place of a decree, my seal.'),
    f5: () => t('これより文書を書くのは社長だ。余はそれを配って回ろう。', 'From now on, you write the documents. I’ll hand them out.'),
  },
  5015: {
    f3: () => t('大きな絵から申し上げてきました。もう社長が描けます。', 'I always began with the big picture. Now you can draw it.'),
    f4: () => t('ありがとうございます。この身を尽くして、押します。', 'Thank you. With all I have, I add my seal.'),
    f5: () => t('次の策は社長が立ててください。私は、その綻びを繕います。', 'Make the next plan yourself. I’ll mend whatever frays.'),
  },
  5016: {
    f3: () => t('相手の言葉で話せば、扉は開く。もう社長の得意技ね。', 'Speak their language and doors open. That’s your gift now.'),
    f4: () => t('当然の結果ね。わたくしも、喜んで押すわ。', 'Naturally. I’ll seal it with pleasure.'),
    f5: () => t('次の交渉の席には、社長が座りなさい。わたくしは隣よ。', 'Take the seat at the next negotiation. I’ll be right beside you.'),
  },
  5017: {
    f3: () => t('もっと遠くへ。社長はもう、自分で地平を広げられる。', 'Further on. You can push the horizon yourself now.'),
    f4: () => t('ありがとう！ 僕も押すよ、友として！', 'Thank you! I’ll seal it too — as your friend!'),
    f5: () => t('次の遠征は社長が先頭だ。僕は、ついていくよ。', 'You lead the next expedition. I’ll follow.'),
  },
  5018: {
    f3: () => t('基準を一つにせよ。その術、今は社長のものだ。', 'Unify the standard. That art is yours now.'),
    f4: () => t('よし。朕の印を押す。例外は認めぬ、承認だ。', 'Good. My seal. No exceptions — approved.'),
    f5: () => t('千年続く仕組みは、社長が作れ。朕は見届ける。', 'You build the system that lasts a thousand years. I’ll watch.'),
  },
  5019: {
    f3: () => t('今こそ機です。社長は、もう機を見逃しませぬ。', 'Now is the moment. You no longer miss your moment.'),
    f4: () => t('承知！ それがしの判、ただちに押しまする。', 'Understood! I seal it at once.'),
    f5: () => t('兄上……いえ、社長。次の道は、社長が拓かれませ。', 'Brother… no — Chief. You open the next road.'),
  },
  5020: {
    f3: () => t('古きを直し、新しく輝かせる。社長はそれを成した。', 'Mend the old and make it shine anew. You’ve done it.'),
    f4: () => t('感謝する。余はまだ学ぶ身だが、判を押そう。', 'I’m grateful. I am still learning, but I’ll seal it.'),
    f5: () => t('これよりは社長の書いたものを、余は学ぶとしよう。', 'From now on, I’ll learn from what you write.'),
  },
  5021: {
    f3: () => t('星の巡りによれば、この流儀は社長殿のものです。', 'By the turning stars, this way is yours now.'),
    f4: () => t('承りました。今日は吉日、判を押します。', 'Received. Today is an auspicious day — sealed.'),
    f5: () => t('次の日取りは社長殿が選びなされ。私は星を見ております。', 'Choose the next date yourself. I’ll keep watching the stars.'),
  },
  // ---- 見習いの 3 人（教えが足りないときの補い・ハンコと託すの穴埋め）
  10001: {
    f3: () => t('それ、オレの流儀っす！ 社長が持っててほしいっす！', 'That’s my way! I want you to keep it, Chief!'),
    f4: () => t('押すっす！ ぜんぶ見てたっす！', 'Sealing it! I saw it all!'),
    f5: () => t('社長の書いたこと、まず手で覚えるっす！', 'Whatever you write, I’ll learn it with my hands first!'),
  },
  10002: {
    f3: () => t('段取りが八分。社長なら、もう大丈夫と存じます。', 'Preparation is most of it. You’ll be fine now, I believe.'),
    f4: () => t('謹んで、押させていただきたく存じます。', 'With respect, I would like to add my seal.'),
    f5: () => t('段取りは、わたくしどもで整えておくと存じます。', 'We will have everything prepared for you, I believe.'),
  },
  10003: {
    f3: () => t('手が覚えてるんだよなあ。社長の手も、きっと。', 'Hands remember. Yours will too, I bet.'),
    f4: () => t('ぼくの印も、押していいのかなあ。……押すよ。', 'Is it okay if I seal it too? …Here goes.'),
    f5: () => t('看板の字、ぼくが彫り直しておくんだなあ。', 'I’ll carve the letters on the sign fresh again.'),
  },
};

/** 型の行（日本語）：{fp} 一人称・{to} 社長の呼び方・{name} 教えの名前 */
const TPL: Record<Register, Record<'open' | 'f3' | 'f4s' | 'f5', string>> = {
  polite: { open: '提案書は出しません。今日は、{to}が申す番です。', f3: '『{name}』ですね。{fp}の流儀は、もう{to}のものです。', f4s: '——{fp}が押す側とは。', f5: 'これからは{to}の書いたものを、{fp}たちが読みます。' }, // i18n-ja（型の行。英語は EN）
  genki: { open: '出さないよ！ 今日は{to}が出す番だ！', f3: '『{name}』だ！ {fp}の流儀、もう{to}のものだね！', f4s: '——{fp}が押す側だ！', f5: 'これからは{to}が書く番だ！ {fp}たちが読むよ！' }, // i18n-ja（型の行。英語は EN）
  assert: { open: '出さぬ。今日は、{to}が申す番よ。', f3: '『{name}』か。{fp}の流儀——いや、もう{to}のものであったな。', f4s: '——{fp}が押す側とはな。', f5: 'これよりは{to}の書いたものを、{fp}らが読む。' }, // i18n-ja（型の行。英語は EN）
  tosa: { open: '出さんぜよ。今日は{to}が言う番じゃき。', f3: '『{name}』じゃ。{fp}の流儀は、もう{to}のもんじゃき。', f4s: '——{fp}が押す側とはのう。', f5: 'これからは{to}が書く番じゃき。{fp}らは読むがよ。' }, // i18n-ja（型の行。英語は EN）
  archaic: { open: '出しませぬ。本日は{to}が申される番にござる。', f3: '『{name}』にござるか。{fp}の流儀、もはや{to}の物にござる。', f4s: '——{fp}が押す側とは。', f5: 'これよりは{to}が書かれる番。{fp}らが拝読いたす。' }, // i18n-ja（型の行。英語は EN）
  gentle: { open: '今日は出さないよ。{to}が書く番だからね。', f3: '『{name}』だね。{fp}の流儀は、もう{to}のものだよ。', f4s: '——{fp}が押す側だね。', f5: 'これからは{to}が書く番だね。{fp}たちは読む側だよ。' }, // i18n-ja（型の行。英語は EN）
  terse: { open: '出さない。今日は{to}の番だ。', f3: '『{name}』か。もう{to}のものだ。', f4s: '——押す。', f5: '次は{to}が書け。{fp}らが読む。' }, // i18n-ja（型の行。英語は EN）
  rough: { open: '出さねえよ。今日は{to}の番だぜ！', f3: '『{name}』か！ もう{to}のもんだぜ！', f4s: '——押してやらあ！', f5: '次は{to}が書く番だ！ {fp}らが読んでやるぜ！' }, // i18n-ja（型の行。英語は EN）
};
/** 承認のセリフが無い人の f4（語尾の型ごと） */
const F4_PLAIN: Record<Register, string> = {
  polite: '承認します。{fp}も判を押します。', // i18n-ja（型の行。英語は EN）
  genki: '承認だ！ {fp}も押すよ！', // i18n-ja（型の行。英語は EN）
  assert: '承認する。{fp}の判を押す。', // i18n-ja（型の行。英語は EN）
  tosa: '承認じゃ。{fp}も押すぜよ。', // i18n-ja（型の行。英語は EN）
  archaic: '承認いたす。{fp}も判を押しまする。', // i18n-ja（型の行。英語は EN）
  gentle: '承認するよ。{fp}も押すね。', // i18n-ja（型の行。英語は EN）
  terse: '承認。押す。', // i18n-ja（型の行。英語は EN）
  rough: '承認だ！ 押すぜ！', // i18n-ja（型の行。英語は EN）
};
/** 英語の型の行（声が無いので場面ごと） */
const EN: Record<FinScene, string> = {
  open: 'No proposal from me. Today, you speak.',
  f3: '“{name}.” My way — no, it is yours now.',
  f4: 'Approved. To think I’d be the one stamping.',
  f5: 'From now on, you write — and we read.',
};

/** 英語の f4 で、承認のセリフのあとに足すひと言 */
const EN_F4S = 'To think I’d be the one stamping.';

/** [[ ]] を除いた字数 */
export const flen = (x: string) => [...x.replace(/\[\[|\]\]/g, '')].length;
const fill = (x: string, v: Record<string, string>) => x.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');

/** 手で書いた行があるか（30 人＋見習い。base：同じ人物のレプリカも同じ人） */
export const handWritten = (base: number) => !!HAND_LINES[base];

/**
 * 偉人の行。voice：その人の声・o.name：教えの名前（f3 の型の行に入れる）。
 * 手で書いた行 → 型（その人の語尾の型・一人称・呼び方）の順
 */
export function finLine(voice: FinVoice, scene: FinScene, o: { name?: string } = {}): string {
  const own = HAND_LINES[voice.base]?.[scene];
  if (own) return own();
  const name = o.name ?? '';
  if (isEn) {
    // 英語の声（voice_en.json の承認のセリフ）がある人は、それに「押す側」のひと言を足す
    if (scene === 'f4' && voice.approved) return `${voice.approved} ${EN_F4S}`;
    return fill(EN[scene], { name });
  }
  const { reg, fp, to } = voice;
  const v = { fp, to, name };
  if (scene === 'f4') {
    const ok = voice.approved;
    if (!ok) return fill(F4_PLAIN[reg], v);
    const tail = fill(TPL[reg].f4s, v);
    return flen(ok) + flen(tail) <= 60 ? `${ok}${tail}` : ok;
  }
  return fill(TPL[reg][scene], v); // i18n-ja（型の行は日本語の声だけ。英語は上の EN）
}
