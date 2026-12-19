// 束 Q（W2D）：節目の祝い（4 段）と曲。段の表・音の引き直し・同じ音の 2 度鳴り・お祝いの札の覚え方・短い版・場面の曲の色・災害の曲。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHEER, CHEER_TIERS, CUT_SHORT_MS, RUN_MAX, RUN_MS, SAME_SE_MS, TIER_FEEL, cheerCard, cheerKey, cheerMark, cheerSe, cutShort, newRun, sameSeClash, type CheerKind } from '../src/island/p1/cheer';
import { BEAT_SONGS, DUCK, TALK_TONE_HZ, TONE_HZ, UX_SCENES, colorOf } from '../src/island/uix/audio/core';
import { legacyToUx } from '../src/island/uix/audio/legacy';
import { volFrom } from '../src/island/uix/audio/prefs';
import { SONGS, SONG_LEAD_TEXT, lineLen } from '../src/island/uix/audio/songs';
import { cleanPrefs } from '../src/island/uix/prefs';
import { deserializeP1, newP1, serializeP1 } from '../src/island/p1/model';
import { CUT_SHORT_MS as CUT_SHORT_VIEW, cutCore } from '../src/island/uix/screens/conquer';
import { disasterCore, dsShort } from '../src/island/uix/screens/disaster';

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('祝いの 4 段（p1/cheer.ts）', () => {
  it('段ごとの耳：大の場面は rankup、中は stamp／streak、特大は conquest、小は lamp', () => {
    for (const k of Object.keys(CHEER) as CheerKind[]) {
      const plan = cheerSe(k, 0, newRun());
      const tier = CHEER[k].tier;
      if (tier === 'big') expect(plan.map((p) => p.name), k).toEqual(['rankup']);
      if (tier === 'huge') expect(plan.map((p) => p.name), k).toEqual(['conquest']);
      if (tier === 'small') expect(plan.map((p) => p.name), k).toEqual(['lamp']);
      if (tier === 'mid') expect(['stamp', 'streak'], k).toContain(plan[0].name);
    }
    expect(TIER_FEEL.big.se).toEqual(['rankup', 'firework']);
    expect(TIER_FEEL.mid.se).toEqual(['stamp', 'streak']);
    expect(CHEER_TIERS).toEqual(['small', 'mid', 'big', 'huge']);
  });
  it('中の段：レベル・ブランド力は streak。ほかは stamp、続けて上がると streak の段が上がる（上限あり）。空くと stamp に戻る', () => {
    const r = newRun();
    expect(cheerSe('level', 0, r)[0]).toMatchObject({ name: 'streak', step: 0 });
    expect(cheerSe('brand', 100, r)[0]).toMatchObject({ name: 'streak', step: 1 });
    expect(cheerSe('skill', 200, r)[0]).toMatchObject({ name: 'streak', step: 2 });
    for (let i = 0; i < 12; i++) cheerSe('skill', 300 + i, r);
    expect(cheerSe('skill', 400, r)[0].step).toBe(RUN_MAX);
    expect(cheerSe('skill', 400 + RUN_MS + 1, r)[0]).toMatchObject({ name: 'stamp' });
  });
  it('大の段の札：1 回目だけ（採用は月ごと・エリア 1 位は町ごと・部門は部門ごと）。古いセーブ（seenCheer なし）でも落ちない', () => {
    const s: { seenCheer?: Record<string, number> } = {};
    expect(cheerCard(s, 'trophy')).toBe(true);
    cheerMark(s, 'trophy');
    expect(cheerCard(s, 'trophy')).toBe(false);
    expect(cheerKey('hire', { month: 3 })).toBe('hire@3');
    cheerMark(s, cheerKey('hire', { month: 3 }));
    expect(cheerCard(s, cheerKey('hire', { month: 3 }))).toBe(false);
    expect(cheerCard(s, cheerKey('hire', { month: 4 }))).toBe(true);
    expect(cheerKey('areaTop', { sector: 'c2' })).toBe('top@c2');
    expect(cheerKey('dept', { id: 'sales' })).toBe('dept@sales');
    const old = JSON.parse(JSON.stringify({ v: 28, kind: 'p1' })) as { seenCheer?: Record<string, number> };
    expect(cheerCard(old, 'firstSale')).toBe(true);
  });
  it('同じ音が 0.6 秒以内に 2 回鳴らない（場面の音の並び・前に 2 度鳴りだった所）', () => {
    for (const k of Object.keys(CHEER) as CheerKind[]) expect(sameSeClash(cheerSe(k, 0, newRun())), k).toBe(0);
    expect(sameSeClash([{ name: 'rankup', at: 0 }, { name: 'rankup', at: 500 }])).toBe(1);
    expect(SAME_SE_MS).toBe(600);
    const main = src('src/island/p1/main.ts');
    // 制覇でない発表：rankup（mining）と 500ms 後の rankup（win）の 2 度鳴りを外した
    expect(main).not.toMatch(/setTimeout\(\(\) => sfx\.play\(conquered \? 'clear' : 'win'\), 500\)/);
    // めずらしい出土：treasure（90ms）と levelup（420ms）の 2 度鳴りを外した
    const dig = src('src/island/p1/digui.ts');
    expect(dig).not.toMatch(/sfx\?\.\('levelup'\), 420/);
  });
  it('今の音の付け替え：出土は deposit＋clink、win の小さい呼び出しは stamp、大きい呼び出しは rankup', () => {
    const tr = legacyToUx('treasure');
    expect(tr.name).toBe('deposit');
    expect(tr.then?.name).toBe('clink');
    expect(legacyToUx('win', 0.6).name).toBe('stamp');
    expect(legacyToUx('win', 0.7).name).toBe('stamp');
    expect(legacyToUx('win').name).toBe('rankup');
    expect(legacyToUx('levelup').name).toBe('stamp');
    expect(legacyToUx('mission').name).toBe('rankup');
  });
  it('設計書の表とコードの表が合っている（docs/ISLAND_FX.md・docs/ISLAND_UIX_SOUND.md）', () => {
    const fx = src('docs/ISLAND_FX.md');
    const snd = src('docs/ISLAND_UIX_SOUND.md');
    for (const doc of [fx, snd]) {
      expect(doc).toContain('祝いの 4 段');
      for (const k of Object.keys(CHEER)) expect(doc, k).toContain(`\`${k}\``);
      expect(doc).toMatch(/大\s*\|[^\n]*`rankup`/);
      expect(doc).toMatch(/中\s*\|[^\n]*`stamp`[^\n]*`streak`/);
    }
  });
});

describe('短い版（R5-08）', () => {
  it('3 つ目の町から・設定の「短く」は 1 回目から', () => {
    expect(cutShort(1, 'normal')).toBe(false);
    expect(cutShort(2, 'normal')).toBe(false);
    expect(cutShort(3, 'normal')).toBe(true);
    expect(cutShort(1, 'short')).toBe(true);
    expect(CUT_SHORT_VIEW).toBe(CUT_SHORT_MS);
    expect(cleanPrefs({}).cut).toBe('normal');
    expect(cleanPrefs({ cut: 'short' }).cut).toBe('short');
    expect(cleanPrefs({ cut: 'x' }).cut).toBe('normal');
  });
  it('短い版の制覇は、判定の待ちなしでカットインから', () => {
    const seen: string[] = [];
    const ev = { pre: () => seen.push('pre'), cut: () => seen.push('cut'), card: () => seen.push('card') };
    cutCore('conquest', ev, true).start();
    expect(seen).toEqual(['cut']);
    seen.length = 0;
    cutCore('conquest', ev).start();
    expect(seen).toEqual(['pre']);
  });
});

describe('災害の短い版（R5-08）', () => {
  it('2 回目からの災害（設定の「短く」は 1 回目から）は ③ 通知から。とばす・押して進むは今のまま', () => {
    expect(dsShort(1, 'normal')).toBe(false);
    expect(dsShort(2, 'normal')).toBe(true);
    expect(dsShort(1, 'short')).toBe(true);
    const seen: string[] = [];
    const ev = { storm: () => seen.push('storm'), damage: () => seen.push('damage'), notice: () => seen.push('notice'), sign: () => seen.push('sign'), grant: () => seen.push('grant'), finish: () => seen.push('finish') };
    const c = disasterCore(ev, () => true, true);
    c.start();
    c.tap();
    expect(seen).toEqual(['notice', 'sign']);
    seen.length = 0;
    disasterCore(ev, () => true).start();
    expect(seen).toEqual(['storm']);
    // 物語の束の行（言い伝え・見習い・役人）は、短い版でも消さない
    const ds = src('src/island/uix/screens/disaster.ts');
    expect(ds).toContain("const sceneOff = uxScene('disaster');");
    expect(ds.match(/v\.voice\?\.storm/g)!.length).toBeGreaterThanOrEqual(2);
    expect(ds.match(/v\.voice\?\.damage/g)!.length).toBeGreaterThanOrEqual(2);
  });
});

describe('場面の曲（R5-14）', () => {
  it('会話は 2 層・低域 2.5kHz、炎上・赤字は 2 層、数え上げは曲を下げる', () => {
    expect(colorOf('talk', false)).toEqual({ cap: 2, tone: TALK_TONE_HZ, duck: 1 });
    expect(colorOf('tense', false)).toEqual({ cap: 2, tone: TONE_HZ, duck: 1 });
    expect(colorOf(null, true)).toEqual({ cap: 5, tone: TONE_HZ, duck: DUCK });
    expect(colorOf(null, false)).toEqual({ cap: 5, tone: TONE_HZ, duck: 1 });
  });
  it('災害の曲：8 小節・分散和音なし・短調の和音で始まり、場面 disaster がある', () => {
    const d = SONGS.disaster;
    expect(d.bars).toBe(8);
    expect(d.layers).not.toContain('arp');
    expect(d.chords[0]).toBe('Am');
    for (const l of SONG_LEAD_TEXT.disaster) expect(lineLen(l)).toBe(16);
    expect(UX_SCENES).toContain('disaster');
    expect(BEAT_SONGS).toEqual(['dig', 'report']);
  });
  it('環境音の音量：古い設定（項目なし）では項目を作らない', () => {
    expect(volFrom({})).not.toHaveProperty('amb');
    expect(volFrom({ uxAmb: 0 }).amb).toBe(0);
  });
});

describe('セーブ（版は上げない）', () => {
  it('seenCheer の無い古いセーブを読める・覚えた回数は保存して読み直せる', () => {
    const s = newP1(7);
    const old = JSON.parse(serializeP1(s)) as Record<string, unknown>;
    delete old.seenCheer;
    const back = deserializeP1(JSON.stringify(old))!;
    expect(back).not.toBeNull();
    expect(back.seenCheer).toBeUndefined();
    expect(cheerCard(back, 'trophy')).toBe(true);
    cheerMark(back, 'trophy');
    const again = deserializeP1(serializeP1(back))!;
    expect(again.seenCheer).toEqual({ trophy: 1 });
    expect(cheerCard(again, 'trophy')).toBe(false);
  });
});

describe('大きな札を出す時（まとめ役の直し）', () => {
  it('進出のひと続き（災害の演出 → 章の場面 → 到着の案内）と、開いている画面が終わるまで待つ。待ちきれずに出さない', () => {
    // 前は 15 秒待つと出していたので、災害の演出の上に「新しい部門」の札が重なり、押すと裏で画面が開いて、章の場面が出なくなっていた
    const fx = readFileSync(new URL('../src/island/p1/cheerfx.ts', import.meta.url), 'utf8');
    expect(fx).not.toMatch(/H\.free\(\) \|\| tries/);
    expect(fx).toMatch(/if \(H\.free\(\)\) fn\(\);\s*\n\s*else if \(tries < FREE_TRIES\)/);
    const main = readFileSync(new URL('../src/island/p1/main.ts', import.meta.url), 'utf8');
    expect(main).toMatch(/free: \(\) => !arriveBusy && !storyPlaying && !storyCard && !talkQ\.length && !moving && !placing && !menu && !pop && !sheetOpen\(\)/);
    // 読み直したあとの災害の出し直しでも、章の終わりと次の章の題のカードを抜かさない
    expect(main).toMatch(/arriveBusy = true;\s*\n\s*playDisaster\(/);
  });
});
