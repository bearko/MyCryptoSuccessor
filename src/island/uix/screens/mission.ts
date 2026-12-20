/**
 * 段 UIX4r：依頼（ミッション）の一覧（p1/screens.ts の openMissions。器は今の札・押した先は今と同じ関数）。
 * 依頼は一覧の行（束 R・R6a）。受ける・受け取ると札が打たれる。
 */
import { t } from '../../../i18n';
import type { Ctx } from '../../p1/screens';
import type { Mission } from '../../p1/data';
import { el } from '../dom';
import { uxKey, uxLamp } from '../parts';
import { uxpEmpty, uxpStamp } from '../sparts';
import { uxHelp, uxInfo, uxRow, uxRows } from '../win';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import { R } from './r-deps';
import { hIcon, keyLabel } from './h-kit';
import { rHead } from './sector';

const amb = { color: '#ffb81f', hi: '#ffe394', lo: '#7a3f06', scale: 1 };

/** 主役のキー（前の層）にする依頼：受け取れる報酬があればそれ、無ければ（まだ受けられるとき）届いている最初の依頼 */
export function mainMission<M>(active: M[], offers: M[], done: (m: M) => boolean, max: number): M | undefined {
  return active.find(done) ?? (active.length < max ? offers[0] : undefined);
}

/**
 * 束 R（R6a）：窓の階層。1 段目＝受けている数のランプと「？」・行（絵・題・報酬 1 つ・状態の印。受け取れる依頼だけ行に「受け取る」）。
 * 2 段目（行を押す）＝差出人・中身・気をつけること・表（報酬・進み）・主のキー（受ける／受け取る）
 */
export function missionsUx(ctx: Ctx) {
  R.open(ctx, t('依頼', 'Requests'), (body) => {
    const s = ctx.s();
    body.classList.add('uxr-mi-body');
    const root = el('div.uxr-mi.ux-root');
    const active = R.activeMissions(s);
    const offers = R.offeredMissions(s);
    const main = mainMission(active, offers, (m) => s.missions[m.id] === 'done', R.MISSION_MAX);
    const n = R.MISSIONS.filter((m) => s.missions[m.id] === 'claimed').length;
    // 受けている依頼（数のランプ：受けた数 / 同時に受けられる数）・「？」
    const lamps = el('span.uxr-mi-lamps', Array.from({ length: R.MISSION_MAX }, (_, k) => uxLamp('', k < active.length)));
    root.append(
      el(
        'div.uxr-mi-top',
        el('span.uxr-mi-k', t('受けている', 'Accepted')),
        lamps,
        el('b.ux-num', `${active.length} / ${R.MISSION_MAX}`),
        uxHelp(t('依頼', 'Requests'), [
          t('受けた依頼は右上のミッションに並び、達成すると報酬が出る。', 'Accepted requests appear under Missions; complete them for a reward.'),
          t(`同時に ${R.MISSION_MAX} つまで。受け取った依頼 ${n} / ${R.MISSIONS.length}。`, `Up to ${R.MISSION_MAX} at once. Claimed ${n} / ${R.MISSIONS.length}.`),
        ]),
      ),
    );
    let i = 0;
    /** 報酬の額だけ（行と表の名前に「報酬」があるので、頭の「報酬」は外す） */
    const reward = (m: Mission) => R.rewardText(m).replace(/^(報酬|Reward:?)\s*/, '');
    const claim = (m: Mission, c: HTMLElement, stamp: ReturnType<typeof uxpStamp>) => {
      const e = R.claim(s, m.id);
      if (!e) {
        uxSfx('cash');
        stamp.hit(c);
        ctx.toast(t(`${R.rewardText(m)} を受け取りました`, `Received: ${R.rewardText(m)}`));
      }
      if (isCalm()) R.after(ctx);
      else setTimeout(() => R.after(ctx), 360);
    };
    const accept = (m: Mission, c: HTMLElement, stamp: ReturnType<typeof uxpStamp>) => {
      const e = R.accept(s, m.id);
      if (e === 'full') {
        uxSfx('deny');
        ctx.toast(t(`同時に受けられるのは ${R.MISSION_MAX} つまで`, `Up to ${R.MISSION_MAX} at once`));
        return;
      }
      if (!e && s.missions[m.id] === 'done') {
        // 受けた時点で条件を満たしていた：その場で達成。報酬は「報酬を受け取る」で
        R.after(ctx);
        ctx.sfx?.('mission');
        ctx.toast(t('もう達成！ 報酬を受け取ろう', 'Already done! Claim the reward'));
        return;
      }
      if (!e) {
        stamp.hit(c);
        ctx.toast(t(`「${m.title}」を受けました`, `Accepted “${m.title}”`));
      }
      if (isCalm()) R.after(ctx);
      else setTimeout(() => R.after(ctx), 360);
    };
    const card = (m: Mission) => {
      const st = s.missions[m.id];
      const stamp = uxpStamp(st === 'done' ? t('受取済', 'Claimed') : t('受注', 'Accepted'), { kind: st === 'done' ? 'amber' : 'good' });
      const pr = R.missionProgress(s, m.id);
      let c: HTMLElement;
      // 受け取れる依頼だけ、行に「受け取る」（よく使う 1 押し）
      const key = st === 'done' ? uxKey(keyLabel('coin', t('受け取る', 'Claim')), () => claim(m, c, stamp), { kind: m === main ? 'main' : '', cls: 'uxr-mi-key' }) : null;
      c = uxRow({
        ico: hIcon(st === 'done' ? 'trophy' : st === 'accepted' ? 'flag' : 'mail', { ...(st ? amb : { ...amb, color: '#f4ecd4', hi: '#fffdf3', lo: '#0b0d17' }), scale: 2 }),
        name: el('span.uxr-mi-name', el('b', m.title), stamp.el),
        // 束 R（R9a）：行の数字は 1 つ（お金。お金が無い依頼は RP）。両方の額は説明の窓の表で
        value: st ? null : m.reward > 0 ? `${m.reward.toLocaleString('en-US')} G` : `${m.rp ?? 0} RP`,
        lamp: st === 'accepted' ? (pr ? { kind: 'good', on: true, text: `${pr[0]}/${pr[1]}` } : { kind: 'good', on: true, ico: 'hour' } /* 束 R（R9c）：字でなく砂時計の絵（行ごとに「進行中」が並んでいた。くわしくは説明の窓） */) : m.note && !st ? { kind: 'bad', on: true } : null,
        key,
        cls: `uxr-mi-card${st === 'done' ? ' is-done' : ''}${st === 'accepted' ? ' is-on' : ''}`,
        attrs: { 'data-mission': m.id, style: `--d:${Math.min(i++, 8) * 40}ms` },
        onPick: (row) => {
          const w = uxInfo({
            from: row,
            cls: 'is-tall',
            ico: st === 'done' ? 'trophy' : st === 'accepted' ? 'flag' : 'mail',
            title: m.title,
            lines: [m.text, ...(m.note && !st ? [m.note] : [])],
            facts: [[t('差出人', 'From'), m.from], [t('報酬', 'Reward'), reward(m)], ...(pr && st === 'accepted' ? [[t('進み', 'Progress'), `${pr[0]} / ${pr[1]}`] as [string, string]] : [])],
            main:
              st === 'done'
                ? { label: t('報酬を受け取る', 'Claim'), ico: 'coin', onPick: (x) => (x.drop(), claim(m, c, stamp)) }
                : !st
                  ? { label: t('依頼を受ける', 'Accept'), ico: 'check', onPick: (x) => (x.drop(), accept(m, c, stamp)) }
                  : undefined,
          });
          if (st === 'accepted') w.body.append(el('p.uxr-mi-on', uxLamp('good', true, !isCalm()), el('b', t('進行中', 'In progress'))));
        },
      });
      return c;
    };
    if (active.length) root.append(rHead(t('受けている依頼', 'Accepted'), 'flag'), uxRows(active.map(card)));
    root.append(rHead(t('届いている依頼', 'Offers'), 'mail', { kind: 'dark' }));
    if (!offers.length) root.append(uxpEmpty(t('いまは新しい依頼がありません。', 'No new requests right now.'), { ico: 'note' }));
    else root.append(uxRows(offers.map(card)));
    body.append(root);
  });
}
