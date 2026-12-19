/**
 * 束 Q（W3F）：現場の手伝いの小さな窓（画面の下 3 分の 1・親指の届く所。docs/ISLAND_PHASE1.md「現場の時間」）。
 * 決まりは p1/fieldwork.ts、地図の印と本体へのつなぎは p1/fieldworkui.ts。
 * 4 種の手（入力の流儀は発掘と同じ：押した瞬間に形・光・音・振動が返る。失敗なし。上手いと少し多く）：
 *  - 品出し：箱を上へはじく × 3（タップでも上がる）
 *  - 呼び込み：縮む輪が的に重なったら鳴子をたたく × 4（ずれても成功。ぴったりを数える）
 *  - 荷の積み込み：荷を荷車までなぞる（1 本の線。押すたびに 1/3 ずつ進むのでも届く）
 *  - 仕上げの槌：連打 × 5（打つたびに音が上がる）
 * 「動きを減らす」（html.is-calm）：動く的は出さず、キー 1 つで結果だけ。
 * 窓は時間を止めない（本体が 4 分の 1 の速さにする）。✕ でいつでもやめられる（損なし）。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { sparks } from '../fx';
import { uxIcon } from '../icons';
import { later } from '../loop';
import { uxKey, uxLamp, uxTape, vibrate } from '../parts';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import './fieldwork.css';

export type FieldUxKind = 'stock' | 'call' | 'load' | 'hammer';
export interface FieldUxPlay {
  hits: number;
  great: number;
}
export interface FieldUxResult {
  line: string;
  /** 部長のひと言（Rare から） */
  say?: { face: HTMLElement | null; name: string; text: string } | null;
}
export interface FieldView {
  host: HTMLElement;
  kind: FieldUxKind;
  ico: string;
  /** 見出し（「呼び込み」・「現場視察：呼び込み」） */
  title: string;
  /** 貼り札（「現場の手伝い」・「社長の現場視察」） */
  tape: string;
  /** 手のやり方の 1 行 */
  verb: string;
  /** 手の数 */
  taps: number;
  /** 1 手ごと（地図の側の手応えに使う） */
  onHit?: (k: number, great: boolean) => void;
  /** 終わった：結果の 1 行を返す */
  onDone: (play: FieldUxPlay) => FieldUxResult;
  /** 閉じた（終わった・やめた。done：終わったか） */
  onClose: (done: boolean) => void;
}

/** 窓が開いているか */
export const FIELD_SEL = '.uxfw-win';
/** 呼び込みの輪の 1 拍（ms）と、ぴったりの幅（拍の割合） */
export const BEAT_MS = 560;
export const GREAT_W = 0.16;
/** 輪の大きさ（1 が的）：拍の頭 2.4 → 的 1 → 拍の終わり 0.6 */
export const ringAt = (k: number) => 2.4 - 1.8 * Math.max(0, Math.min(1, k));
/** 押した時刻の、的からのずれ（0 がぴったり） */
export const ringOff = (k: number) => Math.abs(ringAt(k) - 1) / 1.8;

export function openFieldUx(v: FieldView): { close: () => void; el: HTMLElement } {
  const calm = isCalm();
  const win = el<HTMLElement>(`section.ux-root.uxfw-win.uxfw-win--${v.kind}`, { role: 'dialog', 'aria-label': v.title });
  let closed = false;
  let done = false;
  let raf = 0;
  const offs: (() => void)[] = [];
  const close = () => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    offs.forEach((f) => f());
    win.classList.add('is-out');
    later(calm ? 0 : 160, () => win.remove());
    v.onClose(done);
  };
  // 地図へ押しを渡さない
  win.addEventListener('pointerdown', (e) => e.stopPropagation());
  win.addEventListener('click', (e) => e.stopPropagation());

  const lamps = Array.from({ length: v.taps }, () => uxLamp('good'));
  const quit = uxKey(t('やめる', 'Stop'), () => {
    uxSfx('close');
    close();
  }, { kind: 'weak', cls: 'uxfw-quit' });
  const head = el('div.uxfw-head', uxIcon(v.ico, { color: '#5fe4ff', scale: 3 }), el('div.uxfw-tt', uxTape(v.tape, 'amber'), el('h2', v.title)), el('div.uxfw-lamps', lamps), quit);
  const verb = el('p.uxfw-verb', calm ? t('キーを押すと、手伝いが終わります', 'Press the key to help') : v.verb);
  const stage = el<HTMLElement>(`div.uxfw-stage.uxfw-stage--${v.kind}`, { tabindex: '0', role: 'button', 'aria-label': v.verb });
  const foot = el('div.uxfw-foot');
  win.append(el('div.uxfw-plate.ux-plate', el('div.ux-screws'), head, verb, stage, foot));
  v.host.append(win);
  uxSfx('open');
  requestAnimationFrame(() => win.classList.add('is-in'));

  let hits = 0;
  let great = 0;
  /** 1 手（光・音・振動。1 手ごとに音が上がる） */
  const hit = (g: boolean, at?: { x: number; y: number }) => {
    if (done || closed) return;
    lamps[hits]?.classList.add('is-on');
    hits++;
    if (g) great++;
    v.onHit?.(hits, g);
    vibrate(g ? [10, 30, 10] : 8);
    if (at && !calm) sparks(at, g ? 14 : 7, g ? ['#5fe4ff', '#fffdf3', '#ffb81f'] : ['#ffb81f', '#fffdf3']);
    if (g) pop(t('ぴったり！', 'Perfect!'));
    if (hits >= v.taps) later(calm ? 0 : 180, finish);
  };
  const pop = (txt: string) => {
    if (calm) return;
    const p = el('b.uxfw-pop', txt);
    stage.append(p);
    later(620, () => p.remove());
  };
  const finish = () => {
    if (done || closed) return;
    done = true;
    cancelAnimationFrame(raf);
    const r = v.onDone({ hits, great });
    // 祝いの「中」の段：stamp → 振動 14
    uxSfx('stamp');
    vibrate(14);
    win.classList.add('is-done');
    if (r.say) win.classList.add('has-say');
    const line = el('p.uxfw-result', uxIcon('check', { color: '#36e08b', scale: 2 }), el('span', r.line));
    const kids: HTMLElement[] = [line];
    if (r.say) kids.push(el('div.uxfw-say', r.say.face ? el('div.uxfw-face', r.say.face) : null, el('div.uxfw-say-b', uxTape(r.say.name, ''), el('p', r.say.text))));
    foot.replaceChildren(...kids, uxKey(t('閉じる', 'Close'), () => close(), { kind: 'main', cls: 'uxfw-ok' }));
    verb.textContent = '';
    // 部長のひと言がなければ、少し見せて自分から閉じる
    later(r.say ? 4200 : 2600, close);
  };
  const center = () => {
    const r = stage.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  // ---- 動きを減らす：キー 1 つ
  if (calm) {
    stage.append(uxKey(t('手伝う', 'Help'), () => {
      while (hits < v.taps && !done) hit(false);
    }, { kind: 'main', big: true, cls: 'uxfw-calm' }));
    return { close, el: win };
  }

  // ---- 手ごとの遊び
  const key = (fn: () => void) => {
    const on = (e: KeyboardEvent) => {
      if (closed) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        fn();
      } else if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', on);
    offs.push(() => window.removeEventListener('keydown', on));
  };

  if (v.kind === 'call') {
    // 的（動かない輪）・縮む輪・鳴子
    const ring = el('i.uxfw-ring');
    const target = el('i.uxfw-target');
    const clap = el('div.uxfw-clap', uxIcon('horn', { color: '#ffb81f', scale: 4 }));
    stage.append(target, ring, clap);
    let t0 = performance.now();
    const frame = (now: number) => {
      const k = ((now - t0) % BEAT_MS) / BEAT_MS;
      ring.style.transform = `translate(-50%, -50%) scale(${ringAt(k).toFixed(3)})`;
      ring.classList.toggle('is-near', ringOff(k) < GREAT_W);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const strike = () => {
      const k = ((performance.now() - t0) % BEAT_MS) / BEAT_MS;
      const g = ringOff(k) < GREAT_W;
      uxSfx('naruko', { step: hits, pitch: g ? 1 : 0 });
      clap.classList.remove('is-hit');
      void clap.offsetWidth;
      clap.classList.add('is-hit');
      target.classList.remove('is-hit');
      void target.offsetWidth;
      target.classList.add(g ? 'is-hit' : 'is-ok');
      hit(g, center());
      // 次の拍は頭から（押したらすぐ次の輪）
      t0 = performance.now();
    };
    stage.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      strike();
    });
    key(strike);
  } else if (v.kind === 'stock') {
    // 棚（3 つの空き）と、下の箱。上へはじくか、押す
    const slots = Array.from({ length: v.taps }, () => el('i.uxfw-slot'));
    const shelf = el('div.uxfw-shelf', slots);
    const box = el('div.uxfw-box', uxIcon('box', { color: '#ffb81f', scale: 4 }));
    stage.append(shelf, box);
    let y0 = 0;
    let down = false;
    const flick = () => {
      const n = hits;
      const fly = box.cloneNode(true) as HTMLElement;
      fly.classList.add('is-fly');
      stage.append(fly);
      const sr = slots[n]?.getBoundingClientRect();
      const br = box.getBoundingClientRect();
      if (sr) fly.style.setProperty('--dx', `${Math.round(sr.left + sr.width / 2 - (br.left + br.width / 2))}px`);
      if (sr) fly.style.setProperty('--dy', `${Math.round(sr.top + sr.height / 2 - (br.top + br.height / 2))}px`);
      requestAnimationFrame(() => fly.classList.add('is-go'));
      later(200, () => {
        fly.remove();
        slots[n]?.classList.add('is-full');
        slots[n]?.append(uxIcon('box', { color: '#ffb81f', scale: 3 }));
      });
      uxSfx('flap');
      uxSfx('streak', { step: n * 2 });
      box.classList.remove('is-kick');
      void box.offsetWidth;
      box.classList.add('is-kick');
      const at = sr ? { x: sr.left + sr.width / 2, y: sr.top + sr.height / 2 } : center();
      hit(false, at);
    };
    stage.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      down = true;
      y0 = e.clientY;
      box.classList.add('is-held');
      uxSfx('press');
    });
    const up = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      box.classList.remove('is-held');
      // 上へ払っても、押して離しても棚へ（失敗なし）
      void (y0 - e.clientY);
      flick();
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', () => ((down = false), box.classList.remove('is-held')));
    key(flick);
  } else if (v.kind === 'load') {
    // 荷（左）を、線にそって荷車（右）まで。押すたびに 1/3 進むのでも届く
    const track = el('div.uxfw-track', el('i.uxfw-line'));
    const crate = el('div.uxfw-crate', uxIcon('box', { color: '#ffb81f', scale: 3 }));
    const cart = el('div.uxfw-cart', uxIcon('truck', { color: '#5fe4ff', scale: 4 }));
    track.append(crate, cart);
    stage.append(track);
    let p = 0;
    let step = 0;
    const set = (np: number) => {
      p = Math.max(p, Math.min(1, np));
      crate.style.setProperty('--p', p.toFixed(3));
      // 10% ごとに「カチ」（音が上がる）
      const st = Math.floor(p * 10);
      if (st > step) {
        step = st;
        uxSfx('slide', { step: st });
        vibrate(4);
      }
      if (p >= 0.92 && !done) {
        p = 1;
        crate.style.setProperty('--p', '1');
        uxSfx('clink');
        cart.classList.add('is-go');
        hit(true, (() => {
          const r = cart.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        })());
      }
    };
    let drag = false;
    const toP = (x: number) => {
      const r = track.getBoundingClientRect();
      return (x - r.left - 28) / Math.max(1, r.width - 84);
    };
    stage.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      drag = true;
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        /* 古い端末 */
      }
      crate.classList.add('is-held');
      uxSfx('press');
      // 荷をつかんだ（押した所が荷の近く）ならなぞる。荷より先を押したら 1/3 寄せる（なぞらなくても 3 回で届く）
      if (toP(e.clientX) > p + 0.15) set(p + 1 / 3);
    });
    stage.addEventListener('pointermove', (e) => {
      if (drag) set(toP(e.clientX));
    });
    const end = () => {
      drag = false;
      crate.classList.remove('is-held');
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    key(() => set(p + 1 / 3));
  } else {
    // 仕上げの槌：連打。打つたびに音が上がり、ロットの光が満ちる
    const anvil = el('div.uxfw-anvil', el('i.uxfw-glow'));
    const ham = el('div.uxfw-ham', uxIcon('hammer', { color: '#f4ecd4', scale: 4 }));
    const fill = el('i.uxfw-fill');
    stage.append(el('div.uxfw-meter', fill), anvil, ham);
    const strike = () => {
      if (done) return;
      ham.classList.remove('is-hit');
      void ham.offsetWidth;
      ham.classList.add('is-hit');
      anvil.classList.remove('is-hit');
      void anvil.offsetWidth;
      anvil.classList.add('is-hit');
      uxSfx('anvil', { step: hits });
      fill.style.transform = `scaleX(${(hits + 1) / v.taps})`;
      const r = anvil.getBoundingClientRect();
      hit(false, { x: r.left + r.width / 2, y: r.top + 6 });
    };
    stage.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      strike();
    });
    key(strike);
  }
  return { close, el: win };
}
