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
  // 束 R（R9a）：特許・M&A の他社は一覧の行（.uxv-row）になった。行はたたまない（row: false）。手を打つ物は札と行の両方から数える
  lists: [
    { item: '.uxp-card', hot: '.ux-key--main', keep: 4 },
    { item: '.uxv-row', hot: '.ux-key--main', keep: 6, row: false },
  ],
  hot: '.uxp-card:has(.ux-key--main), .uxv-row:has(.ux-key--main)',
  name: '.uxv-name, .uxh-name > b',
  say: (_n, nm) => t(`「${nm}」に打てる手があります`, `You can act on ${nm}`),
  press: '.ux-key--main',
};

export const FOLD_SPECS: Record<string, FoldSpec> = {
  // マーケ → 市場調査
  // 物流 → 調達
  buy: {
    notes: NOTE,
    lists: [{ item: '.uxb-mat', head: '.uxb-mat-head, .uxb-mat-meter, .uxb-pend', hot: '.ux-key--main', keep: 4 }],
    name: '.uxb-mat-name',
    say: (n, nm) => (n > 1 ? t(`「${nm}」ほか ${n - 1} つの素材が切れています`, `${nm} and ${n - 1} more are out`) : t(`「${nm}」が切れています（注文もまだ）`, `${nm} is out (not ordered yet)`)),
    press: '.ux-key--main',
    calm: () => t('切れている素材はありません', 'No materials have run out'),
  },
  bom: { notes: NOTE, lists: [{ item: '.uxb-bomcard', keep: 4 }], calm: () => t('いまは手を打つところがありません（素材と粗利の表です）', 'Nothing to do here (materials and margins)') },
  // growth：束 R・R4 で決まりを外した（要点 1 つと持ち物・ヒーローの行。昇格は説明の窓の主のキー）
  // pay：束 R・R4 で決まりを外した（要点 1 つとヒーローの行。給与の手は説明の窓）
  // staff：束 R・R4 で決まりを外した（要点 1 つと持ち場の札。仕事ごとの説明は「？」の窓へ）
  org: { notes: NOTE, lists: [{ item: '.isl-org-branch > .isl-org-dept', head: ':first-child', keep: 4 }] },
  side: { notes: NOTE, lists: [{ item: '.isl-side-card', keep: 3 }] },
  // hire：束 R・R4 で決まりを外した（要点 1 つと候補の行。人事票と雇うキーは説明の窓へ）
  ceo: { notes: NOTE, lists: [{ item: '.uxh-ceo > .uxh-sec:not(.uxh-cha)', head: ':first-child', keep: 9 }] },
  // budget：束 R・R5a で決まりを外した（要点＝予算を使った割合・部門の行。部門の板は説明の窓へ）
  // props：束 R・R5a で決まりを外した（要点＝届いた提案の数・提案の行と 1 行ずつの項目。中身は今のカードと説明の窓へ）
  // env：束 R・R4 で決まりを外した（要点 1 つとヒーローの行。説明は「？」と説明の窓）
  // 物流 → 販売管理
  sales: {
    notes: `${NOTE}, .uxb-legend`,
    lists: [{ item: '.uxb-salesrow', head: '.uxb-salesrow-head', hot: '.is-jam', keep: 2 }],
    hot: '.uxb-salesrow.is-jam',
    say: (n) => t(`品切れのお店が ${n} 軒あります`, `${n} shops are out of stock`),
    label: () => t('見る', 'Show'),
    calm: () => t('品切れのお店はありません', 'No shop is out of stock'),
  },
  // 束 R（R9a）：返事を待っている使者の行を、手を打つ物に数える（押すと使者の話のカード）
  diplo: { notes: NOTE, hot: '.uxh-dip-wait', name: '.uxv-name', press: '.uxh-dip-wait', say: (_n, nm) => t(`${nm}が返事を待っています`, `${nm} awaits your answer`), label: () => t('返事をする', 'Answer') },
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
  // sat・notes・dev：束 R（R6a・R6b）で決まりを外した（一覧の窓 → 説明の窓。研究ノートは手を打つ物の無い図鑑なので、答えの 1 行は出さない）
  // museum：束 R・R1 で決まりを外した（説明は「くわしく」と「？」の説明の窓へ。空いた枠は札そのもので分かる）
  // trophy：束 R・R1 で決まりを外した（手を打つ物が無い画面。記章は絵と名前の札で全部見せ、説明は「？」と説明の窓へ）
  contract: LEGAL,
  patent: LEGAL,
  suit: LEGAL,
  ma: { notes: NOTE },
  land: {
    notes: `${NOTE}, p.uxw-ln-intro, p.uxw-ln-tag, p.uxw-ln-note`,
    lists: [{ item: 'section.uxw-ln-sales', head: ':first-child', keep: 9 }],
  },
};
