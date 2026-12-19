/**
 * 自動プレイの計測を分けて回す道具（scripts/island/simshard.ts・.github/workflows/sim.yml）。
 * ふだんの `npm test` では、結果の書き出しと読み込みが中身を失わないかだけを見る。
 * - SIM_SHARD=i/n と SIM_OUT=ファイル があるとき：n 台のうち i 番目の分を回して書き出す
 * - SIM_MERGE=フォルダ があるとき：書き出した結果をまとめて docs/ISLAND_BALANCE.md を書き直す
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEEDS, tables, observations, writeDoc } from '../scripts/island/sim';
import { collect, decode, encode, loadShards, merge, saveShard } from '../scripts/island/simshard';
import { guideDocText, guidePlan, GUIDE_BEGIN, GUIDE_END, runJob, weakPlan, weakTables, writeWeakDoc, type WeakRun } from '../scripts/island/weak';

const SHARD = process.env.SIM_SHARD;
const MERGE = process.env.SIM_MERGE;
/**
 * 下手な人の自動プレイ（scripts/island/weak.ts）をまとめて回す：ブランチ名に weak が入っているとき（例：sim-run/qbal-weak）。
 * いつもの計測（3 方針）の代わりに weakPlan() を 16 台に分けて回し、結果を docs/ISLAND_BALANCE.md の末尾（island:weak の印のあいだ）に書く
 */
const WEAK = /weak/.test(process.env.REF_NAME ?? '') || !!process.env.SIM_WEAK_SHARD;

describe('計測を分けて回す道具', () => {
  it('書き出しと読み込みで Infinity・NaN・undefined・配列の穴を失わない', () => {
    const v = { a: Infinity, b: -Infinity, c: NaN, d: undefined, e: [1, undefined, null, Infinity], f: { g: 'x', h: [] as number[] }, i: null };
    const back = decode(JSON.parse(JSON.stringify(encode(v)))) as typeof v;
    expect(back.a).toBe(Infinity);
    expect(back.b).toBe(-Infinity);
    expect(back.c).toBeNaN();
    expect('d' in back).toBe(true);
    expect(back.d).toBeUndefined();
    expect(back.e.length).toBe(4);
    expect(back.e[1]).toBeUndefined();
    expect(1 in back.e).toBe(true);
    expect(back.e[2]).toBeNull();
    expect(back.e[3]).toBe(Infinity);
    expect(back.f).toEqual({ g: 'x', h: [] });
    expect(back.i).toBeNull();
  });

  it('物差しの表（R2-12）は、いつもの計測の後ろに書き、2 回目は同じ所を書き換える', () => {
    const run = (kind: string, seed: number, months: number | null): WeakRun => ({
      kind,
      seed,
      months: [
        { sector: 'c1', m: 1, money: -5, stagnant: true } as WeakRun['months'][number],
        { sector: 'c1', m: 2, money: 10, stagnant: false } as WeakRun['months'][number],
      ],
      towns: [{ id: 'c1', arrived: 0, months, first: 1, clearedDay: months != null ? 60 : null, left: null }],
      done: false,
      stop: '',
      days: 60,
      redMonths: 1,
      minMoney: -5,
      quit: 0,
      side: 0,
      bySrc: {},
      ms: 1,
    });
    const doc0 = 'head\n<!-- island:sim:begin -->\nX\n<!-- island:sim:end -->\ntail\n';
    const doc1 = guideDocText([run('guided', 1, 11), run('guided', 2, null)], doc0);
    expect(doc1.indexOf(GUIDE_BEGIN)).toBeGreaterThan(doc1.indexOf('island:sim:end'));
    expect(doc1.indexOf(GUIDE_BEGIN)).toBeLessThan(doc1.indexOf('tail'));
    expect(doc1).toContain('| 1/2 | 11（できず 1/2） | 11 |');
    const doc2 = guideDocText([run('guided', 1, 12)], doc1);
    expect(doc2.split(GUIDE_BEGIN).length).toBe(2);
    expect(doc2.split(GUIDE_END).length).toBe(2);
    expect(doc2).toContain('| 1/1 | 12 |');
    expect(guidePlan().filter((j) => j.kind === 'guided')).toHaveLength(9);
    expect(guidePlan().filter((j) => j.kind === 'normal-real')).toHaveLength(9);
  });

  it.runIf(!!SHARD && WEAK)(
    '下手な人の自動プレイ：分けた分を回して書き出す',
    () => {
      const [i, n] = SHARD!.split('/').map(Number);
      const jobs = weakPlan(process.env.REF_NAME ?? '').map((j, k) => ({ j, k })).filter((x) => x.k % n === i);
      const runs = jobs.map((x) => ({ k: x.k, r: runJob(x.j) }));
      writeFileSync(process.env.SIM_OUT ?? `sim-shard-${i}.json`, JSON.stringify(runs));
      console.log(`下手な人の自動プレイ ${i + 1}/${n}：${runs.length} 回・${(runs.reduce((a, x) => a + x.r.ms, 0) / 1000).toFixed(1)} 秒`);
      for (const x of runs) console.log(`${x.r.kind} seed ${x.r.seed}: ${x.r.stop}・${x.r.months.length} か月`);
      expect(runs.length).toBe(jobs.length);
    },
    10_800_000,
  );

  it.runIf(!!MERGE && WEAK)(
    '下手な人の自動プレイ：分けて回した結果をまとめて docs/ISLAND_BALANCE.md の末尾に書く',
    () => {
      const all = readdirSync(MERGE!)
        .filter((f) => f.endsWith('.json'))
        .flatMap((f) => JSON.parse(readFileSync(join(MERGE!, f), 'utf8')) as { k: number; r: WeakRun }[])
        .sort((a, b) => a.k - b.k);
      const runs = all.map((x) => x.r);
      const path = 'docs/ISLAND_BALANCE.md';
      writeWeakDoc(path, runs, existsSync(path) ? readFileSync(path, 'utf8') : null, writeFileSync);
      console.log(weakTables(runs));
      expect(runs.length).toBe(weakPlan(process.env.REF_NAME ?? '').length);
    },
    3_600_000,
  );

  it.runIf(!!SHARD && !WEAK)(
    '分けた分を回して書き出す',
    () => {
      const [i, n] = SHARD!.split('/').map(Number);
      const runs = collect(i, n);
      saveShard(process.env.SIM_OUT ?? `sim-shard-${i}.json`, runs);
      console.log(`分けた計測 ${i + 1}/${n}：${runs.length} 回・${(runs.reduce((a, x) => a + x.ms, 0) / 1000).toFixed(1)} 秒`);
      // 常設の物差し（R2-12）：案内に従う人と見習い明けの通常。sim-guide/<i>.json に書き、まとめで island:guide の表にする
      const guide = guidePlan().map((j, k) => ({ j, k })).filter((x) => x.k % n === i).map((x) => ({ k: x.k, r: runJob(x.j) }));
      mkdirSync('sim-guide', { recursive: true });
      writeFileSync(`sim-guide/${i}.json`, JSON.stringify(guide));
      console.log(`物差し ${i + 1}/${n}：${guide.length} 回・${(guide.reduce((a, x) => a + x.r.ms, 0) / 1000).toFixed(1)} 秒`);
      expect(runs.every((x) => x.k % n === i)).toBe(true);
    },
    10_800_000,
  );

  it.runIf(!!MERGE && !WEAK)(
    '分けて回した結果をまとめて docs/ISLAND_BALANCE.md に書く',
    () => {
      const rep = merge(loadShards(MERGE!));
      const path = 'docs/ISLAND_BALANCE.md';
      writeDoc(path, rep, existsSync(path) ? readFileSync(path, 'utf8') : null);
      // 常設の物差し（R2-12）：分けた台が sim-guide/<i>.json に書いた分
      const gdir = join(MERGE!, 'sim-guide');
      if (existsSync(gdir)) {
        const guide = readdirSync(gdir)
          .filter((f) => f.endsWith('.json'))
          .flatMap((f) => JSON.parse(readFileSync(join(gdir, f), 'utf8')) as { k: number; r: WeakRun }[])
          .sort((a, b) => a.k - b.k)
          .map((x) => x.r);
        writeFileSync(path, guideDocText(guide, readFileSync(path, 'utf8')));
        expect(guide.length).toBe(guidePlan().length);
      }
      console.log(tables(rep));
      console.log(observations(rep));
      expect(rep.runs.length).toBe(3 * SEEDS.length);
    },
    3_600_000,
  );
});
