/**
 * 束 Q（W3A）：「前の町の型で開業」の 1 枚を開く（中身は DOM なしの template.ts、画面は uix/screens/template.ts の uxb.template）。
 * 入口は 2 つ：到着の案内を閉じたとき（main.ts の showIntro）と、打ち手の層の 1 手「前の町の型で開業」を押したとき（scm.ts の openMove）。
 * 本体（main.ts）は、地図を寄せて光らせる口（look）と、「自分で一から」の行き先（self）だけを渡す。
 */
import { t } from '../../i18n';
import { MATS, PRODUCT, skuParts, type Sku } from './data';
import type { Dir } from '../sim';
import { DEF } from '../defs';
import { market, type P1State } from './model';
import { sectorDef } from './company';
import { autoPick, mainOptions, shopIdOf, spotsFor, stepText, tplCost, tplDue, tplStart, tplSteps, townLook, type TplPick, type TplStep } from './template';
import { uxb } from '../uix/screens/b-slots';
import { skuIcon } from './ui';
import type { Ctx } from './screens';

export interface TplHost {
  /** 地図をその場所へ寄せて光らせる（null で消す） */
  look: (at: [number, number, Dir] | null, label: string) => void;
  /** 「自分で一から」：今までの流れ（建築の画面） */
  self: () => void;
  /** 打ったあと（描き直し・セーブ） */
  after: () => void;
}
/** scm.ts の openMove が、型で開業の手を押したときに呼ぶ（本体が起動のときに入れる） */
export const TPL_OPEN: { fn: ((ctx: Ctx) => boolean) | null } = { fn: null };

const g = (v: number) => `${Math.round(v).toLocaleString('en-US')} G`;
const pname = (x: Sku) => PRODUCT[skuParts(x)[0]]?.name ?? x;
const ABC = ['A', 'B', 'C'];

/** 型で開業の 1 枚を開く（出す町でなければ false） */
export function openTpl(ctx: Ctx, host: TplHost): boolean {
  const s = ctx.s();
  const sh = s.flags.tplShape;
  if (!sh || !tplDue(s) || !uxb.template) return false;
  // もう開いている（会話の最後のキーを続けて押した）：2 枚目は出さない
  if (ctx.root.querySelector('.uxb-tpl')) return true;
  const auto = autoPick(s);
  if (!auto) return false;
  const ws = spotsFor(s, 'workshop', 3);
  const shopId = shopIdOf(s, sh);
  // お店の候補は、工房の候補と重ならない所（工房を A〜C のどこに置いても建てられる）
  const shops = spotsFor(s, shopId, 12)
    .filter((x) => !ws.some((w) => near(w.at, x.at)))
    .slice(0, 3);
  if (!shops.length) shops.push({ at: auto.shop, est: 0 });
  const mains = mainOptions(s, 3);
  const rows = market(s);
  const look = townLook(s);
  const pickOf = (k: [number, number, number]): TplPick => ({ ws: (ws[k[0]] ?? ws[0]).at, shop: (shops[k[1]] ?? shops[0]).at, main: mains[k[2]] ?? auto.main });
  uxb.template(ctx, {
    from: sectorName(sh.from),
    town: {
      tag: look.tag,
      cheap: look.cheap.map((m) => MATS[m]?.name ?? m).join(t('・', ', ')),
      gap: look.gap.map((k) => PRODUCT[k]?.name ?? k).join(t('・', ', ')),
      top: look.top ? t(`${look.top.name}（月 ${g(look.top.sales)}）`, `${look.top.name} (${g(look.top.sales)}/mo)`) : '',
    },
    ws: ws.map((x, i) => ({ label: t(`工房 ${ABC[i]}`, `Workshop ${ABC[i]}`), est: x.est >= 0.85 ? t('町の真ん中（どのお店へも近い）', 'Town center (close to any shop)') : x.est >= 0.6 ? t('真ん中寄り', 'Near the center') : t('町のはずれ（運ぶ道が長い）', 'Town edge (longer hauls)') })),
    shop: shops.map((x, i) => ({ label: t(`${DEF[shopId]?.name ?? shopId} ${ABC[i]}`, `${DEF[shopId]?.name ?? shopId} ${ABC[i]}`), est: t(`見込み客 ${Math.round(x.est)} 軒`, `Est. ${Math.round(x.est)} homes`) })),
    mains: mains.map((x) => {
      const r = rows.find((y) => y.p.key === skuParts(x)[0]);
      const why = r?.need?.kind === 'route' ? t('素材のルートを開くと作れる', 'Makeable once you open the material route') : r?.gap ? t('まだ誰も売っていない（この町の勝ち筋）', 'No one sells it yet (this town’s opening)') : r?.saturated ? t('他社も扱っている（売れにくい）', 'Rivals sell it too (harder to sell)') : x === sh.benches[0] ? t('前の町の主力', 'Main product last town') : t('いま作れて、よく売れる', 'Makeable now and sells well');
      return { name: pname(x), why, pic: skuIcon(x, 40) };
    }),
    plan: (k) => planView(s, tplSteps(s, sh, pickOf(k))),
    look: (kind, k) => {
      if (!kind) return host.look(null, '');
      const sp = kind === 'ws' ? ws[k] : shops[k];
      host.look(sp?.at ?? null, kind === 'ws' ? t(`工房 ${ABC[k]}`, `Workshop ${ABC[k]}`) : t(`お店 ${ABC[k]}`, `Shop ${ABC[k]}`));
    },
    decide: (k) => {
      const r = tplStart(s, sh, pickOf(k));
      host.look(null, '');
      if (!r.ok) ctx.toast(t('資金が足りず、建てられませんでした', 'Not enough funds to build'));
      else ctx.toast(t('前の町の型で開業：工房とお店の工事を始めました。できしだい、人と作る物がそろいます', 'Opened with the last town’s setup: building now. People and products follow as they finish'));
      host.after();
    },
    self: () => {
      s.flags.tplDone = [...new Set([...(s.flags.tplDone ?? []), s.sector ?? 'c1'])];
      host.self();
    },
  });
  return true;
}
const near = (a: [number, number, Dir], b: [number, number, Dir]) => Math.abs(a[0] - b[0]) <= 2 && Math.abs(a[1] - b[1]) <= 2;
const sectorName = (id: string) => sectorDef(id).name;

function planView(s: P1State, steps: TplStep[]) {
  const c = tplCost(s, steps);
  const later = new Set(c.later);
  // 職人を置く・作る物の 2 行は 1 行に（作業台 N：〇〇・手の空いた職人）
  const rows: { text: string; cost: string | null }[] = [];
  for (const x of steps) {
    if (later.has(x) || x.k === 'worker') continue;
    const text = x.k === 'make' ? t(`作業台 ${x.slot + 1}：${pname(x.x)}（手の空いた職人）`, `Bench ${x.slot + 1}: ${pname(x.x)} (a free crafter)`) : stepText(x);
    rows.push({ text, cost: 'cost' in x && x.cost ? g(x.cost) : x.k === 'part' ? t(`毎月 ${g(x.monthly)}`, `${g(x.monthly)}/mo`) : null });
  }
  const builds = steps.filter((x) => x.k === 'build');
  return { rows, total: g(c.total), monthly: g(c.monthly), after: g(c.after), later: c.later.map((x) => t(`${stepText(x)}（${'cost' in x ? g(x.cost) : ''}）`, `${stepText(x)} (${'cost' in x ? g(x.cost) : ''})`)), ok: !builds.some((x) => later.has(x)) };
}
