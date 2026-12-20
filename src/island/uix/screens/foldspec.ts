/**
 * 束 Q（W2I）：長い画面をたたむ型の、画面ごとの決まり（uix/screens/fold.ts が読む。DOM なし：セレクタと言葉だけ）。
 * 画面の id は p1/menus.ts の ScreenId。決まりの無い画面は たたまない。
 * - notes：説明の文（「？」の中へ）
 * - lists：行。item（行）・head（たたんだときに残す子。uxp-card は名前の行・絵・右のキーを残す）・hot（手を打つ物）・done（済んだ物）・keep（はじめに見せる行の数）
 * - say／label：手を打つ物があるときの 1 行とキーの字。press：手を打つ行の中で、答えのキーが代わりに押すキー。main：画面の主のキーを答えのキーにする
 * - calm：手を打つ物が無いときの 1 行（既定「いまは手を打つ所がありません」）
 */
import { t } from '../../../i18n';

export interface FoldList {
  item: string;
  head?: string;
  hot?: string;
  done?: string;
  keep?: number;
  /** false：行をたたまない（並べ替えと「ほか N 件」だけ） */
  row?: boolean;
  /** false：並べ替えない（順に意味がある：持ち場の ①→④） */
  sort?: boolean;
}
export interface FoldSpec {
  notes?: string;
  lists?: FoldList[];
  /** 答えに数える手を打つ物（無ければ lists[0] の hot） */
  hot?: string;
  /** 行の名前の要素 */
  name?: string;
  say?: (n: number, name: string) => string;
  label?: (name: string) => string;
  press?: string;
  main?: boolean;
  /** 手を打つ物が無くても、画面の主のキーを答えのキーにする */
  mainCalm?: boolean;
  calm?: () => string;
  calmText?: (host: HTMLElement) => string | null;
  metric?: (host: HTMLElement) => string | null;
  /** 答えのすぐ下へ移す物（手を打つ物の一覧。並べ方だけ） */
  first?: string;
}

/** 説明の文（どの画面にも共通の形） */
const NOTE = 'p.uxb-dim, p.uxh-note, p.uxk-note, p.isl-dim, p.uxr-line.is-dim, p.uxd-dl-dim, p.uxk-bd-lead, p.uxh-lane-note';
/** 行の字（要素の境目に空白を入れて、1 行に） */
export function txt(e: Element | null): string {
  if (!e) return '';
  const out: string[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === 3) out.push(n.textContent ?? '');
    else if (n.nodeType === 1 && !(n as Element).classList.contains('ux-vh')) {
      out.push(' ');
      n.childNodes.forEach(walk);
      out.push(' ');
    }
  };
  walk(e);
  return out.join('').replace(/\s+/g, ' ').trim();
}

/** 法務（契約・特許・争い）：主のキーがある札が手を打つ物 */
const LEGAL: FoldSpec = {
  notes: NOTE,
  lists: [{ item: '.uxp-card', hot: '.ux-key--main', keep: 4 }],
  say: (_n, nm) => t(`「${nm}」に打てる手があります`, `You can act on ${nm}`),
  press: '.ux-key--main',
};

export const FOLD_SPECS: Record<string, FoldSpec> = {
  // マーケ → 市場調査
  data: {
    notes: NOTE,
    lists: [
      { item: '.uxb-datacard:not(.is-relic):not(.is-soon)', hot: '.is-rec', done: '.is-off', keep: 3 },
      { item: '.uxb-datacard.is-relic, .uxb-datacard.is-soon', done: '.is-off, .is-soon', keep: 2 },
    ],
    say: (_n, nm) => t(`いちばんの狙い目は「${nm}」です`, `Your best bet: ${nm}`),
    main: true,
    mainCalm: true,
  },
  outlook: { notes: NOTE, lists: [{ item: '.uxp-card', keep: 4 }] },
  // 物流 → 調達
  buy: {
    notes: NOTE,
    lists: [{ item: '.uxb-mat', head: '.uxb-mat-head, .uxb-mat-meter, .uxb-pend', hot: '.ux-key--main', keep: 4 }],
    name: '.uxb-mat-name',
    say: (n, nm) => (n > 1 ? t(`「${nm}」ほか ${n - 1} つの素材が切れています`, `${nm} and ${n - 1} more are out`) : t(`「${nm}」が切れています（注文もまだ）`, `${nm} is out (not ordered yet)`)),
    press: '.ux-key--main',
    calm: () => t('切れている素材はありません', 'No materials have run out'),
  },
  bom: { notes: NOTE, lists: [{ item: '.uxb-bomcard', keep: 4 }], calm: () => t('いまは手を打つ所がありません（素材と粗利の表です）', 'Nothing to do here (materials and margins)') },
  // 人事 → 育成
  growth: {
    notes: NOTE,
    lists: [
      { item: '.uxh-grow-list > .uxp-card', hot: '.uxh-can', keep: 3 },
      { item: '.uxh-grow > .uxh-sec:not(:has(.uxh-grow-list))', head: ':first-child', keep: 9 },
    ],
    name: '.uxh-name',
    say: (n) => t(`昇格できる人が ${n} 人います`, `${n} can be promoted`),
    press: '.uxh-promo',
    calm: () => t('いまは昇格できる人がいません（Lv を上げると昇格できます）', 'Nobody can be promoted yet (reach the level cap first)'),
  },
  // 人事 → 給与・労務
  pay: {
    notes: NOTE,
    lists: [{ item: '.uxh-paylist > *', head: '.uxh-paycard-top', hot: '.uxh-mor.is-bad, .uxh-mor.is-low', done: '.uxh-mor.is-high', keep: 3 }],
    name: '.uxh-name',
    say: (n) => t(`士気が下がっている人が ${n} 人います`, `${n} have low morale`),
    label: (nm) => t(`${nm}の給与を見る`, `See ${nm}’s pay`),
    calm: () => t('士気の低い人はいません', 'Nobody has low morale'),
  },
  // 人事 → ヒーローの配置
  staff: {
    notes: NOTE,
    lists: [
      { item: '.uxh-lane', head: '.uxp-head', hot: '.isl-slot.is-empty', keep: 9, sort: false },
      { item: '.uxh-st .uxd-roles .uxp-card', keep: 3 },
    ],
    hot: '.uxh-lane:has(.isl-slot.is-empty)',
    name: '.uxp-head .ux-tape',
    say: (n, nm) => (n > 1 ? t(`空いている持ち場があります（${nm}ほか ${n - 1} つ）`, `Empty posts: ${nm} and ${n - 1} more`) : t(`空いている持ち場があります（${nm}）`, `Empty post: ${nm}`)),
    label: (nm) => t(`${nm}に置く`, `Assign to ${nm}`),
    press: '.isl-slot.is-empty',
    calm: () => t('持ち場は埋まっています', 'All posts are filled'),
  },
  org: { notes: NOTE, lists: [{ item: '.isl-org-branch > .isl-org-dept', head: ':first-child', keep: 4 }] },
  side: { notes: NOTE, lists: [{ item: '.isl-side-card', keep: 3 }] },
  hire: {
    notes: NOTE,
    hot: '.uxh-go',
    press: '.uxh-go',
    say: () => t('待機中のヒーローがいます', 'Some heroes are waiting for a post'),
    first: '.uxh-page > .uxh-sec:has(.uxh-cands)',
    calmText: (host) => {
      const n = host.querySelectorAll('.uxh-cand').length;
      return n ? t(`雇える候補が ${n} 人います（下で見くらべる）`, `${n} candidates to compare below`) : null;
    },
  },
  ceo: { notes: NOTE, lists: [{ item: '.uxh-ceo > .uxh-sec:not(.uxh-cha)', head: ':first-child', keep: 9 }] },
  // システム → 設備投資
  invest: {
    notes: NOTE,
    lists: [
      { item: '.uxk-iv-sec', head: '.uxp-head', hot: '.uxk-iv-card .ux-key--main', keep: 9 },
      { item: '.uxk-iv-card', done: '.is-max', keep: 3 },
    ],
    say: (_n, nm) => t(`いちばん効く設備は「${nm}」にあります`, `Best upgrade is at ${nm}`),
    press: '.ux-key--main',
    calm: () => t('いま買える設備はありません', 'No upgrades you can buy now'),
  },
  // 経営企画 → 予算と部門
  budget: {
    notes: NOTE,
    lists: [{ item: '.uxk-bd-list > section', head: '.uxk-bd-top', hot: '.uxk-bd-rest.is-bad', keep: 5 }],
    say: (n) => t(`予算を超えた部門が ${n} つあります`, `${n} departments are over budget`),
    label: (nm) => t(`${nm}の予算を見る`, `See ${nm}’s budget`),
    calm: () => t('予算を超えた部門はありません', 'No department is over budget'),
  },
  // 経営企画 → 受け箱（提案の並べ方だけ。カードの中身は提案の束の物）
  props: {
    notes: NOTE,
    lists: [
      { item: '.uxd-inbox-list > .uxp-card', keep: 3 },
      { item: '.uxd-dl-paper, .uxr-heads', head: ':first-child', keep: 9 },
      { item: '.uxd-iss-row', keep: 1, row: false },
      { item: '.uxd-gone-row', keep: 1, row: false },
    ],
    hot: '.uxd-inbox-list > .uxp-card',
    say: (n) => t(`届いている提案が ${n} 件あります`, `${n} proposals are waiting`),
    press: '.ux-key',
    label: () => t('いちばん上の提案を開く', 'Open the top proposal'),
    first: '.uxd-inbox',
    calm: () => t('いまは提案がありません（月の締めで届きます）', 'No proposals now (they arrive at month end)'),
  },
  // 総務 → 職場
  env: {
    notes: NOTE,
    lists: [
      { item: '.uxk-ga-card', keep: 3, row: false },
      { item: '.uxk-ga-item', done: '.is-on', keep: 3, row: false },
    ],
  },
  // 物流 → 販売管理
  sales: {
    notes: `${NOTE}, .uxb-legend`,
    lists: [{ item: '.uxb-salesrow', head: '.uxb-salesrow-head', hot: '.is-jam', keep: 2 }],
    hot: '.uxb-salesrow.is-jam',
    say: (n) => t(`品切れのお店が ${n} 軒あります`, `${n} shops are out of stock`),
    label: () => t('見る', 'Show'),
    calm: () => t('品切れのお店はありません', 'No shop is out of stock'),
  },
  // 営業 → 商圏
  area: {
    notes: NOTE,
    hot: '.uxb-cand:has(.ux-key:not(:disabled))',
    name: '.uxp-card-name b',
    say: (n) => t(`出店の候補地が ${n} つあります（取り分が増える順）`, `${n} sites to open a shop (best first)`),
    press: '.ux-key',
    lists: [
      { item: '.uxb-cand', keep: 1, row: false },
      { item: '.uxp-ranks > *', keep: 3, row: false },
      { item: '.uxb-rival', hot: '.is-risk', keep: 3, row: false },
      { item: '.uxb-news, p.uxb-why', keep: 1, row: false },
    ],
  },
  diplo: { notes: NOTE },
  // 決算書
  books: { notes: NOTE, lists: [{ item: '.uxk-bk-sec', head: ':first-child', keep: 9 }] },
  tax: {
    notes: NOTE,
    lists: [{ item: '.uxk-tx-page > .uxk-sec:not(.uxk-tx-head)', head: ':first-child', keep: 9 }],
    calmText: (host) => {
      const tip = host.querySelector('.uxk-tx-tip');
      return tip ? txt(tip).split('。')[0] + t('。', '.') : null;
    },
  },
  ranking: { notes: NOTE },
  pr: { notes: NOTE, lists: [{ item: '.uxb-news', keep: 2 }] },
  ads: {
    notes: NOTE,
    lists: [{ item: '.uxb-ad', hot: '.ux-key--main', done: '.is-locked', keep: 4 }],
    say: (_n, nm) => t(`いま効くのは「${nm}」です`, `${nm} works best now`),
    press: '.ux-key--main',
  },
  missions: { notes: NOTE },
  flow: {
    lists: [
      { item: '.uxb-stage .uxp-list > .uxp-card', keep: 1 },
      { item: '.uxb-stage > .uxb-skill', keep: 1 },
      { item: '.uxb-stage > p.uxb-why', keep: 2, row: false },
      { item: '.uxb-jam-more > *', keep: 1, row: false },
      { item: '.uxb-scm > .uxb-hist', head: ':first-child', keep: 9 },
    ],
    main: true,
    mainCalm: true,
    // 詰まりの札の見出しと一言は、答えの 1 行と同じなので「？」の中へ
    notes: `${NOTE}, .uxb-jam-head, .uxb-jam-say`,
    calmText: (host) => {
      const h = host.querySelector('.uxb-jam-head');
      return h ? txt(h) : null;
    },
  },
  inbox: { notes: NOTE, lists: [{ item: '.uxb-list > .uxb-inq, .uxb-list > .uxp-card', keep: 3 }] },
  sat: { notes: NOTE },
  notes: {
    notes: NOTE,
    lists: [
      { item: '.isl-note-grid > .isl-note-card', keep: 2, row: false },
    ],
  },
  dev: { notes: NOTE, lists: [{ item: '.uxp-card', keep: 4 }] },
  // museum：束 R・R1 で決まりを外した（説明は「くわしく」と「？」の説明の窓へ。空いた枠は札そのもので分かる）
  // trophy：束 R・R1 で決まりを外した（手を打つ物が無い画面。記章は絵と名前の札で全部見せ、説明は「？」と説明の窓へ）
  settings: {},
  mapset: { notes: NOTE },
  contract: LEGAL,
  patent: LEGAL,
  suit: LEGAL,
  ma: { notes: NOTE },
  land: {
    notes: `${NOTE}, p.uxw-ln-intro, p.uxw-ln-tag, p.uxw-ln-note`,
    lists: [{ item: 'section.uxw-ln-sales', head: ':first-child', keep: 9 }],
  },
};
