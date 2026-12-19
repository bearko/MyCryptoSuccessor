/**
 * 束 Q（QA キット）：場面ごとのセーブ一式を作る道具（scripts/qa/saves.ts。docs/QA_KIT.md）。
 * ふだんの `npm test` では何もしない。出力先を渡したときだけ、自動プレイ（通常の方針・シード 1）を通しで 1 回回して書き出す：
 *
 *   QA_SAVES=<出力先のフォルダ> npx vitest run tests/qa-saves.test.ts
 *
 * - QA_SEED=<数>：シード（既定 1）／QA_POLICY=rta|normal|full：方針（既定 normal）
 * - QA_FIRST=1：最初の町だけ（道具の確かめ用。数秒。c1_* だけが取れる）
 * - QA_RAW=<ファイル>：通しで取っておいた写しの全部を書いておく（数十 MB）／QA_FROM=<ファイル>：それを読んで、自動プレイを回し直さずにセーブを選び直す
 * 書き出す物：<名前>.json（セーブ本体）・<名前>.ls.json（localStorage に入れる値の組）・index.json（一覧）。
 * 画面の確かめとスクリーンショットは、そのあと `node scripts/qa/saves-check.mjs --dir <出力先>` で。
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { collect, indexOf, select, type Collected, type PolicyId } from '../scripts/qa/saves';

const OUT = process.env.QA_SAVES;

describe('QA キット：場面ごとのセーブ一式', () => {
  it.runIf(!!OUT)(
    '自動プレイを通しで 1 回回して、節目ごとのセーブを書き出す',
    () => {
      const o = { policy: (process.env.QA_POLICY as PolicyId) || 'normal', seed: Number(process.env.QA_SEED) || 1, onlyFirst: !!process.env.QA_FIRST };
      const col: Collected = process.env.QA_FROM ? (JSON.parse(readFileSync(process.env.QA_FROM, 'utf8')) as Collected) : collect(o);
      if (process.env.QA_RAW && !process.env.QA_FROM) {
        mkdirSync(dirname(process.env.QA_RAW), { recursive: true });
        writeFileSync(process.env.QA_RAW, JSON.stringify(col));
      }
      const r = select(col, o);
      mkdirSync(OUT!, { recursive: true });
      for (const x of r.saves) {
        writeFileSync(join(OUT!, `${x.meta.name}.json`), x.json);
        writeFileSync(join(OUT!, `${x.meta.name}.ls.json`), JSON.stringify(x.ls));
      }
      writeFileSync(join(OUT!, 'index.json'), `${JSON.stringify(indexOf(r), null, 2)}\n`);
      for (const x of r.saves) console.log(`${x.meta.name}\t${x.meta.phaseName}\t${x.meta.town}（${x.meta.tier}）\t${x.meta.year ?? '-'} 年目 ${x.meta.month ?? '-'} 月 ${x.meta.day ?? '-'} 日\t資金 ${x.meta.money}\t受け箱 ${x.meta.inbox.total}\t${x.meta.size} B${x.meta.pending.length ? `\t出るもの：${x.meta.pending.join('・')}` : ''}`);
      for (const x of r.missing) console.log(`取れなかった：${x.name}（${x.why}）`);
      console.log(`通し ${r.days} 日・${(r.ms / 1000).toFixed(1)} 秒・${r.done ? '最後まで' : `途中で止まった（${r.stop}）`}`);
      // 取れたセーブは、どれも開いたとき静か
      for (const x of r.saves) expect(x.meta.pending, x.meta.name).toEqual([]);
      expect(r.saves.length).toBeGreaterThan(0);
    },
    3_600_000,
  );
});
