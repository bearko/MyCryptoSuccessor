/**
 * 束 Q（W4S）：物語の場面に出る人（話す人の決まりをそろえる。DOM なし）。
 * 声の決まり（findings の R8 のボイス表）：
 * - マインちゃん：私／あなた（「社長」は終章の最後の 1 行まで取っておく）。〜よ・〜だよ・〜の。「！」は 1 枚に 1 つまで。
 * - 役人（ランド復興局。石田三成の影・絵はレプリカ 12012）：それがし／殿。〜にござる・〜まする。「帳面の上では明らかです」。
 * - 見習いの 3 人（社長の部下なので、です・ます）：ウォーリアー 元気な若手（「承知しました！ すぐやります！」）／タクティシャン「〜と存じます」／アーティスト のんびり「〜ですねえ」。
 * - 町の長（偉人の影）：その人の一人称と語尾で、昔のことだけを語る。社長とは呼ばない。
 */
import { t } from '../../../i18n';
import type { MineFace } from '../tut';
import type { StoryPage } from '../story';

/**
 * 見た場面か（story.ts の storySeen と同じ。場面の束は起動の束の物を値で読まない：読むと起動の束が 2 つに割れる。
 * scripts/qa/start-bundle.mjs）
 */
export const seen = (s: { story?: { seen: { id: string }[] } }, id: string) => !!s.story?.seen.some((x) => x.id === id);
/** 絵の場所（render/images.ts の assetUrl と同じ） */
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

/** ランド復興局の役人（石田三成の影）の絵：レプリカの石田三成 */
export const OFFICER_IMG = 12012;
/** 見習いの 3 人 */
export const WARRIOR = 10001;
export const TACTICIAN = 10002;
export const ARTIST = 10003;

/** マインちゃん */
export const mine = (text: string, face?: MineFace, o: Partial<StoryPage> = {}): StoryPage => ({ text, ...(face ? { face } : {}), ...o });
/** 役人 */
export const officer = (text: string, o: Partial<StoryPage> = {}): StoryPage => ({
  npc: {
    name: t('復興局 石田三成', 'Officer Ishida'),
    img: OFFICER_IMG,
  },
  text,
  ...o,
});
/** 見習い（ヒーローの絵と名前・肩書き「見習い」） */
export const crew = (who: number, text: string): StoryPage => ({
  who,
  role: t('見習い', 'Apprentice'),
  text,
});
/** 町の人（声だけ） */
export const town = (text: string): StoryPage => ({
  npc: { name: t('町の人', 'Townsfolk'), img: '' },
  noFace: true,
  text,
});
/** その町の町の長 */
export const chief = (sector: string, text: string): StoryPage => ({
  chief: sector,
  text,
});
