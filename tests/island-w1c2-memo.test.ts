/**
 * 束 Q（W1C2）R6-03：画面を組むあいだの覚え（slice.ts の memoScope）を使っても、打ち手の見込みの答えは同じ。
 * サプライチェーン・予算と部門の画面が呼ぶ順に、同じ状態で何度も呼び、覚えの有り無しで 1 文字も違わないこと。
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { deserializeP1, sellWhatIf, stageCaps, whatIf, type P1State } from '../src/island/p1/model';
import { bestSell, sellMoves } from '../src/island/p1/moves';
import { planAll, planMoves } from '../src/island/p1/planmoves';
import { SLICE_STAT, memoScope } from '../src/island/p1/slice';

const load = (name: string): P1State => deserializeP1(gunzipSync(readFileSync(new URL(`./fixtures/w1c/${name}.json.gz`, import.meta.url))).toString('utf8'))!;
const reads = (s: P1State) => {
  const out: unknown[] = [];
  for (let k = 0; k < 2; k++) {
    out.push(stageCaps(s), stageCaps(s, true, true), bestSell(s), sellMoves(s), sellWhatIf(s));
    for (const st of ['buy', 'craft', 'haul', 'sell'] as const) out.push(whatIf(s, st));
    out.push(planMoves(s), planAll(s));
  }
  return JSON.stringify(out);
};

describe('束 Q（W1C2）：画面を組むあいだの覚え', () => {
  for (const name of ['u1_mid', 'e1_mid'])
    it(`${name}：覚えの有り無しで、見込みが同じ（覚えが効いている）`, () => {
      const s = load(name);
      const off = reads(s);
      const h0 = SLICE_STAT.memoHits;
      const on = memoScope(() => reads(s));
      expect(on).toBe(off);
      expect(SLICE_STAT.memoHits).toBeGreaterThan(h0);
      // 覚えた答えを受け取った側が書き換えても、次の答えは変わらない
      memoScope(() => {
        const a = sellMoves(s);
        a.length = 0;
        expect(sellMoves(s).length).toBeGreaterThan(0);
      });
    }, 300000);
});
