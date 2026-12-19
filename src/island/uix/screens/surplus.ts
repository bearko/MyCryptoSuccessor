/**
 * 束 Q（W3A・R1-14・R2-10）：余った資金の行き先の 1 枚（docs/ISLAND_UIX.md「画面：余った資金の行き先」）。
 * 上：余っている資金と、そのわけ（3 か月ぶんの費用＋いちばん高い次の一手を残した分）。
 * 中：行き先 3 つ（どれも今ある仕組み）：研究への寄付（1 回ずつ。値段は今の式）／置いてきた町の復興への出資（任せている町だけ）／大きな建物（建築の大型施設）。
 * 下：毎月の割り振り（0〜50%。余りのその割合を、月の締めで研究と復興へ半分ずつ）。既定 0＝今までと同じ。
 * 器は選ぶ引き出し。中身と押した先は本体（p1/surplusui.ts）から受け取る（ここは本体を読まない）。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxKey } from '../parts';
import { uxpDrawer, uxpRow } from '../sparts';
import { bHead, dim, whyLine } from './b-kit';
import './surplus.css';
import type { Ctx } from '../../p1/screens';

export interface SurplusView {
  spare: string;
  why: string;
  /** 研究への寄付：次の 1 回の値段と RP（寄付できなければ理由） */
  rnd: { label: string; ok: boolean; note: string };
  /** 復興への出資（任せている町ごと） */
  towns: { name: string; short: string; label: string; ok: boolean }[];
  /** 復興の説明（任せている町が無いとき・物語の第 4 章と同じ言葉） */
  townNote: string;
  big: { label: string; note: string };
  pct: number;
  steps: readonly number[];
  donate: () => void;
  fund: (k: number) => void;
  build: () => void;
  setPct: (p: number) => void;
  /** 中身を作り直す（押したあと） */
  again: () => SurplusView;
}

export function openSurplusUx(ctx: Ctx, v0: SurplusView) {
  let v = v0;
  const d = uxpDrawer({ root: ctx.root, title: t('余った資金の行き先', 'Where spare funds go'), note: v.why, ico: 'coin', cls: 'uxb-sp' });
  const host = el('div.uxb.ux-root.uxb-sp-host');
  d.body.append(host);
  const paint = () => {
    d.note.replaceChildren(v.why);
    const kids: (Node | null)[] = [];
    kids.push(el('div.uxb-sp-head', { 'data-sp': 'spare' }, uxpRow(t('余っている資金', 'Spare funds'), v.spare, { ico: 'coin', tone: 'amber' })));
    // 行き先 1：研究
    kids.push(bHead(t('① 研究への寄付', '① Donate to research'), { ico: 'star' }));
    kids.push(dim(v.rnd.note));
    kids.push(uxKey(el('b', v.rnd.label), () => run(v.donate), { cls: 'uxb-sp-key', disabled: !v.rnd.ok, attrs: { 'data-sp': 'rnd' } }));
    // 行き先 2：置いてきた町の復興
    kids.push(bHead(t('② 置いてきた町の復興への出資', '② Fund the towns left behind'), { ico: 'pin' }));
    kids.push(dim(v.townNote));
    v.towns.forEach((x, k) => kids.push(el('div.uxb-sp-town', uxpRow(x.name, x.short, { tone: 'dim' }), uxKey(el('b', x.label), () => run(() => v.fund(k)), { cls: 'uxb-sp-key', disabled: !x.ok, attrs: { 'data-sp': 'town' } }))));
    // 行き先 3：大きな建物
    kids.push(bHead(t('③ 町を変える大きな建物', '③ A building that changes the town'), { ico: 'hammer' }));
    kids.push(dim(v.big.note));
    kids.push(uxKey(el('b', v.big.label), () => (d.drop(), v.build()), { cls: 'uxb-sp-key', attrs: { 'data-sp': 'big' } }));
    // 毎月の割り振り
    kids.push(bHead(t('毎月の割り振り', 'Monthly split'), { ico: 'next' }));
    kids.push(whyLine(t('月の締めで、余りのこの割合を研究と復興へ半分ずつ回します（0% なら回しません）', 'At each close, this share of the spare goes half to research, half to rebuilding (0% = off)'), 'info'));
    const row = el('div.uxb-sp-pcts', { role: 'group', 'aria-label': t('毎月の割り振り', 'Monthly split') });
    for (const p of v.steps) row.append(uxKey(el('b', `${p}%`), () => run(() => v.setPct(p)), { kind: p === v.pct ? 'main' : '', cls: `uxb-sp-pct${p === v.pct ? ' is-on' : ''}`, attrs: { 'aria-pressed': String(p === v.pct), 'data-pct': String(p) } }));
    kids.push(row);
    host.replaceChildren(...kids.filter((x): x is Node => !!x));
  };
  const run = (f: () => void) => {
    f();
    v = v.again();
    paint();
  };
  paint();
  return d;
}
