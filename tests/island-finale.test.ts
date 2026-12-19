// 束 Q（W4D）：終章「Successor」とエンディングの決まり（finale.ts）・偉人の行（finalelines.ts）・場面の文（scenes-fin.ts）・
// 画面の芯（uix/screens/finale.ts の stampCore・deskCore）・判の音の高さ（uix/audio/finale.ts）・セーブ（版は上げない）
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { CREW, PARTS, SHORT_SKIP, autoPicks, ayumiRows, entrusters, f3Voice, finRecord, finaleBegin, finaleClear, finaleHand, finalePassed, finaleResumable, finaleResumeAt, heirTrophy, partsFrom, partsOf, quakeLevel, stampers, ymOf, LINE_MAX } from '../src/island/p1/finale';
import { HAND_LINES, finLine, flen, type FinScene } from '../src/island/p1/finalelines';
import { LESSON_IDS, loadLessons, lessonText, lessonTypeOf } from '../src/island/p1/lesson';
import { townIds } from '../src/island/p1/lessonms';
import { TALK_MAX, talkLen } from '../src/island/p1/mine';
import { deserializeP1, newP1, serializeP1, type P1State, type Staff } from '../src/island/p1/model';
import { ENDING, F3, F4, F6, FIN, f1Pages, f2Pages, f5Pages, f7Pages } from '../src/island/p1/scenes-fin';
import { addressOf, registerOf } from '../src/island/p1/summary';
import { baseId, lineOf, loadVoice } from '../src/island/p1/voice';
import { CHORD, stampNote } from '../src/island/uix/audio/finsfx';
import { deskCore, stampCore } from '../src/island/uix/screens/finale';

beforeAll(async () => {
  await Promise.all([loadLessons(), loadVoice()]);
});

/** 見習いだけの会社（newP1 のまま） */
function co(): P1State {
  const s = newP1(1);
  s.tut = 99;
  s.day = 900;
  return s;
}
function hire(s: P1State, hero: number, o: Partial<Staff> = {}) {
  s.staff.push({ ...structuredClone(s.staff[0]), hero, task: null, target: null, morale: 70, resting: false, heads: undefined, ...o } as Staff);
}
function teach(s: P1State, heroes: number[]) {
  s.lessons ??= { got: {}, met: {}, last: {}, fresh: [], n: 0 };
  heroes.forEach((h, i) => (s.lessons!.got[String(baseId(h) ?? h)] = { hero: h, day: 10 + i, month: 1, via: 'meet' }));
  s.lessons.n = Object.keys(s.lessons.got).length;
}
const greats = LESSON_IDS.filter((h) => h < 6000);
const vo = (hero: number, salt = 0) => {
  const { fp, to } = addressOf(hero);
  return { base: baseId(hero) ?? hero, reg: registerOf(hero), fp, to, approved: lineOf(hero, 'approved', salt) };
};
const sentences = (x: string) => x.split(/[。！？!?]+/).filter((p) => talkLen(p.replace(/[…、，——]/g, '')) > 5).length;

describe('場面の順・保存と再開・短い版', () => {
  it('F1〜F8 → E1〜E4。短い版は F2 と F6 を省く', () => {
    expect(PARTS).toEqual(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'e1', 'e2', 'e3', 'e4']);
    expect(SHORT_SKIP).toEqual(['f2', 'f6']);
    expect(partsOf(true)).toEqual(['f1', 'f3', 'f4', 'f5', 'f7', 'f8', 'e1', 'e2', 'e3', 'e4']);
    expect(partsFrom('e1', true)).toEqual(['e1', 'e2', 'e3', 'e4']);
    expect(partsFrom('f2', true)[0]).toBe('f3');
  });
  it('場面が終わるたびに次を覚え、開き直すと次の場面の頭から（F3 の途中なら F3 から）。前へは戻らない', () => {
    const s = co();
    expect(finaleResumable(s)).toBe(false);
    expect(finaleBegin(s)).toEqual([...PARTS]);
    expect(finaleResumeAt(s)).toBe('f1');
    finalePassed(s, 'f1');
    finalePassed(s, 'f2');
    expect(finaleResumeAt(s)).toBe('f3');
    // 読み直し（セーブを通す）
    const t = deserializeP1(serializeP1(s))!;
    expect(finaleResumeAt(t)).toBe('f3');
    expect(finaleBegin(t)[0]).toBe('f3');
    finalePassed(t, 'f1');
    expect(finaleResumeAt(t)).toBe('f3');
  });
  it('E4 が始まった時点でクリア（全部とばしても）。クリア後は短い版で見直し、続きからは出さない', () => {
    const s = co();
    finaleBegin(s);
    for (const p of PARTS.slice(0, 11)) finalePassed(s, p);
    expect(finaleClear(s)).toBe(true);
    expect(finaleClear(s)).toBe(false);
    expect(heirTrophy(s)).toBe(true);
    expect(finaleResumable(s)).toBe(false);
    expect(finaleBegin(s)).toEqual(partsOf(true));
    // 遊び手の物は何も失わない（お金・人・建物はそのまま）
    const t = co();
    const before = JSON.stringify({ m: t.money, st: t.staff, b: t.buildings });
    finaleBegin(t);
    finaleClear(t);
    expect(JSON.stringify({ m: t.money, st: t.staff, b: t.buildings })).toBe(before);
  });
  it('古いセーブ（finale の無いセーブ）を読める・版は上げない', () => {
    const s = co();
    const raw = JSON.parse(serializeP1(s));
    delete raw.finale;
    const t = deserializeP1(JSON.stringify(raw))!;
    expect(t).not.toBeNull();
    expect(t.finale).toBeUndefined();
    expect(t.v).toBe(s.v);
    expect(heirTrophy(t)).toBe(false);
  });
});

describe('話す人の選び方（会社にいない偉人の名前は出さない・足りなければ見習い）', () => {
  for (const n of [0, 1, 3, 10]) {
    it(`偉人 ${n} 人`, () => {
      const s = co();
      const hs = greats.slice(0, n);
      for (const h of hs) hire(s, h);
      const st = stampers(s);
      expect(st.list.length).toBe(Math.max(3, Math.min(5, n)));
      // 偉人は会社にいる人だけ・見習いで 3 人に
      for (const h of st.list) expect([...hs, ...CREW]).toContain(h);
      expect(st.list.filter((h) => !(CREW as readonly number[]).includes(h)).length).toBe(Math.min(5, n));
      expect(st.more).toBe(Math.max(0, n - 5));
      expect(entrusters(s)).toEqual(st.list.slice(0, 3));
    });
  }
  it('F3：置いた教えの主がいればその人。いない人・町の教えは、マインちゃんと都の長が交互に代わりに言う', () => {
    expect(f3Voice({ kind: 'hero', who: 5001, here: true }, 0)).toEqual({ kind: 'self', who: 5001 });
    expect(f3Voice({ kind: 'hero', who: 5001, here: false }, 0)).toEqual({ kind: 'mine' });
    expect(f3Voice({ kind: 'hero', who: 5001, here: false }, 1).kind).toBe('chief');
    expect(f3Voice({ kind: 'town', who: 12023, here: true }, 2)).toEqual({ kind: 'mine' });
    expect(f3Voice({ kind: 'crew', who: 10001, here: true }, 1)).toEqual({ kind: 'self', who: 10001 });
  });
  it('辞めた偉人の教えは「いない」になり、札にも名前を出さない（here=false）', () => {
    const s = co();
    hire(s, greats[0]);
    teach(s, [greats[0], greats[1]]);
    const hand = finaleHand(s);
    expect(hand.find((c) => c.who === greats[0])!.here).toBe(true);
    expect(hand.find((c) => c.who === greats[1])!.here).toBe(false);
  });
});

describe('手札の補い（教え 0・2・3・8 個）', () => {
  for (const n of [0, 2, 3, 8]) {
    it(`教え ${n} 個`, () => {
      const s = co();
      const hs = greats.slice(0, n);
      for (const h of hs) hire(s, h);
      teach(s, hs);
      const hand = finaleHand(s);
      expect(hand.length).toBe(Math.max(3, n));
      expect(hand.filter((c) => c.kind === 'crew').length).toBe(Math.max(0, 3 - n));
      const picks = autoPicks(hand);
      expect(picks.length).toBe(3);
      expect(new Set(picks).size).toBe(3);
    });
  }
  it('町の教え（石板のノウハウ）で先に補う', () => {
    const s = co();
    s.tablets = townIds().slice(0, 2);
    const hand = finaleHand(s);
    expect(hand.map((c) => c.kind)).toEqual(['town', 'town', 'crew']);
  });
  it('揺れは置いた枚数ぶんしずまる', () => {
    expect([0, 1, 2, 3].map(quakeLevel)).toEqual([3, 2, 1, 0]);
  });
});

describe('行の長さ（偉人の決まったセリフは 40 字・会話の 1 枚は 60 字・文は 2 つまで）', () => {
  it('手で書いた 30 人＋見習い 3 人：f3・f4・f5 がそろい、40 字まで（日本語）', () => {
    const ids = Object.keys(HAND_LINES).map(Number);
    expect(ids.filter((h) => h < 10000).length).toBe(30);
    for (const h of ids) {
      for (const sc of ['f3', 'f4', 'f5'] as FinScene[]) expect(HAND_LINES[h][sc], `${h} ${sc}`).toBeTruthy();
      for (const sc of ['open', 'f3', 'f4', 'f5'] as FinScene[]) {
        const x = HAND_LINES[h][sc]?.();
        if (!x) continue;
        expect(flen(x), `${h} ${sc} ${x}`).toBeLessThanOrEqual(LINE_MAX);
        expect(sentences(x), `${h} ${sc} ${x}`).toBeLessThanOrEqual(2);
      }
    }
  });
  it('型の行：教えのある 185 人の全部で 60 字・2 文まで（f3 は教えの名前を入れて）', () => {
    for (const h of LESSON_IDS) {
      const name = lessonText(h)?.name ?? '';
      for (const sc of ['open', 'f3', 'f4', 'f5'] as FinScene[]) {
        const x = finLine(vo(h, 3), sc, { name });
        expect(x.length, `${h} ${sc}`).toBeGreaterThan(0);
        expect(talkLen(x), `${h} ${sc} ${x}`).toBeLessThanOrEqual(TALK_MAX);
        expect(x, `${h} ${sc}`).not.toMatch(/\{(fp|to|name)\}/);
      }
    }
  });
  it('名前を隠しても誰か分かる：手で書いた 30 人の f4 は、互いにちがう', () => {
    const xs = Object.keys(HAND_LINES).map((h) => HAND_LINES[Number(h)].f4!());
    expect(new Set(xs).size).toBe(xs.length);
  });
  it('場面の文：1 枚 60 字・文は 2 つまで。マインちゃんが「社長」と呼ぶのは F7 の最後の 1 行だけ', () => {
    const ctx = { store: 'マイクリ商会', entrust: [5001, 5008, 4002].map((who) => ({ who, role: '偉人', text: finLine(vo(who), 'f5') })) };
    const all = [...f1Pages(ctx), ...f2Pages(), ...f5Pages(ctx), ...f7Pages(ctx)];
    for (const pg of all) {
      expect(talkLen(pg.text), pg.text).toBeLessThanOrEqual(TALK_MAX);
      expect(sentences(pg.text), pg.text).toBeLessThanOrEqual(2);
    }
    const mine = all.filter((pg) => pg.who == null && !pg.npc);
    const calls = mine.filter((pg) => pg.text.includes('社長'));
    expect(calls).toEqual([f7Pages(ctx)[2]]);
    expect(f7Pages(ctx)[2].text).toBe('行こう。——社長。');
    // 画面の中のマインちゃんの文も「社長」と呼ばない
    for (const x of [F3.mineGone(), F3.mineTown('タオックス'), F3.full(), F4.mine()]) expect(x).not.toContain('社長');
    for (const x of [F3.mineGone(), F3.chiefGone(), F3.chiefTown(), F4.open(), F4.mine(), F6.open(), F6.crew(), F6.done(), ...ENDING.after('タオックス')]) expect(talkLen(x), x).toBeLessThanOrEqual(TALK_MAX);
  });
  it('あゆみの見出し：fin・fin-end（ふだんは出さない）', () => {
    expect(FIN.map((x) => [x.id, x.chapter, !!x.dev])).toEqual([
      ['fin', 6, true],
      ['fin-end', 6, true],
    ]);
  });
  it('文に偉人の名前を決め打ちしない（会社にいない人を出さないため。名前は heroName から）', () => {
    const src = readFileSync('src/island/p1/scenes-fin.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const n of ['織田信長', '坂本龍馬', 'ナイチンゲール', 'ワシントン']) expect(src).not.toContain(n);
  });
});

describe('エンディングの数字', () => {
  it('あゆみ：制覇した町だけ・Common → Legendary の順・その町の暦の年月', () => {
    const s = co();
    s.sector = 'u1';
    s.tier = 'U';
    s.cleared = true;
    s.reports = Array.from({ length: 4 }, () => s.reports[0] ?? ({} as never)).filter(Boolean);
    s.land = { cur: 'u1', mine: ['c1', 'c2', 'u1'], recs: { c1: { id: 'c1', invest: 0, capital: 0, log: [], manager: 1001, snap: { cleared: true, reports: new Array(9).fill({}) } }, c2: { id: 'c2', invest: 0, capital: 0, log: [], snap: { cleared: false } } }, seed: 1 } as never;
    const rows = ayumiRows(s);
    expect(rows.map((r) => r.sector)).toEqual(['c1', 'u1']);
    expect(rows[0].months).toBe(9);
    expect(ymOf(9)).toEqual({ year: 1, month: 9 });
    expect(ymOf(14)).toEqual({ year: 2, month: 2 });
    const rec = finRecord(s, 'X');
    expect(rec.towns).toBe(2);
    expect(rec.heroes).toBe(0);
  });
});

describe('画面の芯（DOM なし）', () => {
  it('判：1 人 1.2 秒で自動・押すと次へ・連打しても最短の間ごとに 1 人ずつ', () => {
    const log: string[] = [];
    const c = stampCore(3, { stamp: (i) => log.push(`s${i}`), end: () => log.push('end') });
    expect(c.tap(0)).toBe(true);
    // 連打（100ms ごと 5 回）：最短の間（320ms）までは進まない
    for (let t = 100; t <= 300; t += 100) expect(c.tap(t)).toBe(false);
    expect(c.tap(400)).toBe(true);
    expect(c.tick(1000)).toBe(false);
    expect(c.tick(1600)).toBe(true);
    expect(c.tap(2000)).toBe(true);
    expect(c.tap(9999)).toBe(false);
    expect(log).toEqual(['s0', 's1', 's2', 'end']);
    const d = stampCore(4, { stamp: (i) => log.push(`d${i}`), end: () => log.push('dend') });
    d.all(0);
    expect(d.ended).toBe(true);
  });
  it('机：空いた枠へ置く・同じ札は 2 度置かない・もどせる・3 枚で埋まる', () => {
    const d = deskCore(3);
    expect(d.put('a')).toBe(0);
    expect(d.put('a')).toBe(-1);
    expect(d.put('b')).toBe(1);
    expect(d.take('a')).toBe(0);
    expect(d.put('c')).toBe(0);
    expect(d.put('d')).toBe(2);
    expect(d.full()).toBe(true);
    expect(d.put('e')).toBe(-1);
    expect(d.keys()).toEqual(['c', 'b', 'd']);
  });
  it('判の音：1 人ずつ高くなり、最後の和音は判のいちばん上より高い所で閉じる', () => {
    const ns = [0, 1, 2, 3, 4, 5].map(stampNote);
    for (let i = 1; i < ns.length; i++) expect(ns[i]).toBeGreaterThan(ns[i - 1]);
    expect(CHORD.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...CHORD)).toBeGreaterThan(stampNote(5));
  });
  it('偉人の名前の調べ：手で書いた 30 人は教えのある人（偉人）', () => {
    for (const h of Object.keys(HAND_LINES).map(Number).filter((x) => x < 10000)) expect(lessonTypeOf(h), String(h)).not.toBeNull();
  });
});
