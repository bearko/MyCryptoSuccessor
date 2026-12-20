/**
 * 束 R（R5a）：ブランド力の画面の中身（計算と文）。画面は uix/screens/brand.ts（uxb.brand）。
 * 前は landui.ts の openBrand が札に直接描いていた。数字と決まりは前と同じ（brandPull・brandCap・gradeNext・brandHist）。
 */
import { t } from '../../i18n';
import { BRAND, BRAND_CAP, SKILLS } from './data';
import { gradeName, gradeNext, gradeOf } from './mkt';
import { flameCard } from './csui';
import { TIER_NAME, brandCap, brandPull, topTierOf } from './company';
import { lvMul, type P1State } from './model';
import { brandHist, monLab } from './dash';
import type { BrandView } from '../uix/screens/brand';
import type { Ctx } from './screens';

export function brandView(ctx: Ctx, s: P1State): BrandView {
  const v = s.brand ?? 0;
  const cap = brandCap(s);
  const up = (['U', 'R', 'E', 'L'] as const).find((x) => BRAND_CAP[x] > cap);
  const nx = gradeNext(s);
  const bh = brandHist(s.reports, s.brandStart ?? v);
  const C = s.cs;
  return {
    v,
    cap,
    capNext: up ? { tier: TIER_NAME[up], cap: BRAND_CAP[up] } : null,
    tier: TIER_NAME[topTierOf(s)],
    pull: Math.round((brandPull(v, lvMul(s, 'd_ops')) - 1) * 100),
    pullMax: Math.round(BRAND.pullCap * (1 + lvMul(s, 'd_ops')) * 100),
    grade: gradeName(gradeOf(s)),
    gradeNext: nx ? { name: nx.name, need: nx.need } : null,
    hist: bh.map((x, k) => ({ label: monLab(x.month, k === 0), v: x.v, est: x.est })),
    skills: SKILLS.filter((x) => x.brand)
      .sort((a, b) => (a.brand ?? 0) - (b.brand ?? 0))
      .map((k) => {
        const tier = k.tier ?? 'C';
        const closed = tier !== 'C' && !s.flags.rings?.includes(tier);
        return { name: k.name, need: k.brand ?? 0, on: v >= (k.brand ?? 0) && !closed };
      }),
    how: [
      t(`上がる：制覇 +${BRAND.sectorTop}（守った月 +${BRAND.stayTop}）・順位 1 つ +${BRAND.rankUp}・依頼 +${BRAND.mission}・アンコモン +${BRAND.uncommon}・関所 +${BRAND.gate}・新しい町に出店 +${BRAND.enter.C}〜${BRAND.enter.U}。`, `Up: conquest +${BRAND.sectorTop} (+${BRAND.stayTop} per month held), +${BRAND.rankUp} per rank, request +${BRAND.mission}, Uncommon +${BRAND.uncommon}, gate +${BRAND.gate}, new town +${BRAND.enter.C}–${BRAND.enter.U}.`),
      t(`下がる：順位が 2 つ以上下がると 1 つ −${BRAND.rankDown}・不祥事 −${BRAND.scandal}。`, `Down: −${BRAND.rankDown} per place when rank falls 2+, scandal −${BRAND.scandal}.`),
      t('ブランド力が高いほど、お店にお客さんが寄る。上限は出店したいちばん上のランクで決まる。', 'Higher brand pulls more shoppers. The cap depends on the highest-rank town you’ve opened in.'),
    ],
    log: (s.brandLog ?? []).map((e) => ({ d: e.d, why: e.why })),
    flame: C?.flame ? 'fire' : C?.warn ? (C.warn.done ? 'done' : 'warn') : null,
    flameCard: () => flameCard(ctx, s),
  };
}
