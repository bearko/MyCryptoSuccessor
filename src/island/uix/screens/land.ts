/**
 * 段 UIX3w：ランドマップ（航路図）・進出の確かめ・となりの町の窓（方向 C「管制卓」。入のときだけ。docs/ISLAND_UIX.md「画面：ランドマップと進出」）。
 * - 航路図：島の形の上に、セクタの札（ランクの字・状態の絵・名前）と道。いまいる所は琥珀の札とピン、行ける所は水色の枠と矢印、
 *   行けない所は網目と錠（色だけにしない：絵と言葉を添える）。押すと下の帯に名前と状態が出て、くわしい札が替わる。
 * - くわしい札：ひと言・特徴・目標と制覇の進み・数字・進出の決め。足りないときは「あと N G」と目盛り。入国料を払う進出はレバー。
 * - ランクが上がる進出：失うもの／残るもの・支度金・マインちゃんのひと言（寄付）・レバー（進出）・「まだやめておく」。
 * 器は今の札（open()）：閉じ方・時間の止め方は今のまま。出す中身・押せる操作は、今の画面（p1/landui.ts）と同じだけそろえる。
 * セクター長・復興の箱とセクタごとの売上の棒は、今の要素を暗い計器の板に入れる（中の操作は今のまま）。
 */
import { t } from '../../../i18n';
import { el, type Kid } from '../dom';
import { EMOJI_DOT } from '../icons';
import { later } from '../loop';
import { uxKey, uxLamp, uxLever, uxMeter, type LampKind } from '../parts';
import { isCalm } from '../prefs';
import { uxScene, uxSfx } from '../sound';
import { bare } from './conquer';
import { safe } from './s-press';
import { openInfo, uxHelp, uxInfo, uxRow, uxRows } from '../win';
import { W } from './w-deps';
import { wIcon } from './w-icons';
import './land.css';
import type { SectorState } from '../../p1/company';
import type { SectorDef } from '../../p1/data';
import type { P1State } from '../../p1/model';
import type { Ctx } from '../../p1/screens';
import type { SectorCardView } from './w-slots';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）

/** 札の見た目（状態ごと）：絵・言葉・ランプ。色だけで見分けない */
export interface NodeLook {
  /** 絵の名前（雲は「？」） */
  ico: string | null;
  word: string;
  lamp: LampKind | null;
  /** 行ける（押すと進出・移動を決められる） */
  can: boolean;
}
export function nodeLook(st: SectorState, noLetter = false): NodeLook {
  switch (st) {
    case 'here':
      return { ico: 'pin', word: t('いまここ', 'You are here'), lamp: '', can: false };
    case 'mine':
      return { ico: 'flag', word: t('出店済み', 'Opened'), lamp: 'good', can: true };
    case 'open':
      return noLetter ? { ico: 'mail', word: t('依頼状が要る', 'Needs a request'), lamp: null, can: false } : { ico: 'next', word: t('行ける', 'Can go'), lamp: 'cyan', can: true };
    case 'soon':
      return { ico: 'gear', word: t('準備中', 'Coming soon'), lamp: null, can: false };
    case 'locked':
      return { ico: 'lock', word: t('まだ行けない', 'Locked'), lamp: null, can: false };
    default:
      return { ico: null, word: t('雲の向こう', 'Under clouds'), lamp: null, can: false };
  }
}
/** 進出の決め方（くわしい札・となりの町の窓） */
export type GoKind = 'here' | 'go' | 'move' | 'short' | 'rankup' | 'letter' | 'locked' | 'soon' | 'cloud';
export function goKind(st: SectorState, o: { noLetter: boolean; rankUp: boolean; fee: number; money: number }): GoKind {
  if (st === 'here') return 'here';
  if (st === 'mine') return 'go';
  if (st === 'cloud' || st === 'locked' || st === 'soon') return st;
  if (o.noLetter) return 'letter';
  if (o.rankUp) return 'rankup';
  return o.money < o.fee ? 'short' : 'move';
}
/** 目盛り（0〜1）：持っている／要る */
export const gapRate = (have: number, need: number) => (need <= 0 ? 1 : Math.max(0, Math.min(1, have / need)));
/** 字の幅（em）：半角は 0.55・ほかは 1 */
export const textEm = (x: string) => [...x].reduce((a, c) => a + (/[\u0000-\u00ff]/.test(c) ? 0.55 : 1), 0);
/** 町の名前の語尾（この前で折ってよい） */
const TAIL = /(タウン|シティ|カントリー|キングダム|ヒルズ|マウス)$/;
/**
 * 名前を 2 行に折る：折ってよい所は「・」や空白のあと・町の語尾の前（無ければ真ん中）。
 * parts：折ってよい所で分けたかたまり／two：2 行にしたときの長いほうの行の幅（em）／one：1 行の幅（em）
 */
export function nameLines(name: string): { parts: string[]; two: number; one: number } {
  const cs = [...name];
  const cuts = new Set<number>();
  cs.forEach((c, k) => {
    if ((c === '・' || c === ' ') && k + 1 < cs.length) cuts.add(k + 1); // i18n-ja
  });
  const m = TAIL.exec(name);
  if (m && m.index > 0) cuts.add([...name.slice(0, m.index)].length);
  const one = textEm(name);
  if (!cuts.size) {
    // 折ってよい所が無い名前：短ければ 1 行で出す幅をもらう（言葉の途中で折らない）。長い名前は真ん中で折る
    if (one <= 6) return { parts: [name], two: one, one };
    const mid = Math.ceil(cs.length / 2);
    return { parts: [name], two: Math.max(textEm(cs.slice(0, mid).join('')), textEm(cs.slice(mid).join(''))), one };
  }
  const at = [...cuts].sort((a, b) => a - b);
  const two = Math.min(...at.map((k) => Math.max(textEm(cs.slice(0, k).join('').trimEnd()), textEm(cs.slice(k).join('')))));
  const parts: string[] = [];
  let from = 0;
  for (const k of [...at, cs.length]) {
    parts.push(cs.slice(from, k).join(''));
    from = k;
  }
  return { parts, two, one };
}
/**
 * 名前の札を置ける幅（航路図の幅を 100 として、町の位置から左へ l・右へ r）：同じ段のとなりの町とのあいだを、
 * 名前の長さ（2 行にしたときの幅）の割合で分け合う。端の町は、図の縁まで。左右の差は 1.5 倍まで（札が町の真下から外れすぎない）
 */
export function nameSpans(items: { id: string; x: number; y: number; need: number }[]): Record<string, { l: number; r: number }> {
  const out: Record<string, { l: number; r: number }> = {};
  const rows = new Map<number, typeof items>();
  for (const it of items) rows.set(it.y, [...(rows.get(it.y) ?? []), it]);
  const r1 = (v: number) => Math.floor(v * 10) / 10;
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    row.forEach((it, k) => {
      const share = (other: typeof it | undefined, edge: number) => (other ? (Math.abs(other.x - it.x) * it.need) / Math.max(0.01, it.need + other.need) : edge);
      const l = share(row[k - 1], it.x - 1);
      const r = share(row[k + 1], 99 - it.x);
      out[it.id] = { l: r1(Math.min(l, r * 1.5)), r: r1(Math.min(r, l * 1.5)) };
    });
  }
  return out;
}

// ---------------------------------------------------------------- 部品

const ico = (name: string, color = '#f4ecd4', scale = 1) => wIcon(name, { color, hi: color, scale });
const inkIco = (name: string, scale = 1) => wIcon(name, { color: '#1a1c2e', hi: '#1a1c2e', lo: '#1a1c2e', scale });
const SVG = 'http://www.w3.org/2000/svg';
const sv = (tag: string, attrs: Record<string, string>) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
/** ランクの札（字は数字の書体。色はランクの色の帯で、字も添える） */
function tierPlate(d: SectorDef, big = false): HTMLElement {
  const p = el(`span.uxw-tier${big ? '.uxw-tier--big' : ''}`, { 'aria-hidden': 'true' }, el('b.ux-num', d.tier));
  p.style.setProperty('--tc', W.TIERS[d.tier].color);
  return p;
}
/** 状態の貼り札（ランプ・絵・言葉） */
function stateTape(look: NodeLook): HTMLElement {
  return el('span.uxw-state', look.lamp != null ? uxLamp(look.lamp, true, look.can) : null, look.ico ? inkIco(look.ico) : null, el('b', look.word));
}
/** 見出しの貼り札（節） */
const secHead = (label: string, icoName?: string) => el('div.uxw-sec', icoName ? ico(icoName, '#5fe4ff') : null, el('b', label));
/** 1 行（絵・文）。kind：warn（琥珀）・good・bad・dim */
const line = (icoName: string | null, text: Kid, kind = '') => el(`p.uxw-line${kind ? '.is-' + kind : ''}`, icoName ? ico(icoName, kind === 'warn' ? '#ffb81f' : kind === 'good' ? '#36e08b' : kind === 'bad' ? '#ff5964' : '#97a1cf') : null, el('span', text));
/** 「あと N G」と目盛り（責めない言い方） */
function gapBox(label: string, need: number, have: number): HTMLElement {
  const m = uxMeter(0);
  if (isCalm()) m.set(gapRate(have, need));
  else later(120, () => m.set(gapRate(have, need)));
  return el(
    'div.uxw-gap',
    el('div.uxw-gap-row', el('span', label), el('b.ux-num', W.money(need))),
    m.el,
    el('p.uxw-gap-say', ico('coin', '#ffb81f'), el('span', t(`あと ${W.money(Math.max(0, need - have))}`, `${W.money(Math.max(0, need - have))} to go`))),
  );
}
/** 進出のレバー：左に「何を・いくらで」とランプ、右にレバー。落ちたら go（1 回だけ） */
function leverBox(o: { what: string; rows: [string, string][]; label: string; cap: string; done: [string, string]; danger?: boolean; go: () => void }): HTMLElement {
  const lv = uxLever({ label: o.label, aria: o.what, cap: o.cap, doneText: o.done, onDone: () => later(isCalm() ? 0 : 260, safe(o.go)) });
  return el(
    `div.uxw-go${o.danger ? '.is-danger' : ''}`,
    el('div.uxw-go-side', el('b.uxw-go-what', o.what), o.rows.map(([k, v]) => el('div.uxw-go-row', el('span', k), el('b.ux-num', v))), lv.lamps, lv.done),
    lv.el,
  );
}
/** 今の要素（セクター長・復興の箱・グラフ）を入れる、暗い計器の板 */
function legacyBox(...kids: Kid[]): HTMLElement {
  const box = el('div.uxw-legacy', kids);
  swapEmoji(box, '#ffb81f');
  return box;
}

// ---------------------------------------------------------------- ランドマップ（航路図）

let sel: string | null = null;
let selCur: string | null = null;
let lastBody: HTMLElement | null = null;
let sceneOff: (() => void) | null = null;

export function openLandUx(ctx: Ctx) {
  W.open(
    ctx,
    t('ランドマップ', 'Land map'),
    (body) => render(ctx, body),
    () => {
      openInfo()?.drop();
      sceneOff?.();
      sceneOff = null;
      lastBody = null;
    },
  );
}

function render(ctx: Ctx, body: HTMLElement) {
  const s = ctx.s();
  const land = s.land;
  const again = body === lastBody;
  lastBody = body;
  body.classList.add('uxw-ln', 'ux-root');
  body.classList.toggle('is-again', again);
  // 曲はセクタ選択へ（閉じたら戻る）
  sceneOff ??= uxScene('sector');
  if (!land) {
    body.append(el('div.uxw-ln-none', ico('lock', '#97a1cf', 3), el('p', t('関所を開くと、ほかの町へ行ける。', 'Open the gate to reach other towns.'))));
    return;
  }
  if (selCur !== land.cur) {
    selCur = land.cur;
    sel = null;
  }
  sel ??= land.cur;

  // ---- 航路図
  const chart = el('div.uxw-ln-chart', { role: 'group', 'aria-label': t('ランドの航路図', 'Land chart') });
  const svg = sv('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', class: 'uxw-ln-svg', 'aria-hidden': 'true' });
  svg.append(sv('path', { d: 'M4,62 C0,48 6,36 14,32 C14,18 30,12 42,10 C46,2 58,2 62,8 C76,10 88,16 88,30 C96,36 100,50 97,62 C100,76 98,94 86,97 C66,100 34,100 14,97 C2,95 0,76 4,62 Z', class: 'uxw-ln-isle' }));
  for (const [a, b] of W.ROADS) {
    const A = W.sectorDef(a).at;
    const B = W.sectorDef(b).at;
    const on = land.mine.includes(a) && land.mine.includes(b);
    svg.append(sv('line', { x1: `${A[0]}`, y1: `${A[1]}`, x2: `${B[0]}`, y2: `${B[1]}`, class: `uxw-ln-road${on ? ' is-on' : ''}` }));
  }
  chart.append(svg, el('i.uxw-ln-scan'));
  const nodes = new Map<string, HTMLElement>();
  // 名前の札：2 行まで折り返す。幅は、同じ段のとなりと分け合う
  const shown = (d: SectorDef) => (W.sectorState(land, d.id) === 'cloud' ? '???' : d.name);
  const spans = nameSpans(W.SECTORS.map((d) => ({ id: d.id, x: d.at[0], y: d.at[1], need: nameLines(shown(d)).two + 0.4 })));
  W.SECTORS.forEach((d, k) => {
    const st = W.sectorState(land, d.id);
    const noLetter = W.letterLocked(s, d.id);
    const look = nodeLook(st, noLetter);
    const name = st === 'cloud' ? '???' : d.name;
    const b = el<HTMLButtonElement>(`button.uxw-ln-node.is-${st}${look.can ? '.is-can' : ''}`, { type: 'button', 'aria-label': t(`${name}：${look.word}`, `${name}: ${look.word}`), 'data-ux-quiet': '' });
    b.dataset.sector = d.id;
    b.style.left = `${d.at[0]}%`;
    b.style.top = `${d.at[1]}%`;
    b.style.setProperty('--tc', W.TIERS[d.tier].color);
    b.style.setProperty('--nl', String(spans[d.id]?.l ?? 12));
    b.style.setProperty('--nr', String(spans[d.id]?.r ?? 12));
    b.style.animationDelay = `${k * 18}ms`;
    const key = el('span.uxw-ln-key', el('b.ux-num', d.tier), look.ico ? ico(look.ico, st === 'here' ? '#1a1c2e' : st === 'mine' ? '#36e08b' : look.can ? '#5fe4ff' : '#97a1cf') : el('i.uxw-ln-q', '?'));
    b.append(key);
    // 右上：制覇した町は王冠、まだなら最新の順位。1 位を 2 か月続けたのに発表がまだなら、王冠と手紙
    if (st === 'here' || st === 'mine') {
      const rk = W.lastRank(s, d.id);
      const crown = W.crowned(s, d.id);
      const wait = st === 'here' && W.clearWaiting(s);
      if (rk || crown) b.append(el(`span.uxw-ln-rank${crown ? '.is-crown' : ''}`, crown ? inkIco('crown') : wait ? [inkIco('crown'), inkIco('mail')] : el('b.ux-num', t(`${rk}位`, `#${rk}`))));
      const rv = W.reviveView(s, d.id);
      // 被災した町：赤い札（復興を任せているあいだは、槌の絵の琥珀の札）。軒数は、選ぶと下の帯とくわしい札に出る
      if (rv && rv.ruins > 0) {
        const fixing = rv.hero != null && rv.fund > 0;
        b.append(el(`span.uxw-ln-ruin${fixing ? '.is-fix' : ''}`, { title: W.reviveLine(rv).replace(/\p{Extended_Pictographic}\uFE0F?\s*/gu, '') }, ico(fixing ? 'hammer' : 'warn', '#1a1c2e')));
        const hit = fixing ? t(`復興中 ${rv.fixed}/${rv.all}`, `rebuilding ${rv.fixed}/${rv.all}`) : t('被災', 'hit');
        b.setAttribute('aria-label', t(`${name}：${look.word}・${hit}`, `${name}: ${look.word}, ${hit}`));
      }
    }
    if (st === 'here') b.append(el('i.uxw-ln-pin', wIcon('pin', { color: '#ffb81f', scale: 2 })));
    b.append(el('span.uxw-ln-name', el('span', nameLines(name).parts.map((x, n) => (n ? [el('wbr'), x] : x)))));
    b.addEventListener('click', () => pick(d.id));
    nodes.set(d.id, b);
    chart.append(b);
  });

  // ---- 見分け方（絵と言葉）
  const legend = el(
    'div.uxw-ln-legend',
    { 'aria-label': t('札の見分け方', 'Legend') },
    (['here', 'mine', 'open', 'locked'] as SectorState[]).map((st) => {
      const lk = nodeLook(st);
      return el(`span.uxw-ln-leg.is-${st}`, el('i', lk.ico ? ico(lk.ico, st === 'here' ? '#1a1c2e' : st === 'mine' ? '#36e08b' : lk.can ? '#5fe4ff' : '#97a1cf') : null), el('span', st === 'locked' ? t('まだ', 'Locked') : lk.word));
    }),
  );
  // 束 R：説明の文は「？」の窓へ
  const help = uxHelp(t('ランドマップ', 'Land map'), [t('いまいるランドの全体図。', 'The whole land.'), t('ほかの町に出店すると、いまの町はセクター長が運営し、利益の一部が本社に入る。', 'When you open in another town, a sector head runs this one and sends part of the profit to HQ.')]);

  // ---- 下の帯（選んだセクタ）と、くわしい札
  const bar = el('div.uxw-ln-bar');
  const slot = el('div.uxw-ln-slot');
  const paint = (flap: boolean) => {
    const id = sel!;
    for (const [k, n] of nodes) n.classList.toggle('is-sel', k === id);
    const d = W.sectorDef(id);
    const st = W.sectorState(land, id);
    const look = nodeLook(st, W.letterLocked(s, id));
    const more = uxKey(t('くわしく', 'Details'), () => slot.scrollIntoView({ block: 'start', behavior: isCalm() ? 'auto' : 'smooth' }), { ico: 'down' });
    const lamp = look.lamp != null ? uxLamp(look.lamp, true, look.can) : null;
    bar.replaceChildren(el('div.uxw-ln-barin', tierPlate(d), el('div.uxw-ln-barid', el('b', st === 'cloud' ? '???' : d.name), el('span', lamp, st === 'cloud' ? look.word : W.stateText(s, d, st))), more));
    slot.replaceChildren(detail(ctx, s, id));
    if (flap) {
      bar.classList.remove('is-flap');
      slot.classList.remove('is-flap');
      void bar.offsetWidth;
      bar.classList.add('is-flap');
      slot.classList.add('is-flap');
    }
  };
  const pick = (id: string) => {
    if (id === sel) return slot.scrollIntoView({ block: 'nearest', behavior: isCalm() ? 'auto' : 'smooth' });
    sel = id;
    openInfo()?.drop();
    uxSfx('flap');
    paint(true);
  };
  paint(false);
  body.append(el('div.uxw-ln-top', legend, el('span.uxw-ln-help', help)), chart, bar, slot);
  // 開いたとき：いまいる町が見える所まで送る（下の帯に隠れない）
  if (!again) requestAnimationFrame(() => nodes.get(land.cur)?.querySelector('.uxw-ln-key')?.scrollIntoView({ block: 'center' }));

  // ---- 出店したセクタの先月の売上の比べ（今のグラフ：縦の棒）
  if (land.mine.length >= 2) {
    const bars = W.sectorBars({ id: land.cur, rev: s.reports[s.reports.length - 1]?.revenue ?? null }, land.recs, land.mine, (id) => W.sectorDef(id).name);
    const top = Math.max(1, ...bars.map((b) => b.v));
    const tags = bars.filter((b) => b.none || !b.head).map((b) => t(`${b.name}：${b.none ? '締めの記録なし' : 'セクター長なし'}`, `${b.name}: ${b.none ? 'no close yet' : 'no head'}`));
    body.append(
      el(
        'section.uxw-ln-sales',
        { 'aria-label': t('セクターごとの先月の売上', 'Last month’s sales by sector') },
        secHead(t('先月の売上', 'Last month’s sales'), 'coin'),
        el(
          'div.uxw-vbars',
          bars.map((b, k) => {
            const bar = el('i');
            bar.style.transform = `scaleY(${Math.max(0.02, b.v / top).toFixed(3)})`;
            bar.style.animationDelay = `${k * 70}ms`;
            return el(`div.uxw-vbar${b.me ? '.is-me' : ''}`, el('b.ux-num', W.money(b.v)), el('span.uxw-vbar-col', bar), el('span.uxw-vbar-name', b.me ? ico('pin', '#ffb81f') : null, el('span', b.name)));
          }),
        ),
        tags.length ? line('warn', tags.join(t('・', ' · ')), 'dim') : null,
      ),
    );
  }
}

/**
 * くわしい札。束 R：1 段目は 名前・状態・町のひと言（1 文）と行（制覇・町のようす・セクター長／復興・被災）と、進出の決め（レバー・キー）。
 * 理由・数字・セクター長の箱は、行を押すと開く説明の窓へ
 */
function detail(ctx: Ctx, s: P1State, id: string): HTMLElement {
  const land = s.land!;
  const d = W.sectorDef(id);
  const st = W.sectorState(land, id);
  const T = W.TIERS[d.tier];
  const noLetter = W.letterLocked(s, id);
  const look = nodeLook(st, noLetter);
  const kind = goKind(st, { noLetter, rankUp: st === 'open' && !!W.rankUpTier(s, id), fee: d.fee, money: s.money });
  const box = el(`section.uxw-ln-detail.ux-plate.is-${st}`, { 'aria-label': st === 'cloud' ? '???' : d.name }, el('div.ux-screws'));
  box.dataset.sector = id;
  box.dataset.go = kind;
  const img = el<HTMLImageElement>('img.uxw-ln-dico', { alt: '', draggable: 'false' });
  img.src = W.sectorIcon(d.tier);
  box.append(el('div.uxw-ln-dhead', img, el('div.uxw-ln-did', el('h3', st === 'cloud' ? '???' : d.name), el('span.uxw-ln-dtier', tierPlate(d), el('span', W.tierLabel(d.tier)), stateTape(look)))));
  if (st === 'cloud') {
    box.append(line('lock', t('雲に覆われていて、まだ行けない。', 'Covered in clouds. You cannot go there yet.'), 'dim'));
    return box;
  }
  if (d.profile.tag) box.append(el('p.uxw-ln-tag', d.profile.tag));
  if (d.teaser) box.append(line('star', d.teaser, 'warn'));
  const rows: HTMLElement[] = [];
  // 制覇（2 か月続けて 1 位＋研究成果の発表）の進み
  if (st === 'here' || st === 'mine') {
    const rk = W.lastRank(s, id);
    const done = W.crowned(s, id);
    const cond: string[] = [];
    if (!done) {
      if (st === 'here') {
        const g = W.clearGoal(s);
        if (g.all > 0) cond.push(bare(W.clearCondText(g.streak, g)[1]).replace(/^(条件：|Goal: )/, ''));
      } else if (W.DIG_SITES[id]) cond.push(s.presented.includes(id) ? t('発表 済', 'Presented') : t('発表 まだ', 'Not presented'));
    }
    rows.push(
      uxRow({
        ico: ico(done ? 'crown' : 'flag', done ? '#36e08b' : '#ffb81f', 2),
        name: done ? t('制覇', 'Conquered') : t('制覇まで', 'To conquer'),
        value: rk ? t(`${rk} 位`, `#${rk}`) : null,
        lamp: done ? 'good' : null,
        cls: 'uxw-ln-row is-goal',
        onPick: (row) =>
          uxInfo({
            from: row,
            title: done ? t('制覇した町', 'Conquered') : t('制覇の条件', 'To conquer'),
            lines: [t('2 か月続けてエリア 1 位＋研究成果の発表。', '#1 in the area two months running + findings.')],
            facts: [[t('最新の順位', 'Latest rank'), rk ? t(`${rk} 位`, `#${rk}`) : t('締めの前', 'No close yet')], ...cond.map((c) => [t('いま', 'Now'), c] as const)],
          }),
      }),
    );
  }
  // 町のようす（ランクのちがいと数字）
  const tune = W.RIVAL_TUNE[d.tier];
  const rb = tune ? Math.round(T.rival * tune.base * (tune.town[id] ?? 1) * 10) / 10 : null;
  rows.push(
    uxRow({
      ico: tierPlate(d),
      name: t('町のようす', 'About the town'),
      value: `${T.n}×${T.n}`,
      cls: 'uxw-ln-row is-town',
      onPick: (row) =>
        uxInfo({
          from: row,
          title: W.tierLabel(d.tier),
          lines: sentences(W.TIER_NOTE[d.tier]),
          facts: [
            [t('地図', 'Map'), t(`${T.n}×${T.n} マス`, `${T.n}×${T.n} cells`)],
            [t('商売敵の規模', 'Rivals'), rb ? t(`×${T.rival}・売上 ×${rb}`, `×${T.rival} · sales ×${rb}`) : `×${T.rival}`],
            [t('お客さん', 'Customers'), `×${T.demand}`],
            [t('Common の売れやすさ', 'Common goods'), `×${T.commonPull}`],
          ],
        }),
    }),
  );
  const rv = W.reviveView(s, id);
  if (kind === 'here' && rv && rv.ruins > 0)
    rows.push(
      uxRow({
        ico: ico('warn', '#ff5964', 2),
        name: t('被災', 'Hit'),
        value: t(`${rv.ruins} 軒`, `${rv.ruins}`),
        lamp: 'bad',
        cls: 'uxw-ln-row is-ruin',
        onPick: (row) => uxInfo({ from: row, title: t('被災', 'Hit'), lines: [t('廃墟を押すと修繕できる。', 'Tap a ruin to repair it.'), t('ほかの町へ移るとき、ヒーローに復興を任せられる。', 'When you move on, a hero can take over the recovery.')], facts: [[t('廃墟', 'Ruins'), t(`${rv.ruins} 軒`, `${rv.ruins}`)]] }),
      }),
    );
  if (kind === 'go') {
    // 段 UIX4r：セクター長・復興の箱は管制卓の箱（data-uxr）。束 R：箱は行を押すと開く説明の窓へ（中の操作は今のまま）
    const ruin = !!(rv && rv.ruins > 0);
    const rec = land.recs[id];
    const head = rec?.manager != null ? W.heroName(rec.manager) : null;
    const lastLog = rec?.log[rec.log.length - 1];
    rows.push(
      uxRow({
        ico: ico(ruin ? 'hammer' : 'office', ruin ? '#ffb81f' : '#97a1cf', 2),
        name: ruin ? t('復興', 'Recovery') : (head ?? t('セクター長なし', 'No sector head')),
        value: ruin ? `${rv!.fixed} / ${rv!.all}` : lastLog ? W.money(lastLog.profit) : null,
        lamp: ruin ? (rv!.out ? 'bad' : null) : head ? null : 'bad',
        cls: 'uxw-ln-row is-head',
        onPick: (row) => {
          const info = uxInfo({ from: row, title: d.name, cls: 'is-tall uxw-ln-info' });
          const mb = ruin ? W.reviveBox(ctx, s, id) : W.managerBox(ctx, s, id);
          info.body.append(mb.dataset.uxr ? mb : legacyBox(mb));
        },
      }),
    );
  }
  box.append(uxRows(rows, { cls: 'uxw-ln-rows' }));
  // 進出の決め
  if (kind === 'letter') {
    box.append(el('div.uxw-gap-row', el('span', t('出店許可申請', 'Permit')), el('b.ux-num', W.money(d.fee))), line('mail', W.letterLockOf(s, id), 'warn'), uxKey(t('出店する', 'Open here'), undefined, { disabled: true }));
  } else if (kind === 'rankup') {
    box.append(uxKey(t(`${W.TIER_NAME[d.tier]} へ進出する…`, `Expand into ${W.TIER_NAME[d.tier]}…`), safe(() => openRankUpUx(ctx, id)), { kind: 'main', big: true, ico: 'next' }));
  } else if (kind === 'short') {
    box.append(gapBox(t('出店許可申請', 'Permit'), d.fee, s.money), uxKey(t('出店する', 'Open here'), undefined, { disabled: true }));
  } else if (kind === 'move') {
    box.append(
      leverBox({
        what: t(`${d.name}に出店する`, `Open in ${d.name}`),
        rows: [
          [t('出店許可申請', 'Permit'), W.money(d.fee)],
          [t('残る資金', 'Funds left'), W.money(Math.round(s.money - d.fee))],
        ],
        label: t('出店', 'GO'),
        cap: t('引いて出店', 'Pull to open'),
        done: [t('未申請', 'Pending'), t('申請済', 'Filed')],
        go: () => W.startMove(ctx, id),
      }),
    );
  } else if (kind === 'go') {
    box.append(uxKey(t('このセクターへ移動する', 'Go to this sector'), safe(() => (openInfo()?.drop(), W.startMove(ctx, id))), { kind: 'main', big: true, ico: 'next' }));
  } else if (kind === 'locked') {
    const have = d.need ? land.mine.filter((x) => W.sectorDef(x).tier === d.need!.tier).length : 0;
    const m = uxMeter(gapRate(have, d.need?.n ?? 1), 'cyan');
    box.append(line('lock', W.needText(s, d), 'warn'), m.el);
  } else if (kind === 'soon') {
    box.append(line('gear', t('開放した。遊びは準備中。', 'Unlocked. Coming soon.'), 'dim'));
  }
  return box;
}

// ---------------------------------------------------------------- ランクが上がる進出の確かめ

export function openRankUpUx(ctx: Ctx, target: string) {
  const d = W.sectorDef(target);
  const tn = W.TIER_NAME[d.tier];
  W.open(ctx, t(`${tn} への進出`, `Expanding into ${tn}`), (body) => {
    const s = ctx.s();
    body.classList.add('uxw-ru', 'ux-root');
    const nth = (s.resets?.length ?? 0) + 1;
    // 束 R：1 段目は「行き先・失うもの・残るもの・被災する町」の 4 行と、レバー（額）だけ。中身は行を押すと開く説明の窓へ
    body.append(el('div.uxw-ru-head', el('span.uxw-ru-alarm', uxLamp('bad', true, true), ico('warn', '#1a1c2e'), el('b', nth > 1 ? t(`${nth} 回目の災害と徴収`, `Disaster no. ${nth} & levy`) : t('災害と徴収', 'Disaster & levy')))));
    const cash = Math.max(0, Math.round(s.money));
    const grant = W.grantFor(s, d.tier);
    const rp = Math.round(s.rp ?? 0);
    const ant = W.antiquesHeld(s, d.tier);
    const mine = s.land?.mine ?? [];
    const n = mine.length;
    const tiers = [...new Set(mine.map((x) => W.TIER_NAME[W.sectorDef(x).tier]))].join(t('・', ', '));
    const big = (name: string, color: string) => ico(name, color, 2);
    const goImg = el<HTMLImageElement>('img.uxw-ru-rico', { alt: '', draggable: 'false' });
    goImg.src = W.sectorIcon(d.tier);
    const rows = [
      uxRow({
        ico: goImg,
        name: d.name,
        cls: 'uxw-ru-row is-go',
        onPick: (row) =>
          uxInfo({
            from: row,
            title: d.name,
            lines: [t('ランドの支度金で、新しい町を始める。', 'You start the new town with a grant from the land.'), t('出店許可申請の費用はかからない。', 'No permit fee.')],
            facts: [
              [t('支度金', 'Grant'), W.money(grant)],
              [t('ランク', 'Rank'), tn],
            ],
          }),
      }),
      uxRow({
        ico: big('minus', '#ff5964'),
        name: t('失うもの', 'You lose'),
        value: W.money(cash),
        lamp: 'bad',
        cls: 'uxw-ru-row is-lose',
        onPick: (row) =>
          uxInfo({
            from: row,
            title: t('失うもの', 'You lose'),
            lines: [t('所持金と、すべての町の建物と在庫。', 'All funds, and every town’s buildings and stock.'), t('菱形のパネル・設備投資・アルバイトも。', 'Diamond panels, upgrades and part-timers too.')],
            facts: [[t('所持金', 'Funds'), W.money(cash)]],
            main: { label: t('先に寄付する', 'Donate first'), ico: 'coin', onPick: (info) => (info.drop(), ctx.skills?.('dig_donate')) },
          }),
      }),
      uxRow({
        ico: big('check', '#36e08b'),
        name: t('残るもの', 'You keep'),
        value: `${rp.toLocaleString('en-US')} RP`,
        lamp: 'good',
        cls: 'uxw-ru-row is-keep',
        onPick: (row) =>
          uxInfo({
            from: row,
            title: t('残るもの', 'You keep'),
            lines: [t('ヒーローと、RP で開けたパネル。', 'Heroes, and panels opened with RP.'), t('研究・制覇・ブランド力・依頼状も。', 'Research, conquests, brand and requests too.')],
            facts: [
              [t('研究ポイント', 'Research points'), `${rp.toLocaleString('en-US')} RP`],
              ...(ant.n > 0 || d.tier === 'E' ? [[t('倉庫の骨董', 'Antiques in storage'), t(`${ant.n} 個`, `${ant.n}`)] as const] : []),
            ],
          }),
      }),
      uxRow({
        ico: big('warn', '#ffb81f'),
        name: t('被災する町', 'Towns hit'),
        value: n,
        cls: 'uxw-ru-row is-hit',
        onPick: (row) =>
          uxInfo({
            from: row,
            title: t('被災する町', 'Towns hit'),
            lines: [t('いままで出店した町がすべて被災する。', 'Every town you have opened is hit.'), t('手で直すか、ヒーローに復興を任せる。', 'Repair by hand, or leave it to a hero.')],
            facts: [
              [t('町', 'Towns'), `${n}`],
              [t('ランク', 'Ranks'), tiers],
            ],
          }),
      }),
    ];
    body.append(uxRows(rows, { cls: 'uxw-ru-rows' }));
    // 決め：レバー（進出）と「やめる」
    body.append(
      el(
        'div.uxw-ru-acts.ux-plate',
        el('div.ux-screws'),
        leverBox({
          what: t(`${tn} へ進出する`, `Expand into ${tn}`),
          rows: [[t('支度金', 'Grant'), W.money(grant)]],
          label: t('進出', 'GO'),
          cap: t('引いて進出', 'Pull to expand'),
          done: [t('未決定', 'Pending'), t('決定', 'Decided')],
          danger: true,
          go: () => (openInfo()?.drop(), W.startMove(ctx, target)),
        }),
        uxKey(t('やめる', 'Not yet'), safe(() => (openInfo()?.drop(), W.openLand(ctx))), { kind: 'weak' }),
      ),
    );
  });
}

// ---------------------------------------------------------------- となりの町の窓（境界の名前・縮小の札から）

/** 文を 1 文ずつに分ける（説明の窓の lines へ） */
export const sentences = (x: string): string[] => x.match(/[^。！？.!?]+[。！？.!?]?/g)?.map((v) => v.trim()).filter(Boolean) ?? [x];

export function openSectorCardUx(v: SectorCardView) {
  const m = el('div.isl-modal.isl-sectm.ux-root.uxw-sc');
  m.dataset.sector = v.id;
  const close = () => {
    openInfo()?.drop();
    m.remove();
    uxSfx('close');
  };
  const d = W.sectorDef(v.id);
  const cloud = v.state === 'cloud';
  const look = nodeLook(v.state, v.kind === 'letter');
  const p = el('section.uxw-sc-panel.ux-plate', { role: 'dialog', 'aria-label': cloud ? '???' : d.name }, el('div.ux-screws'));
  p.append(el('div.uxw-ln-dhead', tierPlate(d, true), el('div.uxw-ln-did', el('h3', cloud ? '???' : d.name), el('span.uxw-ln-dtier', stateTape(look)))));
  if (!cloud) {
    // 束 R：1 段目は町のひと言（1 文）と 2 行（ランク・売れ筋）。ランクのちがいと他社の数は、行を押すと開く説明の窓へ
    if (d.profile.tag) p.append(el('p.uxw-ln-tag', d.profile.tag));
    const rows = [
      uxRow({
        ico: tierPlate(d),
        name: W.tierLabel(d.tier),
        cls: 'uxw-sc-row',
        onPick: (row) => uxInfo({ from: row, root: m, title: W.tierLabel(d.tier), lines: sentences(W.TIER_NOTE[d.tier]), facts: [[t('他社', 'Rivals'), t(`${v.rivals} 社`, `${v.rivals}`)]] }),
      }),
    ];
    if (v.hot.length)
      rows.push(
        uxRow({
          ico: ico('fire', '#ffb81f', 2),
          name: t('売れ筋', 'In demand'),
          value: t(`${v.hot.length} 品`, `${v.hot.length}`),
          cls: 'uxw-sc-row',
          onPick: (row) =>
            uxInfo({
              from: row,
              root: m,
              title: t('売れ筋', 'In demand'),
              lines: [t('この町で需要の多い商品。', 'Goods this town wants most.')],
              facts: v.hot.slice(0, 5).map((x) => [x.name, el('span.uxw-sc-hot', x.icon)] as const),
            }),
        }),
      );
    p.append(uxRows(rows, { cls: 'uxw-sc-rows' }));
  }
  const go = safe(() => {
    close();
    v.go();
  });
  if (v.kind === 'move')
    p.append(
      leverBox({
        what: t(`${d.name}に進出する`, `Expand into ${d.name}`),
        rows: [
          [t('入国料', 'Permit'), W.money(v.fee)],
          [t('残る資金', 'Funds left'), W.money(Math.round(v.money - v.fee))],
        ],
        label: t('進出', 'GO'),
        cap: t('引いて進出', 'Pull to expand'),
        done: [t('未申請', 'Pending'), t('申請済', 'Filed')],
        go: () => {
          close();
          v.go();
        },
      }),
    );
  else if (v.kind === 'short') p.append(gapBox(t('入国料', 'Permit'), v.fee, v.money));
  else if (v.why) p.append(line(v.kind === 'letter' ? 'mail' : 'lock', bare(v.why), 'warn'));
  const keys = el('div.uxw-sc-keys');
  if (v.kind === 'go') keys.append(uxKey(t(`${d.name}へ移動`, `Go to ${d.name}`), go, { kind: 'main', big: true, ico: 'next' }));
  else if (v.kind === 'rankup') keys.append(uxKey(t('進出する…', 'Expand…'), go, { kind: 'main', big: true, ico: 'next' }));
  else if (v.kind !== 'move') keys.append(uxKey(t('進出する', 'Expand'), undefined, { disabled: true }));
  keys.append(uxKey(t('閉じる', 'Close'), safe(close), { kind: 'weak' }));
  p.append(keys);
  m.addEventListener('click', (e) => {
    if (e.target === m) close();
  });
  m.addEventListener('pointerdown', (e) => e.stopPropagation());
  m.append(p);
  v.host.append(m);
  uxSfx('open');
}

// ---------------------------------------------------------------- 地図の上の札（縮小の札・境界の名前・吹き出し）の着せ替え

/** 絵文字 → ドットの絵（段 UIX4a：全段の表 EMOJI_DOT に、この段だけの絵を重ねる） */
const EMOJI_ICO: Record<string, string> = { ...EMOJI_DOT, '🏗': 'hammer', '📖': 'book', '💥': 'fire' };
/** 文の中の絵文字を、ドットの絵に替える（知らない絵文字は外す）。root の中の文字だけを書き換える（要素・聞き手はそのまま） */
export function swapEmoji(root: HTMLElement, color = '#1a1c2e') {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n as Text);
  for (const tx of texts) {
    const src = tx.data;
    if (!/\p{Extended_Pictographic}/u.test(src)) continue;
    const out: (Node | string)[] = [];
    let buf = '';
    for (const ch of src) {
      if (/\p{Extended_Pictographic}/u.test(ch)) {
        if (buf) out.push(buf);
        buf = '';
        const name = EMOJI_ICO[ch];
        if (name) out.push(wIcon(name, { color, hi: color, lo: color, scale: 1 }));
      } else if (ch !== '️' && ch !== '‍') buf += ch;
    }
    if (buf.trim() || !out.length) out.push(buf);
    tx.replaceWith(...out);
  }
}
/** 地図の上の札（.isl-wbadge）・吹き出しの中身：絵文字をドットの絵に。見た目は land.css（今の要素を着せ替える） */
export function decoWorldUx(e: HTMLElement, kind: 'badge' | 'pop') {
  e.classList.add('uxw-deco');
  swapEmoji(e, kind === 'badge' ? '#f4ecd4' : '#ffb81f');
}
