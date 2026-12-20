/**
 * 束 Q（W2A）：「次の一手」（手引きのあとも、いつも地図に 1 行）と、2 か月目の「買う人を雇おう」・「おかえり」の決まり。DOM なし・テストつき。
 * 中身は案内の束（W1A）の打ち手の層 planmoves.ts をそのまま使う（同じ決まりを 2 つ作らない）：
 *   1. 手引きのあいだ → 出さない（手引きのミッション）
 *   2. 買う人を雇おう（素材が減ってきた日から。研究 → 雇う → 置く）
 *   3. 資金がマイナス → 立て直す札（rescueui.ts）
 *   4. 打ち手の層のいちばん効く手（planMoves。押すと確かめの 1 枚：scm.ts の openMove）
 *   5. 効く手が無い（順調）→ 町の制覇までの残り（1 位 N / 2 か月・発表の準備 N / M）。月末ポーズなら「次の月へ」
 * 画面は uix/screens/nextline.ts（本体 main.ts は差し込むだけ）。
 */
import { t } from '../../i18n';
import { CAPITAL, SECTORS, TOP_STREAK, type DeptId, type Mat } from './data';
import { DEF } from '../defs';
import { clearGoal, gateToll, has, letterProgress, myShops, recipeOf, type P1State } from './model';
import { sectorDef, sectorState } from './company';
import { letterLocked } from './land';
import { digDue, idleBatchMove, planMoves, type Move } from './planmoves';
import { CAPITAL_ID, TASK_OF, capDue, capReady, capTaskPick, capitalLine, duelLast, flagshipOf, tasksDone } from './capital';
import { deptOpen } from './dept';
<<<<<<< HEAD
import { capBoostMove, capPrepMove, capSupplyMove, idleStalls } from './capgo';
=======
import { capPrepMove, capSupplyMove, idleStalls } from './capgo';
import { capAct2Line } from './capact2';
>>>>>>> origin/claude/q-w8cb
import { lampItems, lampsOf } from './goallamps';
import { surplusOf } from './surplus';

export type NextState = 'done' | 'booked' | 'todo';
export interface NextItem {
  label: string;
  st: NextState;
}
/** 押した先 */
export type NextGo =
  | { k: 'move'; move: Move }
  | { k: 'learn'; part: LearnPart }
  | { k: 'rescue' }
  | { k: 'month' }
  | { k: 'ranking' }
  | { k: 'chief' }
  /** 束 Q（W4C・W4D）：都の総力戦の札を開く／物語を読み返す（あゆみ） */
  | { k: 'capital' }
  | { k: 'ayumi' }
  /** 束 Q（所見 W5Q1-05）：関所へ寄る（開通の吹き出し）／ランドマップを開く */
  | { k: 'gate' }
  /** 束 Q（W7F・所見 W5Q4-02）：id があれば、その町を選んだ状態でランドマップを開く */
  | { k: 'land'; id?: string }
  /** 束 Q（所見 W5Q1-04）：発掘との出会いの途中：光っている荒れ地へ寄って吹き出しを開く／スキルツリーを開く */
  | { k: 'meet' }
  /** 束 Q（W3A）：余った資金の行き先の 1 枚 */
  | { k: 'surplus' }
  /** 束 Q（W5F・所見 W5Q2-06）：都の 2 幕の「社長の手」の画面（人事の登用・建築・方針…）。main.ts の capTaskOpen */
  | { k: 'capTask'; dept: DeptId }
  /** 束 Q（W5F）：都の止まっている所へ、手空きの人をまとめて置く（p1/capgo.ts の placeIdle） */
  | { k: 'capIdle' }
  /** 束 Q（W3H の 5 回目）：都の 3 幕へ（王者に挑む。次の締めから） */
  | { k: 'challenge' };
export interface NextStep {
  kind: 'learn' | 'rescue' | 'move' | 'goal';
  title: string;
  items: NextItem[];
  go: NextGo | null;
  /** 「次の一手：」を付けずに題だけ出す（物語を終えたあとの「Lime 復興 完了」。手ではなく、いまの状態の 1 行） */
  plain?: boolean;
}

/** 都が調査依頼状で閉じていて、その依頼状の発表を数える町（同じランク）にまだ出店していない町があれば、その町と依頼状の進み */
function capLetterTown(s: P1State): { id: string; name: string; got: number; need: number } | null {
  if (!s.land || !letterLocked(s, CAPITAL_ID)) return null;
  const p = letterProgress(s, sectorDef(CAPITAL_ID).tier);
  if (!p) return null;
  const tier = s.tier ?? 'C';
  const d = SECTORS.find((x) => x.tier === tier && x.id !== s.land!.cur && sectorState(s.land!, x.id) === 'open' && !letterLocked(s, x.id));
  return d ? { id: d.id, name: d.name, got: p[0], need: p[1] } : null;
}
const inTut = (s: Pick<P1State, 'tut'>) => typeof s.tut === 'number' && s.tut < 99;
/** 最初の 3 人のほかに雇った人がいる */
export const hiredSomeone = (s: Pick<P1State, 'staff'>) => s.staff.some((x) => ![10001, 10002, 10003].includes(x.hero));
export const hasBuyer = (s: Pick<P1State, 'staff'>) => s.staff.some((x) => x.task === 'buy');

// ---------------------------------------------------------------- 2 か月目：買う人を雇おう（もとの手引きの段 scm・recruit・hire）

export type LearnPart = 'skill' | 'hire' | 'staff';
/** 作っている物の素材が、2 ロットぶんを切った（工房が止まりそう） */
export function matsLow(s: P1State): boolean {
  const xs = s.slots.filter((sl) => sl.sku && sl.worker != null).map((sl) => sl.sku!);
  if (!xs.length) return false;
  return xs.some((x) => Object.entries(recipeOf(x)).some(([m, q]) => (s.mats[m as Mat] ?? 0) < (q ?? 0) * 2));
}
/**
 * 「買う人を雇おう」の会話を出す日：手引きを終え、お店があり、調達係がいない、まだ出していない。
 * きっかけは素材が減ってきた日（2 か月目の締めを過ぎても減らなければ、そこで）
 */
export function learnDue(s: P1State): boolean {
  if (inTut(s) || s.flags.learn || hasBuyer(s) || !myShops(s).length) return false;
  // 人を雇ったことのある会社（最初の 3 人のほかに誰かいる）には出さない：この会話は、はじめて人を雇う 2 か月目のための物。
  // 前は、調達係を置く前の新しい町・都（Legendary）でも「素材が減ってきたよ。研究 → 雇う → 置く の順に…」が出た（所見 W5Q1-07 の 11）
  if (hiredSomeone(s)) return false;
  const low = matsLow(s) || s.reports[s.reports.length - 1]?.bottleneck === 'buy';
  // 計画中（月末ポーズ）：1 か月目の締めのあと、素材が減っている（か、月次報告の細い所が ① 調達）なら、2 か月目の計画の最初に話す。
  // はじめは「次の月が動きだしてから」だったが、計画の 2 手を決めた直後に別の話（買う人を雇おう）が出て、雇うのが 1 か月遅れた（所見 W5Q2-03）
  if (s.monthPause) return s.reports.length >= 1 && low;
  return low || s.reports.length >= 2;
}
/** 流れの途中（会話を見たが、まだ調達係がいない） */
export const learnOn = (s: P1State) => s.flags.learn === 'go' && !hasBuyer(s);
/** いまの一歩：研究（人材の募集）→ 雇う → ① 調達に置く */
export const learnPart = (s: P1State): LearnPart => (!has(s, 'hire') ? 'skill' : !hiredSomeone(s) ? 'hire' : 'staff');
export function learnItems(s: P1State): NextItem[] {
  const p = learnPart(s);
  const st = (k: LearnPart): NextState => (k === p ? 'todo' : (['skill', 'hire', 'staff'] as LearnPart[]).indexOf(k) < (['skill', 'hire', 'staff'] as LearnPart[]).indexOf(p) ? 'done' : 'todo');
  return [
    { label: t('人材の募集を研究する（30 RP）', 'Research Recruiting (30 RP)'), st: st('skill') },
    { label: t('調達が得意な人を雇う', 'Hire someone good at buying'), st: st('hire') },
    { label: t('① 調達に置く', 'Assign to ① Buy'), st: st('staff') },
  ];
}

// ---------------------------------------------------------------- 次の一手

/** 町の制覇までの残り（R1-08）：1 位 N / 2 か月・発表の準備（お題）N / M */
export function goalItems(s: P1State): NextItem[] {
  // 束 Q（W3A）：手引きのあとは「3 つの灯」（1 位を取る・1 位を守る・研究成果を発表する）
  const lp = lampsOf(s);
  if (lp) return lampItems(lp);
  const g = clearGoal(s);
  const out: NextItem[] = [{ label: t(`続けて 1 位 ${Math.min(g.streak, TOP_STREAK)}/${TOP_STREAK}`, `#1 streak ${Math.min(g.streak, TOP_STREAK)}/${TOP_STREAK}`), st: g.top ? 'done' : 'todo' }];
  if (g.all > 0) out.push({ label: g.present ? t('研究成果を発表した', 'Findings presented') : t(`お題 ${g.got}/${g.all}`, `Targets ${g.got}/${g.all}`), st: g.present ? 'done' : g.got >= g.all ? 'booked' : 'todo' });
  return out;
}

/** いまの「次の一手」（手引きのあいだは null） */
export function nextStep(s: P1State, moves: (s: P1State) => Move[] = (x) => planMoves(x, 3)): NextStep | null {
  if (inTut(s)) return null;
  if (learnOn(s)) {
    const part = learnPart(s);
    // 題は、いまの一歩（所見 W5Q1-07 の 4：雇ったあとも「買う人を雇う」のままで、押すと配置の画面が開いた）
    const title = part === 'skill' ? t('人材の募集を研究する', 'Research Recruiting') : part === 'hire' ? t('買う人を雇う', 'Hire a buyer') : t('雇った人を ① 調達に置く', 'Assign your hire to ① Buy');
    return { kind: 'learn', title, items: learnItems(s), go: { k: 'learn', part } };
  }
  if (s.money < 0) return { kind: 'rescue', title: t('資金を立て直す', 'Get funds back on track'), items: [{ label: t('資金がマイナスです', 'Funds are below zero'), st: 'todo' }], go: { k: 'rescue' } };
  // 束 Q（W4D）：物語を終えたあとは、読み返す口（会社はそのまま続けられる）
  if (s.finale?.done) return { kind: 'goal', title: t('Lime 復興 完了', 'Lime restored'), items: [{ label: t('物語を「あゆみ」で読み返す', 'Reread the story in Your Journey'), st: 'done' }], go: { k: 'ayumi' }, plain: true };
  // 束 Q（所見 W5Q1-04 の 2 回目）：発掘との出会いの途中（手紙のあと、光っている荒れ地を押してもらう段 → 掘ったあと、スキルツリーを開く段）。
  // 地図のマインちゃんの一言だけが案内だったので、行だけに従う人は 26 か月たっても掘らなかった（研究ポイントも発表のお題も増えない）。行がそこへ連れていく
  const meet = s.flags.digMeet;
  const meetDig = !!s.dig && !s.digRun && (meet === 'tap' || meet === 'open');
  if (meetDig && !s.monthPause) return { kind: 'goal', title: t('光っている荒れ地を掘る', 'Dig at the glowing wasteland'), items: [{ label: t('荒れ地を押して「⛏ 発掘する」', 'Tap the wasteland, then “⛏ Dig”'), st: 'todo' }], go: { k: 'meet' } };
  if (meet === 'skill') return { kind: 'goal', title: t('スキルツリーで研究パネルを開く', 'Open a research panel in the skill tree'), items: [{ label: t('掘って貯めた研究ポイントで、新しい力を開く', 'Spend the research points you dug up'), st: 'todo' }], go: { k: 'meet' } };
  const msAll = moves(s).filter((m) => m.id !== 'dig' || !s.digRun);
  // 計画中（月末ポーズ）は「掘る」を行に出さない：掘り始めると月が始まるので、計画の手が先（行の下に「月が始まったら掘る」と知らせる）。
  // 1 位を守って発表を待つ月は、打ち手の層の先頭が「掘る」になる。計画中もそれを行に出すと、計画の手を 1 つも打てないまま月が始まる
  const ms = s.monthPause ? msAll.filter((m) => m.id !== 'dig') : msAll;
  // 束 Q（W4C）：都では、いまの幕が次の一手（1 幕 旗を立てる → 2 幕 11 部門 → 3 幕 王者との 3 か月）。その下に、いま効く手を 2 つまで
  const cap = capitalLine(s);
  // （都でも、工房とお店がまだ無いあいだは、立ち上げの手が先：旗艦店は工房のあとでないと建てられない。所見 W5Q1-08）
  if (cap && ms[0]?.src !== 'setup') {
    // 束 Q（所見 W5Q1-09）：3 幕は、今月のカードを出すまでが「都の総力戦」。出したあと（と、王者に勝ったあと）は、都の売上を伸ばす手・発表の準備が次の一手
    //（カードだけでは届かないとき、何をすればよいかが出ていなかった：札は「カードを出す」としか言わない）
    const c = s.capital;
    const duel = c?.act === 3 && !c.won ? c.duel : null;
    const last = duelLast(s);
    const gap: NextItem[] = duel && last && !last.win ? [{ label: t(`先月は王者まで あと ${last.gap.toLocaleString('en-US')} G`, `Last month: ${last.gap.toLocaleString('en-US')} G short of the champion`), st: 'todo' }] : [];
    // 束 Q（W5F）：止まっている所（職人・調達係・店員がいない）に手空きの人がいれば、まとめて置くのが先（3 幕は今月のカードのあと）。
    // 都に着くと 10 人ほどが手空きになり、行が幕の手だけを出していたので、都の売上が 0 G の月が続いた（通しの確かめ）
    // 束 Q（W3H の 7 回目）：3 幕のあいだも、作業台が素材切れで止まっていれば、素材を直す手が 1 番目（カード・幕の手は 2 番目）
    // 束 Q（W8C）：ただし今月のカードがまだなら、カードが先（ひと月に 1 手しか打たない人は、素材の手でカードを出しそびれて、その月を落としていた）
    const sup = duel && !duel.card ? null : capSupplyMove(s);
    if (sup) return { kind: 'move', title: sup.title, items: [{ label: sup.why, st: 'todo' }, { label: cap.text, st: duel && !duel.card ? 'todo' : 'booked' }], go: { k: 'move', move: sup } };
<<<<<<< HEAD
    // 束 Q（W8C・所見 W5Q4-07）：1 幕は旗艦店が先（旗艦店が開いて援軍が届くまで 2 幕が始まらない。人を置く手・工房の手はそのあと）
    const flagFirst = c?.act === 1 && !flagshipOf(s);
    if (c && c.act < 4 && !(duel && !duel.card) && !flagFirst) {
      // 束 Q（W8C）：都の売上は作る数で頭打ちになる。作業台の投資・職人・工房の建て替えを 1 手にまとめて、人を 1 人ずつ置く手より先に
      const bo = capBoostMove(s);
      if (bo) {
        // 2 幕の信用がそろったあと（準備のあいだ）は、2 行目に「王者に挑む（N%）」。待ちの上限に来ていれば「押さなくても、次の締めで始まる」
        const ready = c.act === 2 && tasksDone(c) >= CAPITAL.tasks && !c.go;
        const second: NextItem = ready
          ? capDue(c)
            ? { label: t('押さなくても、次の締めで始まる', 'Starts at the next close anyway'), st: 'todo' }
            : { label: t(`王者に挑む（王者の売上の ${Math.round(capReady(s) * 100)}%）`, `Challenge the champion (${Math.round(capReady(s) * 100)}% of their sales)`), st: 'todo' }
          : (gap[0] ?? { label: cap.text, st: c.act === 3 ? 'booked' : 'todo' });
        return { kind: 'move', title: bo.title, items: [{ label: bo.why, st: 'todo' }, second], go: { k: 'move', move: bo } };
      }
=======
    const hb = c?.act === 2 && capAct2Line(s, cap.text, 'head'); // 束 Q（W8C-B）：2 幕は、部長のいない部門に部長をまとめて置く手が先頭
    if (hb) return hb;
    if (c && c.act < 4 && !(duel && !duel.card)) {
>>>>>>> origin/claude/q-w8cb
      // 束 Q（W3H の 4 回目・所見 W5Q3-11）：空いている持ち場に、待機中の人をまとめて置く（雇った人・前の町から来た人が待機中のまま残らない）
      const bm = idleBatchMove(s);
      if (bm) return { kind: 'move', title: bm.title, items: [{ label: bm.why, st: 'todo' }], go: { k: 'move', move: bm } };
      const idle = idleStalls(s);
      if (idle.length) {
        const n = idle.length;
        const title = n === 1 ? idle[0].title : t(`待機中の人を、止まっている ${n} か所に置く`, `Put idle staff at ${n} stalled spots`);
        return { kind: 'move', title, items: idle.slice(0, 3).map((m) => ({ label: m.why, st: 'todo' as NextState })), go: n === 1 ? { k: 'move', move: idle[0] } : { k: 'capIdle' } };
      }
    }
    if (c?.act === 3 && (c.won || duel?.card) && ms.length) {
      // 束 Q（W5F・所見 W5Q2-07）：先月の自社の売上の細い所（月次報告の ①〜④）の手を先に。売上が頭打ちだと、カードを替えても数えは同じ
      const jam = s.reports[s.reports.length - 1]?.bottleneck;
      const top = (jam && ms.find((m) => m.stage === jam)) || ms[0];
      const head: NextItem[] = c.won ? [{ label: cap.text, st: 'booked' }] : gap.length ? gap : [{ label: cap.text, st: 'booked' }];
      const list = [...head, ...(top.why ? [{ label: top.why, st: 'todo' as NextState }] : []), ...ms.filter((m) => m !== top).slice(0, 2).map((m) => ({ label: m.title, st: 'todo' as NextState }))].slice(0, 3);
      return { kind: 'move', title: top.title, items: list, go: { k: 'move', move: top } };
    }
    // 束 Q（W5F・所見 W5Q2-06）：2 幕は、残っている「社長の手」のうちいちばん早く済む物が題（押すとその画面）。前は「都の総力戦：2 幕…」のままで、押すと札が開くだけだった
    const pick = c?.act === 2 ? capTaskPick(s, (d) => deptOpen(s, d)) : null;
    const a2 = pick === 'hr' && capAct2Line(s, cap.text, pick); // 束 Q（W8C-B）：「都で 2 人を雇う」は 1 手で雇って持ち場へ（p1/capact2.ts）
    if (a2) return a2;
    if (pick && c) {
      const T = TASK_OF[pick];
      const n = `${tasksDone(c)} / ${CAPITAL.tasks}`;
      return { kind: 'goal', title: t(`${T.what()}（信用 ${n}）`, `${T.what()} (trust ${n})`), items: [{ label: T.how(), st: 'todo' }, { label: cap.text, st: 'todo' }], go: { k: 'capTask', dept: pick } };
    }
    // 2 幕の信用がそろった：3 幕は都の売上の勝負。束 Q（W3H の 5 回目）：都の売上が王者の 85% に届くまでは、工程を太くする手が先頭
    //（「王者に挑む」は 2 番目。都の画面の 3 幕の入口でも押せる）。届いた・打てる手が無いなら「王者に挑む」が先頭（押すと次の締めから 3 幕）
    if (c?.act === 2 && tasksDone(c) >= CAPITAL.tasks) {
      // 束 Q（W3H の 5 回目の直し）：割合は 3 幕の王者（手を打って売上が上がる）に対して。待ちの上限に来たら「王者に挑む」が先頭（押さなくても次の締めで始まる）
      const due = !c.go && capDue(c);
      const prep = due ? null : capPrepMove(s);
      const pct = Math.round(capReady(s) * 100);
      const dare: NextItem = { label: c.go ? t('次の締めから王者との 3 か月', 'Champion showdown from the next close') : t(`王者に挑む（王者の売上の ${pct}%）`, `Challenge the champion (${pct}% of their sales)`), st: c.go ? 'booked' : 'todo' };
      if (prep) return { kind: 'move', title: prep.title, items: [{ label: prep.why, st: 'todo' }, dare], go: { k: 'move', move: prep } };
      if (!c.go) return { kind: 'goal', title: t(`王者に挑む（王者の売上の ${pct}%）`, `Challenge the champion (${pct}% of their sales)`), items: [due ? { label: t('押さなくても、次の締めで始まる', 'Starts at the next close anyway'), st: 'todo' } : { label: cap.text, st: 'done' }], go: { k: 'challenge' } };
      if (ms.length) {
        const top = ms[0];
        return { kind: 'move', title: top.title, items: [dare, ...(top.why ? [{ label: top.why, st: 'todo' as NextState }] : [])], go: { k: 'move', move: top } };
      }
    }
    const items: NextItem[] = [{ label: cap.text, st: cap.act >= 4 ? ('done' as NextState) : ('todo' as NextState) }, ...gap, ...ms.slice(0, 2).map((m) => ({ label: m.title, st: 'todo' as NextState }))].slice(0, 3);
    const title = duel && !duel.card ? t('都の総力戦：今月のカードを出す', 'Capital showdown: play this month’s card') : t(`都の総力戦：${cap.title}`, `Capital showdown: ${cap.title}`);
    return { kind: 'goal', title, items, go: { k: 'capital' } };
  }
  // 束 Q（所見 W5Q1-05）：町を制覇したあとは、次の町への道が次の一手（関所を開く → ランドマップで町を選ぶ）。その下に、いま効く手を 2 つまで
  if (s.cleared && !cap) {
    const more: NextItem[] = ms.slice(0, 2).map((m) => ({ label: m.title, st: 'todo' as NextState }));
    if (!s.gateOpen && !s.land) {
      const toll = gateToll(s);
      return { kind: 'goal', title: t('関所を開いて、次の町へ', 'Open the gate to the next town'), items: [{ label: t(`通行料 ${toll.toLocaleString('en-US')} G${s.money < toll ? `（あと ${(toll - Math.floor(s.money)).toLocaleString('en-US')} G）` : ''}`, `Toll ${toll.toLocaleString('en-US')} G${s.money < toll ? ` (${(toll - Math.floor(s.money)).toLocaleString('en-US')} G short)` : ''}`), st: s.money >= toll ? ('booked' as NextState) : ('todo' as NextState) }, ...more], go: { k: 'gate' } };
    }
    // 束 Q（W3H の 4 回目）：都が調査依頼状で閉じているあいだは、依頼状を得る町（同じランクのまだ出店していない町）を題に
    //（前は「次の町を選ぶ」だけで、ランドマップの頭は「いま打つ手は無い」と食いちがった。所見 W5Q3 の付録）
    const lt = capLetterTown(s);
    // 束 Q（W7F・所見 W5Q4-02）：題は「◯◯に進出する」だけ。依頼状の数は札の 1 行へ。押すと、その町を選んだランドマップ
    if (lt) return { kind: 'goal', title: t(`${lt.name}に進出する`, `Expand to ${lt.name}`), items: [{ label: t('この町は制覇しました', 'This town is conquered'), st: 'done' as NextState }, { label: t(`都の調査依頼状 ${lt.got} / ${lt.need}`, `Capital survey requests ${lt.got} / ${lt.need}`), st: 'todo' as NextState }, ...more].slice(0, 3), go: { k: 'land', id: lt.id } };
    return { kind: 'goal', title: t('ランドマップで、次の町を選ぶ', 'Pick the next town on the land map'), items: [{ label: t('この町は制覇しました', 'This town is conquered'), st: 'done' as NextState }, ...more], go: { k: 'land' } };
  }
  // 束 Q（W3A・R1-09）：1 位は守ったのに発表がまだ（発表待ち）：「あと お題 N つ：荒れ地へ」（案内の層の発表への手 stage 'goal' へ）
  // 束 Q（通しの確かめ 2 回目）：行の題は、する事そのもの（「◯◯を掘る（あと お題 N つ）」）。はじめは「あと お題 N つ：荒れ地へ」だけで、
  // 発表への手が上の 3 つに無いときは、いちばん上の別の手（お店を建てる ほか）へ飛んでいた。行だけに従う人は、1 位を 9 か月守っても掘らず、26 か月で制覇できなかった
  const lp = lampsOf(s);
  if (lp?.wait && lp.left > 0) {
    const gm = ms.find((m) => m.stage === 'goal');
    if (gm) return { kind: 'goal', title: t(`${gm.title}・お題 あと ${lp.left}`, `${gm.title} · ${lp.left} targets left`), items: lampItems(lp), go: { k: 'move', move: gm } };
    // 打てる手が 1 つも無い：荒れ地へ寄る（吹き出しから掘る・許可を申請する）。計画の手があるときは、下のふつうの次の一手へ（行の下に「月が始まったら掘る」）
    if (!ms.length) return { kind: 'goal', title: t(`荒れ地へ・お題 あと ${lp.left}`, `To the wasteland · ${lp.left} targets left`), items: lampItems(lp), go: s.dig ? { k: 'meet' } : { k: 'ranking' } };
  }
  // 束 Q（W3A）：余っている資金（3 か月ぶんの費用＋いちばん高い次の一手をこえた分）の行
  const spare = surplusOf(s, Math.max(0, ...ms.map((m) => m.cost.money)));
  const spareItem: NextItem[] = spare > 0 ? [{ label: t(`余っている資金 ${spare.toLocaleString('en-US')} G`, `Spare funds ${spare.toLocaleString('en-US')} G`), st: 'todo' }] : [];
  if (ms.length) {
    const top = ms[0];
    const items: NextItem[] = ms.slice(1, 3).map((m) => ({ label: m.title, st: 'todo' as NextState }));
    // 束 Q（所見 W5Q1-04）：計画中は、月が始まったあとの「今月の発掘」を先に知らせる（掘り始めると月が始まるので、計画の手が先）
    const digSoon = !!s.monthPause && (meetDig || msAll.some((m) => m.id === 'dig') || digDue({ ...s, monthPause: false } as P1State));
    const list = [...(top.why ? [{ label: top.why, st: 'todo' as NextState }] : []), ...items].slice(0, digSoon ? 2 : 3);
    if (digSoon) list.push({ label: t('月が始まったら荒れ地を掘る', 'Once the month starts, dig at a wasteland'), st: 'todo' });
    return { kind: 'move', title: top.title, items: list.concat(spareItem), go: { k: 'move', move: top } };
  }
  // 束 Q（所見 W5Q1-06）：打てる手が無く、最初の建物が工事中：「完成を待つ（あと N 日）」。時間が止まっていれば、押すと月が始まる
  const wait = !myShops(s).length ? s.buildings.filter((b) => b.owner === 'me' && b.left > 0).sort((a, b) => a.left - b.left)[0] : undefined;
  if (wait) {
    const nm = DEF[wait.id]?.name ?? wait.id;
    const days = Math.max(1, Math.ceil(wait.left));
    return { kind: 'goal', title: t(`${nm}の完成まで あと ${days} 日`, `${nm} done in ${days} days`), items: s.monthPause ? [{ label: t('時間を進める', 'Let time run'), st: 'todo' as NextState }] : [], go: s.monthPause ? { k: 'month' } : null, plain: true };
  }
  // 打てる手が無く、お金が余っている：行き先を選ぶ 1 枚へ（月末ポーズのあいだは次の月が先）
  if (spare > 0 && !s.monthPause) return { kind: 'goal', title: t(`余った資金 ${spare.toLocaleString('en-US')} G の行き先を選ぶ`, `Choose where spare ${spare.toLocaleString('en-US')} G goes`), items: goalItems(s), go: { k: 'surplus' } };
  const g = clearGoal(s);
  const items = goalItems(s);
  if (s.monthPause) return { kind: 'goal', title: t('次の月へ進む', 'Start the next month'), items, go: { k: 'month' } };
  if (g.top && !g.present && g.got >= g.all && g.all > 0) return { kind: 'goal', title: t('町の長に研究成果を発表する', 'Present findings to the town head'), items, go: { k: 'chief' } };
  return { kind: 'goal', title: t('町の制覇まで', 'Toward conquering the town'), items, go: { k: 'ranking' } };
}

// ---------------------------------------------------------------- おかえり（R3-19・R1-18）

/** 前に閉じてから、この長さ（ミリ秒）たって開いたら「おかえり」 */
export const AWAY_MS = 30 * 60 * 1000;
/** 前回の記録（セーブの外。localStorage に 1 行）：閉じた時刻・月・順位 */
export interface AwayMark {
  at: number;
  rep: number;
  rank: number | null;
}
export const awayMark = (s: P1State, now: number): AwayMark => ({ at: now, rep: s.reports.length, rank: s.reports[s.reports.length - 1]?.rank ?? null });
/** おかえりの 1 行（前回からの変化。無ければ null）。next：次の一手の題 */
export function welcomeText(s: P1State, prev: AwayMark | null, now: number, next: string | null): string | null {
  if (!prev || now - prev.at < AWAY_MS || inTut(s)) return null;
  const rank = s.reports[s.reports.length - 1]?.rank ?? null;
  const ch = rank != null && prev.rank != null && rank !== prev.rank ? t(`（${prev.rank} 位 → ${rank} 位）`, ` (#${prev.rank} → #${rank})`) : rank != null ? t(`（いま ${rank} 位）`, ` (now #${rank})`) : '';
  return next ? t(`おかえりなさい${ch}。次の一手：${next}`, `Welcome back${ch}. Next move: ${next}`) : t(`おかえりなさい${ch}。`, `Welcome back${ch}.`);
}
