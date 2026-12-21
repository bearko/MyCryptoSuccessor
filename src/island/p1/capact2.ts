/**
 * 束 Q（W8C-B）：都の 2 幕（信用を集める）の「次の一手」を、案内に従う人がひと月 1〜2 手で進められる形にまとめる（DOM なし）。
 * - 部長のいない部門（都の課題が残っている部門）に、任命の画面のおすすめ（headmove.ts と同じ pickList・pickBest）の人をまとめて任命する 1 手。
 *   部長が都の課題を自分で解く（capital.ts の capitalDay・CAPITAL.headDays）。部長に向く人がいない部門は残す（社長の手で解く）。
 * - 「都で 2 人を雇う」（人事の課題）は 1 手で、足りない人数を雇って、その場で空いた持ち場（作業台・お店・調達係・運搬係）に付ける。
 * 数字・課題の中身・信用の数・必要なお金は変えない（行が何を勧めるか・1 手にまとめるかだけ）。nextstep.ts の都の 2 幕の行から呼ぶ。
 */
import { t } from '../../i18n';
import { CAPITAL, DEPT, aptitude, type DeptId, type Task } from './data';
import { CAPITAL_ID, tasksDone } from './capital';
import { headLeft, headOf, heroNm, pickBest, pickList, setHead } from './deleg';
import { HEAD_MOVE_OFF, HEAD_ORDER } from './headmove';
import { freeRanked, has, hasRoute, heroStats, myShops, myWorkshop, procMats, type P1State } from './model';
import { moveOfPlan, type Move } from './planmoves';
import { manualPlan, type Step } from './plan';
import type { NextStep } from './nextstep';

/** 都の 2 幕で、信用がまだそろっていない */
function inAct2(s: P1State): boolean {
  const c = s.capital;
  if (!c || s.tier !== 'L' || (s.sector ?? 'c1') !== CAPITAL_ID || c.act !== 2) return false;
  if (typeof s.tut === 'number' && s.tut < 99) return false;
  return tasksDone(c) < CAPITAL.tasks;
}

/** 部長をまとめて置く先：部門と人（おすすめの人。同じ人を 2 つの部門に選ばない） */
export function headPicks(s: P1State): { dept: DeptId; hero: number }[] {
  const c = s.capital;
  if (!c || !inAct2(s) || HEAD_MOVE_OFF.on) return [];
  const used = new Set<number>();
  const out: { dept: DeptId; hero: number }[] = [];
  for (const d of HEAD_ORDER) {
    if (c.tasks[d]?.done != null || headLeft(s, d) !== 0 || headOf(s, d)) continue;
    const hero = pickBest(pickList(s, { kind: 'head', dept: d }, null, false).filter((x) => !used.has(x.st.hero) && !x.st.heads?.length));
    if (hero == null) continue;
    used.add(hero);
    out.push({ dept: d, hero });
  }
  return out;
}

/** 2 幕に入った月の 1 手：部長のいない部門に、おすすめの人をまとめて任命する */
export function capHeadBatch(s: P1State): Move | null {
  const ps = headPicks(s);
  if (!ps.length) return null;
  // 束 Q（W8C・通しの確かめ）：1 部門 1 行（中黒でつないだ 1 文は追いにくかった）
  const who = ps.map((p) => t(`${DEPT[p.dept].name}：${heroNm(p.hero)}`, `${DEPT[p.dept].name}: ${heroNm(p.hero)}`));
  return {
    id: 'cap:heads',
    src: 'goal',
    stage: 'goal',
    title: ps.length === 1 ? t(`${heroNm(ps[0].hero)}を${DEPT[ps[0].dept].name}の部長にする`, `Make ${heroNm(ps[0].hero)} head of ${DEPT[ps[0].dept].name}`) : t(`空いた ${ps.length} 部門に部長をまとめて置く`, `Appoint heads to ${ps.length} open departments`),
    why: t('部長が都の課題を解いて、信用が集まります', 'Heads solve the capital tasks and earn trust'),
    cost: { money: 0, rp: 0, monthly: 0 },
    units: 0,
    size: null,
    trade: [...who, t('部長の役は持ち場の仕事と兼ねます（給料は増えません）', 'Heads keep their current posts (no extra pay)')],
    run: (x) => {
      const did: string[] = [];
      for (const p of headPicks(x)) {
        if (setHead(x, p.dept, p.hero) == null) did.push(t(`${heroNm(p.hero)}を${DEPT[p.dept].name}の部長に`, `${heroNm(p.hero)} now heads ${DEPT[p.dept].name}`));
      }
      return did.length ? { ok: true, did } : { ok: false, err: 'gone', did };
    },
  };
}

/** 人事の課題で、あと何人雇えば済むか（済んでいる・部長が解く・2 幕でないなら 0） */
export function hireNeed(s: P1State): number {
  const c = s.capital;
  if (!c || !inAct2(s) || c.tasks.hr?.done != null || headOf(s, 'hr') || !c.base) return 0;
  return Math.max(0, c.base.staff + 2 - s.staff.length);
}

/** 雇った人を付ける持ち場（空いた作業台 → 人のいないお店 → 調達係 → 運搬係） */
function openPosts(s: P1State, n: number): { task: Task; target: number | string | null }[] {
  const posts: { task: Task; target: number | string | null }[] = [];
  // 待機中の人で埋まる持ち場は除く（待機中の人を置く手が先に出る）
  let idle = freeRanked(s, 'craft').length;
  s.slots.forEach((sl, k) => {
    if (sl.sku && sl.worker == null) idle > 0 ? idle-- : posts.push({ task: 'craft', target: k });
  });
  for (const b of myShops(s)) if (s.shops[b.uid] && s.shops[b.uid].staff == null) idle > 0 ? idle-- : posts.push({ task: 'shop', target: b.uid });
  if (myWorkshop(s) && !s.staff.some((x) => x.task === 'buy') && procMats(s).some(({ m }) => hasRoute(s, m))) posts.push({ task: 'buy', target: null });
  while (posts.length < n) posts.push({ task: 'transport', target: null });
  return posts.slice(0, n);
}

/** 「都で 2 人を雇う」の 1 手：足りない人数を雇って、その場で持ち場に付ける。雇えない（候補がいない）なら null */
export function capHireMove(s: P1State): Move | null {
  const n = hireNeed(s);
  if (!n || !has(s, 'hire')) return null;
  const pool = [...s.hirePool];
  if (pool.length < n) return null;
  const steps: Step[] = [];
  for (const p of openPosts(s, n)) {
    pool.sort((a, b) => aptitude(heroStats(b), p.task) - aptitude(heroStats(a), p.task));
    const hero = pool.shift()!;
    steps.push({ k: 'act', a: { k: 'hire', hero, task: p.task, target: p.target } });
  }
  const got = tasksDone(s.capital!);
  return moveOfPlan(s, manualPlan(steps), {
    id: 'cap:hire',
    stage: 'craft',
    title: t(`都で ${n} 人を雇って持ち場に付ける（信用 ${got} / ${CAPITAL.tasks}）`, `Hire ${n} in the capital and put them to work (trust ${got} / ${CAPITAL.tasks})`),
    why: t('人事の課題「都で 2 人を雇う」が済みます', 'Completes the HR task “Hire 2 in the capital”'),
  });
}

/**
 * 都の 2 幕の行（nextstep.ts から）：pick が null のとき部長をまとめて置く手（待機中の人を置く手より先）、
 * pick が人事のとき「都で 2 人を雇う」の 1 手（待機中の人を置く手のあと）。無ければ null（いままでの行）
 */
export function capAct2Line(s: P1State, capText: string, pick: DeptId | null | 'head'): NextStep | null {
  const m = pick === 'head' ? capHeadBatch(s) : pick === 'hr' ? capHireMove(s) : null;
  return m ? { kind: 'move', title: m.title, items: [{ label: m.why, st: 'todo' }, { label: capText, st: 'todo' }], go: { k: 'move', move: m } } : null;
}
