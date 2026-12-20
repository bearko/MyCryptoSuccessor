/**
 * 束 R（R5a）：ブランド力（docs/ISLAND_UIX.md「窓の階層」）。中身は本体（p1/brandui.ts の brandView）から受け取る（ここは本体を読まない）。
 * 1 段目：要点「★ 399」と「？」／行：炎上（あるときだけ）・売り場の強さ・上限・企業の格・推移・開くスキル・最近の動き。
 * 2 段目：行を押すと説明の窓（1〜2 文・数字の表・推移は縦の棒）。上がるとき・下がるときの決まりは「？」へ。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxpBars, uxpNum } from '../sparts';
import { uxHelp, uxInfo, uxRow, uxRows } from '../win';
import { sheet } from './b-kit';
import { kIcon } from './k-icons';
import { LITE } from './d-kit';
import './brand.css';
import type { Ctx } from '../../p1/screens';
import type { P1State } from '../../p1/model';

export interface BrandView {
  v: number;
  cap: number;
  /** 次の上限（上のランクの町に出店すると） */
  capNext: { tier: string; cap: number } | null;
  /** いまの上限を決めているランク */
  tier: string;
  /** 売り場の強さ（%）といまの最大 */
  pull: number;
  pullMax: number;
  grade: string;
  gradeNext: { name: string; need: number } | null;
  /** 月の締めごとの値（est：記録の無い月をさかのぼった値） */
  hist: { label: string; v: number; est: boolean }[];
  skills: { name: string; need: number; on: boolean }[];
  /** 上がるとき・下がるとき（「？」の窓） */
  how: string[];
  log: { d: number; why: string }[];
  flame: 'fire' | 'warn' | 'done' | null;
  /** 炎上の札（今の csui.ts の札。押すと開く説明の窓に入れる） */
  flameCard: () => HTMLElement | null;
}

const sg = (d: number) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0');
const star = (n: number) => `★ ${n}`;

export function openBrandUx(ctx: Ctx, mk: (s: P1State) => BrandView) {
  sheet(ctx, t('ブランド力', 'Brand power'), null, 'uxb-brand', (host) => {
    const v = mk(ctx.s());
    const ico = (n: string, color?: string) => kIcon(n, { ...LITE, ...(color ? { color } : {}), scale: 2 });
    // 要点：いまのブランド力（★）と「？」
    host.append(el('div.uxb-brand-top', uxpNum(star(v.v), 'uxb-brand-big'), uxHelp(t('ブランド力', 'Brand power'), v.how)));
    const rows: HTMLElement[] = [];
    // 炎上（あるときだけ。いちばん上。押すと今の札＝お詫びの告知・火消し のキーつき）
    if (v.flame) {
      const fire = v.flame === 'fire';
      rows.push(
        uxRow({
          ico: ico(fire ? 'fire' : 'warn', fire || v.flame === 'warn' ? '#ff6a4a' : undefined),
          name: fire ? t('炎上中', 'Backlash') : v.flame === 'done' ? t('炎上のおそれ（済）', 'Backlash risk (handled)') : t('炎上のおそれ', 'Backlash risk'),
          lamp: v.flame === 'done' ? 'good' : { kind: 'bad', on: true, blink: true },
          cls: 'uxb-brand-flame',
          attrs: { 'data-focus': fire ? 'flame' : 'flame-warn' },
          onPick: (row) => {
            const info = uxInfo({ title: fire ? t('炎上中', 'Backlash') : t('炎上のおそれ', 'Backlash risk'), long: true, cls: 'is-tall uxb-brand-fi', from: row });
            const c = v.flameCard();
            if (c) info.body.append(c);
          },
        }),
      );
    }
    rows.push(
      uxRow({
        ico: ico('shop'),
        name: t('売り場の強さ', 'Shop pull'),
        value: `+${v.pull}%`,
        onPick: (row) =>
          uxInfo({
            ico: 'shop',
            title: t('売り場の強さ', 'Shop pull'),
            lines: [t('ブランド力が高いほど、お店にお客さんが寄る。', 'Higher brand pulls more shoppers into your shops.')],
            facts: [
              [t('いま', 'Now'), `+${v.pull}%`],
              [t('最大', 'Max'), `+${v.pullMax}%`],
            ],
            from: row,
          }),
      }),
      uxRow({
        ico: ico('up'),
        name: t('上限', 'Cap'),
        value: star(v.cap),
        lamp: v.v >= v.cap ? { kind: 'bad', on: true, text: t('上限', 'Max') } : null,
        onPick: (row) =>
          uxInfo({
            ico: 'up',
            title: t('上限', 'Cap'),
            lines: v.capNext ? [t(`${v.capNext.tier} の町に出店すると ${star(v.capNext.cap)} に上がる。`, `Opens up to ${star(v.capNext.cap)} once you open in a ${v.capNext.tier} town.`)] : [],
            facts: [
              [t('いま', 'Now'), star(v.v)],
              [t('上限', 'Cap'), star(v.cap)],
              [t('ランク', 'Rank'), v.tier],
            ],
            from: row,
          }),
      }),
      uxRow({
        ico: ico('crown'),
        name: v.grade,
        value: v.gradeNext ? t(`あと ${v.gradeNext.need}`, `${v.gradeNext.need} to go`) : null,
        onPick: (row) =>
          uxInfo({
            ico: 'crown',
            title: t('企業の格', 'Standing'),
            lines: v.gradeNext ? [t(`次は「${v.gradeNext.name}」。`, `Next: “${v.gradeNext.name}”.`)] : [],
            facts: [[t('いま', 'Now'), v.grade], ...(v.gradeNext ? [[t('次まで', 'To next'), `★ ${v.gradeNext.need}`] as [string, string]] : [])],
            from: row,
          }),
      }),
    );
    // 推移（月の締め）：先月からの増減 → 縦の棒
    if (v.hist.length >= 2) {
      const d1 = v.hist[v.hist.length - 1].v - v.hist[v.hist.length - 2].v;
      rows.push(
        uxRow({
          ico: ico('chart'),
          name: t('推移', 'Trend'),
          value: sg(d1),
          onPick: (row) => {
            const info = uxInfo({ ico: 'chart', title: t('ブランド力の推移', 'Brand by month'), lines: [t(`月の締めの値。上限は ${star(v.cap)}。`, `Value at each close. Cap ${star(v.cap)}.`)], from: row, cls: 'is-tall' });
            const b = uxpBars(
              v.hist.map((x, k) => ({ label: x.label, value: x.v, text: String(x.v), kind: k === v.hist.length - 1 ? 'main' : x.est ? 'dash' : '' })),
              { height: 132, cls: 'uxb-brand-trend', max: Math.max(v.cap, ...v.hist.map((x) => x.v)) },
            );
            b.el.style.minWidth = `${v.hist.length * 52}px`;
            const g = el('div.uxb-brand-graph', b.el);
            info.body.append(g);
            requestAnimationFrame(() => (g.scrollLeft = g.scrollWidth));
          },
        }),
      );
    }
    // ブランド力で開くスキル：開いた数 / 全部 → 表（名前・要るブランド力）
    if (v.skills.length) {
      const on = v.skills.filter((x) => x.on).length;
      rows.push(
        uxRow({
          ico: ico('star'),
          name: t('開くスキル', 'Skills'),
          value: `${on}/${v.skills.length}`,
          onPick: (row) =>
            uxInfo({
              ico: 'star',
              title: t('ブランド力で開くスキル', 'Skills unlocked by brand'),
              lines: [t('届くと、スキルツリーで取れる。', 'Once reached, take them in the skill tree.')],
              facts: v.skills.map((x) => [x.name, x.on ? t('済', 'Open') : star(x.need)] as [string, string]),
              from: row,
            }),
        }),
      );
    }
    // 最近の動き：いちばん新しい増減 → 表（理由・増減。新しい順に 5 つ）
    const last = v.log[v.log.length - 1];
    rows.push(
      uxRow({
        ico: ico('list'),
        name: t('最近の動き', 'Recent'),
        value: last ? sg(last.d) : null,
        dim: !last,
        onPick: (row) =>
          uxInfo({
            ico: 'list',
            title: t('最近の動き', 'Recent changes'),
            lines: last ? [] : [t('最初の売上や依頼の達成で上がる。', 'Your first sale or request will raise it.')],
            facts: v.log
              .slice(-5)
              .reverse()
              .map((e) => [e.why, sg(e.d)] as [string, string]),
            from: row,
          }),
      }),
    );
    host.append(uxRows(rows));
  });
}
