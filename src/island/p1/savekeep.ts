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
export const BROKEN_KEEP = 2;
export const brokenKey = (key: string, at: number) => `${key}.broken-${at}`;
/** 読む：読めたら状態、無ければ null・broken なし、読めなければ控えを残して null・broken に控えのキー */
export function loadKeep<T>(store: KeepStore, key: string, parse: (raw: string) => T | null, now: number): { state: T | null; broken: string | null } {
  const raw = store.getItem(key);
  if (!raw) return { state: null, broken: null };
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
