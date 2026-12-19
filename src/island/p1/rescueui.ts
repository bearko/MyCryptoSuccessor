/**
 * 束 Q・R2-04：「立て直す」札の本体の入口。中身（p1/rescue.ts の rescueOf）と押した先をまとめて、新しい画面（uix/screens/rescue.ts）へ渡す。
 * 本体の DOM では描かない（差し込み口 uxb.rescue へ 1 行）。
 */
import { DEF } from '../defs';
import { grantOf } from './data';
import { assign, myShops, poolFree, type P1State } from './model';
import { closeShop, dumpPool, rescueOf, sideTarget, type Rescue } from './rescue';
import type { Ctx } from './screens';
import { uxb } from '../uix/screens/b-slots';

/** 画面へ渡す物：中身と、押した先（バイトへ・閉める・手放す。だめなら null・エラー） */
export interface RescueView {
  r: Rescue;
  /** つなぎの支度金がこの町でまだ出せるか・出る線（G） */
  bridge: boolean;
  bridgeAt: number;
  /** 置き場所がいっぱい（製造が止まりうる）：手放すを先に出す */
  full: boolean;
  money: () => number;
  shopName: (uid: number) => string;
  /** その場でバイトへ。だめなら理由 */
  sendSide: (hero: number) => string | null;
  /** 閉めて戻ったお金（だめなら null） */
  closeShop: (uid: number) => number | null;
  dump: (what: 'mats' | 'goods') => number;
  openSide: () => void;
}

export function rescueView(ctx: Ctx, openSide: () => void): RescueView | null {
  const s: P1State = ctx.s();
  const r = rescueOf(s);
  if (!r) return null;
  const done = () => {
    ctx.save();
    ctx.refresh();
  };
  return {
    r,
    bridge: !s.bridged?.includes(s.sector ?? 'c1'),
    bridgeAt: grantOf(s.tier ?? 'C'),
    full: poolFree(s) <= 0,
    money: () => Math.round(ctx.s().money),
    shopName: (uid) => {
      const b = myShops(s).find((x) => x.uid === uid);
      if (!b) return '';
      const same = myShops(s).filter((x) => x.id === b.id);
      return same.length > 1 ? `${DEF[b.id].name} ${same.indexOf(b) + 1}` : DEF[b.id].name;
    },
    sendSide: (hero) => {
      const to = sideTarget(s);
      const err = to ? assign(s, hero, 'side', to) : 'no-rival';
      if (!err) done();
      return err;
    },
    closeShop: (uid) => {
      const m0 = s.money;
      if (closeShop(s, uid)) return null;
      done();
      return Math.round(s.money - m0);
    },
    dump: (what) => {
      const g = dumpPool(s, what);
      done();
      return g;
    },
    openSide,
  };
}

/** 立て直しの札を開く（新しい見た目のときだけ。資金が 0 以上なら何もしない） */
export function openRescue(ctx: Ctx, openSide: () => void) {
  const v = rescueView(ctx, openSide);
  if (v && uxb.rescue) return uxb.rescue(ctx, v);
}
