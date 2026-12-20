/**
 * 束 Q・W4C：Legendary の都の 3 幕の総力戦の、本体の入口。中身（capital.ts）と押した先をまとめて、新しい画面（uix/screens/capital.ts）へ渡す。
 * 本体の DOM では描かない（差し込み口 uxb.capital・uxb.capitalQuake へ 1 行）。
 */
import { t } from '../../i18n';
import { CAPITAL, DEPT, FLAGSHIP, POLICY_OF, type DeptId } from './data';
import { sectorDef } from './company';
import {
  MOVES,
  TASKS,
  TASK_OF,
  aidLead,
  aidPerMonth,
  aidTowns,
  bestCard,
  capitalLine,
  cheerOf,
  fitOf,
  flagshipOf,
  handOf,
  playCard,
  tasksDone,
  unseenReports,
  capReady,
  type Fit,
  type MoveId,
} from './capital';
import { headOf } from './deleg';
import { planMoves, type Move } from './planmoves';
import { STAGE_NAME } from './report';
import { lineOf } from './voice';
import { heroName } from './ui';
import { policyCardEl } from './policycardsui';
import type { P1State } from './model';
import type { Ctx } from './screens';
import { uxb } from '../uix/screens/b-slots';

/** 束 Q（W5F・所見 W5Q2-06）：「社長の手」の行を押した先（本体 main.ts が入れる：p1/capgo.ts の capTaskGo） */
export const CAP_GO: { task?: (d: DeptId) => void; move?: (m: Move) => void } = {};
/** 3 幕：先月の細い所（①〜④）・そこのいちばんの手の題・押した先 */
export interface CapJam {
  stage: string;
  title: string | null;
  go: (() => void) | null;
}
/** 都の課題 1 行 */
export interface CapTaskRow {
  dept: DeptId;
  name: string;
  what: string;
  how: string;
  state: 'done-head' | 'done-self' | 'head' | 'self';
  hero: number | null;
  heroName: string;
  /** 部長が解き終えるまでの日数 */
  left: number;
  /** 社長の手：その画面へ（state が self のときだけ） */
  go?: () => void;
}
/** 部長の 3 行の報告 */
export interface CapReport {
  dept: DeptId;
  hero: number;
  heroName: string;
  deptName: string;
  lines: [string, string, string];
}
/** 3 幕のカード 1 枚 */
export interface CapCard {
  id: string;
  name: string;
  fit: Fit;
  rec: boolean;
  on: boolean;
  el: () => HTMLElement;
}
/** 画面へ渡す物 */
export interface CapitalView {
  act: number;
  title: string;
  text: string;
  sector: string;
  /** 1 幕 */
  flag: { built: boolean; open: boolean; left: number; /** 束 Q（W5F）：工房（本店）がまだ無い（旗艦店は工房のあと。キーは工房を建てる） */ noWs?: boolean };
  aid: { towns: string[]; perMonth: number; lead: number | null; got: number; retries: number };
  /** 2 幕 */
  tasks: CapTaskRow[];
  done: number;
  need: number;
  /** 束 Q（W3H の 5 回目）：信用がそろったとき：都の売上が王者の何 %・押したか・押すキー */
  ready?: { pct: number; go: boolean; press: () => void };
  reports: CapReport[];
  /** 3 幕 */
  duel: null | {
    champ: string;
    round: number;
    wins: number;
    losses: number;
    move: { name: string; say: string; pow: number };
    card: string | null;
    hand: CapCard[];
    log: { move: string; card: string; fit: Fit | null; mine: number; champ: number; win: boolean; sales: number | null; cheer: number }[];
    /** いまの都の声援の倍率（1 ＝ なし。やり直すたびに増える） */
    cheer: number;
    /** 2 敗でやり直すたびに増える声援（+0.3 ＝ +30%） */
    cheerStep: number;
    /** 束 Q（W5F・所見 W5Q2-07）：先月の自社の売上の細い所（①〜④）と、そこのいちばんの手（押すと確かめの 1 枚） */
    jam: CapJam | null;
    won: boolean;
    tries: number;
  };
  cleared: boolean;
  fitName: (f: Fit) => string;
  fitMul: (f: Fit) => number;
  money: (n: number) => string;
  /** 押した先 */
  buildFlag: () => void;
  showFlag: () => void;
  play: (card: string) => void;
  seenReports: () => void;
}

const FIT_NAME: Record<Fit, () => string> = { good: () => t('効く', 'Strong'), normal: () => t('ふつう', 'Fair'), bad: () => t('効かない', 'Weak') };
/** 部長の 3 行：その人の声のひと言（無ければ決まり文句）・したこと・結果 */
export function reportLines(s: P1State, d: DeptId, hero: number): [string, string, string] {
  const T = TASK_OF[d];
  const say = lineOf(hero, 'success', s.day) ?? t('社長、やっておきました。', 'Chief, it’s done.');
  return [say, T.what(), T.done()];
}

export function capitalView(ctx: Ctx, money: (n: number) => string, showShop: (uid: number) => void): CapitalView | null {
  const s = ctx.s();
  const line = capitalLine(s);
  const c = s.capital;
  if (!line || !c) return null;
  const f = flagshipOf(s);
  const rows: CapTaskRow[] = TASKS.map((T) => {
    const x = c.tasks[T.dept] ?? {};
    const head = headOf(s, T.dept);
    const hero = x.hero ?? head?.hero ?? null;
    const state: CapTaskRow['state'] = x.done != null ? (x.by === 'head' ? 'done-head' : 'done-self') : head && c.act >= 2 ? 'head' : 'self';
    const go = state === 'self' && c.act === 2 && CAP_GO.task ? () => CAP_GO.task!(T.dept) : undefined;
    return { dept: T.dept, name: DEPT[T.dept].name, what: T.what(), how: T.how(), state, hero, heroName: hero != null ? heroName(hero) : '', left: x.due != null ? Math.max(0, x.due - s.day) : 0, go };
  });
  const reports: CapReport[] = unseenReports(c).map((d) => {
    const hero = c.tasks[d]!.hero!;
    return { dept: d, hero, heroName: heroName(hero), deptName: DEPT[d].name, lines: reportLines(s, d, hero) };
  });
  const d = c.act === 3 ? c.duel : null;
  const done = () => {
    ctx.save();
    ctx.refresh();
  };
  return {
    act: line.act,
    title: line.title,
    text: line.text,
    sector: sectorDef('l1').name,
    flag: { built: !!f, open: !!f && f.left <= 0, left: f?.left ?? 0, noWs: !s.buildings.some((b) => b.owner === 'me' && b.id === 'workshop') },
    aid: { towns: aidTowns(s).map((x) => sectorDef(x.id).name), perMonth: aidPerMonth(s), lead: aidLead(s), got: c.aidGot ?? 0, retries: c.retries ?? 0 },
    tasks: rows,
    done: tasksDone(c),
    need: CAPITAL.tasks,
    ready:
      c.act === 2 && tasksDone(c) >= CAPITAL.tasks
        ? {
            pct: Math.round(capReady(s) * 100),
            go: !!c.go,
            press: () => {
              c.go = true;
              ctx.save();
              ctx.refresh();
            },
          }
        : undefined,
    reports,
    duel: d
      ? {
          champ: sectorRival(d.champ) ?? d.champ,
          round: d.round,
          wins: d.wins,
          losses: d.losses,
          move: { name: MOVES[d.move].name(), say: MOVES[d.move].say(), pow: MOVES[d.move].pow },
          card: d.card,
          hand: handOf(s).map((id) => ({ id, name: POLICY_OF[id].name, fit: fitOf(d.move, id), rec: id === bestCard(s, d.move), on: id === d.card, el: () => policyCardEl(POLICY_OF[id]) })),
          log: d.log.map((x) => ({ move: MOVES[x.move as MoveId].name(), card: x.card ? POLICY_OF[x.card]?.name ?? x.card : t('出さなかった', 'None'), fit: x.fit, mine: x.mine, champ: x.champ, win: x.win, sales: x.sales ?? null, cheer: x.cheer ?? 1 })),
          cheer: cheerOf(c),
          cheerStep: CAPITAL.duel.cheer,
          jam: jamOf(s),
          won: !!c.won,
          tries: d.try,
        }
      : null,
    cleared: c.act === 4,
    fitName: (x) => FIT_NAME[x](),
    fitMul: (x) => CAPITAL.duel.fit[x],
    money,
    // 工房がまだ無いあいだは、工房から（前は旗艦店の置くモードが「先に工房（本店）を建てよう」で止まった。所見 W5Q2-05）
    buildFlag: () => ctx.build?.(ctx.s().buildings.some((b) => b.owner === 'me' && b.id === 'workshop') ? FLAGSHIP : 'workshop'),
    showFlag: () => {
      const b = flagshipOf(ctx.s());
      if (b) showShop(b.uid);
    },
    play: (card) => {
      if (!playCard(ctx.s(), card)) done();
    },
    seenReports: () => {
      for (const r of reports) {
        const x = c.tasks[r.dept];
        if (x) x.seen = true;
      }
      // 3 幕の月の結果も、札を開いたら見たことにする（月の締めのあとに 1 回だけ自分で開く）
      if (c.duel) c.logSeen = c.duel.log.length;
      ctx.save();
    },
  };
}
/** 先月の自社の売上の細い所と、そこのいちばんの手（売上が頭打ちだと、カードを替えても数えは同じ：所見 W5Q2-07） */
function jamOf(s: P1State): CapJam | null {
  const r = s.reports[s.reports.length - 1];
  const bn = r?.bottleneck;
  if (!bn) return null;
  const mv = planMoves(s, 3).find((m) => m.stage === bn) ?? null;
  return { stage: STAGE_NAME[bn], title: mv?.title ?? null, go: mv && CAP_GO.move ? () => CAP_GO.move!(mv) : null };
}
const sectorRival = (id: string) => {
  const r = sectorDef('l1').profile.rivals?.find((x) => x.id === id);
  return r?.name ?? null;
};

/** 都の総力戦の札を開く（mode：report＝部長の 3 行の報告から） */
export function openCapital(ctx: Ctx, money: (n: number) => string, showShop: (uid: number) => void, mode: 'main' | 'report' = 'main') {
  const v = capitalView(ctx, money, showShop);
  if (v && uxb.capital) return uxb.capital(ctx, v, mode);
}
/** 都に着いたときの短い揺れと「残ったもの＝全部」の札（done で到着の案内へ） */
export function openCapitalQuake(ctx: Ctx, kept: { money: string; staff: number; skills: number; towns: number }, done: () => void) {
  if (!uxb.capitalQuake) return done();
  return uxb.capitalQuake(ctx, kept, done);
}
