/**
 * 束 Q（W2B）：物語の器（DOM なし・テストできる。docs/STORY.md）。
 * 場面 ＝ { id, きっかけ, 枚（話し手・表情・文）, 見たあとに起きること } をデータで足し、ここで登録・きっかけの照合・見た記録をする。
 * 場面の中身（文）は p1/scenes.ts（起動のあとで読む束）。出す順番・画面は p1/main.ts の storyCheck・playScene（会話の待ち行列に乗せる）。
 *
 * - 見た記録は会社のもの：`s.story?`（無くてよい項目。セーブの版は上げない。古いセーブは「何も見ていない」から）。
 * - 場面は、始まった時点で「見た」になる（とばしても・途中で閉じても）。見た場面は「あゆみ」から読み返せる。
 * - 公開したあとは、場面の id を変えない（見た記録が id で残る）。
 */
import { t } from '../../i18n';
import type { Tier } from './data';
import type { P1State } from './model';
import type { TutPage } from './tut';

// ---------------------------------------------------------------- 型

/** 場面のきっかけ（どれも、まだ見ていない場面だけ。sector・tier などを書かなければ、どれでも） */
export type StoryOn =
  /** 手引きの段にいる（TUT の id：'workshop'・'craft' ほか） */
  | { k: 'tut'; step: string }
  /** 月の締め（月次報告を閉じたあと）。n：その町で n 回目の締めから（無ければ最初の締めから） */
  | { k: 'month'; n?: number; sector?: string; tier?: Tier }
  /** 町に着いた（到着の案内のあと） */
  | { k: 'arrive'; sector?: string; tier?: Tier }
  /** 町を制覇した（制覇の札を閉じたあと） */
  | { k: 'conquer'; sector?: string; tier?: Tier }
  /** 研究成果を発表した（発表の札を閉じたあと） */
  | { k: 'present'; sector?: string; tier?: Tier }
  /** ランクアップ：before＝災害の演出の前／after＝演出と到着の案内のあと。tier：上がった先のランク */
  | { k: 'rankup'; tier?: Tier; at: 'before' | 'after' }
  /** 石板を読んだ（大きな石板を閉じたあと） */
  | { k: 'tablet'; id?: string }
  /** 使者に会った（はじめての使者の会話のあと） */
  | { k: 'envoy'; land?: string }
  /** 関数で決める（何も開いていないとき、日に 1 回ずつ見る。状態だけで決める純粋な関数） */
  | { k: 'fn'; test: (s: P1State) => boolean };

/** 本体が知らせる出来事（きっかけと照らし合わせる） */
export type StoryEvent =
  | { k: 'month'; n: number; sector: string; tier: Tier }
  | { k: 'arrive' | 'conquer' | 'present'; sector: string; tier: Tier }
  | { k: 'rankup'; tier: Tier; at: 'before' | 'after' }
  | { k: 'tablet'; id: string }
  | { k: 'envoy'; land: string };

/** 場面の 1 枚：会話の 1 枚（text・who・role・face・npc・el・stop…）に、町の長の指定を足したもの */
export interface StoryPage extends TutPage {
  /** 話す人が、その町（セクタの id）の町の長（顔と名前は町の長・肩書きは「町の長」） */
  chief?: string;
}

export interface StoryScene {
  /** 変えない名前（見た記録に残る）。章の頭の文字＋番号：'p1'（序章の 1）・'c1-3'（第 1 章の 3）… */
  id: string;
  /** 章（0＝序章・1〜5＝第 1〜5 章・6＝終章）。あゆみの並びと見出し */
  chapter: number;
  /** あゆみに出す題 */
  title: () => string;
  on: StoryOn;
  /** きっかけが来ても、これが false なら出さない（状態だけで決める） */
  when?: (s: P1State) => boolean;
  /** 先に出す題のカード（章の頭・町に着いた時）。no：「序章」「第 1 章」 */
  card?: { no: () => string; title: () => string };
  /** 枚（出すときに作る：言語と状態に合わせる）。1 枚 60 字まで・文は 2 つまで（tests/island-story.test.ts が見張る） */
  pages: (s: P1State) => StoryPage[];
  /** 最後の枚のキーの字（無ければ「つづける」） */
  ok?: () => string;
  /** 見たあとに起きること（1 回だけ。とばしても起きる。あゆみの読み返しでは起きない） */
  after?: (s: P1State) => void;
  /** ふだんの遊びでは出さない（確かめ用の口 islandDebug.story.play からだけ） */
  dev?: boolean;
}

/** 見た記録の 1 行 */
export interface StorySeen {
  id: string;
  /** 見た日（ゲームの通しの日） */
  day: number;
  /** そのときの町 */
  sec?: string;
  /** 営業カレンダー（年・月・日）。開店前は無し */
  at?: [number, number, number];
}
/** 物語の状態（会社のもの。町を移っても・災害でも残る） */
export interface StoryState {
  seen: StorySeen[];
}
export const newStory = (): StoryState => ({ seen: [] });
/** 章の名前（あゆみの見出し・題のカードの番号） */
export const chapterName = (n: number) => (n <= 0 ? t('序章', 'Prologue') : n >= 6 ? t('終章', 'Finale') : t(`第 ${n} 章`, `Chapter ${n}`));
const S = (s: P1State) => (s.story ??= newStory());

// ---------------------------------------------------------------- 登録

const REG = new Map<string, StoryScene>();
let loaded = false;
/** 中身を読む前に来た出来事（読めたら照らし合わせる） */
const early: StoryEvent[] = [];
/** 出す順番を待っている場面の id（来た順） */
const due: string[] = [];

/** 場面を登録する（id がぶつかったら止める）。p1/scenes.ts の SCENES をここへ */
export function addScenes(list: StoryScene[]) {
  for (const sc of list) {
    if (REG.has(sc.id)) throw new Error(`story: duplicate scene id ${sc.id}`);
    REG.set(sc.id, sc);
  }
}
/** 中身（p1/scenes.ts）が読めた：登録して、先に来ていた出来事を照らし合わせる */
export function storyLoaded(s: P1State, list: StoryScene[]) {
  addScenes(list);
  loaded = true;
  for (const ev of early.splice(0)) storyEmit(s, ev);
}
export const storyReady = () => loaded;
export const sceneOf = (id: string) => REG.get(id) ?? null;
export const allScenes = () => [...REG.values()];
/** テスト用：登録と待ちを空にする */
export function resetStory() {
  REG.clear();
  due.length = 0;
  early.length = 0;
  loaded = false;
}

// ---------------------------------------------------------------- 見た記録

export const storySeen = (s: P1State, id: string) => !!s.story?.seen.some((x) => x.id === id);
/** 見たことにする（もう見ていれば何もしない） */
export function markSeen(s: P1State, id: string, at: Omit<StorySeen, 'id'> = { day: s.day }) {
  if (storySeen(s, id)) return;
  S(s).seen.push({ id, ...at });
}
/** あゆみ：見た場面（見た順）。中身が登録されていない id（古い版・消した場面）は出さない */
export function seenList(s: P1State): { scene: StoryScene; seen: StorySeen }[] {
  return (s.story?.seen ?? []).flatMap((x) => {
    const scene = REG.get(x.id);
    return scene ? [{ scene, seen: x }] : [];
  });
}

// ---------------------------------------------------------------- きっかけ

/** きっかけと出来事が合うか */
export function matches(on: StoryOn, ev: StoryEvent): boolean {
  if (on.k !== ev.k) return false;
  switch (on.k) {
    case 'month':
      if ((ev as { n: number }).n < (on.n ?? 1)) return false;
    // falls through（町・ランクの指定は、着いた・制覇・発表と同じ）
    case 'arrive':
    case 'conquer':
    case 'present': {
      const e = ev as { sector: string; tier: Tier };
      return (on.sector == null || on.sector === e.sector) && (on.tier == null || on.tier === e.tier);
    }
    case 'rankup': {
      const e = ev as { tier: Tier; at: string };
      return on.at === e.at && (on.tier == null || on.tier === e.tier);
    }
    case 'tablet':
      return on.id == null || on.id === (ev as { id: string }).id;
    case 'envoy':
      return on.land == null || on.land === (ev as { land: string }).land;
    default:
      return false;
  }
}
const ok = (s: P1State, sc: StoryScene) => !sc.dev && !storySeen(s, sc.id) && (!sc.when || safe(() => sc.when!(s)));
function safe(fn: () => boolean): boolean {
  try {
    return !!fn();
  } catch {
    return false;
  }
}
/** 出来事を知らせる：合う場面を、待ちの列に足す（中身がまだなら、読めてから） */
export function storyEmit(s: P1State, ev: StoryEvent) {
  if (!loaded) {
    early.push(ev);
    return;
  }
  for (const sc of REG.values()) if (!due.includes(sc.id) && ok(s, sc) && matches(sc.on, ev)) due.push(sc.id);
}
/**
 * 「前」の場面（ランクアップの前など）：いま合う場面を返す（待ちの列には入れない。呼ぶ側がその場で出してから先へ進む）
 */
export function storyBefore(s: P1State, ev: StoryEvent): StoryScene | null {
  if (!loaded) return null;
  for (const sc of REG.values()) if (ok(s, sc) && matches(sc.on, ev)) return sc;
  return null;
}
/**
 * 次に出す場面（無ければ null）。呼ぶ側が「何も開いていない・会話の列が空」を確かめてから呼ぶ。
 * tutId：いまの手引きの段の id（手引きのあいだは、手引きのきっかけの場面だけ。終わっていれば null）
 */
export function storyNext(s: P1State, tutId: string | null): StoryScene | null {
  if (!loaded) return null;
  // 待ちの列（来た順）。もう見た・条件が外れた場面は捨てる。手引きのあいだは待たせる
  for (let i = 0; i < due.length; ) {
    const sc = REG.get(due[i]);
    if (!sc || !ok(s, sc)) {
      due.splice(i, 1);
      continue;
    }
    if (tutId == null) return sc;
    i++;
  }
  for (const sc of REG.values()) {
    if (!ok(s, sc)) continue;
    if (sc.on.k === 'tut' && tutId === sc.on.step) return sc;
    if (tutId == null && sc.on.k === 'fn' && safe(() => (sc.on as { test: (s: P1State) => boolean }).test(s))) return sc;
  }
  return null;
}
/** 最初から（restart）：待ちの列を空にする */
export const storyClear = () => void (due.length = 0);
/** 出した（待ちの列から外す） */
export function storyTaken(id: string) {
  const k = due.indexOf(id);
  if (k >= 0) due.splice(k, 1);
}
/** 待っている場面の id（確かめ用） */
export const storyDue = () => [...due];

// ---------------------------------------------------------------- 本体の外から呼ぶ口

/** 研究ノートの「あゆみ」のキー（p1/digui.ts）から開く。main.ts が入れる */
export const storyHooks: { ayumi?: () => void } = {};
