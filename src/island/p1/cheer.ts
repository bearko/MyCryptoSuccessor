/**
 * 束 Q（W2D）：節目の祝いの大きさ（4 段）の表と、いつ・どの大きさで祝うかの決まり（DOM なし。テストから読む）。
 * 見せ方（札・花火・音・振動）は p1/cheerfx.ts、札の見た目は uix/screens/cheer.ts。表は docs/ISLAND_FX.md「祝いの 4 段」と同じ（変えたら両方）。
 *
 *  段     いつ                                  目                          耳                         手        時間
 *  小     毎日おきること（売れた・運んだ・出土） その場の小さな光・1 行       lamp・done                 なし      止めない
 *  中     買った・上がった                       上がった物の上で 1 回はじける stamp／続くと streak         短く 1 回 止めない
 *  大     月に 1 度くらいの達成                  お祝いの札＋花火              rankup＋はじける時刻に firework 2 回     止める（2 回目からは小さな札）
 *  特大   町の制覇・ランクアップ・都・終章        カットイン                    conquest＋祝いの曲          長く 1 回 止める
 */
import type { SfxName } from '../uix/audio/bank';

export type CheerTier = 'small' | 'mid' | 'big' | 'huge';
export const CHEER_TIERS: readonly CheerTier[] = ['small', 'mid', 'big', 'huge'];

/** 段ごとの手応え（耳＝鳴らす音の候補・手＝振動の型・時間を止めるか） */
export interface TierFeel {
  /** 鳴らす音（はじめが基本。中の 2 つめ streak は「続けて上がる」とき、大の 2 つめ firework は花火がはじける時刻） */
  se: readonly SfxName[];
  /** 振動（ms の並び。null はなし） */
  buzz: readonly number[] | null;
  /** 時間を止めるか（大は 1 回目だけ札で止める。2 回目からは止めない小さな札） */
  stop: boolean;
}
export const TIER_FEEL: Record<CheerTier, TierFeel> = {
  small: { se: ['lamp', 'done'], buzz: null, stop: false },
  mid: { se: ['stamp', 'streak'], buzz: [14], stop: false },
  big: { se: ['rankup', 'firework'], buzz: [24, 70, 24], stop: true },
  huge: { se: ['conquest'], buzz: [220], stop: true },
};

/** 祝う場面 */
export type CheerKind =
  // 小
  | 'sale'
  | 'made'
  | 'find'
  // 中
  | 'level'
  | 'brand'
  | 'skill'
  | 'emblem'
  | 'autoSkill'
  | 'learned'
  | 'rebuilt'
  | 'procLv'
  | 'charisma'
  | 'buildCat'
  | 'revive'
  | 'permit'
  | 'bulk'
  | 'present'
  | 'rareFind'
  // 大
  | 'firstSale'
  | 'hire'
  | 'dept'
  | 'areaTop'
  | 'mission'
  | 'trophy'
  | 'lesson'
  | 'landClear'
  | 'gate'
  // 特大
  | 'conquest'
  | 'rankup'
  | 'capital'
  | 'finale';

export interface CheerDef {
  tier: CheerTier;
  /** 中の段で、1 回目から続けて上がる音（streak）にする（毎日のように起きる上がりもの） */
  run?: boolean;
  /** 何の場面か（表・テストの見出し） */
  what: string;
}
/** 場面 → 段（コードの表はここだけ。docs/ISLAND_FX.md・docs/ISLAND_UIX_SOUND.md と同じ） */
export const CHEER: Record<CheerKind, CheerDef> = {
  sale: { tier: 'small', what: '売れた' }, // i18n-ja
  made: { tier: 'small', what: '商品ができた・運んだ' }, // i18n-ja
  find: { tier: 'small', what: '出土の 1 個' }, // i18n-ja
  level: { tier: 'mid', run: true, what: 'ヒーローのレベルアップ' }, // i18n-ja
  brand: { tier: 'mid', run: true, what: 'ブランド力が上がった' }, // i18n-ja
  skill: { tier: 'mid', what: 'スキルを取った' }, // i18n-ja
  emblem: { tier: 'mid', what: 'エンブレム' }, // i18n-ja
  autoSkill: { tier: 'mid', what: '自動の研究' }, // i18n-ja
  learned: { tier: 'mid', what: '技を身につけた' }, // i18n-ja
  rebuilt: { tier: 'mid', what: '工房の建て替え' }, // i18n-ja
  procLv: { tier: 'mid', what: '調達ランク' }, // i18n-ja
  charisma: { tier: 'mid', what: 'カリスマ度で雇えるレアリティが上がった' }, // i18n-ja
  buildCat: { tier: 'mid', what: '新しい建物が建てられる' }, // i18n-ja
  revive: { tier: 'mid', what: '荒れ地の復興' }, // i18n-ja
  permit: { tier: 'mid', what: '発掘の許可' }, // i18n-ja
  bulk: { tier: 'mid', what: '一括承認' }, // i18n-ja
  present: { tier: 'mid', what: '研究成果の発表（制覇でない）' }, // i18n-ja
  rareFind: { tier: 'mid', what: 'めずらしい出土' }, // i18n-ja
  firstSale: { tier: 'big', what: 'はじめての売上' }, // i18n-ja
  hire: { tier: 'big', what: '偉人が仲間になる' }, // i18n-ja
  dept: { tier: 'big', what: '新しい部門が開く' }, // i18n-ja
  areaTop: { tier: 'big', what: 'エリア 1 位になった月' }, // i18n-ja
  mission: { tier: 'big', what: 'ミッション達成' }, // i18n-ja
  trophy: { tier: 'big', what: 'トロフィー' }, // i18n-ja
  lesson: { tier: 'big', what: '教えを受け取る' }, // i18n-ja
  landClear: { tier: 'big', what: 'ランドを全部制覇' }, // i18n-ja
  gate: { tier: 'big', what: '関所を開けた' }, // i18n-ja
  conquest: { tier: 'huge', what: '町の制覇' }, // i18n-ja
  rankup: { tier: 'huge', what: 'ランクアップ' }, // i18n-ja
  capital: { tier: 'huge', what: '都' }, // i18n-ja
  finale: { tier: 'huge', what: '終章' }, // i18n-ja
};
export const tierOf = (k: CheerKind): CheerTier => CHEER[k].tier;

// ---------------------------------------------------------------- 耳

/** 中の段が「続けて」と数える間（ms）。これより空くと stamp から */
export const RUN_MS = 1500;
/** streak の段の上限（0〜7） */
export const RUN_MAX = 7;
/** 花火の玉が昇ってはじけるまで（pixelfx の firework-burst の RISE＝0.42 秒） */
export const FIREWORK_RISE_MS = 420;
/** 同じ音を続けて鳴らさない間（ms。受け入れの条件：0.6 秒以内に同じ音を 2 回鳴らさない） */
export const SAME_SE_MS = 600;

/** 鳴らす 1 音（at：今から ms） */
export interface SePlan {
  name: SfxName;
  at: number;
  step?: number;
}
/** 中の段の続き（最後に鳴らした時刻・いまの段） */
export interface Run {
  at: number;
  n: number;
}
export const newRun = (): Run => ({ at: -1e9, n: -1 });

/**
 * その場面で鳴らす音（今から ms の並び）。run は書き換える（中の段の続き）。
 * 小：lamp／中：stamp（run の場面か、続けて上がったら streak。続くほど高い）／大：rankup（花火の音は、花火がはじける時刻に fx の側で）／特大：conquest
 */
export function cheerSe(k: CheerKind, now: number, run: Run): SePlan[] {
  const d = CHEER[k];
  if (d.tier === 'small') return [{ name: 'lamp', at: 0, step: 2 }];
  if (d.tier === 'big') return [{ name: 'rankup', at: 0 }];
  if (d.tier === 'huge') return [{ name: 'conquest', at: 0 }];
  const going = now - run.at < RUN_MS;
  run.n = going ? Math.min(RUN_MAX, run.n + 1) : 0;
  run.at = now;
  if (d.run || going) return [{ name: 'streak', at: 0, step: run.n }];
  return [{ name: 'stamp', at: 0 }];
}
/** 振動の型 */
export const cheerBuzz = (k: CheerKind): readonly number[] | null => TIER_FEEL[tierOf(k)].buzz;

/** 音の並びの中で、同じ音が SAME_SE_MS 以内に 2 回鳴る所（テスト） */
export function sameSeClash(plan: { name: string; at: number }[]): number {
  const by = new Map<string, number[]>();
  for (const p of plan) by.set(p.name, [...(by.get(p.name) ?? []), p.at]);
  let n = 0;
  for (const ts of by.values()) {
    ts.sort((a, b) => a - b);
    for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] < SAME_SE_MS) n++;
  }
  return n;
}

// ---------------------------------------------------------------- 目：札にするか（大の段の 1 回目だけ）

/** 何を何回見たか（セーブの無くてよい項目 seenCheer。古いセーブには無い） */
export type SeenCheer = Record<string, number>;
export interface CheerHas {
  seenCheer?: SeenCheer;
}
/**
 * 覚える鍵：採用は月ごと（同じ月の 2 人目からは今の形）・エリア 1 位と部門は町／部門ごと・ほかは種類ごと。
 * month：通しの月（s.reports.length など）・sector：町・id：部門
 */
export function cheerKey(k: CheerKind, o: { month?: number; sector?: string; id?: string } = {}): string {
  if (k === 'hire') return `hire@${o.month ?? 0}`;
  if (k === 'areaTop') return `top@${o.sector ?? ''}`;
  if (k === 'dept') return `dept@${o.id ?? ''}`;
  return k;
}
/** 大きな札で出すか（見た回数が 0）。false なら止めない小さな札 */
export const cheerCard = (s: CheerHas, key: string): boolean => !(s.seenCheer?.[key] ?? 0);
/** 見た（回数を 1 つ足す） */
export function cheerMark(s: CheerHas, key: string): void {
  s.seenCheer = { ...(s.seenCheer ?? {}), [key]: (s.seenCheer?.[key] ?? 0) + 1 };
}

// ---------------------------------------------------------------- 短い版（R5-08）

/** 制覇のカットインの短い版：判定の待ちなし・1.2 秒 */
export const CUT_SHORT_MS = 1200;
/** 何個目の制覇から短い版か（3 つ目の町から） */
export const SHORT_FROM = 3;
/**
 * 制覇のカットインを短くするか。nth：この制覇が何個目か（1 から）・len：設定の「演出の長さ」（short は 1 回目から短い版）
 */
export const cutShort = (nth: number, len: 'normal' | 'short'): boolean => len === 'short' || nth >= SHORT_FROM;

// ---------------------------------------------------------------- 町に着いた見せ場（R10-13）

/** 寄る長さ（ms。1.5〜2 秒） */
export const ARRIVE_MS = 1700;
/** 名札が出ている長さ（ms。寄りきってから消えるまで） */
export const PLATE_MS = 2200;
/** 広い見え方の拡大率（いつもの寄りの何倍か） */
export const WIDE = 0.45;
