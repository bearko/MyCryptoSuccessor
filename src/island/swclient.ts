/**
 * 束 Q・W2G（R6-08・R7-10）：オフラインで遊べるようにする（サービスワーカー。dist/sw.js は vite.config.ts の pwa() が作る）。
 * - 登録は遊び始めてから（本体が［はじめる］［つづきから］で `mcs:play` を出したあと、手が空いたとき。題の画面のまま 1 分たっても登録する）。
 *   起動のあいだに、裏で大きな保存が帯域と CPU を取り合わないように。
 * - 登録したら、ページがもう読んだ物（町の建物・書体など。サービスワーカーが動く前に読んだので、まだ保存されていない）を知らせる（'seen'）。
 *   1 回の訪問で、通信の無い所でも地図が出るように。
 * - そのあとは手の空いたときに、残り（スキルツリー・発掘ほかの絵・あとから読む束・アトラス）を少しずつ保存してもらう（'more'。1 回 約 300KB）。
 *   隠れているあいだ・データを節約する設定のあいだは休む。
 */
const BUDGET = 300_000;
const GAP_MS = 1500;
const REPLY_MS = 30_000;

type Idle = (fn: () => void, o?: { timeout: number }) => number;
const idle = (fn: () => void, timeout = 4000) => {
  const ric = (window as unknown as { requestIdleCallback?: Idle }).requestIdleCallback;
  if (ric) ric(fn, { timeout });
  else setTimeout(fn, 200);
};
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** 見えるまで待つ */
const visible = () =>
  document.hidden
    ? new Promise<void>((r) => {
        const on = () => {
          if (document.hidden) return;
          document.removeEventListener('visibilitychange', on);
          r();
        };
        document.addEventListener('visibilitychange', on);
      })
    : Promise.resolve();
const saveData = () => !!(navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData;

/** ページが読んだ同じ所のファイル（sent より後ろ） */
function loaded(from: number): { urls: string[]; n: number } {
  const all = performance.getEntriesByType('resource').map((e) => e.name);
  const urls = all.slice(from).filter((u) => u.startsWith(location.origin) && !/\/sw\.js(\?|$)/.test(u));
  return { urls, n: all.length };
}

async function run() {
  const reg = await navigator.serviceWorker.register('./sw.js').catch(() => null);
  if (!reg) return;
  const ready = await navigator.serviceWorker.ready;
  const sw = () => navigator.serviceWorker.controller ?? ready.active;
  let sent = 0;
  const tellSeen = () => {
    const x = loaded(sent);
    sent = x.n;
    if (x.urls.length) sw()?.postMessage({ type: 'seen', urls: x.urls });
  };
  tellSeen();
  if (saveData()) return;
  let reply: ((left: number) => void) | null = null;
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
    if (e.data?.type === 'more' && reply) reply(Number(e.data.left) || 0);
  });
  navigator.serviceWorker.startMessages?.();
  for (let k = 0; k < 400; k++) {
    await sleep(GAP_MS);
    await visible();
    await new Promise<void>((r) => idle(r));
    tellSeen();
    const left = await new Promise<number>((r) => {
      reply = r;
      setTimeout(() => r(-1), REPLY_MS);
      sw()?.postMessage({ type: 'more', budget: BUDGET });
    });
    reply = null;
    if (left === 0) {
      // 残りが無くなった：最後にもう 1 回、遊んでいるあいだに読んだ物を知らせて終わる
      tellSeen();
      return;
    }
  }
}

/** 入口（src/island/main.ts）が起動で呼ぶ */
export function startSw() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  // 読んだ物の記録が 250 件で止まらないように（町の絵・書体で 250 件をこえることがある）
  performance.setResourceTimingBufferSize?.(2000);
  let on = false;
  const go = () => {
    if (on) return;
    on = true;
    idle(() => void run().catch(() => undefined), 3000);
  };
  addEventListener('mcs:play', () => setTimeout(go, 2000), { once: true });
  setTimeout(go, 60_000);
}
