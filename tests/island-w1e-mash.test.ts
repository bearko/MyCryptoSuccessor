// 束 Q・W1E（所見 R5-19）：連打は、押した回数だけ進む
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paperCore } from '../src/island/uix/screens/report';

describe('月次報告の「つぎへ」の連打', () => {
  it('紙を送っている途中に押したら、その送りを終えて次のページへ（6 回押して 6 ページ進む）', () => {
    const log: string[] = [];
    let c: ReturnType<typeof paperCore>;
    c = paperCore(8, { render: (k, _d, feed) => log.push(`${k}:${feed}`), close: () => log.push('close'), finish: () => c.fed() });
    c.show(0);
    for (let i = 0; i < 6; i++) c.go(1);
    expect(c.page).toBe(6);
    expect(c.busy).toBe(true);
    expect(log.filter((x) => x !== 'close')).toHaveLength(7);
  });
  it('送りを終えられないとき（finish なし）は、いままでどおり押しを捨てる', () => {
    const c = paperCore(3, { render: () => undefined, close: () => undefined });
    c.show(0);
    c.go(1);
    c.go(1);
    expect(c.page).toBe(1);
  });
});

describe('設備投資の「買う」の連打', () => {
  const src = readFileSync(new URL('../src/island/uix/screens/invest.ts', import.meta.url), 'utf8');
  it('「導入済」を打っている途中でも次の「買う」を受ける（資金と段の判定は本体がする）', () => {
    const buy = src.slice(src.indexOf('function buy()'), src.indexOf('view.sync ='));
    expect(buy).not.toMatch(/if \(stamping\.has\(tag\)\) return/);
    expect(buy).toContain('K.invest(s, bld.uid, cur.it.id)');
    expect(src).toContain('new Map<string, number>()');
  });
});
