/**
 * 段 UIX3w：世界の場面（町の制覇・ランドマップと進出・発掘）の新しい画面の差し込み口（docs/ISLAND_UIX.md「画面：町の制覇」ほか）。
 * 切のときは何も入っていない（呼ぶ側は `if (uxw.x) return uxw.x(...)` と書く：今の画面がそのまま開く）。
 * 入のときだけ、w-boot.ts（s-boot.ts から呼ぶ。動的に読む）が中身を入れる。型だけを読むので、切のときも数行ぶんしか増えない。
 */
import type { SectorState } from '../../p1/company';
import type { Tier } from '../../p1/data';
import type { DigStatus } from '../../p1/digview';
import type { DigHit } from '../../p1/model';
import type { Ctx } from '../../p1/screens';

/** 押せる選択肢（今の modal() の actions と同じ形：字・押したとき・class。'is-on' が主役） */
export type UxwAct = [string, () => void, string?];

/** 研究成果の発表・調査依頼状・制覇の発表（p1/main.ts の showLetter が出していた中身） */
export interface LetterView {
  /** 窓を入れる所（#isl-ui） */
  host: HTMLElement;
  /** 今回の研究ポイント */
  rp: number;
  /** 受け取った調査依頼状（無ければ null） */
  letter: Tier | null;
  /** 「Uncommon の調査依頼状」 */
  letterName: string;
  /** 調査依頼状の絵（今の仮の絵。128px） */
  letterIcon: HTMLElement | null;
  /** 「町の長 ○○より」（町の長がいないときは空） */
  from: string;
  /** この発表で制覇した */
  conquered: boolean;
  /** 町の名前 */
  town: string;
  /** 見出し（今の窓の題。絵文字つき：新しい画面で外す） */
  title: string;
  /** 制覇の条件の 2 行（「2 か月続けて 1 位」「研究成果の発表」） */
  conds: string[];
  /** マインちゃんのひと言（[[ ]] で囲んだ言葉は強調） */
  say: string;
  /** カットインに立つヒーロー（自社の 1 人目。いなければ町の長）の絵を作る */
  hero: ((size: number) => HTMLElement) | null;
  /** 今の選択肢（押すと窓を閉じてから動く。初めての制覇なら、お祝いの窓へ続く） */
  actions: UxwAct[];
  /** 今の花火（ドットの効果）。札が出たときに鳴らす */
  fx: () => void;
  /** 束 Q（W2D）：短い版（判定の待ちなし・カットイン 1.2 秒）。3 つ目の町から・設定の「演出の長さ：短く」は 1 回目から */
  short?: boolean;
}

/** お祝いの窓（フェーズ 1 クリア・ランド制覇）。p1/main.ts の clearModal・sectorChecks が出していた中身 */
export interface CheerView {
  host: HTMLElement;
  /** 'clear'：初めての制覇／'land'：ランクのランドを全部制覇 */
  kind: 'clear' | 'land';
  title: string;
  /** 本文（[[ ]] は強調） */
  say: string;
  /** 添える数字（「ブランド力 +N」） */
  bonus?: { label: string; n: number };
  actions: UxwAct[];
}

/**
 * 束 Q（W2D）：お祝いの札（大の段）。採用・新しい部門・はじめての売上・エリア 1 位・トロフィー・教え（W4T）が同じ器を使う。
 * 渡すのは 種類・題・顔・ひと言・判の字・主のキーだけ（見た目は uix/screens/cheer.ts）
 */
export interface CelebrateView {
  host: HTMLElement;
  /** 種類（CSS の目印 uxw-cel--<kind>）：'hire'・'dept'・'firstSale'・'areaTop'・'trophy'・'lesson' ほか */
  kind: string;
  title: string;
  /** 題の上の小さな帯（「新しい部門」など） */
  tape?: string;
  /** 立ち絵（64px の升の絵。p1/ui.ts の heroIcon など）。板の上に立つ */
  face?: HTMLElement | null;
  faceScale?: 1 | 2 | 3;
  /** 話す人の名前（吹き出しの帯） */
  who?: string;
  /** ひと言（[[ ]] は強調。1 秒で読める長さ） */
  say: string;
  /** 声（音の口 blip の voice） */
  voice?: number;
  /** 判の字（「採用」「開設」「達成」…） */
  stamp: string;
  /** 「できるようになること」など（2 行まで） */
  lines?: string[];
  /** 札の色（部門の色など） */
  color?: string;
  /** 題の左の絵（uxIcon の名前） */
  icon?: string;
  /** 主のキー（押すと閉じてから動く） */
  main?: { label: string; fn: () => void };
  /** この ms で自分から閉じる（止めない札） */
  auto?: number;
  /** 時間を止める（.isl-modal を付ける） */
  modal?: boolean;
  /** 紙ふぶき（既定は出す） */
  party?: boolean;
  onClose?: () => void;
}

/** となりの町の窓（境界の町の名前・縮小の札から。p1/main.ts の openSectorCard が出していた中身） */
export interface SectorCardView {
  host: HTMLElement;
  id: string;
  state: SectorState;
  /** 進出の決め方（world.ts の advanceOf：go・move・short・rankup・letter・locked） */
  kind: 'go' | 'move' | 'short' | 'rankup' | 'letter' | 'locked';
  fee: number;
  money: number;
  /** 進出できない理由（今の文） */
  why: string;
  rivals: number;
  /** 需要の多い商品（絵と名前） */
  hot: { icon: HTMLElement; name: string }[];
  /** 進出・移動する（今の動き。窓は先に閉じる） */
  go: () => void;
}

/** 発掘終了の札（p1/digui.ts の showEndCard が出していた中身） */
export interface DigEndView {
  /** 今回の出土の数字（名前・値。「+9」「0」） */
  lines: [string, string][];
  /** 見つけた出土品（見つけた順） */
  finds: { kind: string; rank: string; icon: HTMLElement; tag: string; name: string; rp: number; recipe: boolean; big: boolean; first: boolean; note: string; read: (() => void) | null }[];
  bombs: number;
  /** ダンジョン：いちばん深い層・新記録か */
  deep: { deep: number; record: boolean } | null;
  /** 掘りきったときのひと言（無ければ空） */
  note: string;
  /** 新しいレシピ（復刻品） */
  recipes: { icon: HTMLElement; name: string; note: string; series: { text: string; good: boolean } | null; make: () => void }[];
  /** 次の強化のおすすめ */
  rec: { text: string; go: () => void } | null;
  /** 選択肢（月次報告へ／もう一度・町に戻る） */
  acts: UxwAct[];
  /** 選択肢を出したとき */
  shown: () => void;
  /** 何も出なかったとき：6 秒たったら呼ぶ（町に戻る） */
  auto: (() => void) | null;
}
/** 発掘の画面への差し込み（今の画面の要素 el＝.isl-dig に、管制卓の帯・計器・手応えを足す） */
export interface DigUx {
  /** 画面を作った直後 */
  open: (el: HTMLElement) => void;
  /** 帯・道具・壁を描き直したあと */
  sync: (el: HTMLElement, st: DigStatus, o: { run: boolean; over: boolean }) => void;
  /** 毎コマ：残り時間（作業の外は null） */
  timer: (el: HTMLElement, rb: { sec: string; frac: number; warn: boolean; tick: boolean } | null) => void;
  /** 打った（はがれた・出てきた）。big：いちばん大きい演出の種類 */
  hits: (el: HTMLElement, hits: DigHit[], cellAt: (x: number, y: number) => HTMLElement | null, big: string | null) => void;
  /** 発掘終了の札 */
  end: (el: HTMLElement, v: DigEndView) => void;
  /** 閉じる */
  close: (el: HTMLElement) => void;
}

/** ランクが上がる進出のあとの、災害と徴収の演出（p1/disaster.ts の playDisaster が出していた中身） */
export interface DisasterView {
  host: HTMLElement;
  /** 被災した町（ランクの字と色・絵・廃墟の数） */
  towns: { id: string; name: string; tier: string; color: string; icon: string; ruins: number }[];
  /** 徴収額・支度金 */
  levy: number;
  grant: number;
  /** 行き先の町とランクの名前 */
  to: { name: string; tierName: string };
  /** 何回めの災害か（協定書の「第 N 回」） */
  nth: number;
  /** 残ったもの：研究ポイント・ヒーローの数・引き継いだ研究パネルの数・運んだ骨董の数 */
  kept: { rp: number; heroes: number; panels: number; antiques: number; /** 束 Q（W4T）：受け継いだ教え（偉人の教え＋町の教え。会社のもので、災害でも残る） */ lessons?: number };
  /** 店の名前（まだ決めていなければ null：協定書のサインの前に入力する） */
  storeName: string | null;
  defaultName: string;
  /** 店の名前の決まり（幅 16 まで） */
  fitName: (x: string) => string;
  nameWidth: (x: string) => number;
  nameMax: number;
  /** 店の名前を決めた（セーブに残す） */
  setName: (name: string) => void;
  /** 今のドットの雨と稲光（町の札の帯に降らせる）。出せたら true */
  rain: (map: HTMLElement, host: HTMLElement) => boolean;
  /** 終わった（演出を見た印を付けて保存し、到着の案内へ） */
  done: () => void;
  /**
   * 束 Q（W4S）：世界の理由と人の声（無くてよい）。storm：町の人の言い伝え（災害の段の題の下）・damage：見習いの 1 行（被害の段）・
   * notice：ランド復興局の役人の 1 行（通知の紙の上）。hero：顔に使うヒーローの id
   */
  voice?: { storm?: string; damage?: DsVoice; notice?: DsVoice };
}
/** 束 Q（W4S）：災害の演出の中で話す人の 1 行 */
export interface DsVoice {
  name: string;
  hero: number;
  text: string;
}
/** 「〇〇への道が開いた！」のお知らせ（p1/landui.ts の startMove が出していた文） */
export interface RoadView {
  host: HTMLElement;
  /** 今の文（そのまま出す） */
  text: string;
  /** 開いた町の名前 */
  names: string[];
}

/** 束 R（R6b）：研究ノートの出土品の 1 つ（一覧は絵・名前・研究 Lv、押すと説明の窓） */
export interface NoteItemView {
  name: string;
  known: boolean;
  topic: boolean;
  lv: number;
  /** 掘った数 */
  n: number;
  /** 次の Lv まであと何個（上限・最大なら null） */
  left: number | null;
  capped: boolean;
  max: boolean;
  /** 復刻品の 1 行・売れるシリーズの 1 行（[文, よい]） */
  relic: [string, boolean] | null;
  series: [string, boolean] | null;
  ico: (size: number) => HTMLElement;
}
/** 束 R（R6b）：研究ノートの石板の 1 枚 */
export interface NoteTabletView {
  title: string;
  read: boolean;
  text: string;
  /** ノウハウの一節と、その一言（開いた経営方針） */
  know: string | null;
  knowLine: string | null;
  policy: string | null;
  policyOpen: boolean;
  ico: (size: number) => HTMLElement;
}
/** 束 R（R6b）：研究ノート（一覧の窓 → 説明の窓） */
export interface NotesView {
  found: number;
  all: number;
  tablets: number;
  allTablets: number;
  questions: { text: string; done: boolean }[];
  ayumi: (() => void) | null;
  rpStack: () => HTMLElement;
  study: () => HTMLElement;
  /** reach：いまのランクまでの町（まだ出店していなくても、選ぶ窓の「ほかの町」に出す） */
  tabs: { id: string; name: string; here: boolean; visited: boolean; reach: boolean; on: boolean; pick: () => void }[];
  /** ダンジョンのタブ（無ければ null） */
  dungeon: { note: string; groups: { title: string; ranks: { label: string; tier: string; items: NoteItemView[] }[] }[] } | null;
  topics: NoteItemView[];
  finds: NoteItemView[];
  tabletsHere: NoteTabletView[];
  /** 発掘に戻る（発掘場から開いたとき） */
  back: (() => void) | null;
  /** まだ出店していない町のタブ */
  far: boolean;
}

/** 束 R（R9a）：置くモードの「場所の見込み」（お店）。行は 5 つまで（名前・値・良し悪し） */
export interface SiteView {
  /** チュートリアルの一言（rich の字） */
  say: HTMLElement | null;
  /** 見込みの見出し（「ランタンの見込み」）と数字（「月 275 個」） */
  head: string;
  value: string;
  rows: { label: string; value: string; tone: '' | 'good' | 'warn' | 'bad' }[];
}
export interface UxwScreens {
  /** 束 R（R9a）：置くモードの場所の見込み（数字 1 つと印。くわしくは「？」の窓） */
  site?: (v: SiteView) => HTMLElement[];
  /** 束 R（R6b）：研究ノートの中身（器は今の札） */
  notes?: (body: HTMLElement, v: NotesView) => void;
  /** 研究成果の発表・調査依頼状・制覇 */
  letter?: (v: LetterView) => void;
  /** お祝いの窓 */
  cheer?: (v: CheerView) => void;
  /** 束 Q（W2D）：お祝いの札（大の段）・小さな札・町に着いた名札 */
  celebrate?: (v: CelebrateView) => { close: () => void };
  cheerMini?: (v: { host: HTMLElement; text: string; icon?: string; color?: string; ms?: number; go?: () => void }) => { close: () => void };
  townPlate?: (v: { host: HTMLElement; name: string; rank: string; color: string; line: string; face?: HTMLElement | null; ms: number; onSkip: () => void }) => { close: () => void };
  /** ランドマップ */
  land?: (ctx: Ctx) => void;
  /** 束 Q（W7F）：次にランドマップを開いたとき、この町を選んだ状態にする（次の一手の行「◯◯に進出する」から） */
  landPick?: (id: string) => void;
  /** ランクが上がる進出の確かめ */
  rankUp?: (ctx: Ctx, target: string) => void;
  /** となりの町の窓 */
  sectorCard?: (v: SectorCardView) => void;
  /** 発掘の画面 */
  dig?: DigUx;
  /** 災害と徴収の演出 */
  disaster?: (v: DisasterView) => void;
  /** 「道が開いた」のお知らせ */
  road?: (v: RoadView) => void;
  /** 地図の上の札（縮小の札）・となりの町の吹き出し：今の要素の絵文字をドットの絵に替える（見た目は CSS で着せ替える） */
  deco?: (e: HTMLElement, kind: 'badge' | 'pop') => void;
}
// 入れ物は uix/hooks.ts に置く（理由はそこに）。ここは型と、同じ物の名前だけ
export { uxwSlots as uxw } from '../hooks';
