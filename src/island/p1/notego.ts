/**
 * 束 Q（W3A）：月次報告の 1 枚に足した行（p1/monthsum.ts の monthNoteHooks）のキーの行き先。
 * 行の鍵（'surplus' ほか）→ 開く画面。画面を持つモジュール（本体 main.ts）が起動のときに登録する（報告の画面は本体を読まない）。
 */
import type { Ctx } from './screens';

export const NOTE_GO: Record<string, (ctx: Ctx) => void> = {};
export function noteGo(ctx: Ctx, go: string) {
  NOTE_GO[go]?.(ctx);
}
