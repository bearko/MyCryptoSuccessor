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

describe('束 Q・W1E（R5-13・R5-10）：音の大きさと送る音', () => {
  const sfx = readFileSync(new URL('../src/island/uix/audio/sfx.ts', import.meta.url), 'utf8');
  it('「足りない」の音は「買った」「決定」より前に出ない（三角波 0.09・0.08）。案内役の声は 0.09', () => {
    const deny = sfx.slice(sfx.indexOf('  deny(): void'), sfx.indexOf('  /** 決定 */'));
    expect(deny).toContain("vol: 0.09 * v, wave: 'tri'");
    expect(deny).toContain("vol: 0.08 * v, wave: 'tri'");
    expect(sfx).toContain("{ wave: 'tri', deg: 2, oct: 5, len: 0.04, vol: 0.09 }");
  });
  it('会話・吹き出しを送る音は「つぎへ」と同じ 3 段', () => {
    for (const f of ['screens/talk.ts', 'parts.ts']) {
      const src = readFileSync(new URL(`../src/island/uix/${f}`, import.meta.url), 'utf8');
      expect(src).not.toMatch(/uxSfx\('page'\)/);
    }
  });
});

describe('束 Q・W1E（R5-20）：売れたら、お店から資金へ金貨が飛ぶ', () => {
  const src = (f: string) => readFileSync(new URL(`../src/island/${f}`, import.meta.url), 'utf8');
  it('4 枚・0.4 秒以内（最後の 1 枚は 3×0.045 秒おくれて出る）・0.9 秒に 1 回まで・動きを減らすときは飛ばさない', async () => {
    const { COINS_IN_LIFE, COINS_IN_GAP_MS } = await import('../src/island/uix/legacy');
    expect(3 * 0.045 + COINS_IN_LIFE).toBeLessThanOrEqual(0.4);
    expect(COINS_IN_GAP_MS).toBe(900);
    const lg = src('uix/legacy.ts');
    expect(lg).toMatch(/if \(now - coinsInAt < COINS_IN_GAP_MS \|\| isCalm\(\)\) return;/);
    expect(lg).toContain('coinsFly(from, { x: r.left + r.width * 0.75, y: r.top + r.height / 2 }, 4, undefined, COINS_IN_LIFE)');
    expect(src('p1/main.ts')).toContain('ux.coinsIn?.({ x: sx, y: sy - 20 })');
  });
});

describe('束 Q・W1E（R3-14）：画面の「▶ N 月へ」は、画面を閉じて月を始める', () => {
  it('nextMini は nextMonth のあと、吹き出しと画面を閉じる', () => {
    const m = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
    const def = m.slice(m.indexOf('const nextMini = btn('), m.indexOf("'isl-next-mini',"));
    expect(def).toMatch(/nextMonth\(\);\s+closePop\(\);\s+closeMenu\(\);/);
  });
});
