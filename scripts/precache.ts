/**
 * 束 Q・W2G：サービスワーカーが保存する物の分け方（vite.config.ts の pwa() が使う。tests/island-w2g-sw.test.ts が確かめる）。
 */
/** 束 Q・W2G：install で保存する物（起動に要る物・地図の地面と道・書体（分かれた 125 個・約 0.8MB。どの画面でも同じ字で出るように））。入口の HTML が読む束（入口・先に取りにいく JS と CSS）はビルドの HTML から足す */
export const CORE = [/^manifest\.webmanifest$/, /^icons\//, /^island\/(tiles|story)\//, /^assets\/[^/]+\.woff2$/];

/** 入口の HTML（dist/index.html）が読む束：入口の script・modulepreload・preload の CSS */
export function htmlBundles(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<(?:script|link)[^>]+(?:src|href)="\.?\/?(assets\/[^"]+\.(?:js|css))"/g)) out.add(m[1]);
  return [...out];
}

/**
 * 束 Q・W2G（R6-08・R7-10）：事前に保存する物を 2 つに分ける。
 * core：install で保存（起動の束・CSS・地図の地面と道・題字・アイコン。ページがもう読んだ物は HTTP のキャッシュから写すので、通信はほとんど無い）。
 * later：遊び始めてから、ページが手の空いたときに少しずつ（[名前, バイト] の小さい順。大きなアトラスは最後）。
 */
export function splitPrecache(files: { f: string; size: number }[], html: string): { core: string[]; later: [string, number][] } {
  const start = new Set(htmlBundles(html));
  const core = files.filter((x) => start.has(x.f) || CORE.some((re) => re.test(x.f))).map((x) => x.f);
  const inCore = new Set(core);
  // index.html は './'（ページを開く道）で保存する
  const later = files.filter((x) => !inCore.has(x.f) && x.f !== 'index.html').sort((a, b) => a.size - b.size || (a.f < b.f ? -1 : 1)).map((x): [string, number] => [x.f, x.size]);
  return { core: ['./', ...core.filter((f) => f !== 'index.html')], later };
}
