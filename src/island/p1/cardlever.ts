/**
 * 束 Q（W2C・所見 R1-10・R8-25）：提案はカード 1 枚で決裁する。カードの上に出す「引き換え」と「変わること」（DOM なし）。
 * 確かめの札（uix/screens/moveconfirm.ts）と同じ言い方にそろえるため、提案書の Plan から案内の層の Move を作って（planmoves.ts の moveOfPlan）、
 * moveChanges（実行すると変わること・止まる物は warn）と planCost（いま払う・毎月かかる）を使う。数字は選択肢と同じ値から作る。
 */
import { t } from '../../i18n';
import { planOfChoice, type Card } from './card';
import { planCost } from './plan';
import { moveChanges, moveOfPlan } from './planmoves';
import type { P1State } from './model';

export interface Lever {
  /** いま払う・毎月かかる（無ければ「費用なし」） */
  cost: string;
  /** 実行すると変わること（3 行まで） */
  gets: string[];
  /** 引き換えに失う物・あきらめる物（止まる商品・外れる人など） */
  lose: string[];
  /** 払ったあとの資金 */
  after: number;
}
const g = (v: number) => `${Math.round(v).toLocaleString('en-US')} G`;

/** 選択肢 k の引き換え（手の無い選択肢・提案書を作れないものは null） */
export function leverOf(s: P1State, c: Card, k: number): Lever | null {
  const plan = planOfChoice(s, c, k);
  if (!plan) return null;
  const pc = planCost(s, plan);
  const m = moveOfPlan(s, plan, { id: `card-${c.id}-${k}`, title: '', why: '' });
  const ch = moveChanges(s, m);
  const parts: string[] = [];
  if (pc.money > 0) parts.push(t(`いま ${g(pc.money)}`, `${g(pc.money)} now`));
  if (pc.monthly > 0) parts.push(t(`毎月 ${g(pc.monthly)}`, `${g(pc.monthly)}/mo`));
  if (pc.rp > 0) parts.push(`${pc.rp} RP`);
  const lose = [...ch.filter((x) => x.warn).map((x) => x.text), ...m.trade].slice(0, 2);
  if (!lose.length && pc.money + pc.monthly > 0) lose.push(t(`そのぶん資金が減る（払ったあと ${g(s.money - pc.money)}）`, `Funds drop by that much (${g(s.money - pc.money)} after)`));
  return {
    cost: parts.length ? parts.join(t('・', ' · ')) : t('費用なし', 'Free'),
    gets: ch.filter((x) => !x.warn).map((x) => x.text).slice(0, 3),
    lose,
    after: Math.round(s.money - pc.money),
  };
}
