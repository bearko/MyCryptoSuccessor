/**
 * 段 UIX3a：マインちゃんの会話（方向 C「管制卓」。入のときだけ。docs/ISLAND_UIX.md「画面：会話」）。
 * 話す人が枠の上に立つ（枠破り）・1 字ずつ喋る（声は人ごと・押すと最後まで）・セリフの長さで枠が伸び縮みする・「つぎへ」が主役（前の層）。
 * 中身と決まりは今の会話（p1/main.ts の showTalk）と同じ：1 枚 1 メッセージ・押すと次の枚・最後の枚は ok のキー・その枚だけのキー・
 * 画面の中の部分を枠で囲む・上の絵（仲間・流れの図・お祝いの品）。開いているあいだは時間が止まる（今の目印 .isl-modal.isl-talk を付ける）。
 * 器・伸び縮み・1 字ずつ喋るのは土台の uxBubble。
 * 束 Q（W2B）：自動送り・とばす（場面の終わりまで。大事な枚で止まる）・ログ（読み返し）の 3 つのキー。
 * マインちゃんの表情（face）と、名前と絵を指定した人（npc）。キーも 1 回目は全文を出す。
 * 押している最中に開いたら、離すまで待つ。開いて 0.3 秒は押しても送らない（押そうとしていた指で読まずに送らない）。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { loop } from '../loop';
import { uxBubble, uxCloseKey, uxKey, uxLamp, uxTape } from '../parts';
import { isCalm, prefs, type UxPrefs } from '../prefs';
import { uxSfx } from '../sound';
import { C } from './c-deps';
import type { TalkCall } from './c-slots';
import './talk.css';
import type { MineFace, TutPage } from '../../p1/tut';

/** 案内役の立ち絵（もとの大きさ 96×128 のドット絵。等倍で出す：にじませない） */
export const MINE_SIZE = { w: 96, h: 128 };
/** 案内役の声（blip の voice。ヒーローは名前から決める） */
export const MINE_VOICE = 3;
/** 束 Q（W2B）：マインちゃんの表情 → 絵（public/mch/Image/Characters/。配るのは scripts/sync-assets.mjs） */
export const MINE_FACE: Record<MineFace, string> = {
  talk: 'navi_ain_speak_00_talk',
  smile: 'navi_ain_cross_01_smile',
  cross: 'navi_ain_01_arms_crossed',
  up: 'navi_ain_02_both_arms_up',
  wave: 'navi_ain_03_wave',
  face: 'navi_ain_04_hands_to_face',
  wink: 'navi_ain_05_wink',
  joy: 'navi_ain_06_smile',
  sparkle: 'navi_ain_08_sparkle',
  cry: 'navi_ain_09_cry',
  teary: 'navi_ain_10_teary',
  greet: 'navi_ain_greeting_02_greet',
};
/** 話す絵（talk）の口とまばたきのコマ */
export const MINE_FRAMES = { mouth: 'navi_ain_speak_01_talk', blink: 'navi_ain_speak_02_blink' };
export const mineSrc = (name: string) => `mch/Image/Characters/${name}.png`;
/** その枚の表情：指定が無ければ、最後の枚は笑顔・ほかは話す絵（今までと同じ） */
export const mineFaceOf = (pg: Pick<TutPage, 'face'>, last: boolean): MineFace => pg.face ?? (last ? 'smile' : 'talk');
/** 話す絵のコマ：喋っている途中は口を 130ms ごとに開け閉め・黙っているときは 3.2 秒に 1 回まばたき（130ms） */
export function mineFrame(typing: boolean, t: number): 'talk' | 'mouth' | 'blink' {
  if (typing) return Math.floor(t / 130) % 2 ? 'mouth' : 'talk';
  return t % 3200 >= 3200 - 130 ? 'blink' : 'talk';
}
/** 話す人の声：名前から決める（同じ人はいつも同じ声） */
export const voiceOf = (name: string) => [...name].reduce((a, c) => (a + (c.codePointAt(0) ?? 0)) % 997, 0);

/** 文の中の強調（[[ ]]）を、要素にする（今の rich() と同じ書き方） */
export function richParts(text: string): { text: string; em: boolean }[] {
  return text
    .split(/\[\[(.+?)\]\]/)
    .map((part, k) => ({ text: part, em: k % 2 === 1 }))
    .filter((x) => x.text);
}
function richEl(text: string): DocumentFragment {
  const f = document.createDocumentFragment();
  for (const p of richParts(text)) f.append(p.em ? el('b.isl-em.uxc-em', p.text) : document.createTextNode(p.text));
  return f;
}

/** その枚で話す人（案内役・ヒーロー・使者・名前と絵を指定した人） */
export type Speaker = { kind: 'mine' } | { kind: 'hero'; id: number } | { kind: 'crest'; land: string } | { kind: 'npc'; name: string; img: string | number; role?: string };
export const speakerOf = (pg: Pick<TutPage, 'who' | 'crest' | 'npc'>): Speaker =>
  pg.crest != null ? { kind: 'crest', land: pg.crest } : pg.npc ? { kind: 'npc', ...pg.npc } : pg.who != null ? { kind: 'hero', id: pg.who } : { kind: 'mine' };
/** 暗幕を薄くする会話：枠で囲む所も絵も無い 1 枚だけの会話（今の会話と同じ決まり） */
export const lightTalk = (pages: Pick<TutPage, 'focus' | 'show' | 'el'>[]) => pages.length === 1 && !pages[0].focus && !pages[0].show && !pages[0].el;
/**
 * 押したときにすること：喋っている途中なら最後まで出す（skip）・次の枚があれば次へ（next）・
 * 最後の枚は閉じる（done）。その枚だけのキーがあるときは、選ぶまで閉じない（stay）
 */
export function tapAct(o: { typing: boolean; k: number; n: number; button: boolean }): 'skip' | 'next' | 'done' | 'stay' {
  if (o.typing) return 'skip';
  if (o.k < o.n - 1) return 'next';
  return o.button ? 'stay' : 'done';
}
/** 束 Q（W2B）：「とばす」の行き先：次の大事な枚（その枚だけのキー・囲む所・stop）か、最後の枚 */
export function skipTo(pages: Pick<TutPage, 'button' | 'focus' | 'stop'>[], k: number): number {
  for (let i = k + 1; i < pages.length; i++) if (pages[i].button || pages[i].focus || pages[i].stop) return i;
  return pages.length - 1;
}
/** 自動送り：字を出しきってから次へ進むまでの待ち（0.9 秒＋字数 × 1 字を読む時間。設定の「吹き出しの速さ」に合わせる） */
export const AUTO_READ_MS: Record<UxPrefs['talk'], number> = { 1: 60, 2: 40, 3: 28, 4: 28 };
export const autoWait = (text: string, speed: UxPrefs['talk']) => 900 + text.replace(/\[\[|\]\]|\s/g, '').length * AUTO_READ_MS[speed];
/** 自動送りで進めるか：最後の枚・その枚だけのキーがある枚では止まる（選ぶのは人） */
export const autoGoes = (pg: Pick<TutPage, 'button'>, k: number, n: number) => k < n - 1 && !pg.button;
/** 開いてすぐの押下は送らない（押そうとしていた指で、読まずに送らない） */
export const ARRIVE_MS = 300;
const AUTO_KEY = 'isl.talk.auto';
const autoPref = () => {
  try {
    return localStorage.getItem(AUTO_KEY) === '1';
  } catch {
    return false;
  }
};
const setAutoPref = (on: boolean) => {
  try {
    localStorage.setItem(AUTO_KEY, on ? '1' : '0');
  } catch {
    /* 覚えられなくても遊べる */
  }
};
/** 読み返し（ログ）：直前の会話いくつかと、いまの会話の読んだ枚まで */
export interface TalkLine {
  who: string;
  text: string;
}
export const TALK_LOG_KEEP = 3;
const LOG: TalkLine[][] = [];
/** 新しい会話の記録を始める（古いものは TALK_LOG_KEEP まで残す）。返した並びに読んだ枚を足していく */
export function logOpen(log: TalkLine[][] = LOG): TalkLine[] {
  const conv: TalkLine[] = [];
  log.push(conv);
  while (log.length > TALK_LOG_KEEP) log.shift();
  return conv;
}
/** 押している指の数（押している最中に会話が開いたら、離すまで待つ） */
let held = 0;
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => held++, true);
  for (const k of ['pointerup', 'pointercancel'] as const) document.addEventListener(k, () => (held = Math.max(0, held - 1)), true);
  addEventListener('blur', () => (held = 0));
}

export function showTalkUx(o: TalkCall) {
  const { root, pages, ok, then } = o;
  let k = 0;
  let dead = false;
  let face: MineFace = mineFaceOf(pages[0], pages.length === 1);
  let mineEl: HTMLImageElement | null = null;
  const mineImg = (f: MineFace) => {
    const im = el<HTMLImageElement>('img.uxc-talk-mine', { alt: '', draggable: 'false' });
    im.src = C.assetUrl(mineSrc(MINE_FACE[f]));
    im.dataset.face = f;
    mineEl = im;
    face = f;
    return im;
  };
  const conv = logOpen();
  let auto = autoPref();
  let autoT: (() => void) | null = null;
  let armed = Infinity;
  const ready = () => performance.now() >= armed;
  const stage = el('div.isl-talk-stage.uxc-talk-stage', { hidden: true });
  const ring = el('div.isl-talk-focus.uxc-talk-ring', { 'aria-hidden': 'true' });
  const bubble = uxBubble({
    face: mineImg(face),
    faceSize: MINE_SIZE,
    name: t('マインちゃん', 'Mine-chan'),
    voice: MINE_VOICE,
    lines: [''],
    flow: true,
    onTap: (skipped) => {
      if (!skipped && ready()) tap(false);
    },
  });
  bubble.el.classList.add('isl-talk-box', 'uxc-talk-bubble');
  const text = bubble.el.querySelector<HTMLElement>('.ux-pop-text');
  text?.classList.add('isl-talk-text');
  const keys = el('div.isl-talk-foot.uxc-talk-keys');
  // 枚の数のランプ（読んだ枚まで点く。8 枚より多い会話では出さない：数は吹き出しの右下にも出る）
  const lamps = pages.length > 1 && pages.length <= 8 ? pages.map(() => uxLamp('')) : [];
  const steps = el('div.uxc-talk-steps', { 'aria-hidden': 'true' }, lamps);
  // 束 Q（W2B）：自動・とばす・ログ（吹き出しの右上。話す人の反対側）
  const tool = (label: string, kind: string, fn: () => void) => uxKey(label, () => ready() && fn(), { kind: 'weak', cls: `uxc-talk-tool is-${kind}`, attrs: { 'data-talk-tool': kind } });
  const autoKey = tool(t('自動', 'Auto'), 'auto', () => setAuto(!auto));
  const skipKey = tool(t('とばす', 'Skip'), 'skip', () => skip());
  const logKey = tool(t('ログ', 'Log'), 'log', () => toggleLog());
  const tools = el('div.uxc-talk-tools', autoKey, skipKey, logKey);
  const pop = el('div.uxc-talk-pop', tools, bubble.el, el('div.uxc-talk-row', steps, keys));
  // 今の目印：.isl-modal.isl-talk（開いているあいだ時間が止まる・お知らせを待たせる・スペースと Enter で送る）
  const m = el('div.isl-modal.isl-talk.ux-modal.ux-modal--talk.uxc-talk.ux-root', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('会話', 'Conversation') }, stage, pop);
  m.classList.toggle('is-light', lightTalk(pages));

  const close = (fn: () => void) => {
    if (dead) return;
    dead = true;
    autoT?.();
    offAnim();
    offWait?.();
    bubble.destroy();
    m.remove();
    fn();
  };
  // ---- 話す絵の口とまばたき（動きを減らすときは止まった絵）
  let animT = 0;
  let shown = '';
  const offAnim = loop.add((dt) => {
    if (dead || !mineEl || face !== 'talk' || isCalm()) return;
    animT += dt;
    const fr = mineFrame(bubble.typing, animT);
    const name = fr === 'talk' ? MINE_FACE.talk : MINE_FRAMES[fr];
    if (name !== shown) {
      shown = name;
      mineEl.src = C.assetUrl(mineSrc(name));
    }
  });
  // ---- 自動送り
  function setAuto(on: boolean) {
    auto = on;
    setAutoPref(on);
    autoKey.classList.toggle('is-on', on);
    autoKey.setAttribute('aria-pressed', String(on));
    autoT?.();
    autoT = null;
    if (on && !bubble.typing) armAuto();
  }
  function armAuto() {
    autoT?.();
    autoT = null;
    const pg = pages[k];
    if (!auto || dead || logEl || !autoGoes(pg, k, pages.length)) return;
    const at = k;
    const id = setTimeout(() => {
      if (!dead && auto && k === at && !logEl) {
        uxSfx('page', { step: 3 });
        next();
      }
    }, autoWait(pg.text, prefs.talk));
    autoT = () => clearTimeout(id);
  }
  // ---- とばす：次の大事な枚か、最後の枚へ（そこで止まる。最後のキーは人が押す）
  function skip() {
    if (k >= pages.length - 1) return bubble.skip();
    uxSfx('page', { step: 3 });
    const to = skipTo(pages, k);
    // 飛ばした枚も、読み返せるように記録へ
    for (let i = k + 1; i < to; i++) conv.push(lineOf(pages[i]));
    k = to;
    show(false);
  }
  // ---- ログ（読み返し）：前の会話と、この会話の読んだ枚まで
  let logEl: HTMLElement | null = null;
  function toggleLog() {
    if (logEl) {
      logEl.remove();
      logEl = null;
      logKey.classList.remove('is-on');
      if (!bubble.typing) armAuto();
      return;
    }
    autoT?.();
    const list = el('ol.uxc-talk-loglist');
    for (const c of LOG) {
      const cur = c === conv;
      for (const x of c) list.append(el(`li${cur ? '.is-now' : ''}`, el('b', x.who), el('p', ...richParts(x.text).map((p) => (p.em ? el('b.uxc-em', p.text) : p.text)))));
      if (!cur && c.length) list.append(el('li.uxc-talk-logsep', { 'aria-hidden': 'true' }));
    }
    logEl = el('section.uxc-talk-log', { role: 'dialog', 'aria-label': t('読み返し', 'Log') }, el('div.uxc-talk-loghead', uxTape(t('読み返し', 'Log'), 'amber'), uxCloseKey(() => toggleLog())), list);
    logEl.addEventListener('click', (e) => e.stopPropagation());
    m.append(logEl);
    logKey.classList.add('is-on');
    list.scrollTop = list.scrollHeight;
  }
  const lineOf = (pg: TutPage): TalkLine => {
    const sp = speakerOf(pg);
    return { who: sp.kind === 'mine' ? t('マインちゃん', 'Mine-chan') : sp.kind === 'hero' ? `${pg.role ? `${pg.role} ` : ''}${C.heroName(sp.id)}` : sp.kind === 'npc' ? sp.name : (pg.role ?? ''), text: pg.text };
  };
  const next = () => {
    if (k >= pages.length - 1) return;
    k++;
    show(false);
  };
  /** 箱でも暗幕でも、押すと送る。喋っている途中なら、まず最後まで出す（キーからも同じ）。key：最後の枚のキーは、その枚だけのキーがあっても閉じる */
  function tap(viaKey: boolean) {
    if (dead || !ready()) return;
    if (logEl) return toggleLog();
    // 束 Q（W2B）：キー（つぎへ）も、喋っている途中なら 1 回目は全部出す（読まずに次へ飛ばない。R3-05）
    const act = tapAct({ typing: bubble.typing, k, n: pages.length, button: !viaKey && !!pages[k].button });
    if (act === 'skip') return bubble.skip();
    if (act === 'next') return next();
    if (act === 'done') close(then);
  }

  let lastWho = '';
  function show(first: boolean) {
    const pg = pages[k];
    const last = k === pages.length - 1;
    // ---- 枠で囲む所
    ring.remove();
    m.classList.toggle('has-focus', !!pg.focus);
    if (pg.focus) o.prep();
    const target = pg.focus ? root.querySelector<HTMLElement>(pg.focus) : null;
    if (target) {
      target.scrollIntoView({ block: 'center' });
      requestAnimationFrame(() => {
        if (dead || pages[k] !== pg) return;
        const r = target.getBoundingClientRect();
        const pad = 8;
        Object.assign(ring.style, { left: `${Math.round(r.left - pad)}px`, top: `${Math.round(r.top - pad)}px`, width: `${Math.round(r.width + pad * 2)}px`, height: `${Math.round(r.height + pad * 2)}px` });
        m.prepend(ring);
      });
    }
    // ---- 話す人（替わったときだけ絵を入れ替える：同じ人が続くあいだは、跳ねるだけ）
    const sp = speakerOf(pg);
    const mf = mineFaceOf(pg, last);
    const whoKey = sp.kind === 'mine' ? `mine|${mf}` : sp.kind === 'hero' ? `hero|${sp.id}` : sp.kind === 'npc' ? `npc|${sp.name}` : `crest|${sp.land}`;
    if (sp.kind !== 'mine') mineEl = null;
    if (whoKey !== lastWho) {
      lastWho = whoKey;
      if (sp.kind === 'npc') {
        const face = typeof sp.img === 'number' ? C.heroIcon(sp.img, 128) : el<HTMLImageElement>('img.uxc-talk-npc', { alt: '', draggable: 'false', src: C.assetUrl(sp.img) });
        bubble.setWho(typeof sp.img === 'number' ? { face, scale: 2, name: sp.name, role: sp.role, voice: voiceOf(sp.name) } : { face, size: MINE_SIZE, name: sp.name, role: sp.role, voice: voiceOf(sp.name) });
      } else if (sp.kind === 'crest') {
        const c = C.crestEl(sp.land);
        c.classList.add('uxc-talk-crest');
        bubble.setWho({ face: c, size: { w: 96, h: 96 }, name: pg.role ?? '', voice: voiceOf(pg.role ?? sp.land) });
      } else if (sp.kind === 'hero') {
        const name = C.heroName(sp.id);
        bubble.setWho({ face: C.heroIcon(sp.id, 128), scale: 2, name, role: pg.role, voice: voiceOf(name) });
      } else {
        bubble.setWho({ face: mineImg(mf), size: MINE_SIZE, name: t('マインちゃん', 'Mine-chan'), voice: MINE_VOICE });
        shown = MINE_FACE[mf];
      }
    }
    m.classList.toggle('is-noface', !!pg.noFace);
    m.dataset.who = sp.kind === 'npc' && typeof sp.img === 'number' ? 'hero' : sp.kind;
    // ---- 上の絵
    const pic = o.stage(pg);
    stage.replaceChildren();
    if (pic) stage.append(pic);
    stage.hidden = !pic;
    if (pic && !first && !isCalm()) {
      stage.classList.remove('is-in');
      void stage.offsetWidth;
      stage.classList.add('is-in');
    }
    // ---- キー：その枚だけのキー（押すと会話を閉じて、その画面へ）と、「つぎへ」／最後の枚のキー（主役：前の層に出る）
    const extra = pg.button;
    const go = uxKey(last ? ok.replace(/\s*▶\s*$/, '') : t('つぎへ', 'Next'), () => tap(true), { kind: 'main', big: true, ico: last ? 'check' : 'next', cls: 'uxc-talk-go', attrs: { 'data-ux-quiet': '', 'data-talk': last ? 'ok' : 'next' } });
    keys.replaceChildren(
      ...(extra
        ? [
            uxKey(extra[0].replace(/^\P{L}+\s*/u, ''), () => close(extra[1]), { cls: 'isl-talk-extra uxc-talk-extra', ico: 'list' }),
          ]
        : []),
      go,
    );
    // スペース・Enter：最後の枚はキー、ほかは次の枚へ（今と同じ）。喋っている途中なら、まず最後まで出す
    o.keys(m, () => (!ready() ? undefined : logEl ? toggleLog() : bubble.typing ? bubble.skip() : last ? (uxSfx('press'), close(then)) : (uxSfx('page', { step: 3 }), next())));
    lamps.forEach((l, i) => {
      l.classList.toggle('is-on', i <= k);
      l.classList.toggle('is-blink', i === k && !last);
    });
    skipKey.hidden = last;
    tools.hidden = pages.length < 2 && !LOG.some((c) => c !== conv && c.length);
    autoKey.hidden = pages.length < 2;
    conv.push(lineOf(pg));
    autoT?.();
    autoT = null;
    animT = 0;
    bubble.say(richEl(pg.text), { first, count: pages.length > 1 ? `${k + 1}/${pages.length}` : '', onDone: () => armAuto() });
  }

  m.addEventListener('click', (e) => {
    // キー・リンクの上は、それぞれの操作だけ
    if (e.target instanceof Element && e.target.closest('button, a, input, select, .ux-pop-say')) return;
    if (!ready()) return;
    // 送る音は「つぎへ」のキーと同じ短い 3 段（所見 R5-10）
    uxSfx('page', { step: 3 });
    tap(false);
  });
  autoKey.classList.toggle('is-on', auto);
  autoKey.setAttribute('aria-pressed', String(auto));
  // 押している最中に開いた：離すまで見せない（会話はもう「開いている」ので、時間は止まり、ほかの会話は待つ）。
  // 見せてから 0.3 秒は押しても送らない（予告：入る動きのあいだ）
  let offWait: (() => void) | null = null;
  const reveal = () => {
    offWait?.();
    offWait = null;
    m.classList.remove('is-wait');
    armed = performance.now() + ARRIVE_MS;
    show(true);
    // 書体が読めて行の数が変わったら、枠を合わせ直す
    void document.fonts?.ready.then(() => !dead && bubble.fit(false));
  };
  root.append(m);
  if (held > 0) {
    m.classList.add('is-wait');
    const t0 = performance.now();
    // 指が離れるのを待つ（3 秒で待つのをやめる：離した知らせを取りこぼしたとき）
    offWait = loop.add(() => {
      if (held <= 0 || performance.now() - t0 > 3000) {
        if (!dead) reveal();
      }
    });
  } else reveal();
}
