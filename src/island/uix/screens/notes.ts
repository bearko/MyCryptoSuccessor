/**
 * 束 R（R6b）：研究ノートを、窓の階層（一覧の窓 → 説明の窓）にした画面。器は今の札（p1/digui.ts の openNotes）。
 * - 一覧：要点（見つけた出土品の数）と「？」・研究ポイント／研究の施策／あゆみ／問いの行・町のタブ・お題と出土品の棚（絵・名前・研究 Lv）・石板の行。
 * - 説明の窓：出土品（研究 Lv・掘った数・次の Lv まで・復刻品・売れる所）・石板（本文とノウハウ）・研究ポイントの入り方の棒・研究の施策のキー。
 * 掘る・数える・施策を行う働きは今のまま（中身の要素は本体から受け取る）。
 */
import { t } from '../../../i18n';
import { el } from '../dom';
import { hasIcon } from '../icons';
import { uxKey } from '../parts';
import { openInfo, uxHelp, uxInfo, uxRow, uxRows } from '../win';
import './notes.css';
import type { NoteItemView, NoteTabletView, NotesView } from './w-slots';

const ICO = (name: string, alt = 'star') => (hasIcon(name) ? name : alt);

/** 出土品の札（棚）：絵・名前・研究 Lv の印。押すと説明の窓 */
function itemRow(x: NoteItemView): HTMLElement {
  const pic = el(`span.uxnt-pic${x.known ? '' : '.is-unknown'}`, x.ico(48));
  return uxRow({
    ico: pic,
    name: x.known ? x.name : t('？？？', '???'),
    lamp: x.known ? { kind: x.max ? 'good' : '', on: true, text: `${x.lv}` } : null,
    dim: !x.known,
    cls: `uxnt-item${x.topic ? ' is-topic' : ''}`,
    onPick: (row) => itemInfo(x, row),
  });
}
function itemInfo(x: NoteItemView, row: HTMLElement) {
  if (!x.known) return uxInfo({ ico: el('span.uxnt-pic.is-unknown', x.ico(64)), title: t('？？？', '???'), lines: [x.topic ? t('この層のお題。まだ見つけていない。', 'This layer’s target. Not found yet.') : t('まだ見つけていない。', 'Not found yet.')], from: row });
  const facts: [string, string][] = [
    [t('研究 Lv', 'Research Lv'), `${x.lv} / 5`],
    [t('掘った数', 'Dug'), `${x.n}`],
  ];
  if (!x.max) facts.push([t('次の Lv まで', 'To next Lv'), x.capped ? t('上限（研究の目利きで上がる）', 'Capped (Keen research)') : t(`あと ${x.left ?? 0} 個`, `${x.left ?? 0} more`)]);
  if (x.relic) facts.push([t('復刻品', 'Revival'), x.relic[0].replace(/^復刻品[：:]\s*/, '').replace(/^Revival: /, '')]);
  if (x.series) facts.push([t('売れる所', 'Sells'), x.series[0]]);
  uxInfo({ ico: el('span.uxnt-pic', x.ico(64)), title: x.name, lines: x.topic ? [t('この層のお題。', 'This layer’s target.')] : [], facts, from: row });
}
function tabletRow(x: NoteTabletView): HTMLElement {
  return uxRow({
    ico: x.ico(32),
    name: x.read ? x.title : t('？？？', '???'),
    lamp: x.policy ? { kind: x.policyOpen ? 'good' : '', on: x.policyOpen, ico: 'note' } : null,
    dim: !x.read,
    cls: 'uxnt-tab',
    onPick: (row) =>
      x.read
        ? uxInfo({
            ico: x.ico(48),
            title: x.title,
            lines: [x.text, ...(x.know ? [`「${x.know}」`] : [])],
            facts: x.policy ? [[t('経営方針', 'Policy'), x.policyOpen ? x.policy : t(`${x.policy}（1 / 2）`, `${x.policy} (1 / 2)`)]] : [],
            long: true,
            from: row,
          })
        : uxInfo({ ico: x.ico(48), title: t('？？？', '???'), lines: [t('この町の荒れ地のどこかに眠っている', 'Somewhere under this town’s wastelands')], from: row }),
  });
}
const head = (text: string, n?: string) => el('h4.uxnt-h', el('span', text), n ? el('b.ux-num', n) : null);
const shelf = (items: NoteItemView[]) => uxRows(items.map(itemRow), { grid: true, cls: 'uxnt-shelf' });

/** 研究ノートの中身を描く（札の中身を入れ替える） */
export function notesUx(body: HTMLElement, v: NotesView) {
  // 描き直しで行が作り直されたら、開いていた説明の窓は閉じる（中身が古くなるため）
  openInfo()?.drop();
  const help = [t('出土品は何度も出る。重なるほど研究 Lv が上がる。', 'Finds repeat. More finds raise research level.'), t('お題は各層に 1 つ。そろえて町の長に発表する。', 'One target per layer. Find them all and present.')];
  if (v.far) help.push(t('まだ出店していない町は出店すると掘れる。', 'Open a shop in a town to dig there.'));
  if (v.dungeon) help.push(v.dungeon.note);
  const top = el('div.uxnt-top', el('span.uxnt-sum', el('span', t('出土品', 'Finds')), el('b.ux-num', `${v.found}/${v.all}`)), uxHelp(t('研究ノート', 'Notebook'), help));
  const rows: HTMLElement[] = [];
  for (const [i, q] of v.questions.entries())
    rows.push(uxRow({ ico: ICO('note'), name: t(`問い ${i + 1}`, `Question ${i + 1}`), lamp: q.done ? { kind: 'good', on: true, ico: 'check' } : { kind: '', on: false, text: t('？', '?') }, onPick: (row) => uxInfo({ title: t(`問い ${i + 1}`, `Question ${i + 1}`), lines: [q.text], facts: [[t('答え', 'Answer'), q.done ? t('分かった', 'Found') : t('まだ', 'Not yet')]], from: row }) }));
  rows.push(
    uxRow({
      ico: ICO('flask', 'star4'),
      name: t('研究ポイント', 'Research points'),
      cls: 'uxnt-rp',
      onPick: (row) => {
        const info = uxInfo({ title: t('研究ポイントの入り方', 'RP by source'), from: row, cls: 'uxnt-chart is-tall' });
        info.body.append(v.rpStack());
      },
    }),
    uxRow({
      ico: ICO('book', 'note'),
      name: t('研究の施策', 'Research work'),
      cls: 'uxnt-study',
      onPick: (row) => {
        const info = uxInfo({ title: t('研究の施策', 'Research work'), lines: [t('出土品の整理と文献調査。月に 1 回ずつ。', 'Sorting and surveys, once a month each.')], from: row, cls: 'is-tall' });
        info.body.append(v.study());
      },
    }),
  );
  if (v.ayumi) {
    const go = v.ayumi;
    rows.push(uxRow({ ico: ICO('book', 'note'), name: t('あゆみ', 'Our story'), cls: 'uxnt-ayumi isl-note-ayumi', onPick: () => go() }));
  }
  // 町：いま見ている町の 1 行。押すと、町を選ぶ説明の窓（町の名前のキー）
  const cur = v.tabs.find((x) => x.on);
  rows.push(
    uxRow({
      ico: 'flag',
      name: cur?.name ?? t('町', 'Town'),
      cls: 'uxnt-town',
      onPick: (row) => {
        // 出店した町（とダンジョン）だけを並べる。まだの町（いまのランクまで）は弱いキー「ほかの町」で同じ窓の中で替える（送らずに見える数に）
        const far = v.tabs.filter((x) => !x.visited && x.reach);
        const keys = (xs: typeof v.tabs) => xs.map((x) => uxKey(x.name, () => (info.drop(), x.pick()), { ico: x.here ? 'flag' : null, kind: x.on ? 'main' : 'weak', cls: `uxnt-tabk isl-note-tab${x.on ? ' is-on' : ''}${x.visited ? '' : ' is-far'}` }));
        const box = el('div.uxnt-tabs', keys(v.tabs.filter((x) => x.visited || x.on)));
        const info = uxInfo({
          title: t('町を選ぶ', 'Pick a town'),
          from: row,
          cls: 'uxnt-pick is-tall',
          side: far.length ? { label: t(`ほかの町 ${far.length}`, `${far.length} more`), onPick: () => (box.replaceChildren(...keys(far)), info.el.querySelector<HTMLElement>('.uxv-side')?.setAttribute('hidden', '')) } : undefined,
        });
        info.body.append(box);
      },
    }),
  );
  const kids: (HTMLElement | null)[] = [top, uxRows(rows, { cls: 'uxnt-rows' })];
  if (v.dungeon) {
    for (const g of v.dungeon.groups) {
      kids.push(head(g.title));
      for (const r of g.ranks) kids.push(el(`small.uxnt-rank.is-${r.tier}`, r.label), shelf(r.items));
    }
  } else {
    const got = (xs: NoteItemView[]) => `${xs.filter((x) => x.known).length}/${xs.length}`;
    kids.push(head(t('お題', 'Targets'), got(v.topics)), shelf(v.topics), head(t('出土品', 'Finds'), got(v.finds)), shelf(v.finds));
    if (v.tabletsHere.length) kids.push(head(t('石板', 'Tablets'), `${v.tabletsHere.filter((x) => x.read).length}/${v.tabletsHere.length}`), uxRows(v.tabletsHere.map(tabletRow), { cls: 'uxnt-tablets' }));
    if (v.back) kids.push(el('div.uxnt-foot', uxKey(t('発掘に戻る', 'Back to digging'), v.back, { kind: 'main', ico: null })));
  }
  body.replaceChildren(el('div.uxnt-page', kids));
}
