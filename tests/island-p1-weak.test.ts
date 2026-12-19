/**
 * 下手な人の自動プレイ（scripts/island/weak.ts。束 Q・担当 R2）。
 * ふだんの `npm test` では、ごく短い通し（チュートリアルと、何もしない 3 か月）で道具が壊れていないかだけを見る。
 * 計測は環境変数で：
 *   SIM_WEAK=guided,idle,clumsy:nohire   回す遊び方（, 区切り。all で全部）
 *   SIM_WEAK_SEEDS=1,2                   シード（既定 1）
 *   SIM_WEAK_TOWNS=1                     回る町の数（既定 1＝タオックスだけ）
 *   SIM_WEAK_CAP=60                      1 つの町の打ち切り（か月。既定 60）
 *   SIM_WEAK_OUT=/tmp/weak               表（.md）と記録（.json）を書く先（無ければ画面だけ）
 *   SIM_WEAK_COPYCAP=1                   数字の案の確かめ：他社 1 社が真似できる商品を N 品までにして回す
 *   SIM_WEAK_NOCOPY=1                    仕組みの効きの確かめ：他社の追随（真似）を月の締めごとに取り消して回す
 *   SIM_WEAK_RALLY=1.15                  数字の案の確かめ：他社の反撃の倍率（MARKET.rally。この計測のあいだだけ。ゲームの数字は変えない）
 * 例：SIM_WEAK=guided SIM_WEAK_SEEDS=1,2 npx vitest run tests/island-p1-weak.test.ts --silent=false --reporter=verbose
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MARKET } from '../src/island/p1/data';
import { newP1 } from '../src/island/p1/model';
import { CLUMSY, monthLog, playTutorial, runKind, runWeak, weakTables, type WeakKind, type WeakRun } from '../scripts/island/weak';

const WEAK = process.env.SIM_WEAK;
export const ALL_KINDS: WeakKind[] = ['normal', 'normal-real', 'idle', 'idle-wake', 'guided', 'guided1', 'guided-strict', 'guided-nodig', 'guided-plus', 'guided1-plus', ...Object.keys(CLUMSY).map((k) => `clumsy:${k}` as WeakKind)];

describe('下手な人の自動プレイ', () => {
  it.runIf(!WEAK)('チュートリアルを案内のとおりに終えて、何もしない 3 か月を回せる', () => {
    const s = newP1(1);
    expect(playTutorial(s, () => undefined)).toBeNull();
    expect(s.tut).toBe(99);
    expect(s.reports.length).toBe(1);
    expect(s.staff.some((x) => x.task === 'buy')).toBe(true);
    const r = runWeak('idle', 1, { monthCap: 3 });
    expect(r.months.length).toBe(3);
    expect(r.months[0].moves[0]).toContain('tut:');
  });

  it.runIf(!!WEAK)(
    '選んだ遊び方を回して、表と月ごとの記録を出す',
    () => {
      const kinds = (WEAK === 'all' ? ALL_KINDS : (WEAK!.split(',').map((x) => x.trim()).filter(Boolean) as WeakKind[]));
      const seeds = (process.env.SIM_WEAK_SEEDS ?? '1').split(',').map(Number).filter((n) => n > 0);
      const towns = Number(process.env.SIM_WEAK_TOWNS ?? 1);
      const cap = Number(process.env.SIM_WEAK_CAP ?? 60);
      const runs: WeakRun[] = [];
      // 数字の案の確かめ（この計測のあいだだけ差し替えて、終わったら戻す）
      const rally0 = MARKET.rally;
      if (process.env.SIM_WEAK_RALLY) (MARKET as { rally: number }).rally = Number(process.env.SIM_WEAK_RALLY);
      try {
      for (const k of kinds)
        for (const seed of seeds) {
          const r = runKind(k, seed, { towns, monthCap: cap, noCopy: process.env.SIM_WEAK_NOCOPY === '1', ...(process.env.SIM_WEAK_COPYCAP ? { copyCap: Number(process.env.SIM_WEAK_COPYCAP) } : {}) });
          runs.push(r);
          console.log(`${k} seed ${seed}: ${r.stop}・${r.months.length} か月・${Math.round(r.ms)} ms`);
        }
      } finally {
        (MARKET as { rally: number }).rally = rally0;
      }
      const table = weakTables(runs);
      console.log(table);
      const dir = process.env.SIM_WEAK_OUT;
      if (dir) {
        mkdirSync(dir, { recursive: true });
        const tag = process.env.SIM_WEAK_TAG ?? 'weak';
        writeFileSync(`${dir}/${tag}.md`, `${table}\n\n${runs.map((r) => monthLog(r)).join('\n\n')}\n`);
        writeFileSync(`${dir}/${tag}.json`, JSON.stringify(runs));
      } else for (const r of runs) console.log(monthLog(r, 40));
      expect(runs.length).toBe(kinds.length * seeds.length);
    },
    10_800_000,
  );
});
