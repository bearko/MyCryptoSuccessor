/**
 * 束 Q（W4T）：終章でよく出る偉人（Legendary・町の長・最初に雇える Common。57 人）の教えの文の手直し（R8-04・R8_story 10 章「文の手直し」）。
 * lesson.json は調査から道具（scripts/heroes/build.mjs）で作る物なので手で直さない。ここで上から重ねる（lesson.ts の lessonText）。
 * - 中身は「社長が持ち帰れる 1 文」（その場の手の話でなく、仕事の流儀）。40 字まで・その人の語り口を残す。
 * - 名前は、中身と合わないときだけ直す（張遼：「仲の悪い同僚をまとめる説得力」→ 中身に合わせた）。
 * - 英語も人ごと（ほかの人は型ごとの文のまま）。起動の束に入れない（lesson.ts が教えの文と一緒に、あとから読む）。
 * テスト：tests/island-lesson-ms.test.ts（40 字・今の国や組織の名前なし・英語がある）
 */
import { t } from '../../i18n';

export interface LessonFix {
  /** 名前（無ければ lesson.json のまま） */
  n?: () => string;
  /** 束 Q（W5E）：英語の名前（n が無い人。英語では lesson.json の名前が無く、型の名前だけになって同じ名前が並んだ） */
  ne?: string;
  b: () => string;
}
export const LESSON_FIX: Record<string, LessonFix> = {
  // ---- 最初に雇える Common
  '1001': { ne: 'Observation and deduction', b: () => t('見れば分かる。見ようとしないから、分からないのだ。', 'It is all there to see. We miss it only by not looking.') },
  '1002': { ne: 'Steadfast defense', b: () => t('守りを固めた者こそ、打って出るときに迷いませぬ。', 'Those who secure their ground first never hesitate to strike.') },
  '1003': { n: () => t('守りから一気に攻める胆力', 'Hold firm, then strike at once'), b: () => t('まず守りを固め、隙を見たら一気に攻める。', 'Hold firm first; when the gap opens, strike all at once.') },
  '1004': { ne: 'Reading the tracks', b: () => t('相手の動きをよく見れば、次の一手は自然に見えてきます。', 'Watch closely how others move, and your next step will show itself.') },
  '1005': { ne: 'Measure on foot, record true', b: () => t('計画は、足で測った数字で何度でも立て直せばよい。', 'Rebuild your plan as often as needed, on numbers you measured yourself.') },
  '1006': { ne: 'Order through discipline', b: () => t('人は、決まりの中でこそ伸びる。まず型を教えよ。', 'People grow within good rules. Teach the form first.') },
  '1007': { ne: 'Care that earns trust', b: () => t('働く人の疲れを見逃さないこと。それが一番の薬です。', 'Never miss your people’s fatigue. That is the best medicine.') },
  '1008': { ne: 'The pull of a crowd-pleaser', b: () => t('人を集めたいなら、まず自分が一番楽しめ！', 'Want a crowd? Be the one having the most fun first!') },
  // ---- 町の長（影）のもとの偉人
  '2006': { ne: 'The clever mechanism', b: () => t('うまい仕組みを一つ作れば、重い荷も軽く上がる。', 'Build one clever mechanism, and the heaviest load rises with ease.') },
  '2019': { ne: 'Shoulder it with a grin', b: () => t('重い仕事ほど、笑って一番に担いでやるんだ！', 'The heavier the job, the more I grin and shoulder it first!') },
  '2023': { ne: 'Seeing it through', b: () => t('捨てられた材料の中にも、一番の品は眠っている。', 'Even in cast-off material, the finest work lies sleeping.') },
  '2026': { ne: 'Quick calls, quick moves', b: () => t('善は急げだがや。迷うより、まず動いて直せばええ。', 'Good things can’t wait. Move first, and fix it as you go.') },
  '2030': { ne: 'Inventing new acts', b: () => t('人の集まる所に、新しい芸は生まれますえ。', 'New art is born where people gather.') },
  '2031': { ne: 'The art of the deal', b: () => t('近くとは手を結び、遠くとは争わぬ。それが勝ち筋だ。', 'Ally with those near, quarrel with none far. That is how you win.') },
  '2036': { ne: 'An eye for daily life', b: () => t('暮らしのささやかなところに、人の本当の願いがあります。', 'People’s true wishes live in the small corners of daily life.') },
  '2041': { ne: 'Curiosity and invention', b: () => t('まず試してみましょう。考えるだけでは何も光りません。', 'Let’s try it first. Nothing lights up from thinking alone.') },
  '3003': { ne: 'Try anything once', b: () => t('おもしろそうなら、ひとつ試してみる。商いも同じでさ。', 'If it looks fun, give it a try. Business is no different.') },
  '3018': { ne: 'The guardian’s loyalty', b: () => t('苦情は前に立って受け止める。それが守る者の務め。', 'Stand in front and take the complaints. That is a guardian’s duty.') },
  '3035': { ne: 'Few words, full heart', b: () => t('短い言葉でも、心をこめれば相手に届きます。', 'Even a few words reach the heart when written with care.') },
  '3037': { n: () => t('誰も行かない道を切り開く胆力', 'Daring to sail where no one goes'), b: () => t('誰も通らぬ道の先にこそ、新しい取引がある。', 'New trade waits at the end of the route no one sails.') },
  '3044': { ne: 'Learning from defeat', b: () => t('急がば待て。機が熟すのを見てから動けばよい。', 'Haste makes waste. Wait for the moment to ripen, then move.') },
  '4007': { ne: 'An eye for what sells', b: () => t('一度で当てようとするな。試す数を増やせばよい。', 'Don’t try to hit it in one go. Just try more times.') },
  '4008': { ne: 'Look closely, take notes', b: () => t('見たことは、その場で書き留める。宝は帳面に残る。', 'Write down what you see, right then. The treasure stays in the notebook.') },
  '4011': { ne: 'Analyze from the roots', b: () => t('うまくいかないときは、仕組みの根っこから調べ直すべきだ。', 'When things go wrong, dig down to the roots of the system.') },
  '4052': { n: () => t('先手を取る統率', 'Leading by taking the first move'), b: () => t('機は、待つ者より先に動く者の手に落ちる。', 'Chances fall to those who move first, not those who wait.') },
  // ---- Legendary
  '5001': { n: () => t('しきたりを捨てる決断の速さ', 'Swift decisions'), b: () => t('古いしきたりでも、客の流れを止めるなら捨てよ。', 'If an old custom stops the flow of customers, throw it out.') },
  '5002': { ne: 'Speed in execution', b: () => t('速さこそ力だ。決めたら、相手より先に着け。', 'Speed is power. Once decided, get there before anyone else.') },
  '5003': { ne: 'Practical judgment', b: () => t('倉が満ちていれば、どんなときも怖くはない。', 'With full storehouses, nothing is frightening.') },
  '5004': { ne: 'Trust and good name', b: () => t('決まりは紙にまとめ、誰もが同じに従える形にしましょう。', 'Write the rules down so everyone can follow them the same way.') },
  '5005': { ne: 'The observing eye', b: () => t('分からないものは、分けて、見て、確かめてみよう。', 'What you don’t understand, take apart, look at, and test.') },
  '5006': { ne: 'Trust among comrades', b: () => t('丸い机に座れば、誰の声も同じ重さで聞ける。', 'At a round table, every voice weighs the same.') },
  '5007': { ne: 'Straight into action', b: () => t('困っている人がいるなら、迷う前に駆けつけます！', 'If someone is in trouble, I run to them before I hesitate!') },
  '5008': { ne: 'Go-between and dealmaker', b: () => t('仲の悪い同士でも、得が重なれば手を結べるぜよ。', 'Even rivals can shake hands where their gains overlap.') },
  '5009': { ne: 'A leader people follow', b: () => t('良い人には、三度でも頭を下げて迎えましょう。', 'For a good person, bow and ask again—three times if need be.') },
  '5010': { ne: 'Rethink from zero', b: () => t('むずかしく見えたら、もっと単純に考え直してみよう。', 'If it looks hard, try thinking about it more simply.') },
  '5011': { ne: 'Uniting the quarrelers', b: () => t('争いは、皆が同じ方を向けば自然とおさまるもの。', 'Quarrels settle on their own once everyone faces the same way.') },
  '5012': { ne: 'Teaching the next ones', b: () => t('同じ型を少しずつ変えれば、毎週でも新しい物が作れます。', 'Vary a form a little at a time, and you can make something new every week.') },
  '5013': { ne: 'News by fast horse', b: () => t('知らせが速ければ、決めるのも速くなる。', 'When news travels fast, decisions come fast.') },
  '5014': { ne: 'Talent from every land', b: () => t('良い人は、生まれでなく腕を見て、各地から呼べ。', 'Bring good people in from everywhere—judge the skill, not the birth.') },
  '5015': { ne: 'Drawing the grand plan', b: () => t('一人で勝てぬなら、組む相手を探すのが策です。', 'If you can’t win alone, the strategy is to find a partner.') },
  '5016': { ne: 'Diplomacy and terms', b: () => t('相手の言葉で話せば、話は早くまとまるものよ。', 'Speak in their language and the talks come together fast.') },
  '5017': { n: () => t('遠征の先頭に立つ覚悟', 'Courage to lead the way'), b: () => t('遠くへ行くなら、自分が先頭に立とう。', 'If we are going far, I will lead the way.') },
  '5018': { ne: 'Systems for a thousand years', b: () => t('作るなら、千年続く仕組みを作れ。', 'If you build, build a system that lasts a thousand years.') },
  '5019': { ne: 'Surprise and speed', b: () => t('誰も通らぬ道こそ、一番の近道になる。', 'The path no one takes is often the shortest.') },
  '5020': { ne: 'Reviving tradition', b: () => t('昔の名品には、まだ眠っている価値があります。', 'Old masterpieces still hold value, waiting to wake.') },
  '5021': { ne: 'Watch and record', b: () => t('良い日を選ぶには、まず星をよく見て記すこと。', 'To choose the right day, first watch the stars and keep records.') },
  '5022': { ne: 'A heart that stays close', b: () => t('お客様のお声に、もう一歩、耳を澄ませましょう。', 'Listen to your customers one step more closely.') },
  '5023': { ne: 'Leading from the saddle', b: () => t('名声は、打って出た者の後からついてくる。', 'Fame follows those who ride out.') },
  '5024': { ne: 'Mastery of the brush', b: () => t('まだ上手くなれる。新しい型を試すのに年は関係ない。', 'I can still get better. Age has nothing to do with trying new ways.') },
  '5025': { ne: 'No road back', b: () => t('退路を断てば、迷いも消える。', 'Burn the bridges behind you, and doubt burns with them.') },
  '5026': { ne: 'Trust those better than you', b: () => t('自分より優れた者を見つけたら、思い切って任せよう。', 'When you find someone better than you, trust them boldly.') },
  '5027': { ne: 'Analysis by numbers', b: () => t('思いこみより、実際に試して測りましょう。', 'Rather than assume, test it and measure.') },
  '5028': { ne: 'Nerve when it counts', b: () => t('ここぞというときは、一矢にすべてをこめます。', 'When it counts, put everything into a single arrow.') },
  '5029': { ne: 'Bold maneuvers', b: () => t('自ら動いて、各地を回る者が、商いを制します。', 'Those who go out and make the rounds themselves win the trade.') },
  '5030': { ne: 'Skill over birth', b: () => t('家柄で選ぶな。仕事ぶりで選べ。', 'Don’t choose by family name. Choose by the work.') },
  '5031': { n: () => t('相手の得意技から学ぶ柔軟さ', 'Borrow the rival’s best move'), b: () => t('相手の得意技こそ、学んで自分の技にしましょう。', 'Learn your rival’s best move and make it your own.') },
  '5032': { ne: 'Two tools, double the moves', b: () => t('道具は一つと決めつけるな。工夫すれば手数は倍になる。', 'Don’t assume one tool at a time. With craft, you double your moves.') },
  // ---- 束 Q（W5E のあと）：日本語で名前が重なっていた 5 組のうち、表に無かった 2 人（粘り強さ・教える力。もう 3 組は上の 5001・5017・5031 の名前で分けた）
  '4033': { n: () => t('反対の声を生かす度量', 'Room for the other side'), b: () => t('反対派こそ会議に呼びましょう。良い案が出ます。', 'Invite your opponents to the table. Better plans come of it.') },
  '4056': { n: () => t('続きを待たせる筆の力', 'Leave them wanting the next page'), b: () => t('連載にすれば、客は続きを待って毎日来る。', 'Serialize it, and they come back each day for the next part.') },
};
