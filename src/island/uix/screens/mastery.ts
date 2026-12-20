/**
 * 束 R（R9c）：奥義と掛け合わせの予告を、説明の窓の「数字の表」（名前 → 効果）で出す。
 * 今までは 1 本ずつ文（「奥義 1：…（準備中）」）を並べていて、窓が 120〜160 字になっていた。
 * 文そのものは変えない：最初の「：」の前を名前、うしろを効果にし、うしろの括弧書き（準備中・両方の理解度 N）は外す
 * （窓の題が「（予告）」なので、準備中は題で分かる）。表は 5 行まで（uxFacts）。
 */
import { t } from '../../../i18n';
import { noEmoji } from './k-icons';

/** 「名前：効果（括弧書き）」→ [名前, 効果]。「：」が無ければ [ '', 文 ] */
export function masterySplit(line: string): [string, string] {
  const s = noEmoji(line).trim();
  const m = s.match(/^([^：:]{1,40})[：:]\s*(.+)$/);
  const head = m ? m[1].trim() : '';
  let body = (m ? m[2] : s).trim();
  // うしろの括弧書き（準備中・理解度）を外す
  body = body.replace(/\s*[（(][^（）()]*(準備中|coming soon)[^（）()]*[）)]\s*$/i, '').trim();
  return [head, body];
}

/** 説明の窓の数字の表にする（5 行まで）。掛け合わせの名前は「A × B」のまま */
export function masteryFacts(lines: readonly string[]): [string, string][] {
  return lines
    .filter(Boolean)
    .flatMap((l) => l.split('\n'))
    .filter((l) => l.trim())
    .map(masterySplit)
    .map(([k, v]) => [k || t('予告', 'Preview'), v] as [string, string])
    .slice(0, 5);
}
