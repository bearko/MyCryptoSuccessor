// 束 Q（W2B）：会話の部品（docs/ISLAND_UIX.md「画面：会話」・docs/STORY.md）。
// 自動送り・とばす（大事な枚で止まる）・ログ・表情・npc・キーも 1 回目は全部出す・押している最中は待つ
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARRIVE_MS, AUTO_READ_MS, MINE_FACE, MINE_FRAMES, TALK_LOG_KEEP, autoGoes, autoWait, logOpen, mineFaceOf, mineFrame, skipTo, speakerOf, tapAct, type TalkLine } from '../src/island/uix/screens/talk';

const src = (f: string) => readFileSync(new URL(`../src/island/${f}`, import.meta.url), 'utf8');

describe('会話の部品', () => {
  it('キー（つぎへ）も、喋っている途中なら 1 回目は全部出す（R3-05）', () => {
    expect(tapAct({ typing: true, k: 0, n: 3, button: false })).toBe('skip');
    expect(src('uix/screens/talk.ts')).toContain('tapAct({ typing: bubble.typing,');
  });
  it('とばす：次の大事な枚（その枚だけのキー・囲む所・stop）か、最後の枚で止まる', () => {
    const p = (o: { stop?: boolean; focus?: string; button?: [string, () => void] } = {}) => ({ text: 'x', ...o });
    expect(skipTo([p(), p(), p(), p()], 0)).toBe(3);
    expect(skipTo([p(), p(), p({ stop: true }), p()], 0)).toBe(2);
    expect(skipTo([p(), p({ button: ['a', () => undefined] }), p()], 0)).toBe(1);
    expect(skipTo([p(), p({ focus: '.x' }), p(), p()], 1)).toBe(3);
  });
  it('自動送り：出しきって 0.9 秒＋字数 × 読む時間（設定の速さ）。最後の枚・キーのある枚では止まる', () => {
    expect(autoWait('[[工房]]が できた', 2)).toBe(900 + 6 * AUTO_READ_MS[2]);
    expect(autoWait('あ', 1)).toBeGreaterThan(autoWait('あ', 3));
    expect(autoGoes({}, 0, 3)).toBe(true);
    expect(autoGoes({}, 2, 3)).toBe(false);
    expect(autoGoes({ button: ['a', () => undefined] }, 0, 3)).toBe(false);
  });
  it('ログ：直前の会話を TALK_LOG_KEEP まで残す', () => {
    const log: TalkLine[][] = [];
    for (let i = 0; i < 5; i++) logOpen(log).push({ who: 'x', text: String(i) });
    expect(log.length).toBe(TALK_LOG_KEEP);
    expect(log.map((c) => c[0].text)).toEqual(['2', '3', '4']);
  });
  it('表情：指定が無ければ、最後の枚は笑顔・ほかは話す絵。絵は配っている（sync-assets）', () => {
    expect(mineFaceOf({}, false)).toBe('talk');
    expect(mineFaceOf({}, true)).toBe('smile');
    expect(mineFaceOf({ face: 'teary' }, true)).toBe('teary');
    const sync = readFileSync(new URL('../scripts/sync-assets.mjs', import.meta.url), 'utf8');
    for (const f of [...Object.values(MINE_FACE), ...Object.values(MINE_FRAMES)]) {
      expect(existsSync(new URL(`../vendor/mycryptoheroes/Image/Characters/${f}.png`, import.meta.url)) || !existsSync(new URL('../vendor/mycryptoheroes/Data', import.meta.url)), f).toBe(true);
      expect(sync.includes(f.replace('navi_ain_', '')), f).toBe(true);
    }
  });
  it('話す絵：喋っている途中は口が開け閉め・黙っているときは時々まばたき', () => {
    expect(mineFrame(true, 0)).toBe('talk');
    expect(mineFrame(true, 140)).toBe('mouth');
    expect(mineFrame(false, 1000)).toBe('talk');
    expect(mineFrame(false, 3150)).toBe('blink');
  });
  it('話す人：使者 → npc → ヒーロー → 案内役', () => {
    expect(speakerOf({ npc: { name: '役人', img: 12012 } })).toEqual({ kind: 'npc', name: '役人', img: 12012 });
    expect(speakerOf({ npc: { name: '役人', img: 1 }, crest: 'ruby' }).kind).toBe('crest');
    expect(speakerOf({ npc: { name: '役人', img: 1 }, who: 5 }).kind).toBe('npc');
  });
  it('開いて 0.3 秒は送らない・押している最中に開いたら離すまで見せない', () => {
    expect(ARRIVE_MS).toBe(300);
    const ts = src('uix/screens/talk.ts');
    expect(ts).toContain("m.classList.add('is-wait')");
    expect(src('uix/screens/talk.css')).toMatch(/\.uxc-talk\.is-wait \{\s*opacity: 0;\s*pointer-events: none;/);
  });
});

describe('題のカード・石板', () => {
  it('題のカード：1.5〜2.5 秒・押すと引く・done は 1 回だけ', async () => {
    const { TITLE_MS, titleCore, TABLET_SCALE } = await import('../src/island/uix/screens/story');
    expect(TITLE_MS).toBeGreaterThanOrEqual(1500);
    expect(TITLE_MS).toBeLessThanOrEqual(2500);
    expect(TABLET_SCALE).toBe(5);
    let outs = 0;
    let dones = 0;
    const c = titleCore({ out: () => outs++, done: () => dones++ });
    expect(c.at).toBe('in');
    expect(c.leave()).toBe(true);
    expect(c.leave()).toBe(false);
    c.end();
    c.end();
    expect([outs, dones, c.at]).toEqual([1, 1, 'done']);
  });
  it('石板を読んでいるあいだは、ゲームの時間も発掘の残り時間も止まる', () => {
    const main = src('p1/main.ts');
    expect(main).toContain("const tabletOpen = () => !!root.querySelector('.uxs-tab');");
    expect(main).toMatch(/const uiHold = \(\) => (titleUp \|\| )?tabletOpen\(\) \|\|/);
    expect(main).toMatch(/if \(s\.digRun && (!titleUp && )?!tabletOpen\(\)\) \{/);
  });
});
