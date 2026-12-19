/**
 * 束 Q（W1C）：重さの覚え（capture の覚え・店ごとの取り分の覚え）を入れても、ゲームの計算の結果は 1 文字も変わらない。
 * 4 つのセーブ（Common 3 か月目・Uncommon・Rare・Epic の町の途中。自動プレイ「100%」シード 3 から）を 3 か月（90 日）進め、
 * 毎日、上の帯の札・SCM の段の能力・お店の見込み・打ち手の見込みなど「覚えを使う所」を読んで並べた記録と、最後の状態を比べる。
 * 覚えを止めた回（毎回計算する）と、1 文字も違わないこと
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { AREA_MEMO, CAP_MEMO, allowedDirs, areaShares, areaSharesEach, deserializeP1, isVacant, newStorePull, goodsSales, serializeP1, sellWhatIf, shopEstimates, shopSplit, stageCaps, step, whatIf, type P1State } from '../src/island/p1/model';
import { chipOf } from '../src/island/p1/mine';
import { boardAuto, boardDue } from '../src/island/p1/board';
import { siteCandidates } from '../src/island/p1/trade';

const load = (name: string): P1State => deserializeP1(gunzipSync(readFileSync(new URL(`./fixtures/w1c/${name}.json.gz`, import.meta.url))).toString('utf8'))!;

function run(name: string, days: number, memo: boolean): string {
  CAP_MEMO.on = memo;
  AREA_MEMO.on = memo;
  try {
    const s = load(name);
    const log: unknown[] = [];
    for (let d = 0; d < days; d++) {
      s.monthPause = false;
      const r = step(s);
      if (boardDue(s)) boardAuto(s);
      // 同じ日に 2 回読む（2 回目は覚えから）
      log.push(chipOf(s), chipOf(s), stageCaps(s, true), shopEstimates(s), goodsSales(s), r.sales.length, s.money);
      if (d % 10 === 3) log.push(shopSplit(s), whatIf(s, 'sell'), whatIf(s, 'craft'));
      if (d % 30 === 7) log.push(sellWhatIf(s));
    }
    return `${JSON.stringify(log)}\n${serializeP1(s)}`;
  } finally {
    CAP_MEMO.on = true;
    AREA_MEMO.on = true;
  }
}

describe('束 Q（W1C）：覚えても結果が同じ', () => {
  for (const name of ['c1_m3', 'u1_mid', 'r1_mid', 'e1_mid'])
    it(`${name}：90 日進めた記録と状態が、覚えを止めた回と 1 文字も違わない`, () => {
      const on = run(name, 90, true);
      const off = run(name, 90, false);
      expect(on.length).toBeGreaterThan(1000);
      expect(on === off).toBe(true);
    });
});

describe('束 Q（W1C）R6-02：出店の候補地をまとめて計算しても同じ', () => {
  for (const name of ['r1_mid', 'e1_mid'])
    it(`${name}：areaSharesEach は areaShares(s, [x]) と 1 ビットも違わない（候補地・空き店舗の全部。10 日ぶん）`, () => {
      const s = load(name);
      for (let d = 0; d < 10; d++) {
        s.monthPause = false;
        step(s);
        const w = newStorePull(s);
        const xs = [...s.buildings.filter(isVacant).map((b) => ({ i: b.i, j: b.j, w }))];
        for (let j = 0; j < s.n; j++) for (let i = 0; i < s.n; i++) if (allowedDirs(s, 'general_store', i, j).length) xs.push({ i, j, w });
        expect(xs.length).toBeGreaterThan(0);
        const each = areaSharesEach(s, xs);
        AREA_MEMO.on = false;
        try {
          const one = xs.map((x) => { const sh = areaShares(s, [x]); return { me: sh.me, extra: sh.extra[0] }; });
          expect(each).toEqual(one);
          expect(each.every((x, k) => Object.is(x.me, one[k].me) && Object.is(x.extra, one[k].extra))).toBe(true);
        } finally {
          AREA_MEMO.on = true;
        }
        expect(siteCandidates(s, 12).length).toBeGreaterThan(0);
      }
    });
});
