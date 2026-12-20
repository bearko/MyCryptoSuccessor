/**
 * 束 Q・W4C：Legendary の都の 3 幕の総力戦の札（入のときだけ。docs/ISLAND_UIX.md「画面：都の総力戦」）。画面の部品（uxp-）で組む。
 * - 上：3 幕のランプ（済んだ幕・いまの幕）と、いまの幕の一言
 * - 1 幕：旗艦店（建てる・建設中・開いた）と援軍（N 町・月に M 個・届く日数）
 * - 2 幕：11 部門の都の課題（部長が解いている・済んだ・社長の手）と都の信用の目盛り。部長の 3 行の報告
 * - 3 幕：王者・今月の手・持っている全社方針のカード（相性：効く・ふつう・効かない）・これまでの勝ち負け
 * - 都に着いたとき：短い揺れと「残ったもの＝全部」の札（openCapitalQuakeUx）
 * 計算と押した先は本体（p1/capital.ts・p1/capitalui.ts）。ここは並べるだけ。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { later } from '../loop';
import { uxKey } from '../parts';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import { uxpCard, uxpDrawer, uxpPaper, uxpRow, uxpStamp } from '../sparts';
import { B } from './b-deps';
import { bIcon } from './b-icons';
import { bHead, facePic } from './b-kit';
import type { Ctx } from '../../p1/screens';
import type { CapitalView, CapCard } from '../../p1/capitalui';
import './capital.css';

/** 揺れの長さ（ミリ秒。動きを減らすときは揺らさない） */
export const CAP_QUAKE_MS = 900;

const ACTS = (): string[] => [t('旗を立てる', 'Raise the flag'), t('部門の見せ場', 'Departments'), t('王者との 3 か月', 'vs. the champion')];

/** 3 幕のランプ（済んだ幕は点いたまま・いまの幕は琥珀） */
function actLamps(act: number): HTMLElement {
  return el(
    'ol.uxb-cap-acts',
    ...ACTS().map((name, k) => el(`li.uxb-cap-act${k + 1 < act ? '.is-done' : k + 1 === act ? '.is-on' : ''}`, el('b', t(`${k + 1} 幕`, `Act ${k + 1}`)), el('span', name))),
  );
}

function act1(v: CapitalView, d: { drop: () => void }): HTMLElement[] {
  const out: HTMLElement[] = [bHead(t('旗艦店', 'Flagship store'), { ico: 'shop' })];
  out.push(
    uxpRow(
      t('旗艦店（デパート）', 'Flagship (department store)'),
      v.flag.open ? t('開店', 'Open') : v.flag.built ? t(`建設中・あと ${v.flag.left} 日`, `Building · ${v.flag.left} days`) : t('まだ無い', 'Not yet'),
      { tone: v.flag.open ? 'good' : 'dim' },
    ),
  );
  if (!v.flag.built) {
    out.push(el('p.uxb-dim', t('老舗 4 社の商圏のまん中に割り込む場所を、置くモードの塗り（見込み客）で選ぼう。', 'Use the placement heat map (expected customers) to cut into the four old houses’ trade areas.')));
    out.push(uxKey(v.flag.noWs ? t('工房を建てる', 'Build a workshop') : t('旗艦店を建てる', 'Build the flagship'), () => (d.drop(), v.buildFlag()), { kind: 'main', big: true, ico: 'next' }));
  } else out.push(uxKey(t('旗艦店を見る', 'See the flagship'), () => (d.drop(), v.showFlag()), { kind: 'weak' }));
  out.push(bHead(t('援軍', 'Reinforcements'), { ico: 'town' }));
  out.push(uxpRow(t('援軍', 'Reinforcements'), t(`${v.aid.towns.length} 町・月に ${v.aid.perMonth} 個`, `${v.aid.towns.length} towns · ${v.aid.perMonth}/mo`), { tone: v.aid.towns.length ? 'good' : 'bad' }));
  if (v.aid.lead != null) out.push(uxpRow(t('届くまで', 'Arrives in'), t(`${v.aid.lead} 日（境から旗艦店まで）`, `${v.aid.lead} days (border to flagship)`), { tone: 'dim' }));
  out.push(
    el(
      'p.uxb-dim',
      v.aid.towns.length
        ? t(`送ってくる町：${v.aid.towns.join('・')}`, `From: ${v.aid.towns.join(', ')}`)
        : t('復興した町が無いと、援軍は来ません。ランドマップから昔の町を直そう。', 'No revived towns, no reinforcements. Repair old towns from the land map.'),
    ),
  );
  if (v.aid.got > 0) out.push(uxpRow(t('届いた援軍', 'Received'), t(`${v.aid.got} 個`, `${v.aid.got}`), { tone: 'good' }));
  return out;
}

function act2(v: CapitalView, d?: { drop: () => void }): HTMLElement[] {
  const out: HTMLElement[] = [bHead(t(`都の信用 ${v.done} / ${v.need}`, `Capital trust ${v.done} / ${v.need}`), { ico: 'target' })];
  out.push(el('div.uxb-cap-meter', ...Array.from({ length: v.need }, (_, k) => el(`i${k < v.done ? '.is-on' : ''}`))));
  out.push(el('p.uxb-dim', t('部長を置いた部門は、部長が自分で解いて報告してくれる。置いていない部門は、社長の手で。', 'Departments with a head solve it themselves and report. The rest is up to you.')));
  const list = el('div.uxp-list');
  for (const x of v.tasks) {
    const st =
      x.state === 'done-head'
        ? t(`済み・${x.heroName}`, `Done · ${x.heroName}`)
        : x.state === 'done-self'
          ? t('済み・社長', 'Done · you')
          : x.state === 'head'
            ? t(`${x.heroName}が対応中（あと ${x.left} 日）`, `${x.heroName} on it (${x.left} days)`)
            : t(`社長の手：${x.how}`, `Your move: ${x.how}`);
    list.append(
      uxpCard({
        pic: x.hero != null && x.state !== 'done-self' ? facePic(x.hero, 40) : el('span.uxb-cut', bIcon('people', { scale: 2 })),
        name: x.name,
        desc: x.what,
        // 束 Q（W5F・所見 W5Q2-06）：「社長の手」の行は、その画面へのキー（字は同じ。押すと札を閉じて画面を開く）
        foot: x.go && d ? uxKey(st, () => (d.drop(), x.go!()), { kind: 'weak', ico: 'next', cls: `uxb-cap-st is-${x.state}` }) : el(`span.uxb-cap-st.is-${x.state}`, st),
        attrs: { 'data-dept': x.dept },
        ...(x.state.startsWith('done') ? { selected: true } : {}),
      }),
    );
  }
  out.push(list);
  return out;
}

function act3(v: CapitalView, dr?: { drop: () => void }): HTMLElement[] {
  const d = v.duel!;
  const out: HTMLElement[] = [bHead(t(`王者：${d.champ}`, `Champion: ${d.champ}`), { ico: 'target', right: el('b.uxb-cap-wl', t(`${d.wins} 勝 ${d.losses} 敗`, `${d.wins}W ${d.losses}L`)) })];
  if (d.won) {
    out.push(el('p.uxb-cap-say', t('王者に勝った！ 都のお題を 2 つそろえて、町の長に研究成果を発表しよう。', 'You beat the champion! Find two capital targets and present your findings to the capital’s head.')));
    return out;
  }
  // 束 Q（所見 W5Q1-09）：先月の結果をいちばん上に（数え方つき）。カードは「今月の売上をいくつで数えるか」に効く
  const last = d.log[d.log.length - 1];
  if (last) {
    const gap = Math.max(0, last.champ - last.mine);
    const cheer = last.cheer > 1 ? t(` × 声援 ${last.cheer}`, ` × cheer ${last.cheer}`) : '';
    const how = last.sales == null ? '' : last.fit ? t(`都の売上 ${B.money(last.sales)} × 相性 ${v.fitMul(last.fit)}${cheer}`, `Capital sales ${B.money(last.sales)} × fit ${v.fitMul(last.fit)}${cheer}`) : t(`都の売上 ${B.money(last.sales)}${cheer}（カードなし）`, `Capital sales ${B.money(last.sales)}${cheer} (no card)`);
    out.push(
      uxpPaper(
        { plain: true, cls: `uxb-cap-last ${last.win ? 'is-win' : 'is-lose'}` },
        el('small', t('先月の結果', 'Last month')),
        el('b', last.win ? t(`勝ち：${B.money(last.mine)} 対 王者 ${B.money(last.champ)}`, `Won: ${B.money(last.mine)} vs ${B.money(last.champ)}`) : t(`負け：${B.money(last.mine)} 対 王者 ${B.money(last.champ)}（あと ${B.money(gap)}）`, `Lost: ${B.money(last.mine)} vs ${B.money(last.champ)} (${B.money(gap)} short)`)),
        how ? el('span', how) : null,
      ),
    );
  }
  out.push(
    uxpPaper(
      { plain: true, cls: 'uxb-cap-move' },
      el('small', t(`${d.round} か月目の手${d.tries ? `（${d.tries + 1} 回目の 3 か月）` : ''}`, `Month ${d.round}${d.tries ? ` (round ${d.tries + 1})` : ''}`)),
      el('b', d.move.name),
      el('span', `${d.move.say}${t(`（王者の売上 +${Math.round(d.move.pow * 100)}%）`, ` (champion sales +${Math.round(d.move.pow * 100)}%)`)}`),
    ),
  );
  out.push(el('p.uxb-dim', t(`カードを 1 枚出そう。相性が良いほど、今月の都の売上を大きく数える（効く ×${v.fitMul('good')}）。王者を上回れば 1 勝。`, `Play one card. A better match counts this month’s capital sales higher (Strong ×${v.fitMul('good')}). Beat the champion to win the month.`)));
  if (d.cheer > 1) out.push(el('p.uxb-cap-cheer', t(`都の声援 ×${d.cheer}（やり直すたびに、声援と援軍が増え、王者の手は弱まる）`, `Capital cheer ×${d.cheer} (each retry adds cheer and reinforcements, and tires the champion)`)));
  // 束 Q（W5F・所見 W5Q2-07）：声援の決まりを先に 1 行で（負けても先がある）
  else out.push(el('p.uxb-cap-cheer', t(`2 敗でやり直すと声援 +${Math.round(d.cheerStep * 100)}%`, `2 losses: retry with +${Math.round(d.cheerStep * 100)}% cheer`)));
  if (last && !last.win) {
    // 先月の売上の細い所と、そこのいちばんの手（売上が頭打ちだと、カードを替えても数えは同じ）。前は「地図の次の一手」と言うだけだった
    if (d.jam) {
      out.push(el('p.uxb-dim', t(`先月の細い所：${d.jam.stage}`, `Last month’s weak link: ${d.jam.stage}`)));
      if (d.jam.title && d.jam.go) out.push(uxKey(d.jam.title, () => (dr?.drop(), d.jam!.go!()), { kind: 'weak', ico: 'next' }));
    } else out.push(el('p.uxb-dim', t('足りないぶんは、都の売上を伸ばそう（地図の「次の一手」）。', 'For the rest, grow your capital sales — see “Next move” on the map.')));
  }
  const grid = el('div.uxb-cap-hand');
  const pick = el('p.uxb-cap-pick');
  const setPick = (c: CapCard | null) => {
    pick.replaceChildren(c ? t(`出すカード：${c.name}（${v.fitName(c.fit)}・今月の売上を ×${v.fitMul(c.fit)} で数える）`, `Card: ${c.name} (${v.fitName(c.fit)} · counts sales ×${v.fitMul(c.fit)})`) : t('まだカードを出していない（×1 で数える）', 'No card yet (counted ×1)'));
  };
  setPick(d.hand.find((c) => c.on) ?? null);
  for (const c of d.hand) {
    const card = c.el();
    card.classList.add('uxb-cap-card');
    const cell = el(`div.uxb-cap-cell.is-${c.fit}${c.on ? '.is-on' : ''}`, card, el(`span.uxb-cap-fit.is-${c.fit}`, v.fitName(c.fit)), c.rec ? el('span.uxb-cap-rec', t('おすすめ', 'Best')) : null);
    card.addEventListener('click', () => {
      v.play(c.id);
      grid.querySelectorAll('.uxb-cap-cell').forEach((x) => x.classList.remove('is-on'));
      cell.classList.add('is-on');
      setPick(c);
      uxSfx(c.fit === 'good' ? 'confirm' : 'tap');
    });
    grid.append(cell);
  }
  out.push(pick, grid);
  if (d.log.length) {
    out.push(bHead(t('これまで', 'So far'), { ico: 'bars' }));
    for (const x of d.log)
      out.push(uxpRow(t(`${x.move}・${x.card}`, `${x.move} · ${x.card}`), t(`${x.win ? '勝ち' : '負け'}（${B.money(x.mine)} 対 ${B.money(x.champ)}）`, `${x.win ? 'Won' : 'Lost'} (${B.money(x.mine)} vs ${B.money(x.champ)})`), { tone: x.win ? 'good' : 'bad' }));
  }
  return out;
}

/** 部長の 3 行の報告 */
function reportsEl(v: CapitalView): HTMLElement[] {
  if (!v.reports.length) return [];
  const out: HTMLElement[] = [bHead(t('部長からの報告', 'Reports from your heads'), { ico: 'people' })];
  for (const r of v.reports) {
    const box = el('div.uxb-cap-report', facePic(r.hero, 56), el('div', el('b', t(`${r.heroName}・${r.deptName}`, `${r.heroName} · ${r.deptName}`)), ...r.lines.map((x) => el('p', x))));
    out.push(box);
    const st = uxpStamp(t('済み', 'Done'));
    box.append(st.el);
    if (!isCalm()) later(200, () => st.hit(box));
  }
  return out;
}

export function openCapitalUx(ctx: Ctx, v: CapitalView, mode: 'main' | 'report') {
  const d = uxpDrawer({
    root: ctx.root,
    title: t('都の総力戦', 'The capital showdown'),
    note: v.sector,
    ico: 'target',
    cls: 'uxb-capital',
    decide: { label: t('地図へもどる', 'Back to the map'), onDecide: () => d.close() },
    onClose: () => v.seenReports(),
  });
  d.setDecide({ on: true });
  const host = el('div.uxb.ux-root');
  d.body.append(host);
  host.append(actLamps(v.act), el('p.uxb-cap-line', el('b', v.title), el('span', v.text)));
  if (mode === 'report' || v.reports.length) host.append(...reportsEl(v));
  if (v.cleared) host.append(el('p.uxb-cap-say', t('都を制覇した。ランドのまん中で、いちばんの名前になった。', 'The capital is yours — the first name at the heart of the land.')));
  else if (v.act === 1) host.append(...act1(v, d));
  else if (v.act === 2) host.append(...act2(v, d));
  else if (v.duel) host.append(...act3(v, d), ...act2(v).slice(0, 2));
}

/** 都に着いたとき：短い揺れ → 「残ったもの＝全部」の札（失う物は無い） */
export function openCapitalQuakeUx(ctx: Ctx, kept: { money: string; staff: number; skills: number; towns: number }, done: () => void) {
  const card = () => {
    const d = uxpDrawer({
      root: ctx.root,
      title: t('揺れは来た。だが、裂けなかった', 'The quake came. Nothing split.'),
      note: t('先に分けたから。都へは、全部持っていける。', 'Because we shared first. Everything comes to the capital.'),
      ico: 'town',
      cls: 'uxb-capital',
      decide: { label: t('都へ', 'To the capital'), onDecide: () => d.close() },
      onClose: done,
    });
    d.setDecide({ on: true });
    const host = el('div.uxb.ux-root');
    d.body.append(host);
    host.append(
      bHead(t('残ったもの＝全部', 'What remains: everything'), { ico: 'coin' }),
      uxpRow(t('資金', 'Funds'), kept.money, { tone: 'good' }),
      uxpRow(t('ヒーロー', 'Heroes'), t(`${kept.staff} 人`, `${kept.staff}`), { tone: 'good' }),
      uxpRow(t('スキルのパネル', 'Skill panels'), t(`${kept.skills} 枚`, `${kept.skills}`), { tone: 'good' }),
      uxpRow(t('援軍を送る町', 'Towns that will send aid'), t(`${kept.towns} 町`, `${kept.towns}`), { tone: kept.towns ? 'good' : 'dim' }),
      el('p.uxb-dim', t('失う物はありません。災害も徴収も無い、会社の総力戦です。', 'Nothing is lost. No disaster, no levy — an all-out company effort.')),
    );
    const st = uxpStamp(t('全部', 'All'));
    host.append(st.el);
    if (!isCalm()) later(300, () => st.hit(host));
  };
  if (isCalm()) return card();
  const shake = el('div.uxb-cap-quake', { 'aria-hidden': 'true' });
  ctx.root.append(shake);
  ctx.root.classList.add('uxb-cap-shaking');
  uxSfx('deny');
  later(CAP_QUAKE_MS, () => {
    shake.remove();
    ctx.root.classList.remove('uxb-cap-shaking');
    card();
  });
}
