/**
 * 発掘との出会い・お題の発表・調査依頼状・助言・月次報告の 1 行（docs/ISLAND_PHASE1.md「地層の発掘と研究ポイント」の
 * 「お題・発表・調査依頼状」「発掘との出会い」）。ここは DOM を持たない決まりごと（テストできる純粋な関数）。画面は main.ts。
 */
import { t } from '../../i18n';
import { DEF } from '../defs';
import { DIG, DIG_BALANCE, DIG_PANELS, DIG_THEME, SECTOR_CHIEF, SECTORS, TOP_STREAK, type Tier } from './data';
import { sectorDef, TIER_NAME } from './company';
import { clearGoal, clearWaiting, digLayout, digLayouts, extName, has, hasLetter, letterNeed, monopolyLeft, presentedOf, sellersOf, openRelics, permitFee, presentLock, presentRes, sessionSec, topicNeed, topicProgress, topicsOf, wasteName, type DigGot, type P1State, type PBuilding, type Report } from './model';

// ---------------------------------------------------------------- 発掘との出会い（2 か月目の途中、初めて手が空いたとき）

/** 操作がないまま、この日数たったら出会う */
export const MEET_IDLE_DAYS = 5;

/** 荒れ地の「⛏ 発掘する」・町の長の印・発掘の助言を出してよい（出会いの会話＝国の役所からの手紙が終わった） */
export const digMet = (s: Pick<P1State, 'flags'>) => !!s.flags.digMeet;

/**
 * 出会いを出してよい：チュートリアル（見習い期間）が終わり、最初の月の締め（月末ポーズ）のあとで、
 * 時間が動いていて（月末ポーズではない）、このセクタに荒れ地があり、操作がないまま MEET_IDLE_DAYS 日たった。
 * 古いセーブで 2 か月目を過ぎているものも、読み込んだあとの次の空き時間に同じ出会いを出す（digMeet が無いので）。
 * 荒れ地を掘るのに工房は要らない（工房の裏の発掘場はやめた）
 */
export function meetReady(s: P1State, idleDays: number): boolean {
  if (digMet(s)) return false;
  if (typeof s.tut === 'number' && s.tut < 99) return false;
  if (!s.reports.length || s.monthPause || s.digRun) return false;
  if (!s.dig) return false;
  return idleDays >= MEET_IDLE_DAYS;
}

/**
 * 出会いの会話（ランド復興局からの手紙。1 枚目は手紙の文＝役人の声・2〜3 枚目はマインちゃん。1 枚 2 文・最後は次にすること）。
 * 束 Q（W4S）：物語の第 1 章の頭（場面 c1-1。scenes/ch1.ts が同じ文に題のカードと話す人を付けて出す）
 */
export const MEET_LINES = (): string[] => [
  t('ランド復興局より。貴店を、荒れ地の[[発掘]]と[[復興]]の担い手に任ずる。', 'From the Land Recovery Office: your store is hereby charged with [[digging]] and [[reviving]] the wastelands.'),
  t('[[発掘許可]]だ！ 荒れ地の下の昔の Lime を掘れば、[[遺物]]も出るし町も立て直せるよ。', 'Our [[dig permit]]! Dig up old Lime under the wasteland — find [[relics]] and rebuild the town.'),
  t('光ってる[[荒れ地]]をタップして、掘ってみよう！ ……ノート、ノートっと。', 'Tap the glowing [[wasteland]] and dig! …Notebook, notebook.'),
];
/** 最初の発掘作業が終わったあと（セリフ 4） */
export const MEET_FOUND = (): string => t('遺物を見つけると[[研究ポイント]]が貯まるよ。スキルツリーの研究パネルを開こう！', 'Relics earn [[research points]]. Open a research panel in the skill tree!');

/** 出会いの最初の発掘作業のあいだ、発掘画面のマインちゃんの一言（壁の掘り方） */
export const MEET_WALL = (): string => t('壁をタップ！ ひびの奥に何か見えたら掘ってみよう！', 'Tap the wall! If something shows in a crack, dig there!');
/** 初めて覗き見が出たとき（1 回だけ。作業を止めない小さな吹き出し） */
export const PEEK_TIP = (): string => t('ひびの奥に何か見える！ そこを掘り進めよう。', 'Something shows in the crack! Keep digging there.');
/** 出会いの途中の、地図のマインちゃんの一言（いまやること） */
export function meetTip(s: Pick<P1State, 'flags' | 'dig' | 'digRun'>): string | null {
  const ph = s.flags.digMeet;
  // 荒れ地の無いセクタへ移ったら、荒れ地をタップ・掘る段の一言は出さない（戻れば続き）
  if ((ph === 'tap' || ph === 'open') && !s.dig) return null;
  if (ph === 'tap') return t('光っている[[荒れ地]]をタップして、「⛏ 発掘する」を押そう！', 'Tap the glowing [[wasteland]], then press “⛏ Dig”!');
  if (ph === 'open') return s.digRun ? MEET_WALL() : t('光っている[[荒れ地]]をタップして、「⛏ 発掘する」を押そう！', 'Tap the glowing [[wasteland]], then press “⛏ Dig”!');
  if (ph === 'skill') return t('光っている「[[経営企画]]」タブの[[スキルツリー]]から、[[研究パネル]]を開いてみよう！', 'Open the [[skill tree]] from the glowing [[Strategy]] tab and try a [[research panel]]!');
  return null;
}

// ---------------------------------------------------------------- 町の長（セクター長・シャドーヒーロー）

/** そのセクタの町の長のヒーロー（仮の絵。data.ts の SECTOR_CHIEF。発掘場の無いセクタは null） */
export const chiefOf = (sector: string): number | null => SECTOR_CHIEF[sector] ?? null;

const homeCache = new Map<string, number | null>();
/**
 * 町の長の家：町の既存の建物（住宅）のうち、公園にいちばん近いもの（仮。無ければ区画の真ん中に近いもの）。
 * 町の建物は動かないので、同じセクタはいつも同じ家。
 */
export function chiefHome(s: P1State): PBuilding | null {
  if (!s.dig || chiefOf(s.dig.sector) == null) return null;
  const key = `${s.dig.sector}:${s.seed}:${s.buildings.length}`;
  if (homeCache.has(key)) {
    const uid = homeCache.get(key);
    const b = s.buildings.find((x) => x.uid === uid);
    if (b) return b;
  }
  const park = s.buildings.find((b) => b.owner === 'town' && b.id === 'park');
  const [ci, cj] = park ? [park.i, park.j] : [(s.n - 1) / 2, (s.n - 1) / 2];
  let best: PBuilding | null = null;
  let bd = Infinity;
  for (const b of s.buildings) {
    if (b.owner !== 'town' || DEF[b.id]?.cat !== 'home') continue;
    const d = Math.abs(b.i - ci) + Math.abs(b.j - cj);
    if (d < bd || (d === bd && best && b.uid < best.uid)) {
      bd = d;
      best = b;
    }
  }
  homeCache.set(key, best?.uid ?? null);
  return best;
}
export const isChiefHome = (s: P1State, b: PBuilding) => chiefHome(s)?.uid === b.uid;

/** 研究成果を発表できる（出会いのあと・お題がそろった・まだ発表していない） */
export const canPresent = (s: P1State) => digMet(s) && presentLock(s) === null;

/**
 * 発表で受け取る調査依頼状のランク（Common → U・Uncommon → R。もう持っていれば null）。
 * Common は 2 つのセクタで発表したら（LETTER_NEED）なので、この発表で数がそろうときだけ 'U'
 */
/** 発表で受け取る依頼状のランク（Common → U・Uncommon → R・Rare → E・Epic → L（枠だけ）） */
const NEXT: Partial<Record<Tier, Tier>> = { C: 'U', U: 'R', R: 'E', E: 'L' };
export function letterToGet(s: P1State): Tier | null {
  const L = s.dig ? digLayout(s.dig.sector, 0, s.dig.round ?? 0) : null;
  if (!L) return null;
  const next = NEXT[L.tier];
  if (!next || hasLetter(s, next)) return null;
  const done = presentedOf(s, L.tier) + (s.presented.includes(s.dig!.sector) ? 0 : 1);
  return done >= letterNeed(L.tier) ? next : null;
}
/** この発表のあと、依頼状まで残りの発表の数（Common・Uncommon・Rare で 1 つ目の発表なら 1。依頼状を持っている・この発表でそろうなら 0） */
export function lettersLeft(s: P1State): number {
  const L = s.dig ? digLayout(s.dig.sector, 0, s.dig.round ?? 0) : null;
  const next = L ? NEXT[L.tier] : undefined;
  if (!L || !next || hasLetter(s, next)) return 0;
  const done = presentedOf(s, L.tier) + (s.presented.includes(s.dig!.sector) ? 0 : 1);
  return Math.max(0, letterNeed(L.tier) - done);
}
/** 依頼状の名前（「Uncommon の調査依頼状」） */
const letterName = (x: Tier) => t(`${TIER_NAME[x]} の調査依頼状`, `${TIER_NAME[x]} survey request`);

/**
 * 束 Q（W4S）：町の長（昔この町を治めた偉人の影）が、発表を聞いて語る 1 枚。その人の一人称と語尾で、その町の昔のことだけ
 * （石板とお題のテーマから。ランクの大すじ：職人の町 → 交易 → 栄えすぎ → 分け合い は、強調の語で残す）
 */
export const CHIEF_PRESENT: Record<string, () => string> = {
  c1: () => t('石の下に、もう[[職人の町]]の形はあった。掘り出したのは、あんたらだ。', 'The [[crafters’ town]] was already there in the stone. You are the ones who freed it.'),
  c2: () => t('ヘウレーカ！ 湖の砂が[[ガラス]]になり、舟で向こう岸へ渡っていたのだ。', 'Eureka! The lake’s sand became [[glass]], and boats carried it across the water.'),
  c3: () => t('この丘では、一日じゅう鉄を打つ音がした。[[鍛冶場]]が町を支えておったのだ。', 'On this hill, iron rang all day long. The [[smithies]] held the town up.'),
  c4: () => t('昔はよう、ここに大勢が暮らしとった。隣どうしで作って[[分け合う]]町だったがや。', 'Lots of folk lived here once. Neighbors made things and [[shared]] them.'),
  c5: () => t('年に一度、職人はんが品を見せ合う[[お祭り]]がありましたんえ。にぎやかどしたなあ。', 'Once a year the crafters showed off their wares at a [[festival]]. Such a lively time.'),
  c6: () => t('この村が、木と畑で町を支えてたんだ！ 1 本切ったら 2 本[[植える]]決まりだったぞ。', 'This village fed the town with wood and fields! Cut one tree, [[plant]] two — that was the rule.'),
  c7: () => t('職人は技を紙に[[書き残して]]おりました。「はじまりの国」の名は、そこからでございます。', 'The crafters [[wrote down]] their skills. That is where “the first land” got its name.'),
  c8: () => t('町が大きくなり、店どうしの[[競い合い]]が始まりました。人形は町の外へも売られたのです。', 'As the town grew, shops began to [[compete]]. Its dolls sold far beyond the walls.'),
  u1: () => t('この港から、船はどこへでも行けました。古い海図では、[[9 つの土地]]が 1 本の航路です。', 'From this port, ships could go anywhere. On the old chart, [[nine lands]] share one route.'),
  u2: () => t('鉄は遠い山の国から、この道で届いておった。道がどこで[[切れた]]のか、拙僧も知らぬ。', 'Iron came down this road from the far mountain land. Where it [[broke]], even I cannot say.'),
  u3: () => t('坂の上にゃ、9 つの土地の品が並んでたのさ。帳簿は[[ひとつの通貨]]、こいつは面白い。', 'Up the hill, goods from nine lands sat side by side — all in [[one currency]]. Now that’s fun.'),
  u4: () => t('9 つの色を、1 枚に織った布でございます。どの色も、[[となりの色]]とつながっておりました。', 'Nine colors woven into one cloth. Each was joined to the [[color beside it]].'),
  u5: () => t('広場の石の地図には、[[ひとつの大地]]が描いてある。ある日 9 つに分かれた、と聞くのう。', 'The stone map in the square shows [[one land]]. One day it split in nine, they say.'),
  r1: () => t('この門をくぐれば、どのランドへも一日でした。大時計は、[[揺れた日]]の時刻のままですよ。', 'Through this gate, any land was a day away. The great clock still shows [[the hour it shook]].'),
  r2: () => t('品が足りなくなると、店どうしが[[奪い合った]]。値下げは止まらず、職人は休めなかった。', 'When goods ran short, shops [[fought over]] them. Prices fell and fell; crafters never rested.'),
  r3: () => t('もっと、もっと、と掘った。[[裂け目]]は、この坑道から始まったのだ。', 'More, more — they kept digging. The [[rift]] began in this very mine.'),
  r4: () => t('最後の船が出たとき、向こうの灯はもう霧の中だった。Lime は[[独り]]になったのさ。', 'When the last ship sailed, the far lights were already in the mist. Lime was [[alone]].'),
  e1: () => t('裂けた夜が明けて、皆この丘に集まったがよ。一冊の帳面で、足りん者に[[分けた]]がじゃ。', 'After the night of the rift, all gathered on this hill. With one ledger, we [[shared]] with those in need.'),
  e2: () => t('ひと袋だけ残った種を、9 つに分けた。[[土は借りもの]]、掘ったら埋め戻す約束じゃ。', 'We split the last sack of seed nine ways. [[The soil is borrowed]]; what you dig, you refill.'),
  e3: () => t('人々は塔の灯を、霧の向こうへ送りつづけました。ある晩、[[返事の光]]が見えたのです。', 'People kept sending the tower’s light into the mist. One night, [[an answering light]] appeared.'),
  // 都の長（ワシントンの影）：見習いの道具が、受け継がれて極まった姿で都に眠っていた（終章の「最後の発表」へ続く）
  l1: () => t('見習いの道具が、極まった姿で……。名前だけでなく、[[技を継ぐ者]]が来たのですね。', 'The apprentices’ tools, in their perfected form… One who inherits [[the craft]], not just the name, has come.'),
};

/**
 * 発表の会話（マインちゃん → 町の長 → 依頼状を渡すときだけ町の長がもう 1 枚）。who が null の枚はマインちゃん。
 * 束 Q（W4S）：はじめての発表の 1 枚目で、町の長＝偉人の影であることを 1 回だけ言う。依頼状まで残りがあるときの案内は、
 * 発表のあとのマインちゃんの一言（presentAfter）が言うので、町の長は言わない（同じ説明を 2 回読ませない）
 */
export function presentPages(s: P1State): { text: string; who: number | null }[] {
  const L = s.dig ? digLayout(s.dig.sector, 0, s.dig.round ?? 0) : null;
  const sector = s.dig?.sector ?? '';
  const chief = chiefOf(sector);
  // 束 Q・W4C：Legendary の都は 4 つのうち 2 つで発表できる（そろった数で言う）
  const n = Math.max(topicNeed(sector, topicsOf(sector).length), s.dig?.topics.length ?? 0);
  const tier = L?.tier ?? 'C';
  const next = letterToGet(s);
  const first = !s.presented.length;
  const pages: { text: string; who: number | null }[] = [
    {
      who: null,
      text: first
        ? t(`[[町の長]]は、昔この町を治めた偉人の[[影]]なんだって。お題 ${n} つ、聞いてもらおう。`, `The [[town head]] is the [[shadow]] of a great figure who once led this town. Let’s present our ${n} finds.`)
        : t(`[[町の長]]、荒れ地からお題が ${n} つそろいました！ 研究の成果を聞いてください。`, `[[Town head]], we found all ${n} targets! Please hear our findings.`),
    },
    {
      who: chief,
      text:
        CHIEF_PRESENT[sector]?.() ??
        (tier === 'C'
          ? t('見事だ…。荒れ地の下には、栄えていた頃の Lime の[[職人の町]]が眠っていたのだな。', 'Remarkable… Beneath the wasteland lies the [[crafters’ town]] of Lime’s golden age.')
          : tier === 'U'
            ? t('9 つのランドの品が、ひとつの地層から…。Lime は昔、ほかの国と[[交易]]でつながっていたのだな。', 'Goods of nine lands in one stratum… Long ago, Lime was linked to other lands by [[trade]].')
            : tier === 'R'
              ? t('奪い合い、掘りすぎて、大地は 9 つに裂けた…。Lime が荒れたのは[[栄えすぎた]]からか。', 'Fighting, digging too deep, until the earth split in nine… Lime fell because it [[thrived too much]].')
              : tier === 'L'
                ? // 束 Q・W4C：Legendary の都（王のいない都・名前だけを継いだ老舗。仮の文：物語の束が CHIEF_PRESENT で厚くできる）
                  t('見習いの道具が、極まった姿で…。名前だけでなく、[[技を継ぐ者]]が来たのだな。', 'The apprentices’ tools, in their perfected form… At last, one who inherits [[the craft]], not just the name.')
                : t('分け合い、種を守り、霧の向こうへ灯を送った…。Lime を立て直したのは[[分け合う心]]か。', 'They shared, saved the seeds and sent light beyond the mist… What rebuilt Lime was the [[will to share]].')),
    },
  ];
  if (next)
    pages.push({
      who: chief,
      text:
        next === 'L' && !SECTORS.some((x) => x.tier === 'L' && !x.cloud && !x.soon)
          ? t(`都でも研究を続けてくれ。[[${letterName(next)}]]を書こう。Legendary の都はまだ雲の向こうだがな。`, `Carry this research to the capital. Here is a [[${letterName(next)}]] — though the Legendary capital is still beyond the clouds.`)
          : t(`その研究、もっと大きな町でも続けてくれ。[[${letterName(next)}]]を書いておこう。`, `Carry this research to bigger towns. Here is a [[${letterName(next)}]].`),
    });
  return pages;
}

/**
 * 発表のあとのマインちゃんの一言（受け取る演出の中。最後は次にすること）。
 * left：依頼状まで残りの発表の数（Common の 1 つ目の発表のあと 1）。conquered：この発表で制覇した
 */
export function presentAfter(letter: Tier | null, left = 0, conquered = false, tier: Tier = 'C'): string {
  // tier：発表した町のランク（「別の Common の町」「別の Uncommon の町」）
  const town = TIER_NAME[tier];
  if (conquered && !letter)
    return left > 0
      ? t(`[[制覇]]おめでとう！ 別の ${town} の町でも発表すると[[調査依頼状]]がもらえるよ（あと ${left} つ）。`, `[[Conquered]]! Present in another ${town} town for the [[survey request]] (${left} to go).`)
      : t('[[制覇]]おめでとう！ 1 位を守りながら、次のセクタの準備をしよう！', '[[Conquered]]! Keep #1 and get ready for the next sector!');
  if (left > 0) return t(`あと ${left} つ、別の ${town} の町で発表すると[[調査依頼状]]がもらえるよ。`, `Present in ${left} more ${town} town${left > 1 ? 's' : ''} to get the [[survey request]].`);
  if (letter === 'U') return t('[[調査依頼状]]で、Uncommon のセクタに出店できるよ。ランドマップから進もう！', 'With the [[survey request]] you can open in Uncommon sectors. Go via the land map!');
  if (letter === 'R') return t('[[Rare の調査依頼状]]で Rare のセクタに進出できるよ。災害と[[徴収]]の前に[[研究への寄付]]を！', 'The [[Rare survey request]] opens Rare sectors. Before the disaster and [[levy]], make a [[research donation]]!');
  if (letter === 'E') return t('[[Epic の調査依頼状]]で Epic のセクタに進出できるよ。[[徴収]]の前に[[研究への寄付]]を。[[骨董]]は運べるよ。', 'The [[Epic survey request]] opens Epic sectors. Donate before the [[levy]]; [[antiques]] come along.');
  if (letter === 'L')
    return SECTORS.some((x) => x.tier === 'L' && !x.cloud && !x.soon)
      ? t('[[Legendary の調査依頼状]]だよ！ ランドのまん中の[[都]]へ。災害も[[徴収]]も無い、総力戦！', 'A [[Legendary survey request]]! On to the [[capital]] at the land’s heart — no disaster, no [[levy]]. All-out!')
      : t('[[Legendary の調査依頼状]]をもらったよ。Legendary の都はまだ雲の向こう。', 'We got a [[Legendary survey request]]. The Legendary capital is still beyond the clouds.');
  return t('[[研究ポイント]]が貯まったね。スキルツリーの研究パネルを開こう！', 'Your [[research points]] grew. Open a research panel in the skill tree!');
}

// ---------------------------------------------------------------- 到着の案内（2 か所目から）のお題の 1 枚

/** 「この町の荒れ地には[[〇〇]]が眠っているはず。お題は 3 つ、そろったら町の長に発表しよう！」（荒れ地の無いセクタは null） */
export function topicsPage(sector: string): string | null {
  const theme = DIG_THEME[sector];
  const n = topicsOf(sector).length;
  if (!theme || !n) return null;
  // Uncommon（発掘 v2 の 7 段目）：発表にはお題と、この町の出土品 N 種を、この町で M 個ずつ掘り出すことも
  const tier = sectorDef(sector).tier;
  const R = tier === 'C' || tier === 'U' || tier === 'R' || tier === 'E' ? DIG_BALANCE.presentRes[tier] : undefined;
  // Epic の町 ①（段 H1）：Epic の荒れ地には、裂けたあとに人々が立て直そうとした跡が眠っている
  // 段 UI2：1 枚 60 字に収める（Rare・Epic の町の謂れは、発表の会話で町の長が話す）
  if (R && (tier === 'E' || tier === 'R'))
    return t(`荒れ地に[[${theme}]]の跡が眠るはず。お題 ${n} つと出土品 ${R.n} 種を[[この町で ${R.dug} 個ずつ]]掘ったら[[町の長]]に発表！`, `The wastelands hold traces of [[${theme}]]. Find ${n} targets and ${R.n} finds [[${R.dug} each here]], then present to the [[town head]]!`);
  if (R)
    return t(`荒れ地に[[${theme}]]が眠るはず。お題 ${n} つと出土品 ${R.n} 種を[[この町で ${R.dug} 個ずつ]]掘ったら[[町の長]]に発表！`, `The wastelands hold [[${theme}]]. Find ${n} targets and ${R.n} finds [[${R.dug} each here]], then present to the [[town head]]!`);
  return t(`この町の荒れ地には[[${theme}]]が眠っているはず。お題 ${n} つがそろったら[[町の長]]に発表しよう！`, `This town’s wastelands hold [[${theme}]]. Find all ${n} targets, then present to the [[town head]]!`);
}

// ---------------------------------------------------------------- マインちゃんの助言（発掘）

export type DigTipKey = 'present' | 'present-res' | 'idle' | 'permit' | 'topic-one' | 'letter' | 'letter-need' | 'relic' | 'copied' | 'branch';
/**
 * 発掘の助言。tier は、いまの助言の並び（main.ts の tutorial）のどこに入れるか：
 * - high：受け取れるもの（お題がそろって発表できる）。依頼の報酬の受け取りと同じ所（休業・倉庫の「止まっている」の後）
 * - mid：もったいない・あと少し（許可のある荒れ地をしばらく掘っていない／次の荒れ地の許可が取れる／お題があと 1 つ）。
 *   素材が少ない・休んでいる人（お店が止まる）の後、1 位の守りの前（いつも出がちなので、止まっているものより下）
 * - low：次のランクへ（調査依頼状をもらったのに Uncommon に行っていない）。四半期の決算の後、ランドマップの紹介の前
 * site：ボタンで吹き出しを開く荒れ地
 */
export interface DigTip {
  key: DigTipKey;
  tier: 'high' | 'mid' | 'low';
  text: string;
  site?: number;
}
export const DIG_TIP_ORDER: DigTipKey[] = ['present', 'relic', 'copied', 'present-res', 'idle', 'permit', 'topic-one', 'letter', 'letter-need', 'branch'];
/** 発掘の枝が雲から出たあとの 1 回だけの一言（流れを止めない助言） */
export const BRANCH_TIP = () => t('[[発掘]]の枝ができたよ！ お金で[[追加申請]]をすると、1 回の発掘が長くなる。', 'A [[Digging]] branch appeared! Spend funds on [[Extra dig time]] to make each dig run longer.');
/** 再発掘（ランクアップの災害のあと）で初めて RP が入ったとき（発掘画面の中に出す。発掘 v2 の 7 段目） */
export const AGAIN_TIP = () => t('前より楽に掘れるね！ [[研究ポイント]]もまた入るよ。', 'Easier than before! [[Research points]] come in again.');
/** 「深い層の許可が要る」マスを初めて押したとき（発掘場のパネルの中に出す） */
export const DEEP_TIP = () => t('奥の層は、スキルツリーの[[深い層の許可]]で掘れるよ。', 'Deeper layers need the [[Deep-layer permit]] in the skill tree.');
/** 許可のある荒れ地を、この日数のあいだ掘っていなければ「15 秒だけ掘ってみよう」 */
export const DIG_IDLE_DAYS = 10;

/** いま出せる発掘の助言（優先の順。出会いの前・発掘作業のあいだは発表のほか無し） */
export function digTips(s: P1State): DigTip[] {
  if (!digMet(s) || s.flags.digMeet === 'tap') return [];
  const out: DigTip[] = [];
  if (canPresent(s)) out.push({ key: 'present', tier: 'high', text: t('お題が全部そろったね！ [[町の長]]の家で、研究成果を発表しよう。', 'All targets found! Present your findings at the [[town head]]’s house.') });
  const d = s.dig;
  // 復刻品の独占があと 1 か月：次の遺物を掘って、新しい復刻品を用意しよう（許可のある荒れ地へ）
  const ending = d && !s.digRun ? relicEnding(s) : null;
  if (d && ending) {
    const site = d.sites.findIndex((x, k) => k === d.cur && x.permit && !x.done);
    const any = d.sites.findIndex((x) => x.permit && !x.done);
    const k = site >= 0 ? site : any;
    if (k >= 0) out.push({ key: 'relic', tier: 'mid', site: k, text: t(`「${ending.name}」の独占はあと 1 か月。次の遺物を掘って、新しい[[復刻品]]を用意しよう！`, `The monopoly on ${ending.name} ends in a month. Dig up the next relic and get a new [[revival]] ready!`) });
  }
  // 発掘 v2 の 5 段目：独占が切れて他社が 2 社になった復刻品が棚にある → 新しい復刻品か、ほかの商品に並べ替えよう（販売管理）
  const copied = !s.digRun ? relicCopied(s) : null;
  if (copied) out.push({ key: 'copied', tier: 'mid', text: t(`「${copied.name}」は他社に真似されて売れにくくなったよ。新しい復刻品か、ほかの商品に並べ替えよう！`, `Rivals copied ${copied.name}, so it sells worse now. Switch to a new revival or other goods!`) });
  if (d && !s.digRun) {
    const open = d.sites.map((x, k) => ({ x, k })).filter(({ x }) => x.permit && !x.done);
    if (open.length && s.day - (d.last ?? -1e9) >= DIG_IDLE_DAYS) {
      const k = (open.find(({ k }) => k === d.cur) ?? open[0]).k;
      const sec = sessionSec(s);
      out.push({ key: 'idle', tier: 'mid', site: k, text: t(`[[${wasteName(d.sector, k)}]]で ${sec} 秒だけ掘ってみよう！ 売れるのを待つあいだに、研究ポイントが貯まるよ。`, `Dig at the [[${wasteName(d.sector, k)}]] for just ${sec} seconds! Earn research points while sales come in.`) });
    }
    const no = d.sites.findIndex((x) => !x.permit);
    const fee = permitFee(s);
    if (no >= 0 && s.money >= fee)
      out.push({ key: 'permit', tier: 'mid', site: no, text: fee > 0 ? t(`次の荒れ地の[[発掘許可]]を申請しよう（申請料 ${fee.toLocaleString('en-US')} G）。[[${wasteName(d.sector, no)}]]をタップ！`, `Apply for the next [[dig permit]] (${fee.toLocaleString('en-US')} G). Tap the [[${wasteName(d.sector, no)}]]!`) : t(`このセクタの 1 か所目の[[発掘許可]]は無料だよ。[[${wasteName(d.sector, no)}]]をタップして申請しよう！`, `This sector’s first [[dig permit]] is free. Tap the [[${wasteName(d.sector, no)}]] and apply!`) });
  }
  // Uncommon（発掘 v2 の 7 段目）：お題はそろったが、発表には この町の出土品 N 種を この町で M 個ずつ 掘り出すことが要る
  const pr = d && presentLock(s) === 'research' ? presentRes(s) : null;
  if (d && pr) {
    const open = d.sites.findIndex((x) => x.permit && !x.done);
    const top = pr.best[pr.have];
    const near = top ? t(`（${extName(top.id)}はこの町で ${top.n} / ${pr.dug}）`, ` (${extName(top.id)}: ${top.n} / ${pr.dug} here)`) : '';
    out.push({ key: 'present-res', tier: 'mid', site: open >= 0 ? open : undefined, text: t(`お題はそろったね！ 発表には、この町の出土品 ${pr.need} 種を[[この町で ${pr.dug} 個ずつ]]掘り出そう（いま ${pr.have} / ${pr.need} 種${near}）。`, `All targets found! To present, dig up ${pr.need} of this town’s finds [[${pr.dug} times each here]] (now ${pr.have} / ${pr.need}${near}).`) });
  }
  if (d && presentLock(s) === 'not-yet') {
    const [a, b] = topicProgress(s);
    if (topicNeed(d.sector, b) - a === 1) {
      const rest = topicsOf(d.sector).findIndex((id) => !d.topics.includes(id));
      const id = topicsOf(d.sector)[rest];
      const site = digLayouts(d.sector, d.round ?? 0).findIndex((L) => L.topic === id);
      const L = digLayout(d.sector, Math.max(0, site), d.round ?? 0);
      const f = L?.finds.find((x) => x.item.kind === 'ext' && x.item.topic && x.item.id === id);
      const layer = L ? (DIG[L.tier].layers[f?.layer ?? rest]?.name ?? '') : '';
      out.push({ key: 'topic-one', tier: 'mid', site: site >= 0 ? site : undefined, text: t(`お題はあと 1 つ（[[${extName(id)}]]）！ [[${wasteName(d.sector, site)}]]の[[${layer}]]に眠っているよ。`, `Just one target left ([[${extName(id)}]])! It lies in the [[${layer}]] of the [[${wasteName(d.sector, site)}]].`) });
    }
  }
  // 調査依頼状をもらったのに、まだ Uncommon のセクタに出店していない（Common のセクタにいるあいだ）
  const inU = (s.tier ?? 'C') !== 'C' || (s.land?.mine ?? []).some((id) => sectorDef(id).tier !== 'C');
  if (hasLetter(s, 'U') && !inU && s.land) {
    // 発掘 v2 の 7 段目：Uncommon へ進出すると、ランドの復興のため災害と徴収が起きる（入国料は取らない）。先に寄付で RP に
    out.push({ key: 'letter', tier: 'low', text: t('[[調査依頼状]]があるから、Uncommon のセクタに進出できるよ。進出すると災害と[[徴収]]が起きるから、先に[[研究への寄付]]でお金を研究ポイントに変えておこう！', 'With the [[survey request]] you can expand into Uncommon sectors. Expanding brings a disaster and a [[levy]], so turn spare funds into research points with a [[research donation]] first!') });
  }
  // Common の町で発表したのに、調査依頼状まであと少し（いまいるセクタは発表済み）：別の Common の町でも発表しよう
  if (!hasLetter(s, 'U') && !inU && s.land && d && s.presented.includes(d.sector) && (s.tier ?? 'C') === 'C' && presentedOf(s, 'C') > 0)
    out.push({ key: 'letter-need', tier: 'low', text: t(`Uncommon へは[[調査依頼状]]が要るよ。Common の ${letterNeed('C')} つの町で研究を発表しよう（いま ${presentedOf(s, 'C')} / ${letterNeed('C')}）。`, `Uncommon sectors need a [[survey request]]. Present findings in ${letterNeed('C')} Common towns (now ${presentedOf(s, 'C')} / ${letterNeed('C')}).`) });
  // Rare の町 ①：Uncommon の 2 つの町で発表すると Rare の調査依頼状。持っているのに Rare へ進出していない／あと少し（Uncommon のセクタにいるあいだ）
  const inR = (s.land?.mine ?? []).some((id) => sectorDef(id).tier === 'R') || s.tier === 'R';
  if (s.tier === 'U' && s.land && !inR) {
    if (hasLetter(s, 'R'))
      out.push({ key: 'letter', tier: 'low', text: t('[[Rare の調査依頼状]]があるから、Rare のセクタに進出できるよ。進出すると 2 回目の災害と[[徴収]]が起きるから、先に[[研究への寄付]]でお金を研究ポイントに変えておこう！', 'With the [[Rare survey request]] you can expand into Rare sectors. Expanding brings a second disaster and [[levy]], so turn spare funds into research points with a [[research donation]] first!') });
    else if (d && s.presented.includes(d.sector) && presentedOf(s, 'U') > 0)
      out.push({ key: 'letter-need', tier: 'low', text: t(`Rare へは[[調査依頼状]]が要るよ。Uncommon の ${letterNeed('U')} つの町で研究を発表しよう（いま ${presentedOf(s, 'U')} / ${letterNeed('U')}）。`, `Rare sectors need a [[survey request]]. Present findings in ${letterNeed('U')} Uncommon towns (now ${presentedOf(s, 'U')} / ${letterNeed('U')}).`) });
  }
  // 段 H1：Rare の 2 つの町で発表すると Epic の調査依頼状。持っているのに Epic へ進出していない／あと少し（Rare のセクタにいるあいだ）
  const inE = (s.land?.mine ?? []).some((id) => sectorDef(id).tier === 'E') || s.tier === 'E';
  if (s.tier === 'R' && s.land && !inE) {
    if (hasLetter(s, 'E'))
      out.push({ key: 'letter', tier: 'low', text: t('[[Epic の調査依頼状]]があるから、Epic のセクタに進出できるよ。進出すると 3 回目の災害と[[徴収]]が起きるから、先に[[研究への寄付]]でお金を研究ポイントに変えておこう！', 'With the [[Epic survey request]] you can expand into Epic sectors. Expanding brings a third disaster and [[levy]], so turn spare funds into research points with a [[research donation]] first!') });
    else if (d && s.presented.includes(d.sector) && presentedOf(s, 'R') > 0)
      out.push({ key: 'letter-need', tier: 'low', text: t(`Epic へは[[調査依頼状]]が要るよ。Rare の ${letterNeed('R')} つの町で研究を発表しよう（いま ${presentedOf(s, 'R')} / ${letterNeed('R')}）。`, `Epic sectors need a [[survey request]]. Present findings in ${letterNeed('R')} Rare towns (now ${presentedOf(s, 'R')} / ${letterNeed('R')}).`) });
  }
  // 束 Q・W4C：Epic の 2 つの町で発表すると Legendary の調査依頼状。持っているのに都へ進出していない（Epic のセクタにいるあいだ）
  const inL = (s.land?.mine ?? []).some((id) => sectorDef(id).tier === 'L') || s.tier === 'L';
  if (s.tier === 'E' && s.land && !inL && SECTORS.some((x) => x.tier === 'L' && !x.cloud && !x.soon)) {
    if (hasLetter(s, 'L'))
      out.push({ key: 'letter', tier: 'low', text: t('[[Legendary の調査依頼状]]があるよ！ 都への進出には災害も[[徴収]]も無い。お金も人も、全部持っていこう！', 'You hold the [[Legendary survey request]]! Moving to the capital brings no disaster and no [[levy]] — take all your money and people!') });
    else if (d && s.presented.includes(d.sector) && presentedOf(s, 'E') > 0)
      out.push({ key: 'letter-need', tier: 'low', text: t(`都へは[[調査依頼状]]が要るよ。Epic の ${letterNeed('E')} つの町で研究を発表しよう（いま ${presentedOf(s, 'E')} / ${letterNeed('E')}）。`, `The capital needs a [[survey request]]. Present findings in ${letterNeed('E')} Epic towns (now ${presentedOf(s, 'E')} / ${letterNeed('E')}).`) });
  }
  // 発掘の枝が雲から出たあと、1 回だけ（発掘のパネルを 1 枚でも開けたら出さない）
  if (s.flags.digBranch === 'new' && !DIG_PANELS.some((id) => has(s, id))) out.push({ key: 'branch', tier: 'low', text: BRANCH_TIP() });
  return out.filter((x) => !s.digRun || x.key === 'present');
}

/**
 * 他社に真似された復刻品（独占が切れて、他社が 2 社以上売っている）で、自社の棚に並べているもの（先に開いたもの）。
 * 発掘 v2 の 5 段目：「真似されたら別の商品へ並べ替える」に気づけるように
 */
export function relicCopied(s: P1State) {
  const shelved = new Set(Object.values(s.shops).flatMap((sh) => sh.shelves.flatMap((x) => (x ? [x.split(':')[0]] : []))));
  return openRelics(s).find((p) => shelved.has(p.key) && s.recipes[p.key]?.sold != null && monopolyLeft(s, p.key) === 0 && sellersOf(s, p.key) >= 2) ?? null;
}
/** 独占が残り 1 か月の復刻品（売り始めて独占中のもの。いくつかあれば先に開いたもの） */
export function relicEnding(s: P1State) {
  return openRelics(s).find((p) => s.recipes[p.key]?.sold != null && monopolyLeft(s, p.key) === 1) ?? null;
}

// ---------------------------------------------------------------- 月次報告の「今月の出土品」

/** 報告の 1 行の数（新発見・研究 Lv ↑・RP）。発掘場の無いセクタの報告・古い報告は null */
export function digReportLine(r: Pick<Report, 'dig'>): { found: number; lv: number; rp: number } | null {
  return r.dig ? { found: r.dig.found, lv: r.dig.lv, rp: r.dig.rp } : null;
}
/** 報告の 1 行の文（長い版・スマホの短い版） */
export function digReportText(d: { found: number; lv: number; rp: number }): [string, string] {
  if (!d.found && !d.lv && !d.rp) return [t('今月の出土品はなし。荒れ地で 15 秒だけ掘ってみよう', 'Nothing dug up this month. Try 15 seconds at a wasteland'), t('なし（荒れ地で 15 秒）', 'None (15 s at a wasteland)')];
  return [t(`新発見 ${d.found}・研究 Lv ↑ ${d.lv}・RP +${d.rp}`, `New ${d.found} · Research Lv ↑ ${d.lv} · RP +${d.rp}`), t(`新発見 ${d.found}・Lv ↑ ${d.lv}・RP +${d.rp}`, `New ${d.found} · Lv ↑ ${d.lv} · RP +${d.rp}`)];
}

/**
 * 月次報告・まとめ報告の 1 行（発掘 v2 の 4 段目）：「🌱 復興 N / 4」（ダンジョンが見つかっていれば「・ダンジョン」）と「🏛 展示館：来館 N 人・収入 N G」。
 * どちらも無ければ null。[長い版, スマホの短い版]
 */
export function reviveReportText(r: Pick<Report, 'revive' | 'museum'> & Partial<Pick<Report, 'rebuild'>>): [string, string] | null {
  const long: string[] = [];
  const short: string[] = [];
  // 被災した町の復興（発掘 v2 の 7 段目。ほかのセクタ）：「🏗 復興：タオックス 3 / 8 軒（+2 軒）・売上 N G」
  const rb = rebuildText(r.rebuild);
  if (rb) {
    long.push(rb[0]);
    short.push(rb[1]);
  }
  if (r.revive && r.revive.done > 0) {
    long.push(t(`🌱 復興 ${r.revive.done} / ${r.revive.all}${r.revive.dungeon ? '（4 か所目はダンジョン）' : ''}`, `🌱 Revived ${r.revive.done} / ${r.revive.all}${r.revive.dungeon ? ' (4th: dungeon)' : ''}`));
    short.push(t(`🌱 復興 ${r.revive.done}/${r.revive.all}`, `🌱 Revived ${r.revive.done}/${r.revive.all}`));
  }
  if (r.museum) {
    long.push(t(`🏛 展示館：来館 ${r.museum.visitors.toLocaleString('en-US')} 人・収入 ${r.museum.income.toLocaleString('en-US')} G`, `🏛 Museum: ${r.museum.visitors.toLocaleString('en-US')} visitors · ${r.museum.income.toLocaleString('en-US')} G`));
    short.push(t(`🏛 展示館 ${r.museum.visitors.toLocaleString('en-US')} 人・${r.museum.income.toLocaleString('en-US')} G`, `🏛 Museum ${r.museum.visitors.toLocaleString('en-US')} · ${r.museum.income.toLocaleString('en-US')} G`));
  }
  return long.length ? [long.join(t('　', ' · ')), short.join(t('・', ' · '))] : null;
}

/** 被災した町の復興の行（月次報告）：[長い版, 短い版]。無ければ null */
export function rebuildText(rows: Report['rebuild']): [string, string] | null {
  if (!rows?.length) return null;
  const long = rows.map((x) => {
    const name = sectorDef(x.id).name;
    const plus = x.plus ? t(`（+${x.plus} 軒）`, ` (+${x.plus})`) : '';
    const tail = x.out ? t('・支援金が尽きた', ' · funds ran out') : x.hero == null && x.fixed < x.all ? t('・担当なし', ' · unassigned') : '';
    return t(`🏗 復興：${name} ${x.fixed} / ${x.all} 軒${plus}・売上 ${x.rev.toLocaleString('en-US')} G${tail}`, `🏗 Rebuild: ${name} ${x.fixed} / ${x.all}${plus} · sales ${x.rev.toLocaleString('en-US')} G${tail}`);
  });
  const short = rows.map((x) => `🏗 ${sectorDef(x.id).name} ${x.fixed}/${x.all}${x.plus ? `(+${x.plus})` : ''}` + (x.out ? t('・尽きた', ' · out') : ''));
  return [long.join(t('　', ' · ')), short.join(t('・', ' · '))];
}

// ---------------------------------------------------------------- 発掘作業のまとめ報告（作業のあいだに締めた月）

/** 通算の月 → 年目と月 */
const ym = (month: number) => ({ year: 1 + Math.floor((month - 1) / 12), month: ((month - 1) % 12) + 1 });

/** まとめ報告 1 枚の中身（report.ts の openDigSummary が描く） */
export interface DigSummary {
  /** 「発掘中の報告（1 年目・3 月〜4 月）」 */
  title: string;
  /** 月ごとの売上（小さな棒） */
  months: { month: number; label: string; revenue: number }[];
  /** 期間の売上の合計 */
  total: number;
  /** 順位の変化（作業の前の月 → 最新の月。前が無ければ null） */
  rankFrom: number | null;
  rankTo: number;
  /** 資金（期間のはじめ → 終わり） */
  money: { start: number; end: number } | null;
  /** 今回の出土 */
  got: DigGot;
  /** 期間のうちに制覇した（2 か月続けて 1 位） */
  conquered: boolean;
  /** 期間の売上のうち復刻品のぶん */
  relic: number;
  /** 最新の月の報告（「くわしい報告を見る」・詰まり） */
  latest: Report;
  /** 復興（最新の月）と、期間の展示館の来館・収入の合計（無ければ無い） */
  revive?: Report['revive'];
  museum?: { visitors: number; income: number; value: number };
}
/** 発掘作業のあいだに締めた月（held。古い順・1 か月以上）をまとめる（純粋な関数） */
export function digSummary(s: Pick<P1State, 'reports'>, held: Report[], got: DigGot): DigSummary {
  const first = held[0];
  const latest = held[held.length - 1];
  const a = ym(first.month);
  const b = ym(latest.month);
  const range =
    held.length === 1 || first.month === latest.month
      ? t(`${a.year} 年目・${a.month} 月`, `Y${a.year} · M${a.month}`)
      : a.year === b.year
        ? t(`${a.year} 年目・${a.month} 月〜${b.month} 月`, `Y${a.year} · M${a.month}–${b.month}`)
        : t(`${a.year} 年目・${a.month} 月〜${b.year} 年目・${b.month} 月`, `Y${a.year} M${a.month} – Y${b.year} M${b.month}`);
  const idx = s.reports.indexOf(first);
  const before = idx > 0 ? s.reports[idx - 1] : null;
  return {
    title: t(`発掘中の報告（${range}）`, `Report while digging (${range})`),
    months: held.map((r) => ({ month: r.month, label: t(`${ym(r.month).month} 月`, `M${ym(r.month).month}`), revenue: r.revenue })),
    total: held.reduce((v, r) => v + r.revenue, 0),
    rankFrom: before?.rank ?? null,
    rankTo: latest.rank,
    money: first.money && latest.money ? { start: first.money.start, end: latest.money.end } : null,
    got,
    conquered: held.some((r) => (r.streak ?? 0) >= TOP_STREAK && (!r.goal || r.goal.present)),
    relic: held.reduce((v, r) => v + (r.relic ?? 0), 0),
    latest,
    ...(latest.revive ? { revive: latest.revive } : {}),
    ...(held.some((r) => r.museum) ? { museum: { visitors: held.reduce((v, r) => v + (r.museum?.visitors ?? 0), 0), income: held.reduce((v, r) => v + (r.museum?.income ?? 0), 0), value: latest.museum?.value ?? 0 } } : {}),
  };
}

// ---------------------------------------------------------------- 制覇の条件（発掘 v2 の 5 段目：2 か月続けて 1 位 ＋ 研究成果の発表）

/**
 * 制覇の条件の 1 行（月次報告の KGI のカード・ランドマップ）：[長い版, スマホの短い版]。
 * goal が無い（お題の無いセクタ・以前の報告）は、1 位を 2 か月だけ
 */
/** 発表の条件の進み（Report.goal・clearGoal の形） */
export type GoalLike = { present: boolean; got: number; all: number; res?: [number, number, number] | null };
/**
 * 発表の条件の進み（まだ発表していないとき）：[長い版, 短い版]。「2 / 4 お題・この町で 3 個掘った出土品 1 / 2 種」「2/4・掘 1/2」。
 * Uncommon（res のあるセクタ）だけ、この町で掘った数の条件を足す
 */
export function presentNeedText(g: GoalLike): [string, string] {
  const r = g.res;
  // 発掘 v2 の 7 段目：Uncommon の 2 つ目の条件は「この町の出土品 N 種を、この町で M 個ずつ掘り出す」（r：[いま, 要る種類, 1 種の個数]）
  const long = t(`${g.got} / ${g.all} お題`, `${g.got} / ${g.all} targets`) + (r ? t(`・この町で ${r[2]} 個掘った出土品 ${r[0]} / ${r[1]} 種`, ` · finds dug ${r[2]}× here ${r[0]} / ${r[1]}`) : '');
  const short = `${g.got}/${g.all}` + (r ? t(`・掘 ${r[0]}/${r[1]}`, ` · dug ${r[0]}/${r[1]}`) : '');
  return [long, short];
}
/** 発表の条件がそろっている（お題・Uncommon は研究 Lv も） */
export const presentReady = (g: GoalLike) => g.got >= g.all && (!g.res || g.res[0] >= g.res[1]);
export function clearCondText(streak: number, goal: GoalLike | null | undefined): [string, string] {
  const top = streak >= TOP_STREAK;
  const a = top ? ' ✔' : t(`（いま ${streak} / ${TOP_STREAK}）`, ` (${streak} / ${TOP_STREAK})`);
  const as = top ? '✔' : `${streak}/${TOP_STREAK}`;
  if (!goal || goal.all === 0) return [t(`制覇の条件：1 位を ${TOP_STREAK} か月${a}`, `To conquer: #1 for ${TOP_STREAK} months${a}`), t(`条件：1 位 ${TOP_STREAK} か月 ${as}`, `Goal: #1 × ${TOP_STREAK} ${as}`)];
  const [need, needS] = presentNeedText(goal);
  const b = goal.present ? ' ✔' : ` ${need}`;
  const bs = goal.present ? '✔' : needS;
  return [
    t(`制覇の条件：1 位を ${TOP_STREAK} か月${a}／研究成果の発表${b}`, `To conquer: #1 for ${TOP_STREAK} months${a} / findings presented${b}`),
    t(`条件：1 位 ${TOP_STREAK} か月 ${as}・発表 ${bs}`, `Goal: #1 × ${TOP_STREAK} ${as} · present ${bs}`),
  ];
}

/** 1 位を 2 か月続けたのに発表がまだ（「👑 1 位を守っている（制覇まで：研究成果の発表）」）の一言。発表できるなら町の長へ */
export function clearWaitTip(s: P1State): string | null {
  if (!clearWaiting(s)) return null;
  const g = clearGoal(s);
  if (presentReady(g)) return t('1 位を 2 か月守ったね！ あとは[[町の長]]に研究成果を発表すれば[[制覇]]だよ。', 'Two months at #1! Present your findings to the [[town head]] and the sector is [[yours]].');
  // Uncommon：お題はそろったが、この町で掘った数の条件がまだ
  if (g.got >= g.all && g.res) return t(`1 位を 2 か月守ったね！ 発表には、この町の出土品 ${g.res[1]} 種を[[この町で ${g.res[2]} 個ずつ]]掘り出そう（いま ${g.res[0]} / ${g.res[1]} 種）。荒れ地を掘ろう！`, `Two months at #1! To present, dig up ${g.res[1]} of this town’s finds [[${g.res[2]}× each here]] (now ${g.res[0]} / ${g.res[1]}). Keep digging!`);
  return t(`1 位を 2 か月守ったね！ [[制覇]]にはこのセクタの研究成果の発表も要るよ（${presentNeedText(g)[0]}）。荒れ地を掘ろう！`, `Two months at #1! To [[conquer]] you also need to present this sector’s findings (${presentNeedText(g)[0]}). Go dig!`);
}

