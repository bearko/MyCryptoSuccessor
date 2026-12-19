/**
 * 束 Q（W2I・R4-02）：下の帯のサブタブの画面を開く（main.ts の openDef から 1 行で呼ぶ）。
 * - 部分が 1 つ・チュートリアルのあいだ：その画面をそのまま開く（チュートリアルのあいだは たたまない：教える画面を変えない）。
 * - 部分が 2 つ以上：まとめた画面（p1/screens.ts の openTogether）。部分は 1 度に 1 つ・切り替えの行で選ぶ。
 * 開く画面には id を渡し、描くたびに たたむ（uix/screens/fold.ts の決まり）。
 */
import { partShort, type ScreenId } from './menus';
import { openTogether, withScreenId, type Ctx } from './screens';

export function openParts(ctx: Ctx, title: string, ids: ScreenId[], run: (id: ScreenId) => void, part: ScreenId | null, tut: boolean) {
  if (tut || ids.length === 1) {
    const id = part && tut ? part : ids[0];
    return withScreenId(tut ? null : id, () => run(id));
  }
  openTogether(
    ctx,
    title,
    ids.map((p) => () => run(p)),
    Math.max(0, ids.indexOf(part ?? ids[0])),
    { ids, labels: ids.map(partShort), explicit: !!part },
  );
}
