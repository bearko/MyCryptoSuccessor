/**
 * 束 Q（W3H）B：推奨を選び続ける人が、払った直後に資金がひと月の費用を切らない・資金がマイナスの日を出さない（種 3 つ・12 か月。約 35 秒なので tests/heavy.txt）
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deserializeP1, nextDonateCost, step, type P1State } from '../src/island/p1/model';
import { cardInbox, chooseCard, shownRec } from '../src/island/p1/card';
import { monthFixed } from '../src/island/p1/safepay';

const r1mid = (): P1State => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/save-w2c-r1mid.json', import.meta.url), 'utf8')) as Record<string, string>;
  return deserializeP1(raw['mycryptoisland.p1.v2'])!;
};
/**
 * 出たカードを、その日に推奨で答える（推奨が無ければ最後の選択肢。scripts/island/weak.ts の answerCards と同じ形）。
 * お金を払った推奨のうち、払ったあとの資金がひと月の費用を切った数を返す
 */
function answerRec(s: P1State): number {
  let thin = 0;
  for (const c of [...cardInbox(s)]) {
    // 画面と同じ推奨（受け箱で待つあいだに資金が減ったら付け直す：shownRec）
    let k = shownRec(s, c);
    if (k < 0) k = c.choices.length - 1;
    const ch = c.choices[k];
    const fixed = monthFixed(s);
    const r = chooseCard(s, c.id, k);
    if (r.ok && ch.cost > 0 && s.money < fixed) thin++;
    if (!r.ok) chooseCard(s, c.id, c.choices.length - 1);
  }
  return thin;
}

describe('B：推奨を選び続ける', () => {
  it.each([1, 2, 3])('種 %i：推奨を選び続けて 12 か月、払った直後に資金がひと月の費用を切らない・資金がマイナスの日が無い', (seed) => {
    const s = r1mid();
    s.seed = seed;
    let neg = 0;
    let thin = 0;
    let months = 0;
    for (let k = 0; k < 30 * 12 + 5 && months < 12; k++) {
      const d = step(s);
      // 手元の薄い人（着いたばかりの町）：資金を「次の寄付の額＋ひと月の費用の半分」までに抑える（売上は月の締めに入るので、寄付すると締めまでの費用が足りない）
      s.money = Math.min(s.money, nextDonateCost(s) + monthFixed(s) * 0.5);
      thin += answerRec(s);
      if (s.money < 0) neg++;
      if (d.report) months++;
    }
    expect(months).toBe(12);
    expect(thin).toBe(0);
    expect(neg).toBe(0);
  });
});
