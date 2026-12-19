/**
 * 束 Q（QA キット）：確かめ用の道具（src/island/p1/qa.ts の settle・pending・storageOf）と、main.ts の islandDebug のつなぎ（docs/QA_KIT.md）。
 * ゲームの動きを変えていないこと：settle が書き換えるのは「見た」の印だけ（資金・建物・人・在庫・日付はそのまま）。
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error 型の無い .mjs（scripts/qa）
import { LANG_KEY, SAVE_KEY as LIB_SAVE_KEY, parseArgs, readSave } from '../scripts/qa/lib.mjs';
import { runOnce } from '../scripts/island/sim';
import { collect, select } from '../scripts/qa/saves';
import { needsIntro } from '../src/island/p1/mine';
import { deserializeP1, newP1, serializeP1, step, type P1State } from '../src/island/p1/model';
import { GUIDE_KEY, SAVE_KEY, pending, settle, settledCopy, storageOf, trophyBookOf } from '../src/island/p1/qa';
import { TROPHY_KEY } from '../src/island/p1/trophy';
import { TUT_DONE, TUT_VERSION } from '../src/island/p1/tut';

/** 最短の方針で最初の町を制覇するまで回し、月の締めごとの写しを取る（2 秒ほど） */
function firstTown(): string[] {
  const out: string[] = [];
  runOnce('rta', 1, { onlyFirst: true, onMonth: (s) => void out.push(serializeP1(s)) });
  return out;
}
/** 「見た」の印のほか（ゲームの数字）が変わっていないかを見るための形 */
const body = (s: P1State) => {
  const { flags: _f, tut: _t, tutV: _v, cards, pol, lessons, resets, diplo, ...rest } = JSON.parse(serializeP1(s)) as Record<string, unknown> & { cards?: { inbox: { seen?: boolean; duo?: { told?: boolean } }[]; auto: unknown[] }; pol?: { news?: unknown; told?: unknown }; lessons?: { fresh: unknown[] }; resets?: { seen?: boolean }[]; diplo?: { lands: { told?: boolean }[] } };
  // 印だけを外した残り（カードの中身・方針・教え・災害の記録は、印の欄だけ外して比べる）
  const cardsBare = cards ? { ...cards, auto: [], inbox: cards.inbox.map((c) => ({ ...c, seen: undefined, duo: c.duo ? { ...c.duo, told: undefined } : undefined })) } : undefined;
  const polBare = pol ? { ...pol, news: undefined, told: undefined } : undefined;
  return JSON.stringify({ ...rest, cards: cardsBare, pol: polBare, lessons: lessons ? { ...lessons, fresh: [] } : undefined, resets: resets?.map((r) => ({ ...r, seen: undefined })), diplo: diplo ? { ...diplo, lands: diplo.lands.map((l) => ({ ...l, told: undefined })) } : undefined });
};

/** 通常の方針で最初の町だけ回した写し（セーブを作る道具と同じ道） */
const col = collect({ policy: 'normal', seed: 1, onlyFirst: true });

describe('QA キット：settle（ふつうに遊んできた人の状態にそろえる）', () => {
  const raws = firstTown();

  it('自動プレイの状態は、そのまま読ませるとチュートリアルの途中になる（settle が要る理由）', () => {
    const s = deserializeP1(raws[1])!;
    expect(s.tut).toBe(0);
    expect(pending(s)).toContain('tut:0');
  });

  it('settle のあとは、開いたとき何も出ない（どの月の締めでも）・チュートリアルは終わり', () => {
    expect(raws.length).toBeGreaterThan(2);
    for (const raw of raws) {
      const s = deserializeP1(raw)!;
      const did = settle(s);
      expect(did.length).toBeGreaterThan(0);
      expect(s.tut).toBe(TUT_DONE);
      expect(s.tutV).toBe(TUT_VERSION);
      expect(s.flags.tour).toBe(true);
      expect(s.flags.ranking).toBe(true);
      expect(s.flags.hireUnlocked).toBe(s.skills.includes('hire') ? true : undefined);
      expect(pending(s)).toEqual([]);
    }
  });

  it('2 回かけても同じ・セーブに書いて読み直しても同じ（読み込みで印が戻らない）', () => {
    for (const raw of [raws[0], raws[raws.length - 1]]) {
      const s = deserializeP1(raw)!;
      settle(s);
      expect(settle(s)).toEqual([]);
      const back = deserializeP1(serializeP1(s))!;
      expect(settle(back)).toEqual([]);
      expect(pending(back)).toEqual([]);
    }
  });

  it('書き換えるのは「見た」の印だけ（資金・建物・人・在庫・日付・カードの中身は変えない）', () => {
    for (const raw of raws) {
      const a = deserializeP1(raw)!;
      const b = deserializeP1(raw)!;
      settle(b);
      expect(body(b)).toBe(body(a));
    }
  });

  it('これから先に開くものは「見た」にしない（最初の町では、部門の紹介・到着の案内・ランド制覇の印は立てない）', () => {
    const s = deserializeP1(raws[raws.length - 1])!;
    settle(s);
    for (const k of ['acctTalk', 'csTalk', 'salesTalk', 'budgetTalk', 'legalTalk', 'footTalk', 'landCommon', 'headTalk'] as const) expect(s.flags[k], k).toBeUndefined();
    expect(s.flags.sectorIntro ?? []).toEqual([]);
    // 制覇した月：はじめての制覇のお祝いは見た
    expect(s.cleared).toBe(true);
    expect(s.flags.clearSeen).toBe(true);
  });

  it('2 か月目の頭（最初の月の締めのあと）は、経営方針の問いをまだ聞かれていない・発掘との出会いもまだ', () => {
    const s = deserializeP1(raws[0])!;
    settle(s);
    expect(s.reports.length).toBe(1);
    expect(s.flags.policyAsked).toBeUndefined();
    expect(s.flags.digMeet).toBeUndefined();
    const later = deserializeP1(raws[2])!;
    settle(later);
    expect(later.flags.policyAsked).toBe(true);
  });

  it('時間を止めて出すカードは「見た」にして受け箱に残す', () => {
    // 通常の方針の最初の町：月の締めの直後に、まだ見ていないカード（突発のできごと）が受け箱にある月がある
    const withCard = col.stays[0].plans.map((c) => deserializeP1(c.raw)!).filter((s) => (s.cards?.inbox ?? []).some((c) => c.pop && !c.seen));
    expect(withCard.length).toBeGreaterThan(0);
    for (const s of withCard) {
      const n = s.cards!.inbox.length;
      s.tut = TUT_DONE;
      s.monthPause = false;
      expect(pending(s).some((k) => k.startsWith('card:'))).toBe(true);
      settle(s);
      expect(s.cards!.inbox.length).toBe(n);
      expect(s.cards!.inbox.every((x) => !x.pop || x.seen)).toBe(true);
      expect(pending(s)).toEqual([]);
    }
  });

  it('ほかの町に着いた状態：到着の案内・ランクアップの災害の演出を見たことにする', () => {
    const s = newP1(7, 'U', 'u1');
    s.resets = [{ day: 0, tier: 'U', to: 'u1', levy: 0, grant: 0, ruins: {} }];
    expect(needsIntro(s)).toBe(true);
    expect(pending(s)).toEqual(expect.arrayContaining(['intro', 'reset']));
    settle(s);
    expect(needsIntro(s)).toBe(false);
    expect(s.flags.sectorIntro).toContain('u1');
    expect(s.resets[0].seen).toBe(true);
    // 何も建てていない町は、起動のときに建築の一覧が開く（これは印ではないので残る）
    expect(pending(s)).toEqual(['buildSheet']);
  });

  it('共通基盤へチュートリアルの段を送る印（pfTut）は外す', () => {
    const s = newP1(3);
    s.flags.pfTut = true;
    settle(s);
    expect(s.flags.pfTut).toBeUndefined();
  });

  it('settledCopy：元の文字列は変えずに、読み込みを通してそろえた写しを返す（読めなければ null）', () => {
    const r = settledCopy(raws[1])!;
    expect(r.s.tut).toBe(TUT_DONE);
    expect(pending(r.s)).toEqual([]);
    expect(deserializeP1(raws[1])!.tut).toBe(0);
    expect(settledCopy('{"こわれた":')).toBeNull();
  });
});

describe('QA キット：セーブの外の印（localStorage）', () => {
  it('storageOf：セーブ本体と、いま取れているトロフィーをお知らせ済み・送信済みにした記録', () => {
    const raws = firstTown();
    const s = deserializeP1(raws[raws.length - 1])!;
    settle(s);
    const ls = storageOf(s);
    expect(Object.keys(ls)).toEqual([SAVE_KEY, TROPHY_KEY]);
    expect(ls[SAVE_KEY]).toBe(serializeP1(s));
    const book = JSON.parse(ls[TROPHY_KEY]) as { got: Record<string, { sent?: boolean }> };
    // 制覇した状態：「はじめて町を制覇する」は取れている。読み込んだとたんのお知らせにも、共通基盤への送信にもならない
    expect(Object.keys(book.got)).toContain('first_clear');
    expect(Object.values(book.got).every((r) => r.sent === true)).toBe(true);
    // まだ制覇していない状態は空
    const early = deserializeP1(raws[0])!;
    settle(early);
    expect(Object.keys(trophyBookOf(early).got)).toEqual([]);
  });

  it('キーの名前は main.ts と同じ（main.ts は qa.ts の値を使う）', () => {
    expect(SAVE_KEY).toBe('mycryptoisland.p1.v2');
    expect(GUIDE_KEY).toBe('mycryptoisland.p1.guide');
    const main = readFileSync('src/island/p1/main.ts', 'utf8');
    expect(main).toContain('const SAVE = SAVE_KEY;');
    expect(main).toContain('const GUIDE = GUIDE_KEY;');
  });
});

describe('QA キット：islandDebug のつなぎ・セーブを作る道具', () => {
  it('main.ts の islandDebug に load・settle・pending・open がある（確かめ用の口。本番の動きは変えない）', () => {
    const main = readFileSync('src/island/p1/main.ts', 'utf8');
    const at = main.indexOf('.islandDebug = {');
    expect(at).toBeGreaterThan(0);
    const dbg = main.slice(at);
    for (const k of ['load: qaLoad', 'settle: qaSettleNow', 'pending: () => qaPending(s)', 'screens: qaScreens', 'open: qaOpen']) expect(dbg, k).toContain(k);
  });

  it('最初の町だけの通しから、c1_m2・c1_m3・c1_m4・c1_clear が取れる（どれも開いたとき静か・計画の段）', () => {
    const r = select(col, { onlyFirst: true });
    expect(r.saves.map((x) => x.meta.name)).toEqual(['c1_m2', 'c1_m3', 'c1_m4', 'c1_clear']);
    for (const x of r.saves) {
      expect(x.meta.pending, x.meta.name).toEqual([]);
      expect(x.meta.phase).toBe('plan');
      const s = deserializeP1(x.json)!;
      expect(s.monthPause).toBe(true);
      expect(s.tut).toBe(TUT_DONE);
      // 月の頭：その月はまだ 1 日も進んでいない
      expect((s.day - (s.open ?? 0)) % 30).toBe(0);
      // そのまま進めても、次の日に会話・カードは出ない
      s.monthPause = false;
      step(s);
      expect(pending(s).filter((k) => !k.startsWith('card:')), x.meta.name).toEqual([]);
    }
    expect(r.saves[0].meta.month).toBe(2);
    expect(r.saves[3].meta.cleared).toBe(true);
    // 取れなかった節目には理由が付く
    expect(r.missing.map((x) => x.name)).toEqual(['c2_start', 'c_mid', 'u1_start', 'u1_mid', 'r1_start', 'r1_mid', 'e1_start', 'e1_mid', 'e_clear']);
    for (const x of r.missing) expect(x.why.length).toBeGreaterThan(0);
  });
});

describe('QA キット：道具の共通の部品（scripts/qa/lib.mjs）', () => {
  it('引数を読む：値つき・= つき・値の無い旗・同じ名前を 2 回・残り', () => {
    const a = parseArgs(['--save', 'r1_mid', '--do', 'a()', '--do', 'b()', '--canvas-only', '--w=1280', '--tap-sel', '.x', 'rest'], ['canvasOnly']);
    expect(a).toEqual({ _: ['rest'], save: 'r1_mid', do: ['a()', 'b()'], canvasOnly: true, w: '1280', tapSel: '.x' });
  });

  it('セーブを localStorage の値の組にする：本体だけ・となりの .ls.json・名前だけ・値の組のファイル', () => {
    const dir = mkdtempSync(join(tmpdir(), 'qa-kit-'));
    const body = serializeP1(newP1(5));
    writeFileSync(join(dir, 'a.json'), body);
    // 本体だけ：セーブのキーだけを入れる
    const a = readSave(join(dir, 'a.json'));
    expect(a.full).toBe(false);
    expect(a.ls).toEqual({ [SAVE_KEY]: body });
    // となりに <名前>.ls.json があれば、そちら（セーブの外の印つき）
    writeFileSync(join(dir, 'a.ls.json'), JSON.stringify({ [SAVE_KEY]: body, 'successor.trophies': '{}' }));
    const b = readSave(join(dir, 'a.json'));
    expect(b.full).toBe(true);
    expect(Object.keys(b.ls)).toEqual([SAVE_KEY, 'successor.trophies']);
    // 名前だけ：フォルダの中を探す
    expect(readSave('a', dir).ls[SAVE_KEY]).toBe(body);
    // 値の組のファイルをそのまま渡してもよい
    writeFileSync(join(dir, 'c.json'), JSON.stringify({ [SAVE_KEY]: body }));
    expect(readSave(join(dir, 'c.json')).full).toBe(true);
    expect(() => readSave('nai', dir)).toThrow();
  });

  it('キーの名前は本体と同じ（セーブ・言語）', () => {
    expect(LIB_SAVE_KEY).toBe(SAVE_KEY);
    expect(readFileSync('src/i18n.ts', 'utf8')).toContain(`const KEY = '${LANG_KEY}';`);
  });
});
