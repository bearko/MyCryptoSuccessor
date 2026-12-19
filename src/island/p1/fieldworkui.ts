/**
 * 束 Q（W3F）：現場の時間の本体の入口（地図の上の現場の印・押したら小さな窓・終わったら地図の上の結果）。
 * 決まりは p1/fieldwork.ts（DOM なし）、小さな窓は uix/screens/fieldwork.ts。本体（p1/main.ts）からは、読み込みの 1 行で fieldInit を呼ぶだけ。
 * - 印は自社の建物の上（困りごとの印の左下にずらす）。押すと建物に寄り、時間を 4 分の 1 の速さにして窓を出す。閉じたら元の速さ。
 * - 日が進んだら fieldTick（出る・消える・月の数え）。月が替わったら、先月の手伝いをお知らせに 1 行。
 * - 隠すとき：置くモード・流れの案内・縮小の地図・発掘・札や窓が開いている・題の画面（本体の busy）。
 */
import { t } from '../../i18n';
import { coinsFly } from '../uix/fx';
import { uxIcon } from '../uix/icons';
import { vibrate } from '../uix/parts';
import { isCalm } from '../uix/prefs';
import { uxSfx } from '../uix/sound';
import { FIELD } from './data';
import { FIELD_LOOK, fieldDone, fieldOf, fieldTick, isVisit, monthLine, resultLine, spotName, teachLine, type FieldKind, type FieldSpot } from './fieldwork';
import { cellsOf, type P1State } from './model';
import { heroIcon, heroName } from './ui';
import '../uix/screens/fieldwork.css';

/** 本体が渡すもの */
export interface FieldHost {
  root: HTMLElement;
  s: () => P1State;
  save: () => void;
  /** マス → 画面の座標 */
  at: (i: number, j: number) => { x: number; y: number };
  zoom: () => number;
  /** 建物を、画面の (sx, sy) へ寄せる（0.36 秒） */
  focus: (i: number, j: number, sx: number, sy: number) => void;
  /** 時間の速さ（読む・替える） */
  speed: (v?: number) => number;
  /** 印を隠すとき */
  busy: () => boolean;
  news: (text: string) => void;
  /** 地図の上の結果：お客さんが歩いて入る・金貨が浮かぶ・「+N」 */
  walkIn: (uid: number, n: number) => void;
  coin: (uid: number, yen: number) => void;
  plus: (uid: number, n: number) => void;
  /** 上の帯の資金の札（金貨が飛ぶ先） */
  money: () => Element | null;
}

let H: FieldHost | null = null;
let layer: HTMLElement | null = null;
const els = new Map<number, HTMLElement>();
let lastDay = -1;
let open: { id: number; prev: number; slow: number; until: number; close: () => void } | null = null;
type Screen = typeof import('../uix/screens/fieldwork');
let screen: Screen | null = null;
const loadScreen = () => import('../uix/screens/fieldwork').then((m) => (screen = m));

/** 本体から 1 回 */
export function fieldInit(h: FieldHost) {
  H = h;
  layer = document.createElement('div');
  layer.className = 'uxfw-marks';
  // 地図の押しを通す（#isl-ui の子は pointer-events: auto に戻される。印のボタンだけが押せる）
  layer.style.pointerEvents = 'none';
  h.root.append(layer);
  lastDay = h.s().day;
  // 窓の束は先に読んでおく（押した瞬間に出るように）
  // （requestIdleCallback は地図が毎コマ動いていると来ないので、時間で）
  window.setTimeout(() => void loadScreen(), 1200);
  // 読み直したときに出ていた印
  for (const x of fieldOf(h.s()).spots) addMark(x, false);
  requestAnimationFrame(frame);
}

/** 建物のまんなか（2 マス・2×2 の建物は使うマスの真ん中） */
function centerOf(s: P1State, uid: number): { i: number; j: number } | null {
  const b = s.buildings.find((y) => y.uid === uid);
  if (!b) return null;
  const cs = cellsOf(b, false);
  return { i: cs.reduce((a, [x]) => a + x, 0) / cs.length, j: cs.reduce((a, [, y]) => a + y, 0) / cs.length };
}

function addMark(x: FieldSpot, fresh: boolean) {
  if (!H || !layer || els.has(x.id)) return;
  const s = H.s();
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `uxfw-mark uxfw-mark--${x.kind}${fresh && !isCalm() ? ' is-new' : ''}`;
  b.dataset.kind = x.kind;
  b.dataset.id = String(x.id);
  const name = spotName(s, x.kind);
  b.setAttribute('aria-label', t(`${name}（押すと手伝う）`, `${name} (tap to help)`));
  b.title = name;
  const bob = document.createElement('span');
  bob.className = 'uxfw-bob';
  bob.append(uxIcon(FIELD_LOOK[x.kind].ico, { color: '#1a1c2e', hi: '#fffdf3', scale: 3 }));
  b.append(bob);
  const tag = document.createElement('span');
  tag.className = 'uxfw-mark-tag';
  tag.textContent = isVisit(s) ? t('視察', 'Visit') : FIELD_LOOK[x.kind].name();
  b.append(tag);
  // 押した瞬間に沈む・音（100ms 以内の反応）
  b.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    b.classList.add('is-down');
    uxSfx('press');
  });
  b.addEventListener('pointerup', () => b.classList.remove('is-down'));
  b.addEventListener('pointerleave', () => b.classList.remove('is-down'));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    void start(x.id);
  });
  layer.append(b);
  els.set(x.id, b);
  if (fresh) {
    uxSfx('lamp', { step: 3 });
    if (x.teach) H.news(teachLine());
  }
}
function dropMark(id: number) {
  els.get(id)?.remove();
  els.delete(id);
}

/** 地図の上に、結果の字を浮かべる */
function floatAt(uid: number, text: string) {
  if (!H || !layer) return;
  const s = H.s();
  const c = centerOf(s, uid);
  if (!c) return;
  const p = H.at(c.i, c.j);
  const f = document.createElement('b');
  f.className = 'uxfw-float';
  f.textContent = text;
  f.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y - Math.max(120 * H.zoom(), 60))}px) translate(-50%, -100%)`;
  layer.append(f);
  window.setTimeout(() => f.remove(), 1500);
}

/** 印を押した：建物に寄り、時間をゆっくりにして窓を出す */
async function start(id: number) {
  if (!H || open) return;
  const s = H.s();
  const F = fieldOf(s);
  const sp = F.spots.find((x) => x.id === id);
  if (!sp) return;
  const c = centerOf(s, sp.uid);
  // 建物を、窓（下 3 分の 1）と右の札にかからない所へ寄せる（結果が地図の上で見えるように）
  if (c) {
    const W = innerWidth;
    const Hh = innerHeight;
    const pc = W >= 900;
    H.focus(c.i, c.j, pc ? W * 0.42 : W * 0.34, pc ? Hh * 0.42 : Math.min(Hh * 0.46, Hh - 360));
  }
  vibrate(8);
  const m = screen ?? (await loadScreen());
  if (!H || open) return;
  const prev = H.speed();
  const slow = prev > 0 ? prev * FIELD.slow : 0;
  if (prev > 0) H.speed(slow);
  // 窓を開いているあいだは消えない
  const until = sp.until;
  sp.until = Number.MAX_SAFE_INTEGER;
  els.get(id)?.setAttribute('hidden', '');
  const kind = sp.kind;
  const visit = isVisit(s);
  const w = m.openFieldUx({
    host: H.root,
    kind,
    ico: FIELD_LOOK[kind].ico,
    title: FIELD_LOOK[kind].name(),
    tape: visit ? t('社長の現場視察', 'Chief’s site visit') : t('現場の手伝い', 'Hands-on help'),
    verb: FIELD_LOOK[kind].verb(),
    taps: FIELD.taps[kind],
    onDone: (play) => {
      const st = H!.s();
      const r = fieldDone(st, id, play);
      if (!r) return { line: t('間に合わなかった（損はないよ）', 'Too late (no harm done)') };
      dropMark(id);
      afterMap(st, r.kind, r.uid, r);
      H!.save();
      return {
        line: resultLine(r),
        say: r.say ? { face: heroIcon(r.say.hero, 48), name: heroName(r.say.hero), text: r.say.text } : null,
      };
    },
    onClose: (done) => {
      const st = H!.s();
      if (!done) {
        // やめた：印は元の日数のまま残る（損なし）
        const x = fieldOf(st).spots.find((y) => y.id === id);
        if (x) x.until = until;
        els.get(id)?.removeAttribute('hidden');
      }
      // 自分で速さを替えていなければ、元の速さへ
      if (open && H!.speed() === open.slow) H!.speed(open.prev);
      open = null;
    },
  });
  open = { id, prev, slow, until, close: w.close };
}

/** 終わったあと、地図の上で起きること */
function afterMap(s: P1State, kind: FieldKind, uid: number, r: { ppl: number; yen: number; lot: { n: number } | null; trips: number }) {
  if (!H) return;
  const c = centerOf(s, uid);
  if (kind === 'call') {
    H.walkIn(uid, r.ppl);
    floatAt(uid, t(`+${r.ppl} 人`, `+${r.ppl}`));
  } else if (kind === 'stock') {
    if (r.yen > 0) {
      H.coin(uid, r.yen);
      uxSfx('coin');
      const to = H.money()?.getBoundingClientRect();
      if (c && to && !isCalm()) {
        const p = H.at(c.i, c.j);
        coinsFly({ x: p.x, y: p.y - 40 }, { x: to.left + to.width / 2, y: to.top + to.height / 2 }, 6);
      }
    }
    floatAt(uid, t('棚がそろった', 'Stocked'));
  } else if (kind === 'load') {
    floatAt(uid, r.trips ? t('荷車が出た！', 'Cart away!') : t('積んだ！', 'Loaded!'));
  } else if (kind === 'hammer') {
    if (r.lot) H.plus(uid, r.lot.n);
    floatAt(uid, t('仕上がり！', 'Done!'));
  }
}

function frame() {
  try {
    tick();
  } finally {
    requestAnimationFrame(frame);
  }
}
function tick() {
  if (!H || !layer) return;
  const s = H.s();
  // 日が進んだ：出る・消える・月の数え（ロードやセクタの移動で日が戻ったときも、いまの状態から）
  if (s.day !== lastDay) {
    lastDay = s.day;
    const r = fieldTick(s, false);
    for (const x of r.gone) dropMark(x.id);
    for (const x of r.born) addMark(x, true);
    if (r.closed) {
      const line = monthLine(r.closed);
      if (line) H.news(line);
    }
  }
  // 印の置き場所（毎コマ。数は 2 つまで）
  const hide = H.busy();
  layer.hidden = hide;
  // 窓・会話・報告が上に出た（月の締めなど）：手伝いの窓は閉じる（終わっていなければ損なし）
  if (hide && open) open.close();
  if (hide) return;
  const spots = fieldOf(s).spots;
  // セーブの読み直しなどで、無い印が残っていたら片づける
  for (const id of [...els.keys()]) if (!spots.some((x) => x.id === id)) dropMark(id);
  const W = innerWidth;
  const Hh = innerHeight;
  const lift = Math.max(150 * H.zoom(), 64);
  for (const x of spots) {
    if (!els.has(x.id)) addMark(x, false);
    const b = els.get(x.id);
    const c = centerOf(s, x.uid);
    if (!b || !c) continue;
    const p = H.at(c.i, c.j);
    const px = p.x - 34;
    const py = p.y - lift;
    const off = px < 28 || px > W - 28 || py < 90 || py > Hh - 40;
    if (b.hidden !== off && !(open && open.id === x.id)) b.hidden = off;
    const at = `translate(${Math.round(px)}px, ${Math.round(py)}px) translate(-50%, -100%)`;
    b.style.transform = at;
    b.style.setProperty('--at', at);
    b.classList.toggle('is-soon', x.until - s.day <= 2);
  }
}

/** 確かめ用（islandDebug から読まない。テストの道具が window から呼ぶ） */
export const fieldDebug = {
  /** いまの印を 1 つ出す（種類を選べる。出せなければ null） */
  spawn(kind?: FieldKind): number | null {
    if (!H) return null;
    const s = H.s();
    const F = fieldOf(s);
    const uid = kind === 'load' || kind === 'hammer' ? s.buildings.find((b) => b.owner === 'me' && b.id === 'workshop')?.uid : s.buildings.find((b) => b.owner === 'me' && s.shops[b.uid])?.uid;
    if (uid == null) return null;
    const sp: FieldSpot = { id: F.next++, kind: kind ?? 'call', uid, day: s.day, until: s.day + FIELD.month.life };
    F.spots = F.spots.filter((x) => x.uid !== uid);
    F.spots.push(sp);
    addMark(sp, true);
    return sp.id;
  },
  open: (id: number) => start(id),
};
(window as unknown as { fieldDebug: typeof fieldDebug }).fieldDebug = fieldDebug;
