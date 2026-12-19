// 束 Q（W4T）：教えの節目の保証（はじめての制覇・リーダー・部長・経営会議・使者との約束・都の口）・町の教え（石板のノウハウ）・
// 終章の手札（lessonHand・handPick）・いっしょに長く働いた順・セーブ（版は上げない。古いセーブでも過ぎた節目は次に開いたときに受け取れる）
import { beforeAll, describe, expect, it } from 'vitest';
import { LESSON, TABLET_KNOW } from '../src/island/p1/data';
import { deserializeP1, newP1, serializeP1, step, type P1State, type Report, type Staff } from '../src/island/p1/model';
import { hasLesson, lessonCounts, lessonMonth, lessonN, lessonTypeOf, LESSON_IDS, LESSON_OFF, loadLessons, takeFresh } from '../src/island/p1/lesson';
import { LESSON_FIX } from '../src/island/p1/lessonfix';
import lessonJson from '../src/island/p1/heroes/lesson.json';
// @ts-expect-error 型の無い .mjs（ビルドの道具）
import { NOW_NG } from '../scripts/heroes/lessons.mjs';
import { lessonText } from '../src/island/p1/lesson';
import { handPick, lessonGrant, lessonHand, lessonMilestones, lessonTotal, lessonTrophy, longestWith, msPassed, togetherOrder, townIds, townLessons } from '../src/island/p1/lessonms';

beforeAll(async () => {
  await loadLessons();
});

function town(): P1State {
  const s = newP1(1);
  s.tut = 99;
  s.money = 1e6;
  s.day = 70;
  const rep = { month: 1, revenue: 200_000, bySeries: {}, costs: { materials: 50_000, wages: 0, part: 0, upkeep: 0, build: 0, ads: 0 }, profit: 0, area: [], rank: 5, news: [] } as unknown as Report;
  s.reports.push(rep, { ...rep, month: 2 });
  return s;
}
function add(s: P1State, hero: number, o: Partial<Staff> = {}): Staff {
  const st = { ...structuredClone(s.staff[0]), hero, task: null, target: null, morale: 70, resting: false, ...o } as Staff;
  s.staff.push(st);
  return st;
}
const ids = LESSON_IDS.slice(0, 12);
const deal = LESSON_IDS.filter((id) => lessonTypeOf(id) === 'deal');

describe('節目の保証（lessonms.ts）', () => {
  it('はじめての制覇：最初に雇った偉人（見習いには教えが無いので飛ばす）から 1 つ。知らせる列に入る', () => {
    const s = town();
    add(s, ids[0]);
    add(s, ids[1]);
    expect(lessonMilestones(s)).toEqual([]);
    s.cleared = true;
    expect(lessonMilestones(s)).toEqual([ids[0]]);
    expect(hasLesson(s, ids[0])).toBe(true);
    expect(s.lessons!.got[String(ids[0])]).toMatchObject({ via: 'ms', ms: 'conquer' });
    expect(takeFresh(s)).toEqual([ids[0]]);
    // 2 回目は無い
    expect(lessonMilestones(s)).toEqual([]);
  });
  it('はじめてのリーダー・部長：その役目の人から。部長が先なら、リーダーの節目も過ぎたことにする', () => {
    const s = town();
    add(s, ids[0]);
    add(s, ids[1], { task: 'lead', target: 'L:haul' });
    expect(lessonMilestones(s)).toEqual([ids[1]]);
    expect(s.lessons!.ms).toEqual({ lead: ids[1] });
    add(s, ids[2], { heads: ['logistics'] });
    expect(lessonMilestones(s)).toEqual([ids[2]]);
    const t = town();
    add(t, ids[3], { heads: ['sales'] });
    add(t, ids[4]);
    expect(msPassed(t, 'lead')).toBe(true);
    // 部長の人が先にリーダーの節目でもらい、部長の節目は次に長く働いた人へ
    expect(lessonMilestones(t)).toEqual([ids[3], ids[4]]);
  });
  it('はじめての経営会議：いちばん長く働いた部長から', () => {
    const s = town();
    add(s, ids[0], { heads: ['sales'] });
    add(s, ids[1], { heads: ['logistics'] });
    s.lessons = { got: {}, met: {}, last: {}, fresh: [], n: 0, ms: { lead: 1, head: 1 }, tog: { [ids[1]]: 9, [ids[0]]: 2 } };
    s.board = { agenda: null, goals: {}, last: [], stat: { held: 1 } } as unknown as P1State['board'];
    expect(lessonMilestones(s)).toEqual([ids[1]]);
    expect(s.lessons.got[String(ids[1])].ms).toBe('board');
  });
  it('使者との約束を 1 回守る：交渉の型の人から（いなければ長く働いた人）', () => {
    const s = town();
    add(s, ids.find((x) => lessonTypeOf(x) !== 'deal')!);
    add(s, deal[0]);
    s.diplo = { seq: 0, since: 0, lands: [], next: null, offerAt: null, trades: [], reqs: [], month: {}, stat: { reqDone: 1 } } as unknown as P1State['diplo'];
    s.lessons = { got: {}, met: {}, last: {}, fresh: [], n: 0, ms: { conquer: 1, lead: 1, head: 1, board: 1 } };
    expect(lessonMilestones(s)).toEqual([deal[0]]);
  });
  it('都に着く（口だけ）：都の長を渡せる（会社にいなくてよい）。2 回目は無い。渡せる人がいなければ待つ', () => {
    const s = town();
    expect(lessonGrant(s, 'capital', 12026)).toBe(12026);
    expect(lessonGrant(s, 'capital', 12023)).toBeNull();
    const t = town();
    t.cleared = true;
    expect(lessonMilestones(t)).toEqual([]);
    expect(t.lessons?.ms?.conquer).toBeUndefined();
    add(t, ids[5]);
    expect(lessonMilestones(t)).toEqual([ids[5]]);
  });
  it('古いセーブ（束 Q より前・節目の記録なし）：もう過ぎた節目は、開いて次の日に受け取れる。セーブの版は同じ', () => {
    const s = town();
    add(s, ids[0]);
    add(s, ids[1], { heads: ['sales'] });
    add(s, ids[2]);
    s.tier = 'U';
    s.flags.headEver = true;
    s.lessons = { got: {}, met: {}, last: {}, fresh: [], n: 0 };
    const raw = JSON.parse(serializeP1(s));
    delete raw.lessons;
    const old = deserializeP1(JSON.stringify(raw))!;
    expect(old.lessons?.ms).toBeUndefined();
    step(old);
    expect(lessonN(old)).toBe(3);
    expect(Object.keys(old.lessons!.ms!).sort()).toEqual(['conquer', 'head', 'lead']);
    // 読み書きで残る（版は上げない）
    const back = deserializeP1(serializeP1(old))!;
    expect(back.lessons!.ms).toEqual(old.lessons!.ms);
    expect(Object.values(back.lessons!.got).every((g) => g.via === 'ms')).toBe(true);
  });
  it('節目の教えも型ごとの上限（LESSON.cap）の中で効く（効き目の数字は変えない）', () => {
    const s = town();
    for (const id of LESSON_IDS.filter((x) => lessonTypeOf(x) === 'decide').slice(0, LESSON.cap + 2)) add(s, id);
    s.cleared = true;
    s.flags.headEver = true;
    lessonMilestones(s);
    expect(lessonCounts(s).decide).toBeLessThanOrEqual(LESSON.cap + 2);
  });
  it('止めると（LESSON_OFF）渡さない', () => {
    const s = town();
    add(s, ids[0]);
    s.cleared = true;
    LESSON_OFF.on = true;
    try {
      expect(lessonMilestones(s)).toEqual([]);
    } finally {
      LESSON_OFF.on = false;
    }
  });
});

describe('いっしょに働いた月数・長く働いた順', () => {
  it('月の締めごとに会社にいる人へ 1 つ足す（レプリカは同じ人物で 1 つ）。長く働いた順は 月数 → かかわった回数 → 雇った順', () => {
    const s = town();
    add(s, ids[0]);
    lessonMonth(s, { ...s.reports[1], month: 3 } as Report);
    add(s, ids[1]);
    lessonMonth(s, { ...s.reports[1], month: 4 } as Report);
    expect(s.lessons!.tog![String(ids[0])]).toBe(2);
    expect(s.lessons!.tog![String(ids[1])]).toBe(1);
    expect(togetherOrder(s).filter((h) => ids.includes(h))).toEqual([ids[0], ids[1]]);
    expect(longestWith(s)).toEqual([ids[0], ids[1]]);
    expect(longestWith(s).every((h) => lessonTypeOf(h) != null)).toBe(true);
  });
});

describe('町の教え（石板のノウハウ）', () => {
  it('ノウハウのある石板は 32 枚（都の石板を TABLET_KNOW に足せば、ここも増える）。読んだ順に並ぶ', () => {
    expect(townIds().length).toBe(Object.keys(TABLET_KNOW).length);
    expect(townIds().length).toBeGreaterThanOrEqual(32);
    const s = town();
    s.tablets = ['tab_c2', 'tab_c1', 'tab_c2'];
    const x = townLessons(s);
    expect(x.map((y) => y.id)).toEqual(['tab_c2', 'tab_c1']);
    expect(x[0]).toMatchObject({ sector: 'c2', order: 0 });
    expect(x[0].body).toBe(TABLET_KNOW.tab_c2);
    expect(lessonTotal(s)).toBe(2);
    expect(lessonTrophy(s, 2)).toBe(true);
    expect(lessonTrophy(s, 3)).toBe(false);
  });
  it('町の教えは効き目に数えない（型ごとの数は偉人の教えだけ）', () => {
    const s = town();
    s.tablets = ['tab_c1', 'tab_c2', 'tab_c3'];
    expect(Object.values(lessonCounts(s)).reduce((a, b) => a + b, 0)).toBe(0);
  });
});

describe('終章の手札（lessonHand・handPick）', () => {
  it('教えが 0 個でも空で返る。町の教えだけなら町の教えで 3 枚', () => {
    const s = town();
    expect(lessonHand(s)).toEqual([]);
    expect(handPick(s)).toEqual([]);
    s.tablets = ['tab_c1', 'tab_c2', 'tab_c3', 'tab_c4'];
    expect(handPick(s).map((x) => x.key)).toEqual(['town:tab_c1', 'town:tab_c2', 'town:tab_c3']);
  });
  it('偉人の教えは受け取った順で先・町の教えはそのあと。足りない枚数を町の教えで補う。文と話し手がある', () => {
    const s = town();
    add(s, ids[0]);
    add(s, ids[1], { task: 'lead', target: 'L:haul' });
    s.cleared = true;
    lessonMilestones(s);
    s.tablets = ['tab_c1'];
    const h = lessonHand(s);
    expect(h.map((x) => x.kind)).toEqual(['hero', 'hero', 'town']);
    for (const c of h) {
      expect(c.name.length, c.key).toBeGreaterThan(0);
      expect(c.body.length, c.key).toBeGreaterThan(0);
      expect(c.who, c.key).not.toBeNull();
    }
    expect(h[0].ms).toBe('conquer');
    expect(handPick(s).length).toBe(3);
    expect(handPick(s)[2].kind).toBe('town');
  });
});

describe('終章でよく出る偉人の文の手直し（lessonfix.ts）', () => {
  it('57 人：中身は 40 字まで・今の国や組織の名前なし・英語がある。lessonText は手直しの文を返す（もとの 1 文は lesson.json のまま）', () => {
    const ids = Object.keys(LESSON_FIX);
    expect(ids.length).toBeGreaterThanOrEqual(55);
    for (const id of ids) {
      const f = LESSON_FIX[id];
      expect(lessonTypeOf(Number(id)), id).not.toBeNull();
      expect([...f.b()].length, id).toBeLessThanOrEqual(40);
      expect(NOW_NG.test(f.b()), id).toBe(false);
      const x = lessonText(Number(id))!;
      expect(x.body).toBe(f.b());
      if (f.n) expect(x.name).toBe(f.n());
      expect(x.root).toBe((lessonJson as Record<string, { r: string }>)[id].r);
    }
    // その場の手の話だった文が、持ち帰れる 1 文に（例：張遼は名前と中身がそろう）
    expect(lessonText(1003)!.name).toContain('攻める');
  });
});
