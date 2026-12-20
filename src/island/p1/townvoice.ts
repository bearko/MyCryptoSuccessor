/**
 * 束 Q（W3A・R8-19）：ニュースの種類「町の声」（DOM なし・テストつき）。町の人・町の長（影）・ほかの町のうわさ・復興局が、遊び手のしたことに返る。
 * きっかけ 6 つ × 5 本 ＝ 30 本：はじめてのお店・はじめての 1 位・制覇・復興が進んだ・災害のあと（上の町に着いた）・都が近づいた。
 * 月に 2 本まで（flags.voice）。同じ文は続けて出さない。
 * 声の決まり（findings/R8_story.md 4 章）：町の長は影なので過去のことだけ・社長を「客人」と呼ぶ。復興局（石田三成の影）は「殿・それがし・〜にござる」。
 * マインちゃんはここでは話さない。
 * docs/ISLAND_PHASE1.md「町の声（束 Q・W3A）」
 */
import { t } from '../../i18n';
import { P1B } from './data';
import { sectorDef } from './company';
import { myShops, type DayResult, type P1State } from './model';
import { reviveView, ruinedSectors } from './reset';

export type VoiceEv = 'shop' | 'top' | 'clear' | 'revive' | 'disaster' | 'capital';
/** 1 か月に出す本数の上限 */
export const VOICE_MAX = 2;

/** 30 本（町の名前は {town}・数は {n}・店の名前は {store}） */
export const VOICES: Record<VoiceEv, (() => string)[]> = {
  shop: [
    () => t('町の人「新しい店の灯、ゆうべ遅くまでついてたね」', 'Townsfolk: “That new shop’s lamp was on late last night.”'),
    () => t('町の人「あの店の棚、見たことのない品が並んでる」', 'Townsfolk: “That shop has goods I’ve never seen.”'),
    () => t('町の子「看板の字、もう覚えちゃった！」', 'A child: “I already know the sign by heart!”'),
    () => t('町の長「昔もこの通りに、職人の店が軒を連ねておった」', 'Town head: “Long ago, craft shops lined this very street.”'),
    () => t('うわさ「{town}に、遠くから来た店が開いたそうだ」', 'Rumor: “A shop from far away opened in {town}.”'),
  ],
  top: [
    () => t('町の人「いまこの町でいちばん売れてるの、あそこの店だって」', 'Townsfolk: “They say that shop sells the most in town now.”'),
    () => t('商店会の人「負けちゃいられない。うちも棚を直すか」', 'A merchant: “Can’t fall behind. Time to fix our shelves.”'),
    () => t('町の長「この町の一番店は、いつも客の顔を覚えておった」', 'Town head: “This town’s best shop always knew its customers’ faces.”'),
    () => t('うわさ「{town}の一番店が替わったらしい」', 'Rumor: “{town} has a new top shop.”'),
    () => t('町の人「列ができてた。あの店、昼前に品切れだよ」', 'Townsfolk: “There was a line. Sold out before noon.”'),
  ],
  clear: [
    () => t('町の人「あの店、職人の町のころの道具を並べてるんだって」', 'Townsfolk: “That shop sells tools from the old craft-town days.”'),
    () => t('町の人「ゆうべ、地の底から低い音がしたんだって」', 'Townsfolk: “Someone heard a low rumble from deep underground last night.”'),
    () => t('町の長「町を立て直した者の名は、昔もこの帳面に書かれた」', 'Town head: “Those who rebuilt this town were written in this ledger, long ago.”'),
    () => t('うわさ「{town}を立て直した会社が、次の町へ行くらしい」', 'Rumor: “The company that rebuilt {town} is moving on.”'),
    () => t('町の子「大きくなったら、{store}で働く！」', 'A child: “When I grow up, I’ll work at {store}!”'),
  ],
  revive: [
    () => t('復興局「{town}の屋根、{n} 軒直り申した。帳面に記しまする」', 'Recovery office: “{n} roofs mended in {town}. Entered in the ledger.”'),
    () => t('{town}の人「店がまた開いた。灯が戻ってきたよ」', '{town} folk: “The shops reopened. The lights are back.”'),
    () => t('{town}の人「置いていかれたと思ってた。……ちゃんと届いてる」', '{town} folk: “We thought we’d been left behind. …It’s reaching us.”'),
    () => t('復興局「殿のお預かり分、1 G も違えず{town}へ回してござる」', 'Recovery office: “Your funds went to {town}, my lord — not one G astray.”'),
    () => t('{town}の長「壊れた町が建ち直るのを、昔も見た。あのときも皆で分けた」', '{town} head: “I saw a broken town rise once before. Then, too, all shared.”'),
  ],
  disaster: [
    () => t('町の人「にぎわいが積もると、大地は揺れる。昔からそう言うのさ」', 'Townsfolk: “When bustle piles up, the land shakes. So the old saying goes.”'),
    () => t('復興局「殿。置いてきた町は、それがしの帳面にすべて記してござる」', 'Recovery office: “My lord, every town you left is in my ledger.”'),
    () => t('前の町の人「看板は残ったよ。また戻ってきておくれ」', 'Folk back home: “Your sign survived. Come back someday.”'),
    () => t('町の人「上の町から来た店だってさ。どんな品を並べるんだろう」', 'Townsfolk: “A shop from up the land, they say. What will it sell?”'),
    () => t('町の長「揺れのあとに残ったのは、いつも人と知恵だった」', 'Town head: “After the shaking, people and know-how were always what remained.”'),
  ],
  capital: [
    () => t('町の人「雲の向こうに、塔の先が見えた日があったんだ」', 'Townsfolk: “Once, a tower tip showed above the clouds.”'),
    () => t('港の船頭「都への道、霧が薄くなってきたぞ」', 'A boatman: “The fog on the road to the capital is thinning.”'),
    () => t('復興局「都よりの便り。継ぐ者を待つ、とのことにござる」', 'Recovery office: “Word from the capital: it awaits a successor.”'),
    () => t('町の長「都には王がおらぬと聞いた。いちばん高い席は、空けてあったそうな」', 'Town head: “The capital had no king, I heard. The highest seat was kept empty.”'),
    () => t('うわさ「都の老舗が、{store}の名を口にしたらしい」', 'Rumor: “The capital’s old houses have been saying {store}’s name.”'),
  ],
};

export interface VoiceState {
  /** 数えている月（報告の数） */
  m: number;
  /** その月に出した本数 */
  n: number;
  /** 最近出した文（きっかけ:番号。続けて同じ文を出さない） */
  last: string[];
  /** 復興で直った軒数の合計（前に数えた値） */
  fixed?: number;
  /** はじめての 1 位を言った町 */
  top?: string[];
}

const inTut = (s: Pick<P1State, 'tut'>) => typeof s.tut === 'number' && s.tut < 99;
const vs = (s: P1State): VoiceState => {
  const v = (s.flags.voice ??= { m: s.reports.length, n: 0, last: [] });
  if (v.m !== s.reports.length) {
    v.m = s.reports.length;
    v.n = 0;
  }
  return v;
};

/** 1 本選んで返す（上限・手引きのあいだは null）。vars：{town}・{n}・{store} */
export function voiceLine(s: P1State, ev: VoiceEv, vars: { town?: string; n?: number } = {}): string | null {
  if (inTut(s)) return null;
  const v = vs(s);
  if (v.n >= VOICE_MAX) return null;
  const xs = VOICES[ev];
  // 選び方：日にちで回し、最近出した文を飛ばす
  let k = (s.day + ev.length) % xs.length;
  for (let i = 0; i < xs.length && v.last.includes(`${ev}:${k}`); i++) k = (k + 1) % xs.length;
  v.n++;
  v.last = [...v.last, `${ev}:${k}`].slice(-12);
  const town = vars.town ?? sectorDef(s.sector ?? 'c1').name;
  const store = s.storeName || t('マイクリ商会', 'MyCrypto & Co.');
  return t('町の声：', 'Town voice: ') + xs[k]().replace(/\{town\}/g, town).replace(/\{n\}/g, String(vars.n ?? 0)).replace(/\{store\}/g, store);
}

/** 復興で直った軒数の合計（任せた町ぜんぶ）と、いちばん直った町 */
function fixedNow(s: P1State): { all: number; top: string | null } {
  let all = 0;
  let top: string | null = null;
  let best = -1;
  for (const id of ruinedSectors(s)) {
    const v = reviveView(s, id);
    if (!v) continue;
    all += v.fixed;
    if (v.fixed > best) {
      best = v.fixed;
      top = id;
    }
  }
  return { all, top };
}

/** 1 日の結果から、町の声（0〜2 本）。本体は news(…, { kind: 'voice' }) に流すだけ */
export function townVoices(s: P1State, r: Pick<DayResult, 'finished' | 'report'>): string[] {
  if (inTut(s)) return [];
  const out: string[] = [];
  const push = (x: string | null) => x && out.push(x);
  // はじめてのお店（この町の 1 軒目が開いた）
  if (r.finished.some((b) => P1B[b.id]?.kind === 'shop') && myShops(s).length === 1) push(voiceLine(s, 'shop'));
  const rep = r.report;
  if (rep) {
    const v = vs(s);
    const here = s.sector ?? 'c1';
    if (rep.emblem) {
      push(voiceLine(s, 'clear'));
      // Epic の町を制覇した：都が近づいた
      if (s.tier === 'E') push(voiceLine(s, 'capital'));
    } else if (rep.rank === 1 && !(v.top ?? []).includes(here)) {
      v.top = [...(v.top ?? []), here];
      push(voiceLine(s, 'top'));
    }
    // 復興が進んだ（任せた町で直った軒数が増えた）
    const f = fixedNow(s);
    if (v.fixed != null && f.all > v.fixed && f.top) push(voiceLine(s, 'revive', { town: sectorDef(f.top).name, n: f.all - v.fixed }));
    v.fixed = f.all;
  }
  return out;
}
/** 町に着いたとき（reset：上のランクへの進出の災害のあと）。Epic の町に着いたら、都が近づいた */
export function arriveVoice(s: P1State, reset: boolean): string | null {
  if (reset) return voiceLine(s, s.tier === 'E' ? 'capital' : 'disaster');
  return null;
}
