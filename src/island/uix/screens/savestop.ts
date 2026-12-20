/**
 * 束 Q（R7-03・R7-05・R7-07）：セーブを守るために止める札（docs/ISLAND_UIX.md「画面：セーブを守る札」）。
 * - newer：版が新しいセーブ（差し戻し・古い束を持ったままの端末）。読まず・上書きせずに止める
 * - other：別の画面（タブ・ホーム画面のアプリ）で続きが遊ばれた。この画面は保存を止める
 * - error：毎コマの処理で問題が起きた。保存を止め、最後に保存したところから続ける
 * 本体（p1/main.ts）は保存を止めて、これを 1 行で呼ぶ。主のキーは「読み直す」。地図の上を覆い、下は押せない。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxKey, uxPlate, uxTape } from '../parts';
import './savestop.css';

import type { SaveStopKind } from '../../p1/savekeep';

const TEXT: Record<SaveStopKind, () => [string, string]> = {
  newer: () => [
    t('新しいバージョンのセーブです', 'This save is from a newer version'),
    t('このセーブは、いま開いているゲームより新しいバージョンで保存されています。セーブはそのまま残してあります。ページを読み直すと、新しいバージョンで続きから遊べます。', 'This save was made by a newer version of the game. It has been kept as is. Reload the page to continue with the newer version.'),
  ],
  other: () => [
    t('別の画面で続きが遊ばれました', 'The game was played on another screen'),
    t('同じゲームを別のタブかアプリで開いて、そちらで続きを遊んだようです。こちらの画面は進んだ分を消さないように保存を止めました。読み直すと、いちばん進んだところから続けられます。', 'It looks like the game was continued in another tab or app. This screen stopped saving so that progress is not lost. Reload to continue from the latest point.'),
  ],
  error: () => [
    t('問題が起きました', 'Something went wrong'),
    t('ゲームの計算で問題が起きたので、時間を止めました。セーブは最後に保存したところで残してあります。読み直すと、そこから続けられます。', 'A problem occurred in the game, so time was stopped. Your save is kept as of the last time it was saved. Reload to continue from there.'),
  ],
};

let shown: HTMLElement | null = null;
/** 札を出す（もう出ていれば出し直さない）。reload：読み直す */
export function openSaveStop(kind: SaveStopKind, reload: () => void): HTMLElement {
  if (shown?.isConnected) return shown;
  const [title, body] = TEXT[kind]();
  const box = el('div.uxs-stop.ux-root', { role: 'alertdialog', 'aria-modal': 'true', 'data-kind': kind },
    uxPlate('uxs-stop-plate', uxTape(title, 'amber'), el('p.uxs-stop-text', body), uxKey(t('読み直す', 'Reload'), () => reload(), { kind: 'main', big: true })));
  document.body.append(box);
  shown = box;
  return box;
}
