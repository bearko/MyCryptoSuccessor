/**
 * 束 Q（W4D）：エンディング（findings/R8_story.md 9-1。合わせて 2〜3 分・どれも飛ばせる）。finale.ts の幕の中に出す。
 * - E1 スタッフロール：左に遊び手のセーブから作る「あゆみ」（制覇した町の札が Common → Legendary の順に流れる）・右に名前のロール（題の画面のクレジットと同じ中身）。
 * - E2 その後：5 枚・1 枚 1 行。絵は 320×200 の 1 枚（無いあいだは、いまある小物と人の絵を並べた仮の絵：docs/ISLAND_ART_TODO.md）。
 * - E3 記録の 1 枚：スマホで撮って見せられる 1 画面。E4 次の国の予告：世界地図（9 つのランドの紋。5 つは雲の中の灯）。
 * 「動きを減らす」：ロールは流さず、数秒ごとに頁を替える。
 */
import { el } from '../dom';
import { isCalm } from '../prefs';
import { uxSfx } from '../sound';
import { uxKey } from '../parts';
import { C } from './c-deps';
import { creditLines } from './title';
import './ending.css';

/** E2 の 1 枚の絵：地の絵（あれば）か、小物と人を並べた仮の絵（x・y は 320×200 の中の位置、s は倍率） */
export interface AfterArt {
  img?: string;
  sky?: string;
  parts?: { img?: string; who?: number; x: number; y: number; s?: number; flip?: boolean; dim?: boolean }[];
}
export interface EndView {
  rows: { name: string; tier: string; color: string; crest: string; when: string; heir: string | null }[];
  after: { text: string; art: AfterArt }[];
  record: { store: string; rows: [string, string][]; top: { who: number; name: string }[]; cleared: string };
  world: { img: string; name: string; lit: boolean; at: [number, number] }[];
  text: { ayumi: string; credits: string; thanks: string; afterHead: string; card: string; top: string; world: string; worldLine: string; next: string; back: string; go: string; skip: string };
}
export interface EndCtx {
  box: HTMLElement;
  wait: (ms: number, fn: () => void) => void;
  clearT: () => void;
  setSkip: (fn: (() => void) | null) => void;
  setKey: (fn: (() => void) | null) => void;
  next: () => void;
}

/** 長さ（ms）：スタッフロール・その後の 1 枚（自動で次へ）・動きを減らすときの頁替え */
export const END_MS = { roll: 72000, after: 5200, calmPage: 4500 };
/** スタッフロールの長さ：町の数で少し伸びる（60〜90 秒） */
export const rollMs = (towns: number) => Math.max(60000, Math.min(90000, END_MS.roll + Math.max(0, towns - 12) * 1500));

export function playEnding(id: 'e1' | 'e2' | 'e3' | 'e4', v: EndView, c: EndCtx) {
  const calm = isCalm();
  let gone = false;
  const go = () => {
    if (gone) return;
    gone = true;
    c.clearT();
    c.setKey(null);
    c.setSkip(null);
    c.box.onclick = null;
    c.next();
  };
  if (id === 'e1') {
    const ms = rollMs(v.rows.length);
    const towns = el(
      'div.uxe-track',
      v.rows.map((r) =>
        el(
          'div.uxe-town',
          { style: `--tc:${r.color}` },
          el('img', { alt: '', draggable: 'false', src: C.assetUrl(r.crest) }),
          el('div', el('b', r.name), el('small', `${r.tier} · ${r.when}`), r.heir ? el('small', r.heir) : null),
        ),
      ),
    );
    const roll = el('div.uxe-track', el('h3', v.text.credits), creditLines().map((x) => el('p', x)), el('p.uxe-thanks', v.text.thanks));
    c.box.replaceChildren(el('div.uxe-roll', el('section.uxe-col.is-towns', el('h3.uxe-h', v.text.ayumi), el('div.uxe-win', towns)), el('section.uxe-col.is-credits', el('div.uxe-win', roll))));
    c.box.style.setProperty('--roll', `${ms}ms`);
    if (calm) {
      // 流さずに、数秒ごとに頁を替える
      let p = 0;
      const page = () => {
        for (const tr of [towns, roll]) {
          const h = tr.parentElement?.clientHeight ?? 400;
          const max = Math.max(0, tr.scrollHeight - h);
          tr.style.transform = `translate3d(0, ${-Math.min(max, p * h * 0.8)}px, 0)`;
        }
        p++;
        if (p * END_MS.calmPage < ms) c.wait(END_MS.calmPage, page);
      };
      page();
    } else c.box.classList.add('is-rolling');
    c.wait(ms, go);
    c.setSkip(go);
    return;
  }
  if (id === 'e2') {
    let k = 0;
    const show = () => {
      if (k >= v.after.length) return go();
      const a = v.after[k++];
      const art = el('div.uxe-art', a.art.sky ? { style: `--sky:${a.art.sky}` } : null);
      if (a.art.img) {
        // 1 枚絵が読めないときだけ、仮の絵（小物と人）を出す
        const bg = el<HTMLImageElement>('img.uxe-art-bg', { alt: '', draggable: 'false' });
        bg.onerror = () => (bg.remove(), art.classList.add('no-bg'));
        bg.src = C.assetUrl(a.art.img);
        art.append(bg);
      } else art.classList.add('no-bg');
      for (const p of a.art.parts ?? []) {
        const pic = p.who != null ? C.heroIcon(p.who, 64) : el('img', { alt: '', draggable: 'false', src: C.assetUrl(p.img ?? '') });
        pic.classList.add('uxe-art-p');
        if (p.flip) pic.classList.add('is-flip');
        if (p.dim) pic.classList.add('is-dim');
        pic.style.cssText += `;left:${(p.x / 320) * 100}%;top:${(p.y / 200) * 100}%;--s:${p.s ?? 1}`;
        art.append(pic);
      }
      c.box.replaceChildren(el('div.uxe-after', el('h3.uxe-h', `${v.text.afterHead}　${k} / ${v.after.length}`), art, el('p.uxe-line', a.text), uxKey(v.text.go, () => show(), { kind: 'main', big: true, cls: 'uxe-go', attrs: { 'data-fin': 'e2-next' } })));
      if (!calm) {
        art.classList.remove('is-in');
        void art.offsetWidth;
        art.classList.add('is-in');
      }
      uxSfx('page');
      c.clearT();
      c.wait(END_MS.after, show);
    };
    c.setKey(show);
    c.setSkip(go);
    show();
    return;
  }
  if (id === 'e3') {
    const r = v.record;
    c.box.replaceChildren(
      el(
        'div.uxe-rec',
        el(
          'section.uxe-card',
          el('div.uxe-card-head', el('img', { alt: 'My Crypto Successor', draggable: 'false', src: C.assetUrl('island/story/logo.png') }), el('b', v.text.card)),
          el('h3.uxe-store', r.store),
          el('dl', r.rows.flatMap(([a, b]) => [el('dt', a), el('dd', b)])),
          r.top.length ? el('div.uxe-top', el('span', v.text.top), el('div', r.top.map((x) => el('span.uxe-topone', C.heroIcon(x.who, 48), el('small', x.name))))) : null,
          el('p.uxe-cleared', r.cleared),
        ),
        uxKey(v.text.go, () => go(), { kind: 'main', big: true, cls: 'uxe-go', attrs: { 'data-fin': 'e3-next' } }),
      ),
    );
    uxSfx('done');
    c.setKey(go);
    c.setSkip(null);
    return;
  }
  // e4
  const map = el(
    'div.uxe-map',
    v.world.map((w) =>
      el(`div.uxe-land${w.lit ? '.is-lit' : '.is-fog'}`, { style: `left:${w.at[0]}%;top:${w.at[1]}%` }, el('img', { alt: '', draggable: 'false', src: C.assetUrl(w.img) }), w.lit ? el('small', w.name) : el('i.uxe-lamp')),
    ),
  );
  c.box.replaceChildren(el('div.uxe-world', el('h3.uxe-h', v.text.world), map, el('p.uxe-line', v.text.worldLine), el('p.uxe-next', v.text.next), uxKey(v.text.back, () => go(), { kind: 'main', big: true, strong: true, cls: 'uxe-go', attrs: { 'data-fin': 'e4-back' } })));
  c.setKey(go);
  c.setSkip(null);
}
