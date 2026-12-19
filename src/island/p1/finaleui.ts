/**
 * 束 Q（W4D）：終章「Successor」とエンディングの本体の入口（決まりは finale.ts・文は scenes-fin.ts と finalelines.ts・画面は uix/screens/finale.ts）。
 * 本体（main.ts）からは、finaleInit の 1 行・startFinale（都の制覇のあと）・finaleReplay（あゆみ）・確かめの口 finaleDebug だけを使う。
 * - 始めるのは都を制覇したあと（都の束 W4C の onCapitalClear から startFinale() を 1 行で呼ぶ）。本番で勝手に始まる合図は作らない。
 * - 途中で閉じたら：題の画面を抜けて遊び始めたとき（mcs:play）に、続きの場面の頭から出す。
 * - 読み返し（あゆみ・2 回目）：F2 と F6 を省いた短い版。進みとクリアの記録は変えない。
 * 文と画面の束は、始めるときに読む（起動の束に入れない）。
 */
import { isEn, t } from '../../i18n';
import { TIERS, SECTOR_CHIEF, type Tier } from './data';
import { defaultName } from './disaster';
import { extIcon } from './digui';
import {
  CAPITAL_CHIEF,
  CREW,
  OFFICER,
  PARTS,
  autoPicks,
  ayumiRows,
  entrusters,
  f3Voice,
  finRecord,
  finaleBegin,
  finaleClear,
  finalePassed,
  finaleHand,
  finaleResumable,
  inCompany,
  partsFrom,
  partsOf,
  stampers,
  ymOf,
  type FinCard,
  type PartId,
} from './finale';
import { LESSON_COLOR, lessonTypeName, loadLessons } from './lesson';
import { secName } from './lessonms';
import { topicsOf, type P1State } from './model';
import { markSeen } from './story';
import { heroIcon, heroName, money } from './ui';
import { addressOf, registerOf } from './summary';
import { baseId, lineOf, loadVoice } from './voice';
import type { FinVoice } from './finalelines';
import { uxc } from '../uix/screens/c-slots';
import type { FinCall, FinSay, FinStamp } from '../uix/screens/finale';
import type { EndView } from '../uix/screens/ending';
import catalogRaw from '../../generated/catalog.json';

interface FinDeps {
  s: () => P1State;
  root: HTMLElement;
  save: () => void;
  render: () => void;
}
let D: FinDeps | null = null;
/** 終章を出している途中（二重に始めない） */
let playing = false;

/** 本体から 1 回だけ（main.ts の 1 行）。遊び始めたとき、途中の終章があれば続きから */
export function finaleInit(d: FinDeps) {
  D = d;
  window.addEventListener('mcs:play', () => {
    const s = d.s();
    if (finaleResumable(s)) setTimeout(() => void play(PARTS.slice(s.finale!.part), false), 400);
  });
}

/** 都の制覇のあと（W4C の onCapitalClear から 1 行で）：終章を始める（途中なら続きから・クリア済みなら短い版で見直す） */
export function startFinale() {
  if (!D) return;
  const s = D.s();
  const done = !!s.finale?.done;
  const parts = finaleBegin(s);
  D.save();
  void play(parts, done);
}
/** あゆみから見直す（id：'fin' 終章 ／ 'fin-end' エンディング）。短い版・記録は変えない */
export function finaleReplay(id: string) {
  void play(id === 'fin-end' ? partsFrom('e1', true) : partsOf(true), true);
}
/** あゆみの見出しの場面か（本体の playScene が、ここへ回す） */
export const isFinScene = (id: string) => id === 'fin' || id === 'fin-end';

const tierWord: Record<Tier, string> = { C: 'Common', U: 'Uncommon', R: 'Rare', E: 'Epic', L: 'Legendary' };
const tierNo: Record<Tier, number> = { C: 1, U: 2, R: 3, E: 4, L: 5 };
const limeCrest = (tier: Tier) => `mch/Image/LandSectors/04_Lime_${tierNo[tier]}_${tierWord[tier]}.png`;
/** 印の字（偉人の名前の頭の語。日本語 6 字・英語 10 字まで。長い字は枠の中で折り返す） */
const sealOf = (name: string) => [...(name.split(/[・\s]/)[0] || name)].slice(0, isEn ? 10 : 6).join('');
/** その人の声（finalelines.ts へ渡す） */
export function vo(hero: number, salt = 0): FinVoice {
  const { fp, to } = addressOf(hero);
  return { base: baseId(hero) ?? hero, reg: registerOf(hero), fp, to, approved: lineOf(hero, 'approved', salt) };
}
const mineName = () => t('マインちゃん', 'Mine-chan');
const chiefSay = (text: string): FinSay => ({ who: CAPITAL_CHIEF, name: heroName(CAPITAL_CHIEF), role: t('都の長', 'Head of the capital'), text });

async function play(parts: PartId[], replay: boolean) {
  if (!D || playing || !uxc.finale || !parts.length) return;
  playing = true;
  try {
    const [L, S] = await Promise.all([import('./finalelines'), import('./scenes-fin'), loadLessons(), loadVoice()]);
    const s = D.s();
    const store = s.storeName || defaultName();
    const role = (h: number) => ((CREW as readonly number[]).includes(h) ? t('見習い', 'Apprentice') : t('偉人', 'Great figure'));
    // ---- 手札（F3）
    const hand = finaleHand(s);
    const cardView = (c: FinCard) => ({
      key: c.key,
      kind: c.kind,
      name: c.name,
      body: c.body,
      typeName: c.type ? lessonTypeName(c.type) : null,
      color: c.type ? LESSON_COLOR[c.type] : c.kind === 'town' ? '#b5793a' : '#6a7480',
      from: c.kind === 'hero' ? (c.here && c.who != null ? heroName(c.who) : S.F3.fromGone()) : c.kind === 'town' ? S.F3.fromTown(secName(c.sec ?? undefined)) : S.F3.fromCrew(),
      face: c.kind === 'hero' && !c.here ? null : c.who,
    });
    const f3say = (key: string, k: number): FinSay => {
      const c = hand.find((x) => x.key === key);
      if (!c) return { who: null, name: mineName(), text: '' };
      const v = f3Voice(c, k);
      if (v.kind === 'self') return { who: v.who, name: heroName(v.who), role: role(v.who), text: L.finLine(vo(v.who), 'f3', { name: c.name }) };
      const town = c.kind === 'town';
      if (v.kind === 'mine') return { who: null, name: mineName(), text: town ? S.F3.mineTown(secName(c.sec ?? undefined)) : S.F3.mineGone() };
      return chiefSay(town ? S.F3.chiefTown() : S.F3.chiefGone());
    };
    // ---- 人（F4・F5）
    const st = stampers(s);
    const stamps: FinStamp[] = st.list.map((h, i) => ({ who: h, name: heroName(h), role: role(h), text: L.finLine(vo(h, s.day + i), 'f4'), seal: sealOf(heroName(h)) }));
    const top = st.list[0];
    const ent = entrusters(s).map((h) => ({ who: h, role: role(h), text: L.finLine(vo(h), 'f5') }));
    // ---- 上の絵
    const img = (src: string, css: string) => {
      const e = document.createElement('img');
      e.src = `${import.meta.env.BASE_URL}${src}`;
      e.alt = '';
      e.draggable = false;
      e.style.cssText = `image-rendering:pixelated;display:block;${css}`;
      return e;
    };
    const topicIds = topicsOf('l1').length ? topicsOf('l1') : topicsOf(s.sector ?? 'c1');
    const topics = () => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;justify-content:center';
      for (const id of topicIds.slice(0, 4)) row.append(extIcon(id, 56));
      return row;
    };
    const seat = (k: number) => {
      const box = document.createElement('div');
      box.style.cssText = 'position:relative;width:min(320px,82vw);aspect-ratio:320/200;margin:0 auto';
      box.append(img(k >= 4 ? 'island/story/throne_1.png' : 'island/story/throne_0.png', 'width:100%;height:100%'));
      // 都の長の影：枚ごとにうすれる（透明度だけ）
      const shade = [0.85, 0.7, 0.55, 0.4, 0.15, 0][Math.min(5, k)];
      if (shade > 0) {
        const sh = heroIcon(CAPITAL_CHIEF, 96);
        sh.style.cssText += `;position:absolute;left:50%;bottom:4%;transform:translateX(-50%);filter:sepia(1) brightness(.6);opacity:${shade}`;
        box.append(sh);
      }
      if (k >= 4) {
        const sign = document.createElement('span');
        sign.textContent = store;
        sign.style.cssText = 'position:absolute;left:66.5%;top:36.5%;width:10%;height:8%;display:grid;place-items:center;font-size:clamp(8px,1.6vw,12px);line-height:1;color:#3b2a1a;overflow:hidden;white-space:nowrap';
        box.append(sign);
      }
      return box;
    };
    const tablet = () => img('island/story/tablet_2.png', 'width:192px;height:144px;margin:0 auto');
    const ctx = { store, topics, seat, tablet, entrust: ent };
    // ---- エンディング
    const rows = ayumiRows(s);
    const first = rows[0]?.name ?? secName('c1');
    const rec = finRecord(s, store);
    const chiefs = rows.map((r) => SECTOR_CHIEF[r.sector]).filter((x): x is number => x != null);
    const crew = [...CREW];
    const E = S.ENDING;
    const after = E.after(first);
    const ending: EndView = {
      rows: rows.map((r) => {
        const ym = r.months ? ymOf(r.months) : null;
        return {
          name: r.name,
          tier: tierWord[r.tier],
          color: TIERS[r.tier].color,
          crest: limeCrest(r.tier),
          when: ym ? E.row(ym.year, ym.month) : E.rowNone(),
          heir: r.manager != null && inCompany(s, r.manager) ? E.heir(heroName(r.manager)) : null,
        };
      }),
      after: [
        { text: after[0], art: { img: 'island/story/after_0.png', sky: '#e8a86a', parts: [{ img: 'island/story/sign_1.png', x: 160, y: 120, s: 1.6 }, { who: crew[0], x: 92, y: 190, s: 1.1 }, { who: crew[1], x: 228, y: 190, s: 1.1, flip: true }, { who: crew[2], x: 160, y: 196, s: 1.1 }] } },
        { text: after[1], art: { img: 'island/story/after_1.png', sky: '#3a3550', parts: [{ img: 'island/story/ledger_0.png', x: 200, y: 180, s: 1.3 }, { who: OFFICER, x: 110, y: 190, s: 1.4 }] } },
        { text: after[2], art: { img: 'island/story/after_2.png', sky: '#4a5a7a', parts: chiefs.slice(0, 5).map((who, i) => ({ who, x: 40 + i * 60, y: 180 + (i % 2) * 10, s: 1, dim: true })) } },
        { text: after[3], art: { img: 'island/story/after_3.png', sky: '#141a33', parts: [] } },
        { text: after[4], art: { img: 'island/story/after_4.png', sky: '#5a8ac0', parts: [{ img: 'mch/Image/Characters/navi_ain_03_wave.png', x: 150, y: 196, s: 1.4 }] } },
      ],
      record: {
        store,
        rows: [
          [E.time(), E.timeV(rec.years, rec.months)],
          [E.towns(), String(rec.towns)],
          [E.lessons(), String(rec.lessons)],
          [E.tablets(), String(rec.tablets)],
          [E.heroes(), E.unit(rec.heroes)],
        ],
        top: rec.top.map((who) => ({ who, name: heroName(who) })),
        cleared: E.cleared(),
      },
      world: WORLD.map((w) => ({ img: `mch/Image/LandSectors/${w.id}_1_Common.png`, name: w.name(), lit: w.lit, at: w.at })),
      text: { ayumi: E.ayumi(), credits: E.credits(), thanks: E.thanks(), afterHead: E.afterHead(), card: E.card(), top: E.top(), world: E.world(), worldLine: E.worldLine(), next: E.next(), back: E.back(), go: E.go(), skip: E.skip() },
    };
    const call: FinCall = {
      root: D.root,
      parts,
      store,
      money: money(s.money),
      bg: (catalogRaw as { titleBg: string }).titleBg,
      dragon: limeCrest('L'),
      logo: 'island/story/logo@2x.png',
      talk: {
        f1: { pages: S.f1Pages(ctx), ok: S.finOk.f1() },
        f2: { pages: S.f2Pages(), ok: S.finOk.f2() },
        f5: { pages: S.f5Pages(ctx), ok: S.finOk.f5() },
        f7: { pages: S.f7Pages(ctx), ok: S.finOk.f7() },
      },
      hand: hand.map(cardView),
      autoPicks: autoPicks(hand),
      picks: (s.finale?.picks ?? []).filter((k) => hand.some((c) => c.key === k)),
      f3open: top != null ? { who: top, name: heroName(top), role: role(top), text: L.finLine(vo(top), 'open') } : null,
      f3say,
      f4open: chiefSay(S.F4.open()),
      stamps,
      more: st.more,
      mine: { who: null, name: mineName(), text: S.F4.mine() },
      heirs: heirsOf(s),
      f6: { open: sayOf(S.f6Voice.officer(S.F6.open())), crew: sayOf(S.f6Voice.crew(S.F6.crew())), done: sayOf(S.f6Voice.officer(S.F6.done())) },
      ending,
      text: {
        skip: S.finSkip(),
        f3: { head: S.F3.head(), by: S.F3.by(store), blank: S.F3.blank(), hint: S.F3.hint(), hintBack: S.F3.hintBack(), ok: S.F3.ok(), title: S.F3.title(), rows: S.F3.row, hand: S.F3.hand(), full: S.F3.full() },
        f4: { none: S.F4.none(), more: S.F4.more(st.more), mineSeal: S.F4.mineSeal(), done: S.F4.done(), hint: S.F4.hint(), next: S.F4.next() },
        f6: { title: S.F6.title(), arts: [S.F6.art1(store), S.F6.art2(), S.F6.art3()], heirs: S.F6.heirs(), signer: S.F6.signer(), seal: S.F6.seal(), clear: S.F6.clear(), keep: S.F6.keep(), sign: S.F6.sign(), next: S.F6.next() },
        f8: { name: S.F8.name(), sub: S.F8.sub(), skip: S.F8.skip() },
      },
      passed: (id, picks) => {
        if (replay || !D) return;
        const s2 = D.s();
        finalePassed(s2, id);
        if (picks) (s2.finale ??= { part: 0 }).picks = picks;
        if (id === 'f8') mark(s2, 'fin-end');
        D.save();
      },
      clear: () => {
        if (replay || !D) return;
        const s2 = D.s();
        mark(s2, 'fin-end');
        finaleClear(s2);
        D.save();
      },
      done: () => {
        playing = false;
        D?.render();
      },
    };
    if (!replay) {
      mark(s, 'fin');
      D.save();
    }
    // ほかの窓・会話（教えを受け取る場面・月次報告など）が開いていれば、閉じるのを待ってから（重ねない。幕が出たあとは、ほかが待つ）
    await idle(D.root);
    uxc.finale(call);
  } catch (e) {
    playing = false;
    console.error(e);
  }
}

/** 窓・会話が何も開いていなくなるまで待つ */
function idle(root: HTMLElement): Promise<void> {
  return new Promise((ok) => {
    const look = () => (root.querySelector('.isl-modal') ? setTimeout(look, 300) : ok());
    look();
  });
}
/** あゆみに残す（研究ノートから見直せる） */
function mark(s: P1State, id: string) {
  markSeen(s, id, { day: s.day, sec: s.sector ?? undefined });
}
const sayOf = (pg: { who?: number; npc?: { name: string; img: string | number }; role?: string; text: string }): FinSay =>
  pg.npc ? { who: typeof pg.npc.img === 'number' ? pg.npc.img : null, name: pg.npc.name, text: pg.text } : { who: pg.who ?? null, name: pg.who != null ? heroName(pg.who) : mineName(), role: pg.role, text: pg.text };
/** 預け先：見習いの 3 人 → 町を任せたセクター長（会社にいる人） */
function heirsOf(s: P1State) {
  const ids = [...CREW] as number[];
  for (const r of ayumiRows(s)) if (r.manager != null && inCompany(s, r.manager) && !ids.includes(r.manager)) ids.push(r.manager);
  return ids.slice(0, 8).map((who) => ({ who, name: heroName(who) }));
}
/** 世界地図の 9 つのランド（4 つは見える・5 つは霧の中の灯） */
const WORLD: { id: string; name: () => string; lit: boolean; at: [number, number] }[] = [
  { id: '04_Lime', name: () => 'Lime', lit: true, at: [50, 52] },
  { id: '09_Ruby', name: () => t('ルビー', 'Ruby'), lit: true, at: [24, 32] },
  { id: '02_Strawberry', name: () => t('ストロベリー', 'Strawberry'), lit: true, at: [76, 32] },
  { id: '08_Blueberry', name: () => t('ブルーベリー', 'Blueberry'), lit: true, at: [50, 84] },
  { id: '01_Ocean', name: () => '?', lit: false, at: [50, 12] },
  { id: '03_Tangerine', name: () => '?', lit: false, at: [86, 60] },
  { id: '05_Graphite', name: () => '?', lit: false, at: [14, 60] },
  { id: '06_Grape', name: () => '?', lit: false, at: [20, 88] },
  { id: '07_Sage', name: () => '?', lit: false, at: [80, 88] },
];

/** 確かめ用の口（islandDebug.finale）。play(part?)：どのセーブからでも頭から／場面を指定して（進みも記録する）・ending()：エンディングだけ（読み返し）・reset() */
export const finaleDebug = {
  play: (part?: PartId) => {
    if (!D) return;
    const s = D.s();
    s.finale = { part: part ? Math.max(0, PARTS.indexOf(part)) : 0, day: s.day };
    D.save();
    void play(PARTS.slice(s.finale.part), false);
  },
  ending: () => void play(partsFrom('e1', true), true),
  replay: (id = 'fin') => finaleReplay(id),
  reset: () => {
    if (!D) return;
    delete D.s().finale;
    D.save();
  },
  state: () => (D ? (JSON.parse(JSON.stringify(D.s().finale ?? null)) as unknown) : null),
  playing: () => playing,
  sfx: async () => (await import('../uix/audio/finsfx')).finSfxLog.slice(),
};
