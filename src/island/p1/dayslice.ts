/**
 * 束 Q（W1C2）R6-02：画面で 1 日を進めるときの小分け（slice.ts のやり方を、ゲームの 1 コマに当てる）。
 *
 * 日が来たら、すぐ step を回さずに、日の始めの写しの上で step を少しずつ回す（1 コマ TICK_MS ずつ。そのあいだ地図も帯も動く）。
 * 写しで最後まで通ったら、本物の状態で 1 日を回す（覚えた答えを使うので短い）。**終わるまで次の日へは進めない**。
 * 本物の状態が途中で変わったら（遊ぶ人の操作・会話・カード）、覚えは捨てて写しを取り直す（2 回まで。3 回目は今までどおり一気に）。
 * 計算の結果は、一気に回したときと同じ（tests/island-w1c2-slice.test.ts）。自動プレイ・テストはこの道を通らない。
 */
import { DAYS, step, type P1State } from './model';
import { SLICE_STAT, sliceDay, type SlicedDay } from './slice';

/** 数え（計測用。tools の play.cjs が globalThis.__daySlice で読む） */
export const DAY_STAT = {
  ticks: 0,
  maxTick: 0,
  commits: 0,
  fails: 0,
  restarts: 0,
  direct: 0,
  maxCommit: 0,
  slice: SLICE_STAT,
};
(globalThis as { __daySlice?: unknown }).__daySlice = DAY_STAT;

/** 1 コマで、重い見込みの計算に使ってよい時間（ms。やり直しの分は別） */
export const TICK_MS = 8;
/** 本物の状態が変わって写しを取り直すのは、この回数まで */
const RETRY = 2;

/** 凍らせる（書き換えようとすると例外。写しの上の例外は「一気に回す」へ） */
function freeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) freeze(v);
  }
  return o;
}

/**
 * やり直しのたびの写しを作る関数。ランド（ほかの町の運営。状態の 6 割）は、会社の月の締めの日しか書き換えないので、
 * それ以外の日は 1 日に 1 回だけ写して凍らせ、やり直しのあいだ使い回す（写しの時間を減らす）。
 * もし書き換えたら例外になり、その日は今までどおり一気に回る（本物は書き換わらない）
 */
export function maker(s: P1State): () => P1State {
  if ((s.day + 1) % DAYS === 0 || !s.land) {
    const all = structuredClone(s);
    return () => structuredClone(all);
  }
  const land = freeze(structuredClone(s.land));
  const rest = structuredClone({ ...s, land: null });
  return () => {
    const c = structuredClone(rest) as unknown as P1State;
    c.land = land;
    return c;
  };
}

export interface DaySlicer {
  /**
   * 日が来たコマで呼ぶ。小分けで進めて、本物の状態で 1 日を回してよいなら true（呼ぶ側は run で回す）。
   * on が偽（チュートリアル・発掘のあいだ・軽い町）なら、すぐ true（今までどおり一気に）
   */
  ready(s: P1State, on: boolean): boolean;
  /**
   * 本物の状態で 1 日を回す（ready が true を返したコマで）。覚えが使えるなら使う。
   * 偽を返したら、写しのあとに本物が変わっていたので回していない（次のコマから取り直す）
   */
  run(s: P1State, f: () => void): boolean;
  /** 小分けで進めている途中か（「計算中」の印に） */
  busy(): boolean;
}

export function daySlicer(): DaySlicer {
  let cur: {
    sd: SlicedDay;
    key: string;
    state: 'busy' | 'done' | 'fail';
  } | null = null;
  let retries = 0;
  let direct = false;
  const begin = (s: P1State) => {
    cur = {
      sd: sliceDay(maker(s), (x) => step(x)),
      key: JSON.stringify(s),
      state: 'busy',
    };
  };
  return {
    ready(s, on) {
      if (!on || direct) return true;
      if (!cur) begin(s);
      const c = cur!;
      if (c.state === 'busy') {
        const t0 = performance.now();
        c.state = c.sd.tick(TICK_MS);
        DAY_STAT.ticks++;
        DAY_STAT.maxTick = Math.max(DAY_STAT.maxTick, performance.now() - t0);
        if (c.state === 'fail') DAY_STAT.fails++;
      }
      return c.state !== 'busy';
    },
    run(s, f) {
      const c = cur;
      cur = null;
      if (direct || !c || c.state !== 'done') {
        DAY_STAT.direct++;
        direct = false;
        retries = 0;
        f();
        return true;
      }
      if (JSON.stringify(s) !== c.key) {
        // 途中で本物が変わった：もう一度、写しから（RETRY 回まで）。この日はまだ回さない
        DAY_STAT.restarts++;
        if (++retries > RETRY) direct = true;
        return false;
      }
      retries = 0;
      const t0 = performance.now();
      c.sd.commit(f);
      DAY_STAT.commits++;
      DAY_STAT.maxCommit = Math.max(DAY_STAT.maxCommit, performance.now() - t0);
      return true;
    },
    busy: () => !!cur && cur.state === 'busy',
  };
}
