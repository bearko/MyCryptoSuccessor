/**
 * 段 UIX3b：営業「商圏の取り合い」（入のときだけ。docs/ISLAND_UIX.md「画面：商圏の取り合い」）。画面の部品（sparts.ts：uxp-）で組み直した。
 * 商圏の地図（canvas：p1/tradeui.ts の areaMiniMap）と、地図に重ねる表示はそのまま使う。会社ごとの取り分・自社の取り分の推移（縦の棒）・
 * 出店の候補地（ここに入る＝お金を払う手応え）・撤退と空き店舗・他社の店（撤退の危険の目盛り）。器は今の札（open()）。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxLamp } from '../parts';
import { uxSfx } from '../sound';
import { uxpGap, uxpRank, uxpStamp } from '../sparts';
import { uxHelp, uxInfo, uxRow, uxRows } from '../win';
import { B } from './b-deps';
import { bIcon } from './b-icons';
import { bEmpty, bHead, done, histBars, key, noEmoji, num, payFx, put, sheet, stampLater } from './b-kit';
import './trade.css';
import type { Ctx } from '../../p1/screens';

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** 撤退の危険の目盛り（2 か月で撤退）：点いているランプの数 */
export const riskLamps = (weak: number, below: boolean, months: number) => Array.from({ length: months }, (_x, k) => k < weak + (below ? 1 : 0));
/** 撤退まであと何か月か */
export const quitLeft = (weak: number, below: boolean, months: number) => Math.max(0, months - weak - (below ? 1 : 0));

/**
 * 束 R（R6a）：窓の階層。1 段目＝要点（自社の取り分と先月からの動き）と「？」・会社ごとの取り分（順位だけ横の棒）・地図で見るキー・
 * 行（推移・商圏の地図・出店の候補地・撤退と空き店舗・他社の店・記録）。2 段目（行を押す）＝その中身と、出店のキー
 */
export function openTradeUx(ctx: Ctx, hooks: { areaView: () => void; panels: () => void }) {
  sheet(ctx, t('商圏の取り合い', 'Trade areas'), null, 'uxb-trade2', (host, s) => {
    if (!s.area) {
      host.append(bEmpty(t('商圏の取り合いは Rare の町で始まります', 'The fight over trade areas starts in Rare towns'), { ico: 'compass' }));
      return;
    }
    const area = s.area;
    const cands = B.siteCandidates(s, 3);
    const sv = B.surveyed(s);
    const info = (row: HTMLElement, o: Omit<Parameters<typeof uxInfo>[0], 'from'>) => uxInfo({ cls: 'is-tall', ...o, from: row });
    // 上：要点（自社の取り分）と「？」
    const shares = B.companyShares(s);
    const mine = shares.find((c) => c.id === 'me');
    const sh = B.shareHist(s.reports);
    const d = sh.length >= 2 ? sh[sh.length - 1].v - sh[sh.length - 2].v : null;
    put(
      host,
      el(
        'div.uxb-tr-top',
        el('span.uxb-tr-k', t('自社の取り分', 'Your share')),
        num(pct(mine?.share ?? 0), 'uxb-tr-v'),
        d != null ? el(`span.uxb-gain${d >= 0 ? '' : '.is-wait'}`, bIcon(d >= 0 ? 'up' : 'down', { color: d >= 0 ? '#36e08b' : '#ffb81f', scale: 1 }), `${d >= 0 ? '+' : '−'}${Math.abs(Math.round(d * 10) / 10)}`) : null,
        uxHelp(t('商圏の取り合い', 'Trade areas'), [t('町のお客さんを、店の近さと強さで取り合う。', 'Stores compete for the town’s customers by distance and pull.'), noEmoji(B.quitRule())]),
      ),
    );
    // 地図で見るキー（会社ごとの取り分は、行を押して開く窓へ）
    const max = Math.max(0.001, ...shares.map((c) => c.share));
    put(host, key(t('地図で商圏を見る', 'Show trade areas on the map'), () => hooks.areaView(), { kind: 'main', ico: 'compass', cls: 'uxb-wide' }));
    const rows: HTMLElement[] = [];
    // 会社ごとの取り分（順位だけは横の棒）
    rows.push(
      uxRow({
        ico: bIcon('people', { scale: 2 }),
        name: t('会社ごとの取り分', 'Share by company'),
        value: t(`${shares.length} 社`, `${shares.length}`),
        attrs: { 'data-tr': 'shares' },
        onPick: (row) =>
          info(row, { ico: 'people', title: t('町のお客さんの取り分', 'Share of the town’s customers') }).body.append(
            el(
              'div.uxp-ranks',
              [...shares]
                .sort((a, b) => b.share - a.share)
                .map((c, n) => uxpRank({ n: n + 1, name: c.name, value: pct(c.share), ratio: c.share / max, me: c.id === 'me', note: t(`${c.stores} 軒`, `${c.stores} store(s)`), pic: el('i.uxb-dotc', { style: { background: B.companyColor(s, c.id) } }) })),
            ),
          ),
      }),
    );
    // 自社の取り分の推移（月の締め。縦の棒）
    if (sh.length >= 2)
      rows.push(
        uxRow({
          ico: bIcon('bars', { scale: 2 }),
          name: t('取り分の推移', 'Share by month'),
          attrs: { 'data-tr': 'hist' },
          onPick: (row) => info(row, { ico: 'bars', title: t('自社の取り分の推移', 'Your share at each close') }).body.append(histBars(sh.map((x, k) => ({ label: B.monLab(x.month), value: x.v, kind: k === sh.length - 1 ? 'main' : '', text: `${Math.round(x.v * 10) / 10}%` })), { height: 132 })),
        }),
      );
    // 商圏の地図（今の canvas のまま）
    const mapW = typeof innerWidth === 'number' ? Math.min(320, Math.max(220, innerWidth - 96)) : 280;
    rows.push(
      uxRow({
        ico: bIcon('compass', { scale: 2 }),
        name: t('商圏の地図', 'Trade-area map'),
        attrs: { 'data-tr': 'map' },
        onPick: (row) => {
          const w = info(row, { ico: 'compass', title: t('商圏の地図', 'Trade-area map'), lines: [t('色が濃いほど、その会社にお客さんが行く。', 'Darker = more customers go there.')] });
          w.body.append(
            el('div.uxb-areamap', B.areaMiniMap(s, cands, mapW)),
            el('div.uxb-legend', el('span', el('i.uxb-lg-me'), t('自社', 'Yours')), el('span', el('i.uxb-lg-rival'), t('他社', 'Rival')), el('span', el('i.uxb-lg-vac'), t('空き', 'Vacant')), el('span', el('i.uxb-lg-cand', '1'), t('候補地', 'Site'))),
          );
        },
      }),
    );
    host.append(uxRows(rows, { cls: 'uxb-tr-rows' }));
    // 出店の候補地（自社の取り分がいちばん増える所）
    host.append(bHead(t('出店の候補地', 'Candidate sites'), { ico: 'flag' }));
    if (!cands.length) host.append(bEmpty(t('いま出せる場所がありません', 'No sites available now'), { ico: 'flag' }));
    const candRows = cands.map((c, k) => {
      const label = c.vacant != null ? t(`空き店舗（${B.storeName(s, c.vacant, area.vacant.find((v) => v.uid === c.vacant)?.was || undefined)}の跡）`, `Vacant store (was ${B.storeName(s, c.vacant, area.vacant.find((v) => v.uid === c.vacant)?.was || undefined)})`) : t('空き地', 'Empty lot');
      const st = uxpStamp(t('出店済', 'Moved in'));
      let row!: HTMLElement;
      const moveIn = (uid: number, w: { drop: () => void }) => {
        const cost = B.vacantCost(s);
        if (B.vacantErr(ctx.s(), uid) === 'money') return (uxSfx('deny'), ctx.toast(t(`あと ${B.money(cost - ctx.s().money)} 足りない`, `${B.money(cost - ctx.s().money)} short`)));
        const x = B.takeVacant(ctx.s(), uid);
        if (typeof x === 'string') {
          uxSfx('deny');
          return void ctx.toast(t('いまは入れません', 'Can’t move in right now'));
        }
        w.drop();
        ctx.toast(t(`空き店舗に出店！ ${B.RARE_AREA.vacant.days} 日で開店`, `Moved in! Opens in ${B.RARE_AREA.vacant.days} days`));
        payFx(row);
        uxSfx('build');
        st.hit(row);
        stampLater(() => done(ctx), 700);
      };
      row = uxRow({
        ico: num(k + 1, 'uxb-up-n.is-cand'),
        name: el('span', c.vacant != null ? t('空き店舗', 'Vacant store') : label, st.el),
        value: sv ? `+${pct(c.gain)}` : null,
        cls: `uxb-cand-row${c.vacant != null ? ' is-vacant' : ''}`,
        attrs: { 'data-cand': String(k) },
        onPick: (r) => {
          if (c.vacant != null) {
            const uid = c.vacant;
            const cost = B.vacantCost(s);
            const err = B.vacantErr(s, uid);
            const w = info(r, {
              ico: 'flag',
              title: label,
              lines: [sv ? t(`この店 ${pct(c.own)}・自社 +${pct(c.gain)}`, `This store ${pct(c.own)} · you +${pct(c.gain)}`) : t('取り分の予測は、立地調査（パネル）で見える。', 'Share forecast needs Site survey (panel).')],
              facts: [[t('費用', 'Cost'), `${B.fmt(cost)} G`], [t('開店まで', 'Opens in'), t(`${B.RARE_AREA.vacant.days} 日`, `${B.RARE_AREA.vacant.days} d`)]],
              main: err && err !== 'money' ? undefined : { label: t('ここに入る', 'Move in'), kind: err ? undefined : 'main', onPick: (i) => moveIn(uid, i) },
            });
            if (err === 'money') w.body.append(uxpGap(s.money, cost).el);
          } else
            info(r, {
              ico: 'flag',
              title: label,
              lines: [sv ? t(`この店 ${pct(c.own)}・自社 +${pct(c.gain)}`, `This store ${pct(c.own)} · you +${pct(c.gain)}`) : t('取り分の予測は、立地調査（パネル）で見える。', 'Share forecast needs Site survey (panel).')],
              main: { label: t('ここに建てる', 'Build here'), ico: 'hammer', onPick: (i) => (i.drop(), ctx.build?.('general_store', [c.i, c.j])) },
            });
        },
      });
      return row;
    });
    if (candRows.length) host.append(uxRows(candRows));
    // 撤退と空き店舗（先月の締め）・他社の店・記録
    const more: HTMLElement[] = [];
    const vac = s.buildings.filter(B.isVacant);
    const last = s.reports[s.reports.length - 1]?.trade;
    if (vac.length || last?.quit.length || last?.refill.length || last?.back?.length) {
      const news: string[] = [
        ...(last?.quit ?? []).map((q) => t(`${B.storeName(s, q.uid, q.rid)}が撤退した。`, `${B.storeName(s, q.uid, q.rid)} closed.`)),
        ...(last?.back ?? []).map((id) => t(`${B.rivalDef(id)?.name ?? id}が町に戻ってきた。`, `${B.rivalDef(id)?.name ?? id} came back to town.`)),
        ...(last?.refill ?? []).map((q) => t(`${B.storeName(s, q.uid, q.rid)}が空き店舗に出店した。`, `${B.storeName(s, q.uid, q.rid)} opened in a vacant store.`)),
        ...vac.slice(0, 2).map((b) => t(`${B.vacantLabel()}：${noEmoji(B.refillText(area.vacant.find((x) => x.uid === b.uid)))}`, `${B.vacantLabel()}: ${noEmoji(B.refillText(area.vacant.find((x) => x.uid === b.uid)))}`)),
      ];
      more.push(
        uxRow({
          ico: bIcon('shop', { scale: 2 }),
          name: t('撤退と空き店舗', 'Closings and vacancies'),
          value: vac.length ? t(`空き ${vac.length}`, `${vac.length} vacant`) : null,
          lamp: last?.quit.length ? { kind: 'good', on: true } : null,
          attrs: { 'data-tr': 'news' },
          onPick: (row) => info(row, { ico: 'shop', title: t('撤退と空き店舗（先月の締め）', 'Closings and vacancies (last close)'), lines: news.slice(0, 6), long: true }),
        }),
      );
    }
    // 他社の店（撤退の危険の大きい順）：1 行にまとめ、押すと店ごとの取り分と撤退までの目盛り
    const stores = B.storeRows(s);
    const risk = stores.filter((r) => r.below).length;
    if (stores.length)
      more.push(
        uxRow({
          ico: bIcon('list', { scale: 2 }),
          name: t('他社の店', 'Rival stores'),
          value: t(`${stores.length} 軒`, `${stores.length}`),
          lamp: risk ? { kind: 'bad', on: true, blink: true, text: t(`危険 ${risk}`, `${risk} at risk`) } : null,
          attrs: { 'data-tr': 'rivals' },
          onPick: (row) => {
            const w = info(row, { ico: 'list', title: t('他社の店（危険の大きい順）', 'Rival stores (most at risk first)'), lines: stores.length > 5 ? [t(`上の 5 軒。ほか ${stores.length - 5} 軒。`, `Top 5. ${stores.length - 5} more.`)] : [] });
            w.body.append(
              el(
                'div.uxb-tr-stores',
                stores.slice(0, 5).map((r) =>
                  el(
                    `div.uxb-rival${r.below ? '.is-risk' : ''}`,
                    el('span.uxb-rival-name', el('i.uxb-dotc', { style: { background: B.companyColor(s, r.rid) } }), el('b', r.name)),
                    el('span.uxb-rival-share', num(pct(r.share)), el('span.uxb-dim', t(`開店 ${pct(r.share0)}`, `open ${pct(r.share0)}`))),
                    el('span.uxb-rival-risk', { 'aria-label': t(`撤退まで ${quitLeft(r.weak, r.below, B.RARE_AREA.quitMonths)} か月`, `${quitLeft(r.weak, r.below, B.RARE_AREA.quitMonths)} mo to closing`) }, riskLamps(r.weak, r.below, B.RARE_AREA.quitMonths).map((on) => uxLamp('bad', on, on))),
                  ),
                ),
              ),
            );
          },
        }),
      );
    more.push(
      uxRow({
        ico: bIcon('trophy', { scale: 2 }),
        name: t('記録', 'Record'),
        value: t(`撤退 ${area.closed}`, `${area.closed} closed`),
        attrs: { 'data-tr': 'rec' },
        onPick: (row) =>
          info(row, {
            ico: 'trophy',
            title: t('記録', 'Record'),
            lines: [noEmoji(B.SALES_MASTERY())],
            long: true,
            facts: [[t('撤退させた他社の店', 'Rival stores closed'), t(`${area.closed} 軒`, `${area.closed}`)], [t('空き店舗に入った', 'Vacancies taken'), t(`${area.took} 軒`, `${area.took}`)]],
            side: { label: t('営業のパネル', 'Sales panels'), onPick: (i) => (i.drop(), hooks.panels()) },
          }),
      }),
    );
    put(host, bHead(t('町のようす', 'Around town'), { ico: 'list' }), uxRows(more));
  });
}
