/**
 * 束 Q（W2C・所見 R6-17）：古い月次報告を軽くする（DOM なし：model.ts の月の締めと読み込み・テストが使う）。
 * 直近 REPORT_KEEP か月は全部持ち、それより前は見出しの数字（推移のグラフ・ランキング・決算が見るもの）だけにする。
 * セーブの版は上げない（消すのは無くてよい項目だけ）。何度かけても同じ。
 */
import type { P1State, Report } from './model';

export const REPORT_KEEP = 12;
/** 古い月に残す項目（推移・順位・資金・費用・流れ・ゴール・置き場所の記録） */
const HEAD: readonly (keyof Report)[] = ['month', 'revenue', 'bySeries', 'area', 'news', 'profit', 'rank', 'streak', 'money', 'costs', 'brand', 'brandEnd', 'relic', 'flow', 'goal', 'bottleneck', 'items', 'cash', 'pool', 'stall'];

/** 見出しの数字だけの報告（同じ物を返すことがある） */
export function slimReport(r: Report): Report {
  const out = {} as Record<string, unknown>;
  for (const k of HEAD) if (r[k] !== undefined) out[k] = r[k];
  // 型で必ずある項目は、無くても空で持つ
  out.bySeries ??= {};
  out.area ??= [];
  out.news ??= [];
  return out as unknown as Report;
}
/** 直近 REPORT_KEEP か月より前の報告を軽くする */
export function slimReports(s: Pick<P1State, 'reports'>): void {
  const n = s.reports.length - REPORT_KEEP;
  for (let k = 0; k < n; k++) {
    const r = s.reports[k];
    if (Object.keys(r).some((x) => !HEAD.includes(x as keyof Report))) s.reports[k] = slimReport(r);
  }
}
