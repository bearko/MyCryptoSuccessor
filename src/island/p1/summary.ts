/**
 * 段 UI9b（追加 2）：提案書のサマリー文（最初の 100〜150 字）とカードのセリフ（DOM なし：card.ts・slides.ts・proposalui.ts・テストが使う）。
 * 3 つの層：
 * 1. 意味の層（SummaryCore。全ヒーロー共通・ここで品質を担保）：現状（何が起きているか・根拠の数字）→ 原因 → 承認してほしいこと（手・費用・効果）。
 *    数字は [[ ]] で囲む（画面で色が変わる）。card.ts の coreOfCard・slides.ts の coreOfBrief が課題（issues.ts）・手（plan.ts）・見込み（brief.ts）から組む
 * 2. 文の層（型）：攻め（bold）・堅実（steady）・数字で語る（numeric）・短く断言（short）の 4 つ。ヒーローの施策の好み（voice.ts の styleCode）で選ぶ。
 *    どの型も「社長、{現状}。{根拠}。{原因}。{手}で{効果}。{費用}かかりますが{見込み}。」の骨組みは同じ（最後の文が承認してほしいこと）
 * 3. 声の層（語り口）：束 R（従業員の言葉）で、ヒーローは社長に丁寧語で話す。語尾の型（register：voice.json の reg）の色は、最後の文に 1 か所だけ
 *    （「〜ですぞ」「〜ですき」「〜でございます」など）。呼びかけは「社長」、一人称はその人の物（俺・わしなどは「わたし」）、口ぐせを 1 つ文頭に添える。
 *    マインちゃん（hero null）だけは相棒の口調（ため口）に置き換える。英語（isEn）は変換しない
 * 検証（tests/island-p1-ui9b.test.ts）：変換後も数字が全部残る・手の名前が残る・150 字に収まる・最後の文が承認してほしいこと。
 * i18n-check: skip（語尾の置き換え表は日本語だけ。英語は isEn で変換しない）
 */
import { isEn } from '../../i18n';
import { toneOf, type Tone } from './persona';
import { parseStyle, styleCode, voiceOf, type Register } from './voice';

// ---------------------------------------------------------------- 意味の層

export interface SummaryCore {
  /** 現状：何が起きているか（1 文。語尾は「になっています。」「ています。」「です。」のどれか）・根拠の数字（1 文。無ければ空）・本文に入る数字 */
  now: { what: string; evidence: string; num: string[] };
  /** 原因（1 文。語尾は「が原因です。」「と考えます。」のどちらか） */
  cause: { what: string };
  /** 承認してほしいこと：手（名詞）・費用（名詞句。「初期投資[[ 5,000 G]]」。無ければ空）・効果（名詞句。「来月から月の利益[[ +2,735 G]]」） */
  ask: {
    move: string;
    cost: string;
    effect: string;
    /** 手のあとの動詞句（「で店頭の魅力を上げ」。無ければ「を承認し」） */
    verb?: string;
    /** 効果が大きい（月の利益の増加が As-Is の 10% 超）：攻めの決まり文句（一気に伸ばす）を使ってよい */
    big?: boolean;
  };
}
/** 3 文の型 */
export type SumStyle = 'bold' | 'steady' | 'numeric' | 'short';
/** 画面に出す 3 段（card.ts の Speech と同じ形） */
export interface Spoken {
  now: string;
  cause: string;
  ask: string;
}
/** サマリー文の字数の上限（[[ ]] を除く）と目安の下限 */
export const SUMMARY_MAX = 150;
export const SUMMARY_MIN = 100;
export const plen = (x: string) => [...x.replace(/\[\[|\]\]/g, '')].length;
/** 本文の数字（「5,000 G」「10%」「57 個」「+2,735 G」「18 日後」） */
export const numsOf = (x: string): string[] => x.replace(/\[\[|\]\]/g, '').match(/[+−-]?\d[\d,.]*/g) ?? [];

// ---------------------------------------------------------------- 文の層（型）

/** ヒーローの型（施策の好みから。声の無いヒーローは口調の型から）。マインちゃん（hero null）は steady */
export function styleOf(hero: number | null | undefined): SumStyle {
  if (hero == null) return 'steady';
  const tone = toneOf(hero);
  const reg = registerOf(hero);
  if (reg === 'terse' || tone === 'quiet') return 'short';
  const st = parseStyle(styleCode(hero, tone));
  if (st.atk > 0 || st.spd > 0) return 'bold';
  if (st.odd < 0 || tone === 'scholar') return 'numeric';
  return 'steady';
}
/** 型ごとの 3 文（丁寧語。語尾は声の層が置き換える） */
export function sentencesOf(core: SummaryCore, style: SumStyle, o: { evidence?: boolean | 'short'; cost?: boolean; salt?: number } = {}): Spoken {
  // 根拠：全部（既定）・短く（最初の 1 文だけ）・無し
  const ev = o.evidence === false ? '' : o.evidence === 'short' ? (core.now.evidence.split(/(?<=[。！？])/).filter(Boolean)[0] ?? '') : core.now.evidence;
  const verb = core.ask.verb ?? 'を承認し';
  const cost = o.cost !== false ? core.ask.cost : '';
  const move = `[[${core.ask.move}]]`;
  const salt = o.salt ?? 0;
  if (isEn) {
    const c = cost ? `It costs ${cost}, but ` : '';
    return { now: `${core.now.what} ${ev}`.trim(), cause: core.cause.what, ask: `Please approve ${move}. ${c}${core.ask.effect} is expected.` };
  }
  // 承認の文：型ごとに 3 通りを月で回す。「一気に伸ばす」は効果が大きいとき（big：月の利益の増加が As-Is の 10% 超）だけ。小さい効果は素直な形
  const plain = [`${move}を承認してください。`, `${move}を進めさせてください。`, `${move}${verb}ましょう。`];
  const bold = core.ask.big ? [`${move}${verb}て一気に伸ばしましょう。`, `${move}${verb}て攻めましょう。`, `${move}${verb}て勝負に出ましょう。`] : plain;
  const steady = core.ask.big ? [`${move}${verb}て手堅く進めましょう。`, `${move}を承認してください。`, `${move}を進めさせてください。`] : plain;
  const pick = (xs: string[]) => xs[Math.abs(salt) % xs.length];
  const gain = `${cost ? `${cost}はかかりますが、` : ''}${core.ask.effect}の見込みです。`;
  switch (style) {
    case 'bold':
      return { now: `${core.now.what}${ev}`, cause: core.cause.what, ask: `${pick(bold)}${gain}` };
    case 'numeric':
      return { now: `${core.now.what}${ev}`, cause: core.cause.what, ask: `${cost ? `${cost}で` : ''}${core.ask.effect}の見込みです。${pick(plain)}` };
    case 'short':
      return { now: `${core.now.what}${ev}`, cause: core.cause.what, ask: `${pick(plain)}${cost ? `${cost}で` : ''}${core.ask.effect}の見込みです。` };
    default:
      return { now: `${core.now.what}${ev}`, cause: core.cause.what, ask: `${pick(steady)}${gain}` };
  }
}

// ---------------------------------------------------------------- 声の層（語り口）

/**
 * 束 R（従業員の言葉）：ヒーローは社長に丁寧語で話す。語尾の型の色は、丁寧さを保てる言い回しを 1 本に 1 か所だけ（後ろの文から探して最初に当たった所）。
 * 上から順に、文末（。の前）で当てる
 */
const COLOR: Record<Register, [string, string][]> = {
  polite: [],
  genki: [],
  assert: [['ましょう', 'ましょうぞ'], ['です', 'ですぞ'], ['ます', 'ますぞ']],
  tosa: [['ましょう', 'ましょうや'], ['です', 'ですき'], ['ます', 'ますき']],
  archaic: [['ましょう', 'ましょうぞ'], ['見込みです', '見込みにございます'], ['です', 'でございます']],
  // 束 Q（W7F・所見 W5Q3-08b）：社長への報告の文末に「ね」を足すと、相手に同意を求める言い方になる（R-RULES 4b の残してよい色に無い）。色は付けない
  gentle: [],
  terse: [],
  rough: [['です', 'ですぜ'], ['ます', 'ますぜ']],
};
/** マインちゃん（hero null。社長の相棒なので、今のまま「〜だよ」）：丁寧語 → ため口の置き換え表 */
const MINE: [string, string][] = [
  ['させてください', 'させて！'],
  ['いませんでした', 'いなかったの'],
  ['ました', 'たよ！'],
  ['になっています', 'になってるよ！'],
  ['にとどまっています', 'しか来てないの'],
  ['が原因と考えます', 'が原因だと思う！'],
  ['と考えます', 'と思う！'],
  ['が原因です', 'が原因！'],
  ['していません', 'してないの'],
  ['ていません', 'てないの'],
  ['ています', 'てるよ！'],
  ['を承認してください', 'を承認してね！'],
  ['してください', 'してね！'],
  ['て一気に伸ばしましょう', 'て一気に伸ばそ！'],
  ['ましょう', 'よう！'],
  ['の見込みです', 'いけるよ！'],
  ['はかかりますが', 'はかかるけど'],
  ['はかかりません', 'はかからないよ！'],
  ['はかからず', 'はかからないし'],
  ['採算は合います', '採算は合うよ！'],
  ['できます', 'できるよ！'],
  ['ません', 'ないよ！'],
  ['です', 'だよ！'],
  ['ます', 'るよ！'],
];
/** マインちゃんの文の途中の言い回しと語彙 */
const MINE_CLAUSES: [string, string][] = [['はかかりますが、', 'はかかるけど、'], ['はかからず、', 'はかからないし、']];
const MINE_WORDS: [string, string][] = [['お客様', 'お客さん']];
/** 五段の動詞の連用形の終わり → [終止形の終わり, 未然形の終わり]（要り → 要る・要ら） */
const GODAN_I: Record<string, [string, string]> = { り: ['る', 'ら'], ち: ['つ', 'た'], み: ['む', 'ま'], び: ['ぶ', 'ば'], ぎ: ['ぐ', 'が'], き: ['く', 'か'], に: ['ぬ', 'な'], い: ['う', 'わ'] };
const E_ROW = /[えけげせぜてでねべめれへ]$/;
/** い段で終わる一段の動詞（足ります → 足りる・足りない。五段とまちがえない） */
const ICHIDAN_I = ['足り', '借り', '降り', '下り', '伸び', '延び', '浴び', '落ち', '満ち', '過ぎ', '起き', '生き', '尽き', '飽き'];
/**
 * 「〜ます」「〜ません」の前（連用形）を、終止形（neg=false）か「ない」の前（neg=true）にする（束 Q：「要ります」→「要りる」の崩れ）。
 * 一段（え段・漢字で終わる：見・居）は そのまま＋る、する（〜し）・来る（〜てき）、五段（り・ち・み…）は活用する
 */
export function plainStem(stem: string, neg: boolean): string {
  if (stem.endsWith('でき')) return neg ? stem : `${stem}る`;
  if (stem.endsWith('し')) return neg ? stem : `${stem.slice(0, -1)}する`;
  if (stem.endsWith('てき') || stem === 'き') return `${stem.slice(0, -1)}${neg ? 'こ' : 'くる'}`;
  if (E_ROW.test(stem) || /[\u4e00-\u9fff]$/.test(stem) || ICHIDAN_I.some((w) => stem.endsWith(w))) return neg ? stem : `${stem}る`;
  // 居る（「人がいます」「来ています」は前の表で済む）
  if (stem.endsWith('い') && (stem.length === 1 || /[がはもにて]い$/.test(stem))) return neg ? stem : `${stem}る`;
  const g = GODAN_I[stem.slice(-1)];
  if (g) return stem.slice(0, -1) + g[neg ? 1 : 0];
  return neg ? stem : `${stem}る`;
}
/** 一段の動詞か（え段・漢字で終わる・い段の一段） */
const ichidan = (stem: string) => E_ROW.test(stem) || /[\u4e00-\u9fff]$/.test(stem) || ICHIDAN_I.some((w) => stem.endsWith(w));
/** 「〜ました」の前 → 「〜た」の形（ひらめき → ひらめいた・見つかり → 見つかった・欠け → 欠けた・読み → 読んだ） */
export function pastOf(stem: string): string {
  if (stem.endsWith('し') || stem.endsWith('でき') || stem.endsWith('てき') || stem === 'き' || ichidan(stem)) return `${stem}た`;
  if (stem.endsWith('行き')) return `${stem.slice(0, -1)}った`;
  const last = stem.slice(-1);
  const head = stem.slice(0, -1);
  if ('りちい'.includes(last)) return `${head}った`;
  if ('みびに'.includes(last)) return `${head}んだ`;
  if (last === 'き') return `${head}いた`;
  if (last === 'ぎ') return `${head}いだ`;
  return `${stem}た`;
}
/** 「〜ましょう」の前 → 「〜よう」の前（使い → 使お・仕入れ → 仕入れよ）。返り値に「う」を足して使う */
export function volStem(stem: string): string {
  if (stem.endsWith('し')) return `${stem}よ`;
  if (ichidan(stem) || stem.endsWith('でき')) return `${stem}よ`;
  const O: Record<string, string> = { り: 'ろ', ち: 'と', い: 'お', き: 'こ', み: 'も', び: 'ぼ', に: 'の', ぎ: 'ご' };
  const o = O[stem.slice(-1)];
  return o ? stem.slice(0, -1) + o : `${stem}よ`;
}
/** 語尾の型（ヒーロー）か、マインちゃん（mine） */
export type VoiceReg = Register | 'mine';
/** マインちゃんの 1 文：丁寧語 → ため口（「。」「！」で区切った文ごと）。calm：最後の文のほかは「よ！」を付けず「。」で切る */
function mineSentence(x: string, calm = false): string {
  const parts = x.split(/(?<=[。！？])/).filter(Boolean);
  return parts
    .map((p, k) => {
      if (calm && k < parts.length - 1) return mineSentence(p).replace(/(よ！|！)$/, '。');
      const end = p.match(/[。！？]$/)?.[0] ?? '';
      let body = p.replace(/[。！？]$/, '');
      for (const [a, b] of MINE) {
        if (body.endsWith(a)) {
          const stem = body.slice(0, -a.length);
          // 残りの「〜ます」「〜ません」は動詞の活用に合わせる（「要ります」→「要る」「要らない」。そのまま付けると「要りる」「要りない」）
          if (a === 'ます' && b.startsWith('る')) body = plainStem(stem, false) + b.slice(1);
          else if (a === 'ません') body = plainStem(stem, true) + b;
          else if (a === 'ました') body = pastOf(stem) + b.slice(1);
          else if (a === 'ましょう') body = `${volStem(stem)}${b.slice(1)}`;
          else body = stem + b;
          break;
        }
      }
      for (const [a, b] of MINE_CLAUSES) body = body.split(a).join(b);
      for (const [a, b] of MINE_WORDS) body = body.split(a).join(b);
      if (end === '？') return `${body.replace(/！$/, '')}？`;
      if (/[！？]$/.test(body)) return body;
      return body + (end === '。' ? '！' : end);
    })
    .join('');
}
/** マインちゃんの報告（カード）：丁寧語の課題の文 → 「〜だよ！」（「よ！」は最後の文だけ） */
export const mineSay = (x: string): string => (isEn ? x : mineSentence(/[。！？]$/.test(x) ? x : `${x}。`, true));
/**
 * 語尾の型の色を付ける。ヒーロー：丁寧語のまま、色を 1 か所だけ（後ろの文から探す。元気な人は最後の「。」を「！」に）。
 * マインちゃん（mine）：ため口に。英語は変えない
 */
export function voiceSentence(x: string, reg: VoiceReg): string {
  if (isEn || reg === 'polite' || reg === 'terse') return x;
  if (reg === 'mine') return mineSentence(x);
  const parts = x.split(/(?<=[。！？])/).filter(Boolean);
  for (let k = parts.length - 1; k >= 0; k--) {
    const m = parts[k].match(/^(.*?)([。！？]?)$/s)!;
    const body = m[1];
    const end = m[2];
    if (reg === 'genki') {
      if (end === '。') {
        parts[k] = `${body}！`;
        return parts.join('');
      }
      if (end === '！') return x;
      continue;
    }
    const hit = COLOR[reg].find(([a]) => body.endsWith(a));
    if (hit) {
      parts[k] = body.slice(0, -hit[0].length) + hit[1] + end;
      return parts.join('');
    }
  }
  return x;
}
/** 声の無いヒーローの型（persona.ts の口調の型 → 語尾の型）。マインちゃん（hero null）は genki */
const TONE_REG: Record<Tone, Register> = { scholar: 'polite', warrior: 'terse', leader: 'assert', polite: 'polite', cheer: 'genki', merchant: 'polite', easy: 'gentle', quiet: 'terse' };
export function registerOf(hero: number | null | undefined): Register {
  if (hero == null) return 'genki';
  return voiceOf(hero)?.reg ?? TONE_REG[toneOf(hero)];
}
const mix = (n: number) => {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  return (x ^ (x >>> 13)) >>> 0;
};
/**
 * 口ぐせ（1 つ。salt で回す。「」は外す）。独立した一言として成り立つものだけ：「〜」で始まるもの・括弧つき・長いもの（20 字超）は入れない。
 * 束 R：どの型も丁寧語で話すので、です・ます の口ぐせも入れる（reg は前の呼び方との互換のため）。声が無ければ null
 */
export function ticOf(hero: number | null | undefined, salt: number, _reg: Register = registerOf(hero)): string | null {
  const v = voiceOf(hero);
  const xs = (v?.tic ?? [])
    .map((x) => x.replace(/^「|」$/g, '').trim())
    .filter((x) => x && !x.startsWith('〜') && !/[（）()]/.test(x) && [...x].length <= 20);
  if (!xs.length) return null;
  return xs[mix((hero ?? 0) * 131 + salt) % xs.length];
}
/** 社長に向けて使わない一人称（束 R：替える。声のデータは R8 で直す。残っていても「わたし」で出す） */
const FP_NG = new Set(['俺', 'おれ', 'オレ', 'わし', 'ワシ', '余', '我', 'おいら', 'オイラ', 'あたし', 'あっし', '儂', '朕', '拙']);
/** 呼びかけと一人称。束 R：呼びかけは「社長」だけ（声のデータに「殿」「大将」が残っていても）。声が無ければ既定 */
export function addressOf(hero: number | null | undefined): { to: string; fp: string } {
  const v = voiceOf(hero);
  const fp = v?.fp && !FP_NG.has(v.fp) ? v.fp : 'わたし';
  return { to: '社長', fp };
}

/**
 * サマリー文：意味の層 → 文の層（型）→ 声の層（語尾・一人称・呼びかけ・口ぐせ）。
 * 150 字を超えたら、根拠の数字 → 口ぐせ → 費用の順に落とす。英語は型の文のまま。最後の文は承認してほしいこと（口ぐせは承認の文の前に入れる）
 */
export function speakCore(core: SummaryCore, hero: number | null | undefined, salt = 0, style: SumStyle = styleOf(hero)): Spoken {
  const reg = registerOf(hero);
  const { to, fp } = addressOf(hero);
  const build = (o: { evidence: boolean | 'short'; tic: boolean; cost: boolean }): Spoken => {
    const s0 = sentencesOf(core, style, { evidence: o.evidence, cost: o.cost, salt });
    if (isEn) return { now: `Chief, ${s0.now[0]?.toLowerCase() ?? ''}${s0.now.slice(1)}`, cause: s0.cause, ask: s0.ask };
    const mine = hero == null;
    const head = !mine && reg === 'terse' ? '' : `${to}、`;
    // 口ぐせは文頭（「社長、」の前）にだけ（文の途中に貼り付けない。最後の文は承認してほしいこと）
    const tic = o.tic ? ticOf(hero, salt, reg) : null;
    const t2 = tic ? `${tic}${/[。！？]$/.test(tic) ? '' : '。'}` : '';
    return {
      // 束 R：ヒーローは丁寧語のまま、色は最後の文（承認してほしいこと）に 1 か所だけ。マインちゃんは全部ため口
      now: `${t2}${(mine ? voiceSentence(`${head}${s0.now}`, 'mine') : `${head}${s0.now}`).split('わたし').join(fp)}`,
      cause: (mine ? voiceSentence(s0.cause, 'mine') : s0.cause).split('わたし').join(fp),
      ask: voiceSentence(s0.ask, mine ? 'mine' : reg).split('わたし').join(fp),
    };
  };
  const len = (x: Spoken) => plen(`${x.now}${x.cause}${x.ask}`);
  // 150 字を超えたら 口ぐせ → 根拠を短く（最初の 1 文だけ）→ 根拠なし → 費用 の順に落とす（費用と効果の数字は最後まで残す）
  const tries: { evidence: boolean | 'short'; tic: boolean; cost: boolean }[] = [
    { evidence: true, tic: true, cost: true },
    { evidence: true, tic: false, cost: true },
    { evidence: 'short', tic: false, cost: true },
    { evidence: false, tic: false, cost: true },
    { evidence: false, tic: false, cost: false },
  ];
  let out = build(tries[tries.length - 1]);
  for (const o of tries) {
    const x = build(o);
    if (len(x) <= SUMMARY_MAX) {
      out = x;
      break;
    }
  }
  return out;
}
/** 3 段を 1 つの文章に */
export const spokenText = (x: Spoken) => [x.now, x.cause, x.ask].filter(Boolean).join(isEn ? ' ' : '');
export const REGISTERS: Register[] = ['polite', 'genki', 'assert', 'tosa', 'archaic', 'gentle', 'terse', 'rough'];
