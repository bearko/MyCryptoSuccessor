/**
 * 束 Q（W4D）：終章「Successor」の画面（docs/STORY.md「終章とエンディング」・findings/R8_story.md 8 章）。
 * 終章のあいだは、1 枚の全面の幕（.isl-modal）を出したままにする：時間が止まり、ほかの会話・カード・お知らせは待つ。
 * 場面（F1〜F8）を順に出し、1 つ終わるたびに v.passed(id) で進みを覚える（途中で閉じても、次の場面の頭から）。E1〜E4 は ending.ts。
 * - F1・F2・F5・F7：会話の部品（talk.ts の showTalkUx）を幕の上に重ねる。F2 は画面が揺れ、警報の帯・雲の中の竜の影。
 * - F3 白紙の提案書：手札（受け継いだ教え）から 3 枚を机に出す。1 枚ごとに、その教えの主がひと言・揺れが 1 段しずまる。置き直せる。
 * - F4 逆向きのハンコ：偉人が 1 人ずつ、社長の提案書に判を押す（1 人 1.2 秒・押すと次へ・連打しても 1 人ずつ）。最後にマインちゃんの小さな印と和音。
 * - F6 分ける：最後の協定書にサイン → 印 → 揺れが止まり、霧が晴れる。F8 題のカード。
 * 「動きを減らす」（html.is-calm）：揺らさない・判は落とさずに置く・雲は流さない。音と間は同じ。
 * 本体のモジュールは読まない（中身は p1/finaleui.ts が FinCall で渡す）。
 */
import { t } from '../../../i18n';
import type { PartId } from '../../p1/finale';
import type { TutPage } from '../../p1/tut';
import { finChord, finRumble, finStamp } from '../audio/finsfx';
import { el } from '../dom';
import { sparks } from '../fx';
import { later } from '../loop';
import { shake, uxKey, vibrate as buzz } from '../parts';
import { isCalm } from '../prefs';
import { uxScene, uxSfx } from '../sound';
import { C } from './c-deps';
import { playEnding, type EndView } from './ending';
import { showTalkUx, richParts } from './talk';
import './finale.css';

// ---------------------------------------------------------------- 渡す中身

/** 手札の 1 枚 */
export interface FinCardView {
  key: string;
  kind: 'hero' | 'town' | 'crew';
  name: string;
  body: string;
  /** 型の名前と色（町の教え・見習いは null） */
  typeName: string | null;
  color: string;
  /** 札の下の「だれから」（会社にいない偉人は名前を出さない） */
  from: string;
  /** 札の顔（会社にいる偉人・見習い・町の長の影）。出さないときは null */
  face: number | null;
}
/** 画面の中の話す人の 1 行 */
export interface FinSay {
  /** ヒーローの id（null＝マインちゃん） */
  who: number | null;
  name: string;
  role?: string;
  text: string;
}
/** F4 の判を押す 1 人 */
export interface FinStamp extends FinSay {
  /** 印の字（偉人の名前） */
  seal: string;
}
export interface FinCall {
  root: HTMLElement;
  /** 出す場面（続きから・短い版はここで決まっている） */
  parts: PartId[];
  store: string;
  /** F2 の上の帯の資金 */
  money: string;
  /** 地の絵（public からのパス）・竜の影の絵 */
  bg: string;
  dragon: string;
  logo: string;
  talk: Record<'f1' | 'f2' | 'f5' | 'f7', { pages: TutPage[]; ok: string }>;
  /** F3 */
  hand: FinCardView[];
  autoPicks: string[];
  /** 前に置いた 3 枚（F3 を終えたあとに開き直したとき。F4 の題） */
  picks: string[];
  f3open: FinSay | null;
  /** k 枚目（0 から）に置いたときのひと言 */
  f3say: (key: string, k: number) => FinSay;
  /** F4 */
  f4open: FinSay;
  stamps: FinStamp[];
  more: number;
  mine: FinSay;
  /** F6：預け先の顔（見習いの 3 人が先頭） */
  heirs: { who: number; name: string }[];
  f6: { open: FinSay; crew: FinSay; done: FinSay };
  ending: EndView;
  /** 決まった文（scenes-fin.ts の F3・F4・F6・F8・ENDING） */
  text: FinText;
  /** 場面が 1 つ終わった（とばしても）。F3 は置いた 3 枚も */
  passed: (id: PartId, picks?: string[]) => void;
  /** E4 が始まった（クリア） */
  clear: () => void;
  /** 全部終わって地図へ */
  done: () => void;
}
export interface FinText {
  skip: string;
  f3: { head: string; by: string; blank: string; hint: string; hintBack: string; ok: string; title: string; rows: (k: number, name: string) => string; hand: string; full: string };
  f4: { none: string; more: string; mineSeal: string; done: string; hint: string; next: string };
  f6: { title: string; arts: string[]; heirs: string; signer: string; seal: string; clear: string; keep: string; sign: string; next: string };
  f8: { name: string; sub: string; skip: string };
}

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）

/** F4：1 人の判の長さ（自動で次へ）・押して次へ進むときの最短の間（連打しても 1 人ずつ見える）・判が落ちるまで */
export const FIN_MS = { stamp: 1200, minGap: 320, drop: 180, sayHold: 1800, title: 2600, quakeIn: 900 };
/**
 * F4 の判の進み：i 人目まで押した。tap：押した（最短の間が過ぎていれば 1 人だけ進む）・tick：時間が来た（自動で 1 人）。
 * 返り値は進んだか。n 人押したら end を 1 回だけ呼ぶ
 */
export function stampCore(n: number, ev: { stamp: (i: number) => void; end: () => void }, ms = FIN_MS) {
  let i = 0;
  let last = -Infinity;
  let ended = false;
  const go = (now: number) => {
    if (ended) return false;
    if (i >= n) {
      ended = true;
      ev.end();
      return true;
    }
    ev.stamp(i++);
    last = now;
    return true;
  };
  return {
    get i() {
      return i;
    },
    get ended() {
      return ended;
    },
    tap: (now: number) => (now - last >= ms.minGap ? go(now) : false),
    tick: (now: number) => (now - last >= ms.stamp ? go(now) : false),
    /** とばす：残りを全部押して終える */
    all: (now: number) => {
      while (!ended) go(now);
    },
  };
}
/** 机の 3 枠：置く（空いた最初の枠へ。いっぱいなら置かない）・もどす */
export function deskCore(n = 3) {
  const slots: (string | null)[] = Array.from({ length: n }, () => null);
  return {
    slots,
    get placed() {
      return slots.filter(Boolean).length;
    },
    put(key: string): number {
      if (slots.includes(key)) return -1;
      const k = slots.indexOf(null);
      if (k < 0) return -1;
      slots[k] = key;
      return k;
    },
    take(key: string): number {
      const k = slots.indexOf(key);
      if (k >= 0) slots[k] = null;
      return k;
    },
    full: () => slots.every(Boolean),
    keys: () => slots.filter((x): x is string => !!x),
  };
}

// ---------------------------------------------------------------- 部品

/** 振動（開き直した直後など、まだ一度も押していないときは鳴らさない：ブラウザが止めて警告を出すため） */
const vibrate = (ms: number | number[]) => {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (ua && !ua.hasBeenActive) return;
  buzz(ms);
};

const rich = (text: string) => richParts(text).map((p) => (p.em ? el('b.uxf-em', p.text) : p.text));
function face(who: number | null, size = 64): HTMLElement {
  if (who == null) {
    const im = el<HTMLImageElement>('img.uxf-mine', { alt: '', draggable: 'false' });
    im.src = C.assetUrl('mch/Image/Characters/navi_ain_06_smile.png');
    return im;
  }
  return C.heroIcon(who, size);
}
/** 画面の中の話す人の板（顔・名前・1 行） */
function sayEl(x: FinSay): HTMLElement {
  return el(
    'div.uxf-say',
    el('div.uxf-say-face', face(x.who, 64)),
    el('div.uxf-say-txt', el('b', x.role ? `${x.role} ${x.name}` : x.name), el('p', ...rich(x.text))),
  );
}

// ---------------------------------------------------------------- 本体

export function playFinaleUx(v: FinCall) {
  const { root } = v;
  const calm = isCalm();
  const offs: (() => void)[] = [];
  const wait = (ms: number, fn: () => void) => offs.push(later(ms, fn));
  const clearT = () => offs.splice(0).forEach((f) => f());
  let keyFn: (() => void) | null = null;
  let sceneOff: (() => void) | null = null;

  // 幕：空（雲・竜の影）・警報の帯・場面の器・右上のとばすキー
  const sky = el('div.uxf-sky', el('img.uxf-bg', { alt: '', draggable: 'false', src: C.assetUrl(v.bg) }), el('i.uxf-cloud.is-a'), el('img.uxf-dragon', { alt: '', draggable: 'false', src: C.assetUrl(v.dragon) }), el('i.uxf-cloud.is-b'), el('i.uxf-mist'));
  const band = el('div.uxf-band', { hidden: true }, el('i.uxf-haz'), el('b', t('警報：大地が鳴っています', 'Alert: the land is groaning')), el('i.uxf-haz.is-b'));
  const box = el('div.uxf-box');
  let skipFn: (() => void) | null = null;
  const skipKey = uxKey(v.text.skip, () => skipFn?.(), { kind: 'weak', cls: 'uxf-skip', attrs: { 'data-fin': 'skip' } });
  skipKey.hidden = true;
  const m = el('div.isl-modal.ux-root.uxf', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('終章', 'Finale') }, sky, band, box, skipKey);
  m.addEventListener('pointerdown', (e) => e.stopPropagation());
  root.classList.add('is-fin');
  root.append(m);

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (!keyFn) return;
    e.preventDefault();
    e.stopPropagation();
    keyFn();
  };
  window.addEventListener('keydown', onKey, true);

  const quake = (lv: number) => {
    m.dataset.quake = String(lv);
  };
  /** 会話を幕の上に重ねる */
  const say = (pages: TutPage[], ok: string, then: () => void) => {
    skipKey.hidden = true;
    showTalkUx({
      root,
      pages,
      ok,
      then: () => {
        keyFn = null;
        then();
      },
      stage: (pg) => (pg.el ? pg.el() : null),
      keys: (_m, fn) => (keyFn = fn),
      prep: () => undefined,
    });
  };
  /** 専用の場面を出す（器を入れ替え・とばすキー） */
  const stage = (cls: string, kids: HTMLElement[], skip: (() => void) | null) => {
    clearT();
    box.className = `uxf-box ${cls}`;
    box.replaceChildren(...kids);
    skipFn = skip;
    skipKey.hidden = !skip;
  };

  let picks: string[] = v.picks.length ? [...v.picks] : [...v.autoPicks];
  const cardOf = (k: string) => v.hand.find((c) => c.key === k) ?? null;
  const finish = () => {
    clearT();
    keyFn = null;
    sceneOff?.();
    window.removeEventListener('keydown', onKey, true);
    root.classList.remove('is-fin');
    m.remove();
    v.done();
  };

  // ---------------------------------------------------------------- 場面
  const RUN: Record<PartId, (next: () => void) => void> = {
    f1: (next) => {
      stage('is-f1', [], null);
      m.dataset.sky = 'capital';
      say(v.talk.f1.pages, v.talk.f1.ok, next);
    },
    f2: (next) => {
      stage('is-f2', [el('div.uxf-money', el('span', t('資金', 'Funds')), el('b.ux-num', v.money))], null);
      m.dataset.sky = 'storm';
      band.hidden = false;
      quake(3);
      finRumble();
      vibrate([30, 60, 30]);
      wait(FIN_MS.quakeIn, () => say(v.talk.f2.pages, v.talk.f2.ok, next));
    },
    f3: (next) => runF3(next),
    f4: (next) => runF4(next),
    f5: (next) => {
      stage('is-f5', [], null);
      band.hidden = true;
      quake(0);
      m.dataset.sky = 'capital';
      say(v.talk.f5.pages, v.talk.f5.ok, next);
    },
    f6: (next) => runF6(next),
    f7: (next) => {
      stage('is-f7', [], null);
      band.hidden = true;
      quake(0);
      m.dataset.sky = 'clear';
      say(v.talk.f7.pages, v.talk.f7.ok, next);
    },
    f8: (next) => {
      sceneOff ??= uxScene('title');
      band.hidden = true;
      quake(0);
      m.dataset.sky = 'night';
      const go = () => {
        keyFn = null;
        next();
      };
      stage('is-f8', [el('div.uxf-logo', el('img', { alt: v.text.f8.name, draggable: 'false', src: C.assetUrl(v.logo) }), el('p', v.text.f8.sub), el('small', v.text.f8.skip))], null);
      box.onclick = () => go();
      keyFn = go;
      wait(FIN_MS.title, go);
    },
    e1: (next) => ending(next, 'e1'),
    e2: (next) => ending(next, 'e2'),
    e3: (next) => ending(next, 'e3'),
    e4: (next) => {
      v.clear();
      ending(next, 'e4');
    },
  };
  function ending(next: () => void, id: 'e1' | 'e2' | 'e3' | 'e4') {
    sceneOff ??= uxScene('title');
    band.hidden = true;
    quake(0);
    m.dataset.sky = 'night';
    box.onclick = null;
    stage(`is-${id}`, [], null);
    playEnding(id, v.ending, {
      box,
      wait,
      clearT,
      setSkip: (fn) => {
        skipFn = fn;
        skipKey.hidden = !fn;
      },
      setKey: (fn) => (keyFn = fn),
      next,
    });
  }

  // ---------------------------------------------------------------- F3 白紙の提案書
  function runF3(next: () => void) {
    m.dataset.sky = 'storm';
    band.hidden = false;
    const desk = deskCore(3);
    quake(3);
    const titleH = el('h3.uxf-ptitle', v.text.f3.blank);
    const rows = el('ol.uxf-prows');
    const paper = el('section.uxf-paper.is-blank', el('div.uxf-phead', el('b', v.text.f3.head), el('span', v.text.f3.by)), titleH, rows);
    const slotEls = [0, 1, 2].map((k) => el('div.uxf-slot', { 'data-slot': k }, el('span.uxf-slot-no', String(k + 1))));
    const deskEl = el('div.uxf-desk', slotEls);
    const handEl = el('div.uxf-hand', { role: 'list', 'aria-label': v.text.f3.hand });
    const hint = el('p.uxf-hint', v.text.f3.hint);
    const sayBox = el('div.uxf-saybox');
    const okKey = uxKey(v.text.f3.ok, () => submit(), { kind: 'main', big: true, strong: true, cls: 'uxf-ok', attrs: { 'data-fin': 'f3-ok' } });
    okKey.hidden = true;
    let done = false;
    const cardEl = (c: FinCardView, onDesk: boolean) => {
      const b = el<HTMLButtonElement>(
        `button.uxf-card.is-${c.kind}${onDesk ? '.is-on' : ''}`,
        { type: 'button', 'data-card': c.key, style: `--lc:${c.color}` },
        el('span.uxf-card-type', c.typeName ?? (c.kind === 'town' ? t('町の教え', 'Town lesson') : t('流儀', 'Way'))),
        el('b.uxf-card-name', c.name),
        onDesk ? null : el('span.uxf-card-body', c.body),
        el('span.uxf-card-from', c.face != null ? C.heroIcon(c.face, 32) : null, el('small', c.from)),
      );
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (done) return;
        onDesk ? back(c.key) : put(c.key);
      });
      return b;
    };
    const draw = () => {
      handEl.replaceChildren(...v.hand.filter((c) => !desk.slots.includes(c.key)).map((c) => cardEl(c, false)));
      desk.slots.forEach((k, i) => {
        const c = k ? cardOf(k) : null;
        slotEls[i].replaceChildren(c ? cardEl(c, true) : el('span.uxf-slot-no', String(i + 1)));
        slotEls[i].classList.toggle('is-filled', !!c);
      });
      const full = desk.full();
      quake(3 - desk.placed);
      okKey.hidden = !full;
      hint.textContent = desk.placed ? v.text.f3.hintBack : v.text.f3.hint;
      paper.classList.toggle('is-blank', !full);
      titleH.textContent = full ? v.text.f3.title : v.text.f3.blank;
      rows.replaceChildren(...desk.keys().map((k, i) => el('li', v.text.f3.rows(i, cardOf(k)?.name ?? ''))));
      keyFn = full ? submit : null;
    };
    const speak = (x: FinSay) => {
      sayBox.replaceChildren(sayEl(x));
      if (!calm) {
        sayBox.classList.remove('is-in');
        void sayBox.offsetWidth;
        sayBox.classList.add('is-in');
      }
    };
    function put(key: string) {
      const k = desk.put(key);
      if (k < 0) return void shake(deskEl);
      uxSfx('clunk');
      vibrate(12);
      speak(v.f3say(key, k));
      draw();
      if (!calm) {
        const r = slotEls[k].getBoundingClientRect();
        sparks({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, 10, ['#f2c86a', '#fffdf3']);
      }
      if (desk.full()) {
        uxSfx('confirm');
        speak({ who: null, name: t('マインちゃん', 'Mine-chan'), text: v.text.f3.full });
      }
    }
    function back(key: string) {
      if (desk.take(key) < 0) return;
      uxSfx('slide');
      draw();
    }
    function submit() {
      if (done || !desk.full()) return;
      done = true;
      picks = desk.keys();
      uxSfx('stamp');
      next();
    }
    stage('is-f3', [paper, sayBox, deskEl, hint, handEl, okKey], () => {
      // とばす：自動で 3 枚置いて、次へ
      if (done) return;
      desk.slots.fill(null);
      for (const k of v.autoPicks) desk.put(k);
      draw();
      if (desk.full()) return submit();
      // 手札が 3 枚に満たない（見習いで補うので、ふつうは起きない）：置けた分で進む
      done = true;
      picks = desk.keys();
      next();
    });
    if (v.f3open) speak(v.f3open);
    draw();
  }

  // ---------------------------------------------------------------- F4 逆向きのハンコ
  function runF4(next: () => void) {
    m.dataset.sky = 'storm';
    band.hidden = true;
    quake(1);
    const names = picks.map((k) => cardOf(k)?.name).filter((x): x is string => !!x);
    const list = [...v.stamps];
    const seals = list.map((x) => el('span.uxf-seal', { 'data-seal': x.seal }));
    const mineSeal = el('span.uxf-seal.is-mine');
    const more = el('p.uxf-more', { hidden: true }, v.text.f4.more);
    const big = el('span.uxf-big', v.text.f4.done);
    const paper = el(
      'section.uxf-paper.is-deed',
      el('div.uxf-phead', el('b', v.text.f3.head), el('span', v.text.f3.by)),
      el('h3.uxf-ptitle', v.text.f3.title),
      el('ol.uxf-prows', names.map((n, i) => el('li', v.text.f3.rows(i, n)))),
      el('div.uxf-seals', seals, mineSeal),
      more,
      big,
    );
    const sayBox = el('div.uxf-saybox');
    const hint = el('p.uxf-hint', v.text.f4.hint);
    const nextKey = uxKey(v.text.f4.next, () => go(), { kind: 'main', big: true, cls: 'uxf-ok', attrs: { 'data-fin': 'f4-ok' } });
    nextKey.hidden = true;
    let phase: 'open' | 'stamp' | 'mine' | 'end' = 'open';
    const speak = (x: FinSay) => {
      sayBox.replaceChildren(sayEl(x));
      if (!calm) {
        sayBox.classList.remove('is-in');
        void sayBox.offsetWidth;
        sayBox.classList.add('is-in');
      }
    };
    const drop = (s: HTMLElement, text: string, then: () => void) => {
      s.textContent = text;
      s.classList.toggle('is-long', [...text].length > 4);
      s.classList.add('is-down');
      offs.push(later(calm ? 0 : FIN_MS.drop, then));
    };
    let tick: (() => void) | null = null;
    const core = stampCore(list.length, {
      stamp: (i) => {
        const x = list[i];
        speak(x);
        drop(seals[i], x.seal, () => {
          finStamp(i);
          vibrate(14);
          if (!calm) shake(paper);
          const r = seals[i].getBoundingClientRect();
          if (!calm) sparks({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, 8, ['#ff5964', '#fffdf3']);
        });
        arm();
      },
      end: () => {
        tick?.();
        if (v.more > 0) more.hidden = false;
        phase = 'mine';
        speak(v.mine);
        quake(0);
        offs.push(later(FIN_MS.sayHold, () => phase === 'mine' && mineDo()));
      },
    });
    function arm() {
      tick?.();
      // 画面の時計とページの時計が少しずれても止まらないように、進まなければ待ち直す
      tick = later(FIN_MS.stamp, () => {
        if (!core.tick(performance.now()) && !core.ended) arm();
      });
    }
    function mineDo() {
      if (phase !== 'mine') return;
      phase = 'end';
      hint.hidden = true;
      drop(mineSeal, v.text.f4.mineSeal, () => {
        finStamp(list.length);
        offs.push(
          later(calm ? 120 : 420, () => {
            big.classList.add('is-down');
            finChord();
            vibrate([20, 40, 60]);
            if (!calm) {
              shake(paper);
              const r = big.getBoundingClientRect();
              sparks({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, 24, ['#ff5964', '#ffb81f', '#fffdf3']);
            }
            nextKey.hidden = false;
            skipKey.hidden = true;
          }),
        );
      });
    }
    function go() {
      if (phase !== 'end' || nextKey.hidden) return;
      keyFn = null;
      next();
    }
    const tap = () => {
      if (phase === 'open') {
        phase = 'stamp';
        core.tap(performance.now());
      } else if (phase === 'stamp') core.tap(performance.now());
      else if (phase === 'mine') mineDo();
      else go();
    };
    stage('is-f4', [sayBox, paper, hint, nextKey], () => {
      // とばす：全員の判と、マインちゃんの印まで一気に
      if (phase === 'end') return go();
      phase = 'stamp';
      core.all(performance.now());
      mineDo();
    });
    box.onclick = (e) => {
      if (e.target instanceof Element && e.target.closest('button')) return;
      tap();
    };
    keyFn = tap;
    speak(v.f4open);
    offs.push(
      later(FIN_MS.sayHold, () => {
        if (phase !== 'open') return;
        phase = 'stamp';
        core.tap(performance.now());
      }),
    );
  }

  // ---------------------------------------------------------------- F6 分ける
  function runF6(next: () => void) {
    m.dataset.sky = 'storm';
    band.hidden = true;
    quake(1);
    const sig = el('span.uxf-sig');
    const at = el('span.uxf-stampat', v.text.f6.seal);
    const paper = el(
      'section.uxf-paper.is-ledger',
      el('h3', v.text.f6.title),
      ...v.text.f6.arts.map((a) => el('p', ...rich(a))),
      el('div.uxf-heirs', el('span', v.text.f6.heirs), el('div', v.heirs.map((h) => el('span.uxf-heir', C.heroIcon(h.who, 32), el('small', h.name))))),
      el('div.uxf-line', el('span', v.text.f6.signer), sig, at),
    );
    const sayBox = el('div.uxf-saybox', sayEl(v.f6.open));
    const keep = el('p.uxf-keep', { hidden: true }, v.text.f6.keep);
    let phase: 'sign' | 'writing' | 'after' | 'end' = 'sign';
    const signKey = uxKey(v.text.f6.sign, () => sign(), { kind: 'main', big: true, strong: true, cls: 'uxf-ok', attrs: { 'data-fin': 'f6-sign' } });
    const nextKey = uxKey(v.text.f6.next, () => go(), { kind: 'main', big: true, cls: 'uxf-ok', attrs: { 'data-fin': 'f6-ok' } });
    nextKey.hidden = true;
    const chars = [...v.store];
    function sign() {
      if (phase !== 'sign') return;
      phase = 'writing';
      signKey.hidden = true;
      const spans = chars.map((c) => el('i', c));
      sig.replaceChildren(...spans);
      const stampIt = () => {
        const st = el(`span.uxf-stamp${chars.length > 4 ? '.is-long' : ''}`, v.store);
        at.replaceChildren(st);
        void st.offsetWidth;
        st.classList.add('is-down');
        offs.push(
          later(calm ? 0 : FIN_MS.drop, () => {
            uxSfx('clunk');
            uxSfx('stamp');
            vibrate(22);
            if (!calm) shake(paper);
            after();
          }),
        );
      };
      if (calm) {
        spans.forEach((s) => s.classList.add('is-on'));
        return stampIt();
      }
      spans.forEach((s, k) =>
        offs.push(
          later(160 * k, () => {
            s.classList.add('is-on');
            uxSfx('print');
          }),
        ),
      );
      offs.push(later(160 * chars.length + 300, stampIt));
    }
    function after() {
      phase = 'after';
      quake(0);
      m.dataset.sky = 'clear';
      sayBox.replaceChildren(sayEl(v.f6.crew));
      offs.push(
        later(FIN_MS.sayHold, () => {
          sayBox.replaceChildren(sayEl(v.f6.done), el('p.uxf-clear', v.text.f6.clear));
          keep.hidden = false;
          nextKey.hidden = false;
          phase = 'end';
        }),
      );
    }
    function go() {
      if (phase === 'after') {
        // 2 行目を先に出す
        clearT();
        sayBox.replaceChildren(sayEl(v.f6.done), el('p.uxf-clear', v.text.f6.clear));
        keep.hidden = false;
        nextKey.hidden = false;
        phase = 'end';
        return;
      }
      if (phase !== 'end') return;
      keyFn = null;
      next();
    }
    keyFn = () => (phase === 'sign' ? sign() : go());
    stage('is-f6', [sayBox, paper, keep, signKey, nextKey], () => {
      if (phase === 'end') return go();
      clearT();
      sig.replaceChildren(...chars.map((c) => el('i.is-on', c)));
      at.replaceChildren(el(`span.uxf-stamp.is-down${chars.length > 4 ? '.is-long' : ''}`, v.store));
      signKey.hidden = true;
      quake(0);
      m.dataset.sky = 'clear';
      sayBox.replaceChildren(sayEl(v.f6.done), el('p.uxf-clear', v.text.f6.clear));
      keep.hidden = false;
      nextKey.hidden = false;
      phase = 'end';
    });
  }

  // ---------------------------------------------------------------- 順に出す
  let k = 0;
  const step = () => {
    clearT();
    keyFn = null;
    box.onclick = null;
    if (k >= v.parts.length) return finish();
    const id = v.parts[k++];
    RUN[id](() => {
      v.passed(id, id === 'f3' ? picks : undefined);
      step();
    });
  };
  step();
  return { close: finish };
}
