/**
 * 束 R（R8b）：従業員の言葉（会社の中の敬語）の見張り。docs は wp の R-RULES 4b 章（持ち主の指示 2026-12-20）。
 * - 偉人の声（voice.json）の社長の呼び方は全員「社長」（様・殿・どの・さん・どん・ボス・あなた…を付けない・使わない）。
 * - 画面の文（src/island の .ts・.json）に「社長様」「社長さま」「社長殿」「社長どの」が無い。
 * - 偉人の場面のセリフ（l の 6 場面）は、文末が丁寧語（です・ます…）。4 字以内の相づち（「はい。」「ふむ。」）・叫び（「ヘウレーカ！」）・名乗り（「◯◯、参上！」）は数えない。
 * 声のデータは調査のファイル（docs/heroes/research/<id>.json の speech）から scripts/heroes/build.mjs で作る。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import voiceJson from '../src/island/p1/heroes/voice.json';

/** どの id から見るか（束 R8a・R8b が入ったので、全員＝1000 から） */
const FROM = 1000;

/** どうしても残す名文句（だれの・どの場面の・どの行か。5 本まで）。いまは無い */
const KEEP: { id: number; scene: string; line: string }[] = [];

type V = { to: string; l: Record<string, string[]> };
const voices = Object.entries(voiceJson as Record<string, V>).filter(([id]) => Number(id) >= FROM);

/** 丁寧語の文末（過去・否定・勧誘をふくむ）＋後ろに付いてよい言葉（ぞ・な・ね・よ・わ・か・き・けん・たい・ませ） */
const POLITE = /(です|ます|ました|でした|ません|ましょう|でしょう|ください|ございます|であります|でごわす)(ませ|ぞ|な|ね|よ|わ|か|き|けん|たい|から)*$/;
/** 名乗り（「◯◯、参上！」「◯◯、推参！」）は、社長への言い切りではないので丁寧語の文として数える（束 R8a） */
const NANORI = /(参上|推参)$/;
const TAIL = /[。！？!?…ー〜～」』）)\s♪、]+$/u;
/** 1 行を文に分ける（。！？ で切る） */
export const sentencesOf = (x: string) => x.split(/(?<=[。！？!?])/).map((s) => s.trim()).filter(Boolean);
/** 文の終わりの記号と、最後の呼びかけ（「〜ますか、社長。」）を外す */
const core = (s: string) => s.replace(TAIL, '').replace(/、?社長$/, '').replace(TAIL, '');
/** 叫び（社長への言い切りではない。束 R8a） */
const CRY = /^(ヘウレーカ|はっはっは)$/;
/** 丁寧語でない文（4 字以内の相づち・叫び「ヘウレーカ！」「はっはっは！」・名乗りは数えない） */
export const plainSentences = (x: string) => sentencesOf(x).filter((s) => [...core(s)].length > 4 && !POLITE.test(core(s)) && !NANORI.test(core(s)) && !CRY.test(core(s)));

describe('従業員の言葉：偉人の声（voice.json）', () => {
  it(`呼びかけは全員「社長」（id ${FROM} から）`, () => {
    expect(voices.length).toBeGreaterThan(80);
    for (const [id, v] of voices) expect(v.to, id).toBe('社長');
  });

  it('場面のセリフの文末は丁寧語（相づちと、表の名文句を除く）', () => {
    expect(KEEP.length).toBeLessThanOrEqual(5);
    const bad: string[] = [];
    for (const [id, v] of voices)
      for (const [sc, ls] of Object.entries(v.l))
        for (const x of ls) {
          if (KEEP.some((k) => k.id === Number(id) && k.scene === sc && k.line === x)) continue;
          if (plainSentences(x).length) bad.push(`${id} ${sc}「${x}」`);
        }
    expect(bad).toEqual([]);
  });

  it('文末の見分け方（例）', () => {
    expect(plainSentences('承知しました。すぐに兵、いえ、皆を集めます。')).toEqual([]);
    expect(plainSentences('聞こえますか、社長。これが歓喜です。')).toEqual([]);
    expect(plainSentences('はい。ふむ。よし！')).toEqual([]);
    expect(plainSentences('しばし刀を置かせてくださいませ')).toEqual([]);
    expect(plainSentences('船で運べば、品は遠くの町でも売れますき。')).toEqual([]);
    expect(plainSentences('社長様、作業台の歯車が欠けて、このままでは作業が遅れる。')).toHaveLength(1);
    expect(plainSentences('はい、了解っす！ すぐやるっす！')).toHaveLength(2);
    expect(plainSentences('猿飛佐助、参上！社長、なんでも探りますよ。')).toEqual([]);
    expect(plainSentences('少しだけ横になります。夢で続きを書きますから。')).toEqual([]);
    expect(plainSentences('どうです社長！これが天下の取り方です！')).toEqual([]);
    expect(plainSentences('少数精鋭で先手を打つ。今が好機だ。')).toHaveLength(2);
    expect(plainSentences('承知。結論から申せ。')).toEqual(['結論から申せ。']);
  });
});

describe('従業員の言葉：画面の文', () => {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|json)$/.test(f)) files.push(p);
    }
  };
  walk(join(__dirname, '..', 'src', 'island'));
  const NG = /社長(様|さま|殿|どの)/;

  it('「社長様」「社長さま」「社長殿」「社長どの」が無い（声のデータは id で分けて見る）', () => {
    expect(files.length).toBeGreaterThan(50);
    const hit = files.filter((p) => !p.endsWith(join('heroes', 'voice.json')) && NG.test(readFileSync(p, 'utf8')));
    expect(hit).toEqual([]);
    for (const [id, v] of voices) for (const x of Object.values(v.l).flat()) expect(x, id).not.toMatch(NG);
  });
});

/**
 * 束 R（R9b）：マインちゃんは、ずっと「あなた」と呼ぶ。「社長」と呼ぶのは、終章の最後の 1 行だけ（scenes-fin.ts の「行こう。——社長。」）。
 * 途中の一言（方針の枠・方針を聞く）が「社長、…」になっていて、最後の 1 行の重みを消していた。
 */
describe('マインちゃんの呼び方', () => {
  const P1 = join(__dirname, '..', 'src', 'island', 'p1');
  const read = (f: string) => readFileSync(join(P1, f), 'utf8');
  /** t('…' の 1 つ目（日本語）だけを抜く */
  const jaOf = (src: string) => [...src.matchAll(/\bt\(\s*(?:'((?:\\.|[^'\\\n])*)'|`((?:\\.|[^`\\])*)`)\s*,/g)].map((m) => m[1] ?? m[2] ?? '');

  it('マインちゃんだけが話すファイル（mine.ts・tut.ts）に「社長」が無い', () => {
    for (const f of ['mine.ts', 'tut.ts']) {
      const hit = jaOf(read(f)).filter((x) => x.includes('社長'));
      expect(hit, f).toEqual([]);
    }
  });

  it('方針のマインちゃんの一言（KNOW_TALK・SLOT_TALK・askLine）に「社長」が無い', () => {
    const src = read('policy.ts');
    for (const name of ['KNOW_TALK', 'SLOT_TALK', 'askLine']) {
      const i = src.indexOf(`export const ${name}`);
      expect(i, name).toBeGreaterThan(-1);
      const line = src.slice(i, src.indexOf('\n', i));
      expect(jaOf(line).length, name).toBeGreaterThan(0);
      for (const x of jaOf(line)) expect(x, name).not.toContain('社長');
    }
  });

  it('物語の場面で、マインちゃんが「社長」と言うのは終章の 1 行だけ', () => {
    const files = [...readdirSync(join(P1, 'scenes')).map((f) => join('scenes', f)), 'scenes-fin.ts', 'scenes-pro.ts'].filter((f) => f.endsWith('.ts'));
    const hit: string[] = [];
    for (const f of files) for (const m of read(f).matchAll(/\bmine\(\s*t\(\s*(?:'((?:\\.|[^'\\\n])*)'|`((?:\\.|[^`\\])*)`)/g)) if ((m[1] ?? m[2] ?? '').includes('社長')) hit.push(`${f}: ${m[1] ?? m[2]}`);
    expect(hit).toEqual(['scenes-fin.ts: 行こう。——社長。']);
  });
});

// 束 Q（W7F・所見 W5Q3-08b）：語尾の色は、社長への報告の文末に「ね」「よ」を足さない（「ですね」「ますよ」は同意を求める・教える言い方）
describe('語尾の色（summary.ts の COLOR）', () => {
  it('どの色も「ね」「よ」で終わらない', async () => {
    const { voiceSentence } = await import('../src/island/p1/summary');
    for (const reg of ['polite', 'genki', 'assert', 'tosa', 'archaic', 'gentle', 'terse', 'rough'] as const)
      for (const x of ['休業日ゼロの見込みです。', '今月から始めます。', '一気に伸ばしましょう。']) expect(voiceSentence(x, reg), `${reg}: ${x}`).not.toMatch(/[ねよ][。！？]?$/);
    expect(voiceSentence('初期投資 2,500 G はかかりますが、休業日ゼロの見込みです。', 'gentle')).toBe('初期投資 2,500 G はかかりますが、休業日ゼロの見込みです。');
  });
});

// 束 Q（W7F・W5Q4 の 7a）：経営会議の部長の発言は、です・ますの文で終える（「目標は据え置きで。」「前期は施策 2 件（…）。」のような途中で切る形・体言止めにしない）
describe('経営会議の部長の発言', () => {
  const src = (f: string) => readFileSync(join(__dirname, '../src/island/p1', f), 'utf8');
  it('成果の 1 行・賭けの問い・予実の報告の頭は、です・ます', () => {
    const bet = src('boardbet.ts');
    expect(bet).not.toMatch(/据え置きで。'/);
    expect(bet).toContain('目標は据え置きでお願いします。');
    expect(bet).toContain('前期は施策を ${it.was.acts} 件進めました');
    expect(bet).toMatch(/に対して \$\{g\(p\.claimed\)\} でした。届きました。/);
    expect(bet).toContain('前期の利益は ${g(it.was.profit)} でした');
    expect(src('boardplan.ts')).toContain('施策を ${acts} 件、${g(used)} で打ちました。');
  });
  it('打ち手の効果をセリフで言うときは「〜増えます」「〜減ります」まで', async () => {
    const { effOf } = await import('../src/island/p1/boardplan');
    const L = { k: 'panel', units: 30, stage: 'craft', save: { total: 4200 }, nm: 'x', pre: [], lv: 0, now: true, cost: 0, rp: 0, val: 0 } as unknown as Parameters<typeof effOf>[0];
    for (const part of effOf(L, true).split('。')) expect(part).toMatch(/ます$/);
    expect(effOf(L)).toMatch(/個・税と経費が月 4,200 G 減る$/);
  });
});
