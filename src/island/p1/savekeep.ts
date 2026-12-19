/**
 * 読めないセーブの控え（束 Q：R7-03）。読めなかった文字を消さずに別のキーへ写してから、新しいゲームで始める。
 * 写さないと、起動の直後の save() が新しいゲームで上書きして、進み具合が戻せなくなる（版の不具合・差し戻しのとき）。
 * DOM なし（保存先は引数）。控えは新しい 2 つまで（保存先の容量をふさがない）
 */
export interface KeepStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  readonly length: number;
  key(i: number): string | null;
}
/** 保存を止める理由（uix/screens/savestop.ts の札）：新しい版のセーブ・別の画面で遊ばれた・問題が起きた */
export type SaveStopKind = 'newer' | 'other' | 'error';
export const BROKEN_KEEP = 2;
export const brokenKey = (key: string, at: number) => `${key}.broken-${at}`;
/**
 * 読む：読めたら状態、無ければ null・broken なし、読めなければ控えを残して null・broken に控えのキー。
 * newer を渡すと、版が自分より新しいセーブは読まず・写さず、newer にその版を入れて返す（呼ぶ側は上書きせずに止める。束 Q：R7-03）
 */
export function loadKeep<T>(store: KeepStore, key: string, parse: (raw: string) => T | null, now: number, newer?: (raw: string) => number | null): { state: T | null; broken: string | null; newer?: number } {
  const raw = store.getItem(key);
  if (!raw) return { state: null, broken: null };
  const nv = newer?.(raw) ?? null;
  if (nv != null) return { state: null, broken: null, newer: nv };
  let state: T | null = null;
  try {
    state = parse(raw);
  } catch {
    state = null;
  }
  if (state) return { state, broken: null };
  const bk = brokenKey(key, now);
  try {
    const old: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && k.startsWith(`${key}.broken-`)) old.push(k);
    }
    old.sort();
    while (old.length >= BROKEN_KEEP) store.removeItem(old.shift()!);
    store.setItem(bk, raw);
  } catch {
    // 写せなかった（容量）：それでも遊べるように新しく始める
    return { state: null, broken: null };
  }
  return { state: null, broken: bk };
}

/**
 * 2 つの画面（タブ・ホーム画面のアプリ）で同じセーブを開いたときの守り（束 Q：R7-07）。
 * 保存のたびに「書いた印」（画面ごとの名前と回の番号）を別のキーへ書く。書く前に印を見て、自分が最後に書いた印（開いたときは、そのときの印）と
 * 違えば、ほかの画面が新しく書いたので、書かない（呼ぶ側は保存を止めて知らせる）。DOM なし（保存先は引数）
 */
export const markKey = (key: string) => `${key}.mark`;
export function saveMark(store: Pick<KeepStore, 'getItem' | 'setItem'>, key: string, id: string) {
  const mk = markKey(key);
  let mine: string | null = null;
  try {
    mine = store.getItem(mk);
  } catch {
    // 保存先が使えない：印なしで続ける
  }
  let n = 0;
  return {
    /** ほかの画面が、自分のあとに書いたか */
    stale(): boolean {
      try {
        return store.getItem(mk) !== mine;
      } catch {
        return false;
      }
    },
    /** 書いたあとに呼ぶ：自分の印を書く */
    wrote() {
      mine = `${id}:${++n}`;
      try {
        store.setItem(mk, mine);
      } catch {
        // 書けなくても遊べる
      }
    },
  };
}
