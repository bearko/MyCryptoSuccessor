/**
 * 束 Q（W2D）：節目の祝いの見せ方（音・振動・お祝いの札・花火の音・町に着いた見せ場）。決まりは p1/cheer.ts（DOM なし）、札の見た目は uix/screens/cheer.ts。
 * 本体（p1/main.ts）からは、cheerInit を 1 回と、場面ごとに 1 行（cheerSfx・cheerHire・cheerDept・cheerTrophy・cheerFirstSale・cheerAreaTop・townShow）。
 */
import { t } from '../../i18n';
import { fxSound, playFx, FX_PAL, rampOf } from '../fx/layer';
import { coinsFly } from '../uix/fx';
import { vibrate } from '../uix/parts';
import { isCalm, prefs } from '../uix/prefs';
import { uxSfx } from '../uix/sound';
import { uxw } from '../uix/screens/w-slots';
import { ARRIVE_MS, CHEER, FIREWORK_RISE_MS, PLATE_MS, WIDE, cheerBuzz, cheerCard, cheerKey, cheerMark, cheerSe, cutShort, newRun, type CheerKind } from './cheer';
import { DEPT, SECTORS, type DeptId, type Tier } from './data';
import { sectorDef } from './company';
import { chiefOf } from './digmeet';
import { crowned } from './land';
import type { P1State } from './model';
import { TONE_TEXT, toneOf } from './persona';
import type { TrophyDef } from './trophy';
import { heroIcon, heroName } from './ui';
import { lineOf } from './voice';

/** 本体が渡すもの */
export interface CheerHost {
  root: HTMLElement;
  s: () => P1State;
  save: () => void;
  /** 大きな札を出してよいか（会話・窓・報告・移動のあいだは待つ） */
  free: () => boolean;
  openTrophies: () => void;
  openDept: (d: DeptId) => void;
  openRanking: () => void;
  /** 上の帯の資金の札（はじめての売上の金貨が飛ぶ先） */
  money: () => Element | null;
  /** カメラ：広い見え方へ・自社の場所へ寄る（ms） */
  camWide: (k: number) => void;
  camHome: (ms: number) => void;
}
let H: CheerHost | null = null;
const run = newRun();

/** 本体から 1 回 */
export function cheerInit(h: CheerHost) {
  H = h;
  // 花火の絵がはじける時刻に、花火の音（束 Q・W2D：R5-06。前は花火の絵に音が無かった）
  fxSound.burst = (delay) => window.setTimeout(() => uxSfx('firework'), delay + FIREWORK_RISE_MS);
}

/** 場面の音と振動（段の表どおり）。中の段は続くと streak の段が上がる */
export function cheerSfx(k: CheerKind) {
  for (const p of cheerSe(k, performance.now(), run)) {
    if (p.at > 0) window.setTimeout(() => uxSfx(p.name, p.step != null ? { step: p.step } : undefined), p.at);
    else uxSfx(p.name, p.step != null ? { step: p.step } : undefined);
  }
  const b = cheerBuzz(k);
  if (b && CHEER[k].tier !== 'big') vibrate([...b]);
}

/** 会話・窓が無くなってから出す（400ms ごとに見る。15 秒で諦めて出す） */
/**
 * 大きな札は、会話・窓・報告・移動・進出のひと続き（災害の演出 → 章の場面 → 到着の案内）が終わるまで待つ。
 * 待ちきれずに出すことはしない（災害の演出の上に「新しい部門」の札が重なり、押すと裏で画面が開いて、章の場面が出なくなっていた）。
 * 10 分待っても空かなければ、その札は出さない（お祝いなので、遊びは止まらない）
 */
const FREE_TRIES = 1500;
function whenFree(fn: () => void, tries = 0) {
  if (!H) return;
  if (H.free()) fn();
  else if (tries < FREE_TRIES) window.setTimeout(() => whenFree(fn, tries + 1), 400);
}
const open = () => !!H?.root.querySelector('.uxw-cel');

// ---------------------------------------------------------------- 偉人が仲間になる

/** blip の声（名前から。案内役の 3 番は使わない） */
const voiceNo = (name: string) => {
  const v = [...name].reduce((a, c) => (a + (c.codePointAt(0) ?? 0)) % 997, 0) % 10;
  return v === 3 ? 4 : v;
};
/** 採用のひと言：その人の声（あいさつのセリフ）。無ければ口調の型から（1 秒で読める長さ） */
export function hireLine(hero: number, salt: number): string {
  const x = lineOf(hero, 'greet', salt);
  // 英語の声（W5E）は字が多いので 56 字まで
  if (x && [...x].length <= (/[A-Za-z]/.test(x) ? 56 : 40)) return x;
  const tone = TONE_TEXT[toneOf(hero)];
  return tone.pre() + t('今日からよろしく！', 'glad to be on board!');
}
/**
 * 雇った：その月のはじめての採用なら、立ち絵（いまの 2 倍）と本人のひと言の札（3.2 秒・押せば閉じる・止めない）。
 * 返り値：札を出した（呼ぶ側は「仲間になりました」のお知らせを出さない）
 */
export function cheerHire(hero: number): boolean {
  const h = H;
  if (!h || !uxw.celebrate || open()) return false;
  const s = h.s();
  const key = cheerKey('hire', { month: s.reports.length });
  if (!cheerCard(s, key)) return false;
  cheerMark(s, key);
  h.save();
  const name = heroName(hero);
  cheerSfx('hire');
  uxw.celebrate({ host: h.root, kind: 'hire', tape: t('採用', 'Hired'), title: t(`${name}が仲間になった！`, `${name} joined!`), face: heroIcon(hero, 64), faceScale: 3, who: name, say: hireLine(hero, s.day), voice: voiceNo(name), stamp: t('採用', 'Hired'), auto: 3200 });
  return true;
}

// ---------------------------------------------------------------- 新しい部門

/** 部門が開いて「できるようになること」（2 行） */
export const DEPT_CAN: Partial<Record<DeptId, () => [string, string]>> = {
  sales: () => [t('他店との[[交渉]]と、新しい[[販路]]', '[[Deals]] with rival stores and new [[channels]]'), t('部長に[[提案]]を任せられる', 'Leave [[proposals]] to the head')],
  accounting: () => [t('[[決算書]]で、もうけの中身が見える', 'See profits in the [[statements]]'), t('[[税]]と[[節税]]の手が打てる', 'Manage [[tax]] and [[savings]]')],
  general: () => [t('[[職場の環境]]を整えられる', 'Improve the [[workplace]]'), t('[[福利厚生]]で人が辞めにくい', '[[Benefits]] keep people longer')],
  support: () => [t('お客さんの[[問い合わせ]]に答える', 'Answer customer [[inquiries]]'), t('[[顧客満足度]]で炎上を防ぐ', 'Prevent backlash with [[satisfaction]]')],
  legal: () => [t('[[契約]]と[[特許]]で守りを固める', 'Secure [[contracts]] and [[patents]]'), t('[[M&A]]と[[争い]]に手が打てる', 'Handle [[M&A]] and [[disputes]]')],
};
/** 新しい部門が開いた：部門の色の札・できるようになること 2 行・主のキー「開く」（その部門の画面へ）。返り値：札を出す（呼ぶ側の今の帯は出さない） */
export function cheerDept(d: DeptId): boolean {
  const h = H;
  if (!h || !uxw.celebrate) return false;
  const s = h.s();
  const key = cheerKey('dept', { id: d });
  if (!cheerCard(s, key)) return false;
  cheerMark(s, key);
  h.save();
  const def = DEPT[d];
  whenFree(() => {
    cheerSfx('dept');
    uxw.celebrate!({
      host: h.root,
      kind: 'dept',
      modal: true,
      color: def.color,
      tape: t('新しい部門', 'New department'),
      title: def.name,
      icon: 'flag',
      stamp: t('開設', 'Opened'),
      lines: DEPT_CAN[d]?.() ?? [def.note, t('スキルツリーに新しい枝', 'A new branch in the skill tree')],
      who: t('マインちゃん', 'Mine-chan'),
      say: t(`${def.name}が開いたよ！ さっそく見てみよう。`, `${def.name} is open! Let’s take a look.`),
      voice: 3,
      main: { label: t('開く', 'Open'), fn: () => h.openDept(d) },
    });
    // 部門の色の花火（音は、はじける時刻に fx の側で）
    if (!isCalm()) playFx('firework-burst', innerWidth / 2, innerHeight * 0.28, { palette: rampOf(def.color), opts: { core: FX_PAL.core }, delay: 200, seed: d.length * 7 });
  });
  return true;
}

// ---------------------------------------------------------------- トロフィー

/**
 * トロフィー：はじめての 1 つは札（押すと棚へ）。2 つ目からは今の帯（押すと棚へ：cheerTrophyTap）。
 * done：札を閉じた（次のトロフィーへ）。返り値：札を出した
 */
export function cheerTrophy(d: TrophyDef, done: () => void): boolean {
  const h = H;
  if (!h || !uxw.celebrate) return false;
  const s = h.s();
  if (!cheerCard(s, 'trophy')) return false;
  cheerMark(s, 'trophy');
  h.save();
  cheerSfx('trophy');
  uxw.celebrate({
    host: h.root,
    kind: 'trophy',
    modal: true,
    tape: t('トロフィー', 'Trophy'),
    title: d.name(),
    icon: 'trophy',
    stamp: t('獲得', 'Earned'),
    lines: [d.cond()],
    who: t('マインちゃん', 'Mine-chan'),
    say: t('はじめてのトロフィー！ 棚に飾っておくね。', 'Your first trophy! I’ll put it on the shelf.'),
    voice: 3,
    main: { label: t('棚を見る', 'View shelf'), fn: () => h.openTrophies() },
    onClose: done,
  });
  if (!isCalm()) playFx('firework-burst', innerWidth / 2, innerHeight * 0.26, { palette: FX_PAL.gold, opts: { core: FX_PAL.core }, delay: 150, seed: 3 });
  return true;
}
/** トロフィーの帯（2 つ目から）：押すと棚へ */
export function cheerTrophyTap(e: HTMLElement) {
  e.style.cursor = 'pointer';
  e.setAttribute('role', 'button');
  e.addEventListener('click', () => {
    e.remove();
    H?.openTrophies();
  });
}

// ---------------------------------------------------------------- はじめての売上（手引きの中。文と段は変えない）

/** 売れた瞬間：お店から資金の札へ金貨が飛び、札「はじめての売上！」。札が消えてから then（手引きの次の一言） */
export function cheerFirstSale(from: Element | null, then: () => void) {
  const h = H;
  const s = h?.s();
  if (!h || !s || !uxw.celebrate || !cheerCard(s, 'firstSale')) return then();
  cheerMark(s, 'firstSale');
  h.save();
  const r = from?.getBoundingClientRect();
  const m = h.money()?.getBoundingClientRect();
  if (r && m) coinsFly({ x: r.left + r.width / 2, y: r.top + r.height / 3 }, { x: m.left + m.width / 2, y: m.top + m.height / 2 }, 10, () => uxSfx('deposit'));
  window.setTimeout(
    () => {
      cheerSfx('firstSale');
      uxw.celebrate!({
        host: h.root,
        kind: 'firstSale',
        tape: t('売上', 'Sales'),
        title: t('はじめての売上！', 'Your first sale!'),
        icon: 'coin',
        stamp: t('達成', 'Done'),
        who: t('マインちゃん', 'Mine-chan'),
        say: t('売れた！ お金が[[資金]]に入ったよ。', 'Sold! The money went into your [[funds]].'),
        voice: 3,
        auto: 2600,
        onClose: then,
      });
      if (!isCalm()) playFx('firework-burst', innerWidth / 2, innerHeight * 0.3, { palette: FX_PAL.gold, opts: { core: FX_PAL.core }, delay: 100, seed: 5 });
    },
    isCalm() ? 0 : 520,
  );
}

// ---------------------------------------------------------------- エリア 1 位になった月

/**
 * 月次報告を閉じたあと：その町ではじめて 1 位を取った月なら、札（止める）＋花火。2 か月目からは小さな札（止めない）。
 * 返り値：札を出した（閉じたら then）
 */
export function cheerAreaTop(then: () => void): boolean {
  const h = H;
  if (!h) return false;
  const s = h.s();
  const last = s.reports[s.reports.length - 1];
  if (!last || last.rank !== 1) return false;
  const town = sectorDef(s.sector ?? 'c1').name;
  const key = cheerKey('areaTop', { sector: s.sector ?? 'c1' });
  if (cheerCard(s, key) && uxw.celebrate) {
    cheerMark(s, key);
    h.save();
    cheerSfx('areaTop');
    uxw.celebrate({
      host: h.root,
      kind: 'areaTop',
      modal: true,
      tape: town,
      title: t('エリア 1 位！', 'Top of the area!'),
      icon: 'crown',
      stamp: t('1 位', '#1'),
      lines: [t('来月も 1 位なら、[[研究成果の発表]]で制覇', 'Stay #1 next month and [[present findings]] to conquer')],
      who: t('マインちゃん', 'Mine-chan'),
      say: t(`${town}でいちばんの会社になったよ！`, `You’re the top company in ${town}!`),
      voice: 3,
      main: { label: t('ランキングを見る', 'Open ranking'), fn: () => h.openRanking() },
      onClose: then,
    });
    if (!isCalm()) {
      playFx('firework-burst', innerWidth * 0.35, innerHeight * 0.24, { palette: FX_PAL.gold, opts: { core: FX_PAL.core }, delay: 150, seed: 9 });
      playFx('firework-burst', innerWidth * 0.65, innerHeight * 0.2, { palette: FX_PAL.party, opts: { core: FX_PAL.core }, delay: 700, seed: 4 });
    }
    return true;
  }
  if ((last.streak ?? 0) >= 2) {
    uxw.cheerMini?.({ host: h.root, icon: 'crown', text: t(`${last.streak} か月続けて[[1 位]]！`, `[[#1]] for ${last.streak} months!`), ms: 3500, go: () => h.openRanking() });
    cheerSfx('present');
  }
  return false;
}

// ---------------------------------------------------------------- 制覇の短い版（R5-08）

/** この発表の制覇が、何個目か（いまの町を除いて、制覇した町の数 + 1） */
export function conquestNth(s: P1State): number {
  return SECTORS.filter((x) => x.id !== (s.sector ?? 'c1') && crowned(s, x.id)).length + 1;
}
/** 制覇のカットインを短くするか（3 つ目の町から・設定の「演出の長さ：短く」は 1 回目から） */
export const cutShortNow = (s: P1State) => cutShort(conquestNth(s), prefs.cut);

// ---------------------------------------------------------------- 新しい町に着いた見せ場（R10-13）

const RANK_COLOR: Record<Tier, string> = { C: '#c8c8c8', U: '#5fd18a', R: '#5fa8ff', E: '#c27bff', L: '#ffb81f' };
const RANK_NAME: Record<Tier, string> = { C: 'Common', U: 'Uncommon', R: 'Rare', E: 'Epic', L: 'Legendary' };
/** 町のひとこと（町の個性から：特産・大きさ・坂・商売敵） */
export function townLine(id: string): string {
  const p = sectorDef(id).profile;
  if (p.cheap?.length) return t('特産の素材が安く手に入る町', 'A town with cheap local materials');
  if ((p.homes ?? 1) > 1.1) return t('家が多い、にぎやかな町', 'A busy town with many homes');
  if ((p.haul ?? 1) > 1.05) return t('坂が多く、運ぶのに時間がかかる町', 'A hilly town where hauling is slow');
  if ((p.rivalMul ?? 1) > 1.05) return t('商売敵が手ごわい町', 'A town with tough rivals');
  if ((p.ads ?? 1) > 1.05) return t('宣伝がよく効く町', 'A town where ads work well');
  return t('まだ誰も知らない商機がある町', 'A town with chances no one has found');
}
/** いま見せ場を出している町（2 回目の呼び出しは通す） */
let shownTown = '';
/**
 * 新しい町に着いた（arrive の頭で 1 行）：地図を広い見え方から自社の場所へ寄せ（1.7 秒）、町の名札が出て消える。押せば飛ばせる。
 * 動きを減らす設定では名札だけ。章の題のカードが出ていれば、カードが消えてから。then：着いた案内へ（同じ arrive をもう一度呼ぶ）。
 * 返り値：見せ場を始めた（呼ぶ側は then を待つ）
 */
export function townShow(target: string, then: () => void): boolean {
  const h = H;
  if (!h || !uxw.townPlate || shownTown === target) {
    shownTown = '';
    return false;
  }
  shownTown = target;
  const def = sectorDef(target);
  const go = () => {
    const calm = isCalm();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      then();
    };
    if (!calm) {
      h.camWide(WIDE);
      h.camHome(ARRIVE_MS);
    } else h.camHome(1);
    const chief = chiefOf(target);
    uxSfx('open');
    uxw.townPlate!({
      host: h.root,
      name: def.name,
      rank: RANK_NAME[def.tier],
      color: RANK_COLOR[def.tier],
      line: townLine(target),
      face: chief != null ? heroIcon(chief, 64) : null,
      ms: calm ? PLATE_MS : ARRIVE_MS + 600,
      onSkip: () => {
        h.camHome(1);
        finish();
      },
    });
    window.setTimeout(finish, calm ? PLATE_MS : ARRIVE_MS + 600);
  };
  // 章の題のカードが出ていれば、消えてから
  const wait = (n = 0) => (h.root.querySelector('.uxs-title') && n < 40 ? window.setTimeout(() => wait(n + 1), 300) : go());
  wait();
  return true;
}

// ---------------------------------------------------------------- 確かめ用の口（撮影・点検の道具から。ゲームの記録は変える＝本番と同じ道）
if (typeof window !== 'undefined')
  (window as unknown as { islandCheer: unknown }).islandCheer = {
    hire: (hero: number) => cheerHire(hero),
    dept: (d: DeptId) => cheerDept(d),
    firstSale: () => cheerFirstSale(H?.root.querySelector('.isl-tour-shop') ?? null, () => undefined),
    areaTop: () => cheerAreaTop(() => undefined),
    town: (id: string) => townShow(id, () => undefined),
    sfx: (k: CheerKind) => cheerSfx(k),
    forget: () => {
      const s = H?.s();
      if (s) delete s.seenCheer;
    },
  };
