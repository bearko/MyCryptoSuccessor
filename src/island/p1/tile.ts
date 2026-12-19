/**
 * 地図のマスを押したときの吹き出しの中身：名前・説明・建築者・所有者。
 * 自社の建物はデータと移転・撤去・設備投資、他社の店は調査（段階的にデータが分かる）。
 */
import { townLooks } from './townlook';
import { t } from '../../i18n';
import { DEF } from '../defs';
import { INTEL, INVEST, MATS, P1B, PRODUCT, SELF_RUN, rivalDef, sku, skuParts, type Sku } from './data';
import { tradeCmpEl } from './tariffui';
import { feedBox } from './feedui';
import { setSource } from './tariff';
import { DUNGEON, dungeonDepth, museumMarks, museumOpen, museumSlots, museumValue, revivedSites, permitFee, permitLock, presentLock, presentRes, researchOf, runLock, sessionSec, siteProgress, siteTopic, topicNeed, topicProgress, topicsOf, wasteAt, wasteName, extName, gateToll, invLv, isGate, poolCap, poolUsed, allowedDirs, assign, demolish, ground, invest, myWorkshop, order as placeOrder, orderFrom, LOT, intelLv, moveCost, occupant, oneWay, myShops, refundOf, shopArea, sidePay, speed, staffOf, storageCap, roomOf, type P1State, type PBuilding } from './model';
import { pickExt, pickHero } from './heroui';
import { ackOf, benchToChange, craftable, directOrder, fieldPick, inTut, mainCands, ordersOf, shelfPicks, swapGain, weakShelf, type Order, type OrderBox } from './orders';
import { stockMsg, stockPlan } from './moves';
import { moveOfPlan } from './planmoves';
import { openMove } from './scm';
import { propsOpen } from './stage';
import { uxb } from '../uix/screens/b-slots';
import { execute, quality, type PropAct } from './deleg';
import { applyPlan, manualPlan, planOf } from './plan';
import { openProposal } from './proposalui';
import { pickClear, pickMake } from './stockui';
import { chooseMake, investList, openAds, openBuy, openShop, openWorkshop, pickClerk, rivalName, shopView, type Ctx } from './screens';
import { bar, btn, h, heroIcon, heroName, money, recLine, skuIcon, skuName } from './ui';
import { canPresent, chiefOf, digMet, isChiefHome } from './digmeet';
import { extIcon } from './digui';
import { DEEP_LOCK, standing } from './digview';
import { repairCostOf, repairDaysOf } from './company';
import { clearRuin, isRuin, repair, repairAll, repairAllCost, repairLock, ruinsOf } from './reset';
import { areaShares, bName, isVacant, newStorePull, storeRisk, takeVacant, vacantCost, vacantErr } from './model';
import { facBox } from './factoryui';
import { RARE_AREA, SALES1 } from './data';
import { refillHint, storeName, surveyed } from './trade';
import { MA_LOCK_TEXT, dealOf, guidePrice, legalHere } from './legal';
import { maTileLock } from './legalui';

const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
/**
 * 空き店舗の吹き出し（Rare の町 ②）：撤退した他社の店の跡。自社がすぐ出店できる（内装だけ：費用は安く・工期は短い）。
 * 立地調査があれば取り分の予測。放っておくと別の他社が入る
 */
function vacantPop(ctx: Ctx, b: PBuilding, body: HTMLElement, hooks: TileHooks): HTMLElement {
  const s = ctx.s();
  const v = s.area?.vacant.find((x) => x.uid === b.uid);
  const was = v?.was ? storeName(s, b.uid, v.was) : '';
  body.append(h('p', '', was ? t(`${was}が撤退した跡の空き店舗。内装だけで、すぐ自社の店にできる。`, `A vacant store left by ${was}. A quick fit-out makes it yours.`) : t('空き店舗。内装だけで、すぐ自社の店にできる。', 'A vacant store. A quick fit-out makes it yours.')));
  const rh = refillHint(v);
  body.append(
    meta([
      [t('費用', 'Cost'), money(vacantCost(s))],
      [t('工期', 'Work'), t(`${RARE_AREA.vacant.days} 日`, `${RARE_AREA.vacant.days} days`)],
      [t('ほかの他社が入るまで', 'Until a rival moves in'), rh.by <= 1 ? t('次の締めで入る', 'At the next close') : rh.from <= 1 ? t(`次の締めから（${rh.by} か月までに必ず）`, `From next close (within ${rh.by} mo)`) : t(`${rh.from} か月後から（${rh.by} か月までに必ず）`, `From ${rh.from} mo (within ${rh.by} mo)`)],
    ]),
  );
  if (surveyed(s)) body.append(h('p', 'isl-good', t(`取り分の予測：この店 ${pct(areaShares(s, [{ i: b.i, j: b.j, w: newStorePull(s) }]).extra[0])}`, `Share forecast: ${pct(areaShares(s, [{ i: b.i, j: b.j, w: newStorePull(s) }]).extra[0])} for this store`)));
  const e = vacantErr(s, b.uid);
  const row = h('div', 'isl-row isl-pop-acts');
  const go = btn(t(`ここに出店（よろず屋・${money(vacantCost(s))}）`, `Open here (general store, ${money(vacantCost(s))})`), () => {
    const x = takeVacant(s, b.uid);
    if (typeof x === 'string') return ctx.toast(t('出店できません（資金・条件）', 'Can’t open here (funds or conditions)'));
    ctx.sfx?.('place');
    ctx.toast(t(`空き店舗に出店！ ${RARE_AREA.vacant.days} 日で開店します`, `Moved into the vacant store! Opens in ${RARE_AREA.vacant.days} days`));
    ctx.save();
    ctx.refresh();
    hooks.close();
  }, 'is-on');
  go.disabled = !!e;
  row.append(go);
  body.append(row);
  if (e === 'money') body.append(h('small', 'isl-bad', t(`あと ${money(vacantCost(s) - s.money)}`, `${money(vacantCost(s) - s.money)} short`)));
  return body;
}

/**
 * 廃墟の吹き出し：ランドの災害で壊れた自社の建物。手で直す（元の建物の値段の 40%・工期は短く。設備投資の段は 0 から）か、取り壊す（無料・空き地）。
 * 廃墟が 2 つ以上なら「全部修繕（合計 N G）」も
 */
function ruinPop(ctx: Ctx, b: PBuilding, body: HTMLElement, hooks: TileHooks): HTMLElement {
  const s = ctx.s();
  const cost = repairCostOf(b.id);
  const days = repairDaysOf(b.id);
  body.append(
    h('p', '', t('ランドを襲った災害で壊れてしまった建物。働かず、売りもしない。修繕すると元の建物に戻る（設備投資は 0 から）。', 'Wrecked by the disaster that struck the land. It does not work or sell. Repair it to get the building back (upgrades start from zero).')),
    meta([
      [t('修繕', 'Repair'), money(cost)],
      [t('工期', 'Work'), t(`${days} 日`, `${days} days`)],
      [t('元の値段', 'Built for'), money(P1B[b.id]?.cost ?? 0)],
    ]),
  );
  const lock = repairLock(s, b.uid);
  const row = h('div', 'isl-row isl-pop-acts');
  const go = btn(t(`🔨 修繕する（${money(cost)}・${days} 日）`, `🔨 Repair (${money(cost)} · ${days} days)`), () => {
    const r = repair(s, b.uid);
    if (typeof r === 'string') {
      ctx.sfx?.('error');
      return;
    }
    ctx.sfx?.('place');
    ctx.toast(t(`${DEF[b.id].name}の修繕を始めた（${r.days} 日）`, `Repairing the ${DEF[b.id].name} (${r.days} days)`));
    ctx.save();
    hooks.close();
    ctx.refresh();
  }, lock ? '' : 'is-on is-guide');
  go.disabled = !!lock;
  row.append(go);
  row.append(
    btn(t('取り壊す（無料）', 'Clear (free)'), () => {
      if (!clearRuin(s, b.uid)) return;
      ctx.sfx?.('tap');
      ctx.toast(t('廃墟を取り壊した。空き地になった', 'Cleared the ruin. The lot is empty now'));
      ctx.save();
      hooks.close();
      ctx.refresh();
    }),
  );
  body.append(row);
  if (lock === 'money') body.append(h('small', 'isl-warn', t(`あと ${money(cost - s.money)} 足りません`, `${money(cost - s.money)} short`)));
  if (lock === 'limit') body.append(h('small', 'isl-warn', t('工房はもう建っている（工房は 1 つまで）。取り壊して空き地にしよう', 'You already have a workshop (only one). Clear this one')));
  // 全部修繕
  const all = repairAllCost(s);
  if (ruinsOf(s).length >= 2 && all.n >= 2) {
    const r2 = h('div', 'isl-row');
    const ab = btn(t(`全部修繕（${all.n} 軒・合計 ${money(all.cost)}）`, `Repair all (${all.n} · ${money(all.cost)})`), () => {
      const r = repairAll(s);
      if (!r.n) {
        ctx.sfx?.('error');
        return;
      }
      ctx.sfx?.('spend');
      ctx.toast(t(`${r.n} 軒の修繕を始めた（${money(r.cost)}）`, `Repairing ${r.n} buildings (${money(r.cost)})`));
      ctx.save();
      hooks.close();
      ctx.refresh();
    });
    ab.disabled = s.money < Math.min(...ruinsOf(s).map((x) => repairCostOf(x.id)));
    r2.append(ab);
    body.append(r2);
    if (s.money < all.cost) body.append(h('small', 'isl-dim', t('資金のあるだけ、工房 → 安い順に直します', 'Repairs the workshop first, then cheapest first, as funds allow')));
  }
  body.append(h('small', 'isl-dim', t('手で直すほうが安上がり。ほかの町へ移るときは、ランドマップからヒーローに[[復興]]を任せることもできる（割高・自動）。', 'Repairing by hand is cheaper. When you move to another town, you can leave the [[recovery]] to a hero from the land map (pricier, automatic).').replace(/\[\[|\]\]/g, '')));
  return body;
}

export interface TileHooks {
  /** 移転先を選ぶモードへ */
  move: (uid: number) => void;
  /** このマスに建てる（建築の帯を開く） */
  buildHere: (i: number, j: number) => void;
  close: () => void;
  /** 中身を作り直す */
  redraw: () => void;
  /** 関所の通行料を払う */
  gate: () => void;
  /** ランドマップを開く */
  land: () => void;
  /** 荒れ地 k で発掘作業（15 秒）を始める */
  dig?: (k: number) => void;
  /** 荒れ地 k の発掘許可を申請する */
  permit?: (k: number) => void;
  /** 研究ノートを開く */
  notes?: () => void;
  /** 町の長に研究成果を発表する */
  present?: () => void;
  /** 遺物の展示館の展示の画面を開く */
  museum?: () => void;
  /** 段 H2：この会社に買収を打診する（Epic の町。法務 → M&A の画面へ） */
  ma?: (rid: string) => void;
}

const DESC: Record<string, string> = {
  warehouse: t(`素材と、お店へ運ぶ前の商品をしまっておく倉庫。1 棟で置き場所が 200 個ふえ、強化（設備投資）で 1 棟を 500 個まで広げられます。倉庫が無いと、工房の物置（80 個）を超えては調達できません。商品は ${SALES1.units} 個で 1 個ぶんの場所です。`, `Stores materials and goods waiting to be hauled. Each adds 200 spaces, and upgrades take one up to 500; without one you can only stock 80 in the workshop. ${SALES1.units} goods take one space.`),
  wholesale: t('素材を卸している問屋。調達係は工房からここまで歩いて買い付けに来ます。', 'The wholesaler that sells materials. Your buyer walks here from the workshop.'),
  workshop: t('先代から引き継いだ本店。作業台で商品をクラフトし、できた商品を倉庫に置きます。', 'Your head office, inherited from your predecessor. Crafters make goods here and store them.'),
  general_store: t('小さな物販店。最初は棚 1 つ。店員かアルバイトがいると開店します。', 'A small retail shop with one shelf to start. Opens when a clerk or part-timer is there.'),
  import: t('棚が 2 つある輸入品店。売り場が少し強いお店です。', 'An import store with two shelves and a bit more pull.'),
  boutique: t('棚が 2 つあり、売り場がとても強いお店です。', 'A shop with two shelves and strong pull.'),
  greengrocer: t('野菜や日用品を扱う、町の古いお店。', 'An old neighborhood shop for produce and daily goods.'),
  watch: t('小物も扱う、町の老舗。', 'A long-standing shop that also sells small goods.'),
  station: t('列車が止まる駅。人の行き来がいちばん多く、駅の近くのお店にはお客さんがたくさん来ます。', 'The train station, the busiest spot in the area.'),
  park: t('住民の憩いの場。休日は家族連れでにぎわいます。', 'Where residents relax. Busy with families on holidays.'),
  police: t('エリアの安全を守る交番。', 'The police box that keeps the area safe.'),
  museum: t('復興した町に、昔の Lime を伝える館。掘った遺物を飾ると、毎月お客さんが見に来て入館料が入ります。展示の価値が節目を超えるたびに、会社のブランド力と新商品の認知の上がり方が恒久に上がります。', 'A hall that tells of old Lime in the revived town. Display your relics and visitors pay to see them every month. Each value milestone permanently raises your brand and how fast new items become known.'),
  logistics: t('工房からトラックの定期便で商品を運び、近くのお店へ荷車で届ける物流拠点。工房から遠いお店の便が速くなります。倉庫の代わりに置き場所 +150 個（保管棚で 300 個まで）にもなります。', 'A hub: a truck shuttles goods here from the workshop, and carts deliver to nearby shops. Speeds up runs to far shops, and stores 150 (up to 300 with racks) like a warehouse.'),
};
const HOME = t('エリアの住民が暮らす家。住民は近いお店ほどよく行きます（集合住宅は人が多い）。', 'Homes of the area’s residents. They shop at nearby stores (apartments hold more people).');

function meta(rows: [string, string][]): HTMLElement {
  const m = h('div', 'isl-pop-meta');
  for (const [k, v] of rows) {
    const c = h('span', 'isl-chip');
    c.append(h('small', 'isl-dim', k), h('b', '', v));
    m.append(c);
  }
  return m;
}

function stat(grid: HTMLElement, k: string, v: string, cls = '') {
  const c = h('div', `isl-pop-stat ${cls}`);
  c.append(h('small', '', k), h('b', '', v));
  grid.append(c);
}

const rate = (rev: number, cost: number) => (rev > 0 ? `${Math.round(((rev - cost) / rev) * 100)}%` : '—');

// ---------------------------------------------------------------- 担当のヒーローへの指示（段 UI3）

// 段 SALES1：個数が 20 倍になったので、10 個以上は整数で（10 未満は小数 1 桁）
const unitsN = (u: number) => {
  const v = Math.max(0, u);
  return v >= 10 ? Math.round(v).toLocaleString('en-US') : String(Math.round(v * 10) / 10);
};
const unitsText = (u: number) => t(`+${unitsN(u)} 個／月`, `+${unitsN(u)}/mo`);
/** 指示の添え書きの区切り（「・」「 · 」）。確かめの 1 枚の題には、先頭の 1 つ（何を入れるか）だけ */
const SEP_RE = /・| · /;
/** 指示を受けた担当のひと言をトーストで（「ガリレオ「承知！鋏に切り替えます」」） */
function ack(ctx: Ctx, hero: number | null, core: string) {
  if (hero == null) return ctx.toast(core);
  ctx.toast(t(`${heroName(hero)}「${ackOf(hero, core)}」`, `${heroName(hero)}: “${ackOf(hero, core)}”`));
}
/** お金が足りないときのトースト */
const short = (ctx: Ctx, s: P1State, cost: number) => ctx.toast(t(`資金が足りません（あと ${money(cost - s.money)}）`, `Not enough funds (${money(cost - s.money)} short)`));

/** 指示を打つ（いまの関数のまま。見込みと値段は変えない） */
function runOrder(ctx: Ctx, box: OrderBox, o: Order, b: PBuilding, hooks: TileHooks) {
  const s = ctx.s();
  const done = () => {
    ctx.save();
    ctx.refresh();
    hooks.redraw();
  };
  const crafterOf = (k: number) => s.slots[k]?.worker ?? null;
  switch (o.k) {
    case 'shelf':
    case 'swap': {
      // 並べる商品をカードで選ぶ（店長の見込みの大きい順）。作っていない商品なら、工房の作業台 1 台もその商品に切り替える
      const uid = b.uid;
      const picks = shelfPicks(s, uid);
      const k = o.k === 'swap' ? weakShelf(s, uid) : -1;
      const gainOf = (x: Sku) => {
        const p = picks.find((y) => y.x === x);
        if (!p) return null;
        const u = o.k === 'swap' ? swapGain(s, uid, k, x) : p.units;
        // 作業台を切り替えると止まる商品があれば、それも添える
        return p.ok ? unitsText(u) + (p.stops ? t(`・${skuName(p.stops)}は止まる`, ` · ${skuName(p.stops)} stops`) : '') : t('作り手がいない', 'No one can make it');
      };
      pickExt(ctx.root, s, {
        title: o.k === 'swap' ? t(`棚 ${k + 1} に並べる商品（${box.role.text}の読み）`, `Item for shelf ${k + 1} (${box.role.text}’s view)`) : t(`新しく並べる商品（${box.role.text}の読み）`, `New item to stock (${box.role.text}’s view)`),
        items: picks.map((p) => p.x),
        current: null,
        keep: true,
        gain: gainOf,
        making: s.slots.map((y) => y.sku).filter((y): y is Sku => !!y),
        badge: picks[0]?.ok ? { x: picks[0].x, text: t('店長のおすすめ', 'Manager’s pick') } : null,
        note: o.k === 'swap' ? t('いちばん売れていない棚を入れ替えます。工房で作っていない商品なら、作業台 1 台も切り替えます。', 'Replaces the weakest shelf. If the workshop isn’t making it, one bench switches too.') : t('見込みは、いまの商圏と需要から店長が読んだ数です。工房で作っていない商品なら、作業台 1 台も切り替えます。', 'Estimates are the manager’s read of your area and demand. If the workshop isn’t making it, one bench switches too.'),
        blocked: (x) => !picks.find((y) => y.x === x)?.ok,
        onBlocked: () => ctx.toast(t('作れる職人・素材のルートがありません（工房で作れる商品を選びましょう）', 'Nobody can make it (no crafter or material route)')),
        onPick: (x) => {
          if (!x) return;
          const p = picks.find((y) => y.x === x);
          if (!p) return;
          const sh = s.shops[uid];
          const [key, rar] = skuParts(x);
          const add = o.k === 'shelf' && p.add;
          const idx = o.k === 'swap' ? k : sh.shelves.indexOf(null);
          if (add && s.money < p.cost) return short(ctx, s, p.cost);
          const act = { k: 'stock' as const, uid, key, rar, idx: add ? -1 : idx, add, ...(p.make != null ? { make: p.make } : {}) };
          const plan = stockPlan(s, act);
          const e = execute(s, act);
          if (e === 'money') return short(ctx, s, p.cost);
          if (e) return ctx.toast(t('いまは並べられません', 'Can’t stock it now'));
          ctx.sfx?.(add ? 'spend' : 'tap');
          ack(ctx, box.hero, add ? t(`棚を足して${skuName(x)}を並べます`, `adding a shelf for ${skuName(x)}`) : t(`${skuName(x)}を並べます`, `stocking ${skuName(x)}`));
          if (p.make != null) ack(ctx, crafterOf(p.make), t(`${skuName(x)}に切り替えます`, `switching to ${skuName(x)}`));
          // 何が変わったか（棚の番号・作業台の切り替え。いまのロットが終わってから替わるときはそう書く）
          if (plan) ctx.toast(stockMsg(plan, key));
          done();
        },
      });
      return;
    }
    // ---- 段 UI5a：店長への指示（販売は「どうやって売るか」）。主力は選ぶだけ、ほかは担当者からの提案書
    case 'main': {
      const uid = b.uid;
      const sh = s.shops[uid];
      if (!sh) return;
      pickExt(ctx.root, s, {
        title: t('主力商品を選ぶ', 'Choose the main product'),
        items: mainCands(s, uid),
        current: sh.shelves[0] ?? null,
        keep: true,
        making: s.slots.map((y) => y.sku).filter((y): y is Sku => !!y),
        note: t('主力は 1 番目の棚（目立つ棚）に並びます。並ぶ商品は工房で作っている商品です（作る物を変えると、棚も自動で入れ替わります）。', 'The main item takes the first (most visible) shelf. Shelves follow what the workshop makes.'),
        onPick: (x) => {
          if (!x) return;
          applyPlan(s, manualPlan([{ k: 'main', uid, x }], box.hero));
          ctx.sfx?.('tap');
          ack(ctx, box.hero, t(`${skuName(x)}を主力にします`, `making ${skuName(x)} the main item`));
          done();
        },
      });
      return;
    }
    case 'tidy':
    case 'field':
    case 'staff': {
      const uid = b.uid;
      const sh = s.shops[uid];
      if (!sh) return;
      let act: PropAct | null = null;
      let say = '';
      if (o.k === 'staff') {
        const n = Math.max(sh.part + 1, SELF_RUN.min);
        act = { k: 'staff', uid, n };
        say = sh.part >= SELF_RUN.min ? t(`いまの従業員は[[ ${sh.part} 人]]。もう 1 人いると、混む日も回せます`, `We have [[${sh.part} staff]]. One more handles the rush`) : t(`わたしが休む日は、[[従業員 ${SELF_RUN.min} 人]]いれば店を開けておけます`, `With [[${SELF_RUN.min} staff]], the shop stays open on my days off`);
      } else {
        const pick = o.k === 'field' || o.inv === 'shelves' ? fieldPick(s, uid) : null;
        if (pick) {
          const [key, rar] = skuParts(pick.x);
          const free = sh.shelves.indexOf(null);
          act = { k: 'stock', uid, key, rar: rar as 'C' | 'U', idx: pick.add ? -1 : free, add: pick.add, ...(pick.make != null ? { make: pick.make } : {}) };
          say = t(`お客さんから「[[${skuName(pick.x)}]]は無いの？」とよく聞かれます。月[[ +${Math.round(pick.units)} 個]]は売れそうです`, `Customers keep asking for [[${skuName(pick.x)}]]. About [[+${Math.round(pick.units)}]] a month would sell`);
        } else if (o.inv) {
          act = { k: 'invest', id: o.inv, uid };
          say = t(`[[${INVEST[o.inv]?.name ?? o.inv}]]で、月[[ +${Math.round(o.units ?? 0)} 個]]ほど売れるようになります`, `[[${INVEST[o.inv]?.name ?? o.inv}]] would sell about [[+${Math.round(o.units ?? 0)}]] more a month`);
        }
      }
      if (!act) return;
      const st = box.hero != null ? s.staff.find((x) => x.hero === box.hero) : null;
      const plan = planOf(s, [act], { hero: box.hero, q: st ? quality(st, 'logistics') : undefined, dept: 'logistics' });
      // 束 Q（W1A）：Rare より前は、確かめの 1 枚（変わること・費用・止まる商品を全部ならべて「この案を実行（N G）」）を通す。
      // 前は押した瞬間に実行していた（作業台の切り替えの予約が黙って入った。所見 R1-02・R3-03）
      if (!propsOpen(s) && uxb.moveConfirm) {
        hooks.close();
        const why = say.replace(/\[\[|\]\]/g, '');
        return openMove(ctx, moveOfPlan(s, plan, { id: `${o.k}:${uid}`, title: o.k === 'staff' ? o.label : `${o.label}${o.sub ? t(`（${o.sub.split(SEP_RE)[0]}）`, ` (${o.sub.split(SEP_RE)[0]})`) : ''}`, why, units: o.units ?? 0 }), done);
      }
      // 段 L0：Rare より前は提案書を挟まず、押した手をそのまま行う（お金の確認は残す）
      const res = directOrder(s, plan);
      if (res) {
        if (res.err === 'money') return short(ctx, s, res.need);
        if (!res.ok) return ctx.toast(t('いまはできません', 'Can’t do that now'));
        ctx.sfx?.('spend');
        ack(ctx, box.hero, res.did[0] ?? say.replace(/\[\[|\]\]/g, ''));
        done();
        return;
      }
      hooks.close();
      openProposal(ctx, planOf(s, [act], { hero: box.hero, q: st ? quality(st, 'logistics') : undefined, dept: 'logistics' }), { say, role: box.role.text, rec: !!o.rec, done: () => hooks.redraw() });
      return;
    }
    case 'ad':
      hooks.close();
      openAds(ctx);
      return;
    case 'clerk':
      pickClerk(ctx, b.uid, done);
      return;
    case 'make': {
      const k = o.slot ?? benchToChange(s);
      const sl = s.slots[k];
      if (!sl) return;
      const onPick = (x: Sku | null) => {
        if (!x) return;
        chooseMake(ctx, s, k, x, sl.worker != null ? t(`${heroName(sl.worker)}「${ackOf(sl.worker, t(`${skuName(x)}に切り替えます`, `switching to ${skuName(x)}`))}」`, `${heroName(sl.worker)}: “${ackOf(sl.worker, `switching to ${skuName(x)}`)}”`) : undefined);
        hooks.redraw();
      };
      // 段 UI5c：チュートリアルのあとは、並び（いまの素材で作れる）・絞り込み・ランクアップの印つき
      if (!inTut(s)) {
        pickMake(ctx, k, { title: t(`作業台 ${k + 1} で作るもの`, `What bench ${k + 1} makes`), items: craftable(s), onPick });
        return;
      }
      pickExt(ctx.root, s, {
        title: t(`作業台 ${k + 1} で作るもの`, `What bench ${k + 1} makes`),
        items: craftable(s, inTut(s)),
        current: sl.sku,
        worker: sl.worker,
        onPick,
      });
      return;
    }
    // 段 UI5c：在庫を優先して売りさばく（段を選ぶ）
    case 'clear':
      pickClear(ctx, b.uid, box.hero, () => hooks.redraw());
      return;
    case 'bench': {
      const ws = myWorkshop(s);
      if (!ws) return;
      const e = invest(s, ws.uid, 'bench');
      if (e === 'money') return short(ctx, s, o.cost ?? 0);
      if (e) return;
      ctx.sfx?.('spend');
      ack(ctx, box.hero, t('作業台を足します', 'adding a workbench'));
      done();
      return;
    }
    case 'crafter': {
      const k = o.slot ?? 0;
      pickHero(ctx.root, s, {
        title: t(`作業台 ${k + 1} の職人`, `Crafter for bench ${k + 1}`),
        task: 'craft',
        current: s.slots[k]?.worker ?? null,
        onPick: (v) => {
          if (v != null) assign(s, v, 'craft', k);
          done();
        },
      });
      return;
    }
    case 'order': {
      if (!o.m) return;
      const e = placeOrder(s, o.m, 1);
      if (e === 'money') return short(ctx, s, o.cost ?? 0);
      if (e === 'storage') return ctx.toast(t('置き場所がありません（倉庫を建てるか、お店へ運びましょう）', 'No storage room (build a warehouse or haul to shops)'));
      if (e === 'cap') return ctx.toast(t('今月の調達の上限です', 'This month’s buying limit is reached'));
      if (e) return;
      ctx.sfx?.('spend');
      ack(ctx, box.hero, t(`${matName(o.m)}を ${LOT} 個頼みます`, `ordering ${LOT} ${matName(o.m)}`));
      done();
      return;
    }
    // 段 TRADE1a：となり町から 1 ロット取り寄せる
    case 'import': {
      if (!o.m || !o.from) return;
      const e = orderFrom(s, o.m, 1, o.from);
      if (e === 'money') return short(ctx, s, o.cost ?? 0);
      if (e === 'storage') return ctx.toast(t('置き場所がありません（倉庫を建てるか、お店へ運びましょう）', 'No storage room (build a warehouse or haul to shops)'));
      if (e === 'cap') return ctx.toast(t('今月の調達の上限です', 'This month’s buying limit is reached'));
      if (e) return;
      ctx.sfx?.('spend');
      ack(ctx, box.hero, t(`${matName(o.m)}を取り寄せます`, `importing ${matName(o.m)}`));
      done();
      return;
    }
    // 段 TRADE1a：物流の部長の提案を承認（調達係の仕入れ先をとなり町に）
    case 'source': {
      if (!o.m || !o.from) return;
      setSource(s, o.m, o.from);
      ack(ctx, box.hero, t(`${matName(o.m)}は取り寄せます`, `importing ${matName(o.m)}`));
      done();
      return;
    }
    case 'buyopen':
      hooks.close();
      openBuy(ctx);
      return;
    case 'buyer':
      pickHero(ctx.root, s, {
        title: t('調達係', 'Buyer'),
        task: 'buy',
        current: null,
        onPick: (v) => {
          if (v != null) assign(s, v, 'buy');
          done();
        },
      });
      return;
  }
}
const matName = (m: string) => MATS[m as keyof typeof MATS]?.name ?? m;

/**
 * 段 L0：地図の印（mapmarks.ts）を押したとき、その建物の指示（k）をそのまま打つ（吹き出しを開かずに。既存の手のまま）。
 * 指示が無い・打てない（off）なら false（呼び手が建物の吹き出しを開く）
 */
export function runOrderOf(ctx: Ctx, b: PBuilding, k: Order['k'], hooks: Pick<TileHooks, 'close' | 'redraw'>): boolean {
  const box = ordersOf(ctx.s(), b);
  const o = box?.orders.find((x) => x.k === k && !x.off);
  if (!box || !o) return false;
  runOrder(ctx, box, o, b, hooks as TileHooks);
  return true;
}

/** 吹き出しのいちばん上：担当のヒーローの顔・名前・肩書き・ひと言と、指示のボタン（見込みつき） */
function orderBox(ctx: Ctx, b: PBuilding, hooks: TileHooks): HTMLElement | null {
  const s = ctx.s();
  // チュートリアル（1 か月目）のあいだは出さない（教える順と押す場所を変えない）
  if (inTut(s)) return null;
  const box = ordersOf(s, b);
  if (!box) return null;
  const el = h('div', 'isl-orders');
  el.dataset.place = box.place;
  const head = h('div', 'isl-orders-head');
  if (box.hero != null) head.append(heroIcon(box.hero, 56));
  const who = h('div', 'isl-orders-who');
  who.append(h('span', 'isl-orders-role', `${box.role.icon} ${box.role.text}`), h('b', '', box.hero != null ? heroName(box.hero) : t('担当がいません', 'No one assigned')), h('p', 'isl-orders-say', t(`「${box.greet}」`, `“${box.greet}”`)));
  if (box.status) who.append(h('small', 'isl-orders-status', box.status));
  head.append(who);
  const list = h('div', 'isl-orders-list');
  for (const o of box.orders) {
    const bt = h('button', `isl-order ${o.rec ? 'is-rec' : ''}`);
    bt.type = 'button';
    bt.dataset.order = o.k;
    bt.disabled = !!o.off;
    bt.append(recLine(o.label, o.rec), h('small', '', o.sub));
    // 段 TRADE1a：「となり町」の札（ここ／となり町の値段。安いほうに印）
    if (o.cmp) bt.append(tradeCmpEl(o.cmp));
    bt.addEventListener('click', (e) => {
      e.stopPropagation();
      runOrder(ctx, box, o, b, hooks);
    });
    list.append(bt);
  }
  el.append(head, list);
  return el;
}

/** マス (i, j) の吹き出しの中身 */
export function tileContent(ctx: Ctx, i: number, j: number, hooks: TileHooks): { title: string; body: HTMLElement } {
  const s = ctx.s();
  const body = h('div', 'isl-pop-body');
  const b = occupant(s, i, j);
  if (!b) return empty(s, i, j, body, hooks);
  // 段 FACTORY1a：工房は段の名前（工房・町工場・大工場）
  const name = bName(b);
  if (b.owner === 'me') return { title: name, body: mine(ctx, b, body, hooks) };
  // 廃墟（ランクアップの災害で壊れた自社の建物。発掘 v2 の 7 段目）：修繕する・取り壊す・全部修繕
  if (isRuin(b)) return { title: t(`🏚 ${name}（廃墟）`, `🏚 ${name} (ruin)`), body: ruinPop(ctx, b, body, hooks) };
  if (b.owner === 'town') {
    const isHome = DEF[b.id].cat === 'home';
    if (isGate(b)) return { title: t('関所', 'Gate'), body: gate(s, body, hooks) };
    if (digMet(s) && isChiefHome(s, b)) return { title: t('町の長の家', 'Town head’s house'), body: chiefPop(s, body, hooks) };
    if (b.id === 'wholesale') {
      // 段 UI3：調達係への指示（素材を注文する・調達を開く）
      const ob = orderBox(ctx, b, hooks);
      if (ob) body.append(ob);
      body.append(meta([[t('建築者', 'Builder'), t('地元の工務店', 'Local builders')], [t('所有者', 'Owner'), t('卸問屋', 'Wholesaler')]]), h('p', '', DESC.wholesale));
      const trip = s.buyTrip;
      if (trip) body.append(h('p', 'isl-dim', t(`${heroName(trip.hero)}が買い付けの途中です（あと ${trip.left} 日）。`, `${heroName(trip.hero)} is on a buying trip (${trip.left} days left).`)));
      // 指示の箱があれば「調達を開く」はその中（同じボタンを 2 つ出さない）
      if (!ob) {
        const row = h('div', 'isl-row');
        row.append(btn(t('調達を開く', 'Open buying'), () => openBuy(ctx), 'is-on'));
        body.append(row);
      }
      return { title: name, body };
    }
    body.append(meta(isHome ? [[t('建築者', 'Builder'), t('地元の工務店', 'Local builders')], [t('所有者', 'Owner'), t('住民', 'Residents')]] : [[t('建築者', 'Builder'), t('エリアの自治体', 'Local government')], [t('所有者', 'Owner'), t('エリアの自治体', 'Local government')]]));
    body.append(h('p', '', isHome ? HOME : (DESC[b.id] ?? '')));
    if (isHome) body.append(h('p', 'isl-dim', t(`${DEF[b.id].homes} 世帯が暮らしています。`, `${DEF[b.id].homes} households live here.`)));
    // R10-03：見た目を町並み・目印に替えた住宅は、題を見た目の名前に（住まいとして数えるのは同じ）
    const look = isHome ? townLooks(s.sector ?? 'c1', s.tier ?? 'C', s.n, s.buildings, (x) => isChiefHome(s, x as PBuilding)).get(b.uid) : undefined;
    if (look && DEF[look]) return { title: DEF[look].name, body };
    return { title: name, body };
  }
  if (isVacant(b)) return { title: t('□ 空き店舗', '□ Vacant store'), body: vacantPop(ctx, b, body, hooks) };
  return { title: s.area ? storeName(s, b.uid) : name, body: rival(ctx, b, body, hooks) };
}

/** 町の長（セクター長）の家：お題の進み・研究成果の発表（そろっていなければ押せず、理由） */
function chiefPop(s: P1State, body: HTMLElement, hooks: TileHooks): HTMLElement {
  const chief = chiefOf(s.dig!.sector)!;
  const who = h('div', 'isl-row isl-chief-who');
  who.append(heroIcon(chief, 64), h('b', '', t(`町の長 ${heroName(chief)}`, `Town head ${heroName(chief)}`)));
  body.append(
    who,
    h(
      'p',
      '',
      presentRes(s)
        ? t('この町の長が住む家。「お題」の遺物を全部掘り出し、この町の荒れ地で出土品を掘り重ねたら、ここで研究成果を発表しよう。発表はこのセクタの制覇の条件のひとつ。', 'Home of the town head. Dig up every target relic and dig this town’s finds again and again, then present your findings here. Presenting is one of the conditions to conquer this sector.')
        : t('この町の長が住む家。町の荒れ地から「お題」の遺物を全部掘り出したら、ここで研究成果を発表しよう。発表はこのセクタの制覇の条件のひとつで、Common の 2 つの町で発表すると Uncommon の調査依頼状がもらえる。', 'Home of the town head. Dig up every target relic from this town’s wastelands, then present your findings here. Presenting is one of the conditions to conquer this sector, and presenting in two Common towns earns the Uncommon survey request.'),
    ),
  );
  const [a, n] = topicProgress(s);
  const row = h('div', 'isl-stock');
  for (const id of topicsOf(s.dig!.sector)) {
    const got = s.dig!.topics.includes(id);
    const c = h('span', `isl-chip isl-chief-topic ${got ? '' : 'is-unknown'}`);
    c.append(extIcon(id, 32), h('small', '', got ? extName(id) : t('？？？', '???')));
    row.append(c);
  }
  // 束 Q・W4C：Legendary の都はお題 4 つのうち 2 つで発表できる
  const need = topicNeed(s.dig!.sector, n);
  body.append(h('h4', '', need < n ? t(`お題 ${a} / ${n}（${need} つで発表できる）`, `Targets ${a} / ${n} (${need} to present)`) : t(`お題 ${a} / ${n}`, `Targets ${a} / ${n}`)), row);
  // Uncommon（発掘 v2 の 7 段目）：発表には、この町の出土品 N 種を この町の荒れ地で M 個ずつ 掘り出す（この町で掘った数の多い順に並べる）
  const res = presentRes(s);
  if (res && !s.presented.includes(s.dig!.sector)) {
    const rrow = h('div', 'isl-stock');
    // 掘った数の多い順に 4 つまで（まだこの町で掘っていないものは、足りないときだけ ？？？ で）
    const known = res.best.filter((x) => x.n > 0);
    for (const x of [...known, ...res.best.filter((y) => y.n <= 0)].slice(0, Math.max(res.need, Math.min(4, known.length)))) {
      const ok = x.n >= res.dug;
      const c = h('span', `isl-chip isl-chief-topic ${ok ? 'is-ok' : x.n > 0 ? '' : 'is-unknown'}`);
      c.append(extIcon(x.id, 32), h('small', '', x.n > 0 || researchOf(s, x.id) > 0 ? `${Math.min(x.n, res.dug)} / ${res.dug}${ok ? ' ✔' : ''}` : t('？？？', '???')));
      rrow.append(c);
    }
    body.append(h('h4', res.have >= res.need ? 'isl-good' : '', t(`この町で ${res.dug} 個掘った出土品 ${res.have} / ${res.need} 種`, `Finds dug ${res.dug}× here: ${res.have} / ${res.need}`)), rrow);
  }
  const acts = h('div', 'isl-row isl-pop-acts');
  const lock = presentLock(s);
  const go = btn(lock === 'done' ? t('発表済み', 'Presented') : t('📜 研究成果を発表する', '📜 Present findings'), () => hooks.present?.(), canPresent(s) ? 'is-on is-guide' : '');
  go.disabled = !canPresent(s);
  acts.append(go);
  body.append(acts);
  if (lock === 'not-yet') body.append(h('small', 'isl-warn', res ? t(`お題がそろい、この町の出土品 ${res.need} 種をこの町で ${res.dug} 個ずつ掘り出したら発表できる（お題 あと ${n - a} つ・出土品 ${res.have} / ${res.need} 種）`, `Present once all targets are found and ${res.need} of this town’s finds are dug ${res.dug}× here (targets ${n - a} to go · finds ${res.have} / ${res.need})`) : t(`お題がそろったら発表できる（あと ${n - a} つ）`, `Present once all targets are found (${n - a} to go)`)));
  else if (lock === 'research' && res) body.append(h('small', 'isl-warn', t(`🔒 発表には、この町の出土品 ${res.need} 種を、この町で ${res.dug} 個ずつ掘り出そう（いま ${res.have} / ${res.need} 種）。同じ遺物を掘り重ねよう`, `🔒 To present, dig up ${res.need} of this town’s finds ${res.dug}× each here (now ${res.have} / ${res.need}). Dig the same relics again`)));
  else if (lock === 'done') body.append(h('small', 'isl-dim', t('このセクタの研究成果は発表済み。', 'Findings already presented here.')));
  return body;
}

/**
 * 荒れ地（未開拓エリア）の吹き出し：名前・許可の有無・掘った割合・お題の気配・ボタン
 * （許可が無い：📜 発掘許可を申請する／許可がある：⛏ 発掘する（15 秒）・📖 研究ノート／掘りきった：復興した土地・ダンジョンの入り口は別の吹き出し）。
 * 発掘との出会いの前は「まだ発掘許可がない」だけ（チュートリアルの案内の邪魔をしない）
 */
function wastePop(s: P1State, k: number, body: HTMLElement, hooks: TileHooks, at: [number, number]): HTMLElement {
  const st = s.dig!.sites[k];
  const met = digMet(s);
  if (s.dig?.dungeon?.site === k) return dungeonPop(s, body, hooks);
  if (st.revived) return revivedPop(s, k, body, hooks, at);
  const state = st.done ? t('掘りきった', 'Fully dug') : st.permit ? t('発掘許可あり', 'Permit granted') : t('発掘許可なし', 'No permit');
  body.append(meta([[t('所有者', 'Owner'), t('Lime の国', 'Kingdom of Lime')], [t('状態', 'Status'), state]]));
  body.append(h('p', '', t('Lime が復興を進めている荒れ地。国の発掘許可をもらって掘りきると、建物を建てられるようになる。栄えていた頃の Lime の遺物が眠っている。', 'A wasteland Lime is reviving. Dig it out with a national permit and it becomes buildable. Relics of Lime’s golden age lie beneath.')));
  if (!met) {
    body.append(h('p', 'isl-dim', t('まだ発掘許可がない。', 'No dig permit yet.')));
    return body;
  }
  const grid = h('div', 'isl-pop-grid');
  stat(grid, t('掘った割合', 'Dug'), `${Math.round(siteProgress(s, k) * 100)}%`);
  const tp = siteTopic(s, k);
  if (tp !== 'none') stat(grid, t('お題', 'Target'), tp === 'found' ? t('見つけ済み', 'Found') : t('？ 何かが眠っている気配', '? Something sleeps here'), tp === 'found' ? '' : 'isl-gold');
  // 常駐（自動化）：作業していない日も、この荒れ地を発掘隊が掘っている
  const sd = standing(s);
  if (sd && sd.site === k && !s.digRun) stat(grid, t('発掘隊', 'Dig crew'), t(`常駐中：1 日 ${sd.perDay} 打`, `Standing: ${sd.perDay} strikes/day`), 'isl-good');
  body.append(grid);
  const acts = h('div', 'isl-row isl-pop-acts');
  if (st.done) {
    const b = btn(t('掘りきった', 'Fully dug'), () => undefined);
    b.disabled = true;
    acts.append(b);
  } else if (!st.permit) {
    const fee = permitFee(s);
    const lock = permitLock(s, k);
    const b = btn(fee > 0 ? t(`📜 発掘許可を申請する（${money(fee)}）`, `📜 Apply for a dig permit (${money(fee)})`) : t('📜 発掘許可を申請する（無料）', '📜 Apply for a dig permit (free)'), () => hooks.permit?.(k), `isl-pop-permit ${lock ? '' : 'is-on'}`);
    b.disabled = !!lock;
    acts.append(b);
    body.append(acts);
    if (lock === 'money') body.append(h('small', 'isl-bad', t(`あと ${money(fee - s.money)}`, `${money(fee - s.money)} short`)));
    else body.append(h('small', 'isl-dim', t('国の役所に申請する。一度もらえば、何度でも掘れる（セクタの 1 か所目は無料）。', 'Apply at the national office. Once granted, dig as often as you like (a sector’s first permit is free).')));
    return body;
  } else {
    const meet = (s.flags.digMeet === 'tap' || (s.flags.digMeet === 'open' && !s.digRun)) && runLock(s, k) === null;
    const sec = sessionSec(s);
    const go = btn(t(`⛏ 発掘する（${sec} 秒）`, `⛏ Dig (${sec} s)`), () => hooks.dig?.(k), `isl-pop-dig is-on ${meet ? 'is-guide' : ''}`);
    const rl = runLock(s, k);
    go.disabled = rl !== null;
    acts.append(go);
    // いまの許可で掘れるマスが残っていない：深い層の許可が要る
    if (rl === 'deep') body.append(h('small', 'isl-warn', DEEP_LOCK()));
    if (hooks.notes) acts.append(btn(t('📖 研究ノート', '📖 Notebook'), () => hooks.notes?.()));
    if (s.monthPause) body.append(h('small', 'isl-warn', t('発掘を始めると、次の月が始まるよ（作業のあいだは時間が流れる）。', 'Digging starts the next month (time flows while you dig).')));
  }
  body.append(acts);
  return body;
}

/** 復興した土地：建物を建てられる（遺物の展示館はここにだけ）・増えた家 */
function revivedPop(s: P1State, k: number, body: HTMLElement, hooks: TileHooks, at: [number, number]): HTMLElement {
  const st = s.dig!.sites[k];
  body.append(meta([[t('所有者', 'Owner'), t('売り地', 'For sale')], [t('状態', 'Status'), t('🌱 復興した土地', '🌱 Revived land')]]));
  body.append(h('p', '', t('荒れ地を掘りきって整地した、新しい土地。建物を建てられる（遺物の展示館はここにだけ）。まわりに住む人も増えた。', 'Fresh land, dug out and leveled from the wasteland. You can build here (the relic museum only goes on such land). More people now live nearby.')));
  const grid = h('div', 'isl-pop-grid');
  stat(grid, t('増えた家', 'New homes'), t(`+${st.homes ?? 0} 軒`, `+${st.homes ?? 0}`), 'isl-good');
  stat(grid, t('復興', 'Revived'), t(`${revivedSites(s).length} / ${s.dig!.sites.length}`, `${revivedSites(s).length} / ${s.dig!.sites.length}`));
  body.append(grid);
  const row = h('div', 'isl-row isl-pop-acts');
  row.append(btn(t('ここに建てる', 'Build here'), () => hooks.buildHere(at[0], at[1]), 'is-on'));
  body.append(row);
  if (!(st.path ?? []).length) body.append(h('small', 'isl-warn', t('まわりが建物でふさがっていて、道路への小道が通っていない。', 'Buildings block the way, so no path to the road could be laid.')));
  return body;
}
/** ダンジョンの入り口：潜る（発掘作業）・最深記録・入った回数・このダンジョンで見つけたもの。許可は要らない */
function dungeonPop(s: P1State, body: HTMLElement, hooks: TileHooks): HTMLElement {
  const dg = s.dig!.dungeon!;
  body.append(meta([[t('所有者', 'Owner'), t('Lime の国', 'Kingdom of Lime')], [t('状態', 'Status'), t('入るたびに中が変わる', 'Changes every visit')]]));
  body.append(h('p', '', t('荒れ地の底で見つかった、古い地下の遺跡。そのセクタの出土品が無尽蔵に掘れて、入るたびに元に戻る。奥深くからは、本来このセクタでは手に入らない遺物も…。', 'Old underground ruins found beneath the wasteland. This sector’s finds never run out and the walls reset every visit. Deep inside lie relics not normally found here…')));
  const grid = h('div', 'isl-pop-grid');
  stat(grid, t('最深記録', 'Deepest'), t(`最深 ${dg.best} 層`, `Layer ${dg.best}`), 'isl-gold');
  stat(grid, t('掘れる層', 'Can dig'), t(`${dungeonDepth(s)} / 6 層（深い層の許可）`, `${dungeonDepth(s)} / 6 (deep-layer permit)`));
  stat(grid, t('入った回数', 'Visits'), t(`${dg.runs} 回`, `${dg.runs}`));
  body.append(grid);
  if (dg.found.length) {
    const got = h('div', 'isl-pop-topics');
    got.append(h('small', 'isl-dim', t('このダンジョンで見つけたもの', 'Found in this dungeon')));
    const row = h('div', 'isl-row');
    for (const id of dg.found.slice(-12)) {
      const ic = extIcon(id, 32);
      ic.title = extName(id);
      row.append(ic);
    }
    got.append(row);
    body.append(got);
  }
  const acts = h('div', 'isl-row isl-pop-acts');
  const sec = sessionSec(s);
  const go = btn(t(`⛏ ダンジョンに潜る（${sec} 秒）`, `⛏ Dive into the dungeon (${sec} s)`), () => hooks.dig?.(DUNGEON), 'isl-pop-dig is-on');
  go.disabled = runLock(s, DUNGEON) !== null;
  acts.append(go);
  if (hooks.notes) acts.append(btn(t('📖 研究ノート', '📖 Notebook'), () => hooks.notes?.()));
  body.append(acts);
  if (dungeonDepth(s) < 6) body.append(h('small', 'isl-dim', t('もっと奥は「深い層の許可」の Lv4・5 で掘れる（スキル → 発掘）。', 'Deeper layers open at Deep-layer permit Lv4 and Lv5 (Skills → Digging).')));
  if (s.monthPause) body.append(h('small', 'isl-warn', t('潜ると、次の月が始まるよ（作業のあいだは時間が流れる）。', 'Diving starts the next month (time flows while you dig).')));
  return body;
}

/** 関所：通行料を払うと開通して、次のランドセクタへ行ける */
function gate(s: P1State, body: HTMLElement, hooks: TileHooks): HTMLElement {
  body.append(meta([[t('管理者', 'Keeper'), t('ランドの自治体', 'Land government')], [t('この先', 'Beyond'), t('となりのランドセクタ', 'Next land sector')]]));
  body.append(h('p', '', t('ランドのふちにある関所。この先は、まだ見ぬとなりのランドセクタです。まとまった通行料を納めると開通し、次のセクタへ進めるようになります。', 'A gate at the edge of the land. Beyond lies the next land sector. Pay the toll to open it and move on.')));
  if (s.gateOpen) {
    body.append(h('p', 'isl-gold', t('開通済み！ 関所の先のセクタは、ランドマップから行けます。', 'Open! Reach the sectors beyond from the land map.')));
    const row = h('div', 'isl-row isl-pop-acts');
    row.append(btn(t('ランドマップを開く', 'Open the land map'), () => hooks.land(), 'is-on'));
    body.append(row);
    return body;
  }
  const toll = gateToll(s);
  const grid = h('div', 'isl-pop-grid');
  stat(grid, t('通行料', 'Toll'), money(toll), 'isl-gold');
  stat(grid, t('資金', 'Funds'), money(s.money));
  body.append(grid);
  body.append(h('p', 'isl-dim', t('通行料は、このエリアで 1 位の会社のひと月の売上くらい。エリア 1 位を取れるくらい稼げたら、開けられます。', 'The toll is about one month of sales of the #1 company here. Once you earn like the area leader, you can open it.')));
  const row = h('div', 'isl-row isl-pop-acts');
  const pay = btn(t(`${money(toll)} を払って開通する`, `Pay ${money(toll)} to open`), () => hooks.gate(), 'is-on');
  pay.disabled = s.money < toll;
  row.append(pay);
  body.append(row);
  if (s.money < toll) body.append(h('small', 'isl-dim', t(`あと ${money(toll - s.money)} 足りません。`, `${money(toll - s.money)} short.`)));
  return body;
}

function empty(s: P1State, i: number, j: number, body: HTMLElement, hooks: TileHooks) {
  const wk = wasteAt(s, i, j);
  if (wk >= 0 && s.dig) return { title: s.dig.dungeon?.site === wk ? t('ダンジョンの入り口', 'Dungeon entrance') : s.dig.sites[wk]?.revived ? t(`${wasteName(s.dig.sector, wk)}（復興）`, `${wasteName(s.dig.sector, wk)} (revived)`) : wasteName(s.dig.sector, wk), body: wastePop(s, wk, body, hooks, [i, j]) };
  const g = ground(s, i, j);
  if (g === 'road') {
    body.append(meta([[t('所有者', 'Owner'), t('エリアの自治体', 'Local government')]]), h('p', '', t('荷車やお客さんが通る道路。建物の入口は道路の方に向けます。', 'A road for carts and shoppers. Entrances must face a road.')));
    return { title: t('道路', 'Road'), body };
  }
  if (g === null) {
    const edge = i === -1 || j === -1 || i === s.n || j === s.n;
    body.append(h('p', '', edge ? t('区画のふちの砂浜。建物は建てられません。', 'The beach at the edge of the district. Nothing can be built here.') : t('海。その先には、まだ見ぬランドが広がっています。', 'The sea. Unknown lands lie beyond.')));
    return { title: edge ? t('砂浜', 'Beach') : t('海', 'Sea'), body };
  }
  const ok = allowedDirs(s, 'general_store', i, j).length > 0;
  body.append(meta([[t('所有者', 'Owner'), t('売り地', 'For sale')]]));
  body.append(h('p', '', ok ? t('道路に面した空き地。工房やお店を建てられます。', 'An empty lot facing a road. You can build here.') : t('道路に面していない空き地。建物は道路に面した場所にしか建てられません。', 'An empty lot away from the road. Buildings must face a road.')));
  if (ok) {
    const row = h('div', 'isl-row isl-pop-acts');
    row.append(btn(t('ここに建てる', 'Build here'), () => hooks.buildHere(i, j), 'is-on'));
    body.append(row);
  }
  return { title: t('空き地', 'Empty lot'), body };
}

function mine(ctx: Ctx, b: PBuilding, body: HTMLElement, hooks: TileHooks): HTMLElement {
  const s = ctx.s();
  const kind = P1B[b.id]?.kind;
  const redo = () => {
    ctx.save();
    ctx.refresh();
    hooks.redraw();
  };
  // 段 UI3：いちばん上に担当のヒーローへの指示（工房の職人・お店の店長）
  const ob = orderBox(ctx, b, hooks);
  if (ob) body.append(ob);
  // お店：店内の様子（店員・主力商品が決まっていなければ、その場で決める枠）
  if (kind === 'shop' && b.left <= 0 && s.shops[b.uid]) body.append(shopView(ctx, b.uid, redo));
  body.append(meta([[t('建築者', 'Builder'), t('あなたの会社', 'Your company')], [t('所有者', 'Owner'), t('あなたの会社', 'Your company')]]));
  body.append(h('p', '', DESC[b.id] ?? ''));
  const grid = h('div', 'isl-pop-grid');
  if (b.left > 0) {
    stat(grid, t('状態', 'Status'), t(`工事中（あと ${b.left} 日）`, `Building (${b.left} d left)`), 'is-wide');
    body.append(grid);
    return body;
  }
  if (kind === 'shop') {
    const sh = s.shops[b.uid];
    const st = sh?.staff != null ? staffOf(s, sh.staff) : null;
    const open = (st && !st.resting) || (sh?.part ?? 0) > 0;
    if (open) stat(grid, t('状態', 'Status'), t('営業中', 'Open'), 'is-wide');
    else {
      // 休業中：理由のすぐ横に、直すボタン
      const c = h('div', 'isl-pop-stat is-wide is-bad isl-pop-act');
      const txt = h('div');
      txt.append(h('small', '', t('状態', 'Status')), h('b', '', st?.resting ? t('休業中（店員が休憩中）', 'Closed (clerk resting)') : t('休業中（売り場に人がいません）', 'Closed (nobody on the floor)')));
      c.append(txt, btn(t('ヒーローを配置', 'Assign a hero'), () => pickClerk(ctx, b.uid, redo), 'is-on'));
      grid.append(c);
    }
    if (sh) {
      stat(grid, t('今月の売上', 'Sales this month'), money(sh.rev));
      stat(grid, t('今月の粗利率', 'Gross margin'), rate(sh.rev, sh.cost));
      stat(grid, t('先月の売上', 'Last month'), sh.last ? money(sh.last.rev) : '—');
      stat(grid, t('先月の利益率', 'Last month margin'), sh.last ? rate(sh.last.rev, sh.last.cost) : '—');
      // 商圏：近くの家・競合・自社の店、工房（拠点）からの片道
      const area = shopArea(s, b);
      stat(grid, t('近くの家', 'Homes nearby'), t(`${area.homes} 軒`, `${area.homes}`));
      stat(grid, t('近くの競合', 'Rivals nearby'), area.rivals.length ? area.rivals.map((r) => rivalName(r)).join(t('・', ', ')) : t('なし', 'None'), area.rivals.length ? 'is-bad' : '');
      stat(grid, t('工房から', 'From workshop'), area.way.from && area.way.from.id !== 'workshop' ? t(`片道 ${area.way.days.toFixed(1)} 日（物流拠点から）`, `${area.way.days.toFixed(1)} d (via hub)`) : t(`片道 ${area.way.days.toFixed(1)} 日`, `${area.way.days.toFixed(1)} d one way`), area.way.days > 2.5 ? 'is-bad' : '');
      if (area.mine) stat(grid, t('近くの自社の店', 'Own shops nearby'), t(`${area.mine} 軒（お客さんを取り合う）`, `${area.mine} (they share customers)`), 'is-bad');
      body.append(grid);
      const goods = h('div', 'isl-stock');
      sh.shelves.forEach((x) => {
        if (!x) return;
        const c = h('span', 'isl-chip');
        c.append(skuIcon(x, 24), h('small', '', t(`${skuName(x)} 棚 ${sh.shelf[x] ?? 0}・裏 ${sh.storage[x] ?? 0}`, `${skuName(x)} shelf ${sh.shelf[x] ?? 0}, back ${sh.storage[x] ?? 0}`)));
        goods.append(c);
      });
      if (!goods.childElementCount) goods.append(h('small', 'isl-warn', t('並べる商品が決まっていません', 'No product chosen')));
      body.append(goods, h('small', 'isl-dim', t(`裏に置ける数 ${storageCap(b, s)}・利益率は維持費も含めた月の数字（今月の粗利率は素材代とアルバイト代だけ）`, `Backroom ${storageCap(b, s)}. Last month’s margin includes upkeep; this month’s counts materials and part-timers only.`)));
    }
  } else if (kind === 'depot') {
    // 段 TRADE1b：境の拠点なら「📦 輸入」（となり町の工房の商品の札。押すと選ぶ・もう一度で外す）
    const fb = feedBox(s, b, (msg) => {
      if (msg) ctx.toast(msg);
      redo();
    });
    if (fb) body.insertBefore(fb, body.firstChild);
    const served = myShops(s).filter((x) => oneWay(s, x).from?.uid === b.uid);
    stat(grid, t('ここから運ぶお店', 'Shops served from here'), served.length ? served.map((x) => DEF[x.id].name).join(t('・', ', ')) : t('なし（工房からのほうが近い）', 'None (the workshop is closer)'), 'is-wide');
    // 段 UI5d：物流拠点も倉庫の代わりに置ける（置き場所の合計に入る）
    stat(grid, t('置き場所（全体）', 'Storage (total)'), t(`${poolUsed(s)} / ${poolCap(s)} 個（${Math.round((poolUsed(s) / Math.max(1, poolCap(s))) * 100)}%）`, `${poolUsed(s)} / ${poolCap(s)} (${Math.round((poolUsed(s) / Math.max(1, poolCap(s))) * 100)}%)`), 'is-wide');
    stat(grid, t('この拠点', 'This hub'), t(`${roomOf(b)} 個（保管棚 ${invLv(b, 'dock')}/${INVEST.dock.cost.length} 段）`, `${roomOf(b)} (racks ${invLv(b, 'dock')}/${INVEST.dock.cost.length})`), 'is-wide');
    body.append(grid, h('small', 'isl-dim', t('工房からここまではトラックの定期便で速く運び、ここから近くのお店へ荷車で届けます。遠くにお店を出したら、そのそばに建てましょう。', 'A truck shuttles goods here from the workshop; carts deliver from here to nearby shops. Build one near your far shops.')));
  } else if (kind === 'warehouse') {
    stat(grid, t('置き場所（全体）', 'Storage (total)'), t(`${poolUsed(s)} / ${poolCap(s)} 個（${Math.round((poolUsed(s) / Math.max(1, poolCap(s))) * 100)}%）`, `${poolUsed(s)} / ${poolCap(s)} (${Math.round((poolUsed(s) / Math.max(1, poolCap(s))) * 100)}%)`), 'is-wide');
    // 段 UI5d：倉庫の強化の段
    stat(grid, t('この倉庫', 'This warehouse'), t(`${roomOf(b)} 個（強化 ${invLv(b, 'rack')}/${INVEST.rack.cost.length} 段）`, `${roomOf(b)} (upgrade ${invLv(b, 'rack')}/${INVEST.rack.cost.length})`), 'is-wide');
    body.append(grid);
  } else if (kind === 'museum') {
    // 遺物の展示館：展示の数・価値・先月の来館と入館料・次の節目
    const mk = museumMarks(s);
    stat(grid, t('展示', 'Exhibits'), t(`${(s.museum?.items ?? []).filter((x) => x != null).length} / ${museumSlots(s)} 枠`, `${(s.museum?.items ?? []).filter((x) => x != null).length} / ${museumSlots(s)}`));
    stat(grid, t('展示の価値', 'Exhibit value'), `${museumValue(s)}`, 'isl-gold');
    stat(grid, t('先月の来館', 'Last month'), s.museum?.last ? t(`${s.museum.last.visitors} 人・${money(s.museum.last.income)}`, `${s.museum.last.visitors} · ${money(s.museum.last.income)}`) : '—');
    stat(grid, t('次の節目', 'Next milestone'), mk.next != null ? t(`${mk.next}（あと ${mk.left}）`, `${mk.next} (${mk.left} to go)`) : t('すべて達成', 'All reached'));
    body.append(grid);
  } else if (kind === 'workshop') {
    stat(grid, t('作業台', 'Benches'), `${s.slots.length}`);
    stat(grid, t('動いている作業台', 'Working'), `${s.slots.filter((x) => x.running).length}`);
    stat(grid, t('今月作った数', 'Made this month'), t(`${s.ws.made} 個`, `${s.ws.made}`));
    stat(grid, t('今月作った価値', 'Value made'), money(s.ws.value));
    stat(grid, t('先月作った数', 'Last month'), s.ws.last ? t(`${s.ws.last.made} 個`, `${s.ws.last.made}`) : '—');
    stat(grid, t('置き場所', 'Storage'), t(`${poolUsed(s)} / ${poolCap(s)} 個`, `${poolUsed(s)} / ${poolCap(s)}`));
    stat(grid, t('運ぶ前の商品', 'Goods to haul'), t(`${Object.values(s.stock).reduce<number>((a, n) => a + (n ?? 0), 0)} 個`, `${Object.values(s.stock).reduce<number>((a, n) => a + (n ?? 0), 0)}`));
    body.append(grid);
    // 段 FACTORY1a：町工場・大工場への建て替え（チュートリアルのあいだは出さない）
    const fb = ctx.step?.() ? null : facBox(ctx, s);
    if (fb) body.append(fb);
  }

  const acts = h('div', 'isl-row isl-pop-acts');
  if (kind === 'warehouse') acts.append(btn(t('調達を開く', 'Open buying'), () => openBuy(ctx), 'is-on'));
  else if (kind === 'museum') acts.append(btn(t('🏛 展示を見る', '🏛 View exhibits'), () => hooks.museum?.(), `is-on ${museumOpen(s) && !(s.museum?.items ?? []).some((x) => x != null) ? 'is-guide' : ''}`));
  // 段 TRADE1b：物流拠点には「お店を開く」を出さない（拠点の中の画面は無い。輸入は上の「📦 輸入」）
  else if (kind !== 'depot') {
    // チュートリアル：建物の中の画面は、ここから開くと覚えてもらう
    const step = ctx.step?.();
    const guide = step === 'craft' && kind === 'workshop';
    acts.append(btn(kind === 'workshop' ? (b.lv ? t(`${bName(b)}を開く`, `Open ${bName(b)}`) : t('工房を開く', 'Open workshop')) : t('お店を開く', 'Open shop'), () => (kind === 'workshop' ? openWorkshop(ctx) : openShop(ctx, b.uid)), guide ? 'is-on is-guide' : 'is-on'));
  }
  const mv = btn(t(`移転 ${money(moveCost(b))}`, `Move ${money(moveCost(b))}`), () => hooks.move(b.uid));
  // 段 FACTORY1a：建て替えの途中は移転しない
  mv.disabled = s.money < moveCost(b) || !!b.up;
  acts.append(mv);
  if (b.id === 'workshop') {
    const x = btn(t('撤去（本店はできません）', 'Demolish (not the head office)'), () => undefined);
    x.disabled = true;
    acts.append(x);
  } else
    acts.append(
      btn(t(`撤去（${money(refundOf(b))} 戻る）`, `Demolish (+${money(refundOf(b))})`), () => {
        confirmBox(body, t(`${DEF[b.id].name}を撤去しますか？ 棚と裏の商品は工房の倉庫に戻ります。`, `Demolish ${DEF[b.id].name}? Goods go back to the workshop.`), () => {
          demolish(s, b.uid);
          ctx.toast(t(`${DEF[b.id].name}を撤去しました`, `Demolished ${DEF[b.id].name}`));
          ctx.save();
          ctx.refresh();
          hooks.close();
        });
      }, 'is-danger'),
    );
  body.append(acts, h('small', 'isl-dim', t(`移転すると約 ${Math.max(1, Math.ceil((P1B[b.id]?.days ?? 2) / 2))} 日休業します。在庫と設備はそのままです。`, `Moving closes it for about ${Math.max(1, Math.ceil((P1B[b.id]?.days ?? 2) / 2))} days; stock and upgrades stay.`)));
  if (kind === 'shop' || kind === 'workshop' || kind === 'warehouse' || kind === 'depot' || kind === 'museum') body.append(h('h4', '', t('設備投資', 'Capital investment')), investList(ctx, b, hooks.redraw));
  return body;
}

function confirmBox(body: HTMLElement, text: string, yes: () => void) {
  body.querySelector('.isl-pop-confirm')?.remove();
  const c = h('div', 'isl-pop-confirm');
  const row = h('div', 'isl-row');
  row.append(btn(t('撤去する', 'Demolish'), yes, 'is-danger'), btn(t('やめる', 'Cancel'), () => c.remove()));
  c.append(h('p', '', text), row);
  body.append(c);
  c.scrollIntoView({ block: 'nearest' });
}

function rival(ctx: Ctx, b: PBuilding, body: HTMLElement, hooks: TileHooks): HTMLElement {
  const s = ctx.s();
  const rid = b.owner;
  const company = rivalName(rid);
  const def = rivalDef(rid);
  const st = s.rivals.find((r) => r.id === rid);
  body.append(meta([[t('建築者', 'Builder'), company], [t('所有者', 'Owner'), company]]));
  body.append(h('p', '', t(`同じエリアで物販をしている同業他社「${company}」のお店です。`, `A store of ${company}, a retail rival in your area.`) + (DESC[b.id] ? ` ${DESC[b.id]}` : '')));
  const lv = intelLv(s, rid);
  const last = s.rivalLast[rid];
  const grid = h('div', 'isl-pop-grid');
  stat(grid, t('先月の売上（公開）', 'Last month (public)'), last ? money(last.total) : '—', 'is-wide');
  // 商圏の取り合い（Rare の町 ②）：この店の取り分と撤退の危険
  const ar = s.area?.stores.find((x) => x.uid === b.uid);
  if (ar) {
    const r = storeRisk(ar, s);
    stat(grid, t('この店の商圏の取り分', 'This store’s share'), t(`${pct(ar.share)}（開店 ${pct(ar.share0)}）`, `${pct(ar.share)} (open ${pct(ar.share0)})`), r.below ? 'is-good' : '');
    stat(grid, t('撤退の危険', 'Closing risk'), r.below ? t(`あり（あと ${Math.max(1, RARE_AREA.quitMonths - ar.weak)} か月）`, `Yes (${Math.max(1, RARE_AREA.quitMonths - ar.weak)} mo)`) : t('なし', 'None'), r.below ? 'is-good' : '');
  }
  body.append(grid);

  const box = h('div', 'isl-intel');
  box.append(h('h4', '', t(`調査 ${lv} / ${INTEL.length}`, `Research ${lv} / ${INTEL.length}`)));
  const secret = (k: string, open: boolean, fill: (el: HTMLElement) => void) => {
    const row = h('div', `isl-intel-row ${open ? '' : 'is-locked'}`);
    row.append(h('small', 'isl-dim', k));
    const v = h('div', 'isl-stock');
    if (open) fill(v);
    else v.append(h('b', '', '???'));
    row.append(v);
    box.append(row);
  };
  secret(t('① 扱っている商品と売り場の強さ', '① Products and pull'), lv >= 1, (v) => {
    for (const [k, w] of Object.entries(st?.sells ?? {})) {
      if (!w) continue;
      const c = h('span', 'isl-chip');
      c.append(skuIcon(sku(k, 'C'), 22), h('small', '', `${PRODUCT[k].name} ${w.toFixed(1)}`));
      v.append(c);
    }
  });
  secret(t('② 先月の売上（商品別）', '② Last month by product'), lv >= 2, (v) => {
    const by = Object.entries(last?.by ?? {}).filter(([, n]) => (n ?? 0) > 0);
    if (!by.length) v.append(h('small', '', t('まだ月の締めがありません', 'No month closed yet')));
    for (const [k, n] of by) v.append(h('span', 'isl-chip', `${PRODUCT[k].name} ${money(n ?? 0)}`));
    if (last) v.append(h('span', 'isl-chip', t(`エクステ以外 ${money(Math.max(0, last.total - by.reduce((a, [, n]) => a + (n ?? 0), 0)))}`, `Other ${money(Math.max(0, last.total - by.reduce((a, [, n]) => a + (n ?? 0), 0)))}`)));
  });
  secret(t('③ 利益率と伸び', '③ Margin and growth'), lv >= 3, (v) => {
    v.append(h('span', 'isl-chip', t(`利益率 ${Math.round((def?.margin ?? 0) * 100)}%`, `Margin ${Math.round((def?.margin ?? 0) * 100)}%`)), h('span', 'isl-chip', t('毎月 1% ずつ強くなる', 'Grows 1% a month')));
  });

  const who = s.staff.find((x) => x.task === 'intel' && x.target === rid);
  if (lv >= INTEL.length) box.append(h('p', 'isl-good', t('調査は完了しました。', 'Research complete.')));
  else if (who) {
    const done = s.intel[rid] ?? 0;
    const prev = INTEL[lv - 1] ?? 0;
    const next = INTEL[lv];
    const days = Math.ceil((next - done) / Math.max(0.1, speed(who, 'intel')));
    box.append(h('p', '', t(`${heroName(who.hero)}が調査中：次の段階まで約 ${days} 日`, `${heroName(who.hero)} is researching: ~${days} days to the next stage`)), bar((done - prev) / (next - prev), 'var(--isl-gold)'));
  } else {
    const row = h('div', 'isl-row');
    row.append(
      btn(t('ヒーローを調査に出す', 'Send a hero to research'), () =>
        pickHero(ctx.root, s, {
          title: t(`${company}を調査する`, `Research ${company}`),
          task: 'intel',
          current: null,
          onPick: (v) => {
            if (v == null) return;
            assign(s, v, 'intel', rid);
            ctx.toast(t(`${heroName(v)}が${company}の調査を始めました`, `${heroName(v)} started researching ${company}`));
            ctx.save();
            ctx.refresh();
            hooks.redraw();
          },
        }),
      ),
    );
    box.append(row, h('small', 'isl-dim', t('調査は INT と AGI が高いヒーローが得意です。調査中はほかの仕事をしません。', 'High INT and AGI heroes research best. They do nothing else meanwhile.')));
  }
  body.append(box);

  // 出店の作戦：近くで同じ商品を売ると、このお店のお客さんを取り合える
  box.append(h('small', 'isl-dim', t('このお店の近くで同じ商品を売ると、お客さんを取り合えます（このお店の売上も減ります）。離れた場所に出せば、取り合わずに新しいお客さんに届きます。', 'Selling the same items near this store means fighting over its customers (its sales drop too). A shop farther away reaches new customers instead.')));

  // 他店でバイト：ヒーローをこのお店で働かせて、日給をもらう
  const side = h('div', 'isl-intel');
  side.append(h('h4', '', t('このお店でバイト', 'Work part-time here')));
  const workers = s.staff.filter((x) => x.task === 'side' && x.target === rid);
  for (const w of workers) {
    const r = h('div', 'isl-row');
    r.append(h('span', '', t(`${heroName(w.hero)}がバイト中（日給 ${money(sidePay(w))}）`, `${heroName(w.hero)} working (${money(sidePay(w))}/day)`)), btn(t('呼び戻す', 'Call back'), () => {
      assign(s, w.hero, null);
      ctx.save();
      ctx.refresh();
      hooks.redraw();
    }));
    side.append(r);
  }
  side.append(
    btn(t('ヒーローをバイトに出す', 'Send a hero to work here'), () => sendSide(ctx, rid, company, hooks.redraw), 'is-on'),
    h('small', 'isl-dim', t('日給がもらえ、ときどき能力が上がります。バイト中は自社の仕事をしません。', 'Earns a daily wage and sometimes raises a stat. They skip company work meanwhile.')),
  );
  body.append(side);

  const acts = h('div', 'isl-row isl-pop-acts');
  // 段 H2：Epic の町では「買収の打診」（町の 1 位は売らない・撤退・買収済み・買える数・ほかの話の途中は理由を出す）。ほかのランクの町は Epic の町で
  if (legalHere(s)) {
    const lock = maTileLock(s, rid);
    const d = dealOf(s);
    const x = btn(d?.rid === rid ? t('🤝 買収の話を見る', '🤝 View the talks') : t(`🤝 買収の打診（目安 ${money(guidePrice(s, rid))}）`, `🤝 Acquisition approach (guide ${money(guidePrice(s, rid))})`), () => hooks.ma?.(rid), lock && d?.rid !== rid ? '' : 'is-on');
    x.disabled = !!lock && d?.rid !== rid;
    x.dataset.focus = 'ma-tile';
    acts.append(x);
    body.append(acts);
    if (lock && d?.rid !== rid) body.append(h('small', lock === MA_LOCK_TEXT.top() ? 'isl-bad' : 'isl-dim', lock));
  } else {
    const x = btn(t('🔒 買収の打診', '🔒 Acquisition approach'), () => undefined);
    x.disabled = true;
    acts.append(x);
    body.append(acts, h('small', 'isl-dim', t('他社の買収（M&A）は Epic の町で、法務の部門が受け持ちます。', 'Acquiring rivals (M&A) happens in Epic towns, handled by Legal.')));
  }
  const sab = btn(t('🔒 妨害工作', '🔒 Sabotage'), () => undefined);
  sab.disabled = true;
  body.append(sab, h('small', 'isl-dim', t('妨害工作は次の更新で（準備中）。', 'Sabotage comes in a later update.')));
  void skuParts;
  return body;
}

/** ヒーローを他社のお店へバイトに出す（引き出しで選ぶ） */
export function sendSide(ctx: Ctx, rid: string, company: string, done: () => void) {
  const s = ctx.s();
  pickHero(ctx.root, s, {
    title: t(`${company}でバイト`, `Part-time at ${company}`),
    task: 'side',
    current: null,
    note: t('販売が得意なヒーローほど日給が高くなります。待機中のヒーローを出すと、自社の仕事が空きません。', 'Better sellers earn more. Sending a free hero keeps your own jobs covered.'),
    onPick: (v) => {
      if (v == null) return;
      assign(s, v, 'side', rid);
      const st = staffOf(s, v);
      ctx.toast(t(`${heroName(v)}が${company}でバイトを始めました（日給 ${money(st ? sidePay(st) : 0)}）`, `${heroName(v)} started part-time at ${company} (${money(st ? sidePay(st) : 0)}/day)`));
      ctx.save();
      ctx.refresh();
      done();
    },
  });
}
