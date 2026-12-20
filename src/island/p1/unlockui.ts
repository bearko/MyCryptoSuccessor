/**
 * 束 Q（W3C）：Rare の解放の 3 回を、そのときに 1 枚ずつ知らせる（お祝いの札。決まりは unlock.ts）。
 * 本体（main.ts）からは unlockInit を 1 回、部門の紹介の入口（deptTalk）と提案のカードの入口（maybeCard。経営会議より先）で 1 行ずつ。
 * 前の説明の会話（事業部長 3 枚・予算 2 枚・全社方針の枠 2 枚）は、この札が代わりに 1 枚で言う（見たことにする）。
 */
import { t } from '../../i18n';
import { uxw } from '../uix/screens/w-slots';
import { cheerSfx } from './cheerfx';
import { menuDepts } from './dept';
import { slotNews } from './policy';
import type { P1State } from './model';
import { deptNames, rareNews, rareRecDepts, rareSeen, RARE_SEATS, type RareStep } from './unlock';

export interface UnlockHost {
  root: HTMLElement;
  s: () => P1State;
  save: () => void;
  /** 札を出してよいか（会話・場面・窓・月次報告・移動のあいだは待つ） */
  free: () => boolean;
  openOrg: () => void;
  openPolicy: () => void;
}
let H: UnlockHost | null = null;
let showing = false;

export function unlockInit(h: UnlockHost) {
  H = h;
}

/** 札の中身（DOM なし。テストと記録が読む） */
export function unlockCard(s: P1State, k: RareStep): { tape: string; title: string; lines: string[]; say: string; key: string } | null {
  if (k === 1) {
    const rec = rareRecDepts(s, menuDepts(s));
    return {
      tape: t('新しい任せ方', 'A new way to delegate'),
      title: t(`事業部長の席が ${RARE_SEATS[1]} つ`, `${RARE_SEATS[1]} division-head seats`),
      lines: [rec.length ? t(`おすすめ：[[${deptNames(rec)}]]`, `Suggested: [[${deptNames(rec)}]]`) : t('任せたい部門を選ぼう', 'Pick the departments to hand over'), t('部長から[[提案]]が届き始める', 'Heads start sending [[proposals]]')],
      say: t('ここからは、ぜんぶは見きれないよ。[[3 つの部門]]を、部長にまるごと預けてみない？', 'You can’t watch everything from here. Hand [[three departments]] to heads?'),
      key: t('組織図を開く', 'Open the org chart'),
    };
  }
  if (k === 2) {
    return {
      tape: t('最初の四半期', 'First quarter'),
      title: t('予算と経営会議', 'Budgets and the board'),
      lines: [t('部長に[[月の予算]]。小さな手は部長が実行', 'Heads get a [[monthly budget]] and run small moves'), t(`[[経営会議]]の 1 回目・部長の席が ${RARE_SEATS[2]} つに`, `First [[board meeting]] · ${RARE_SEATS[2]} head seats`)],
      say: t('部長たちが[[四半期の報告]]に来たよ。1 人 1 問だけ、答えてあげて！', 'Your heads are here with the [[quarterly report]]. One question each!'),
      key: t('会議へ', 'To the meeting'),
    };
  }
  if (k === 3) {
    return {
      tape: t('Rare の仕上げ', 'Rare, complete'),
      title: t('全社方針と、残りの席', 'Company policy and every seat'),
      lines: [t('全社方針の[[枠 +1]]が受け取れる', 'A free [[+1 policy slot]]'), t('事業部長の席が[[全部の部門]]に', 'Head seats in [[every department]]')],
      say: t('会社の向きを決める時だよ。[[全社方針]]を、もう 1 つ掲げよう！', 'Time to set the company’s course. Raise one more [[company policy]]!'),
      key: t('方針を見る', 'See policies'),
    };
  }
  return null;
}

/**
 * 知らせていない段があれば、札を出す（出したら true。出しているあいだも true：経営会議・カードを待たせる）。
 * 部門の紹介の入口と、提案のカードの入口（経営会議より先）から呼ぶ
 */
export function unlockTick(): boolean {
  const h = H;
  if (showing) return true;
  if (!h || !uxw.celebrate) return false;
  const s = h.s();
  const k = rareNews(s);
  if (!k || !h.free()) return false;
  const c = unlockCard(s, k);
  rareSeen(s, k);
  // 前の説明の会話の代わり（この札が 1 枚で言う）
  if (k >= 1) s.flags.headTalk = true;
  if (k >= 2) s.flags.budgetTalk = true;
  if (k >= 3) {
    s.flags.polSlotTalk = true;
    slotNews(s);
  }
  h.save();
  if (!c) return false;
  showing = true;
  cheerSfx('dept');
  uxw.celebrate({
    host: h.root,
    kind: 'dept',
    modal: true,
    tape: c.tape,
    title: c.title,
    icon: k === 3 ? 'flag' : 'list',
    stamp: t('解放', 'Open'),
    lines: c.lines,
    who: t('マインちゃん', 'Mine-chan'),
    say: c.say,
    voice: 3,
    main: { label: c.key, fn: () => (k === 1 ? h.openOrg() : k === 3 ? h.openPolicy() : undefined) },
    onClose: () => {
      showing = false;
    },
  });
  return true;
}
