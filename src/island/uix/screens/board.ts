/**
 * 段 UIX3d：経営会議（方向 C「管制卓」。入のときだけ。docs/ISLAND_UIX.md「画面：経営会議」）。
 * 器は今の窓（.isl-modal.isl-board：開いているあいだ時間が止まる）。決める処理・中身の計算・文は今の画面と同じ（board.ts・boardplan.ts を同じ引数で）。
 * - 上：会議の流れの帯（議題 → 意見 → 決議のランプ）・発表の進み（n / N）・飛ばす（推奨で決める）
 * - 席：出席者の札（顔の窓・発表中は琥珀の枠・決めた人は ✔／✖ の印とランプ）。社長の席
 * - 議題：出席者の一覧（紙）・社内監査のランプ → 「会議を始める」（主のキー）／全員 推奨で一括承認
 * - 意見：話し手が大きく立ち、吹き出しで ① 予実の報告 → ② 来期の計画 → ③ 必要予算 → ④ その他の要求。
 *   選ぶのは押せる札（推奨の貼り札・選んだ札はランプと琥珀の枠）。決めるのは主のキー「決定（判を押す）」→ 判が打たれ、席のランプが点く
 * - 決議：数字の札（そのまま承認・目標を上げた・予算を増やした・減額と否認）と、出席者ごとの決議の行に判
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { ux } from '../hooks';
import { later } from '../loop';
import { isCalm } from '../prefs';
import { uxCloseKey, uxKey, uxLamp, uxTape } from '../parts';
import { uxSfx } from '../sound';
import { uxpCard, uxpFace, uxpFoot, uxpHead, uxpPaper, uxpSelect, uxpStamp, uxpStat } from '../sparts';
import { sparks } from '../fx';
import { openInfo, uxHelp } from '../win';
import type { Ctx } from '../../p1/screens';
import type { BoardHooks } from '../../p1/boardui';
import type { BoardItem, BoardPick } from '../../p1/board';
import { Q } from './d-deps';
import { INK, LITE, dDept, dText } from './d-kit';
import { dotEmoji, kIcon } from './k-icons';
import './d-card.css';
import './d-board.css';
import './d-pol.css';

const stars = (n: number) => `${'★'.repeat(n)}${'☆'.repeat(3 - n)}`;
/** 判を打ってから次の話し手まで（今と同じ：900ms・演出なしは 260ms） */
export const NEXT_MS = 900;
/** 会議の流れの 3 段 */
export const FLOW = ['agenda', 'talk', 'result'] as const;

/** 選択肢の札の並び（今の options と同じ中身：名前・値・推奨・押せないもの）。押すと選ぶ */
function options(xs: { name: string; val: string; off?: boolean }[], rec: number, cur: () => number, set: (v: number) => void): HTMLElement {
  const row = el(`div.uxp-grid.uxd-bd-opts.is-${xs.length}`, {
    role: 'radiogroup',
  });
  const cards = xs.map((x, n) =>
    uxpCard({
      name: dText(x.name),
      tags: n === rec ? uxTape(el('b', t('推奨', 'Rec.')), 'amber') : null,
      desc: x.val ? dText(x.val) : null,
      selected: n === cur(),
      off: !!x.off,
      cls: 'uxd-bd-opt',
      onTap: x.off
        ? undefined
        : () => {
            set(n);
            cards.forEach((c, k) => uxpSelect(c, k === cur(), k === n));
          },
    }),
  );
  row.append(...cards);
  return row;
}
/** 経営会議を開く（議題が無ければ何もしない）。閉じるときは hooks.done */
export function openBoardUx(ctx: Ctx, hooks: BoardHooks): boolean {
  const B = Q.boardKit;
  const s = ctx.s();
  const A = B.boardOf(s).agenda;
  if (!A || !A.items.some((x) => !x.done)) return false;
  const prevBgm = hooks.bgmNow();
  hooks.bgm('bgmBoard');
  const items = A.items;
  let k = items.findIndex((x) => !x.done);
  // 束 Q（W2C）：話すのは動きのあった 3 人まで（boardbet.ts の speakers）。残りは一覧の 1 行から
  let queue: BoardItem[] = B.speakers(items);
  let busy = false;
  let jingled = false;
  const still = () => B.fxLevel() === 'off' || isCalm();

  const m = el('div.isl-modal.isl-board');
  ux.modal?.(m, 'board');
  // ---- 流れの帯（議題 → 意見 → 決議）
  const flowLamps = FLOW.map((f) => el(`span.uxd-bd-flow-s.is-${f}`, uxLamp(f === 'result' ? 'good' : '', false), el('b', f === 'agenda' ? t('議題', 'Agenda') : f === 'talk' ? t('意見', 'Views') : t('決議', 'Resolution'))));
  const count = el('span.uxd-bd-count.ux-num');
  const flow = el(
    'div.uxd-bd-flow',
    { role: 'list', 'aria-label': t('会議の流れ', 'Meeting flow') },
    flowLamps.flatMap((x, i) => (i ? [el('i.uxd-bd-flow-arw', '›'), x] : [x])),
    count,
  );
  const setFlow = (f: (typeof FLOW)[number]) => {
    const n = FLOW.indexOf(f);
    flowLamps.forEach((x, i) => {
      x.classList.toggle('is-cur', i === n);
      x.querySelector('.ux-lamp')?.classList.toggle('is-on', i <= n);
      x.setAttribute('aria-current', i === n ? 'step' : 'false');
    });
    const done = items.filter((x) => x.done).length;
    count.textContent = f === 'talk' ? `${Math.min(items.length, done + 1)} / ${items.length}` : f === 'result' ? `${items.length} / ${items.length}` : `0 / ${items.length}`;
  };
  // ---- 席（出席者の札）
  const seatEls = items.map((it) => {
    const mark = el('b.uxd-bd-mark');
    const lamp = uxLamp('good', false);
    const seat = el(
      'div.uxd-bd-seat.isl-bm-seat',
      {
        title: t(`${B.heroNm(it.hero)}（${B.roleOf(it)}）`, `${B.heroNm(it.hero)} (${B.roleOf(it)})`),
      },
      uxpFace(Q.heroIcon(it.hero, 64), { win: 40 }),
      el('span.uxd-bd-seat-r', lamp, mark),
    );
    return seat;
  });
  const seats = el('div.uxd-bd-seats.isl-bm-room', seatEls, el('div.uxd-bd-chair', kIcon('crown', { ...LITE, color: '#ffb81f' }), el('b', t('社長', 'Chief'))));
  const markSeat = (it: BoardItem, neg: boolean) => {
    const seat = seatEls[items.indexOf(it)];
    if (!seat) return;
    seat.classList.add(neg ? 'is-no' : 'is-ok');
    seat.classList.remove('is-on');
    const lamp = seat.querySelector('.ux-lamp');
    lamp?.classList.add('is-on');
    lamp?.classList.toggle('ux-lamp--bad', neg);
    seat.querySelector('.uxd-bd-mark')!.textContent = neg ? '✖' : '✔';
  };
  const skip = uxCloseKey(() => finish('skip'));
  skip.setAttribute('aria-label', t('飛ばす（全員 推奨で決める）', 'Skip (decide all as recommended)'));
  skip.title = skip.getAttribute('aria-label')!;
  const title = el('div.uxd-bd-top', uxTape([kIcon('office', INK), el('b', t(`第 ${A.q} 四半期 経営会議`, `Q${A.q} board meeting`))], 'amber'), el('span.uxd-bd-plate', dText(s.storeName || t('本社 会議室', 'HQ boardroom'))), skip);
  const panel = el('div.uxd-bd-panel');
  const footSlot = el('div.uxd-bd-footslot');
  // 今の目印（isl-bm・isl-bm-room・isl-bm-seat）：差し込みの場面（方針発表会）が、席の反応・会議室の演出の置き場所に使う
  const plate = el('div.uxd-bd.isl-bm.ux-plate.ux-root', { role: 'dialog', 'aria-label': t('経営会議', 'Board meeting') }, el('div.ux-screws'), title, flow, seats, panel, footSlot);
  m.append(plate);
  m.addEventListener('click', (e) => e.stopPropagation());
  ctx.root.append(m);

  let sceneWatch: MutationObserver | null = null;
  const total = items.length;
  const heads = items.filter((x) => x.kind === 'dept').length;
  const secs = total - heads;

  // ---- 議題（入場）
  function intro() {
    setFlow('agenda');
    panel.replaceChildren();
    // 束 Q（W2C）：話すのは動きのあった 3 人まで。残りは 1 行ずつ（押すと、その人の 1 画面）
    const list = el('ol.uxd-bd-agenda');
    for (const it of queue)
      // 束 R（R4）：1 人 1 行（顔・名前・部門の札）。何を話すかは、会議の中で聞く
      list.append(el('li', uxpFace(Q.heroIcon(it.hero, 64), { win: 40 }), el('span.uxd-bd-agenda-t', el('b', dText(B.heroNm(it.hero)))), it.dept ? dDept(it.dept) : null));
    const rest = items.filter((x) => !x.done && !queue.includes(x));
    const restList = rest.length
      ? el(
          'div.uxd-bd-rest',
          uxpHead(t('ほかの出席者', 'Others'), { kind: 'dark' }),
          rest.map((it) => uxKey(el('span.uxd-bd-rest-t', dText(B.heroNm(it.hero))), () => ((queue = [it, ...queue.filter((x) => x !== it)]), scenes(0)), { cls: 'uxd-bd-row', attrs: { 'data-row': it.key } })),
        )
      : null;
    const au = A!.auditor;
    const secTxt = secs ? t(`・セクター長 ${secs} 人`, `, ${secs} sector heads`) : '';
    panel.append(
      el(
        'div.uxd-bd-intro',
        B.isYearOpening(A!) ? el('p.uxd-bd-year', uxTape(el('b', t(`${B.yearOfBoard(A!)} 年目の年初の会議`, `Opening meeting of year ${B.yearOfBoard(A!)}`)), 'good')) : null,
        uxpPaper({ cls: 'uxd-bd-agpaper' }, uxpHead(t(`話を聞く ${queue.length} 人`, `Speaking today: ${queue.length}`), { kind: 'dark' }), list),
        restList,
        el(
          `p.uxd-bd-audit.${au ? 'is-on' : 'is-off'}`,
          uxLamp(au ? 'good' : '', !!au),
          kIcon('search', LITE),
          el('span', au ? t(`社内監査 ${stars(au.star)}`, `Audit ${stars(au.star)}`) : t('社内監査 なし', 'No audit')),
          uxHelp(
            t('経営会議', 'Board meeting'),
            [
              t(`出席は事業部長 ${heads} 人${secTxt}。動きのあった人に、来期の賭けを 1 つずつ聞く。`, `Attending: ${heads} division heads${secTxt}. Those with news each make one bet for next term.`),
              au
                ? t(`社内監査：経理部長 ${B.heroNm(au.hero)}。水増しが ${Math.round(B.auditSee(au.star) * 100)}% 以上なら見抜く。`, `Audit: ${B.heroNm(au.hero)} catches padding over ${Math.round(B.auditSee(au.star) * 100)}%.`)
                : t('経理に部長を置くと、水増しの報告・甘い計画を見抜ける。', 'Put a head in Accounting to catch padded reports.'),
            ],
            { root: m },
          ),
        ),
      ),
    );
    footSlot.replaceChildren(
      uxpFoot(
        uxKey(t('全員このまま', 'Keep everyone as is'), () => bulk(), { kind: 'weak', cls: 'uxd-bd-bulk' }),
        el(
          'span.uxp-foot-main',
          uxKey(t('会議を始める', 'Start'), () => scenes(0), {
            kind: 'main',
            big: true,
            ico: 'play',
            cls: 'uxd-bd-start',
          }),
        ),
      ),
    );
    hooks.sfx('page');
  }

  // ---- 差し込みの場面（段 K。入場のあと・1 人目の前）：今の画面と同じく、中身の板（panel）に描いてもらう
  function scenes(i: number) {
    // 束 R（R4）：議題の「？」の説明の窓は、会議が進むと閉じる
    openInfo()?.drop();
    const xs = B.scenes.filter((x) => x.when(s, A!));
    if (i >= xs.length) {
      sceneWatch?.disconnect();
      sceneWatch = null;
      return speaker();
    }
    panel.replaceChildren();
    footSlot.replaceChildren();
    panel.scrollTop = 0;
    let gone = false;
    // 差し込みの場面（今の画面の部品で描く）の絵文字は、出てきたそばからドットの絵に替える（字は変えない）
    sceneWatch?.disconnect();
    let queued = false;
    sceneWatch = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        dotEmoji(panel);
      });
    });
    sceneWatch.observe(panel, { childList: true, subtree: true, characterData: true });
    xs[i].run(
      ctx,
      A!,
      panel,
      () => {
        if (gone) return;
        gone = true;
        scenes(i + 1);
      },
      hooks,
    );
  }

  // ---- 1 人ずつの意見
  function speaker() {
    queue = queue.filter((x) => !x.done);
    const nx = queue[0];
    if (!nx) return result();
    k = items.indexOf(nx);
    setFlow('talk');
    const it = items[k];
    seatEls.forEach((e, n) => e.classList.toggle('is-on', n === k));
    panel.replaceChildren();
    panel.scrollTop = 0;
    const pick: BoardPick = { ...it.pick };
    const who = el(
      'div.uxd-bd-who',
      uxpFace(Q.heroIcon(it.hero, 128), { scale: 2, win: 96, breathe: true }),
      el(
        'div.uxd-bd-name',
        uxTape(el('b', dText(B.heroNm(it.hero))), 'dark'),
        el('span', dText(`${B.itemTitle(it)} · ${B.roleOf(it)}`)),
        el(
          'span.uxd-bd-star',
          [0, 1, 2].map((i) => uxLamp('', i < it.star)),
          el('span', t('読みの確かさ', 'Confidence')),
        ),
      ),
    );
    const card = el('div.uxd-bd-talk', who);
    // 束 Q（W2C）：1 人 1 問。成果 1 行と、来期の賭け 1 つ（目標を据え置く／+10%／+20%）。予算は足りない部門だけ
    card.append(el('section.uxd-bd-block.is-b1', el('p.uxd-bd-say', dText(B.resultLine(it)))));
    const bet = el('section.uxd-bd-block.is-bet', uxpHead(t('来期の賭け', 'Next quarter’s bet'), { kind: 'dark' }), el('p.uxd-bd-say', dText(B.betAsk(it))));
    const bo = B.betOpts(it);
    bet.append(
      options(
        bo.map((x) => ({ name: x.name, val: x.val, off: x.off })),
        -1,
        () => pick.plan,
        (v) => (pick.plan = v as BoardPick['plan']),
      ),
    );
    card.append(bet);
    const ba = B.budgetAsk(it);
    if (ba) {
      const b3 = el('section.uxd-bd-block.is-b3', el('p.uxd-bd-say', dText(ba.text)));
      b3.append(
        options(
          [
            { name: t('増やす', 'Raise'), val: '' },
            { name: t('据え置く', 'Keep'), val: '' },
          ],
          -1,
          () => (pick.budget === ba.keep ? 1 : 0),
          (v) => (pick.budget = v === 1 ? ba.keep : ba.more),
        ),
      );
      card.append(b3);
    } else if (pick.budget !== it.rec.budget) pick.budget = it.rec.budget;
    dotEmoji(card);
    panel.append(card);
    // 束 Q（W7F・所見 W5Q4-06）：送らないと見えない項目（予算の要求など）があるあいだは、主のキーは「次の項目へ」（下へ送る）。
    // 全部見えたら「判を押す」（前は 1 押しで、見ていない要求まで決まった）
    const bulkKey = queue.length > 1 ? uxKey(t('残りはこのまま', 'Leave the rest as is'), () => bulk(), { kind: 'weak', cls: 'uxd-bd-bulk' }) : null;
    let shownAll: boolean | null = null;
    const foot = () => {
      const all = seenAll(panel);
      if (all === shownAll) return;
      shownAll = all;
      const ok = all
        ? uxKey(t('判を押す', 'Stamp it'), () => stamp(it, pick, card), { kind: 'main', big: true, ico: 'check', cls: 'uxd-bd-ok', strong: true })
        : uxKey(t('次の項目へ', 'Next item'), () => nextBlock(panel, card), { kind: 'main', big: true, ico: 'next', cls: 'uxd-bd-ok uxd-bd-more', strong: true });
      footSlot.replaceChildren(uxpFoot(bulkKey, el('span.uxp-foot-main', ok)));
    };
    panel.onscroll = foot;
    foot();
    requestAnimationFrame(foot);
    hooks.sfx('page');
  }

  /** 束 Q（W7F）：話し手の札が、送らずに最後まで見えている（か、最後まで送った） */
  function seenAll(p: HTMLElement): boolean {
    return p.scrollTop + p.clientHeight >= p.scrollHeight - 8;
  }
  /** 束 Q（W7F）：まだ見えていない次の項目まで送る（無ければ札の終わりまで） */
  function nextBlock(p: HTMLElement, card: HTMLElement) {
    const bottom = p.getBoundingClientRect().bottom;
    const nx = [...card.querySelectorAll<HTMLElement>('.uxd-bd-block')].find((b) => b.getBoundingClientRect().bottom > bottom + 1);
    uxSfx('page');
    p.scrollTo({ top: nx ? p.scrollTop + nx.getBoundingClientRect().bottom - bottom + 8 : p.scrollHeight, behavior: isCalm() ? 'auto' : 'smooth' });
  }
  /** 判 → 次の話し手 */
  function stamp(it: BoardItem, pick: BoardPick, card: HTMLElement) {
    if (busy) return;
    busy = true;
    const neg = pick.budget === 2 || (!!it.other && pick.other === 1);
    const up = pick.plan > 0 || pick.budget === 1;
    B.decide(s, it, pick);
    ctx.save();
    const st = uxpStamp(neg ? t('否', 'NO') : s.storeName || t('承認', 'OK'), {
      kind: neg ? 'dark' : 'amber',
      ico: null,
    });
    st.el.classList.add('uxd-bd-stamp', neg ? 'is-no' : 'is-ok');
    const quick = still();
    // 判は、送っている位置によらず見える所（板のまん中）に打つ
    plate.querySelector('.uxd-bd-stampat')?.remove();
    const at = el('div.uxd-bd-stampat', st.el);
    plate.append(at);
    later(quick ? 260 : NEXT_MS, () => at.remove());
    later(quick ? 0 : 240, () => {
      st.hit(plate);
      hooks.sfx(neg ? 'deny' : up ? 'buff' : 'okay');
      markSeat(it, neg);
      if (!quick) {
        const r = st.el.getBoundingClientRect();
        sparks({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, 12, neg ? ['#97a1cf', '#fffdf3'] : ['#ffb81f', '#fffdf3', '#ff5964']);
      }
      // 話し手のひと言（承認・却下の声。無ければ出さない）
      const say = B.lineOf(it.hero, neg ? 'rejected' : 'approved', it.key.length);
      if (say) card.querySelector('.uxd-bd-who')?.append(el('p.uxd-bd-react', t(`「${dText(say)}」`, `“${dText(say)}”`)));
    });
    later(quick ? 260 : NEXT_MS, () => {
      busy = false;
      speaker();
    });
  }

  /** 残り全員を推奨で（席のランプが順に点く） */
  function bulk() {
    if (busy) return;
    busy = true;
    const rest = items.filter((x) => !x.done);
    B.boardFinish(s, 'bulk');
    ctx.save();
    const quick = still();
    rest.forEach((it, n) => {
      const neg = it.pick.budget === 2 || (!!it.other && it.pick.other === 1);
      later(quick ? 0 : 80 * n, () => {
        markSeat(it, neg);
        seatEls[items.indexOf(it)]?.classList.add('is-pop');
        if (n < 6) hooks.sfx('place', 0.8, 0.9 + n * 0.04);
      });
    });
    later(quick ? 100 : Math.min(900, 80 * rest.length + 300), () => {
      hooks.sfx('jingle');
      jingled = true;
      busy = false;
      result(true);
    });
  }

  /** 決議（結果のまとめ） */
  function result(fromBulk = false) {
    const BB = B.boardOf(s);
    if (BB.agenda) B.boardFinish(s, 'one');
    ctx.save();
    setFlow('result');
    seatEls.forEach((e) => e.classList.remove('is-on'));
    panel.replaceChildren();
    const sm = B.boardSummary(items);
    const stats = el(
      'div.uxp-stats.uxd-bd-stats',
      uxpStat(t('そのまま承認', 'Approved'), sm.ok, {
        unit: `/ ${items.length}`,
        tone: 'good',
        digits: 2,
      }).el,
      uxpStat(t('目標を上げた', 'Targets raised'), sm.raised, { digits: 2 }).el,
      uxpStat(t('予算を増やした', 'Budget raised'), sm.up, { digits: 2 }).el,
      uxpStat(t('減額・否認', 'Cut / denied'), sm.cut + sm.denied, {
        digits: 2,
        tone: sm.cut + sm.denied ? 'bad' : '',
      }).el,
    );
    const list = el('div.uxd-bd-list');
    for (const it of items) {
      const tags = el('div.uxd-bd-tags');
      const tag = (text: string, kind: 'ok' | 'up' | 'no') => el(`span.uxd-bd-tag.is-${kind}`, uxLamp(kind === 'no' ? 'bad' : kind === 'up' ? '' : 'good', true), el('span', dText(text)));
      tags.append(tag(it.pick.plan ? B.planOptText(it.pick.plan) : t('計画 承認', 'Plan OK'), it.pick.plan ? 'up' : 'ok'));
      const bo = B.budgetOptText(it, it.pick.budget);
      tags.append(tag(t(`予算 ${bo.name}・${bo.val}`, `Budget ${bo.name} · ${bo.val}`), it.pick.budget === 1 ? 'up' : it.pick.budget === 2 ? 'no' : 'ok'));
      if (it.other) tags.append(tag(it.pick.other ? t('要求 否認', 'Request denied') : t('要求 承認', 'Request OK'), it.pick.other ? 'no' : 'ok'));
      const neg = it.pick.budget === 2 || (!!it.other && it.pick.other === 1);
      const st = uxpStamp(neg ? t('否', 'NO') : t('決議', 'Resolved'), {
        kind: neg ? 'dark' : 'good',
        ico: neg ? null : 'check',
      });
      st.show();
      list.append(el('div.uxd-bd-row', uxpFace(Q.heroIcon(it.hero, 64), { win: 40 }), el('div.uxd-bd-row-nm', el('b', dText(B.heroNm(it.hero))), el('span', dText(B.itemTitle(it)))), tags, st.el));
    }
    const last = BB.last;
    let lastLine: HTMLElement | null = null;
    if (last.length) {
      const met = last.filter((x) => (A!.auditor ? x.ok : x.okRep)).length;
      lastLine = el(
        'p.uxd-bd-dim',
        t(`前の四半期の目標：${last.length} 人中 ${met} 人が届いた${A!.auditor ? '（監査の数字）' : '（報告の数字）'}`, `Last quarter: ${met} of ${last.length} met their targets${A!.auditor ? ' (audited)' : ' (reported)'}`),
      );
      if (!jingled && met * 2 >= last.length && met > 0) {
        hooks.sfx('jingle');
        jingled = true;
      }
    }
    panel.append(
      uxpPaper(
        { cls: 'uxd-bd-resolve' },
        uxpHead(t(`第 ${A!.q} 四半期の決議`, `Q${A!.q} resolutions`), {
          kind: 'dark',
          ico: 'check',
        }),
        stats,
        list,
        lastLine,
        el('p.uxd-bd-praise', t(`社長の決裁で、第 ${A!.q} 四半期の計画が動き出します。部長たちはもう走り出しています。`, `Your sign-off sets Q${A!.q} in motion. The heads are already on it.`)),
        el('p.uxd-bd-dim', t('決めた予算・目標はこの四半期のあいだ効きます。目標を上げた部長は士気の目標が下がり、届けば上がります。', 'Budgets and targets apply this quarter. Raised targets weigh on morale until met.')),
      ),
    );
    footSlot.replaceChildren(
      uxpFoot(
        null,
        el(
          'span.uxp-foot-main',
          uxKey(t('閉じる', 'Close'), () => close(), {
            kind: 'main',
            big: true,
            ico: 'check',
            cls: 'uxd-bd-close',
          }),
        ),
      ),
    );
    if (!fromBulk) hooks.sfx('levelup');
    uxSfx('confirm');
  }

  function finish(how: 'skip') {
    if (busy) return;
    B.boardFinish(s, how);
    ctx.save();
    ctx.toast(t('🏛 全員 推奨で決めました', '🏛 All decided as recommended'));
    close();
  }
  function close() {
    sceneWatch?.disconnect();
    openInfo()?.drop();
    m.remove();
    hooks.bgm(prevBgm && prevBgm !== 'bgmBoard' ? prevBgm : 'bgmCraft');
    hooks.done();
  }



  if (k > 0) speaker();
  else intro();
  return true;
}
