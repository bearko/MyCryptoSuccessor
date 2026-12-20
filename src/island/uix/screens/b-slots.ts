/**
 * 段 UIX3b：事業の新しい画面（調達・お店の札・サプライチェーン・BOM・販売管理・在庫・商圏と関税・問い合わせ・宣伝・市場調査）の差し込み口
 * （docs/ISLAND_UIX.md「画面：調達」ほか）。切のときは何も入っていない（呼ぶ側は `if (uxb.x) return uxb.x(...)` と書く：今の画面がそのまま開く）。
 * 入のときだけ、b-boot.ts（s-boot.ts の install から呼ぶ）が中身を入れる。型だけを読むので、切のときも増えるのは数行ぶん。
 */
import type { Move } from '../../p1/planmoves';
import type { CsHooks } from '../../p1/csui';
import type { Ctx } from '../../p1/screens';
import type { TradeCmp } from '../../p1/tariffui';
import type { Sku } from '../../p1/data';
import type { Plan } from '../../p1/plan';
import type { OneShelf, ShelfPick } from '../../p1/stock';
import type { RescueView } from '../../p1/rescueui';
import type { CapitalView } from '../../p1/capitalui';
import type { TplView } from './template';
import type { SurplusView } from './surplus';
import type { BrandView } from './brand';
import type { P1State } from '../../p1/model';

export interface UxbScreens {
  /** 調達 */
  buy?: (ctx: Ctx) => void;
  /**
   * 束 Q（W1A）：実行の前の確かめ 1 枚（uix/screens/moveconfirm.ts）。moves：見くらべる手（先頭が選んである手。別の道・ほかの手を並べる）。
   * run：「この案を実行」を押した・go：その手の画面へ行く（実行できない手）
   */
  moveConfirm?: (ctx: Ctx, moves: Move[], hooks: { run: (m: Move) => void; go: (m: Move) => void }) => void;
  /** 束 Q（W3A）：前の町の型で開業の 1 枚（uix/screens/template.ts。中身は p1/templateui.ts） */
  template?: (ctx: Ctx, v: TplView) => void;
  /** 束 Q（W3A）：余った資金の行き先（uix/screens/surplus.ts。中身は p1/surplusui.ts） */
  surplus?: (ctx: Ctx, v: SurplusView) => void;
  /** お店の札 */
  shop?: (ctx: Ctx, uid: number) => void;
  /** サプライチェーン（breakdown：④ 販売の内訳を開いた状態で） */
  supply?: (ctx: Ctx, opt: { breakdown?: boolean }) => void;
  /** 素材 → 商品（BOM）・販売管理・宣伝広報 */
  bom?: (ctx: Ctx) => void;
  sales?: (ctx: Ctx) => void;
  ads?: (ctx: Ctx) => void;
  /** 市場調査（市場データ） */
  data?: (ctx: Ctx) => void;
  /** 問い合わせ・顧客満足度・市場の見通し・広報と企業の格 */
  inbox?: (ctx: Ctx, hooks: CsHooks) => void;
  sat?: (ctx: Ctx, hooks: CsHooks) => void;
  forecast?: (ctx: Ctx, hooks: { skills?: () => void; ads?: () => void }) => void;
  pr?: (ctx: Ctx, hooks: CsHooks) => void;
  /** 営業：商圏の取り合い */
  trade?: (ctx: Ctx, hooks: { areaView: () => void; panels: () => void }) => void;
  /** となり町の取り寄せの比べ（関税）の札 */
  tradeCmp?: (c: TradeCmp) => HTMLElement;
  /** まとめた画面の器（中身を描いたあと）：部分の切り替えの行（いまの部分が沈む）。focus：いま見せている部分の番号 */
  together?: (body: HTMLElement, focus: number) => void;
  /** 束 Q（W2I）：長い画面をたたむ（uix/screens/fold.ts）。描くたびに呼ぶ。id：画面（p1/menus.ts の ScreenId） */
  fold?: (ctx: Ctx, host: HTMLElement, id: string) => void;
  /** 在庫を優先して売りさばく（お店の方針の段を選ぶ引き出し） */
  clear?: (ctx: Ctx, uid: number, hero: number | null, done: () => void) => void;
  /** 棚が 1 段のお店の 3 択 */
  shelfChoice?: (ctx: Ctx, plan: Plan, gate: OneShelf[], go: (p: Plan | null, pick: ShelfPick) => void) => void;
  /** 商品のランクアップ（Common → Uncommon） */
  rankUp?: (ctx: Ctx, x: Sku, worker: number | null, onMake: (u: Sku) => void, closeParent?: () => void) => void;
  /** 束 R（R5a）：ブランド力（uix/screens/brand.ts。中身は p1/brandui.ts の brandView を描くたびに作る） */
  brand?: (ctx: Ctx, mk: (s: P1State) => BrandView) => void;
  /** 資金が 0 を切った月の「立て直す」札（束 Q・R2-04） */
  rescue?: (ctx: Ctx, v: RescueView) => void;
  /** 束 Q・W4C：Legendary の都の 3 幕の総力戦の札（mode：report＝部長の 3 行の報告から）・都に着いたときの揺れと「残ったもの＝全部」 */
  capital?: (ctx: Ctx, v: CapitalView, mode: 'main' | 'report') => void;
  capitalQuake?: (ctx: Ctx, kept: { money: string; staff: number; skills: number; towns: number }, done: () => void) => void;
}
// 入れ物は uix/hooks.ts に置く（理由はそこに）。ここは型と、同じ物の名前だけ
export { uxbSlots as uxb } from '../hooks';
