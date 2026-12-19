/**
 * 束 Q（W1C2）R6-02：重い日を、結果を 1 つも変えずに何コマかへ分ける（やり直しの小分け）。
 *
 * 1 日の計算（step）のうち重いのは、状態を書き換えない「見込み」の計算（sellNow・出店の候補・SCM の段の能力 ほか）。
 * それらを `unit()` で包んでおくと、ゲームの画面は 1 日を次のように進められる：
 * 1. 日の始めの状態を写し（base）、写しの上で step をやり直す（replay）。
 * 2. 包んだ計算に初めて着いたら、それだけを計算して、呼ばれた順に覚える。コマの持ち時間を使い切ったら、そこで写しを捨てて次のコマへ。
 *    包んだ計算の中に包んだ計算があれば、同じやり方で中から順に（いちばん内側の続きから）進める。
 * 3. 写しの上で step が最後まで通ったら、本物の状態で step を 1 回だけ回す（advance）。包んだ計算は、覚えた答えを同じ順番で返す。
 * step は状態だけで決まる（乱数も状態の種から）ので、写しの上の呼ばれ方と本物の上の呼ばれ方は同じ。
 * 呼ばれ方がずれたら（名前・引数の印が違う）、そこから先は今までどおりその場で計算する（答えは今までと同じ）。
 * 本物の状態が途中で変わったら（遊ぶ人の操作）、覚えた答えは使わない（main 側が比べて、やり直すか一気に回す）。
 *
 * 自動プレイ・テスト・画面の計算は、何もしない（包みは素通り）。
 */

type Hit = { n: string; sig: string; v: unknown };
interface Job {
  run: () => unknown;
  cache: Hit[];
  pos: number;
  /** この仕事の中で、計算の途中で止まっている内側の仕事 */
  child: Job | null;
  name: string;
  sig: string;
  /** 本物の状態で回すとき：覚えが尽きた・ずれたら、その場で計算する */
  commit?: boolean;
}

const ABORT = { abort: true };
const DIVERGED = { diverged: true };

const stack: Job[] = [];
/** 本物の状態で、覚えの外の計算をその場でするあいだの印（内側の包みも素通りにする） */
const DIRECT: Job = {
  run: () => undefined,
  cache: [],
  pos: 0,
  child: null,
  name: 'direct',
  sig: '',
};
const direct = <R>(f: () => R): R => {
  stack.push(DIRECT);
  try {
    return f();
  } finally {
    stack.pop();
  }
};
let deadline = Infinity;
/** このコマで包んだ計算に使える時間（やり直しの分は数えない：やり直しだけで持ち時間を使い切って、1 コマに 1 つしか進まないことがないように） */
let budget = 0;
let aborted = false;
/** このコマで、包んだ計算を 1 つ以上終えたか（持ち時間を過ぎても、1 コマに 1 つは必ず進める＝止まらない） */
let progressed = false;

/** 数え（テスト・計測用） */
export const SLICE_STAT = {
  memoHits: 0,
  units: 0,
  hits: 0,
  replays: 0,
  diverged: 0,
  slow: {} as Record<string, number>,
};

/** 画面を組むあいだの覚え（状態のオブジェクトごと）。memoScope の中だけ */
let scope: WeakMap<object, Map<string, unknown>> | null = null;
/**
 * 束 Q（W1C2）R6-03：画面を組む 1 回のあいだ（状態を書き換えない間）だけ、包んだ計算のうち memo の印の付いた物を、
 * 同じ状態のオブジェクト・同じ引数の印で覚える（サプライチェーンを開くと、同じ打ち手の見込みを 4〜5 回計算していた）。
 * f の中で状態を書き換えないこと（書き換える操作のあとの描き直しは、書き換えのあとで新しく scope を始める）
 */
export function memoScope<T>(f: () => T): T {
  if (scope) return f();
  scope = new WeakMap();
  try {
    return f();
  } finally {
    scope = null;
  }
}

/** 結果の写し（覚えた答えを 2 回以上渡すので、受け取った側が書き換えても覚えは変わらないように）。素のデータだけ（数・文字・配列・オブジェクト） */
function copy<T>(v: T): T {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) {
    const out = new Array(v.length);
    for (let k = 0; k < v.length; k++) out[k] = copy(v[k]);
    return out as T;
  }
  if (Object.getPrototypeOf(v) !== Object.prototype) return structuredClone(v);
  const out: Record<string, unknown> = {};
  for (const k in v) out[k] = copy((v as Record<string, unknown>)[k]);
  return out as T;
}

/**
 * 重い計算を包む。fn は状態を書き換えない（純粋）こと・答えは素のデータ（数・文字・配列・オブジェクト）であること。
 * sig は引数の印（呼ばれ方のずれを見つけるため。状態そのものは入れない・軽く）
 */
export function unit<A extends unknown[], R>(name: string, fn: (...a: A) => R, sig?: (...a: A) => string, opt: { memo?: boolean } = {}): (...a: A) => R {
  return (...a: A): R => {
    const j = stack.length ? stack[stack.length - 1] : null;
    if (!j || j === DIRECT) {
      // 画面を組むあいだの覚え（memoScope）：同じ状態の物（同じオブジェクト）・同じ引数の印なら、2 回目からは覚えた答えの写し
      if (!scope || !opt.memo || typeof a[0] !== 'object' || a[0] === null) return fn(...a);
      let m = scope.get(a[0] as object);
      if (!m) scope.set(a[0] as object, (m = new Map()));
      const k = `${name}|${sig ? sig(...a) : ''}`;
      if (m.has(k)) {
        SLICE_STAT.memoHits++;
        return copy(m.get(k)) as R;
      }
      const v = fn(...a);
      m.set(k, copy(v));
      return v;
    }
    const sg = sig ? sig(...a) : '';
    if (j.pos < j.cache.length) {
      const h = j.cache[j.pos];
      if (h.n === name && h.sig === sg) {
        j.pos++;
        SLICE_STAT.hits++;
        return copy(h.v) as R;
      }
      SLICE_STAT.diverged++;
      if (j.commit) {
        j.pos = Infinity;
        return direct(() => fn(...a));
      }
      throw DIVERGED;
    }
    if (j.commit) return direct(() => fn(...a));
    // まだ計算していない：内側の仕事として計算する（前のコマで途中まで進めた物があれば、その続き）
    if (!progressed) deadline = performance.now() + budget;
    else if (performance.now() > deadline) {
      aborted = true;
      throw ABORT;
    }
    const c: Job =
      j.child && j.child.name === name && j.child.sig === sg
        ? j.child
        : {
            run: () => fn(...a),
            cache: [],
            pos: 0,
            child: null,
            name,
            sig: sg,
          };
    j.child = c;
    const t0 = performance.now();
    const r = replay(c);
    const dt = performance.now() - t0;
    if (dt > (SLICE_STAT.slow[name] ?? 0)) SLICE_STAT.slow[name] = Math.round(dt);
    if (!r.done) {
      aborted = true;
      throw ABORT;
    }
    j.child = null;
    j.cache.push({ n: name, sig: sg, v: copy(r.v) });
    j.pos++;
    SLICE_STAT.units++;
    progressed = true;
    return r.v as R;
  };
}

/** 仕事を、覚えを使って最初から回し直す */
function replay(j: Job): { done: true; v: unknown } | { done: false } {
  j.pos = 0;
  stack.push(j);
  SLICE_STAT.replays++;
  try {
    const v = j.run();
    if (aborted) return { done: false };
    return { done: true, v };
  } catch (e) {
    if (e === ABORT) return { done: false };
    throw e;
  } finally {
    stack.pop();
  }
}

/** 小分けで進めている 1 日 */
export interface SlicedDay {
  /** 持ち時間（ms）だけ進める。'done'：写しの上で最後まで通った・'fail'：呼ばれ方がずれた／例外（一気に回す） */
  tick(ms: number): 'busy' | 'done' | 'fail';
  /** 本物の状態で回す（覚えた答えを同じ順番で返す）。tick が 'done' を返したあとに 1 回だけ */
  commit<T>(f: () => T): T;
  /** 使ったコマの数 */
  readonly ticks: number;
}

/**
 * 1 日を小分けで進める準備。make は、日の始めの状態の写しを毎回新しく作る関数（本物とは別の物にする）。
 * run(写し) は、写しの上で 1 日を回す関数（step）
 */
export function sliceDay<S>(make: () => S, run: (s: S) => unknown): SlicedDay {
  const top: Job = { run: () => run(make()), cache: [], pos: 0, child: null, name: 'day', sig: '' };
  let ticks = 0;
  let state: 'busy' | 'done' | 'fail' = 'busy';
  return {
    get ticks() {
      return ticks;
    },
    tick(ms: number) {
      if (state !== 'busy') return state;
      ticks++;
      budget = ms;
      deadline = performance.now() + ms;
      progressed = false;
      try {
        // いちばん内側の、途中で止まっている仕事から進める。終わったら答えを外側の覚えに足して、外側をやり直す
        for (;;) {
          const chain: Job[] = [top];
          while (chain[chain.length - 1].child) chain.push(chain[chain.length - 1].child!);
          const k = chain.length - 1;
          const j = chain[k];
          aborted = false;
          const r = replay(j);
          if (!r.done) return state;
          if (k === 0) return (state = 'done');
          const p = chain[k - 1];
          p.child = null;
          p.cache.push({ n: j.name, sig: j.sig, v: copy(r.v) });
          SLICE_STAT.units++;
          progressed = true;
          if (performance.now() > deadline) return state;
        }
      } catch {
        return (state = 'fail');
      } finally {
        deadline = Infinity;
        aborted = false;
      }
    },
    commit<T>(f: () => T): T {
      const j: Job = {
        run: f,
        cache: top.cache,
        pos: 0,
        child: null,
        name: 'commit',
        sig: '',
        commit: true,
      };
      stack.push(j);
      try {
        return f();
      } finally {
        stack.pop();
      }
    },
  };
}
