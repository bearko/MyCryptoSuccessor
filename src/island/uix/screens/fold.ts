/**
 * 束 Q（W2I・R4-02・R3-22）：長い画面をたたむ型（docs/ISLAND_UIX.md「画面：長い画面をたたむ型」）。
 * 下の帯のサブタブから開いた画面（p1/parts.ts）に、描くたびに当てる。画面ごとの決まりは SPECS（選び方は CSS のセレクタ）。
 * 中身・数字・遊びの決まりは変えない（並べる順・見せる量だけ）。
 *
 * 1. 答えの 1 行と主のキー 1 つを先頭に：手を打つ物（行）があれば「〇〇 → ［キー］」。無ければ「いまは手を打つ所がありません」と、次に見るとよい数字 1 つ。
 *    キーは、その行の主のキー（または画面の主のキー）を代わりに押す。押す物が無ければ、その行を開いて見せる。
 *    画面の主のキー（琥珀の面）を答えのキーにしたときは、もとのキーを隠す（琥珀の面は 1 画面に 1 つ）。
 * 2. 説明の文は「？」のキーの中へ（押すと、その場に出る）。
 * 3. 行は手を打つ物から：手を打つ物 → ふつう → 済んだ物。はじめは keep 行まで見せ、残りは「ほか N 件」にたたむ。
 * 4. 行は 1 行（名前・いちばん大事な数字・状態の印。押せるキーは残す）。押すと開く。開けるのは 1 度に 1 つ。
 * チュートリアルのあいだは呼ばれない（p1/parts.ts）。チュートリアルが光らせた物（.is-hot・.is-guide）を含む行は、いつも開いて見せる。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { uxKey, uxLamp } from '../parts';
import { uxSfx } from '../sound';
import type { Ctx } from '../../p1/screens';
import { FOLD_SPECS, txt, type FoldSpec } from './foldspec';
import './fold.css';

// ---------------------------------------------------------------- DOM なしの芯（テストから読む）

/** 行の印：手を打つ物・済んだ物 */
export interface RowFlag {
  hot: boolean;
  done: boolean;
  /** チュートリアルが光らせた物・開いている行：たたまない */
  pin?: boolean;
}
/**
 * 並べる順と、はじめに見せる数。手を打つ物 → ふつう → 済んだ物（同じ組の中は今の順）。
 * 見せるのは keep 行まで（たたまない行は全部）。たたむのが 1 行だけなら、たたまない（「ほか 1 件」は出さない）
 */
export function foldOrder(flags: RowFlag[], keep: number): { order: number[]; shown: number } {
  const rank = (f: RowFlag) => (f.pin || f.hot ? 0 : f.done ? 2 : 1);
  const order = flags.map((_, i) => i).sort((a, b) => rank(flags[a]) - rank(flags[b]) || a - b);
  // 手を打つ物は先頭に並べるだけ（多すぎるときは、それも「ほか N 件」へ）
  let shown = Math.min(keep, flags.length);
  // たたんだ物の中に、たたまない行があれば、そこまで見せる
  order.forEach((i, k) => {
    if (flags[i].pin) shown = Math.max(shown, k + 1);
  });
  if (flags.length - shown <= 1) shown = flags.length;
  return { order, shown };
}
/** 答えの 1 行（手を打つ物が無いとき） */
export const CALM = () => t('いまは手を打つ所がありません', 'Nothing needs you here right now');
/** 「ほか N 件」 */
export const moreText = (n: number) => t(`ほか ${n} 件`, `${n} more`);

// ---------------------------------------------------------------- 覚えておくこと（画面ごと。開き直しても同じ形）

/** 開いている行（画面:リスト → 行の名前） */
const openRow = new Map<string, string>();
/** 「ほか N 件」を開いた組 */
const moreOn = new Set<string>();
/** 「？」を開いた画面 */
const whyOn = new Set<string>();
/** 行を押す聞き手を付けた箱 */
const wired = new WeakSet<HTMLElement>();

/** 押せる物（行の中で押したときは、行を開かない） */
const INNER = 'button, a, input, select, textarea, label, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], .ux-key';
/** チュートリアル・案内が光らせた物 */
const PIN = '.is-hot, .is-guide, .is-focus';

/** 行の名前（開いている行を覚える鍵・答えの 1 行に出す名前） */
function rowName(row: HTMLElement, spec: FoldSpec): string {
  const ds = row.dataset;
  const key = ds.key ?? ds.mat ?? ds.ad ?? ds.hero ?? ds.uid ?? ds.order ?? ds.dept;
  // 名前の要素：決まりの物 → 名前の太字 → 名前の行の先頭（querySelector の , は文書の順なので、1 つずつ試す）
  const nm = [spec.name, '.uxh-name > b', '.uxp-card-name > b', '.uxp-card-name > :first-child', 'b'].reduce<HTMLElement | null>((a, q) => a ?? (q ? row.querySelector<HTMLElement>(q) : null), null);
  const text = txt(nm ?? row).slice(0, 24);
  return key ? `${key}|${text}` : text;
}
const shortName = (k: string) => (k.includes('|') ? k.split('|')[1] : k);

/** 連なっている（間にほかの要素をはさまない）兄弟の組に分ける */
function runs(items: HTMLElement[]): HTMLElement[][] {
  const out: HTMLElement[][] = [];
  const set = new Set(items);
  for (const it of items) {
    const prev = it.previousElementSibling as HTMLElement | null;
    const last = out[out.length - 1];
    if (last && prev && set.has(prev) && last[last.length - 1] === prev) last.push(it);
    else out.push([it]);
  }
  return out;
}

/** 行を 1 行にする（たたむ物があるときだけ）。開いている行・光らせた物を含む行は開く */
function makeRow(row: HTMLElement, id: string, li: number, head: string | undefined, name: string) {
  const card = row.classList.contains('uxp-card');
  let can = false;
  if (card) {
    can = !!row.querySelector(':scope > .uxp-card-body > .uxp-card-desc, :scope > .uxp-card-body > .uxp-card-foot');
    row.classList.add('uxfd-card');
  } else {
    const kids = [...row.children] as HTMLElement[];
    const keep = head ? kids.filter((k) => k.matches(head)) : kids.slice(0, 1);
    if (!keep.length) return;
    keep.forEach((k) => k.classList.add('uxfd-keep'));
    can = kids.length > keep.length;
  }
  if (!can) return;
  const open = openRow.get(`${id}:${li}`) === name || !!row.querySelector(PIN);
  row.classList.add('uxfd-row');
  row.classList.toggle('is-open', open);
  row.dataset.uxfL = String(li);
  row.dataset.uxfName = name;
  row.setAttribute('aria-expanded', String(open));
  if (!row.hasAttribute('tabindex')) row.tabIndex = 0;
}

/** 行を開く（同じリストのほかの行は閉じる）。open が false なら閉じる */
function setOpen(host: HTMLElement, id: string, row: HTMLElement, open: boolean) {
  const li = row.dataset.uxfL ?? '0';
  host.querySelectorAll<HTMLElement>(`.uxfd-row.is-open[data-uxfd-l="${li}"]`).forEach((r) => {
    if (r === row || r.querySelector(PIN)) return;
    r.classList.remove('is-open');
    r.setAttribute('aria-expanded', 'false');
  });
  row.classList.toggle('is-open', open);
  row.setAttribute('aria-expanded', String(open));
  if (open) openRow.set(`${id}:${li}`, row.dataset.uxfName ?? '');
  else openRow.delete(`${id}:${li}`);
}

/** 行を押したら開く・閉じる（箱に 1 回だけ付ける） */
function wire(host: HTMLElement, id: () => string) {
  if (wired.has(host)) return;
  wired.add(host);
  const toggle = (row: HTMLElement) => {
    setOpen(host, id(), row, !row.classList.contains('is-open'));
    uxSfx('page', { step: 2 });
  };
  host.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement | null;
    const row = tg?.closest<HTMLElement>('.uxfd-row');
    if (!row || !host.contains(row)) return;
    const inner = tg?.closest(INNER);
    if (inner && inner !== row && row.contains(inner)) return;
    toggle(row);
  });
  host.addEventListener('keydown', (e) => {
    const tg = e.target as HTMLElement | null;
    if (!tg?.classList.contains('uxfd-row') || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    toggle(tg);
  });
}

/** 画面 id の決まりで、箱をたたむ（描くたびに呼ぶ） */
export function foldUx(_ctx: Ctx, host: HTMLElement, id: string) {
  const spec = FOLD_SPECS[id];
  if (!spec || !host.isConnected) return;
  host.querySelectorAll(':scope > .uxfd-ans').forEach((x) => x.remove());
  host.dataset.uxfId = id;
  wire(host, () => host.dataset.uxfId ?? id);
  host.classList.add('uxfd-host');
  // 2. 説明の文
  const notes = spec.notes ? [...host.querySelectorAll<HTMLElement>(spec.notes)].filter((n) => !n.closest('.uxfd-ans') && !n.querySelector(PIN)) : [];
  notes.forEach((n) => n.classList.add('uxfd-note'));
  host.classList.toggle('uxfd-why', whyOn.has(id));
  // 3・4. 行
  let hotRows: HTMLElement[] = [];
  (spec.lists ?? []).forEach((ls, li) => {
    const items = [...host.querySelectorAll<HTMLElement>(ls.item)].filter((x) => !x.closest('.uxfd-ans'));
    runs(items).forEach((run, ri) => {
      const flags = run.map((r) => ({ hot: !!ls.hot && (r.matches(ls.hot) || !!r.querySelector(ls.hot)), done: !!ls.done && (r.matches(ls.done) || !!r.querySelector(ls.done)), pin: !!r.querySelector(PIN) || r.matches(PIN) }));
      if (li === 0) hotRows.push(...run.filter((_, i) => flags[i].hot));
      const gk = `${id}:${li}:${ri}`;
      const { order, shown } = foldOrder(ls.sort === false ? flags.map((f) => ({ hot: false, done: false, pin: f.pin })) : flags, moreOn.has(gk) ? run.length : (ls.keep ?? 4));
      // 並べ直す（いまの組の場所のまま）
      const parent = run[0].parentElement;
      if (!parent) return;
      parent.querySelectorAll(`:scope > .uxfd-more-key[data-uxfd-g="${gk}"]`).forEach((x) => x.remove());
      const anchor = document.createComment('');
      run[0].before(anchor);
      order.forEach((i) => anchor.before(run[i]));
      anchor.remove();
      order.forEach((i, k) => {
        const r = run[i];
        r.classList.toggle('uxfd-more', k >= shown);
        // 押すと選ぶ・開く札（is-tap）は、もとの押し方のまま（たたまない。並べ方と「ほか N 件」だけ）
        if (ls.row !== false && !r.classList.contains('is-tap')) makeRow(r, id, li, ls.head, rowName(r, spec));
      });
      if (shown < run.length) {
        const n = run.length - shown;
        const key = uxKey(el('b', moreText(n)), () => {
          moreOn.add(gk);
          run.forEach((r) => r.classList.remove('uxfd-more'));
          key.remove();
          uxSfx('page', { step: 2 });
        }, { kind: 'weak', ico: 'down', cls: 'uxfd-more-key', attrs: { 'data-uxfd-g': gk, 'aria-label': moreText(n) } });
        run[order[run.length - 1]].after(key);
      }
    });
  });
  if (spec.hot) hotRows = [...host.querySelectorAll<HTMLElement>(spec.hot)].filter((x) => !x.closest('.uxfd-ans'));
  // 1. 答えの 1 行と主のキー（答えのキーが琥珀の主なら、ほかの主のキーはふつうの面に：琥珀は 1 画面に 1 つ）
  const ans = answer(host, id, spec, hotRows, notes.length > 0);
  host.prepend(ans);
  if (ans.querySelector('.uxfd-ans-key')) host.querySelectorAll('.ux-key--main, .isl-btn.is-on').forEach((b) => !b.closest('.uxfd-ans') && !b.classList.contains('uxfd-proxied') && b.classList.add('uxfd-dim-main'));
  // 先に見せる物：同じ箱の中で先頭へ（DOM は動かさず、並びの順だけ。描き直しで作り直す画面でも残らない）
  if (spec.first)
    host.querySelectorAll<HTMLElement>(spec.first).forEach((x) => {
      x.classList.add('uxfd-first');
      x.parentElement?.classList.add('uxfd-firstp');
    });
}

/** 答えの 1 行と主のキー（と「？」） */
function answer(host: HTMLElement, id: string, spec: FoldSpec, hot: HTMLElement[], why: boolean): HTMLElement {
  const n = hot.length;
  const first = hot[0];
  const name = first ? shortName(first.dataset.uxfName ?? rowName(first, spec)) : '';
  const main = [...host.querySelectorAll<HTMLButtonElement>('.ux-key--main')].find((b) => !b.closest('.uxfd-ans') && !b.closest('.uxfd-more') && !b.disabled) ?? null;
  host.querySelectorAll('.uxfd-proxied, .uxfd-dim-main').forEach((b) => b.classList.remove('uxfd-proxied', 'uxfd-dim-main'));
  let text = n ? (spec.say?.(n, name) ?? t(`手を打つ物が ${n} つあります`, `${n} things need you`)) : (spec.calm?.() ?? CALM());
  const metric = !n && spec.metric ? spec.metric(host) : null;
  let key: HTMLElement | null = null;
  const target = (n && spec.press ? (first.matches(spec.press) ? (first as HTMLButtonElement) : first.querySelector<HTMLButtonElement>(spec.press)) : null) ?? (spec.main && main && (n || spec.mainCalm) ? main : null);
  if (target && !target.disabled) {
    const label = (n && spec.label?.(name)) || txt(target);
    key = uxKey(el('b', label), () => target.click(), { kind: 'main', cls: 'uxfd-ans-key', strong: true });
    if (target.matches('.ux-key--main, .isl-btn.is-on')) target.classList.add('uxfd-proxied');
  } else if (n && first) {
    const label = spec.label?.(name) ?? t('見る', 'Show');
    key = uxKey(el('b', label), () => {
      setOpen(host, id, first, true);
      first.classList.remove('uxfd-more');
      first.scrollIntoView({ block: 'center', behavior: 'auto' });
    }, { kind: 'main', cls: 'uxfd-ans-key', strong: true });
    // 行の中に琥珀の主のキーがあれば、答えのキーが主（琥珀は 1 つ）
    first.querySelectorAll('.ux-key--main').forEach((b) => b.classList.add('uxfd-dim-main'));
  }
  if (!n && spec.calmText) text = spec.calmText(host) ?? text;
  const whyKey = why
    ? uxKey(el('b', t('？', '?')), () => {
        if (whyOn.has(id)) whyOn.delete(id);
        else whyOn.add(id);
        host.classList.toggle('uxfd-why', whyOn.has(id));
        whyKey?.setAttribute('aria-pressed', String(whyOn.has(id)));
        uxSfx('page', { step: 2 });
      }, { kind: 'weak', cls: 'uxfd-why-key', attrs: { 'aria-label': t('説明', 'Explain'), 'aria-pressed': String(whyOn.has(id)) } })
    : null;
  return el(
    `div.uxfd-ans${n ? '.is-act' : '.is-calm'}`,
    { role: 'status' },
    el('div.uxfd-ans-top', uxLamp(n ? '' : 'cyan', true), el('p.uxfd-ans-t', el('b', text), metric ? el('span.uxfd-ans-m', metric) : null), whyKey),
    key,
  );
}
