/**
 * 束 Q（W3A）：余った資金の行き先の 1 枚を開く（中身は DOM なしの surplus.ts、画面は uix/screens/surplus.ts の uxb.surplus）。
 * 入口：月次報告の 1 枚の行「余っている資金」の［行き先を選ぶ］（notego.ts の 'surplus'）・次の一手の行（main.ts の nextGo）。
 * 文の言葉は物語の第 4 章「分けてから、進む」にそろえる（置いてきた町へ人とお金を回す）。
 */
import { t } from '../../i18n';
import { DIG_BALANCE } from './data';
import { donate, donateLock, nextDonateCost, type P1State } from './model';
import { sectorDef } from './company';
import { SURPLUS, SURPLUS_STEPS, bigCost, monthlyCost, nextMax, reviveTargets, surplusOf } from './surplus';
import { delegate } from './reset';
import { uxb } from '../uix/screens/b-slots';
import type { SurplusView } from '../uix/screens/surplus';
import type { Ctx } from './screens';

const g = (v: number) => `${Math.round(v).toLocaleString('en-US')} G`;

export function surplusView(s: P1State, host: { build: () => void; after: () => void }): SurplusView {
  const next = nextMax(s);
  const spare = surplusOf(s, next);
  const lock = donateLock(s);
  const dc = nextDonateCost(s);
  const towns = reviveTargets(s);
  const big = bigCost();
  const v: SurplusView = {
    spare: g(spare),
    why: t(`費用 3 か月ぶん ${g(monthlyCost(s) * SURPLUS.months)} と次の一手 ${g(next)} を残した分。`, `Left after 3 months of costs (${g(monthlyCost(s) * SURPLUS.months)}) and the next move (${g(next)}).`),
    rnd: {
      label: t(`寄付する ${g(dc)} → +${DIG_BALANCE.buyRp.rp} RP`, `Donate ${g(dc)} → +${DIG_BALANCE.buyRp.rp} RP`),
      ok: lock == null && dc <= Math.max(spare, 0),
      note: lock === 'closed' || lock === 'hidden' ? t('研究への寄付はまだ開いていない。', 'Research donations aren’t open yet.') : t('寄付のたびに値段が上がる。', 'Each donation costs a little more.'),
    },
    towns: towns.map((x) => ({ name: sectorDef(x.id).name, short: t(`直しきるまで あと ${g(x.short)}`, `${g(x.short)} to finish`), label: t(`出資する ${g(Math.min(x.short, spare))}`, `Fund ${g(Math.min(x.short, spare))}`), ok: spare > 0 })),
    townNote: towns.length ? t('町が直るほど、上がりと都での援軍が増える。', 'The more a town is rebuilt, the more it earns and helps at the capital.') : t('復興を任せた町が無い。ランドマップで任せる。', 'No town’s recovery is assigned yet. Assign one on the land map.'),
    big: { label: t('建築の「大型施設」を開く', 'Open Build: Large sites'), note: big != null ? t(`町の形を変える建物。${g(big)} から。`, `Buildings that reshape the town, from ${g(big)}.`) : t('町の形を変える建物。', 'Buildings that reshape the town.') },
    pct: s.flags.surplusPct ?? 0,
    steps: SURPLUS_STEPS,
    donate: () => {
      if (typeof donate(s) !== 'string') host.after();
    },
    fund: (k) => {
      const x = towns[k];
      if (x && delegate(s, x.id, x.hero, Math.min(x.short, spare)) == null) host.after();
    },
    build: () => host.build(),
    setPct: (p) => {
      s.flags.surplusPct = p || undefined;
      host.after();
    },
    again: () => surplusView(s, host),
  };
  return v;
}
/** 1 枚を開く（画面が無ければ false） */
export function openSurplus(ctx: Ctx, host: { build: () => void; after: () => void }): boolean {
  if (!uxb.surplus) return false;
  uxb.surplus(ctx, surplusView(ctx.s(), host));
  return true;
}
