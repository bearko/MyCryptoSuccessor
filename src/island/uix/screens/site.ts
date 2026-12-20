/**
 * 束 R（R9a）：置くモード（お店）の「場所の見込み」の札。前は見込みと 5 行（近くの家・商圏の取り分・他社から奪う・競合・食い合い・工房から）を並べていた。
 * いまは 見込みの数字 1 つ ＋ いちばん気にしてほしい行の印 1 つ ＋「？」（くわしい表は説明の窓）。数字と計算は p1/main.ts の siteCard のまま
 */
import { el } from '../dom';
import { uxLamp } from '../parts';
import { uxHelp } from '../win';
import type { SiteView } from './w-slots';

const RANK = { bad: 3, warn: 2, good: 1, '': 0 } as const;

export function siteUx(v: SiteView): HTMLElement[] {
  // いちばん気にしてほしい行（悪い → 注意 → 良い）
  const top = [...v.rows].sort((a, b) => RANK[b.tone] - RANK[a.tone])[0];
  const lamp = top && top.tone ? el(`p.uxw-site-l.is-${top.tone}`, uxLamp(top.tone === 'good' ? 'good' : top.tone === 'bad' ? 'bad' : '', true), el('span', top.label), el('b', top.value)) : null;
  const help = uxHelp(v.head, [], { facts: v.rows.slice(0, 5).map((r) => [r.label, r.value] as [string, string]) });
  help.classList.add('uxw-site-help');
  const c = el('div.isl-site.uxw-site', v.say, el('div.isl-site-head', el('small', v.head), el('b', v.value), help), lamp);
  return [c];
}
