/**
 * フェーズ 1「新天地で実績を上げろ」の画面。地図・上の帯・事業別メニュー（下の帯）・マスの吹き出し・マインちゃんの案内・時間。
 * 仕様は docs/ISLAND_PHASE1.md。
 */
// 段 UIX5a：本体の CSS の当たる順（本番の束 main-*.css の中のファイルの並び）を、古い描き方を消す前と同じにする。
// 消した import でモジュールをたどる順が変わり、この 5 つが p1.css より後ろへ回っていた（重なりの順が変わると、同じ CSS でも見た目が変わりうる）。
// scripts/qa/start-bundle.mjs が、この並び（cssOrder）を基準とくらべて守る
import './lesson.css';
import './p2.css';
import './factory.css';
import './ui8.css';
import './pol.css';
import '../island.css';
import './p1.css';
import type { Bgm } from '../../audio';
import { allSeries, getExtension, heroById } from '../../game/catalog';
import { isEn, setLang, t } from '../../i18n';
import { assetUrl } from '../../render/images';
import catalogRaw from '../../generated/catalog.json';
import { icon } from '../../ui/dom';
import { DEF, artId } from '../defs';
import { effectDone, image, loading, pick, waterFrame, type Camera, type Effect } from '../render';
import { cells, type Dir } from '../sim';
import { FX_LEVELS, FX_PAL, clearFx, fxAtEl, fxLevel, fxStats, playFx, rampOf, setFxEnabled, setFxLevel, warmFx, type FxLevel } from '../fx/layer';
import type { FxId } from '../fx/registry.js';
import { DEPT_SKILLS, BRAND, BUILD_CATS, DAY_BASE_MS, MATS, MISSIONS, P1_BUILDINGS, rewardText, P1B, PACES, PRODUCT, SIDE, SKILL, TIERS, LEGAL_INTRO, skuParts, STORE, DEPT, PASSIVES, PROMO_ITEM, PROMO_ITEMS, HERO_RARITY, MORALE, type PromoItem, type DeptGroup, type DeptId, type Mat, type Tier, SALES_INTRO, ACCT_INTRO, CS_INTRO, rpCost } from './data';
import { deptLevel, deptNews, menuDepts, menuLayout, nextMark } from './dept';
import { bandText } from './deleg';
import { headHooks, openDeleg, openProps } from './delegui';
import { openHeadTalk } from './headtalkui';
import { HEAD_OPEN_TALK, HEAD_PICK_TALK, headTalkDue, talkMode } from './headtalk';
import { openTrophies, resetTrophyBook, syncTrophies, trophyEl, trophyTick } from './trophyui';
import { callPopEl, hasLessonPage, lessonPageEl, lessonPopEl, lessonsPopEl, openLessons } from './lessonui';
import { takeLight, type LessonItem } from './lessonq';
import { loadLessons, lessonsLoaded, takeFresh } from './lesson';
import { loadVoice, voiceReady } from './voice';
import { judgeHit, lessonBig, lessonOk, lessonPageNo, lessonScene } from './lessonsay';
import { lessonMilestones } from './lessonms';
import { craftedText, makeTicker, type NewsOpt } from './ticker';
import { openBudget } from './budgetui';
import { budgetOpen } from './budget';
import { budgetWaitText } from './unlock';
import { unlockInit, unlockTick } from './unlockui';
import { saveTrophies, type TrophyDef } from './trophy';
import { autoText, cardInbox, cardsCompany, cardsDay, cardsMonth, demoDraft, diploDraft, stockCard, enqueue, eventDraft, markSeen, nextPop, takeAuto } from './card';
import { duoPages } from './duo';
import { cardNav, showCard } from './cardui';
import { openDiplo } from './diploui';
import { openProposal } from './proposalui';
import { reportProposal, type Speech } from './card';
import type { Plan } from './plan';
import { ENVOY, diploOf, hostCost, landDef, meetPages, relOf, reqTerms, tradeTerms, type LandId } from './diplo';
import { activeFx, evIcon, fxText, isGood, makeEvent, type EvKind } from './events';
import {
  allowedDirs,
  bName,
  canUpAt,
  defOf,
  startUp,
  upCheck,
  upSpots,
  wsAny,
  wsDef,
  type UpSpot,
  digSite,
  placeFind,
  build,
  canBuild,
  canMoveTo,
  canPlaceAt,
  date,
  daysToClose,
  DAYS,
  deserializeP1,
  doorOf,
  ground,
  roadPath,
  wholesaler,
  monthRevenue,
  moveCost,
  myShops,
  myWorkshop,
  hireClerk,
  newP1,
  occupant,
  relocate,
  serializeP1,
  step,
  turn,
  type P1State,
  type PlaceErr,
  activeMissions,
  claim,
  forceHaul,
  recipeOf,
  depotInfo,
  missionProgress,
  siteInfo,
  tapTarget,
  wasteAt,
  tutSpot,
  walkDays,
  buildCatOpen,
  buildKnown,
  gateOf,
  gateToll,
  openGate,
  has,
  hotCells,
  type Report as P1Report,
  extName,
  present,
  topicsOf,
  applyPermit,
  detonate,
  endRun,
  firstSite,
  grantFirst,
  holdReport,
  runTick,
  runWaiting,
  startRun,
  wasteName,
  wasteSpots,
  type DigHit,
  type RunEnd,
  openRelics,
  DUNGEON,
  revivedSites,
  museumOpen,
  shelvesAuto,
  poolUsed as poolUsedOf,
  poolCap as poolCapOf,
  finishNow,
  priceOf,
  hqOpen,
  openHQ,
} from './model';
import { PREP_NUDGE, placeStart, prepNudgeDue, setupSpot } from './setupspot';
import type { LevelUp } from './hero';
import { openMuseum } from './museumui';
import { along, newAnim, type Walker } from './anim';
import { DROP_MS, POP_MS, areaOverlay, buildFx, drawP1, invalidateGround, shutterFx, type MapViz, type P1Ghost } from './render';
import { crispDpr, crispSteps, homeZoom, snapZoom } from './crisp';
import { daysHeat, popPlace, shopHeat, shopHeatAt, landZoomSteps, type Heat } from './mapviz';
import { openTrade } from './tradeui';
import { storeName, surveyed } from './trade';
import {
  makeHooks,
  closeSheet,
  openAds,
  openBom,
  openBuy,
  openData,
  openDev,
  openHire,
  openInvest,
  openMA,
  openMissions,
  openPayroll,
  openRanking,
  openShop,
  openStaff,
  openWorkshop,
  makeInWorkshop,
  refreshSheet,
  rivalName,
  sheetOpen,
  type Ctx,
  mineTip,
  shopScene,
  shopSceneSale,
  open as openSheet,
  sheetHooks,
  setOpenGuard,
} from './screens';
import { markMove, openMove, openSupply } from './scm';
import { openSales } from './sales';
import { pickHooks } from './heroui';
import { openDigSummary, openMonthReport } from './report';
import { bootUxs, loadUxs } from './uxs';
import { uxw, type UxwAct } from '../uix/screens/w-slots';
import { goalStat } from './goalui';
import { TPL_OPEN, openTpl } from './templateui';
import { tplDue } from './template';
import { allocate, nextMax } from './surplus';
import { openSurplus } from './surplusui';
import { NOTE_GO } from './notego';
import { arriveVoice, townVoices } from './townvoice';
import { autoAccept, missionDot } from './goallamps';
import { cheerAreaTop, cheerDept, cheerFirstSale, cheerHire, cheerInit, cheerSfx, cheerTrophy, cheerTrophyTap, cutShortNow, townShow } from './cheerfx';
import { openOrg } from './orgui';
import { openSkills } from './tree';
import { goalSeen, goalStep } from './goal';
import { openSide } from './side';
import { loadKeep, saveMark, type SaveStopKind } from './savekeep';
import { saveNewer } from './savefix';
import { rotateHeld } from './rotateq';
import { openRescue } from './rescueui';
import { rescueDue } from './rescue';
import { opensFirst, resolveSub, subDefs, subTiny, tabHint, type ScreenId, type SubDef } from './menus';
import { openParts } from './parts';
import { openGrowth } from './growthui';
import { openCharisma } from './hrui';
import { openGa, openTax } from './acctui';
import { openForecast, openInbox, openPr, openSat } from './csui';
import { legalToasts, openContract, openLegalMA, openPatents, openSuits, type LegalHooks } from './legalui';
import { startDeal } from './legal';
import { csOn } from './cs';
import { gradeName, gradeOf } from './mkt';
import { taxHint } from './acct';
import { quitLeft, type HrDay } from './hr';
import type { Sfx } from './sfx';
import { ux } from '../uix/hooks';
import { uxm } from '../uix/screens/mhooks';
import { uxc } from '../uix/screens/c-slots';
import { uxr } from '../uix/screens/r-slots';
import { uxo, type TitleCont } from '../uix/screens/o-slots';
import { version } from '../../../package.json';
import { uxLegacy, uxSetVol, uxSfx, uxSound, uxSoundInit, uxVol, type UxScene } from '../uix/sound';
import { prefs as uxPrefs } from '../uix/prefs';
import { boardDue, boardOf, boardQuarter, closeText } from './board';
import { openBoard, type BoardHooks } from './boardui';
import { selfDecideRows } from './headrun';
import { KNOW_TALK, SLOT_TALK, slotNews, slotsOf, takePolNews } from './policy';
import { FACTORY, POLICY_OF, SECTORS, unitsX } from './data';
import { openPolicyView } from './policyui';
// 段 K3：経営方針発表会のカードの場面（boardui.ts の BOARD_SCENES に登録する）
import './policycardsui';
import { runOrderOf, tileContent } from './tile';
import { MARK_KIND, markTip, marksOf, marksOn, type MapMark } from './mapmarks';
import { closeDig, debugTablet, digOpen, digRect, extIcon, noteCrewHits, openDig, openNotes, refreshDig, refreshTimer, showEndCard } from './digui';
import { MEET_FOUND, MEET_LINES, canPresent, chiefHome, digMet, chiefOf, digSummary, letterToGet, lettersLeft, meetReady, meetTip, presentAfter, presentPages } from './digmeet';
import { BUDGET_TALK, CHIP_SRC, CLEAR_LINE, FOOT_TALK, HIRE_LINES, RP_LINE, DUNGEON_LINE, GATE_LINES, LAND_CLEAR_LINE, MUSEUM_LINE, RANK_LINES, RELIC_LINE, REVIVE_LINE, SIDE_LINES, TOUR, tourCapMs, arrivalPages, bubbleKind, chipOf, deptTalkNext, introPages, needsIntro, talkWaits, type ArrivePage, type TalkUi, type TourEv, type TourPhase } from './mine';
import type { Stage } from './model';
import { daySlicer } from './dayslice';
import { openBooks, openBrand, openLand, openRankUp, startMove } from './landui';
import { pendingReset, rankUpTier } from './reset';
import { CAPITAL_ID, TASK_OF, buildFlagship, aidTowns, capitalCleared, capitalLine, finaleOwed, ensureCapital, inCapital, unseenReports } from './capital';
import { CAP_GO, openCapital, openCapitalQuake } from './capitalui';
import { playDisaster } from './disaster';
import { markSeen as storyMark, seenList, storyBefore, storyClear, storyDue, storyEmit, storyHooks, storyLoaded, storyNext, storyReady, storyTaken, chapterName, sceneOf, allScenes, storySeen, type StoryEvent, type StoryPage, type StoryScene } from './story';
import { finaleDebug, finaleInit, finaleReplay, isFinScene, startFinale } from './finaleui';
import { brandAdd, sectorDef, sectorState, tierLabel, TIER_NAME } from './company';
import { advanceGo, advanceOf, camCell, camShift, edgeNear, enteredSector, gridDelta, layerOf, needLine, sectorBadges, sectorFacts, switchSector, type SectorBadge } from './world';
import type { Sku as SkuT } from './data';
import { STRIP, corners, overviewScale, worldOf } from './worldrender';
import { landCleared, letterLockOf, letterLocked, moveTo as moveSector, playable } from './land';
import { prologueStage, PRO_SCENE } from './prologue';
import { awayMark, hasBuyer, learnDue, learnOn, learnPart, nextStep, welcomeText, type AwayMark, type NextGo, type NextStep } from './nextstep';
import { planMoves, planRev } from './planmoves';
import { capTaskGo, placeIdle } from './capgo';
import { defaultName, fitName, NAME_MAX, nameWidth } from './disaster';
import { actOf, FIRST_SKU, hlOf, keepMats, LEARN_TALK, LEARN_TIPS, pointOf, TRY_RP, TUT, TUT_DONE, TUT_END, tutFix, tutOf, type TutGo, type TutPage, type TutStep } from './tut';
import { btn, h, heroIcon, heroName, matIcon, money, plain, rich, signed, skuIcon, skuName } from './ui';
import { mapGesture } from './gesture';
import { MAPSET_ITEMS, mapSetLocked, mapSetOn, toggleMapSet } from './mapsetui';
import { borderAt, crossRoute, tradeNeighbors } from './tariff';
import { activeFeeds, feedNext, feedPrice, feedReady, feedRoute, feedSkus, weekPlan } from './feed';
import { TRADE } from './data';
import { onChatToggle, onPlatformReady, openChat, platformOn, startPlatform, toastPlace, tutStep as pfStep } from '../platform';
import { GUIDE_KEY, SAVE_KEY, pending as qaPending, settle as qaSettle, trophyBookOf, type SettleOpt } from './qa';

const q = new URLSearchParams(location.search);
const TEST = q.get('test') === '2';
// 経済の数字を大きく変えたので v2（v1 のセーブは使わない）
const SAVE = SAVE_KEY;
const GUIDE = GUIDE_KEY;

/** 読めなかったセーブの控えのキー（読めたとき・無いときは null） */
let brokenSave: string | null = null;
/** 束 Q（R7-03・R7-05・R7-07）：保存を止めている理由（新しい版のセーブ・別の画面で遊ばれた・問題が起きた）。止めているあいだは書かない */
let saveStop: SaveStopKind | null = null;
function load(): P1State {
  try {
    // 読めないセーブは控えへ写してから新しく始める（すぐあとの save() で上書きして消さない。束 Q：R7-03）。版が新しいセーブは読まずに止める
    const r = loadKeep(localStorage, SAVE, deserializeP1, Date.now(), saveNewer);
    brokenSave = r.broken;
    if (r.newer != null) saveStop = 'newer';
    if (r.state) return r.state;
  } catch {
    // 保存先が使えないときは新しく始める
  }
  return newP1();
}
let s = load();
/**
 * 束 Q・W2G：題の画面（uix/screens/title.ts）が出ているあいだ。時間は止まり、手引き・会話・カード・お知らせは始めない。
 * 地図と上と下の帯がそろったら題の画面を出し（bootReady）、［はじめる］［つづきから］で外れる（startPlay）。
 * URL の ?title=0 と、同じタブで 1 度通ったあとの読み直し（言語の切り替えなど）は、題の画面を出さない（?title=1 でいつも出す）
 */
let titleUp = true;
// 最初の絵の読み込みの印：本体が動いた（4。index.html の #isl-splash）
document.getElementById('isl-splash')?.setAttribute('data-n', '4');
const TITLE_PASSED = 'mcs.title';
const titleSkip = (() => {
  const v = q.get('title');
  if (v === '0') return true;
  if (v === '1') return false;
  try {
    return sessionStorage.getItem(TITLE_PASSED) === '1';
  } catch {
    return false;
  }
})();
// チュートリアルの段の並びが変わっていたら、今いるべき段に置き直す
tutFix(s);
/** 束 Q（R7-07）：ほかの画面（タブ・アプリ）が新しく書いたかを見る印 */
const mark = (() => {
  try {
    return saveMark(localStorage, SAVE, Math.random().toString(36).slice(2, 10));
  } catch {
    return null;
  }
})();
function save() {
  if (saveStop) return;
  // ほかの画面があとから書いていたら、古い状態で上書きしない（止めて知らせる）
  if (mark?.stale()) return stopSave('other');
  try {
    localStorage.setItem(SAVE, serializeP1(s));
    mark?.wrote();
    saveFailed = 0;
    // 束 Q（W2A）：前回の記録（おかえりの 1 行。セーブの外）
    localStorage.setItem(AWAY_KEY, JSON.stringify(awayMark(s, Date.now())));
  } catch {
    // 保存できなくても遊べる。失敗しているあいだは 30 秒に 1 回まで知らせる（束 Q：R7 の付録・保存先がいっぱい／使えない）
    // 起動のとちゅう（お知らせの箱を作る前）でも落ちないように、次の番で出す
    const now = Date.now();
    if (now - saveFailed > 30000) setTimeout(() => toast(t('保存できません。閉じると進行が消えます', 'Could not save. Progress will be lost when you close the game')));
    if (now - saveFailed > 30000) saveFailed = now;
  }
}
/** 束 Q（W2A）：前回の記録のキー（閉じた時刻・締めた月の数・順位） */
const AWAY_KEY = 'mycryptoisland.away';
/** 起動のときに読んだ前回の記録（おかえりの 1 行に使う。読んだあとは今の記録で上書きされる） */
const awayPrev: AwayMark | null = (() => {
  try {
    const x = localStorage.getItem(AWAY_KEY);
    return x ? (JSON.parse(x) as AwayMark) : null;
  } catch {
    return null;
  }
})();
/** 保存の失敗を最後に知らせた時刻（0＝失敗していない） */
let saveFailed = 0;
// 保存先が使えない設定（読み書きで例外）なら、起動のときに 1 回知らせる（最初の保存を待たない）
setTimeout(() => {
  try {
    localStorage.setItem(`${SAVE}.probe`, '1');
    localStorage.removeItem(`${SAVE}.probe`);
  } catch {
    if (!saveStop) save();
  }
}, 1500);
/** 保存を止めて、時間も止め、理由の札を出す（読み直すまで） */
function stopSave(kind: SaveStopKind) {
  saveStop ??= kind;
  speed = 0;
  void import('../uix/screens/savestop').then((m) => m.openSaveStop(saveStop ?? kind, () => location.reload()));
}
// ほかの画面がセーブを書いたら、すぐに止める（こちらの古い状態で上書きしない）
addEventListener('storage', (e) => {
  if (e.key === SAVE && e.newValue != null && mark?.stale()) stopSave('other');
});
let guideOn = true;
try {
  guideOn = localStorage.getItem(GUIDE) !== 'off';
} catch {
  // 既定は表示
}

// ---------------------------------------------------------------- 音（段 UIX5a：新しい音だけ。uix/sound.ts）

/**
 * 段 UIX5a：今の BGM（mp3）と効果音（IslandSfx）は鳴らさない（新しい画面が既定になり、新しい音がいつも鳴るため）。
 * 場面の名前（町・発掘・経営会議）だけは覚えておき、新しい音の場面（uxSceneNow）に使う。
 */
let bgmKey: Bgm = 'bgmCraft';
const setBgm = (k: Bgm) => void (bgmKey = k);
// 効果音の呼び出しは、新しい音へ付け替える（uix/audio/legacy.ts の表）
const sfx = { play: (k: Sfx, gain = 1, rate = 1) => void uxLegacy(k, gain, rate) };
// 段 UIX2s：新しい画面（工房の札・月次報告ほか）を差し込み口へ入れる
// 段 UIX3a・UIX5a：入口（src/island/main.ts）が束を本体より先に読むので、その場で入れる（起動のすぐあとの最初の会話から、新しい画面で出す）。
// loadUxs は念のための 2 回目（束はもう読んであるので、取りに行かない）
bootUxs();
void loadUxs();
// ボタンを押したら軽いクリック音（会話の「次へ」はポン）
addEventListener(
  'click',
  (e) => {
    const b = e.target instanceof Element ? e.target.closest('button') : null;
    if (!b || b.disabled) return;
    sfx.play(b.closest('.isl-talk, .isl-next-month') ? 'page' : 'tap');
  },
  { capture: true },
);

const canvas = document.getElementById('isl-map') as HTMLCanvasElement;
const ctx2 = canvas.getContext('2d')!;
/** R6-05：地面の層（地図の canvas の下に重ねる。地面・海・奥の町。カメラが動いたときだけ描き直す） */
const groundCv = document.createElement('canvas');
groundCv.id = 'isl-ground';
canvas.before(groundCv);
const groundCtx = groundCv.getContext('2d')!;
const root = document.getElementById('isl-ui')!;
let W = 0;
let H = 0;
let DPR = 1;
let dirty = true;
/** 撤退した他社の店（シャッターの演出を待っている）。月次報告を閉じたら、その店へ地図を寄せてシャッターを下ろす（playShutters） */
const pendingShutter: number[] = [];
const cam: Camera = { x: 0, y: (s.n - 1) * 55, zoom: homeZoom(crispDpr(devicePixelRatio), innerWidth < 600) };
let speed = 1;
// 共通基盤（bearko.games）：つなぐ。読めなくても遊べる（src/island/platform.ts）。全体チャットの窓を開いているあいだは時間を止める
startPlatform();
// 手元に貯めたアチーブメント（p1/trophy.ts）を、つながったら送る
onPlatformReady(() => syncTrophies());
let chatPrevSpeed = 0;
onChatToggle((open) => {
  if (open && speed > 0) {
    chatPrevSpeed = speed;
    speed = 0;
  } else if (!open && chatPrevSpeed > 0 && speed === 0) {
    speed = chatPrevSpeed;
    chatPrevSpeed = 0;
  }
  renderHud();
});
/** 建てる（move があれば移転） */
/** up：段 FACTORY1a の工房の建て替え（新しい段。move は工房の uid） */
let placing: { id: string; dir: Dir; i: number; j: number; move?: number; up?: 1 | 2 } | null = null;
let selected: number | null = null;
/** 吹き出しを出しているマス */
let pop: [number, number] | null = null;
/** 隣のセクタのマスを押したときの吹き出し（そのセクタの id。つながった地図） */
let popSector: string | null = null;
const fx: Effect[] = [];

function resize() {
  // R10-04：端末の画素の比が 3 の端末も 3 のまま（1 ドット＝1 画素にできるように。端数の端末は以前どおり 2 まで）
  DPR = crispDpr(devicePixelRatio);
  W = Math.round(visualViewport?.width ?? innerWidth);
  H = Math.round(visualViewport?.height ?? innerHeight);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  groundCv.style.width = canvas.style.width;
  groundCv.style.height = canvas.style.height;
  groundCv.width = canvas.width;
  groundCv.height = canvas.height;
  invalidateGround();
  dirty = true;
  if (root.childElementCount) layout();
}
addEventListener('resize', resize);
visualViewport?.addEventListener('resize', resize);

// ---------------------------------------------------------------- お知らせ

const toasts = h('div', 'isl-toasts');
/** 発掘画面のあいだに来たお知らせ（作業のあとに出す） */
let heldToasts: [string, string | undefined][] = [];
/** お知らせ（icon：左に添える絵。エンブレム・ゴールドダストなど） */
/** 提案・報告のカード・会話が出ているあいだのお知らせ（カードの上にかぶらないように、閉じたあとにまとめて。段 UI1・UI3） */
const cardToasts: [string, string | undefined][] = [];
/** 会話・カードのあいだはトーストをためる（段 UI3：会話の箱・カードに重ねない。閉じたあとにまとめて出す。流れの案内のあいだは前のまま出さない） */
const holdToasts = () => !!root.querySelector('.isl-cardm, .isl-talk');
function flushCardToasts() {
  voiceFlush();
  if (!cardToasts.length || holdToasts()) return;
  for (const [x, img] of cardToasts.splice(0)) toast(x, img);
}
/**
 * 束 Q（W3H）：承認・却下のときのヒーローの一言（「💬 名前「…」」。p2ui.ts の sayToast）。
 * ほかのお知らせの「（ほか N 件）」にまとめず、カード・会話が閉じた直後に 1 つだけ出す（続けて承認したら最後の 1 つ。2.2 秒）
 */
let voicePend: string | null = null;
const VOICE_MS = 2200;
function voiceFlush() {
  if (!voicePend || holdToasts() || digOpen()) return;
  const e = h('div', 'isl-toast is-voice', voicePend);
  voicePend = null;
  e.dataset.voice = '1';
  e.style.animationDuration = `${VOICE_MS}ms`;
  toasts.querySelector('.isl-toast.is-voice')?.remove();
  toasts.append(e);
  placeToasts();
  setTimeout(() => e.remove(), VOICE_MS);
}
/** 束 Q（W3H）：店員を置いた知らせ（押すとそのお店の吹き出し）。開いた日（autoClerk）・雇った日（hireClerk） */
function clerkToast(uid: number, hero: number) {
  const msg = t(`${heroName(hero)}を店員に置きました`, `${heroName(hero)} now runs the shop`);
  toastGo.set(msg, () => ctx.showShop?.(uid));
  toast(msg);
}
/** 束 Q（W3H）：押すと行き先へ連れていくお知らせ（文 → 行き先）。会話・カードのあいだにためて、あとで出したときも押せる */
const toastGo = new Map<string, () => void>();
/** お知らせを出す。出したトーストの要素を返す（ためたときは null。同じ文が続いたときは前のトースト） */
function toast(text: string, img?: string): HTMLElement | null {
  if (text.startsWith('💬')) {
    voicePend = text;
    voiceFlush();
    return null;
  }
  if (holdToasts()) {
    if (!cardToasts.some((x) => x[0] === text)) cardToasts.push([text, img]);
    if (cardToasts.length > 4) cardToasts.shift();
    return null;
  }
  // 発掘作業のあいだ（全画面の発掘画面）は、町で起きたことのお知らせは出さない。作業のあとにまとめて（多ければ新しい 4 つ）
  if (digOpen()) {
    if (!heldToasts.some((x) => x[0] === text)) heldToasts.push([text, img]);
    if (heldToasts.length > 4) heldToasts.shift();
    return null;
  }
  const prev = toasts.lastElementChild as HTMLElement | null;
  if (prev && prev.dataset.text === text) {
    const n = Number(prev.dataset.n ?? 1) + 1;
    prev.dataset.n = String(n);
    prev.textContent = `${text} ×${n}`;
    return prev;
  }
  // 束 Q（R4-20）：札・窓を開いているあいだは、お知らせは 1 枚だけ（中身の見出しと会話を覆わない）。前の分は「ほか N 件」の数で残す
  const crowded = sheetOpen() || !!root.querySelector('.isl-modal');
  let more = 0;
  if (crowded)
    for (const old of [...toasts.children] as HTMLElement[]) {
      if (old.dataset.voice) continue; // 束 Q（W3H）：承認の一言はまとめない
      more += 1 + Number(old.dataset.more ?? 0);
      old.remove();
    }
  // 束 Q（W7F・所見 W5Q3-06）：まとめた数は「（ほか N 件）」の字ではなく、右の小さな数の札「+N」（知らせの字を 20 字に収める）
  const e = h('div', `isl-toast ${img ? 'has-icon' : ''}`, text);
  if (more) {
    e.dataset.more = String(more);
    e.append(h('b', 'isl-toast-more ux-num', `+${more}`));
  }
  if (img) {
    const im = h('img', 'isl-toast-icon');
    im.src = assetUrl(img);
    im.alt = '';
    e.prepend(im);
  }
  e.dataset.text = text;
  const go = toastGo.get(text);
  if (go) {
    toastGo.delete(text);
    e.classList.add('is-go');
    e.onclick = go;
  }
  toasts.append(e);
  placeToasts();
  setTimeout(() => e.remove(), 3300);
  while (toasts.children.length > 3) toasts.firstChild?.remove();
  return e;
}
/**
 * 段 FX2：トーストの左の端（絵があれば絵）に小さな効果を付ける（トーストが動いても付いていく・消えたら隠す）。
 * 小さな手応えは組「small」で 1 秒に 1 つまで（docs/ISLAND_FX.md の間引き）
 */
function toastFx(e: HTMLElement | null, id: FxId, o: Parameters<typeof playFx>[3] = {}) {
  if (!e) return false;
  const at = () => {
    if (!e.isConnected) return null;
    const r = (e.querySelector('.isl-toast-icon') ?? e).getBoundingClientRect();
    return { x: e.querySelector('.isl-toast-icon') ? r.left + r.width / 2 : r.left + 14, y: r.top + r.height / 2 };
  };
  return playFx(id, 0, 0, { scale: innerWidth < 600 ? 1 : 4 / 3, thin: 'small', anchor: at, ...o });
}

/**
 * 段 N1：ニュースのテロップ（上の帯の下の黒い帯。ticker.ts）。日々の知らせ（できた・届けた・完成した…）はここへ流す。
 * 手を止めて見るべき知らせ（トロフィー・レベルアップ・災害・辞めたい・炎上…）と、押したことへの返事は toast のまま。
 * 表は docs/ISLAND_PHASE1.md「ニュースのテロップ」。
 * 止めるのは：窓（会話・カード・提案書・会議・方針・月次報告の演出）・画面（シート。帯は画面の下に隠れる）・流れの案内・発掘の画面・建てるモード。
 * 時間を止めているあいだ（⏸・月末ポーズ）は流し続ける（起きたことの知らせなので、読む時間がある）
 */
const ticker = makeTicker(root, {
  hold: () => sheetOpen() || digOpen() || !!placing || !!root.querySelector('.isl-modal, .isl-rp-reveal, .isl-tour:not([hidden])'),
  when: () => dayLabel(),
});
/**
 * 日々の知らせ（テロップに流す）。段 N2：opt で種類（kind：先頭のアイコン。trouble は注意色）と束ねる単位（group・name・value）。
 * 同じ kind と group の知らせがたまったら、ticker.ts の mergedText が 1 文にする（「3 人がレベルアップ（A・B・C）」）。kind の無い知らせは束ねない。
 * 表は docs/ISLAND_PHASE1.md「ニュースのテロップ」の「束ね方」
 */
function news(text: string, opt?: NewsOpt) {
  ticker.push(text, opt);
}
/** いまの日付の札（上の帯の日付と同じ書き方） */
function dayLabel(): string {
  const d = date(s);
  return d ? (isEn ? `Y${d.year} M${d.month} D${d.day}` : `${d.year} 年目 ${d.month} 月 ${d.day} 日`) : t(`開業準備 ${s.day - (s.arrived ?? 0) + 1} 日目`, `Prep day ${s.day - (s.arrived ?? 0) + 1}`); // i18n-ja
}

const ctx: Ctx = {
  s: () => s,
  root,
  save,
  refresh: () => renderAll(),
  toast,
  build: (id, at) => {
    closeSheet();
    // 束 Q（W5F・所見 W5Q2-05）：置くモードは置けるマスから（最初の工房・お店は手引きと同じ場所。前は地図のまん中＝建物の上で始まった）
    const sp = placeStart(s, id, at, centerCell());
    startPlacing(id, sp ? { at: [sp[0], sp[1]], dir: sp[2] } : {});
  },
  rebuild: () => startRebuild(),
  tip: (screen) => tutTip(screen),
  closeGlow: (screen) => !!tutStep()?.closeOn?.includes(screen),
  sfx: (k, gain, rate) => sfx.play(k, gain, rate),
  hired: (id) => {
    const shown = cheerHire(id);
    // 束 Q（W3H の 2 回目）：店員のいない開いたお店があれば、雇った人を店員に（工事中のお店は、開いた日に付く）
    const uid = hireClerk(s, id);
    if (uid != null) clerkToast(uid, id);
    return shown;
  },
  moved: (target, fresh, manager) => afterMove(target, fresh, manager),
  // 初めて復興を任せた（1 回だけ。発掘 v2 の 7 段目）
  delegated: () => {
    if (s.flags.delegateTalk) return;
    s.flags.delegateTalk = true;
    save();
    // 段 UI2：画面の下のマインちゃんの一言はやめた（ランドマップの復興の札に進みが出る）
  },
  skills: (focus) => openSkills(ctx, focus),
  rpNoted: () => (rpSeen = s.rp ?? 0),
  // 段 SALES1：販売管理の積み上げ棒を押した：札を閉じて、そのお店の吹き出しを開く（選んだお店の商圏が地図で光る）
  showShop: (uid) => {
    const b = s.buildings.find((x) => x.uid === uid);
    if (!b) return;
    closeSheet();
    menu = null;
    sub = null;
    openPop(b.i, b.j);
    renderAll();
  },
  // 束 Q（W1A）：発表への手の行き先（荒れ地の吹き出し・町の長への発表）
  showSite: (k) => {
    const sp = wasteSpots(s.sector ?? 'c1')[k];
    if (!sp) return;
    closeSheet();
    menu = null;
    sub = null;
    focusWaste(k);
    openPop(sp[0], sp[1]);
    renderAll();
  },
  present: () => {
    closeSheet();
    menu = null;
    sub = null;
    startPresent();
  },
  step: () => (tutOf(s) < TUT_DONE ? (TUT[tutOf(s)]?.id ?? null) : null),
  learn: () => (learnOn(s) ? (learnPart(s) === 'skill' ? 'recruit' : 'hire') : null),
  dismissed: () => {
    menu = null;
    sub = null;
    renderAll();
  },
};

// ヒーロー選びの引き出し（heroui.ts）：休憩中を押したときのトースト・効果音・✕ で担当を外したあとの描き直し
pickHooks.toast = toast;
pickHooks.sfx = (k) => sfx.play(k);
pickHooks.changed = () => {
  save();
  refreshSheet();
  renderAll();
};
// 付け替え（ほかの担当の人を押して、ここに付ける）はチュートリアルが終わってから
pickHooks.tutorial = () => tutOf(s) < TUT_DONE;
// 束 Q（W1A）：手の空いた人がいないときの道しるべ（選ぶ引き出しの「人材登用へ」）
pickHooks.hire = () => openHire(ctx);

// ---------------------------------------------------------------- 上の帯

const hud = h('div', 'isl-hud');
const statMoney = h('div', 'isl-stat');
const statSales = h('div', 'isl-stat');
const statRank = h('button', 'isl-stat isl-stat-btn');
statRank.type = 'button';
statRank.addEventListener('click', () => openRanking(ctx));
const statDate = h('div', 'isl-stat isl-stat-date');
const dateText = h('span');
/** 月の進み（満タンで月が終わる） */
const monthBar = h('div', 'isl-month');
const monthFill = h('i');
monthBar.append(monthFill);
/** 段 UX1（A-1）：月末ポーズ（計画中）のあいだ、日付の札に「⏸ 計画中。▶ で N 月へ」の 1 行 */
const datePlan = h('small', 'isl-date-plan');
datePlan.hidden = true;
statDate.append(dateText, datePlan, monthBar);
// ブランド力（資金のとなり）。押すとブランド力の画面
const statBrand = h('button', 'isl-stat isl-stat-btn isl-stat-brand');
statBrand.type = 'button';
statBrand.addEventListener('click', () => openBrand(ctx));
// 炎上のおそれ・炎上中の札（段 G。ブランド力のとなり。予告か炎上のときだけ）。押すと顧客満足度の画面（手を打つボタン）
const statFlame = h('button', 'isl-stat isl-stat-btn isl-stat-flame');
statFlame.type = 'button';
statFlame.hidden = true;
statFlame.addEventListener('click', () => openSatScreen());
// いまいるランドセクタ（関所を開いたあと）。押すとランドマップ
const statSector = h('button', 'isl-stat isl-stat-btn isl-stat-sector');
statSector.type = 'button';
statSector.addEventListener('click', () => openLand(ctx));
const sectorTier = h('small');
const sectorNames = h('span', 'isl-sector-names');
statSector.append(sectorTier, sectorNames);
/** 札に出しているセクタ（変わったら、古い名前が上へ抜けて新しい名前が下から入る） */
let shownSector: string | null = null;
const sectorPill = h('div', 'isl-sector-pill');
sectorPill.hidden = true;
let pillTimer = 0;
function showSectorName(id: string, animate: boolean) {
  const d = sectorDef(id);
  statSector.style.setProperty('--tc', TIERS[d.tier].color);
  sectorTier.textContent = tierLabel(d.tier);
  const nb = h('b', animate ? 'is-in' : '', `📍 ${d.name}`);
  if (animate) {
    for (const old of [...sectorNames.children]) {
      old.classList.remove('is-in');
      old.classList.add('is-out');
      setTimeout(() => old.remove(), 420);
    }
    statSector.classList.remove('is-flash');
    void statSector.offsetWidth;
    statSector.classList.add('is-flash');
    // 中央の上に小さく「📍 セクタ名」（1.2 秒）
    sectorPill.textContent = `📍 ${d.name}`;
    sectorPill.style.setProperty('--tc', TIERS[d.tier].color);
    sectorPill.hidden = false;
    sectorPill.classList.remove('is-on');
    void sectorPill.offsetWidth;
    sectorPill.classList.add('is-on');
    clearTimeout(pillTimer);
    pillTimer = window.setTimeout(() => (sectorPill.hidden = true), 1250);
  } else sectorNames.replaceChildren();
  sectorNames.append(nb);
}
/**
 * 段 UI2：「詰まり」の札（段 UI5a で「課題あり」。上の帯。いまの SCM の詰まりの段のアイコンと 1〜2 語）。2 か月目からの地図の吹き出しの代わり。
 * 押すと、その段のヒーローの提案のカード（受け箱にあれば）か、SCM ダッシュボード（④ 販売なら販売の内訳）。工房・お店がまだ無ければ建築へ
 */
/** 段 UI5a：お店が閉まった一言を出した（お店:締めの回数） */
const closedTold = new Set<string>();
const statJam = h('button', 'isl-stat isl-stat-btn isl-stat-jam');
statJam.type = 'button';
statJam.hidden = true;
const JAM_ICON: Record<Stage, string> = { buy: '📦', craft: '🔨', haul: '🛒', sell: '🏪' };
const JAM_NAME = (k: Stage) => ({ buy: t('① 調達', '① Buy'), craft: t('② 製造', '② Craft'), haul: t('③ 物流', '③ Haul'), sell: t('④ 販売', '④ Sell') })[k];
statJam.addEventListener('click', () => {
  const c = chipOf(s);
  if (!c) return;
  // 束 Q（W1A）：制覇まで（1 位を 2 か月守って発表がまだ）：サプライチェーンの画面の「制覇まで、あと 1 つ」へ
  if (c.k === 'goal') return openSupply(ctx);
  if (c.k !== 'jam') {
    openBuildTab();
    return;
  }
  const src = CHIP_SRC[c.stage];
  // 段 UI5a：流れが止まっていれば「○○が止まっています」のカードを先に
  const card = cardInbox(s).find((x) => x.src === 'stall') ?? (src ? cardInbox(s).find((x) => x.src === src) : undefined);
  if (card) showCard(ctx, card, { done: cardDone, open: cardOpen });
  else openSupply(ctx, { breakdown: c.stage === 'sell' });
});
/**
 * 上の帯の「受け箱」（段 UI3）：部長の提案・ヒーローからの提案と報告・お客さんの問い合わせの数。押すと受け箱
 * （経営企画 → 受け箱：部長の提案に問い合わせをまとめた画面）。承認・返事まで 2 タップ
 */
const statInbox = h('button', 'isl-stat isl-stat-btn isl-stat-inbox');
statInbox.type = 'button';
statInbox.hidden = true;
statInbox.title = t('受信箱：提案・報告・問い合わせ', 'Inbox: proposals, reports, inquiries');
statInbox.addEventListener('click', () => {
  if (tutStep()) return lockedNote();
  closePop();
  goSub('strategy', 'props');
});
/** 受け箱の数（いまのセクタの部長の提案・ヒーローからのカード・問い合わせ） */
function inboxCount(): number {
  const here = s.sector ?? 'c1';
  const props = (s.deleg?.inbox ?? []).filter((p) => (p.sector ?? here) === here).length;
  const cards = cardInbox(s).filter((x) => x.src !== 'head').length;
  const cs = menuDepts(s).includes('support') && csOn(s) ? (s.cs?.inbox.length ?? 0) : 0;
  return props + cards + cs;
}
let inboxKey = '';
function renderInbox() {
  const n = tutOf(s) < TUT_DONE ? 0 : inboxCount();
  statInbox.hidden = !n;
  const key = `${n}:${isEn}`;
  if (key === inboxKey) return;
  inboxKey = key;
  statInbox.replaceChildren(h('small', '', t('受信箱', 'Inbox')), h('b', '', `📥 ${n}`));
}
/**
 * 段 UI4：「効き目」の札（上の帯）。突発のできごとで選んだ手の、いま効いている倍率（アイコンと残りの日数）。押すと中身をトーストで
 */
const statEv = h('button', 'isl-stat isl-stat-btn isl-stat-ev');
statEv.type = 'button';
statEv.hidden = true;
statEv.addEventListener('click', () => {
  const xs = activeFx(s);
  if (!xs.length) return;
  for (const f of xs) toast(t(`${evIcon(f.ev)} ${fxText(f)}：あと ${Math.max(0, f.until - s.day)} 日`, `${evIcon(f.ev)} ${fxText(f)}: ${Math.max(0, f.until - s.day)}d left`));
});
let evKey = '';
function renderEv() {
  const xs = tutOf(s) < TUT_DONE ? [] : activeFx(s);
  statEv.hidden = !xs.length;
  if (!xs.length) return;
  const left = Math.max(...xs.map((f) => f.until - s.day));
  const f = xs[0];
  const bad = xs.some((x) => !isGood(x.ev) && (x.k === 'haul' || x.k === 'mat' ? x.mul > 1 : x.mul < 1));
  const key = `${f.ev}:${left}:${xs.length}:${bad}:${isEn}`;
  if (key === evKey) return;
  evKey = key;
  statEv.classList.toggle('is-bad', bad);
  statEv.title = xs.map((x) => fxText(x)).join(' / ');
  statEv.replaceChildren(h('small', '', t('効果', 'Effect')), h('b', '', `${evIcon(f.ev)}${xs.length > 1 ? `×${xs.length}` : ''} ${t(`${left} 日`, `${left}d`)}`));
}
let jamKey = '';
/** 束 Q（W1C）：renderHud の 1 回のあいだの札（新しい帯の hud.sync も同じ値を使う。見込みの計算を 1 回に） */
let hudChip: { v: ReturnType<typeof chipOf> } | null = null;
function renderJam() {
  const c = chipOf(s);
  hudChip = { v: c };
  // 束 Q（W3A）：「制覇まで」は灯の札（goalChip）が言うので、課題の札では出さない
  statJam.hidden = !c || (c.k === 'goal' && !goalChip.el.hidden);
  if (!c || statJam.hidden) return;
  const key = c.k === 'jam' ? `jam:${c.stage}` : c.k;
  if (key === jamKey) return;
  jamKey = key;
  statJam.classList.toggle('is-build', c.k !== 'jam');
  if (c.k === 'goal') {
    statJam.replaceChildren(h('small', '', t('制覇まで', 'To conquer')), h('b', '', t('📜 発表', '📜 Present')));
    statJam.title = t('1 位を 2 か月守りました。あとは研究成果の発表。押すと、次の一歩', '#1 for two months. Present your findings next. Tap for the next step');
  } else if (c.k === 'jam') {
    // 段 UI5a：「詰まり」→「課題あり」（月次報告の KPI ③ とそろえる）
    statJam.replaceChildren(h('small', '', t('課題あり', 'Issue')), h('b', '', `${JAM_ICON[c.stage]} ${JAM_NAME(c.stage)}`));
    statJam.title = t('いちばんの課題。押すと、担当の提案かサプライチェーンの画面', 'The biggest issue. Tap for the proposal or the supply chain screen');
  } else {
    statJam.replaceChildren(h('small', '', t('次の一手', 'Next')), h('b', '', c.k === 'ws' ? t('🔨 工房', '🔨 Workshop') : t('🏪 お店', '🏪 Shop')));
    statJam.title = t('押すと建築', 'Tap to build');
  }
}
const SPEEDS = [0, 1, 4];
const speedBtns = SPEEDS.map((v) =>
  btn(v === 0 ? '⏸' : v === 1 ? '▶' : '⏩', () => {
    // 月末ポーズのあいだは ▶⏩ では進まない（「次の月に進む」で始める）
    // 発掘作業のあいだは止められない（15 秒は現実の時間。止めて掘り続けることはできない）
    if (v === 0 && s.digRun) {
      toast(t('発掘作業のあいだは、時間は止まらないよ', 'Time keeps running while you dig'));
      return;
    }
    // 段 UX1（A-1）：月末ポーズ（計画中）のあいだに ▶⏩ を押したら、懐中時計と同じく次の月へ進む（⏩ なら ⏩ のまま）
    if (v > 0 && s.monthPause && !s.digRun) {
      nextMonth(v);
      return;
    }
    // 束 Q（W2A）：⏩ をやって覚える段（お店の工事）：押したら時間が動きだす
    if (v > 0 && tutStep()?.holdFF && !s.flags.ffTaught) {
      s.flags.ffTaught = true;
      save();
    }
    // 段 UX1（A-4）：見習い期間で時間を止めている段は、押しても進まない理由を言う
    if (v > 0 && tutHold()) {
      toast(root.querySelector('.isl-talk') ? t('会話を進めると、時間が動くよ', 'Move the conversation along and time will run') : t('案内のあいだは時間が止まるよ', 'Time is paused during the guide. Follow the mission at the top right'));
      return;
    }
    speed = v;
    renderHud();
  }),
);
const speedBox = h('div', 'isl-speed');
speedBox.append(...speedBtns);
// 束 Q（W3A）：「制覇まで ●●○」の札（p1/goalui.ts）。押すと次の一手の行と同じ行き先
const goalChip = goalStat(() => nextGo(nextNow()?.go ?? null));
hud.append(statMoney, statBrand, statFlame, statSales, statRank, statSector, statDate, statJam, statEv, statInbox, goalChip.el, h('div', 'isl-spacer'), speedBox);

/** 流れの案内：売れたけれど、店内のレジでまだ払っていない額（上の帯にはまだ出さない） */
let tourUnpaid = 0;
/** 資金の表示（減ったときは数字が下がっていく演出） */
let shownMoney = s.money;
let moneyAnim: { from: number; to: number; t0: number } | null = null;
/** 日が進む間の増減は演出しない（買い物や建築など、操作で減ったときだけ） */
let ticking = false;
const moneyLabel = h('b');
function moneyText(v: number) {
  moneyLabel.textContent = money(v);
}
/** ブランド力が動いたら知らせる（新しい履歴だけ） */
let brandSeen = s.brandLog?.[0] ?? null;
function brandNews() {
  const log = s.brandLog ?? [];
  if (!log.length || log[0] === brandSeen) return;
  const k = brandSeen ? log.indexOf(brandSeen) : log.length;
  const fresh = log.slice(0, k < 0 ? 1 : k).reverse();
  brandSeen = log[0];
  for (const e of fresh) {
    news(t(`ブランド力 ${signed(e.d)}（${e.why}）`, `Brand ${signed(e.d)} (${e.why})`), { kind: e.d < 0 ? 'trouble' : 'promo', group: 'brand', value: e.d });
    statBrand.classList.remove('is-up', 'is-down');
    void statBrand.offsetWidth;
    statBrand.classList.add(e.d > 0 ? 'is-up' : 'is-down');
  }
  if (fresh.some((e) => e.d > 0)) {
    cheerSfx('brand');
    // 段 FX2：上の帯のブランド力の札で光る（小さな手応え。1 秒に 1 つ）
    fxAtEl('collect-burst', statBrand, { palette: FX_PAL.gold, dy: 30, scale: innerWidth < 600 ? 1 : 4 / 3, thin: 'small' });
  }
}

/** エンブレム・研究ポイントが増えたら知らせる（上の帯には出さない。スキルツリーの通貨の帯に出す） */
let emblemSeen = s.emblem ?? 0;
let rpSeen = s.rp ?? 0;
/** 強化アイテム（段 E1）：増えたら「✨ 銅の昇格の証を手に入れた！」 */
let itemSeen: Partial<Record<PromoItem, number>> = { ...s.heroItems };
function currencyNews() {
  const e = s.emblem ?? 0;
  const d = s.rp ?? 0;
  for (const k of PROMO_ITEMS) {
    const n = s.heroItems?.[k] ?? 0;
    if (n > (itemSeen[k] ?? 0)) news(t(`強化アイテム「${PROMO_ITEM[k].name}」を手に入れた！（${n} 個）`, `Got a promotion item: ${PROMO_ITEM[k].name}! (${n})`), { kind: 'hr', group: 'item', name: PROMO_ITEM[k].name });
  }
  itemSeen = { ...s.heroItems };
  if (e > emblemSeen) {
    const te = toast(t(`🏅 エンブレムを獲得！（いま ${e}）`, `🏅 Emblem earned! (now ${e})`), 'mch/Image/Icons/emblem.webp');
    sfx.play('levelup');
    // 段 FX2：トーストのエンブレムの絵の上に、跳ねる金の星（星は原点の 25 ドット上に浮かぶ）
    toastFx(te, 'power-star', { palette: FX_PAL.gold, opts: { shadow: false }, dy: 25, life: 1300 });
  }
  // 発掘場を開いているあいだは、パネルの演出で見せる（トーストを重ねない）
  if (d > rpSeen && !digOpen()) news(t(`研究ポイント +${d - rpSeen}（いま ${d}）`, `Research points +${d - rpSeen} (now ${d})`), { kind: 'logi', group: 'rp', value: d - rpSeen });
  emblemSeen = e;
  rpSeen = d;
}

/** 束 Q（W1C）：上の帯の札は、中身が変わったときだけ書く（毎日 3 か所を書き直して、スタイルを計算し直させていた） */
const htmlOf = new WeakMap<HTMLElement, string>();
function setHtml(e: HTMLElement, v: string) {
  if (htmlOf.get(e) === v) return;
  htmlOf.set(e, v);
  e.innerHTML = v;
}
function renderHud() {
  hudChip = null;
  statMoney.className = `isl-stat ${s.money < 0 ? 'is-bad' : ''} ${moneyAnim ? 'is-spending' : ''}`;
  if (!statMoney.firstChild) statMoney.append(h('small', '', t('資金', 'Funds')), moneyLabel);
  const spent = shownMoney - s.money;
  if (!ticking && spent >= 1 && !moneyAnim) {
    moneyAnim = { from: shownMoney, to: s.money, t0: performance.now() };
    const fly = h('span', 'isl-spend', `−${money(spent)}`);
    statMoney.append(fly);
    setTimeout(() => fly.remove(), 1200);
    sfx.play('spend');
    statMoney.classList.add('is-spending');
  } else if (!moneyAnim) {
    shownMoney = s.money;
    moneyText(s.money - tourUnpaid);
  }
  const lb = t('ブランド力', 'Brand');
  setHtml(statBrand, `<small>${lb}</small><b>★ ${s.brand ?? 0}</b>`);
  // 段 G：企業の格（札の説明に。上の帯は混み合わせない）・炎上のおそれ／炎上中の札
  statBrand.title = t(`ブランド力 ${s.brand ?? 0}・企業の格「${gradeName(gradeOf(s))}」`, `Brand ${s.brand ?? 0} · standing: ${gradeName(gradeOf(s))}`);
  const fl = s.cs?.flame;
  const fw = s.cs?.warn;
  statFlame.hidden = !csOn(s) || (!fl && (!fw || !!fw.done));
  // スマホは上の帯に札を足さず、ブランド力の札に小さな印（⚠・🔥）。押すとブランド力の画面（上に炎上の札）
  statBrand.classList.toggle('has-warn', !statFlame.hidden && !fl);
  statBrand.classList.toggle('has-fire', !statFlame.hidden && !!fl);
  if (!statFlame.hidden) {
    statFlame.className = `isl-stat isl-stat-btn isl-stat-flame ${fl ? 'is-fire' : 'is-warn'}`;
    statFlame.replaceChildren(h('small', '', fl ? t('炎上中', 'Backlash') : t('炎上のおそれ', 'Risk')), h('b', '', fl ? `🔥 ${Math.round(fl.heat * 100)}%` : '⚠'));
    statFlame.title = fl ? t('炎上中：来店とブランド力が下がっています。広報の火消し・合う返事で早くおさまる', 'Backlash: visits and brand are down. Damage control and fitting replies cool it') : t('炎上のおそれ：このまま次の締めを迎えると炎上します。お詫びの告知か、中身を直そう', 'Backlash risk: it will blow up at the next close. Post an apology or fix the cause');
  }
  statSector.hidden = !s.land;
  if (s.land && shownSector !== s.land.cur) {
    showSectorName(s.land.cur, shownSector != null);
    shownSector = s.land.cur;
  }
  brandNews();
  currencyNews();
  const ls = t('今月の売上', 'Sales this month');
  setHtml(statSales, `<small>${ls}</small><b>${money(monthRevenue(s) - tourUnpaid)}</b>`);
  const last = s.reports[s.reports.length - 1];
  statRank.hidden = !last;
  const lr = t('エリア', 'Area');
  if (last) setHtml(statRank, `<small>${lr}</small><b>${t(`${last.rank} 位`, `#${last.rank}`)}</b>`);
  const d = date(s);
  dateText.textContent = dayLabel();
  // 段 UX1（A-1）：月末ポーズ（計画中）は、日付の下に「⏸ 計画中。▶ で N 月へ」（date() は次の月の 1 日を返す）
  const planOn = !!s.monthPause && !s.digRun;
  datePlan.hidden = !planOn;
  if (planOn) {
    const txt = midMonth(d) ? t('計画中。▶ でつづける', 'Planning — ▶ resumes') : d ? t(`計画中。▶ で ${d.month} 月へ`, `Planning — ▶ starts M${d.month}`) : t('計画中。▶ で次の月へ', 'Planning — ▶ starts next month');
    if (datePlan.textContent !== txt) datePlan.textContent = txt;
  }
  // 月の進み：開店後は締めまでの日数、開店前は（最初の締めまでが決まっていないので）空
  const left = daysToClose(s);
  const frac = d ? (DAYS - left) / DAYS : 0;
  monthFill.style.width = `${Math.round(frac * 100)}%`;
  monthBar.classList.toggle('is-near', d != null && left <= 5);
  monthBar.title = d ? t(`月の締めまで あと ${left} 日`, `${left} days to the monthly close`) : '';
  speedBtns.forEach((b, k) => b.classList.toggle('is-on', SPEEDS[k] === speed));
  // 見習い期間で時間を止めている段・月末ポーズのあいだは、速さのボタンを薄く（押しても進まない）
  speedBox.classList.toggle('is-off', tutHold() || !!s.monthPause);
  goalChip.render(s);
  renderJam();
  renderEv();
  renderInbox();
  // 段 UIX2m：新しい帯（計器・ランプ）へ写す
  uxm.hud?.();
  hudChip = null;
  // 段 UI4（UI3 の残り）：札が増えて上の帯の行が増えたら、画面（シート）の上端を下げ直す（スマホで「受け箱」の札がシートに半分隠れていた）
  // 束 Q（W1C）：ResizeObserver があれば、そちらが同じコマの描く前に直す（ここで読むと毎日その場でレイアウトをやり直させる）
  if (typeof ResizeObserver !== 'undefined') return;
  const hb = hud.offsetHeight;
  if (hb !== hudH) {
    hudH = hb;
    if (root.childElementCount) layout();
  }
}
let hudH = 0;
// 上の帯の大きさが変わったら（札が増えて行が増えた・字の大きさ）、いつでも画面の上端を下げ直す
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => root.childElementCount && layout()).observe(hud);

// ---------------------------------------------------------------- 下の帯：事業別メニュー

/**
 * 下の帯は部門のメニュー（段 B：部門の土台。docs/ISLAND_PHASE1.md「部門」）。開いた部門（開くランクに達し、中身ができた部門）だけが並ぶ。
 * 経営企画は真ん中の大きいボタン（1 つ目の小メニューがスキルツリー）。7 つ以上になったらグループの引き出し（dept.ts の menuLayout）
 */
type Menu = DeptId;
interface Sub {
  key: string;
  name: string;
  /** スマホのサブタブの短い名前（段 UI3） */
  short: string;
  note: string;
  def: SubDef;
  needs?: 'workshop' | 'land' | 'hire' | 'tree' | 'museum' | 'budget';
}
/**
 * 画面ごとに開く関数（段 UI3：サブタブは menus.ts の SUB_DEFS。似た画面は 1 つのサブタブに縦に並べる）。
 * 部門がまだ開いていない画面（問い合わせなど）は何もしない（まとめた画面から外れる）
 */
const SCREEN: Record<ScreenId, () => void> = {
  flow: () => openSupply(ctx),
  buy: () => openBuy(ctx),
  bom: () => openBom(ctx),
  sales: () => openSales(ctx),
  tree: () => openSkills(ctx),
  build: () => openBuildSheet(),
  land: () => openLand(ctx),
  books: () => openBooks(ctx),
  props: () => openProps(ctx),
  ceo: () => openCharisma(ctx),
  ma: () => (menuDepts(s).includes('legal') ? openLegalScreen('ma') : openMA(ctx)),
  staff: () => openStaff(ctx),
  org: () => openOrg(ctx),
  side: () => openSide(ctx),
  growth: () => openGrowth(ctx),
  // 人材登用の画面は「候補の一覧 → カリスマ（経営者の部分に 1 つだけ）」の順（カリスマの札が 2 回出ないように）
  hire: () => {
    // 束 Q（W5F）：都の 2 幕の行（都で 2 人を雇う）から開いたときは、めくってある札の「雇う」まで送る
    const focus = hireFocus;
    hireFocus = false;
    return openHire(ctx, { charisma: false, focus });
  },
  pay: () => openPayroll(ctx),
  notes: () => openNotes(ctx),
  dev: () => openDev(ctx),
  museum: () => openMuseum(ctx),
  ads: () => openAds(ctx),
  missions: () => openMissions(ctx),
  data: () => openData(ctx),
  outlook: () => openForecast(ctx, { skills: () => panelsOf('marketing'), ads: () => openAds(ctx) }),
  ranking: () => openRanking(ctx),
  pr: () => openPr(ctx, { ...csHooks(), skills: () => panelsOf('marketing') }),
  inbox: () => menuDepts(s).includes('support') && openInbox(ctx, csHooks()),
  sat: () => openSat(ctx, csHooks()),
  area: () => openTradeScreen(),
  diplo: () => openDiplo(ctx),
  tax: () => openTax(ctx, { books: () => openBooks(ctx), skills: () => panelsOf('accounting') }),
  env: () => openGa(ctx, { invest: () => openInvest(ctx), skills: () => panelsOf('general') }),
  contract: () => openLegalScreen('contract'),
  patent: () => openLegalScreen('patent'),
  suit: () => openLegalScreen('suit'),
  invest: () => openInvest(ctx),
  settings: () => openSettings(setAt),
  // 束 R（R6a）：地図・速さ・セーブは設定の一覧の窓（前のサブタブの key から来たら、その窓を開く）
  mapset: () => openSettings('mapset'),
  pace: () => openSettings('pace'),
  save: () => openSettings('save'),
  trophy: () => openTrophies(ctx),
  budget: () => openBudget(ctx),
  test: () => TEST && openTest(),
};
/** サブタブの画面を開く（まとめた画面は部分を 1 つずつ・束 Q W2I。チュートリアルのあいだは 1 つ目の画面だけ：教える画面を変えない）。part：はじめにその部分へ */
function openDef(x: SubDef, part: ScreenId | null = null) {
  const parts = x.parts.filter((p) => p !== 'test' || TEST);
  if (x.key === 'settings' && TEST) parts.push('test');
  setAt = x.key === 'settings' ? part : null;
  return openParts(ctx, x.name, parts, (p) => SCREEN[p](), part, !!tutStep());
}
/** 束 R（R6a）：設定の画面で、はじめに開く窓（前のサブタブ 地図・速さ・セーブ） */
let setAt: ScreenId | null = null;
/** 部門のサブタブ（経理が開いたら、決算書は経営企画から外す） */
const subsOf = (m: Menu): Sub[] => subDefs(m, menuDepts(s)).map((x) => ({ key: x.key, name: x.name, short: x.short, note: x.note, needs: x.needs, def: x }));
/** 部門の名前（タブ・マインちゃんの案内の「「物流」タブ」） */
const MENU_NAME = (m: Menu) => DEPT[m].name;

let menu: Menu | null = null;
let sub: string | null = null;

const foot = h('div', 'isl-foot');
const panel = h('div', 'isl-panel');
/** 部門の画面の上の共通の帯：部門のアイコンと名前・理解度・次の節目（準備中）・担当（準備中）・「この部門のパネルを見る」 */
const deptBand = h('div', 'isl-dband');
const subRow = h('div', 'isl-subs');
const cards = h('div', 'isl-cards');
/** 段 ST1：経営企画を開いたときの、目標の道で自動で取ったパネルの一覧（見たら消す） */
const goalStrip = h('div', 'isl-goalgot');
goalStrip.hidden = true;
let goalShown = false;
panel.append(deptBand, goalStrip, subRow, cards);
const tabbar = h('nav', 'isl-tabbar');
/** 共通基盤の通知（アチーブメントなど）は画面の下。下の帯が画面の下に横に並ぶとき（せまい画面）は、その上に出す */
function placeToast() {
  const r = tabbar.getBoundingClientRect();
  const along = r.width > innerWidth / 2 && r.top > innerHeight / 2;
  toastPlace(along ? innerHeight - r.top + 8 : 16);
}
// 本体はページの load のあとに読まれるので、帯が画面に入って大きさが決まったとき（と画面の大きさが変わったとき）に合わせる
addEventListener('resize', () => requestAnimationFrame(placeToast));
if (typeof ResizeObserver === 'function') new ResizeObserver(() => placeToast()).observe(tabbar);
let tabBtns = {} as Partial<Record<Menu, HTMLButtonElement>>;
/** グループの引き出し（部門が 7 つ以上のとき。いまは器だけ） */
let drawer: DeptGroup | null = null;
/** 段 UI5b：グループの帯の説明のあと、光らせるグループ（人事の入っている「管理」）。押すか 60 秒で消える */
let footGuide: DeptGroup | null = null;
let footGuideAt = 0;
const drawerEl = h('div', 'isl-drawer');
drawerEl.hidden = true;
let tabKey = '';
/** 下の帯のタブを、開いている部門で作り直す（開く部門が変わったときだけ） */
function buildTabs() {
  const ids = menuDepts(s);
  const key = ids.join(',');
  if (key === tabKey) return;
  tabKey = key;
  tabBtns = {};
  const lay = menuLayout(ids);
  const tab = (m: Menu) => {
    const d = DEPT[m];
    const b = h('button', `isl-tab ${m === lay.center ? 'is-center' : ''}`);
    b.type = 'button';
    b.dataset.dept = m;
    b.append(h('i', '', d.icon), h('span', 'is-full', d.name), h('span', 'is-short', d.short));
    // 段 UX1（B-7）：部門名だけでは中身が分からない（経営企画＝スキルツリー、R&D＝研究ノート）。
    // title にサブタブ名の並び、PC の右の帯は部門名の下に主なサブタブ名（tabHint）
    const subs = subDefs(m, ids);
    if (subs.length) {
      b.title = t(`${d.name}：${subs.map((x) => x.name).join('・')}`, `${d.name}: ${subs.map((x) => x.name).join(' · ')}`);
      b.append(h('small', 'isl-tab-sub', tabHint(subs.map((x) => x.short))));
    }
    b.addEventListener('click', () => pickMenu(m));
    tabBtns[m] = b;
    return b;
  };
  const leftG = h('div', 'isl-tabgroup');
  const rightG = h('div', 'isl-tabgroup');
  const center = lay.center ? tab(lay.center) : h('span');
  if (lay.kind === 'flat') {
    leftG.append(...lay.left.map(tab));
    rightG.append(...lay.right.map(tab));
  } else {
    // グループのボタン（押すと、そのグループの部門の引き出し）
    lay.groups.forEach((g, k) => {
      const b = h('button', 'isl-tab is-group');
      b.type = 'button';
      b.dataset.group = g.id;
      b.append(h('i', '', g.icon), h('span', 'is-full', g.name), h('span', 'is-short', g.name));
      b.addEventListener('click', () => {
        drawer = drawer === g.id ? null : g.id;
        // 段 UI5b：光らせていたグループを押した：引き出しの人事を光らせる（人事を押すまで）
        if (footGuide === g.id && drawer) footGuideAt = -1;
        drawerEl.replaceChildren(...g.depts.map((m) => tab(m)));
        drawerEl.hidden = !drawer;
        renderFoot();
      });
      for (const m of g.depts) tab(m);
      (k < Math.ceil(lay.groups.length / 2) ? leftG : rightG).append(b);
    });
  }
  tabbar.replaceChildren(leftG, center, rightG);
}
foot.append(drawerEl, panel, tabbar);

/** サブタブがまだ使えない（工房が無い・関所を開いていない） */
const needsOff = (x: Sub) =>
  (x.needs === 'workshop' && !myWorkshop(s)) || (x.needs === 'land' && !s.land) || (x.needs === 'hire' && (!s.skills.includes('hire') || hireUnlocking)) || (x.needs === 'tree' && !myWorkshop(s) && !s.land) || (x.needs === 'museum' && !museumOpen(s)) || (x.needs === 'budget' && !budgetOpen(s));
const needWs = () => {
  toast(t('まずは工房を建てましょう', 'Build the workshop first'));
};

/** 人材登用のアンロックの演出中 */
let hireUnlocking = false;
function unlockHire() {
  hireUnlocking = true;
  renderAll();
  sfx.play('levelup');
  setTimeout(() => sfx.play('clear'), 450);
  setTimeout(() => {
    hireUnlocking = false;
    s.flags.hireUnlocked = true;
    save();
    renderAll();
    if (tutStep()?.id === 'hire')
      talk(
        HIRE_LINES().map((text) => ({ text })),
        t('人材登用を開く', 'Open recruiting'),
        () => goSub('hr', 'hire'),
      );
    else toast(t('人材登用が使えるようになりました！', 'Recruiting is now available!'));
  }, 1700);
}

/** 下の帯のタブ：押すと 1 つ目のサブタブの画面まで開く。もう一度押すと閉じる */
function pickMenu(m: Menu) {
  if (s.digRun) return busyDig();
  if (m === 'hr') footGuide = null;
  const ws = !!myWorkshop(s);
  if (menuLocked(m)) return lockedNote();
  // 工房がまだ：物流は開けない。人事はほかのセクタに来たばかりなら開ける（会社ぜんたいのスキルは経営企画 → スキルツリー）
  if (!ws && (m === 'logistics' || (m === 'hr' && !s.land))) return needWs();
  closePop();
  if (menu === m) return closeMenu();
  if (placing && !placing.move) placing = null;
  menu = m;
  sub = null;
  // 人材の募集を開放して、はじめて人事を開いた：人材登用のロックが外れる演出
  if (m === 'hr' && s.skills.includes('hire') && !s.flags.hireUnlocked) {
    closeSheet();
    unlockHire();
    return;
  }
  drawer = null;
  // 段 UI6：部長との会話で動かす部門（いまは人事）。部長がいれば部長、置けるのにいなければマインちゃん。チュートリアルのあいだは変えない
  if (!tutStep() && talkMode(s, m)) {
    closeSheet();
    sub = null;
    sfx.play('tap');
    openHeadTalk(ctx, m, { detail: (key) => goSub(m, key) });
    renderAll();
    return;
  }
  // チュートリアル中は、いま開いてほしい小メニューから開く
  const ts = tutStep();
  const [hm, hk] = (ts ? hlOf(ts, s) : '').split(':');
  const target = hm === m && hk ? subsOf(m).find((x) => x.key === hk) : undefined;
  // 自分で押してもらう段：サブタブを出すだけ（光っているサブタブを押してもらう）
  if (ts?.lesson && target) {
    closeSheet();
    sfx.play('tap');
    renderAll();
    return;
  }
  const first = target ?? subsOf(m).find((x) => !needsOff(x) && !subLocked(m, x.key)) ?? subsOf(m)[0];
  // 全画面の札（スキルツリー）は最初に開かない：サブタブの行（建築・ランド・決算書・受け箱）を覆って、ほかへ行けなくなる（束 Q：R1-05）。
  // チュートリアルのあいだは今までどおり（「スキルツリーを開く」の段は、経営企画を押すとスキルツリーが開く）
  if (!ts && !opensFirst(first.key)) {
    closeSheet();
    sfx.play('tap');
    renderAll();
    return;
  }
  openSub(first);
}

/** サブタブ：画面を切り替える（下の帯は出したまま）。part：まとめた画面のその部分から */
function openSub(x: Sub, part: ScreenId | null = null) {
  if (menu && subLocked(menu, x.key)) return lockedNote();
  if (x.needs === 'workshop' && !myWorkshop(s)) return needWs();
  if (x.needs === 'land' && !s.land) return toast(t('ランドのふちの関所を開くと使えます', 'Open the gate at the edge of the land first'));
  if (x.needs === 'tree' && !myWorkshop(s) && !s.land) return needWs();
  if (x.needs === 'budget' && !budgetOpen(s)) return toast(budgetWaitText(s) ?? t('Rare の町に出店すると開きます', 'Opens once you open in a Rare town'));
  if (x.needs === 'museum' && !museumOpen(s)) return toast(t('遺物の展示館を建てると開けます', 'Build the relic museum first'));
  if (x.needs === 'hire' && !s.skills.includes('hire')) {
    sfx.play('error');
    return toast(t('研究「人材の募集」で使えます', 'Research Recruiting in the skill tree first'));
  }
  if (hireUnlocking) return;
  sub = x.key;
  if (x.key !== 'build' && placing && !placing.move) placing = null;
  closeSheet();
  openDef(x.def, part);
  renderAll();
}

function closeMenu() {
  menu = null;
  sub = null;
  if (placing && !placing.move) placing = null;
  closeSheet();
  renderAll();
}

function renderFoot() {
  buildTabs();
  const tb = (m: Menu) => tabBtns[m];
  for (const m of Object.keys(tabBtns) as Menu[]) tb(m)!.classList.toggle('is-on', menu === m);
  const ws = !!myWorkshop(s);
  tb('hr')?.classList.toggle('is-off', !ws);
  tb('logistics')?.classList.toggle('is-off', !ws);
  const ready = MISSIONS.some((m) => s.missions[m.id] === 'done');
  tb('marketing')?.classList.toggle('has-dot', ready);
  // 段 ST1：目標の道で自動で取ったパネルの数（経営企画のタブ。開くと一覧を見せて消す）
  const gotN = s.flags.goalGot?.length ?? 0;
  const st = tb('strategy');
  if (st) {
    st.classList.toggle('has-num', gotN > 0 && menu !== 'strategy');
    if (gotN > 0) st.dataset.num = String(Math.min(99, gotN));
    else delete st.dataset.num;
  }
  // 段 UI3：スキルツリーもほかのサブタブと同じ（サブタブを隠さない）
  panel.hidden = !menu || !!placing?.move;
  // グループの引き出し：開いているあいだはサブタブの代わりに出す（下に積むのは 2 段まで：引き出しかサブタブ ＋ タブ）
  drawerEl.hidden = !drawer;
  root.classList.toggle('has-drawer', !!drawer);
  // チュートリアル：次に押すところを光らせる
  const tk = tutOf(s);
  const step = tk < TUT_DONE ? TUT[tk] : undefined;
  // 発掘との出会いの最後：経営企画のタブを光らせる（スキルツリーで研究パネルを開いてもらう）
  const [hm, hk] = (step && !introPending() ? hlOf(step, s) : !step && s.flags.digMeet === 'skill' && !root.querySelector('.isl-modal') ? 'strategy' : '').split(':');
  for (const m of Object.keys(tabBtns) as Menu[]) {
    tb(m)!.classList.toggle('is-guide', !placing && hm === m && (menu !== m || (!hk && !sheetOpen())));
    tb(m)!.classList.toggle('is-lock', menuLocked(m));
  }
  for (const g of tabbar.querySelectorAll<HTMLElement>('.isl-tab.is-group')) g.classList.toggle('is-on', drawer === g.dataset.group);
  // 段 UI5b：グループの帯の説明のあと：「管理」を光らせ、開いたら中の「人事」を光らせる（人事を押す・60 秒で消える）
  if ((footGuide && footGuideAt >= 0 && performance.now() - footGuideAt > 60000) || menu === 'hr') footGuide = null;
  for (const g of tabbar.querySelectorAll<HTMLElement>('.isl-tab.is-group')) g.classList.toggle('is-guide', !!footGuide && footGuide === g.dataset.group && drawer !== footGuide && !step);
  if (footGuide && drawer === footGuide && !step) tabBtns.hr?.classList.add('is-guide');
  speedBtns[2].classList.toggle('is-guide', hm === 'speed' && speed !== 4);
  // 段 UX1（A-4）：「⏩ で待つ」段は、速さの箱ごと光らせる（薄くした ▶⏩ と見分ける）
  speedBox.classList.toggle('is-guide', hm === 'speed' && !tour);
  if (!menu) {
    placeBand();
    return;
  }
  renderBand(menu);
  // 段 ST1：経営企画を開いたら、目標の道で自動で取ったパネルの一覧を短く（✕ か、ほかの部門を開くと消える）
  goalStrip.hidden = !(menu === 'strategy' && s.flags.goalGot?.length);
  if (!goalStrip.hidden) {
    const ids = s.flags.goalGot ?? [];
    const x = h('button', 'isl-goalgot-x', '✕');
    x.type = 'button';
    x.title = t('閉じる', 'Close');
    x.addEventListener('click', () => {
      goalSeen(s);
      renderFoot();
    });
    const list = h('span', 'isl-goalgot-list');
    for (const id of ids) {
      const b = h('button', 'isl-goalgot-item', SKILL[id]?.name ?? id);
      b.type = 'button';
      b.addEventListener('click', () => {
        if (tutStep()) return lockedNote();
        goalSeen(s);
        sub = 'tree';
        closeSheet();
        openSkills(ctx, id);
        renderAll();
      });
      list.append(b);
    }
    goalStrip.replaceChildren(h('b', '', t(`🎯 自動で取った ${ids.length}`, `🎯 Auto-unlocked ${ids.length}`)), list, x);
  } else if (menu !== 'strategy' && s.flags.goalGot?.length && goalShown) goalSeen(s);
  goalShown = !goalStrip.hidden;
  subRow.replaceChildren(
    ...subsOf(menu).map((x) => {
      const b = h('button', `isl-sub ${sub === x.key ? 'is-on' : ''} ${needsOff(x) ? 'is-off' : ''} ${hm === menu && hk === x.key && sub !== x.key ? 'is-guide' : ''} ${subLocked(menu as Menu, x.key) ? 'is-lock' : ''}`);
      b.type = 'button';
      b.append(h('b', 'is-full', x.name), h('b', 'is-short', x.short), h('b', 'is-tiny', subTiny(menu as Menu, x.key, x.short)), h('small', '', x.note));
      if (x.key === 'missions' && ready) b.classList.add('has-dot');
      // 人材登用：「人材の募集」を開放するまでは 🔒。開放したあと、はじめて人事を開いたときにロックが外れる演出
      if (x.needs === 'hire') {
        if (!s.skills.includes('hire')) b.append(h('span', 'isl-sub-lock', '🔒'));
        else if (hireUnlocking) {
          b.classList.add('is-unlocking');
          b.append(h('span', 'isl-sub-lock is-open', '🔓'));
          for (let k = 0; k < 8; k++) {
            const sp = h('i', 'isl-spark');
            sp.style.setProperty('--a', `${k * 45}deg`);
            sp.style.animationDelay = `${0.35 + (k % 2) * 0.12}s`;
            b.append(sp);
          }
        }
      }
      b.addEventListener('click', () => openSub(x));
      return b;
    }),
  );
  cards.hidden = true;
  subRow.hidden = !!placing || !!drawer;
  deptBand.hidden = !!placing;
  placeBand();
}

sheetHooks.opened = () => placeBand();
/**
 * 部門の帯（理解度・担当・パネル）の置き場所（段 UI3）：PC（右の帯）は帯の中、スマホは開いている画面の見出しの下の 1 行（下に段として積まない）。
 * 画面が開いていなければ出さない
 */
function placeBand() {
  // （右の帯かどうかは layout() が付ける is-rail で見る：RAIL はこのファイルの後ろで作る）
  if (root.classList.contains('is-rail')) {
    if (deptBand.parentElement !== panel) panel.prepend(deptBand);
    return;
  }
  const head = root.querySelector('.isl-sheet .isl-sheet-head');
  if (head && menu) {
    if (head.nextElementSibling !== deptBand) head.after(deptBand);
  } else if (deptBand.parentElement) deptBand.remove();
}

/** 部門の画面の上の帯（どの部門も同じ形）。担当（チームリーダー・事業部長。段 D）を押すと任命の画面。奥義は準備中 */
let bandKey = '';
function renderBand(m: Menu) {
  const d = DEPT[m];
  const lv = deptLevel(s, m);
  const nx = nextMark(lv);
  const bt = bandText(s, m);
  const key = `${m}:${lv}:${isEn}:${bt.long}`;
  if (key === bandKey) return;
  bandKey = key;
  deptBand.style.setProperty('--br', d.color);
  deptBand.dataset.dept = m;
  const go = h('button', 'isl-dband-go');
  go.type = 'button';
  go.addEventListener('click', () => {
    if (tutStep()) return lockedNote();
    menu = 'strategy';
    sub = 'tree';
    closeSheet();
    openSkills(ctx, m);
    renderAll();
  });
  // スマホは 1 行に収める（短い言い方）
  const two = (long: string, short: string) => [h('span', 'is-long', long), h('span', 'is-short', short)];
  go.replaceChildren(...two(t('この部門のパネルを見る', 'See this department’s panels'), t('パネル ›', 'Panels ›')));
  const next = h('small', 'isl-dband-next');
  // 奥義（15・25・40）は後の段（準備中）。チームリーダー（3）・事業部長（8）は置ける
  const soon = nx && nx.k >= 2;
  next.append(...(nx ? two(t(`次の節目：${nx.name}まで あと ${nx.left}${soon ? '（準備中）' : ''}`, `Next: ${nx.name} in ${nx.left}${soon ? ' (coming soon)' : ''}`), t(`次：${nx.name} あと ${nx.left}`, `Next: ${nx.name} in ${nx.left}`)) : two(t('節目はすべて到達（奥義は準備中）', 'All milestones reached (mastery coming soon)'), t('節目はすべて到達', 'All milestones reached'))));
  // 担当：押すと任命の画面（チュートリアル中は押せない）
  const lead = h('button', `isl-dband-lead ${bt.on ? 'is-on' : ''}`);
  lead.type = 'button';
  lead.append(...two(bt.long, bt.short));
  lead.addEventListener('click', () => {
    if (tutStep()) return lockedNote();
    closeSheet();
    openDeleg(ctx, m);
    renderAll();
  });
  deptBand.replaceChildren(
    (() => {
      const nm = h('span', 'isl-dband-name');
      nm.append(...two(`${d.icon} ${d.name}`, `${d.icon} ${d.short}`));
      return nm;
    })(),
    (() => {
      // 束 Q（R4-16）：英語の短い言い方（「Understanding 12」で「Panels ›」が画面の外へ押し出されていた）
      const e = h('span', 'isl-dband-lv');
      e.append(...two(t(`理解度 ${lv}`, `Understanding ${lv}`), t(`理解度 ${lv}`, `Lv ${lv}`)));
      return e;
    })(),
    next,
    lead,
    go,
  );
}

// ---------------------------------------------------------------- 建てる

const ERR: Record<PlaceErr, string> = {
  ground: t('空き地にだけ建てられます', 'Build on empty lots only'),
  waste: t('荒れ地は許可を得て掘りきると建てられます', 'Wastelands become buildable once you dig them out with a permit'),
  taken: t('ほかの建物があります', 'Something is already there'),
  road: t('道路に面した場所にだけ建てられます', 'Must face a road (entrance toward the road)'),
  money: t('資金が足りません', 'Not enough funds'),
  locked: t('まだ建てられません', 'Not available yet'),
  soon: t('準備中です（スキルツリーで解放予定）', 'Coming soon (unlocked by skills)'),
  limit: t('工房は 1 つまでです', 'Only one workshop for now'),
  revive: t('展示館は掘りきった荒れ地にだけ建てられます', 'The relic museum can only go on revived land (a dug-out wasteland)'),
};
/** 建てられない理由（建物ごと：展示館は会社で 1 つ） */
/** 束 Q（所見 W5Q1-08）：工房がまだ無いので建てられない（都に着いてすぐ旗艦店を置こうとしたとき、理由の無い「まだ建てられません」だった） */
const needsWorkshop = (id: string) => id !== 'workshop' && id !== 'museum' && !s.buildings.some((x) => x.owner === 'me' && x.id === 'workshop');
const NO_WORKSHOP = () => t('先に工房（本店）を建てましょう', 'Build the workshop (HQ) first');
const errOf = (id: string, e: PlaceErr) => (e === 'locked' && needsWorkshop(id) ? NO_WORKSHOP() : id === 'museum' && e === 'limit' ? t('遺物の展示館は会社で 1 つまでです', 'Only one relic museum per company') : id === 'museum' && e === 'locked' ? t('展示館は荒れ地を掘りきると建てられます', 'The relic museum unlocks once you have revived land (a dug-out wasteland)') : ERR[e]);

function lockNote(id: string): string {
  const b = P1B[id];
  if (b.soon) return t('準備中', 'Coming soon');
  if (b.kind === 'workshop') return s.buildings.some((x) => x.owner === 'me' && x.id === 'workshop') ? t('建設済み', 'Built') : t('無料', 'Free');
  if (b.kind === 'shop' && !s.buildings.some((x) => x.owner === 'me' && x.id === 'workshop')) return t('工房のあと', 'After the workshop');
  if (b.kind === 'museum') return s.museum?.at ? t('建設済み（会社で 1 つ）', 'Built (one per company)') : t('復興した土地が要る', 'Needs revived land');
  if (b.requires && !s.skills.includes(b.requires)) return t('スキルで解放', 'Unlock by skill');
  return money(b.cost);
}

/** 「ここに建てる」で選んだマス */
let buildAt: [number, number] | null = null;

/** 建築の一覧で開いているカテゴリ */
let buildCat: string | null = null;

/** 建物の種類のひとこと */
function kindNote(b: (typeof P1_BUILDINGS)[number]): string {
  switch (b.kind) {
    case 'workshop':
      return t('作業台でエクステを作る', 'Craft Extensions at benches');
    case 'shop':
      return t(`お店・棚 ${b.shelves ?? 1}`, `Shop · ${b.shelves ?? 1} shelf`);
    case 'warehouse':
      return t(`置き場所 +${STORE.warehouse}`, `Storage +${STORE.warehouse}`);
    case 'depot':
      return t(`遠いお店への便が速くなる・置き場所 +${STORE.depot}`, `Faster runs to far shops · storage +${STORE.depot}`);
    case 'museum':
      return t('遺物を飾ると、毎月お客さんが来る（復興した土地にだけ・会社で 1 つ）', 'Display relics for monthly visitors (revived land only · one per company)');
    default:
      return '';
  }
}

/** 「？」のパネルのヒント（スキルで解放・準備中） */
function secretHint(id: string): string {
  const b = P1B[id];
  if (b.soon) return t('これから解放', 'Coming later');
  if (b.requires) return t(`スキル「${SKILL[b.requires]?.name ?? b.requires}」で解放`, `Unlock with ${SKILL[b.requires]?.name ?? b.requires}`);
  return t('まだ建てられない', 'Not yet');
}

/**
 * 建築の一覧（ほかの画面と同じ大きな画面）。上にカテゴリのタブ、下に建物のカード。
 * 資金だけが足りない建物は灰色で値段を赤く、スキルなどの条件を満たさない建物は「？」で外観を見せない。
 */
function openBuildSheet() {
  openSheet(ctx, t('建築', 'Build'), (body) => {
    const tk = tutOf(s);
    const guideId = tk < TUT_DONE ? TUT[tk]?.card : undefined;
    if (guideId) buildCat = BUILD_CATS.find((c) => c.ids.includes(guideId))?.id ?? buildCat;
    buildCat ??= buildCatOpen(s, 'shop') ? 'shop' : 'base';
    mineTip(ctx, 'build', body);
    /** 建物の札を押した：建てられなければ音とお知らせ。建てられれば置くモードへ（チュートリアルは建ててもらう場所へ寄る） */
    const pickCard = (id: string) => {
      const e = canBuild(s, id);
      if (e) {
        sfx.play('error');
        toast(errOf(id, e));
        return;
      }
      closeSheet();
      selected = null;
      const sp = guideId === id ? tutSpot(s, id) : null;
      const at = sp ? ([sp[0], sp[1]] as [number, number]) : (buildAt ?? undefined);
      buildAt = null;
      startPlacing(id, { at, dir: sp?.[2] });
      // チュートリアル：建ててもらう場所を大きく
      if (sp) tween = { x0: cam.x, y0: cam.y, x1: (sp[0] - sp[1]) * 100, y1: (sp[0] + sp[1]) * 55, t0: performance.now(), z0: cam.zoom, z1: snapZoom(innerWidth < 600 ? 0.6 : 0.85, DPR), dur: 700 };
    };
    // 段 UIX4r：管制卓の札で組む（中身・押した先・チュートリアルの目印は同じ）
    if (uxr.build) {
      const seen = (s.flags.buildCats ??= ['base']);
      const fresh: string[] = [];
      const cats = BUILD_CATS.filter((c) => !(c.id === 'relic' && !revivedSites(s).length && !s.museum?.at)).map((c) => {
        const open = buildCatOpen(s, c.id);
        const isNew = open && !seen.includes(c.id);
        if (isNew) fresh.push(c.id);
        return {
          id: c.id,
          icon: c.icon,
          name: c.name,
          known: c.ids.filter((id) => buildKnown(s, id)).length,
          total: c.ids.length,
          open,
          isNew,
          on: buildCat === c.id,
          pick: () => {
            buildCat = c.id;
            sfx.play('tap');
            refreshSheet();
          },
        };
      });
      if (fresh.length) {
        seen.push(...fresh);
        save();
        sfx.play('levelup');
        for (const id of fresh) toast(t(`「${BUILD_CATS.find((c) => c.id === id)?.name}」が建てられます！`, `New buildings available: ${BUILD_CATS.find((c) => c.id === id)?.name}!`));
      }
      const cat = BUILD_CATS.find((c) => c.id === buildCat)!;
      const cards = cat.ids
        .filter((id) => P1B[id])
        .map((id) => {
          const b = P1B[id]!;
          const err = canBuild(s, id);
          if (!buildKnown(s, id))
            return { id, secret: true, hint: secretHint(id), name: '???', img: null, cost: '', costN: 0, err, note: '', spec: '', guide: false, pick: () => (sfx.play('error'), toast(secretHint(id))) };
          const im = image(`b/${artId(id)}/rd.png`).cloneNode() as HTMLImageElement;
          im.alt = '';
          const cost = err === 'limit' ? t('建設済み', 'Built') : err === 'locked' ? lockNote(id) : b.cost ? money(b.cost) : t('無料', 'Free');
          return { id, secret: false, hint: '', name: DEF[id].name, img: im, cost, costN: b.cost, err, note: kindNote(b) ?? '', spec: t(`工期 ${b.days} 日・維持費 ${money(b.upkeep)}/月`, `${b.days} days · upkeep ${money(b.upkeep)}/mo`), guide: guideId === id, pick: () => pickCard(id) };
        });
      uxr.build(body, {
        money: s.money,
        lotNote: buildAt ? t('選んだマスに建てます。建物を選んでください。', 'Choose a building for the selected lot.') : null,
        emptyNote: buildCatOpen(s, cat.id) ? null : t('このカテゴリの建物はまだ建てられません。スキルや会社の成長で、ひとつずつ解放されます。', 'Nothing here can be built yet. Skills and company growth unlock them one by one.'),
        cats,
        cards,
      });
      return;
    }
  });
}

const ignoreOf = () => placing?.move;
/**
 * 段 FACTORY1a：建て替えの置き方の候補（置くモードのあいだだけ）と、光らせるマス（候補の形が収まるマス全部）。
 * 建物・日が変わったら作り直す
 */
let upCache: { key: string; spots: UpSpot[]; glow: Set<number> } | null = null;
function upNow(): { spots: UpSpot[]; glow: Set<number> } | null {
  if (!placing?.up) return null;
  const key = `${placing.up}:${s.buildings.length}:${s.nextUid}:${s.day}:${s.sector}`;
  if (upCache?.key === key) return upCache;
  const spots = upSpots(s, placing.up);
  const glow = new Set<number>();
  const def = wsDef(placing.up);
  for (const p of spots) for (const [x, y] of cells(def, p.i, p.j, p.dir)) glow.add(y * s.n + x);
  upCache = { key, spots, glow };
  return upCache;
}
/** 置こうとしているマスで選べる向き（建て替えは候補の向き） */
function dirsAt(i: number, j: number): Dir[] {
  if (!placing) return [];
  if (placing.up) return (upNow()?.spots ?? []).filter((p) => p.i === i && p.j === j).map((p) => p.dir);
  return allowedDirs(s, placing.id, i, j, ignoreOf());
}
/** 置く建物の形（建て替えは新しい段の形・移転はその建物の段の形） */
function placeDef() {
  if (!placing) return DEF.workshop;
  if (placing.up) return wsDef(placing.up);
  const mv = placing.move != null ? s.buildings.find((b) => b.uid === placing!.move) : undefined;
  return mv ? defOf(mv) : DEF[placing.id];
}
/** 置こうとしているマスで、入口を道路に向けられる向きにそろえる */
function fitDir() {
  if (!placing) return;
  const ok = dirsAt(placing.i, placing.j);
  if (ok.length && !ok.includes(placing.dir)) placing.dir = ok[0];
}
/** 段 FACTORY1a：工房の吹き出し・工房の画面の「町工場にする」「大工場にする」：置き方を選ぶモードへ（その場で広がれる置き方から） */
function startRebuild() {
  const c = upCheck(s);
  const ws = wsAny(s);
  if (!ws || !c.lv || c.err) {
    sfx.play('error');
    return;
  }
  const sp = upSpots(s, c.lv)[0];
  closeSheet();
  startPlacing('workshop', { move: ws.uid, up: c.lv, at: [sp.i, sp.j], dir: sp.dir });
}
/** 束 Q（W2A）：地図の光る空き地（押すと建つ。建築の一覧を開かない）。置くモード・会話のあいだは出さない */
function mapSpotNow(): [number, number, Dir] | null {
  if (placing) return null;
  const st = tutStep();
  if (introPending() || root.querySelector('.isl-talk')) return null;
  if (st?.spot) return tutSpot(s, st.spot);
  // 束 Q（W5F・所見 W5Q2-05）：手引きのあとも、最初の工房（都など）は同じ光る空き地。押すと、そのマスから置くモード
  const nx = nextNow();
  return setupSpot(s, nx?.go?.k === 'move' ? nx.go.move.id : null);
}
/** 光る空き地を押した：その場で建てる（工房は待たずに建つ・2 秒の演出。お店は工事を ⏩ で進める）。押した所が違えば false */
function quickBuild(i: number, j: number): boolean {
  const sp = mapSpotNow();
  const tid = tutStep()?.spot;
  const id = tid ?? 'workshop';
  if (!sp) return false;
  if (!cells(DEF[id], sp[0], sp[1], sp[2]).some(([x, y]) => Math.abs(x - i) <= 1 && Math.abs(y - j) <= 1)) return false;
  // 手引きのあとの光る空き地（W5F）：その場で建てずに、そのマスから置くモード（費用と工事の日数は確かめてから）
  if (!tid) return (startPlacing(id, { at: [sp[0], sp[1]], dir: sp[2] }), true);
  const r = build(s, id, sp[0], sp[1], sp[2]);
  if (typeof r === 'string') {
    toast(errOf(id, r));
    return true;
  }
  if (P1B[id].kind === 'workshop') finishNow(s, r);
  buildHit(r.uid);
  ux.buzz?.(12);
  if (!P1B[id].cost) sfx.play('place');
  else setTimeout(() => sfx.play('place'), 120);
  setTimeout(() => sfx.play('win', 0.5), 700);
  tweenTo(r.i, r.j);
  save();
  renderAll();
  return true;
}
/** チュートリアルで建ててもらう場所（建築で光らせている建物を置くときだけ） */
function tutSpotNow(): [number, number, Dir] | null {
  if (!placing || placing.move != null) return null;
  const st = tutStep();
  return st?.card === placing.id ? tutSpot(s, placing.id) : null;
}
const placeErr = (): PlaceErr | 'spot' | null => {
  if (!placing) return null;
  if (placing.up) return canUpAt(s, placing.i, placing.j, placing.dir);
  const e = placing.move != null ? canMoveTo(s, placing.move, placing.i, placing.j, placing.dir) : canPlaceAt(s, placing.id, placing.i, placing.j, placing.dir);
  if (e) return e;
  const sp = tutSpotNow();
  return sp && (sp[0] !== placing.i || sp[1] !== placing.j) ? 'spot' : null;
};

// 置くときの画面：右上に「選択中」と戻る、建物のそばに理由・建てる・回す
const selBox = h('div', 'isl-selbox');
const ghostUi = h('div', 'isl-ghost-ui');
/** 段 UX1（B-3）：画面の下の固定バー（「建てる ○○ G」「やめる」を大きく。ズームに関係なく押せる） */
const placeBox = h('div', 'isl-place-bar');
placeBox.hidden = true;

/** 置けるマス（置くときだけ。地図のほかのマスは暗くする） */
let placeCache: { key: string; set: Set<number> } | null = null;
function placeable(): Set<number> | null {
  if (!placing) return null;
  if (placing.up) return upNow()?.glow ?? null;
  const key = `${placing.id}:${placing.move ?? ''}:${s.buildings.length}:${s.nextUid}`;
  if (placeCache?.key === key) return placeCache.set;
  const set = new Set<number>();
  for (let j = 0; j < s.n; j++) for (let i = 0; i < s.n; i++) if (allowedDirs(s, placing.id, i, j, placing.move).length) set.add(j * s.n + i);
  placeCache = { key, set };
  return set;
}

/** 画面の真ん中のマス */
const centerCell = () => pick(cam, W, H, W / 2, H / 2);

/**
 * 段 MAP1：置くモードの塗り。お店なら置けるマスすべての見込み客（暖色 5 段）、倉庫・工房・物流拠点なら工房からの日数（寒色 5 段）。
 * 置くモードに入ったとき（建物・マスの数が変わったとき）だけ計算する
 */
let heatCache: { key: string; heat: MapViz['heat'] } | null = null;
function placeHeat(): MapViz['heat'] {
  // 段 FACTORY1a：建て替えは置ける場所の光（P1Ghost.up）だけ
  if (!placing || placing.up) return null;
  const kind = P1B[placing.id]?.kind;
  const hk: 'shop' | 'days' | null = kind === 'shop' ? 'shop' : kind === 'warehouse' || kind === 'workshop' || kind === 'depot' ? 'days' : null;
  if (!hk) return null;
  const key = `${hk}:${placing.id}:${placing.move ?? ''}:${s.buildings.length}:${s.nextUid}:${s.skills.length}`;
  if (heatCache?.key === key) return heatCache.heat;
  const data: Heat = hk === 'shop' ? shopHeat(s, placing.id, placing.move) : daysHeat(s, placing.id, placing.move);
  heatCache = { key, heat: { kind: hk, data } };
  return heatCache.heat;
}

/** 置くモードを始める（at があればそのマスへ） */
function startPlacing(id: string, opts: { move?: number; at?: [number, number]; dir?: Dir; up?: 1 | 2 } = {}) {
  closePop();
  menu = null;
  sub = null;
  const [i, j] = opts.at ?? centerCell();
  placing = { id, dir: opts.dir ?? 'rd', i, j, move: opts.move, up: opts.up };
  fitDir();
  if (opts.at) tweenTo(i, j);
  sfx.play('move');
  renderAll();
  // 段 UX1（B-6）：置くモードの初回だけ、地図の動かし方を一言
  if (!s.flags.zoomTip) {
    s.flags.zoomTip = true;
    save();
    // スマホ（指で触る端末）では「ホイール」と言わない（所見 W5Q1-07 の 5）
    const touch = matchMedia('(pointer: coarse)').matches;
    toast(touch ? t('マスをタップで建物を動かせるよ', 'Tap a tile to move the building · pinch to zoom · drag to pan') : t('マスをクリックで建物を動かせるよ', 'Click a tile to move the building · wheel to zoom · drag to pan'));
  }
}

/** 置く建物を (i, j) へ。マスが変わったら音を鳴らす */
function setGhost(i: number, j: number) {
  if (!placing || (placing.i === i && placing.j === j)) return;
  // 段 UX1（B-1）：チュートリアルの建築中は、地図を動かしても光っている場所から動かさない
  if (tutSpotNow()) return;
  // 段 FACTORY1a：建て替えは、押したマスを含む候補の置き方へ寄せる（光っているマスならどこを押してもよい）
  if (placing.up && !dirsAt(i, j).length) {
    const def = wsDef(placing.up);
    const sp = upNow()?.spots.find((p) => cells(def, p.i, p.j, p.dir).some(([x, y]) => x === i && y === j));
    if (sp) {
      if (sp.i === placing.i && sp.j === placing.j) return;
      [i, j] = [sp.i, sp.j];
      placing.dir = sp.dir;
    }
  }
  placing.i = i;
  placing.j = j;
  fitDir();
  sfx.play('move');
  renderPlace();
}

/** マスを画面の真ん中へ動かす */
function tweenTo(i: number, j: number) {
  tween = { x0: cam.x, y0: cam.y, x1: (i - j) * 100, y1: (i + j) * 55, t0: performance.now() };
}

/** 置けない理由（短く。地図の建物のそばに出す） */
function reasonOf(err: PlaceErr | 'spot' | null): string {
  if (!err || !placing) return '';
  if (err === 'spot') return t('光っている場所に建ててみて！', 'Build on the glowing spot!');
  if (err === 'ground') {
    const onRoad = cells(placeDef(), placing.i, placing.j, placing.dir).some(([x, y]) => ground(s, x, y) === 'road');
    return onRoad ? t('道路には置けません', 'Not on a road') : t('ここには置けません', 'Can’t build here');
  }
  if (err === 'taken') return t('建物があります', 'Already built on');
  if (err === 'waste') return t('荒れ地は掘りきるまで建てられません', 'Not until the wasteland is dug out');
  if (err === 'revive') return t('復興した土地にだけ建てられます', 'Revived land only');
  if (err === 'road') return t('道路に面していません', 'Doesn’t face a road');
  if (err === 'money') return t('資金が足りません', 'Not enough funds');
  if (placing.up && err === 'locked') return t('光っている場所を選んでね', 'Pick a glowing spot');
  if (err === 'locked' && needsWorkshop(placing.id)) return NO_WORKSHOP();
  return ERR[err];
}
/** 段 FACTORY1a：建て替えの名前（「町工場（1×2）」など） */
const upLabel = (lv: 1 | 2) => t(`${FACTORY.name[lv]}（${FACTORY.shape[lv]}）`, `${FACTORY.name[lv]} (${FACTORY.shape[lv]})`);

function tryPlace() {
  if (!placing) return;
  const err = placeErr();
  if (err) {
    sfx.play('error');
    // 荒れ地：なぜ建てられないか、いつ建てられるかを一言で
    if (err === 'waste') toast(ERR.waste);
    return;
  }
  const name = DEF[placing.id].name;
  if (placing.up) {
    const lv = placing.up;
    const ws = wsAny(s);
    const from = ws ? bName(ws) : name;
    const e = startUp(s, placing.i, placing.j, placing.dir);
    if (e) toast(t('建て替えられません', 'Can’t rebuild'));
    else {
      toast(t(`${upLabel(lv)}へ建て替え中（${FACTORY.days[lv]} 日）`, `Rebuilding ${from} into a ${upLabel(lv)} (${FACTORY.days[lv]} days; it keeps working meanwhile)`));
      setTimeout(() => sfx.play('place'), 120);
      placing = null;
      save();
    }
  } else if (placing.move != null) {
    const e = relocate(s, placing.move, placing.i, placing.j, placing.dir);
    if (e) toast(ERR[e]);
    else {
      toast(t(`${name}の移転を始めました`, `Moving ${name}`));
      placing = null;
      save();
    }
  } else {
    const r = build(s, placing.id, placing.i, placing.j, placing.dir);
    if (typeof r === 'string') toast(errOf(placing.id, r));
    else {
      buildHit(r.uid);
      toast(t(`${name}の工事を開始（${P1B[placing.id].days} 日）`, `Started building: ${name} (${P1B[placing.id].days} days)`));
      // お金が減るときは資金の演出で同じ音が鳴る。無料（工房）のときだけここで鳴らす
      ux.buzz?.(12);
      if (!P1B[placing.id].cost) sfx.play('place');
      else setTimeout(() => sfx.play('place'), 120);
      placing = null;
      menu = null;
      sub = null;
      save();
    }
  }
  renderAll();
}
function renderPlace() {
  dirty = true;
  root.classList.toggle('is-placing', !!placing);
  canvas.classList.toggle('is-placing', !!placing);
  selBox.hidden = !placing;
  ghostUi.hidden = !placing;
  placeBox.hidden = !placing;
  if (!placing) return;
  const moving = placing.move != null;
  const name = DEF[placing.id].name;
  selBox.replaceChildren(
    h('div', 'isl-sel-name', placing.up ? t(`建て替え：${upLabel(placing.up)}`, `Rebuild: ${upLabel(placing.up)}`) : moving ? t(`移転：${name}`, `Moving: ${name}`) : t(`選択中：${name}`, `Selected: ${name}`)),
    btn(t('戻る', 'Back'), () => {
      const was = placing;
      placing = null;
      // 建築から来たときは建物の一覧へ戻る
      if (was && was.move == null) return openBuildTab();
      renderAll();
    }),
  );
  const err = placeErr();
  const dirs = dirsAt(placing.i, placing.j);
  const row = h('div', 'isl-row');
  if (err) {
    row.append(h('span', 'isl-reason', reasonOf(err)));
    // 段 UX1（B-4）：荒れ地の赤い札に「⛏ 掘れば使える → 発掘へ」（荒れ地の吹き出しへ。許可の申請・発掘はそこから）
    if (err === 'waste') row.append(btn(t('⛏ 掘れば使える → 発掘へ', '⛏ Dig it out to use it → Dig'), () => toWastePop(), 'isl-place-dig'));
  } else {
    row.append(btn(placeLabel(), tryPlace, 'is-on'));
  }
  if (dirs.length > 1)
    row.append(
      btn('↻', () => {
        if (!placing) return;
        const ok = dirsAt(placing.i, placing.j);
        if (ok.length) placing.dir = ok[(ok.indexOf(placing.dir) + 1) % ok.length];
        sfx.play('move', 0.7);
        renderPlace();
      }, 'isl-rot'),
    );
  ghostUi.classList.toggle('is-bad', !!err);
  ghostUi.replaceChildren(...siteCard(placing.id, placing.i, placing.j, placing.dir, placing.move), row);
  placeGhostUi();
  renderPlaceBar(err, dirs.length > 1);
}

/** 段 UX1（B-4）：置くのをやめて、ゴーストの下の荒れ地の吹き出しへ（許可の申請・発掘はそこから） */
function toWastePop() {
  if (!placing) return;
  const wc = cells(placeDef(), placing.i, placing.j, placing.dir).find(([x, y]) => wasteAt(s, x, y) >= 0) ?? [placing.i, placing.j];
  placing = null;
  openPop(wc[0], wc[1]);
  renderAll();
}

/**
 * 段 UX1（B-3・B-4）：画面の下の固定バー。「建てる ○○ G」「やめる」を大きく（ゴーストの真下の小さなボタンはズーム 0.5 だと影に紛れていた）。
 * 建てられないときは理由。荒れ地なら「⛏ 掘れば使える → 発掘へ」で荒れ地の吹き出し（許可の申請・発掘）へ
 */
function renderPlaceBar(err: PlaceErr | 'spot' | null, canRotate: boolean) {
  if (!placing) return;
  const moving = placing.move != null;
  const cost = placeCost();
  const head = h('div', 'isl-place-bar-head');
  // 段 FACTORY1a：建て替えは「その場で」か「移転して」かも出す（移転の費用は値段に含む）
  const here = placing.up ? upNow()?.spots.find((p) => p.i === placing!.i && p.j === placing!.j && p.dir === placing!.dir)?.here : undefined;
  const note = placing.up ? (here == null ? '' : here ? t('その場で広げる', 'Grow in place') : t('移転して建て替え（移転費込み）', 'Move and rebuild (move included)')) : '';
  // 束 R（R9a）：新しい画面では、置けない理由は置く建物の下の札だけ（下の帯は値段）
  head.append(h('b', '', placing.up ? upLabel(placing.up) : DEF[placing.id].name), h('small', 'isl-dim', err && !uxw.site ? reasonOf(err) : placing.up ? t(`費用 ${money(cost)}・${FACTORY.days[placing.up]} 日・${note}`, `Cost ${money(cost)} · ${FACTORY.days[placing.up]}d · ${note}`) : moving ? t(`移転費 ${money(cost)}`, `Move cost ${money(cost)}`) : cost ? t(`費用 ${money(cost)}`, `Cost ${money(cost)}`) : t('無料', 'Free')));
  // 段 MAP1：ヒートマップの数字（お店：見込み N 軒・被り N／倉庫など：工房から N 日）。色で見て、数字はここで確かめる
  // 束 R（R9a）：新しい画面では、下の帯は名前・値段・キーだけ（見込みは置く建物の下の札）
  const heat = uxw.site ? null : placeHeat();
  const hc = heat?.data.cells.get(placing.j * s.n + placing.i);
  if (heat?.kind === 'shop') {
    const v = hc ?? { ...shopHeatAt(s, placing.i, placing.j, placing.move), k: 0 };
    const sp = h('small', 'isl-place-heat');
    sp.append(h('b', '', t(`見込み ${Math.round(v.est)} 軒`, `Est. ${Math.round(v.est)} homes`)), h('span', v.overlap ? 'isl-warn' : 'isl-dim', t(`被り ${v.overlap}`, `Overlap ${v.overlap}`)));
    head.append(sp);
  } else if (heat?.kind === 'days' && hc) {
    const sp = h('small', 'isl-place-heat');
    sp.append(h('b', '', hc.est < 0.5 ? t('工房のすぐ近く', 'Right by the workshop') : t(`工房から ${hc.est.toFixed(1)} 日`, `${hc.est.toFixed(1)} d from workshop`)));
    head.append(sp);
  }
  const row = h('div', 'isl-row');
  if (!err) row.append(btn(placeLabel(), tryPlace, 'is-on is-big'));
  else if (err === 'waste') {
    row.append(btn(t('⛏ 掘れば使える → 発掘へ', '⛏ Dig it out to use it → Dig'), () => toWastePop(), 'is-on is-big isl-place-dig'));
  }
  if (canRotate)
    row.append(
      btn(t('↻ 回す', '↻ Rotate'), () => {
        if (!placing) return;
        const ok = dirsAt(placing.i, placing.j);
        if (ok.length) placing.dir = ok[(ok.indexOf(placing.dir) + 1) % ok.length];
        sfx.play('move', 0.7);
        renderPlace();
      }),
    );
  row.append(
    btn(t('やめる', 'Cancel'), () => {
      const was = placing;
      placing = null;
      if (was && was.move == null) return openBuildTab();
      renderAll();
    }),
  );
  placeBox.classList.toggle('is-bad', !!err);
  placeBox.replaceChildren(head, row);
}

/** 置くときの費用（建て替え・移転・建てる） */
function placeCost(): number {
  if (!placing) return 0;
  if (placing.up) return FACTORY.cost[placing.up];
  if (placing.move != null) return moveCost(s.buildings.find((b) => b.uid === placing!.move)!);
  return P1B[placing.id].cost;
}
/** 決めるボタンの言葉 */
function placeLabel(): string {
  if (!placing) return '';
  const cost = placeCost();
  if (placing.up) return t(`🏗 ここで建て替える ${money(cost)}`, `🏗 Rebuild here ${money(cost)}`);
  if (placing.move != null) return t(`ここへ移転 ${money(cost)}`, `Move here ${money(cost)}`);
  return cost ? t(`建てる ${money(cost)}`, `Build ${money(cost)}`) : t('建てる', 'Build');
}

/**
 * 出店の下見：お店なら、ここでの見込み（月に何個）・他社と自社のお店から取る数・近くの家・工房からの日数。
 * 物流拠点なら、お店ごとの片道の日数がどう縮むか。
 */
function siteCard(id: string, i: number, j: number, dir: Dir, move?: number): HTMLElement[] {
  const kind = P1B[id]?.kind;
  if (kind === 'shop') {
    // 移転の下見は、いまのお店を外して考える
    const self = move != null ? s.buildings.find((b) => b.uid === move) : null;
    const saved = self ? s.buildings.splice(s.buildings.indexOf(self), 1) : [];
    const info = siteInfo(s, id, i, j, dir);
    if (saved.length) s.buildings.push(...saved);
    if (!info) return [];
    const c = h('div', 'isl-site');
    // チュートリアル：お店の場所の選び方を一言
    const say = tutStep()?.tips?.place?.(s);
    if (say) {
      const p = h('p', 'isl-site-tip');
      p.append(rich(say));
      c.append(p);
    }
    const name = PRODUCT[info.key]?.name ?? info.key;
    // 束 R（R9a）：新しい画面では、見込みの数字 1 つと印 1 つ（くわしい行は「？」の窓。uix/screens/site.ts）
    if (uxw.site) {
      const nU0 = (v: number) => (v >= 10 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1));
      const rows: { label: string; value: string; tone: '' | 'good' | 'warn' | 'bad' }[] = [];
      if (info.fromMine >= unitsX(0.5)) rows.push({ label: t('自社の店と取り合い', 'Cannibalized'), value: t(`−${nU0(info.fromMine)} 個`, `−${nU0(info.fromMine)}`), tone: 'bad' });
      if (info.rivals) rows.push({ label: t('近くの競合', 'Rivals nearby'), value: t(`${info.rivals} 社`, `${info.rivals}`), tone: 'warn' });
      if (info.fromRivals >= unitsX(0.5)) rows.push({ label: t('他社から奪う', 'Taken from rivals'), value: t(`${nU0(info.fromRivals)} 個`, `${nU0(info.fromRivals)}`), tone: 'good' });
      if (s.area && surveyed(s) && info.share != null) rows.push({ label: t('商圏シェア（予測）', 'Trade-area share (forecast)'), value: `${Math.round(info.share * 1000) / 10}%`, tone: 'good' });
      rows.push({ label: t('近くの家', 'Homes nearby'), value: t(`${info.homes} 軒`, `${info.homes}`), tone: '' });
      rows.push({ label: t('工房から', 'From workshop'), value: info.days < 0.5 ? t('すぐ近く', 'Right nearby') : t(`片道 ${info.days.toFixed(1)} 日`, `${info.days.toFixed(1)} d one way`), tone: info.days > 2.5 ? 'warn' : '' });
      return uxw.site({ say: c.firstChild as HTMLElement | null, head: t(`${name}の見込み`, `${name} forecast`), value: t(`月 ${Math.round(info.units)} 個`, `${Math.round(info.units)}/mo`), rows });
    }
    const head = h('div', 'isl-site-head');
    head.append(h('small', '', t(`${name}の見込み`, `${name} forecast`)), h('b', '', t(`月 ${Math.round(info.units)} 個`, `${Math.round(info.units)}/mo`)));
    c.append(head);
    const rows = h('div', 'isl-site-rows');
    const row = (label: string, v: string, cls = '') => {
      const r = h('div', `isl-site-row ${cls}`);
      r.append(h('span', '', label), h('b', '', v));
      rows.append(r);
    };
    row(t('近くの家', 'Homes nearby'), t(`${info.homes} 軒`, `${info.homes}`));
    // 営業の立地調査（Rare の町）：この店の商圏の取り分の予測
    if (s.area && surveyed(s) && info.share != null) row(t('商圏シェア（予測）', 'Trade-area share (forecast)'), `${Math.round(info.share * 1000) / 10}%`, 'is-good');
    // 段 SALES1：個数は 20 倍（10 個以上は整数で）
    const nU = (v: number) => (v >= 10 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1));
    if (info.fromRivals >= unitsX(0.5)) row(t('他社から奪う', 'Taken from rivals'), t(`${nU(info.fromRivals)} 個`, `${nU(info.fromRivals)}`), 'is-good');
    if (info.rivals) row(t('近くの競合', 'Rivals nearby'), t(`${info.rivals} 社`, `${info.rivals}`), 'is-warn');
    if (info.fromMine >= unitsX(0.5)) row(t('自社の店と取り合い', 'Cannibalized'), t(`−${nU(info.fromMine)} 個`, `−${nU(info.fromMine)}`), 'is-bad');
    row(t('工房から', 'From workshop'), info.days < 0.5 ? t('すぐ近く', 'Right nearby') : t(`片道 ${info.days.toFixed(1)} 日`, `${info.days.toFixed(1)} d one way`), info.days > 2.5 ? 'is-warn' : '');
    c.append(rows);
    return [c];
  }
  if (kind === 'depot') {
    const list = depotInfo(s, i, j, dir);
    const c = h('div', 'isl-site');
    const head = h('div', 'isl-site-head');
    head.append(h('small', '', t('お店までの片道', 'One way to shops')));
    c.append(head);
    const rows = h('div', 'isl-site-rows');
    if (!list.length) rows.append(h('small', 'isl-dim', t('お店がまだありません', 'No shops yet')));
    for (const x of list) {
      const r = h('div', `isl-site-row ${x.after < x.before - 0.05 ? 'is-good' : ''}`);
      r.append(h('span', '', DEF[x.shop.id].name), h('b', '', x.after < x.before - 0.05 ? t(`${x.before.toFixed(1)} → ${x.after.toFixed(1)} 日`, `${x.before.toFixed(1)} → ${x.after.toFixed(1)} d`) : t(`${x.before.toFixed(1)} 日（変わらない）`, `${x.before.toFixed(1)} d (no change)`)));
      rows.append(r);
    }
    c.append(rows);
    // 段 TRADE1a：境界から 3 マス以内なら「境の拠点」（関税 −2 ポイント・隣町からの荷はここに届く）
    const border = borderAt(s, i, j, dir);
    if (border.length) {
      const b = h('div', 'isl-site-border');
      b.append(h('b', '', t('🛃 境の拠点', '🛃 Border hub')), h('span', '', t(`関税 −${Math.round(TRADE.border * 100)} ポイント・隣町（${border.map((x) => x.name).join('・')}）からの荷はここに届く`, `Duty −${Math.round(TRADE.border * 100)} pts; goods from ${border.map((x) => x.name).join(', ')} arrive here`)));
      // 段 TRADE1b：出店済みで工房のある隣町なら、その工房の商品を輸入できる（品の名前）
      const ready = feedReady(s).filter((x) => border.some((y) => y.id === x.id));
      const goods = [...new Set(ready.flatMap((x) => feedSkus(s, x.id)))];
      if (goods.length) {
        const f = h('div', 'isl-feed-site');
        f.append(h('b', '', t('📦 輸入', '📦 Imports')), h('span', '', t(`隣の工房の商品を輸入できる（${goods.map((x) => skuName(x)).join('・')}）`, `Can import the next town’s workshop goods (${goods.map((x) => skuName(x)).join(', ')})`)));
        const icons = h('span', 'isl-feed-site-icons');
        for (const x of goods.slice(0, 4)) icons.append(skuIcon(x, 24));
        f.append(icons);
        b.append(f);
      }
      c.append(b);
    }
    return [c];
  }
  return [];
}

/** 理由・建てるボタンを、置く建物の真下に */
function placeGhostUi() {
  if (!placing || ghostUi.hidden) return;
  const sx = ((placing.i - placing.j) * 100 - cam.x) * cam.zoom + W / 2;
  const sy = ((placing.i + placing.j) * 55 - cam.y) * cam.zoom + H / 2;
  ghostUi.style.left = `${Math.round(sx)}px`;
  ghostUi.style.top = `${Math.round(sy + 60 * cam.zoom + 8)}px`;
}

// ---------------------------------------------------------------- マスの吹き出し

const popEl = h('div', 'isl-pop');
const popHead = h('div', 'isl-pop-head');
const popTitle = h('h3');
const popBody = h('div', 'isl-pop-scroll');
const popTail = h('i', 'isl-pop-tail');
/** 段 MAP1：アクションのボタン（開く・移転・建てる など）は吹き出しの下部に固定・大きく（中身だけスクロール） */
const popActs = h('div', 'isl-pop-acts-fix');
popHead.append(popTitle, btn('✕', () => closePop()));
popEl.append(popTail, popHead, popBody, popActs);
/** 吹き出しの中身の高さ（置き場所を決めるために測る。renderPop のときだけ） */
let popNeed = 0;
popEl.hidden = true;
popEl.addEventListener('pointerdown', (e) => e.stopPropagation());

function openPop(i: number, j: number) {
  // 発掘作業のあいだは、地図の吹き出しを出さない（発掘に集中）
  if (s.digRun) return busyDig();
  closeDig();
  pop = [i, j];
  popSector = null;
  menu = null;
  sub = null;
  placing = null;
  const b = occupant(s, i, j);
  selected = b ? b.uid : null;
  // チュートリアル：地図のお店をタップした
  if (b && b.owner === 'me' && P1B[b.id]?.kind === 'shop') tutSeen.add('shopPop');
  // 段 UIX2m：カメラが建物へ寄る（今の tween で。閉じると戻る）。始まりは前のコマの時刻（進みが負にならないように）
  const to = uxm.popCam?.(b ? b.i : i, b ? b.j : j, b ? (DEF[b.id]?.size ?? 1) : 1);
  renderPop();
  if (to) tween = { x0: cam.x, y0: cam.y, z0: cam.zoom, t0: last, ...to };
  else centerOn(b ? b.i : i, b ? b.j : j);
}
function closePop() {
  if (!pop) return;
  pop = null;
  popSector = null;
  selected = null;
  popEl.hidden = true;
  dirty = true;
  const back = uxm.popClose?.();
  if (back) tween = { x0: cam.x, y0: cam.y, z0: cam.zoom, t0: last, ...back };
}
function renderPop() {
  if (!pop) return;
  // 撤去・移転で建物がなくなったら、いまのマスで作り直す
  if (selected != null && !s.buildings.some((b) => b.uid === selected)) selected = null;
  const y = popBody.scrollTop;
  const { title, body } = popSector ? sectorPop(popSector) : tileContent(ctx, pop[0], pop[1], {
    move: (uid) => {
      const b = s.buildings.find((x) => x.uid === uid);
      if (!b) return;
      startPlacing(b.id, { move: uid, at: [b.i, b.j], dir: b.dir });
    },
    buildHere: (i, j) => {
      closePop();
      buildAt = [i, j];
      openBuildTab();
    },
    close: () => closePop(),
    redraw: () => renderPop(),
    gate: () => payGate(),
    land: () => (closePop(), openLand(ctx)),
    dig: (k) => startDig(k),
    permit: (k) => askPermit(k),
    notes: () => (closePop(), openNotes(ctx)),
    present: () => startPresent(),
    museum: () => (closePop(), openMuseum(ctx)),
    // 段 H2：他社の店の「買収の打診」（Epic の町）
    ma: (rid) => {
      closePop();
      const d = startDeal(s, rid);
      if (typeof d !== 'string') toast(t(`🤝 買収を打診した（返事は数日後）`, `🤝 Acquisition approach sent (reply in a few days)`));
      save();
      openLegalScreen('ma', rid);
    },
  });
  popTitle.textContent = title;
  popBody.replaceChildren(body);
  // 段 MAP1：.isl-pop-acts を下部の固定の帯へ（順番はそのまま）
  popActs.replaceChildren(...body.querySelectorAll<HTMLElement>('.isl-pop-acts'));
  popActs.hidden = !popActs.childElementCount;
  popBody.scrollTop = y;
  popEl.hidden = false;
  // 段 UIX2m：吹き出しの器と置き場所を新しい画面が受け持つ
  if (uxm.pop?.(title)) return void (dirty = true);
  popEl.style.width = `${Math.min(400, popRight() - 16)}px`;
  popEl.style.maxHeight = 'none';
  popNeed = popEl.offsetHeight;
  placePop();
  dirty = true;
}
// 発掘作業のあいだに開けるのは研究ノートだけ（時間は流れたまま）
setOpenGuard((title) => {
  if (!s.digRun || title === t('研究ノート', 'Research notebook')) return true;
  busyDig();
  return false;
});
/** 発掘作業のあいだに、ほかの操作をしようとした */
function busyDig() {
  sfx.play('error');
  toast(t('発掘を終えてから使えます', 'Not while digging (press “Stop digging” to return)'));
}

/** 荒れ地 k のまんなか（マスの座標） */
function wasteMid(k: number): [number, number] | null {
  if (k === DUNGEON) k = s.dig?.dungeon?.site ?? -1;
  const sp = wasteSpots(s.sector ?? 'c1')[k];
  return sp ? [sp[0] + 0.5, sp[1] + 0.5] : null;
}
/** 荒れ地 k へカメラを寄せる */
function focusWaste(k: number) {
  const m = wasteMid(k);
  if (!m) return;
  tween = { x0: cam.x, y0: cam.y, x1: (m[0] - m[1]) * 100, y1: (m[0] + m[1]) * 55, t0: performance.now(), z0: cam.zoom, z1: snapZoom(innerWidth < 600 ? 0.75 : 1, DPR), dur: 800 };
}
/** 発掘許可を申請する（荒れ地の吹き出し）：許可が下りたら判子がポンと押される */
function askPermit(k: number) {
  const r = applyPermit(s, k);
  if (typeof r === 'string') {
    sfx.play('error');
    if (r === 'money') toast(t('申請料が足りません', 'Not enough funds for the fee'));
    return;
  }
  save();
  renderPop();
  sfx.play('check');
  const st = h('div', 'isl-stamp');
  st.append(h('b', '', t('許可', 'OK')), h('small', '', t('Lime 国', 'Lime')));
  popEl.append(st);
  setTimeout(() => st.remove(), 1500);
  setTimeout(() => sfx.play('win', 0.6), 380);
  toast(t(`${wasteName(s.sector ?? 'c1', k)}の発掘許可が下りた！`, `Dig permit granted for the ${wasteName(s.sector ?? 'c1', k)}!`));
  renderAll();
}

/**
 * 発掘作業を始める（荒れ地の吹き出しの「⛏ 発掘する（15 秒）」）。時間は止めない（止まっていたら 1 倍で流す。月末ポーズからなら次の月へ）。
 * 作業のあいだは月の締めがあっても月末ポーズと月次報告を出さず、作業のあとにまとめ報告（finishDig）
 */
/** 発掘を始める前の町の速さ（⏩ だったときだけ覚える。終えたら戻す） */
let digSpeedBack = 0;
function startDig(k: number) {
  const wasPause = !!s.monthPause;
  const r = startRun(s, k);
  if (typeof r === 'string') {
    sfx.play('error');
    if (r === 'no-permit') toast(t('この荒れ地はまだ発掘許可がありません', 'No dig permit for this wasteland yet'));
    else if (r === 'done') toast(t('この荒れ地は掘りきった', 'This wasteland is fully dug'));
    else if (r === 'no-site' && k === DUNGEON) toast(t('ダンジョンはまだ見つかっていません', 'No dungeon found in this sector yet'));
    else if (r === 'deep') toast(t('ここから下は「深い層の許可」が要ります', 'Deeper layers need the Deep-layer permit'));
    return;
  }
  // 束 Q（W2A・R3-17）：残り時間は最初の 1 打から減る
  r.wait = 1;
  const note = wasPause ? t('発掘を始めたので、次の月が始まったよ', 'Digging started the next month') : undefined;
  if (speed === 0) speed = 1;
  // 束 Q（所見 W5Q2-02）：発掘のあいだ、町の時間は 1 倍で流す（⏩ のままだと、15〜21 秒の作業のあいだに町が 50〜75 日進み、
  // 月の締めが 2〜3 回過ぎて、そのあいだの月は計画の手を 1 つも打てなかった）。作業を終えたら、もとの速さへ戻す
  if (speed > 1) {
    digSpeedBack = speed;
    speed = 1;
  }
  // 発掘との出会いの最初の 1 回は 1 倍で（はじめての 15 秒を落ち着いて）
  if (s.flags.digMeet === 'tap') {
    s.flags.digMeet = 'open';
    speed = 1;
  }
  save();
  closePop();
  closeSheet();
  menu = null;
  sub = null;
  placing = null;
  sfx.play('dig');
  // BGM：町の曲をフェードアウト → 発掘の曲（MCH の land）
  setBgm('bgmDig');
  openDigPanel(note);
}
/** 発掘画面（全画面）を開く。開いているあいだは町を描かない（ゲームの計算は進める）。閉じたら町の描画と BGM を戻す */
function openDigPanel(note?: string) {
  openDig(
    ctx,
    {
      end: () => finishDig(),
      closed: () => {
        // 束 Q（W2A）：下見の札を閉じた → 手引きの次の段へ（成果の札に会話をかぶせない）
        if (s.flags.digTry === 'run' && !s.digRun) {
          s.flags.digTry = 'done';
          save();
        }
        setBgm('bgmCraft');
        flushToasts();
        renderAll();
        // 町に戻ったら：復興（土 → 草地）・ダンジョンの入り口が見つかった演出
        setTimeout(() => townFxNow(), 380);
        // 月をまたいだ作業のまとめ報告を、まだ出していない（札の主のキー以外の出口）：町に戻ったところで出す
        setTimeout(() => {
          const due = digSummaryDue;
          if (due && !digOpen()) showDigSummary(due);
        }, 0);
      },
      hit: (hits) => digHit(hits),
      make: (key) => makeRelic(key),
      // 発掘との出会いの最初の 1 回は、時間切れの「発掘終了」を見せる
      noEnd: () => s.flags.digMeet === 'open' || s.flags.digTry === 'run',
      tryRun: () => s.flags.digTry === 'run' && !!s.digRun,
      meetFirst: () => s.flags.digMeet === 'open' && !!s.digRun,
      // 発掘終了の札の「次の強化のおすすめ」・作業の外の「🔒」：スキルツリーのそのパネルへ（出会いの途中は、出会いの流れを優先）
      skill: s.flags.digMeet === 'done' ? (id) => openSkills(ctx, id) : undefined,
      deepTip: () => {
        if (s.flags.digDeepTip) return false;
        s.flags.digDeepTip = true;
        save();
        return true;
      },
      // 初めてひびの隙間から何か見えた（1 回だけ。出会いの最初の作業では、壁の掘り方の一言を閉じたあとに）
      peekTip: () => {
        if (s.flags.digPeekTip) return false;
        s.flags.digPeekTip = true;
        save();
        return true;
      },
      // 再発掘で初めて RP が入った（1 回だけ。発掘 v2 の 7 段目）
      againTip: () => {
        if (s.flags.redigTalk) return false;
        s.flags.redigTalk = true;
        save();
        return true;
      },
    },
    note,
  );
  renderAll();
}
/** 発掘画面のあいだに来たお知らせを出す */
function flushToasts() {
  const xs = heldToasts;
  heldToasts = [];
  for (const [text, img] of xs) toast(text, img);
}
/** 打った：荒れ地を掘りきったら、作業を終える */
function digHit(hits: DigHit[]) {
  const all = hits.flatMap((x) => [x, ...(x.extra ?? [])]);
  if (!all.some((x) => x.done)) return;
  if (s.digRun?.site === DUNGEON) toast(t('ダンジョンの壁を掘りきった！', 'You dug out the whole dungeon wall!'));
  else if (all.some((x) => x.dungeon)) toast(t('掘りきった！ 底にダンジョンの入り口', 'This wasteland is fully dug! A dungeon entrance lies beneath…!'));
  else toast(t('掘りきった！ 町に戻ると復興するよ', 'This wasteland is fully dug! It will be revived back in town'));
  sfx.play('win');
  finishDig();
}

// ---------------------------------------------------------------- 復興・ダンジョンの入り口（町に戻ったあとの演出。docs/ISLAND_PHASE1.md「4. 復興・ダンジョン・展示館」）

/** 町に戻ったら出す演出（発掘作業で荒れ地を掘りきった） */
let townFx: { kind: 'revive' | 'dungeon'; site: number; homes: number }[] = [];
let townFxTries = 0;
/** 町に戻ったあと、会話・画面が閉じてから：カメラを荒れ地へ寄せて、土が草地に変わる（ダンジョンは入り口が現れる）→ トースト → マインちゃん（1 回目だけ） */
function townFxNow() {
  if (!townFx.length) return;
  if (!calm()) {
    // まとめ報告・会話のあと（待ちすぎたら、そのまま出す）
    if (townFxTries++ < 120) setTimeout(() => townFxNow(), 500);
    return;
  }
  townFxTries = 0;
  const fx0 = townFx.shift()!;
  focusWaste(fx0.site);
  anim.revive = { site: fx0.site, t0: performance.now() };
  wasteFx(fx0.kind, fx0.site);
  sfx.play(fx0.kind === 'dungeon' ? 'mining' : 'levelup');
  const name = wasteName(s.sector ?? 'c1', fx0.site);
  setTimeout(() => {
    if (fx0.kind === 'dungeon') toast(t(`⛏ ${name}の底にダンジョンの入り口！`, `⛏ A dungeon entrance beneath the ${name}!`));
    else toast(t(`🌱 ${name}が復興！ 家 +${fx0.homes}`, `🌱 The ${name} is revived! More residents (homes +${fx0.homes})`));
    sfx.play('win', 0.7);
  }, 1500);
  setTimeout(() => {
    if (anim.revive?.site === fx0.site) anim.revive = null;
    const next = () => {
      if (townFx.length) townFxNow();
      else museumTalkOnce();
    };
    if (fx0.kind === 'revive' && !s.flags.reviveTalk) {
      s.flags.reviveTalk = true;
      save();
      talk([{ text: REVIVE_LINE() }], t('わかった', 'Got it'), next);
    } else if (fx0.kind === 'dungeon' && !s.flags.dungeonTalk) {
      s.flags.dungeonTalk = true;
      save();
      talk([{ text: DUNGEON_LINE() }], t('わかった', 'Got it'), next);
    } else next();
    renderAll();
  }, 2900);
  renderAll();
}
/** 地図の上の点（ワールドの座標）に付いて動く効果（pixelfx。docs/ISLAND_FX.md）。縮小の全体表示・発掘のあいだは隠す */
function mapFx(id: FxId, wx: number, wy: number, o: Parameters<typeof playFx>[3] = {}) {
  return playFx(id, 0, 0, {
    layer: 'map',
    anchor: () => (digOpen() || overviewOn() ? null : { x: (wx - cam.x) * cam.zoom + W / 2, y: (wy - cam.y) * cam.zoom + H / 2 }),
    ...o,
  });
}
/**
 * 段 FX2：復興（土 → 草地）は芽が出て花が開く（healing-bloom。まんなかと左右に 3 つ）、ダンジョンの入り口は土ぼこりと岩（summon-rise。門の下）。
 * いまの canvas の演出（reviveGround・dungeonGate）に重ねるだけ。カメラが寄ったあとの拡大率で大きさを決める（focusWaste と同じ）
 */
function wasteFx(kind: 'revive' | 'dungeon', site: number) {
  const m = wasteMid(site);
  if (!m) return;
  const wx = (m[0] - m[1]) * 100;
  const wy = (m[0] + m[1]) * 55;
  const z = innerWidth < 600 ? 0.75 : 1;
  if (kind === 'dungeon') {
    mapFx('summon-rise', wx, wy + 20, { scale: z * 2, palette: FX_PAL.gold, opts: { beast: false, dust: true, stone: FX_PAL.dust }, seed: site + 3 });
    return;
  }
  const bloom = { palette: FX_PAL.leaf, opts: { petal: FX_PAL.petal, heart: FX_PAL.heart } };
  mapFx('healing-bloom', wx, wy + 30, { ...bloom, scale: z * 3, delay: 400, seed: site + 1 });
  // スマホは 1 つ（重さ）
  if (innerWidth >= 600) {
    mapFx('healing-bloom', wx - 120, wy + 10, { ...bloom, scale: z * 2, delay: 750, seed: site + 5 });
    mapFx('healing-bloom', wx + 120, wy + 14, { ...bloom, scale: z * 2, delay: 1050, seed: site + 9 });
  }
}
/** 遺物の展示館を建てられるようになったとき（1 回だけ）：マインちゃん → 建築の「遺物」 */
function museumTalkOnce() {
  if (s.flags.museumTalk || s.museum?.at || !buildCatOpen(s, 'relic') || !calm()) return;
  s.flags.museumTalk = true;
  save();
  talk([{ text: MUSEUM_LINE() }], t('建築を開く', 'Open Build'), () => {
    buildCat = 'relic';
    openBuildTab();
  });
}
/** 発掘作業のあいだに締めた月のトースト（他社のニュース・会社の締め）。作業のあとにまとめて出す */
let heldNews: (() => void)[] = [];
function flushHeld() {
  const xs = heldNews;
  heldNews = [];
  for (const f of xs) f();
}
/** 発掘作業を終える（時間切れ・「発掘を終える」）：発掘終了の札 → 月をまたいでいたらまとめ報告 → 月末ポーズを 1 回 */
function finishDig() {
  const end = endRun(s);
  if (!end) return;
  // 発掘の前の速さへ戻す（作業のあいだに月をまたいで月末ポーズになるときは、あとで speed が 0 になる。その前に戻しておけば、次の月も同じ速さ）
  if (digSpeedBack) {
    if (speed === 1) speed = digSpeedBack;
    digSpeedBack = 0;
  }
  // 掘りきった荒れ地：町に戻ったら、復興・ダンジョンの入り口の演出
  if (end.revived) townFx.push({ kind: 'revive', site: end.revived.site, homes: end.revived.homes });
  if (end.found != null) townFx.push({ kind: 'dungeon', site: end.found, homes: 0 });
  save();
  // 研究ノートを開いていたら閉じて、パネルに戻して札を見せる
  if (sheetOpen()) closeSheet();
  if (!digOpen()) openDigPanel();
  const meetFirst = s.flags.digMeet === 'open';
  // 束 Q（W2A）：下見では、はじめの研究パネルが取れるだけの研究ポイントを必ず出す（取り逃しても。研究ノートに書いた分）
  const trying = s.flags.digTry === 'run';
  if (trying && end.got.rp < TRY_RP) {
    const add = TRY_RP - end.got.rp;
    s.rp = (s.rp ?? 0) + add;
    end.got.rp += add;
    save();
  }
  // 月をまたいだ作業：まとめ報告を見せるまで覚えておく（札のほかの出口から町に戻っても、必ず出す。束 Q：R7-01・R3-20）
  digSummaryDue = end.crossed ? end : null;
  showEndCard(end, {
    then: end.crossed ? () => showDigSummary(end) : undefined,
    again: meetFirst || trying ? undefined : () => startDig(end.site),
    after: () => {
      flushHeld();
      if (meetFirst) meetAfterDig();
      else relicTalkOnce(end);
    },
  });
  renderAll();
}
/** まとめ報告 1 枚（作業のあいだに締めた月）。閉じたら月末ポーズ（「次の月へ」を押すまで止まる。endRun で monthPause） */
let digSummaryDue: RunEnd | null = null;
function showDigSummary(end: RunEnd) {
  digSummaryDue = null;
  speed = 0;
  closePop();
  const sum = digSummary(s, end.held, end.got);
  let detail = false;
  const after = () => {
    flushHeld();
    afterReport();
    if (s.flags.digMeet === 'open') meetAfterDig();
    else relicTalkOnce(end);
    renderAll();
  };
  openDigSummary(
    ctx,
    sum,
    {
      detail: () => {
        detail = true;
        openMonthReport(ctx, sum.latest, reportHooks(), after);
      },
      openNotes: () => openNotes(ctx),
      sfx: (k) => sfx.play(k),
    },
    () => {
      if (!detail) after();
    },
  );
}

// ---------------------------------------------------------------- 発掘との出会い・町の長と研究成果の発表（digmeet.ts）

/** 操作がないまま進んだ日数（出会いの「初めて手が空いたとき」。押す・キーで 0 に戻る） */
let idleDays = 0;
addEventListener('pointerdown', () => (idleDays = 0), true);
addEventListener('keydown', () => (idleDays = 0), true);
addEventListener('wheel', () => (idleDays = 0), { capture: true, passive: true });
/** 出会いの演出の途中（荒れ地の上の 📜 と手紙の音 → 会話） */
let meetPing = false;
/** 出会いで光らせる荒れ地（1 か所目） */
const meetSite = () => (s.dig ? firstSite(s) : -1);

/** 会話も画面も開いていない（出会い・発表の演出を割り込ませてよい） */
const calm = () => !s.digRun && !pop && !placing && !tour && !menu && !sheetOpen() && !digOpen() && !moving && !root.querySelector('.isl-modal, .isl-rp-reveal, .isl-picker');

/**
 * 2 か月目の途中、初めて手が空いたとき：国の役所からの手紙（荒れ地の上に 📜 と音）→ 会話（セリフ 1〜3）→
 * 1 か所目の荒れ地（発掘許可は手紙で済ませる）をタップしてもらう
 */
function checkMeet() {
  if (meetPing || !calm() || !meetReady(s, idleDays)) return;
  meetPing = true;
  const k = grantFirst(s);
  save();
  focusWaste(k);
  // スマホは右上のミッションと重ならないよう、荒れ地を少し下寄りに（下のマインちゃんの一言には隠れない程度）
  if (tween && innerWidth < 600 && tween.z1) tween.y1 -= 70 / tween.z1;
  sfx.play('page');
  setTimeout(() => sfx.play('check', 0.8), 420);
  renderAll();
  // 手紙を見てもらってから、会話（会話のあいだは時間が止まる）
  setTimeout(() => {
    const done = () => {
      meetPing = false;
      s.flags.digMeet = 'tap';
      save();
      renderAll();
    };
    // 束 Q（W4S）：物語の第 1 章の頭（場面 c1-1：題のカード → 手紙 → マインちゃん）。中身がまだ読めていなければ、今までの会話
    const sc = sceneOf('c1-1');
    if (sc && !storySeen(s, sc.id)) playScene(sc, { then: done });
    else talk(MEET_LINES().map((text) => ({ text })), t('わかった', 'Got it'), done);
  }, 1600);
}

/** 最初の発掘作業が終わった（発掘終了の札のあと）：セリフ 4（スキルツリーの研究パネルへ） */
/** 復刻品を工房で作る（発掘終了の札・マインちゃんの会話）：発掘のパネルを閉じて、市場データの「工房で作る」と同じ動き */
function makeRelic(key: string) {
  if (digOpen()) closeDig();
  makeInWorkshop(ctx, key, t('新しいレシピ', 'New recipe'));
}
/** 初めて復刻品のレシピが開いたあと（1 回だけ）のマインちゃん：独占のうちに売り込もう（ボタン「工房で作る」） */
function relicTalkOnce(end: RunEnd) {
  if (s.flags.relicTalk) return;
  const key = end.got.recipes?.[0] ?? openRelics(s)[0]?.key;
  const p = key ? PRODUCT[key] : undefined;
  if (!key || !p?.relic) return;
  s.flags.relicTalk = true;
  save();
  const ext = p.relic.ext;
  talk(
    [{ text: RELIC_LINE(), el: () => extIcon(ext, 64) }],
    t('工房で作る', 'Make it'),
    () => makeRelic(key),
  );
}
function meetAfterDig() {
  if (s.flags.digMeet !== 'open') return;
  talk([{ text: MEET_FOUND() }], t('わかった', 'Got it'), () => {
    s.flags.digMeet = 'skill';
    save();
    closeDig();
    renderAll();
  });
}

/** 地図の上の印：荒れ地の上の 📜（手紙）・👆（タップしてもらう）と、町の長の家の上の顔（発表できるときは吹き出し「研究成果を発表する」） */
/** 段 UIX4a：hidden を、値が変わるときだけ書く（毎コマ同じ値を付け直すと、着せ替えの見張りが毎コマ動いていた） */
const setHidden = (e: HTMLElement, v: boolean) => {
  if (e.hidden !== v) e.hidden = v;
};
const meetEl = h('button', 'isl-meet');
meetEl.type = 'button';
meetEl.hidden = true;
const meetIcon = h('span', 'isl-meet-pick', '📜');
const meetSay = h('b', 'isl-meet-say', t('復興局から手紙！', 'A letter from the Recovery Office!'));
meetEl.append(meetIcon, meetSay);
meetEl.addEventListener('click', (e) => {
  e.stopPropagation();
  const sp = wasteSpots(s.sector ?? 'c1')[meetSite()];
  if (sp && (s.flags.digMeet === 'tap' || s.flags.digMeet === 'open') && !s.digRun) openPop(sp[0], sp[1]);
});
const chiefEl = h('div', 'isl-chief');
chiefEl.hidden = true;
let chiefKey = '';
function updateMarks() {
  const busy = !!placing || !!tour || overviewOn() || tutOf(s) < TUT_DONE;
  const tapping = (s.flags.digMeet === 'tap' || s.flags.digMeet === 'open') && !s.digRun && !digOpen();
  const m = s.dig ? wasteMid(meetSite()) : null;
  const showMeet = !busy && !!m && (meetPing || (tapping && !pop)) && !sheetOpen();
  setHidden(meetEl, !showMeet);
  if (showMeet && m) {
    const ping = meetPing;
    meetEl.classList.toggle('is-tap', !ping);
    const ic = ping ? '📜' : '👆';
    if (meetIcon.textContent !== ic) meetIcon.textContent = ic;
    const say = ping ? t('復興局から手紙！', 'A letter from the Recovery Office!') : t('タップ！', 'Tap!');
    if (meetSay.textContent !== say) meetSay.textContent = say;
    const p = toScreen(m[0], m[1]);
    meetEl.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y - 60 * cam.zoom)}px) translate(-50%, -100%)`;
  }
  anim.wasteGlow = !busy && tapping ? meetSite() : null;
  const home = digMet(s) ? chiefHome(s) : null;
  const chief = s.dig ? chiefOf(s.dig.sector) : null;
  const showChief = !busy && !!home && chief != null && !sheetOpen() && !s.digRun && !(pop && home && pop[0] === home.i && pop[1] === home.j);
  setHidden(chiefEl, !showChief);
  if (!showChief || !home || chief == null) return;
  const ready = canPresent(s);
  const key = `${chief}|${ready}|${isEn}`;
  if (key !== chiefKey) {
    chiefKey = key;
    const face = h('button', 'isl-chief-face');
    face.type = 'button';
    face.append(heroIcon(chief, 32), h('small', '', t('町の長', 'Head')));
    face.title = t(`町の長 ${heroName(chief)}の家`, `Home of town head ${heroName(chief)}`);
    face.addEventListener('click', (e) => {
      e.stopPropagation();
      openPop(home.i, home.j);
    });
    chiefEl.replaceChildren(face);
    if (ready) {
      const b = btn(t('📜 研究成果を発表する', '📜 Present findings'), () => startPresent(), 'is-on is-guide isl-chief-go');
      chiefEl.prepend(b);
    }
  }
  const p = toScreen(home.i, home.j);
  chiefEl.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y - 120 * cam.zoom)}px) translate(-50%, -100%)`;
}

// ---------------------------------------------------------------- 段 L0：地図の印（困りごとのアイコン。Rare より前・チュートリアルのあと 2 か月目から）
/** 印の層（建物の上に 1 つずつ。押すとその手の操作へ。時間は止めない） */
const issueEl = h('div', 'isl-marks');
issueEl.hidden = true;
let issueKey = '';
let issueAt = 0;
let issueList: MapMark[] = [];
let issueEls: { m: MapMark; el: HTMLElement }[] = [];
/** 印を押した：その手の操作に飛ぶ（既存の画面を開くだけ） */
function goMark(m: MapMark) {
  const b = s.buildings.find((x) => x.uid === m.go.uid || x.uid === m.uid);
  sfx.play('tap');
  const g = m.go;
  if (g.k === 'order') {
    const at = s.buildings.find((x) => x.uid === g.uid);
    // 束 Q（W1A）：お金を使う指示（従業員を増やす・素材を注文する）は、確かめの 1 枚を通す（黙ってお金を使わない）
    const mv = at ? markMove(s, at.uid, g.order) : null;
    if (mv) return openMove(ctx, mv, () => renderAll());
    if (at && runOrderOf(ctx, at, g.order, { close: () => closePop(), redraw: () => renderAll() })) return;
    if (at) openPop(at.i, at.j);
    return;
  }
  if (g.k === 'pop') {
    if (b) openPop(b.i, b.j);
    return;
  }
  closePop();
  if (g.id === 'buy') openBuy(ctx);
  else if (g.id === 'staff') openStaff(ctx);
  else if (g.id === 'store') openWorkshop(ctx, { invest: true });
  else if (g.id === 'supply') openSupply(ctx);
  else if (g.id === 'shop' && g.uid != null) openShop(ctx, g.uid);
  else if (g.id === 'cs') openInboxScreen();
}
function markEl(m: MapMark): HTMLElement {
  const k = MARK_KIND[m.kind];
  const el = h('div', `isl-mark is-${m.kind}`);
  el.style.setProperty('--mk', k.color);
  const b = h('button', 'isl-mark-pin');
  b.type = 'button';
  b.dataset.kind = m.kind;
  b.setAttribute('aria-label', k.name());
  b.title = k.name();
  b.append(h('span', 'isl-mark-icon', k.icon));
  if (m.more > 0) b.append(h('span', 'isl-mark-more', `+${m.more}`));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    goMark(m);
  });
  el.append(b);
  // 何度も出ている困りごと：それを無くすパネルへの 💡（押すとスキルツリーのそのパネル）
  const tip = markTip(s, m);
  if (tip) {
    const tb = h('button', 'isl-mark-tip', '💡');
    tb.type = 'button';
    tb.setAttribute('aria-label', t('この困りごとを無くすパネル', 'A panel that fixes this'));
    tb.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.play('tap');
      closePop();
      openSkills(ctx, tip);
    });
    el.append(tb);
  }
  return el;
}
function updateIssues(now: number) {
  const busy = !!placing || !!tour || overviewOn() || digOpen() || !!s.digRun || sheetOpen() || !marksOn(s);
  setHidden(issueEl, busy);
  if (busy) return;
  // 中身はいまの状態から（1 日ごと・0.5 秒に 1 回まで）。直れば消える
  if (now - issueAt > 500) {
    issueAt = now;
    issueList = marksOf(s);
  }
  const key = `${isEn}|${issueList.map((m) => `${m.uid}:${m.kind}:${m.more}:${markTip(s, m) ?? ''}`).join(',')}`;
  if (key !== issueKey) {
    issueKey = key;
    issueEls = issueList.map((m) => ({ m, el: markEl(m) }));
    issueEl.replaceChildren(...issueEls.map((x) => x.el));
  }
  // 建物の上の状態の吹き出し（canvas。縮小しても字は小さくなりすぎない）より上に
  const lift = Math.max(190 * cam.zoom, 84);
  for (const x of issueEls) {
    const p = toScreen(x.m.i, x.m.j);
    // 画面の端で切れる印は出さない（札の幅 44px の半分）
    const off = p.x < 26 || p.x > W - 26 || p.y - lift - 55 < 50 || p.y - lift > H || (pop != null && selected === x.m.uid);
    x.el.hidden = off;
    // 建物の上の状態の吹き出し（店員 不在 など。canvas）より上に出す
    if (!off) x.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y - lift)}px) translate(-50%, -100%)`;
  }
}

/** 研究成果の発表：マインちゃんと町の長の会話（3 枚）→ RP（present）→ 調査依頼状を受け取る演出（4 枚目） */
function startPresent() {
  if (!canPresent(s) || !s.dig) return;
  const sector = s.dig.sector;
  const chief = chiefOf(sector);
  closePop();
  closeDig();
  const home = chiefHome(s);
  if (home) centerOn(home.i, home.j);
  const fresh = letterToGet(s);
  const left = lettersLeft(s);
  const pages: TutPage[] = presentPages(s).map((pg, k) => ({ text: pg.text, who: pg.who ?? undefined, role: pg.who != null ? t('町の長', 'Town head') : undefined, el: k === 0 ? () => topicsEl(sector) : undefined }));
  talk(pages, t('受け取る', 'Accept'), () => {
    const r = present(s);
    if (typeof r === 'string') return;
    storyEmit(s, { k: 'present', sector, tier: sectorDef(sector).tier });
    if (r.conquered) storyEmit(s, { k: 'conquer', sector, tier: sectorDef(sector).tier });
    save();
    showLetter(r.rp, r.letter ?? fresh, chief, left, r.conquered);
    renderAll();
  });
}

/**
 * 調査依頼状（と RP）を受け取る演出。left：依頼状まで残りの発表の数（Common の 1 つ目の発表）。
 * conquered：この発表で制覇した（1 位を 2 か月続けていた）→ 👑 の帯とファンファーレ、閉じたら「フェーズ 1 クリア！」（初めての制覇）
 */
function showLetter(rp: number, letter: Tier | null, chief: number | null, left = 0, conquered = false) {
  // 段 UIX1s：制覇は「小太鼓の連打 → 一撃 → 祝いの曲」
  if (conquered) uxSfx('conquest');
  else {
    sfx.play('mining');
  }
  // 制覇したら、閉じたあとに初めての制覇のお祝い（フェーズ 1 クリア！）
  const then = (f: () => void) => () => {
    if (conquered && s.cleared && !s.flags.clearSeen) clearModal();
    else f();
  };
  const title = conquered ? t('👑 研究成果を発表して制覇！', '👑 Findings presented — sector conquered!') : letter ? t('📜 調査依頼状を受け取った！', '📜 Survey request received!') : t('研究成果を発表した！', 'Findings presented!');
  const acts: UxwAct[] = letter === 'U' || letter === 'R' || letter === 'E' ? [[t('ランドマップを見る', 'Open land map'), then(() => openLand(ctx)), 'is-on'], [t('続ける', 'Keep going'), then(() => renderAll())]] : [[t('スキルツリーを開く', 'Open skills'), then(() => openSkills(ctx)), 'is-on'], [t('続ける', 'Keep going'), then(() => renderAll())]];
  // 段 UIX3w：管制卓のカットインと札（段 UIX5a で、前の窓は外した）
  if (uxw.letter) {
    const face = s.staff[0]?.hero ?? chief;
    return uxw.letter({
      host: root,
      rp,
      letter,
      letterName: letter ? t(`${TIER_NAME[letter]} の調査依頼状`, `${TIER_NAME[letter]} survey request`) : '',
      letterIcon: letter ? extIcon(letter === 'U' ? 1016 : letter === 'R' ? 2016 : letter === 'E' ? 3016 : 5016, 128) : null,
      from: letter && chief != null ? t(`町の長 ${heroName(chief)}より`, `From town head ${heroName(chief)}`) : '',
      conquered,
      town: sectorDef(s.sector ?? 'c1').name,
      title,
      conds: [t('2 か月続けて 1 位 ✔', '#1 two months running ✔'), t('研究成果の発表 ✔', 'Findings presented ✔')],
      say: presentAfter(letter, left, conquered, sectorDef(s.sector ?? 'c1').tier),
      hero: face != null ? (size) => heroIcon(face, size) : null,
      actions: acts,
      fx: () => letterFx(conquered),
      short: conquered && cutShortNow(s),
    });
  }
}
/** 発表・制覇の花火（pixelfx）：手紙のまわりに 2 発（制覇は金の 3 発目と紙吹雪）。重ねるだけ・押せば消える */
function letterFx(conquered: boolean) {
  const card = root.querySelector('.isl-modal:last-of-type .isl-letter-card');
  const r = card?.getBoundingClientRect();
  const cx = r ? r.left + r.width / 2 : innerWidth / 2;
  const cy = r ? r.top + r.height * 0.3 : innerHeight * 0.35;
  const dx = Math.min(innerWidth * 0.3, 260);
  // 手紙の暗い幕の上なので縁（ink）は付けない（軽くなる）。スマホは 1 発ずつ（重さ。docs/ISLAND_FX.md の上限）
  const small = innerWidth < 600;
  playFx('firework-burst', small ? cx : cx - dx, cy, { palette: FX_PAL.ours, opts: { core: FX_PAL.core }, ink: false, delay: 120, seed: 9 });
  if (!small) playFx('firework-burst', cx + dx, cy - 20, { palette: FX_PAL.party, opts: { core: FX_PAL.core }, ink: false, delay: 650, seed: 4 });
  if (conquered) {
    // 制覇：金の 1 発（スマホは 1 発目が消えかけてから）と紙吹雪
    playFx('firework-burst', cx, cy - 40, { palette: FX_PAL.core, opts: { core: FX_PAL.core }, ink: false, delay: small ? 2400 : 1150, seed: 7 });
    // 紙吹雪は画面の下の縁から（手紙の文字に重ねない）。スマホは下のタブの上の縁から（押す場所に重ねない）
    const tb = tabbar.getBoundingClientRect();
    const floor = tb.height && tb.top > innerHeight / 2 ? tb.top - 4 : innerHeight - 6;
    playFx('confetti', innerWidth / 2, floor, { palette: FX_PAL.party, delay: 300, scale: small ? 4 / 3 : 2 });
  }
}

/** 関所の通行料を払って開通する */
function payGate() {
  const toll = gateToll(s);
  if (!openGate(s)) {
    sfx.play('error');
    return;
  }
  sfx.play('spend');
  setTimeout(() => sfx.play('win'), 160);
  closePop();
  save();
  renderAll();
  const g = gateOf(s);
  if (g) {
    centerOn(g.i, g.j);
    gateFx();
  }
  talk(
    GATE_LINES(toll).map((text) => ({ text })),
    t('ランドマップへ', 'To the land map'),
    () => openLand(ctx),
  );
}

/** 段 FX2：関所の上で自社の色の花火を 1 発（地図の層。縁で明るい地図の上でも読める・会話の箱の下） */
function gateFx() {
  const g = gateOf(s);
  if (g) mapFx('firework-burst', (g.i - g.j) * 100, (g.i + g.j) * 55 - 20, { palette: FX_PAL.ours, opts: { core: FX_PAL.core }, scale: Math.max(1, cam.zoom * 3), delay: 500, seed: 11 });
}

/** ほかのセクタへ移ったあと：地図を描き直し、真ん中へ。マインちゃんが一言 */
/** セクタを移っている最中（画面を閉じたときの renderAll で、到着の案内を二重に出さない） */
let moving = false;
/** 束 Q（W2D）：進出・到着のひと続き（前の場面 → 災害 → 章の場面 → 町の名札 → 到着の案内）の最中。このあいだ、お祝いの大きな札は待つ */
let arriveBusy = false;
function afterMove(target: string, fresh: boolean, manager: number | null) {
  moving = true;
  closeSheet();
  closePop();
  menu = null;
  sub = null;
  placing = null;
  anim.walkers = [];
  anim.crowd = [];
  anim.coins.clear();
  anim.plus = [];
  anim.buyer = null;
  cam.x = 0;
  cam.y = (s.n - 1) * 55;
  cam.zoom = homeZoom(DPR, innerWidth < 600);
  speed = 1;
  save();
  // ランクアップの災害と徴収（発掘 v2 の 7 段目）：演出（災害 → 被害 → 通知 → サインとハンコ → 支度金）のあと、行き先の町の案内へ
  const rs = pendingReset(s);
  arriveBusy = true;
  if (rs) {
    // 演出のあいだは moving のまま（到着の案内を先に出さない）
    renderAll();
    // 束 Q（W2B）：ランクアップの「前」の場面があれば、先に出す。
    // 束 Q（W4S）：場面の会話は「移動中」だと待たされて出ない（会話の器の決まり）ので、場面のあいだだけ移動中を外し、演出の前に戻す
    moving = false;
    // 仕切り直しは済んでいるので、「前」の場面のあいだは、うしろの上の帯と地図を暗幕で隠す（talk.css の is-prequake）
    root.classList.add('is-prequake');
    storyThen({ k: 'rankup', tier: sectorDef(target).tier, at: 'before' }, () => {
      root.classList.remove('is-prequake');
      moving = true;
      playDisaster(root, s, rs, { sfx: (k, g, r) => sfx.play(k, g, r), toast: (x) => toast(x), save }, () => {
        moving = false;
        // 束 Q（W4S）：ランクアップの「あと」の場面（章の終わり → 次の章の題のカード）を、到着の案内の前に出す
        storyThen({ k: 'rankup', tier: sectorDef(target).tier, at: 'after' }, () => arrive(target, fresh, manager, true));
      });
    });
    return;
  }
  // 束 Q・W4C：Legendary の都へは仕切り直しをしない：短い揺れと「残ったもの＝全部」の札のあと、到着の案内へ
  const cap = fresh && sectorDef(target).tier === 'L' ? ensureCapital(s) : null;
  if (cap && !cap.quake) {
    cap.quake = true;
    save();
    renderAll();
    // 場面の会話は「移動中」だと待たされて出ない（会話の器の決まり）ので、場面のあいだだけ移動中を外す（ランクアップの「前」の場面と同じ）。
    // 外さないと、第 5 章の題のカードのあとで役人と見習いの 2 枚が出ず、揺れの札も到着の案内も出ないまま止まる（まとめ役の通しで再現）
    moving = false;
    storyThen({ k: 'rankup', tier: 'L', at: 'before' }, () => {
      moving = true;
      // 1 幕の題のカードは、ここでは出さない（題のカードが 2 枚続くため）。到着の案内のあと、capitalCheck が出す
      openCapitalQuake(ctx, { money: money(s.money), staff: s.staff.length, skills: s.skills.length, towns: aidTowns(s).length }, () => {
        moving = false;
        arrive(target, fresh, manager, true);
      });
    });
    return;
  }
  sfx.play('win');
  moving = false;
  arrive(target, fresh, manager, false);
}
/** 移ったあとの案内（到着の案内・戻ってきた・マネージャー。文は mine.ts の arrivalPages）。reset：ランクアップの災害のあと */
function arrive(target: string, fresh: boolean, manager: number | null, reset: boolean) {
  if (fresh && townShow(target, () => arrive(target, fresh, manager, reset))) return;
  const a = arrivalPages(s, { target, fresh, manager, reset });
  if (a.ruin) s.flags.ruinTalk = true;
  // 束 Q（W2B）：物語のきっかけ（到着の案内のあとに出る：会話の列の後ろ）
  if (fresh) storyEmit(s, { k: 'arrive', sector: target, tier: sectorDef(target).tier });
  // 束 Q（W3A）：町に着いたら、その町の依頼を自動で 1 つ受ける・上の町に着いたら町の声
  autoAccept(s);
  const tv = arriveVoice(s, reset);
  if (tv) news(tv, { kind: 'voice' });
  moving = false;
  // 部門の紹介は、到着の案内の日には出さない（1 日に 1 つずつ。mine.ts の deptTalkNext）
  s.flags.talkDay = s.day;
  save();
  if (a.intro) {
    showIntro(a.pages);
    arriveBusy = false;
    renderAll();
    return;
  }
  renderAll();
  talk(a.pages.map((pg) => ({ text: pg.text })), t('はじめよう！', 'Let’s go!'), () => renderAll());
  arriveBusy = false;
}

/** お題のエクステの絵の並び（到着の案内・研究成果の発表）。未発見はシルエットと「？？？」 */
function topicsEl(sector: string): HTMLElement {
  const row = h('div', 'isl-topics');
  for (const id of topicsOf(sector)) {
    const known = (s.research?.[id] ?? 0) > 0;
    const c = h('div', `isl-topics-one ${known ? 'is-known' : 'is-unknown'}`);
    const pic = h('div', 'isl-topics-pic');
    pic.append(extIcon(id, 64));
    c.append(pic, h('small', '', known ? extName(id) : t('？？？', '???')));
    row.append(c);
  }
  return row;
}

/** 束 Q（W3A）：前の町の型で開業の 1 枚（p1/templateui.ts）。選んでいる置き場所を地図で光らせる印 */
let tplMark: { i: number; j: number; label: string } | null = null;
function tplOffer(): boolean {
  return openTpl(ctx, {
    look: (at, label) => {
      tplMark = at ? { i: at[0], j: at[1], label } : null;
      if (at) tweenTo(at[0], at[1]);
      // 1 枚の外に見える所（スマホは上、PC は左）へ寄せる（template.css で 1 枚を下・右に置く）
      if (at && tween) innerWidth < 600 ? (tween.y1 += (H * 0.18) / cam.zoom) : (tween.x1 += 250 / cam.zoom);
      dirty = true;
    },
    self: () => openBuildTab(),
    after: () => (save(), renderAll()),
  });
}
TPL_OPEN.fn = () => tplOffer();
/** 到着の案内を出す。最初の一手が工房なら、閉じたら建築を開く。2 枚目（リサーチ）には「市場データを開く」ボタン、お題の枚にはお題の絵 */
/** いま待っている・出している到着の案内の町（同じ町の案内を 2 度並べない。所見 W5Q1-07 の 8：着いた流れと見回りの両方が呼ぶと、建築を閉じたあとに同じ会話がもう 1 度出た） */
let introOn: string | null = null;
function showIntro(pages: ArrivePage[]) {
  const id = s.sector ?? 'c1';
  if (introOn === id) return;
  introOn = id;
  const ws = s.buildings.some((b) => b.owner === 'me' && b.id === 'workshop');
  s.flags.talkDay = s.day;
  const seen = () => {
    introOn = null;
    s.flags.sectorIntro = [...new Set([...(s.flags.sectorIntro ?? []), id])];
    save();
    renderAll();
  };
  const withData = pages.map((pg): TutPage => (pg.kind === 'research' ? { text: pg.text, button: [t('市場データを開く', 'Open market data'), () => (seen(), openData(ctx))] } : pg.kind === 'topic' ? { text: pg.text, el: () => topicsEl(id) } : { text: pg.text }));
  // 束 Q・W4C：都では、到着の案内のあとに建築の一覧を開かない（町の長との場面 → 1 幕の題のカード → 都の総力戦の札、の順に続く。建てる入口は札の「旗艦店を建てる」）
  const cap = inCapital(s);
  talk(withData, ws || cap ? t('はじめよう！', 'Let’s go!') : t('建築を開く', 'Open Build'), () => {
    seen();
    // 束 Q（W3A）：2 つ目からの町は、まず「前の町の型で開業」の 1 枚（「自分で一から」で建築へ）
    if (!ws && !cap && !tplOffer()) openBuildTab();
  });
}

/** 会話も画面も開いていないとき：到着の案内（古いセーブ・途中で閉じたとき）と、ランド制覇のお祝い */
function sectorChecks() {
  // 束 Q（W4S）：物語の場面のあいだ（災害の前後の場面も）は、到着の案内を出さない（場面のあとに arrive が出す）
  if (storyPlaying || storyCard) return;
  if (moving || placing || pop || tour || sheetOpen() || root.querySelector('.isl-modal, .isl-rp-reveal, .isl-picker')) return;
  // 束 Q（R7-06）：ランクアップの災害の演出の途中で閉じた（読み直した）：演出を出し直してから、到着の案内へ（部門の紹介・店の名前が抜けない）
  const rs = pendingReset(s);
  if (rs) {
    const target = s.sector ?? 'c1';
    moving = true;
    arriveBusy = true;
    playDisaster(root, s, rs, { sfx: (k, g, r) => sfx.play(k, g, r), toast: (x) => toast(x), save }, () => {
      moving = false;
      // 読み直したあとも、章の終わり → 次の章の題のカードを抜かさない（まだ見ていない場面だけ出る）
      storyThen({ k: 'rankup', tier: sectorDef(target).tier, at: 'after' }, () => arrive(target, !(s.flags.sectorIntro ?? []).includes(target), null, true));
    });
    return;
  }
  if (needsIntro(s)) {
    // 到着の案内がもう待っている（災害の演出のあとの arrive が入れた）ときは、重ねて出さない（束 Q：R7-06）
    if (!talkQ.length) showIntro(introPages(s));
    return;
  }
  const lands: [Tier, 'landCommon' | 'landUncommon' | 'landRare' | 'landEpic', string, string][] = [
    ['C', 'landCommon', t('Common ランド制覇！', 'Common lands conquered!'), LAND_CLEAR_LINE('C', playable('C').length)],
    ['U', 'landUncommon', t('Uncommon ランド制覇！', 'Uncommon lands conquered!'), LAND_CLEAR_LINE('U', playable('U').length)],
    ['R', 'landRare', t('Rare ランド制覇！', 'Rare lands conquered!'), LAND_CLEAR_LINE('R', playable('R').length)],
    // 段 H1：Epic の 3 町すべてで 👑
    ['E', 'landEpic', t('Epic ランド制覇！', 'Epic lands conquered!'), LAND_CLEAR_LINE('E', playable('E').length)],
  ];
  for (const [tier, flag, title, body] of lands) {
    if (s.flags[flag] || !landCleared(s, tier)) continue;
    s.flags[flag] = true;
    brandAdd(s, BRAND.landClear, title);
    save();
    sfx.play('win');
    const acts: UxwAct[] = [[t('ランドマップを見る', 'Open land map'), () => openLand(ctx), 'is-on'], [t('続ける', 'Keep going'), () => renderAll()]];
    // 段 UIX3w：管制卓のお祝いの札（ブランド力は桁の回る数字で）
    uxw.cheer!({ host: root, kind: 'land', title, say: body, bonus: { label: t('ブランド力', 'Brand'), n: BRAND.landClear }, actions: acts });
    return;
  }
}

/** 置ける最初のマス（確かめの口） */
function islandDebugAllowed(id: string): [number, number] | null {
  for (let j = 0; j < s.n; j++) for (let i = 0; i < s.n; i++) if (allowedDirs(s, id, i, j).length && !canPlaceAt(s, id, i, j, allowedDirs(s, id, i, j)[0])) return [i, j];
  return null;
}
/**
 * 束 Q・W4C：都の総力戦（会話も画面も開いていないとき）：幕が変わったら題のカード → 札／部長の 3 行の報告／都の制覇のお祝い（1 回）
 */
function capitalCheck() {
  const c = s.capital;
  if (!c || !inCapital(s) || arriveBusy || moving || placing || pop || tour || sheetOpen() || talkQ.length || storyPlaying || storyCard || root.querySelector('.isl-modal, .isl-rp-reveal, .isl-picker, .uxs-title')) return;
  if (capitalCleared(s) && !c.cheered) {
    c.cheered = true;
    save();
    return onCapitalClear();
  }
  if (finaleOwed(s)) return finaleWhenClear(); // 束 Q（W5Q3）：お祝いのあと、終章の前に閉じて読み直したとき
  // 月次報告がこれから開く（締めの次のコマ）・発掘のあいだ持ち越している・流れの案内のあとに出す、のあいだは待つ：報告 → 題のカード・札の順
  //（所見 W5Q1-07 の 14：3 幕に入る月の締めで、都の札が月次報告の上に重なって開いた）
  if (reportSoon || tourReport || heldNews.length || s.digRun) return;
  // 出す場面（町の長との出会い ほか）が待っているあいだは、幕の題のカードを先に出さない（場面のあとで出す）
  if (storyWaiting()) return;
  // 都の長の教えを受け取る場面（着いたときの 1 つ）も、幕の題のカードより先に
  if (lessonQ.length || lessonWait || s.lessons?.fresh.length) return;
  if ((c.shown ?? 0) < c.act && c.act <= 3 && uxc.title) return capitalTitle(() => openCapital(ctx, money, ctx.showShop!));
  if (unseenReports(c).length) return openCapital(ctx, money, ctx.showShop!, 'report');
  // 束 Q（所見 W5Q1-09）：3 幕の月の結果が出たら、札を 1 回だけ自分で開く（先月の勝ち負けと数え方 → 今月の王者の手 → カードを出す）
  if (c.act === 3 && c.duel && c.duel.log.length > (c.logSeen ?? 0)) return openCapital(ctx, money, ctx.showShop!);
}
/** 束 Q・W4C：いまの幕の題のカード（幕が変わったとき 1 回）→ then */
function capitalTitle(then: () => void) {
  const c = s.capital;
  const line = capitalLine(s);
  if (!c || !line || !uxc.title) return then();
  c.shown = c.act;
  save();
  const [no, title] = line.title.split('　');
  sfx.play('win');
  storyCard = true;
  uxc.title({
    root,
    no: no ?? line.title,
    title: title ?? '',
    bg: assetUrl((catalogRaw as { titleBg: string }).titleBg),
    done: () => {
      storyCard = false;
      then();
    },
  });
}
/**
 * 束 Q・W4C：都を制覇した瞬間に 1 回（月の締め・発表のどちらでも、制覇の札を閉じたあと）。終章の束（W4D）はここからつなぐ。
 * 祝いは制覇のカットインと 1 枚まで（終章の入口 startFinale はまとめ役がここに 1 行足す）
 */
function onCapitalClear() {
  brandAdd(s, BRAND.landClear, t('Legendary の都を制覇', 'Conquered the Legendary capital'));
  save();
  // 終章（F1「最後の発表」）がすぐ続くので、祝いは短く：発表の札（制覇のカットイン）で制覇したときは札を足さない。月の締めで制覇したときだけ 1 枚
  if (s.capital?.via !== 'present') {
    sfx.play('win');
    const acts: UxwAct[] = [[t('最後の発表へ', 'To the final presentation'), () => renderAll(), 'is-on']];
    uxw.cheer!({ host: root, kind: 'land', title: t('Legendary の都を制覇！', 'The Legendary capital is yours!'), say: LAND_CLEAR_LINE('L', 1), bonus: { label: t('ブランド力', 'Brand'), n: BRAND.landClear }, actions: acts });
  } else renderAll();
  // 束 Q（W4D）：終章「Successor」へ。町の長の祝いのひと言・お祝いの札・教えの場面が済んでから始める
  finaleWhenClear();
}
/** 終章の入口：待っている会話・場面・札が全部済んでから（終章の幕の上や、エンディングのあとに割りこませない） */
let finaleWaiting = false;
function finaleWhenClear() {
  if (finaleWaiting) return;
  finaleWaiting = true;
  const busy = () => arriveBusy || storyPlaying || storyCard || !!talkQ.length || storyWaiting() || !!lessonQ.length || !!lessonWait || !!trophyQ.length || trophyWait !== 0 || !!root.querySelector('.isl-modal, .isl-rp-reveal, .isl-talk');
  let calm = 0;
  let n = 0;
  const tick = () => {
    // 続けて 2 回（0.6 秒）空いていたら始める（場面と場面のすきまで始めない）。1 分待っても空かなければ始める（終章の側でも、ほかの窓が閉じるのを待つ）
    calm = busy() ? 0 : calm + 1;
    if (calm >= 2 || ++n > 200) {
      // 始めたら待ちの印を戻す（startFinale は、その場で s.finale を立てるので、二度は始まらない。読み直さずに別の状態へ替えたあとも待てるように）
      finaleWaiting = false;
      return startFinale();
    }
    window.setTimeout(tick, 300);
  };
  window.setTimeout(tick, 600);
}

/** 関所のマスを開く（カメラも寄せる） */
function showGate() {
  const g = gateOf(s);
  if (g) openPop(g.i, g.j);
}

/** PC は右端に縦のメニュー（下には無い）。吹き出しはそのぶん横を空ける */
const popRight = () => {
  const fr = foot.getBoundingClientRect();
  return fr.height > fr.width ? fr.left : W;
};
/**
 * 吹き出しを、マスの真下に（しっぽはマスを指す）。
 * 段 MAP1：PC で下にはみ出すなら、建物の左か右（画面の中央より左の建物なら右に、右なら左に）に出し、縦は画面に収める（mapviz.ts の popPlace）。スマホは下のまま
 */
function placePop() {
  if (!pop || popEl.hidden || uxm.placePop?.()) return;
  const b = selected != null ? s.buildings.find((x) => x.uid === selected) : null;
  const [i, j] = b ? [b.i, b.j] : pop;
  const sx = ((i - j) * 100 - cam.x) * cam.zoom + W / 2;
  const sy = ((i + j) * 55 - cam.y) * cam.zoom + H / 2;
  const fr = foot.getBoundingClientRect();
  const rail = fr.height > fr.width;
  const right = rail ? fr.left : W;
  const bottom = rail ? H - 8 : fr.top - 8;
  const p = popPlace({ sx, sy, zoom: cam.zoom, W, H, right, bottom, need: popNeed, pc: W >= 900, bw: b ? 100 * (DEF[b.id]?.size ?? 1) + 10 : 110, top0: newsBottom() });
  popEl.style.width = `${p.width}px`;
  popEl.style.left = `${p.left}px`;
  popEl.style.top = `${p.top}px`;
  popEl.style.maxHeight = `${p.maxHeight}px`;
  popEl.classList.toggle('is-side-l', p.side === 'left');
  popEl.classList.toggle('is-side-r', p.side === 'right');
  if (p.side === 'below') {
    popTail.style.left = `${p.tail}px`;
    popTail.style.top = '';
  } else {
    popTail.style.left = '';
    popTail.style.top = `${p.tail}px`;
  }
}

/** カメラをマスへ動かす（吹き出しが下に入るよう、マスは画面の上のほうへ） */
let tween: { x0: number; y0: number; x1: number; y1: number; t0: number; z0?: number; z1?: number; dur?: number } | null = null;
function centerOn(i: number, j: number) {
  const hudBottom = newsBottom();
  const ty = Math.max(hudBottom + 40 + 150 * cam.zoom, H * 0.28);
  const wx = (i - j) * 100;
  const wy = (i + j) * 55;
  tween = { x0: cam.x, y0: cam.y, x1: wx, y1: wy - (ty - H / 2) / cam.zoom, t0: performance.now() };
}

// ---------------------------------------------------------------- マインちゃんの案内

const advisor = h('div', 'isl-advisor');
const mine = h('img');
mine.src = assetUrl('mch/Image/Characters/navi_ain_speak_00_talk.png');
mine.alt = '';
const bubbleBox = h('div', 'isl-bubble');
advisor.append(mine, bubbleBox);
let hiddenTip = '';

// ---------------------------------------------------------------- 月末ポーズ：「次の月に進む」（地図の右下）

const nextBtn = h('button', 'isl-next-month');
nextBtn.type = 'button';
nextBtn.hidden = true;
const nextIcon = icon(getExtension(1111).image, 'px isl-next-ic');
const nextText = h('span', 'isl-next-text');
const nextSmall = h('small', '', t('次の月へ', 'Next month'));
const nextBig = h('b');
nextText.append(nextSmall, nextBig);
nextBtn.append(nextIcon, nextText);
nextBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  // 束 Q（W2H）：札を開いたまま押したら（PC）、札と吹き出しを閉じて地図で月を始める（見出しの「▶ N 月へ」と同じ）
  if (s.monthPause && sheetOpen()) return nextMini.click();
  nextMonth();
});
/** ボタンが消える演出のあいだ（すぐに hidden にしない） */
let nextLeaving = false;
/** 次の月へ（月末ポーズを解く）。段 UX1（A-1）：▶⏩ からも呼ぶ。v：解いたあとの速さ（⏩ なら 4） */
function nextMonth(v = 1) {
  if (!s.monthPause) return;
  sfx.play('page');
  s.monthPause = false;
  speed = v;
  save();
  renderHud();
  nextMini.remove();
  nextLeaving = true;
  nextBtn.classList.add('is-gone');
  setTimeout(() => {
    nextLeaving = false;
    nextBtn.classList.remove('is-gone');
    nextBtn.hidden = true;
    renderAll();
  }, 260);
}
/**
 * ボタンを出すとき：月末ポーズで、建てるモード・流れの案内・発表・会話の暗幕が出ていない。
 * 段 UX1（A-2）：画面（シート）・吹き出し・メニューを開いていても隠さない（計画のために SCM やスキルツリーを開いている間も、
 * 「次の月へ」が見える）。窓（会話・カード・提案書・報告の暗幕）のあいだは隠す。会話は focus（懐中時計を囲む案内）のあるものだけ出す
 */
const nextShown = () => !!s.monthPause && !placing && !tour && (nextOverSheet() || !sheetOpen()) && !root.querySelector('.isl-modal:not(.has-focus), .isl-rp-reveal');
/** 束 Q（W2H）：札を開いていても懐中時計を出す置き方か（スマホ＝札のあいだは上の帯の小さなキー・PC の右の柱＝柱の下に札と重ねずに出す）。それ以外（幅 600〜999 など）は見出しの「▶ N 月へ」のまま */
function nextOverSheet() {
  return innerWidth < 600 || root.classList.contains('is-rail');
}
/**
 * 段 UX1（A-2）：画面（シート）を開いているあいだの「▶ N 月へ」。束 Q（W2H・R4-04）で、スマホと PC（右の柱）は見出しに出さない
 * （入口は 1 つ：スマホは上の帯の右端の小さなキー＝uix/screens/phonebar.ts から呼ぶ、PC は右の柱の下の懐中時計）。
 * 幅 600〜999 の置き方（右の柱が無い）だけ、今までどおり見出しの ✕ の横に出す
 */
// 束 Q・W1E（所見 R3-14）：画面を開いているあいだは時間が止まるので、押したら開いている画面と吹き出しを閉じて、地図で月を始める
const nextMini = btn(
  '',
  () => {
    if (!s.monthPause) return;
    nextMonth();
    closePop();
    closeMenu();
  },
  'isl-next-mini',
);
nextMini.title = t('次の月へ（計画中。▶⏩ でも進む）', 'Next month (planning; ▶⏩ also starts it)');
/**
 * 月の途中で計画中になった（発掘のあいだに月が替わり、戻ってきたら 3 月 12 日、のようなとき）。
 * キーは「N 月に進む」ではなく「つづける」（もう N 月は始まっている。所見 W5Q1-03）
 */
function midMonth(d: ReturnType<typeof date>): boolean {
  return !!d && d.day > 1;
}
function renderNext() {
  if (nextLeaving) return;
  const d = date(s);
  const head = s.monthPause && !s.digRun && !placing && !tour && !nextOverSheet() ? root.querySelector('.isl-sheet .isl-sheet-head') : null;
  if (head) {
    const mini = midMonth(d) ? t('▶ つづける', '▶ Resume') : d ? t(`▶ ${d.month} 月へ`, `▶ M${d.month}`) : t('▶ 次の月へ', '▶ Next month');
    if (nextMini.textContent !== mini) nextMini.textContent = mini;
    if (nextMini.parentElement !== head) head.insertBefore(nextMini, head.lastElementChild);
  } else if (nextMini.parentElement) nextMini.remove();
  const show = nextShown();
  if (show) {
    const label = midMonth(d) ? t('つづける ▶', 'Resume ▶') : d ? t(`${d.month} 月に進む ▶`, `Go to M${d.month} ▶`) : t('次の月に進む ▶', 'Next month ▶');
    if (nextBig.textContent !== label) nextBig.textContent = label;
  }
  if (nextBtn.hidden === show) {
    nextBtn.hidden = !show;
    if (show) layout();
  }
}

function openBuildTab() {
  goSub('strategy', 'build');
}

// ---------------------------------------------------------------- チュートリアル中のロック

const tutStep = (): TutStep | undefined => {
  const k = tutOf(s);
  return k < TUT_DONE ? TUT[k] : undefined;
};

/** チュートリアル中、いまの段で使わないメニューはロック（システムはいつでも開ける） */
function menuLocked(m: Menu): boolean {
  const st = tutStep();
  if (!st || m === 'systems') return false;
  const [hm] = hlOf(st, s).split(':');
  return hm !== m && !(st.open ?? []).includes(m);
}

/** 光らせている小メニューがあれば、同じメニューのほかの小メニューはロック */
function subLocked(m: Menu, key: string): boolean {
  const st = tutStep();
  if (!st || m === 'systems') return false;
  const [hm, hk0] = hlOf(st, s).split(':');
  // 経営企画のタブだけを光らせる段（スキルツリーを開く）は、スキルツリーのほかの小メニューはロック
  const hk = hm === 'strategy' && !hk0 ? 'tree' : hk0;
  if (hm === m) return !!hk && hk !== key;
  return menuLocked(m);
}

function lockedNote() {
  const st = tutStep();
  sfx.play('error');
  if (st) toast(plain(t(`いまは「${st.goal(s)}」をしよう！`, `For now: ${st.goal(s)}!`)));
}

// ---------------------------------------------------------------- 右上の「ミッション」（いまやること・受けた依頼）

const missionBox = h('div', 'isl-missions');
let missionKey = '';
let missionFold = false;
/** いまクリアした段（チェックと取り消し線を見せてから、次の段へ入れ替える） */
let cleared: { goal: string; checks: string[]; until: number } | null = null;
/** いま付いたチェック（この 1 回の描き直しだけ、ポンと出す） */
let justChecked = new Set<string>();
let prevChecks = new Map<string, boolean>();

function renderMissions() {
  const st = tutStep();
  const now = performance.now();
  const showCleared = (!!cleared && now < cleared.until) || !!pendingClear;
  // 小さなチェックが付いた瞬間に音
  if (st?.checks && !showCleared) {
    for (const [label, ok] of st.checks) {
      const v = ok(s, seenNow());
      const key = `${st.id}:${label}`;
      if (v && prevChecks.get(key) === false) {
        justChecked.add(key);
        sfx.play('check');
      }
      prevChecks.set(key, v);
    }
  }
  const active = activeMissions(s);
  // 束 Q（W2A）：手引きのあとは、先頭に「次の一手」の 1 行（受けた依頼は ▾ で開く）
  const nx = !st && !showCleared && uxc.nextLine ? nextNow() : null;
  const hello = nx && welcomeUntil > now ? welcomeLine : null;
  // 束 Q・W4C／W4D：都の総力戦の札・物語を終えたあとの行。「次の一手」の行があるときは、その行が都の幕と読み返しを言う（nextstep.ts）ので、ここでは出さない
  const cap = nx ? null : capitalLine(s);
  const fin = !nx && !!s.finale?.done;
  const items: unknown[] = [cap, fin, missionFold, pendingClear, showCleared ? cleared : null, st && !showCleared ? [st.id, st.goal(s), (st.checks ?? []).map(([l, ok]) => [l, ok(s, seenNow())])] : null, active.map((m) => [m.id, s.missions[m.id], missionProgress(s, m.id)]), [...justChecked], nx ? [nx.title, nx.items, nextOpen, hello, isEn] : null];
  const key = JSON.stringify(items);
  missionBox.hidden = !!placing || (!st && !showCleared && !active.length && !nx && !cap && !fin);
  if (key === missionKey) return;
  missionKey = key;
  if (nx) {
    const line = uxc.nextLine!({
      title: nx.title,
      items: nx.items,
      plain: nx.plain,
      open: nextOpen,
      welcome: hello,
      dot: missionDot(s),
      go: () => nextGo(nx.go),
      toggle: () => {
        nextOpen = !nextOpen;
        renderMissions();
      },
    });
    const list = h('div', 'isl-missions-list');
    list.hidden = !nextOpen;
    for (const m of active) list.append(missionRow(m));
    missionBox.replaceChildren(line, list);
    justChecked = new Set();
    return;
  }
  const head = h('button', 'isl-missions-head');
  head.type = 'button';
  head.append(h('b', '', t('ミッション', 'Missions')), h('span', '', missionFold ? '▸' : '▾'));
  head.addEventListener('click', () => {
    missionFold = !missionFold;
    renderMissions();
  });
  const list = h('div', 'isl-missions-list');
  list.hidden = missionFold;
  if (pendingClear) {
    // 画面を閉じるまでは、チェックだけ付けて待つ（はんこと取り消し線は地図に戻ってから）
    const row = h('div', 'isl-mis is-tut is-waiting');
    row.append(h('span', 'isl-mis-box', '✓'), h('b', 'isl-mis-text', pendingClear.goal));
    for (const label of pendingClear.checks) row.append(h('small', 'isl-mis-check is-on', `✓ ${label}`));
    list.append(row);
  } else if (showCleared && cleared) {
    const row = h('div', 'isl-mis is-tut is-cleared');
    row.append(h('span', 'isl-mis-box', '✓'), h('b', 'isl-mis-text', cleared.goal), h('span', 'isl-mis-stamp', t('クリア！', 'Clear!')));
    for (const label of cleared.checks) row.append(h('small', 'isl-mis-check is-on', `✓ ${label}`));
    list.append(row);
  } else if (st) {
    const row = h('button', `isl-mis is-tut ${cleared ? 'is-new' : ''}`);
    row.type = 'button';
    row.append(h('span', 'isl-mis-box', ''), h('b', 'isl-mis-text', st.goal(s)));
    for (const [label, ok] of st.checks ?? []) {
      const v = ok(s, seenNow());
      const k2 = `${st.id}:${label}`;
      row.append(h('small', `isl-mis-check ${v ? 'is-on' : ''} ${justChecked.has(k2) ? 'is-just' : ''}`, (v ? '✓ ' : '· ') + label));
    }
    const a = actOf(st, s);
    if (a) {
      row.append(h('small', 'isl-mis-go', `${a[0]} ▶`));
      row.addEventListener('click', () => tutGo(a[1]));
    }
    list.append(row);
  }
  if (cap) {
    const row = h('button', 'isl-mis is-capital');
    row.type = 'button';
    row.append(h('span', 'isl-mis-box', cap.act >= 4 ? '✓' : String(cap.act)), h('b', 'isl-mis-text', t(`都の総力戦：${cap.title}`, `Capital showdown: ${cap.title}`)), h('small', 'isl-mis-go', `${cap.text} ▶`));
    row.addEventListener('click', () => openCapital(ctx, money, ctx.showShop!));
    list.append(row);
  }
  if (fin) {
    // 束 Q（W4D）：物語を終えたあとの行（読み返す口。研究ノートの「あゆみ」と同じ一覧を開く）
    const row = h('button', 'isl-mis is-capital');
    row.type = 'button';
    row.append(h('span', 'isl-mis-box', '✓'), h('b', 'isl-mis-text', t('Lime 復興 完了', 'Lime restored')), h('small', 'isl-mis-go', t('物語を「あゆみ」で読み返す ▶', 'Read the story again ▶')));
    row.addEventListener('click', () => openAyumi());
    list.append(row);
  }
  for (const m of active) list.append(missionRow(m));
  justChecked = new Set();
  missionBox.replaceChildren(head, list);
}
/** 受けた依頼の 1 行（受け取れるときは受け取るキー） */
function missionRow(m: ReturnType<typeof activeMissions>[number]): HTMLElement {
  {
    const done = s.missions[m.id] === 'done';
    const row = h('div', `isl-mis ${done ? 'is-done' : ''}`);
    row.append(h('span', 'isl-mis-box', done ? '✓' : ''), h('b', 'isl-mis-text', m.title));
    const pr = missionProgress(s, m.id);
    row.append(h('small', 'isl-dim', pr && !done ? t(`${m.text}（${pr[0]} / ${pr[1]}）`, `${m.text} (${pr[0]} / ${pr[1]})`) : m.text));
    if (done) {
      const claimBtn = btn(
        t(`${rewardText(m)} を受け取る`, `Claim: ${rewardText(m)}`),
        () => {
          if (!claim(s, m.id)) {
            sfx.play('clear');
            ux.buzz?.(12);
            // 受け取った手応え（pixelfx）：押したボタンのまんなかで金の光
            fxAtEl('collect-burst', claimBtn, { palette: FX_PAL.gold, dy: 30 });
            toast(t(`${rewardText(m)} を受け取りました`, `Received: ${rewardText(m)}`));
          }
          save();
          renderAll();
        },
        'is-on',
      );
      row.append(claimBtn);
    }
    return row;
  }
}

/** 束 Q（W2A）：次の一手（p1/nextstep.ts）。打ち手の層の計算は重いので、3 秒に 1 回か、状態が大きく変わったときだけ */
let nextOpen = false;
let nextCache: { at: number; key: string; v: NextStep | null } | null = null;
let welcomeUntil = 0;
let welcomeLine: string | null = null;
function nextNow(): NextStep | null {
  const now = performance.now();
  // planRev()：手を実行した回数・発掘許可の数（束 Q・所見 W5Q2-04。実行のあと・荒れ地でじかに許可を取ったあとに、古い行を残さない）
  const key = [planRev(), s.dig?.sites.reduce((n, x) => n + (x.permit ? 1 : 0), 0) ?? 0, s.tut, s.reports.length, s.flags.learn, s.skills.length, s.staff.length, s.monthPause ? 1 : 0, Math.sign(s.money), s.buildings.length, menu ?? '', sheetOpen() ? 1 : 0, s.capital?.act ?? 0, s.flags.digMeet ?? '', s.digRun ? 1 : 0, s.capital?.duel?.card ?? '', s.capital?.duel?.log.length ?? 0, s.capital?.won ? 1 : 0, s.finale?.done ? 1 : 0, s.cleared ? 1 : 0, s.gateOpen ? 1 : 0, s.land ? 1 : 0, s.buildings.reduce((n, b) => n + (b.owner === 'me' && b.left > 0 ? 1 : 0), 0)].join('|');
  if (nextCache && nextCache.key === key && now - nextCache.at < 3000) return nextCache.v;
  let v: NextStep | null = null;
  try {
    v = nextStep(s);
  } catch (e) {
    console.error(e);
  }
  nextCache = { at: now, key, v };
  return v;
}
/** 次の一手の行を押した：その画面の、その行へ */
function nextGo(g: NextGo | null) {
  if (!g) return;
  sfx.play('tap');
  if (g.k === 'move') return openMove(ctx, g.move, () => renderAll());
  if (g.k === 'learn') return goLearn(g.part);
  if (g.k === 'rescue') return openRescue(ctx, () => goSub('hr', 'side'));
  if (g.k === 'month') return nextMonth();
  if (g.k === 'ranking') return goSub('marketing', 'ranking');
  if (g.k === 'chief') return startPresent();
  if (g.k === 'capital') return openCapital(ctx, money, ctx.showShop!);
  if (g.k === 'ayumi') return openAyumi();
  if (g.k === 'gate') return showGate();
  if (g.k === 'land') return (g.id && uxw.landPick?.(g.id), goSub('strategy', 'land'));
  if (g.k === 'meet') {
    // 発掘との出会いの途中：掘ったあとの段はスキルツリー、その前は光っている荒れ地へ寄って吹き出し（「⛏ 発掘する」）を開く
    if (s.flags.digMeet === 'skill') return openSkills(ctx);
    const k = meetSite();
    const sp = k >= 0 ? wasteSpots(s.sector ?? 'c1')[k] : null;
    if (k >= 0) focusWaste(k);
    if (sp) openPop(sp[0], sp[1]);
    return;
  }
  if (g.k === 'surplus') return void surplusOpen();
  if (g.k === 'capTask') return capTaskOpen(g.dept);
  if (g.k === 'challenge') {
    // 束 Q（W3H の 5 回目）：王者に挑む（次の締めから 3 幕）
    if (s.capital) s.capital.go = true;
    toast(t('次の締めから、王者との 3 か月', 'The champion showdown starts at the next close'));
    save();
    renderAll();
    return;
  }
  if (g.k === 'capIdle') {
    const did = placeIdle(s);
    toast(did.length ? did.join(t(' ／ ', ' / ')) : t('いまは打てない手でした', 'That move is not possible now'));
    save();
    renderAll();
  }
}
/** 束 Q（W5F・所見 W5Q2-06）：都の 2 幕の「社長の手」の画面へ（次の一手の行・都の札の行から。p1/capgo.ts） */
let hireFocus = false;
function capTaskOpen(d: DeptId) {
  closeSheet();
  capTaskGo(d, {
    sub: (m, key) => {
      // （画面は後から読むことがあるので、印は開いたときに消す）
      hireFocus = m === 'hr' && key === 'hire';
      goSub(m, key);
    },
    build: (id) => ctx.build?.(id),
    policy: () => openPolicyView(ctx),
    panel: () => {
      const k = DEPT_SKILLS.general.find((x) => !has(s, x.id));
      if (!k) return false;
      openSkills(ctx, k.id);
      return true;
    },
    dig: () => {
      const mv = planMoves(s, 6).find((m) => m.id === 'dig' || m.go?.k === 'site');
      if (mv) return openMove(ctx, mv, () => renderAll());
      goSub('rnd', 'notes');
    },
  });
}
CAP_GO.task = (d) => capTaskOpen(d);
CAP_GO.move = (m) => openMove(ctx, m, () => renderAll());
/** 束 Q（W3A）：余った資金の行き先の 1 枚（p1/surplusui.ts。月次報告の行のキーからも：notego.ts） */
function surplusOpen() {
  openSurplus(ctx, {
    build: () => {
      buildCat = 'big';
      openBuildTab();
    },
    after: () => (save(), renderAll()),
  });
}
NOTE_GO.surplus = () => surplusOpen();
/**
 * 束 Q（W2A）：2 か月目の「買う人を雇おう」（もとの段 scm・recruit・hire）。研究 → 雇う → 置く の画面へ。
 * 研究：本社を開け（無料）、研究ポイントが足りなければ研究ノートから 1 回だけ足す（もとの段の rpTalk と同じ。行き止まりにしない）
 */
function goLearn(part: ReturnType<typeof learnPart>) {
  if (part === 'skill') {
    if (!hqOpen(s)) openHQ(s);
    const need = rpCost(SKILL.hire) - (s.rp ?? 0);
    if (need > 0 && !s.flags.learnRp) {
      s.flags.learnRp = true;
      s.rp = (s.rp ?? 0) + need;
    }
    save();
    return openSkills(ctx, 'hire');
  }
  if (part === 'hire') return goSub('hr', 'hire');
  return goSub('hr', 'staff');
}
/** 手引きのあと、毎回：「買う人を雇おう」の会話（素材が減ってきた日）・流れの進み（共通基盤の段 scm・recruit・hire） */
function learnTick() {
  if (s.flags.learn === 'go' && hasBuyer(s)) {
    s.flags.learn = 'done';
    save();
  }
  if (learnOn(s) && learnPart(s) !== 'skill' && s.flags.pfTut) pfStep('hire');
  // （計画中にも出すようになったので、月次報告・ほかの画面が開いているあいだは待つ：報告 → ランキングの紹介 → この会話の順）
  if (!learnDue(s) || !tutFree() || talkQ.length || root.querySelector('.isl-talk') || s.digRun || sheetOpen() || reportSoon) return;
  s.flags.learn = 'go';
  save();
  if (s.flags.pfTut) pfStep('scm');
  talk(LEARN_TALK(), t('買う人を雇う', 'Hire a buyer'), () => {
    if (s.flags.pfTut) pfStep('recruit');
    goLearn(learnPart(s));
    renderAll();
  });
}

/** マインちゃんのほめ言葉（上に少しだけ出る） */
function praise(text: string) {
  for (const old of root.querySelectorAll('.isl-praise')) old.remove();
  const e = h('div', 'isl-praise');
  const im = h('img');
  im.src = assetUrl('mch/Image/Characters/navi_ain_cross_01_smile.png');
  im.alt = '';
  const p = h('p');
  p.append(rich(text));
  e.append(im, p);
  root.append(e);
  setTimeout(() => e.remove(), 2600);
}

/** 下の帯の小メニューをコードから開く（チュートリアルの吹き出し・撮影スクリプト用） */
function goSub(m: Menu, key: string) {
  // 段 UI3：まとめた画面の前の key（outlook・pr・bom・side ほか）は、まとめた画面のその部分へ
  const r = resolveSub(m, key, menuDepts(s));
  const x = r ? subsOf(r.m).find((y) => y.key === r.key) : undefined;
  if (!r || !x) return;
  if (!menuDepts(s).includes(r.m)) {
    openDef(x.def, r.part);
    renderAll();
    return;
  }
  menu = r.m;
  openSub(x, r.part);
}

// ---------------------------------------------------------------- チュートリアル（tut.ts の段を進める）

/** この段に入ってから閉じた画面（「見た」の判定は閉じたときにする。読んでいる途中で案内が消えないように） */
let tutSeen = new Set<string>();
let tutOpen: string | null = null;
/** 閉じた画面と、いま開いている画面（ミッションの小さなチェック用） */
const seenNow = () => (tutOpen ? new Set([...tutSeen, tutOpen]) : tutSeen);

// 地図の建物を指さす（チュートリアルで、建物の中を開いてほしいとき）
const pointEl = h('div', 'isl-point', '👈');
pointEl.hidden = true;
function updatePoint() {
  // （発掘との出会いの「荒れ地をタップ」は、荒れ地の上の 👆：updateMarks）
  const what = introPending() ? null : pointOf(tutStep());
  const b = what === 'workshop' ? myWorkshop(s) : what === 'shop' ? myShops(s)[0] : undefined;
  const show = !!b && !placing && !pop && !sheetOpen() && !root.querySelector('.isl-modal');
  setHidden(pointEl, !show);
  if (!show || !b) return;
  const x = ((b.i - b.j) * 100 - cam.x) * cam.zoom + W / 2;
  const y = ((b.i + b.j) * 55 - cam.y) * cam.zoom + H / 2;
  // 建物の右横から指さす（上は施設の吹き出し、右上はミッションと重なるので）
  pointEl.style.left = `${Math.round(x + 95 * cam.zoom)}px`;
  pointEl.style.top = `${Math.round(y - 70 * cam.zoom)}px`;
}
let tutIntro = -1;
/**
 * 束 Q（W2A）：序章（p1/prologue.ts）。場面 p1 → 看板（店の名前）→ 手引きの工房の会話。まだ序章のあいだは true
 * （場面は物語の器が出す：storyCheck。看板の画面はここで開く）
 */
let signUp = false;
const proT0 = performance.now();
function prologueDue(): boolean {
  const st = prologueStage(s, storySeen(s, PRO_SCENE), storyReady(), performance.now() - proT0);
  root.classList.toggle('is-prologue', st === 'wait' || st === 'scene');
  if (st === 'sign' && !signUp && tutFree() && !root.querySelector('.isl-talk')) {
    signUp = true;
    const pick = (name: string) => {
      signUp = false;
      s.storeName = name;
      sfx.play('win', 0.6);
      save();
      const sp = tutSpot(s, 'workshop');
      if (sp) tweenTo(sp[0], sp[1]);
      renderAll();
    };
    if (!uxc.sign) return (pick(defaultName()), true);
    uxc.sign({
      root,
      defaultName: s.storeName || defaultName(),
      fitName,
      nameWidth,
      nameMax: NAME_MAX,
      done: pick,
    });
  }
  return st !== null;
}
/** 束 Q（W2A）：光る空き地の「ここをタップ」（押すとその場で建つ。地図のマスを押しても同じ） */
const spotEl = h('button', 'isl-meet is-tap isl-spot-tap');
spotEl.type = 'button';
spotEl.hidden = true;
spotEl.append(h('span', 'isl-meet-pick', '👆'), h('b', 'isl-meet-say', t('ここをタップ！', 'Tap here!')));
spotEl.addEventListener('click', (e) => {
  e.stopPropagation();
  const sp = mapSpotNow();
  if (sp) quickBuild(sp[0], sp[1]);
});
/** 束 Q（W5F）：手引きのあとの光る空き地へ、カメラを 1 回寄せた（町とマス） */
let setupSeen = '';
function updateSpot() {
  const sp = mapSpotNow();
  // 手引きのあとの光る空き地（都の最初の工房）は、出たときに 1 回だけカメラを寄せる（前は地図の端で半分隠れていた）
  if (sp && !tutStep()?.spot && !tween) {
    const k = `${s.sector ?? ''}:${sp[0]}:${sp[1]}`;
    if (k !== setupSeen) {
      setupSeen = k;
      tweenTo(sp[0], sp[1]);
    }
  }
  // カメラが動いているあいだは出さない（押すつもりの所から逃げない）
  setHidden(spotEl, !sp || sheetOpen() || !!tween);
  if (!sp || spotEl.hidden) return;
  const p = toScreen(sp[0] + 0.5, sp[1] + 0.5);
  spotEl.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y - 70 * cam.zoom)}px) translate(-50%, -100%)`;
}
/** 工房の候補地に立つ看板（店の名前つき。工房が建つまで） */
const signEl = h('div', 'isl-sign-mark');
signEl.hidden = true;
{
  const im = h('img');
  im.src = assetUrl('island/story/sign_1.png');
  im.alt = '';
  signEl.append(im, h('b'));
}
function updateSign() {
  const st = tutStep();
  const sp = st?.id === 'workshop' && s.storeName && !placing ? tutSpot(s, 'workshop') : null;
  setHidden(signEl, !sp);
  if (!sp) return;
  const b = signEl.querySelector('b')!;
  if (b.textContent !== s.storeName) b.textContent = s.storeName ?? '';
  const p = toScreen(sp[0] + 0.5, sp[1] + 0.5);
  signEl.style.transform = `translate(${Math.round(p.x + 30 * cam.zoom)}px, ${Math.round(p.y - 150 * cam.zoom)}px)`;
}
/** 束 Q（W2A）：段に入ったときの 1 手を済ませた段・出した「会話で決める 1 手」 */
let tutEntered = -1;
let tutEnteredAt = 0;
const tutActs = new Set<string>();
/** クリアの手ごたえを見せてから、次の会話を出す */
let tutIntroAfter = 0;
/** クリアしたが、まだ手ごたえを見せていない段（画面を開いているあいだにクリアしたとき） */
let pendingClear: { goal: string; checks: string[]; praise?: string; focus?: 'workshop' | 'shop' } | null = null;
/** クリアの手ごたえを見せる長さ（建物へ寄るときは少し長く） */
const CELEBRATE_MS = 2200;

/** 自分の工房・お店へカメラを寄せる（チュートリアルで、できたものを見せる） */
function focusOn(what: 'workshop' | 'shop') {
  const b = what === 'workshop' ? myWorkshop(s) ?? s.buildings.find((x) => x.owner === 'me' && x.id === 'workshop') : myShops(s)[0] ?? s.buildings.find((x) => x.owner === 'me' && P1B[x.id]?.kind === 'shop');
  if (!b) return;
  const z = innerWidth < 600 ? 0.75 : 1;
  // 建物の絵は基準のマスより上に伸びるので、少し上を真ん中に
  tween = { x0: cam.x, y0: cam.y, x1: (b.i - b.j) * 100, y1: (b.i + b.j) * 55 - 40, t0: performance.now(), z0: cam.zoom, z1: snapZoom(z, DPR), dur: 900 };
}

function tutGo(go: TutGo) {
  if (go === 'build') openBuildTab();
  else if (go === 'workshop' || go === 'shop') {
    // 建物の中の画面は、地図の建物から開いてもらう（次から自分で開けるように）。ここではカメラを寄せて指さすだけ
    closeSheet();
    closePop();
    menu = null;
    sub = null;
    focusOn(go);
  } else if (go === 'staff') goSub('hr', 'staff');
  else if (go === 'hire') goSub('hr', 'hire');
  else if (go === 'hr') pickMenu('hr');
  else if (go === 'ranking') goSub('marketing', 'ranking');
  else if (go === 'buy') goSub('logistics', 'buy');
  else if (go === 'scm') goSub('logistics', 'flow');
  else if (go === 'skills') goSub('strategy', 'tree');
  else if (go === 'spot') {
    const sp = mapSpotNow() ?? (tutStep()?.spot ? tutSpot(s, tutStep()!.spot!) : null);
    if (sp) tweenTo(sp[0], sp[1]);
  } else if (go === 'dig') startTryDig();
  renderAll();
}

/**
 * 束 Q（W2A）：発掘の下見（手引きの段 digTry）。1 か所目の荒れ地を、時計を止めて 3 打の練習 → 本番（残りは最初の 1 打から減る）。
 * 下見のあいだはゲームの時間を止める（1 か月目の締めをまたがない）。正式な許可（役所の手紙）は 2 か月目のまま
 */
function startTryDig() {
  const skip = () => {
    s.flags.digTry = 'done';
    save();
    renderAll();
  };
  if (!s.dig) return skip();
  const k = grantFirst(s);
  const r = k >= 0 ? startRun(s, k) : 'no-site';
  if (typeof r === 'string') return skip();
  r.wait = 3;
  s.flags.digTry = 'run';
  speed = 0;
  save();
  closePop();
  closeSheet();
  menu = null;
  sub = null;
  placing = null;
  sfx.play('dig');
  setBgm('bgmDig');
  openDigPanel();
}

/** 画面の上のマインちゃんの一言。その段に決まった一言が無ければ、いまやることを言う */
function tutTip(screen: string): string | null {
  const k = tutOf(s);
  // 束 Q（W2A）：2 か月目の「買う人を雇おう」の途中は、その画面でいまやること
  if (k >= TUT_DONE && learnOn(s)) return LEARN_TIPS[screen]?.(s) ?? null;
  if (k >= TUT_DONE || !TUT[k]) return null;
  if (tutOpen && tutOpen !== screen) tutSeen.add(tutOpen);
  tutOpen = screen;
  const st = TUT[k];
  const tip = st.tips?.[screen];
  if (tip) return tip(s);
  return st.intro && !actOf(st, s) ? null : st.say(s);
}

const tutFree = () => !placing && !sheetOpen() && !pop && !root.querySelector('.isl-modal');

/** 段の条件を見て進める。新しい段に説明の札があれば、画面が空いたときに出す */
/**
 * 共通基盤へ、チュートリアルの段に着いたことを送る（表は docs/PLATFORM.md・番号は platform.ts の TUT_STEPS）。
 * 手引きつきで最初から始めたセーブだけ（古いセーブ・途中のセーブは送らない）。同じ段はページの中で 1 回
 */
function tutReport(k: number) {
  if (!s.flags.pfTut) {
    if (s.tut !== 0 || s.reports.length > 0 || s.buildings.some((b) => b.owner === 'me' && b.id === 'workshop')) return;
    s.flags.pfTut = true;
    save();
  }
  pfStep('start');
  if (k >= TUT_DONE) {
    pfStep('done');
    return;
  }
  for (let i = 1; i <= k && i < TUT.length; i++) pfStep(TUT[i].id);
}

function tutTick() {
  let k = tutOf(s);
  tutReport(k);
  if (k >= TUT_DONE) {
    sideIntro();
    learnTick();
    return;
  }
  // 束 Q（W2A）：見習い期間の素材は、マインちゃんが頼み足す（1 か月目の作る量を変えない）
  if (keepMats(s)) save();
  if (tour) return;
  if (s.tut !== k) s.tut = k;
  if (tutOpen && !sheetOpen()) {
    tutSeen.add(tutOpen);
    tutOpen = null;
  }
  // 段の条件を満たしたとき、画面を開いたまま説明する（例：工房の設定が終わったら、自動製造の説明）
  const cur = TUT[k];
  if (cur?.sheetTalk && sheetOpen() && !s.flags.craftTalk && !root.querySelector('.isl-modal') && !root.querySelector('.isl-picker') && cur.done(s, tutSeen)) {
    s.flags.craftTalk = true;
    save();
    talk(
      cur.sheetTalk.pages,
      cur.sheetTalk.ok,
      () => {
        closeSheet();
        renderAll();
      },
      { over: true },
    );
    return;
  }
  let moved = false;
  while (k < TUT.length && TUT[k].done(s, tutSeen)) {
    k++;
    moved = true;
    tutSeen = new Set();
  }
  if (moved) {
    const done = TUT[k - 1];
    s.tut = k;
    save();
    // クリアの手ごたえは、地図が見えるとき（画面を閉じたあと）に出す
    pendingClear = { goal: done.goal(s), checks: (done.checks ?? []).map(([l]) => l), praise: done.praise, focus: TUT[k]?.focus };
    if (sheetOpen()) refreshSheet();
  }
  // 地図が見えたら：建物へ寄って、右上のミッションにチェックと取り消し線、音、マインちゃんのひとこと。
  // 一拍おいてから（CELEBRATE_MS）、次の会話へ
  // 建物の吹き出しから開いた画面を閉じたら、吹き出しも閉じて、地図でクリアを見せる
  if (pendingClear && pop && !sheetOpen() && !placing) closePop();
  if (pendingClear && tutFree()) {
    const c = pendingClear;
    pendingClear = null;
    const now = performance.now();
    const hold = c.focus ? CELEBRATE_MS + 900 : CELEBRATE_MS;
    cleared = { goal: c.goal, checks: c.checks, until: now + hold };
    tutIntroAfter = now + hold + 200;
    sfx.play('clear');
    // クリアの手応え（pixelfx）：右上のミッションの「クリア！」のはんこで金の光。重ねるだけ（押す場所は隠さない・待たせない）
    window.setTimeout(() => fxAtEl('collect-burst', missionBox.hidden ? null : (missionBox.querySelector('.isl-mis-stamp') ?? missionBox), { palette: FX_PAL.gold, dy: 30 }), 80);
    if (c.praise) praise(c.praise);
    if (c.focus) focusOn(c.focus);
    setTimeout(() => renderAll(), hold + 250);
  }
  if (pendingClear) return;
  if (k >= TUT.length) {
    if (!tutFree() || performance.now() < tutIntroAfter) return;
    s.tut = TUT_DONE;
    save();
    talk(TUT_END, t('はじめる', 'Let’s go'), () => {
      speed = 1;
      renderAll();
    });
    return;
  }
  const st = TUT[k];
  // 束 Q（W2A）：段に入ったときの 1 手（最初の素材の注文など。何度呼んでも同じ）・⏩ をやって覚える段は時間を止めて待つ
  if (tutEntered !== k) {
    tutEntered = k;
    tutEnteredAt = performance.now();
    if (st.enter) {
      st.enter(s);
      save();
    }
    if (st.holdFF && !s.flags.ffTaught) speed = 0;
    // 光らせる空き地が画面の外なら、見える所まで送る（K-2）
    const sp = st.spot ? tutSpot(s, st.spot) : null;
    if (sp && k > 0) tweenTo(sp[0], sp[1]);
  }
  // 束 Q（W2A）：序章（物語の器の場面 p1 と看板）が先。新しく始めたときだけ
  if (k === 0 && prologueDue()) return;
  // 初売上までの流れを、地図の上で順に見せる（字幕が自動で進む・押すと早送り・とばせる）
  if (st.id === 'firstSale' && !s.flags.tour && tutFree() && performance.now() >= tutIntroAfter) {
    startTour();
    return;
  }
  // 束 Q（W2A）：会話で決める 1 手（任せる → 作る）。会話のあと、条件がそろったら 1 回ずつ
  if (st.acts && tutIntro === k && tutFree() && performance.now() >= tutIntroAfter && !talkQ.length && !root.querySelector('.isl-talk')) {
    const act = st.acts.find((x) => !tutActs.has(`${st.id}:${x.id}`) && x.when(s));
    if (act) {
      tutActs.add(`${st.id}:${act.id}`);
      talk(act.pages, act.ok, () => {
        act.run(s);
        save();
        renderAll();
      });
      return;
    }
  }
  if (st.autoGo && tutIntro !== k && tutFree() && performance.now() >= tutIntroAfter) {
    tutIntro = k;
    const a = actOf(st, s);
    if (a) tutGo(a[1]);
    return;
  }
  if (st.intro && tutIntro !== k && tutFree() && performance.now() >= tutIntroAfter) {
    tutIntro = k;
    // 研究ポイントの説明：最初に持っている RP（マインちゃんの「前の世界の研究ノート」）で、研究パネルを開く
    const pages = [...st.intro.pages];
    if (st.rpTalk) {
      const add = st.rpTalk(s);
      if (add > 0) {
        s.rp = (s.rp ?? 0) + add;
        save();
      }
      const rp = s.rp ?? 0;
      // 最後の 1 枚（「行ってみよう！」＝次にすること）の前に入れる
      pages.splice(Math.max(0, pages.length - 1), 0, { text: RP_LINE(rp), show: 'gift', gift: { icon: '📜', title: `${rp} RP`, note: t('マインちゃんの研究ノート', 'Mine-chan’s research notes') } });
    }
    talk(pages, st.intro.ok, () => {
      if (k === 0 && s.flags.pfTut) pfStep('intro');
      if (st.intro?.run) {
        st.intro.run(s);
        save();
        renderAll();
        return;
      }
      const a = actOf(st, s);
      if (a && !st.lesson) tutGo(a[1]);
      else renderAll();
    });
  }
}

/**
 * 資金が少なくなったら、一度だけマインちゃんが「他店でバイト」を紹介する。
 * 資金が 0 を切っている月は、月に 1 回「立て直す」札（束 Q・R2-04。p1/rescueui.ts）
 */
function sideIntro() {
  if (!tutFree() || !myWorkshop(s)) return;
  if (s.flags.side && s.money < 0 && !root.querySelector('.isl-picker') && rescueDue(s)) {
    save();
    return openRescue(ctx, () => goSub('hr', 'side'));
  }
  if (s.flags.side || s.money > SIDE.rescue) return;
  s.flags.side = true;
  save();
  talk(
    SIDE_LINES().map((text) => ({ text })),
    t('バイトを探す', 'Find work'),
    () => goSub('hr', 'side'),
  );
}

// ---------------------------------------------------------------- 初売上までの流れの案内（①調達 → ②製造 → ③物流 → ④販売。スキップできない）

/** できごとを待つ長さの上限（来なければ先へ） */
const TOUR_WAIT = 45000;

let tourReport: Parameters<typeof showReport>[0] | null = null;
/**
 * 流れの案内の段の進み：
 *   say（はじめの一言。時間は止まる。押すと見守りへ）→ watch（できごとを待つ。時間が進む）→ then（できごとのあとの一言。時間は止まる。押すと次の段）。
 * 待つできごとが無い段は say → then を飛ばして、押すと次の段。
 */
let tour: { k: number; t0: number; ev: number | null; phase: TourPhase; deliver?: { t0: number; dur: number; hero: number; mat: Mat }; last?: number; tap?: HTMLButtonElement; inside?: HTMLElement; due?: number } | null = null;
/** 段 UX1（A-5）：流れの案内に入る前の速さ（終わったら戻す。⏩ で見ていた人が ▶ に戻されない） */
let tourPrevSpeed = 1;
const tourEl = h('div', 'isl-tour');
tourEl.hidden = true;

function startTour() {
  closeSheet();
  closePop();
  menu = null;
  sub = null;
  placing = null;
  tourPrevSpeed = speed > 0 ? speed : 1;
  tour = { k: 0, t0: performance.now(), ev: null, phase: 'say' };
  root.classList.add('is-tour');
  tourEl.hidden = false;
  tourStage();
}

/** 段に入る：カメラを寄せ、速さを決め、一言を出す */
function tourStage() {
  if (!tour) return;
  const st = TOUR[tour.k];
  // お店の中を見せるまでは売らない（売上はレジで払ったときに見せる）
  s.holdSales = st.key !== 'inside' && st.key !== 'end';
  tour.t0 = performance.now();
  tour.ev = null;
  tour.phase = 'say';
  // 一言を読むあいだは時間を止める。字幕は自動で進む（束 Q・W2A。押すと早送り）。見守りに入ると、その段の速さで進む
  speed = 0;
  tour.due = performance.now() + (calmNow() ? 1.2 : 1) * tourCapMs(st.say);
  renderHud();
  if (st.key === 'buy') {
    const mat = (s.slots.find((x) => x.sku)?.sku ? (Object.keys(recipeOf(s.slots.find((x) => x.sku)!.sku!))[0] as Mat) : 'wood') ?? 'wood';
    tour.deliver = { t0: 0, dur: 2500, hero: GUESTS[3] ?? 1004, mat };
    const wh = wholesaler(s);
    if (wh) tween = { x0: cam.x, y0: cam.y, x1: (wh.i - wh.j) * 100, y1: (wh.i + wh.j) * 55 - 40, t0: performance.now(), z0: cam.zoom, z1: snapZoom(innerWidth < 600 ? 0.7 : 0.95, DPR), dur: 900 };
  } else {
    tour.deliver = undefined;
    if (st.key === 'haul') forceHaul(s);
    if (st.key === 'craft' || st.key === 'haul') focusOn('workshop');
    if (st.key === 'look') focusOn('shop');
    if (st.key === 'inside') {
      // 店内の様子を大きく見せる（棚に並べて、お客さんが来て、売れる）
      const shop = myShops(s)[0];
      if (shop) {
        const box = h('div', 'isl-tour-shop');
        // レジの前で払ったら（店員の頭の上に +N GUM）、はじめて「売れた」
        box.append(
          shopScene(s, shop.uid, (yen) => {
            sfx.play('sale');
            tourUnpaid = Math.max(0, tourUnpaid - yen);
            renderHud();
            cheerFirstSale(box, () => tourOn('sold'));
          }),
        );
        tour.inside = box;
      }
    }
    if (st.key === 'end') tour.inside = undefined;
  }
  tourRender();
}

/** 流れの案内：お店に入っていくお客さん（見せるためだけ。売上にはならない） */
function tourGuests(shop: (typeof s.buildings)[number]) {
  const homes = s.buildings.filter((b) => b.owner === 'town' && ['house', 'cottage', 'apartment', 'garage_house', 'japanese_house', 'manor'].includes(b.id));
  const near = homes.sort((a, b) => Math.abs(a.i - shop.i) + Math.abs(a.j - shop.j) - (Math.abs(b.i - shop.i) + Math.abs(b.j - shop.j))).slice(0, 4);
  near.forEach((home, k) => {
    const path = pathOf(doorOf(home), doorOf(shop));
    if (path && path.length > 1) anim.walkers.push({ hero: GUESTS[(k * 3) % GUESTS.length] ?? 1001, path, t0: anim.clock + 400 + k * 900, dur: Math.max(1800, path.length * 260) });
  });
}

function tourOn(ev: TourEv | null, ev2: TourEv | null = null) {
  if (!tour) return;
  const st = TOUR[tour.k];
  if (tour.ev == null && tour.phase === 'watch' && st.wait && (ev === st.wait || ev2 === st.wait)) {
    tour.ev = performance.now();
    // できごとのあとの一言：押すまで時間を止める
    tour.phase = 'then';
    tour.due = performance.now() + tourCapMs(st.then ?? '');
    speed = 0;
    renderHud();
    sfx.play('check');
    tourRender();
  }
}

/** 一言を押した：say → 見守り（時間が進む）、then → 次の段 */
function tourNext() {
  if (!tour) return;
  const st = TOUR[tour.k];
  sfx.play('page');
  if (tour.phase === 'say') {
    const watch = !!st.wait || st.key === 'buy' || st.key === 'look';
    if (!watch) return tourAdvance();
    tour.phase = 'watch';
    tour.t0 = performance.now();
    speed = st.speed;
    if (st.key === 'buy' && tour.deliver) tour.deliver.t0 = performance.now();
    if (st.key === 'look') tourLookStart();
    renderHud();
    tourRender();
    return;
  }
  if (tour.phase === 'then') return tourAdvance();
  // 束 Q（W2A）：見守るあいだに押した：早送り（できごとを待つ段は速さを上げる・時間で待つ段は残りを縮める）
  if (tour.phase === 'watch') {
    if (st.wait) speed = Math.min(8, Math.max(speed, 1) * 2);
    else tour.t0 -= 1500;
    if (tour.deliver) tour.deliver.t0 -= 1500;
    renderHud();
  }
}
/** 次の段へ（最後なら終わり） */
function tourAdvance() {
  if (!tour) return;
  if (tour.k < TOUR.length - 1) {
    tour.k++;
    tourStage();
    return;
  }
  tourEnd();
}
function tourEnd() {
  tour = null;
  anim.spot = null;
  root.classList.remove('is-tour');
  tourEl.hidden = true;
  s.flags.tour = true;
  s.holdSales = false;
  tourUnpaid = 0;
  // 段 UX1（A-5）：案内の前の速さに戻す（1 固定をやめる）
  speed = tourPrevSpeed;
  save();
  renderAll();
  if (tourReport) {
    const r = tourReport;
    tourReport = null;
    showReport(r);
  }
}
/** お店に注目：お店を大きく。お客さんが家からお店へ入っていく */
function tourLookStart() {
  const shop = myShops(s)[0];
  if (!shop) return;
  tween = { x0: cam.x, y0: cam.y, x1: (shop.i - shop.j) * 100, y1: (shop.i + shop.j) * 55 - 40, t0: performance.now(), z0: cam.zoom, z1: snapZoom(innerWidth < 600 ? 1.05 : 1.25, DPR), dur: 1100 };
  tourGuests(shop);
}

/** 毎フレーム：カメラで追いかける・できごとを待つ */
function tourFrame(now: number) {
  if (!tour) return;
  const st = TOUR[tour.k];
  const dtReal = Math.min(100, now - (tour.last ?? now));
  tour.last = now;
  // 束 Q（W2A）：字幕は自動で進む
  if (tour.phase !== 'watch' && tour.due != null && now >= tour.due) {
    tour.due = undefined;
    tourNext();
    return;
  }
  // 一言を読んでいるあいだ（say・then）は、何も進めない（スポットだけ）
  if (tour.phase !== 'watch') {
    const bld = st.key === 'craft' || st.key === 'haul' ? (tour.phase === 'then' && st.key === 'haul' ? myShops(s)[0] : myWorkshop(s)) : st.key === 'look' || st.key === 'inside' ? myShops(s)[0] : st.key === 'buy' ? wholesaler(s) : null;
    anim.spot = bld && st.key !== 'inside' ? { i: bld.i, j: bld.j, r: 210 } : null;
    dirty = true;
    return;
  }
  // お店に注目しているあいだは、ゲームの時間を止めて、お客さんだけ歩かせる
  if (st.key === 'look') {
    tickAnim(dtReal * 0.8);
    dirty = true;
    const shop = myShops(s)[0];
    if (tour.ev == null && now - tour.t0 > 2400) {
      tour.ev = now;
      tour.phase = 'then';
      tour.due = now + tourCapMs(st.then ?? '');
      sfx.play('check');
      tourRender();
    }
    // 読み終わったら、お店をタップしてもらう（ほかは押せない）
    if (tour.ev != null && shop && tour.tap) {
      const q = { x: ((shop.i - shop.j) * 100 - cam.x) * cam.zoom + W / 2, y: ((shop.i + shop.j) * 55 - 60 - cam.y) * cam.zoom + H / 2 };
      tour.tap.style.left = `${q.x}px`;
      tour.tap.style.top = `${q.y}px`;
    }
    anim.spot = shop ? { i: shop.i, j: shop.j, r: 220 } : null;
    return;
  }
  if (st.key === 'inside') {
    anim.spot = null;
    if (st.wait && tour.ev == null && now - tour.t0 > TOUR_WAIT) tourOn(st.wait);
    return;
  }
  // 荷車・届ける人を追いかける
  let target: [number, number] | null = null;
  if (st.key === 'buy' && anim.buyer) {
    const p = along(anim.buyer.path, anim.buyer.k > 0.5 ? (1 - anim.buyer.k) * 2 : anim.buyer.k * 2);
    target = [p.i, p.j];
  }
  if (st.key === 'haul') {
    const trip = s.trips.find((x) => !x.dropped && myShops(s).some((b) => b.uid === x.to));
    const to = trip ? s.buildings.find((b) => b.uid === trip.to) : null;
    const from = trip ? ((trip.from != null ? s.buildings.find((b) => b.uid === trip.from) : null) ?? myWorkshop(s)) : null;
    if (trip && to && from && tour.ev == null) {
      const path = pathOf(doorOf(from), doorOf(to));
      if (path && path.length > 1) {
        const k = Math.min(1, (1 - (trip.left - acc / dayMs()) / trip.total) * 2);
        const p = along(path, Math.max(0, k));
        target = [p.i, p.j];
      }
    }
  }
  // スポットライト：届ける人・荷車を追い、工房・お店は建物に
  // 物流：荷物をお店に届けたら、そのままお店を映す
  const delivered = st.key === 'haul' && tour.ev != null;
  const bld = st.key === 'craft' || (st.key === 'haul' && !target && !delivered) ? myWorkshop(s) : delivered && !target ? myShops(s)[0] : null;
  if (!target && bld) target = [bld.i, bld.j];
  anim.spot = target ? { i: target[0], j: target[1], r: st.key === 'buy' || (st.key === 'haul' && !bld) ? 150 : 210 } : null;
  if (target && !tween && (st.key === 'buy' || st.key === 'haul')) {
    if (delivered) {
      cam.x += ((target[0] - target[1]) * 100 - cam.x) * 0.08;
      cam.y += ((target[0] + target[1]) * 55 - 40 - cam.y) * 0.08;
    } else {
    cam.x += ((target[0] - target[1]) * 100 - cam.x) * 0.08;
    cam.y += ((target[0] + target[1]) * 55 - 30 - cam.y) * 0.08;
    }
  }
  dirty = true;
  if (st.key === 'buy' && tour.ev == null && now - tour.t0 > 2600) {
    tour.ev = now;
    tour.due = now + tourCapMs(st.then ?? '');
    // 届いた素材：作業台で 2 回作れるぶん（この案内のあいだに、工房が止まらないように）
    const sl = s.slots.find((x) => x.sku);
    if (sl?.sku) for (const [m, q] of Object.entries(recipeOf(sl.sku))) s.mats[m as Mat] = Math.max(s.mats[m as Mat] ?? 0, (q ?? 0) * 2);
    // 届けた人は、卸問屋へ帰っていく
    const ws3 = myWorkshop(s);
    const wh3 = wholesaler(s);
    const back = ws3 && wh3 ? pathOf(doorOf(ws3), doorOf(wh3)) : null;
    if (back && tour.deliver) anim.walkers.push({ hero: tour.deliver.hero, path: back, t0: anim.clock + 200, dur: 2500 / 0.3 });
    tour.deliver = undefined;
    tour.phase = 'then';
    speed = 0;
    renderHud();
    sfx.play('check');
    tourRender();
  }
  if (st.wait && tour.ev == null && now - tour.t0 > TOUR_WAIT) tourOn(st.wait);
}

function tourRender() {
  if (!tour) return;
  const st = TOUR[tour.k];
  const steps = h('div', 'isl-tour-steps');
  // 札は段の名前ごとに 1 つ（④ 販売は「お店に注目」と「店内」の 2 段）
  const labels = [...new Set(TOUR.filter((x) => x.label).map((x) => x.label))];
  for (const label of labels) {
    const idxs = TOUR.map((x, k) => (x.label === label ? k : -1)).filter((k) => k >= 0);
    const on = idxs.includes(tour.k);
    const done = !on && Math.max(...idxs) < tour.k;
    steps.append(h('span', `isl-tour-step ${on ? 'is-on' : done ? 'is-done' : ''}`, label));
  }
  const box = h('div', 'isl-talk-box isl-tour-box');
  const mine = h('img', 'isl-talk-mine');
  mine.src = assetUrl(tour.ev != null ? 'mch/Image/Characters/navi_ain_cross_01_smile.png' : 'mch/Image/Characters/navi_ain_speak_00_talk.png');
  mine.alt = '';
  const text = h('p', 'isl-talk-text');
  text.append(rich(tour.phase === 'then' && st.then ? st.then : st.say));
  const tapShop = st.key === 'look' && tour.phase === 'then';
  // 束 Q（W2A・R3-09）：字幕は自動で進む。押すと早送り・右の「とばす」で見学を終える
  const wait = h('small', 'isl-tour-wait is-click', t('▶▶ タップで早送り', '▶▶ Tap to fast-forward'));
  const skipK = h('button', 'isl-tour-skip', t('とばす', 'Skip'));
  skipK.type = 'button';
  skipK.addEventListener('click', (e) => {
    e.stopPropagation();
    sfx.play('page');
    tourEnd();
  });
  box.append(mine, h('b', 'isl-talk-name', t('マインちゃん', 'Mine-chan')), text, wait, skipK);
  box.classList.add('is-click');
  box.dataset.auto = '1';
  box.addEventListener('click', () => tourNext());
  const parts: HTMLElement[] = [steps];
  // お店に注目：お客さんが入ったら、お店の上に「タップ」の印（ここだけ押せる）
  if (tapShop) {
    const tap = h('button', 'isl-tour-tap');
    tap.type = 'button';
    tap.append(h('span', '', '👆'), h('small', '', t('タップ', 'Tap')));
    tap.addEventListener('click', () => {
      if (!tour) return;
      sfx.play('tap');
      tour.tap = undefined;
      tourAdvance();
    });
    tour.tap = tap;
    parts.push(tap);
  } else if (tour.tap) tour.tap = undefined;
  // 店内の箱（shopScene）は、店内の段に入ったときに 1 回だけ作り、end まで同じものを置いたままにする。
  // 札・吹き出しの文だけを差し替える（作り直すと、お客さんの動き・出てくる演出が最初からになるため）
  for (const el of [...tourEl.children]) if (el !== tour.inside) el.remove();
  if (tour.inside) {
    if (tour.inside.parentElement !== tourEl) tourEl.append(tour.inside);
    tourEl.prepend(...parts);
    tourEl.append(box);
  } else tourEl.append(...parts, box);
}

/**
 * マインちゃんの会話：1 枚 1 メッセージ（1 枚 60 字まで。mine.ts の TALK_MAX）。押すと次の枚、最後の枚は ok のボタン。
 * 開いているあいだは時間が止まる（.isl-modal）。暗幕で、できるのはセリフ送り（タップ・クリック・スペース／Enter）と最後の枚のボタンだけ。
 * 段 UI2：ほかの会話・カード・月次報告・画面が開いているあいだは待って、閉じたら出す（mine.ts の talkWaits）。
 * over：チュートリアルの「画面を開いたままの説明」（画面の上に出す）
 */
const talkQ: { pages: TutPage[]; ok: string; then: () => void; over: boolean }[] = [];
/** いまの画面の様子（会話を待たせるか。mine.ts の TalkUi） */
function uiNow(): TalkUi {
  return {
    talk: !!root.querySelector('.isl-talk'),
    card: !!root.querySelector('.isl-cardm'),
    report: !!root.querySelector('.isl-rp-reveal, .is-report-sheet, .is-dsum'),
    sheet: sheetOpen(),
    modal: titleUp || !!root.querySelector('.isl-modal') || storyCard || performance.now() < autoHoldUntil,
    placing: !!placing,
    tour: !!tour,
    disaster: !!root.querySelector('.isl-disaster'),
    moving,
  };
}
function talk(pages: TutPage[], ok: string, then: () => void, opt: { over?: boolean } = {}) {
  const over = !!opt.over;
  if (talkQ.length || talkWaits(uiNow(), over)) {
    talkQ.push({ pages, ok, then, over });
    return;
  }
  showTalk(pages, ok, then);
}
/** 待たせていた会話を、出せるようになったら出す（毎フレーム） */
function flushTalk() {
  const x = talkQ[0];
  if (!x || talkWaits(uiNow(), x.over)) return;
  talkQ.shift();
  showTalk(x.pages, x.ok, x.then);
}
/** 会話のセリフ送り（スペース・Enter）：いちばん上の会話の「次へ」か、最後の枚のボタン */
const talkKeys = new WeakMap<HTMLElement, () => void>();
/** その枚の上に出す絵（新しい画面の会話へ渡す。今の会話は show() の中で同じ物を作る） */
const talkStage = (pg: TutPage): HTMLElement | null => (pg.show === 'crew' ? crewEl(pg.hero) : pg.show === 'cycle' ? cycleEl() : pg.show === 'gift' ? giftEl(pg.gift) : pg.show === 'make' ? makeEl() : pg.el ? pg.el() : null);
/** 束 Q（W2A・R3-07）：作る物の小さいカード（絵・名前・売値・いまの素材で何回作れるか。数字は 3 つまで） */
function makeEl(): HTMLElement {
  const x = FIRST_SKU;
  const rec = recipeOf(x);
  const n = Math.min(...Object.entries(rec).map(([m, q]) => Math.floor((s.mats[m as Mat] ?? 0) / Math.max(1, q ?? 1))));
  const c = h('div', 'isl-gift');
  c.append(skuIcon(x, 48), h('b', '', t(`センス　売値 ${priceOf(s, x).toLocaleString('en-US')} G`, `Sensu  price ${priceOf(s, x).toLocaleString('en-US')} G`)), h('small', '', t(`いまの素材で ${Number.isFinite(n) ? n : 0} 回作れる`, `Can make ${Number.isFinite(n) ? n : 0} batches now`)));
  return c;
}
function showTalk(pages: TutPage[], ok: string, then: () => void) {
  // 段 UIX3a：新しい画面の会話（話す人が枠の上に立つ・1 字ずつ喋る）
  return uxc.talk!({ root, pages, ok, then, stage: talkStage, keys: (m, fn) => talkKeys.set(m, fn), prep: renderNext });
}

/** 束 Q（W2A・P-4）：見習いの 3 人の一言（R8_story 4-4 の声） */
const CREW_SAY: Record<number, () => string> = {
  10001: () => t('「力仕事ならお任せください！」', '“Leave the heavy lifting to me!”'),
  10002: () => t('「店番は私にお任せください」', '“Please leave the shop to me.”'),
  10003: () => t('「作るの、好きなんですよねえ」', '“I just love making things.”'),
};
/** 前の世界からついてきた 3 人（hero を前に出す） */
function crewEl(hero?: number): HTMLElement {
  const row = h('div', 'isl-crew');
  const role: Record<number, string> = {
    10003: t('手先が器用', 'Handy'),
    10002: t('話し上手', 'Smooth talker'),
    10001: t('力持ち', 'Strong'),
  };
  for (const id of [10003, 10002, 10001]) {
    const c = h('div', `isl-crew-one ${hero == null || hero === id ? '' : 'is-back'} ${hero === id ? 'is-on' : ''}`);
    c.append(heroIcon(id, 72), h('b', '', heroName(id)), h('small', '', role[id]));
    // 束 Q（W2A・P-4）：3 人の札に一言ずつ（枚は増やさない）
    if (hero == null) c.append(h('small', 'isl-crew-say', CREW_SAY[id]?.() ?? ''));
    row.append(c);
  }
  return row;
}

/** お祝いの品（スキル「人材の募集」） */
function giftEl(g?: TutPage['gift']): HTMLElement {
  const c = h('div', 'isl-gift');
  c.append(h('span', 'isl-gift-icon', g?.icon ?? '🎁'), h('b', '', g?.title ?? t('人材の募集', 'Recruiting')), h('small', '', g?.note ?? t('ヒーローを雇えるようになる', 'You can hire heroes')));
  return c;
}

/** ①調達 → ②製造 → ③物流 → ④販売 の図。担当がいる段に ✓ */
function cycleEl(): HTMLElement {
  const row = h('div', 'isl-cycle');
  const on = {
    buy: s.staff.some((x) => x.task === 'buy'),
    craft: s.slots.some((sl) => sl.worker != null && !!sl.sku),
    haul: s.staff.some((x) => x.task === 'transport'),
    sell: myShops(s).some((b) => s.shops[b.uid].staff != null || s.shops[b.uid].part > 0),
  };
  const items: [keyof typeof on, string, string, HTMLElement][] = [
    ['buy', t('① 調達', '① Buy'), t('素材を買う', 'Buy materials'), matIcon('wood' as Mat, 36)],
    ['craft', t('② 製造', '② Craft'), t('工房で作る', 'Craft'), skuIcon('Sensu:C', 36)],
    ['haul', t('③ 物流', '③ Haul'), t('お店へ運ぶ', 'Deliver'), h('span', 'isl-cycle-emoji', '🛒')],
    ['sell', t('④ 販売', '④ Sell'), t('お店で売る', 'Sell'), h('span', 'isl-cycle-emoji', '💰')],
  ];
  items.forEach(([k, name, note, icon], i) => {
    const c = h('div', `isl-cycle-step ${on[k] ? 'is-on' : ''}`);
    c.append(icon, h('b', '', name), h('small', '', note));
    if (on[k]) c.append(h('span', 'isl-cycle-ok', '✓'));
    row.append(c);
    if (i < items.length - 1) row.append(h('span', 'isl-cycle-arrow', '▶'));
  });
  return row;
}

/**
 * 地図の吹き出し（段 UI2：チュートリアルと、発掘との出会いの「押す場所」の案内だけ。mine.ts の bubbleKind）。
 * 2 か月目からのほかの助言（月末ポーズの「次の月へ」・販売の詰まり・依頼・税・発掘の助言など）は出さない。
 * 詰まりは上の帯の「詰まり」の札（chipOf）、次の一手はヒーローの提案のカード（段 UI1）、月末ポーズは懐中時計のボタンの光りで知らせる
 */
function tutorial(): { text: string; action?: [string, () => void] } | null {
  // 古いセーブ（tut の無いもの）も tutOf で見る
  const kind = tutOf(s) < TUT_DONE ? 'tut' : bubbleKind(s);
  if (kind === 'tut') {
    const st = TUT[tutOf(s)];
    if (!st) return null;
    // 束 Q（W2A）：会話のキーで済む段・自分で進む段は、吹き出しを出さない（同じことを 2 か所で言わない：R3-12）。
    // 会話のあとも 6 秒進まなければ、別の道（画面から自分で）として出す
    if ((st.intro?.run || st.enter || st.id === 'firstSale' || st.id === 'wsWait') && performance.now() - tutEnteredAt < 6000) return null;
    if (st.id === 'firstSale' || st.id === 'wsWait' || st.enter) return null;
    // 下の帯のタブ → サブタブを自分で押してもらう段：いま押すところを 1 つずつ
    if (st.lesson) {
      const [hm, hk] = hlOf(st, s).split(':') as [Menu, string];
      const subName = hk ? subsOf(hm)?.find((x) => x.key === hk)?.name : undefined;
      if (menu !== hm) return { text: t(`画面の下の「[[${MENU_NAME(hm)}]]」タブを押そう！`, `Tap the [[${MENU_NAME(hm)}]] tab at the bottom!`) };
      if (subName && sub !== hk) return { text: t(`タブの上に出てきた「[[${subName}]]」を押そう！`, `Now tap [[${subName}]] above the tabs!`) };
      return { text: st.say(s) };
    }
    const a = actOf(st, s);
    return { text: st.say(s), action: a ? [a[0], () => tutGo(a[1])] : undefined };
  }
  // 発掘との出会いの途中（光っている荒れ地をタップ → 発掘する → スキルツリーの研究パネル）
  const meet = kind === 'meet' && !s.monthPause ? meetTip(s) : null;
  if (meet) return { text: meet, action: (s.flags.digMeet === 'tap' || s.flags.digMeet === 'open') && !s.digRun ? [t('荒れ地の場所へ', 'To the wasteland'), () => focusWaste(meetSite())] : undefined };
  return null;
}

/** いまの段の会話をまだ出していない（クリアの演出のあいだ）：次の段の吹き出し・光る場所は、会話のあとで出す */
function introPending(): boolean {
  const k = tutOf(s);
  const st = k < TUT_DONE ? TUT[k] : undefined;
  if (!st) return false;
  // 自分で押してもらう段で会話が無いもの（前の段の会話の続き）：クリアの演出と一拍のあいだは、吹き出しと光る場所を出さない
  if (st.lesson && !st.intro && performance.now() < tutIntroAfter) return true;
  if ((!!st.intro || !!st.autoGo) && tutIntro !== k) return true;
  // 束 Q（W2A）：会話で決める 1 手がまだ出ていない（任せる → 作る）：そのあいだは、指さし・吹き出しの別の道を出さない
  return !!st.acts?.some((x) => !tutActs.has(`${st.id}:${x.id}`) && x.when(s));
}

/**
 * 提案・報告のカード（段 UI1）：落ち着いた時に 1 枚ずつ出す（月次報告を閉じたあと・月の途中）。
 * 会話・画面・吹き出し・置くモード・発掘・流れの案内・チュートリアルのあいだは出さない（次の機会に）
 */
let cardCheck = 0;
/** 束 Q（W1C）R6-10：月次報告を次のコマで開く（そのあいだにカード・経営会議を先に出さない） */
let reportSoon = false;
function maybeCard(now: number) {
  if (reportSoon) return;
  if (now - cardCheck < 400) return;
  cardCheck = now;
  flushCardToasts();
  if (titleUp || placing || menu || pop || sheetOpen() || tour || s.digRun || digOpen() || meetPing || tutOf(s) < TUT_DONE || now < autoHoldUntil) return;
  if (root.querySelector('.isl-modal, .isl-rp-reveal, .isl-tour:not([hidden])')) return;
  if (unlockTick()) return; // 束 Q（W3C）：Rare の解放の札（経営会議より先に 1 枚）
  // 段 I2：経営会議（四半期の締めのあと。カードより先に。開いているあいだは時間が止まる）
  if (boardDue(s)) {
    closePop();
    openBoard(ctx, boardHooks());
    return;
  }
  const c = nextPop(s);
  if (!c) return;
  closePop();
  // 段 UI4：初めての使者は、物語の会話（マインちゃんと使者）のあとにカード
  if (meetTalk(c)) return;
  // 段 P2：ヒーローの組み合わせは、掛け合いの会話のあとにカード
  if (c.src === 'duo' && c.duo && !c.duo.told && duoPages(c.duo).length) {
    c.duo.told = true;
    markSeen(s, c.id);
    talk(duoPages(c.duo), t('どうする？', 'What now?'), () => showCard(ctx, c, { done: cardDone, open: cardOpen }));
    return;
  }
  showCard(ctx, c, { done: cardDone, open: cardOpen });
}
/** 段 I2：経営会議の画面の道具（効果音・BGM・閉じたら描き直す） */
const boardHooks = (): BoardHooks => ({
  sfx: (k, gain, rate) => sfx.play(k, gain, rate),
  bgm: setBgm,
  bgmNow: () => bgmKey,
  done: () => {
    save();
    renderAll();
  },
});
/** 段 UI4：初めての使者の物語の会話（まだ見ていなければ出して true。会話のあとにカード） */
function meetTalk(c: NonNullable<ReturnType<typeof nextPop>>): boolean {
  if (c.src !== 'diplo' || c.dip?.kind !== 'meet') return false;
  const L = diploOf(s).lands.find((x) => x.id === c.dip!.land);
  if (!L || L.told) return false;
  L.told = true;
  markSeen(s, c.id);
  const def = landDef(c.dip.land);
  // 束 Q（W4S）：使者は名前と顔（絵が無いランドは紋）・役人（石田三成の影）は顔つき
  const ev = ENVOY[c.dip.land];
  const pages: TutPage[] = meetPages(c.dip.land).map((pg) =>
    pg.who === 'envoy'
      ? ev
        ? { text: pg.text, npc: { name: ev.name(), img: ev.img } }
        : { text: pg.text, crest: c.dip!.land, role: t(`${def.name}の使者`, `Envoy of ${def.name}`) }
      : pg.who === 'officer'
        ? { text: pg.text, npc: { name: t('復興局 石田三成', 'Officer Ishida'), img: 12012 } }
        : { text: pg.text },
  );
  storyEmit(s, { k: 'envoy', land: c.dip.land });
  talk(pages, t('話を聞く', 'Hear them out'), () => showCard(ctx, c, { done: cardDone, open: cardOpen }));
  return true;
}
function cardDone() {
  for (const [x, img] of cardToasts.splice(0)) toast(x, img);
  save();
  renderAll();
  refreshSheet();
}
function cardOpen(to: 'tax' | 'ads') {
  if (to === 'tax') openTaxScreen();
  else openAds(ctx);
}
cardNav.done = cardDone;
// 段 UI5a：作業台の作る物を替えたら、棚は自動でついてくる（UI4 の主力のまとめ替えのシートは、この連動に吸収した）。
// 主力にするかは工房の画面の 1 行（「○○のお店に自動で並びます（主力にする）」）で
makeHooks.switched = (_a, b) => {
  if (!shelvesAuto(s) || !myShops(s).length) return;
  ctx.toast(t(`${skuName(b)}を店に並べます`, `${skuName(b)} goes on the shelves as soon as it’s made`));
};
cardNav.open = cardOpen;

function renderAdvisor() {
  advisor.style.display = placing || sheetOpen() || pop || !guideOn || introPending() || (digOpen() && !RAIL.matches) ? 'none' : '';
  const tip = tutorial();
  if (!tip) {
    advisor.hidden = true;
    hiddenTip = '';
    return;
  }
  if (tip.text === hiddenTip) return;
  advisor.hidden = false;
  const p = h('p');
  p.append(rich(tip.text));
  p.addEventListener('click', () => {
    hiddenTip = tip.text;
    advisor.hidden = true;
  });
  bubbleBox.replaceChildren(p);
  if (tip.action) bubbleBox.append(btn(tip.action[0], tip.action[1], 'is-on'));
}

// ---------------------------------------------------------------- システム・お祝い

function modal(title: string, body: string | HTMLElement, actions: [string, () => void, string?][], face = false) {
  const m = h('div', 'isl-modal');
  // 段 UIX1a：窓の共通の器（直接作っている 10 か所も、同じ口を通す）
  ux.modal?.(m, 'plain');
  const box = h('div');
  const row = h('div', 'isl-row');
  for (const [label, on, cls] of actions)
    row.append(
      btn(
        label,
        () => {
          m.remove();
          on();
        },
        cls,
      ),
    );
  const head = h('div', 'isl-row');
  if (face) {
    const im = h('img', 'isl-modal-mine');
    im.src = assetUrl('mch/Image/Characters/navi_ain_cross_01_smile.png');
    im.alt = '';
    head.append(im);
  }
  head.append(h('h2', '', title));
  box.append(head, typeof body === 'string' ? h('p', '', body) : body, row);
  m.append(box);
  root.append(m);
}

/**
 * システムの画面（設定・進行速度・セーブ・テスト）。ほかの事業と同じく札で開くので、サブタブで切り替えられる。
 * buttons は描き直すたびに作り直す（押したあとの表示が変わるため）
 */
function sysSheet(title: string, note: string, buttons: () => [string, () => void, string?][], extra?: (body: HTMLElement) => void) {
  openSheet(ctx, title, (body) => {
    body.append(h('p', 'isl-dim', note));
    const list = h('div', 'isl-sys-list');
    for (const [label, on, cls] of buttons())
      list.append(
        btn(
          label,
          () => {
            on();
            refreshSheet();
            renderAll();
          },
          cls,
        ),
      );
    body.append(list);
    extra?.(body);
  });
}

/** 演出の強さの名前と説明（段 FX2） */
const FX_LEVEL_NAME: Record<FxLevel, () => string> = { full: () => t('ふつう', 'Normal'), calm: () => t('控えめ', 'Subtle'), off: () => t('なし', 'Off') };

function openSettings(at: ScreenId | null = null) {
  // 段 UIX4r：スイッチ・つまみの設定の札（段 UIX5a で、前のキーの列の札は外した。束 R・R6a：行の一覧 → 説明の窓）
  return openSettingsUx(at);
}

/**
 * 段 UIX4r：設定の札（段 UIX5a まであった前のキーの列と同じ項目・同じ押した先。字の切り替えの代わりにスイッチ・つまみ・選びのキー）。
 * 束 R（R6a）：1 段目は行の一覧（ことば・案内・音・見え方・演出・地図・速さ・セーブ）。押すと、その設定の説明の窓。
 * 地図の表示（mapsetui.ts）・進行速度・セーブは、前は別の部分（サブタブ）だった
 */
function openSettingsUx(at: ScreenId | null = null) {
  const done = () => renderAll();
  const crowd = (k: string) => {
    crowdLevel = Math.max(0, CROWD_LEVELS.findIndex((x) => x.key === k));
    try {
      localStorage.setItem(CROWD_KEY, CROWD_LEVELS[crowdLevel].key);
    } catch {
      // 保存できなくても切り替える
    }
    toast(t(`人通り：${CROWD_LEVELS[crowdLevel].name}`, `Crowd: ${CROWD_LEVELS[crowdLevel].name}`));
    done();
  };
  let first = at === 'mapset' || at === 'pace' || at === 'save' ? at : null;
  openSheet(ctx, t('設定', 'Settings'), (body) => {
    const v = uxVol();
    const self = selfDecideRows(s, save).map((x) => ({ ...x, note: undefined }));
    const pace = s.pace ?? 1;
    uxr.settings!(body, {
      open: first,
      groups: [
        {
          id: 'lang',
          title: t('ことば', 'Language'),
          ico: 'globe',
          value: isEn ? 'English' : '日本語', // i18n-ja
          rows: [{ k: 'seg', id: 'lang', label: t('言語', 'Language'), opts: [{ value: 'ja', label: '日本語' }, { value: 'en', label: 'English' }], value: isEn ? 'en' : 'ja', set: (x) => setLang(x === 'en' ? 'en' : 'ja') }], // i18n-ja
        },
        {
          id: 'guide',
          title: t('案内', 'Guide'),
          ico: 'person',
          on: guideOn,
          lines: self.length ? [t('切にすると、小さな提案は部長が実行する。', 'When off, heads carry out small proposals.')] : undefined,
          rows: [
            {
              k: 'switch',
              id: 'guide',
              label: t('マインちゃんの案内', 'Mine-chan’s guide'),
              value: guideOn,
              set: (x) => {
                guideOn = x;
                try {
                  localStorage.setItem(GUIDE, guideOn ? 'on' : 'off');
                } catch {
                  // 保存できなくても切り替える
                }
                done();
              },
            },
            ...self,
            ...(platformOn()
              ? [
                  {
                    k: 'key' as const,
                    id: 'chat',
                    label: t('全体チャット', 'Open the chat'),
                    fn: () => {
                      closeSheet();
                      openChat();
                    },
                  },
                ]
              : []),
            ...(tutOf(s) < TUT_DONE
              ? [
                  {
                    k: 'key' as const,
                    id: 'tut',
                    label: t('チュートリアルを終える', 'End the tutorial'),
                    fn: () => {
                      s.tut = TUT_DONE;
                      save();
                      refreshSheet();
                      renderAll();
                    },
                  },
                ]
              : []),
          ],
        },
        {
          id: 'sound',
          title: t('音', 'Sound'),
          ico: 'note',
          value: v.mute ? t('消音', 'Muted') : String(v.bgm),
          rows: [
            { k: 'fader', id: 'bgm', label: 'BGM', value: v.bgm, max: 10, set: (n) => uxSetVol({ bgm: n }) },
            { k: 'fader', id: 'se', label: t('効果音', 'Effects'), value: v.se, max: 10, set: (n) => (uxSetVol({ se: n }), uxSfx('deposit')) },
            { k: 'fader', id: 'amb', label: t('環境音', 'Ambience'), value: v.amb ?? 6, max: 10, set: (n) => uxSetVol({ amb: n }) },
            { k: 'switch', id: 'mute', label: t('消音', 'Mute'), value: v.mute, on: t('消音', 'Muted'), off: t('鳴らす', 'On'), set: (x) => uxSetVol({ mute: x }) },
          ],
        },
        { id: 'look', title: t('見え方', 'Display'), ico: 'eye', value: `${uxPrefs.text}%`, rows: [], more: (b) => ux.settings?.(b, 'look') },
        {
          id: 'fx',
          title: t('演出', 'Effects'),
          ico: 'star',
          value: FX_LEVEL_NAME[fxLevel()](),
          lines: [t('重いときは人通りを少なく。', 'If the game feels slow, lower the crowd.')],
          rows: [
            {
              k: 'seg',
              id: 'fx',
              label: t('演出', 'Effects'),
              opts: FX_LEVELS.map((x) => ({ value: x, label: FX_LEVEL_NAME[x]() })),
              value: fxLevel(),
              set: (x) => {
                const next = x as FxLevel;
                setFxLevel(next);
                toast(t(`演出：${FX_LEVEL_NAME[next]()}`, `Effects: ${FX_LEVEL_NAME[next]()}`));
                if (next !== 'off') fxAtEl('collect-burst', document.querySelector('.uxr-set-info [data-set="fx"]'), { palette: FX_PAL.gold, dy: 30 });
                done();
              },
            },
            { k: 'seg', id: 'crowd', label: t('人通り', 'Crowd'), opts: CROWD_LEVELS.map((x) => ({ value: x.key, label: x.name })), value: CROWD_LEVELS[crowdLevel].key, set: crowd },
          ],
          more: (b) => ux.settings?.(b, 'fx'),
        },
        {
          id: 'mapset',
          title: t('地図', 'Map'),
          ico: 'compass',
          rows: MAPSET_ITEMS.map((it) => ({
            k: 'switch' as const,
            id: `map-${it.key}`,
            label: it.name(),
            value: !mapSetLocked(s, it.key) && mapSetOn(s, it.key),
            locked: mapSetLocked(s, it.key),
            set: () => {
              if (mapSetLocked(s, it.key)) return;
              toggleMapSet(s, it.key);
              save();
              dirty = true;
            },
          })),
        },
        {
          id: 'pace',
          title: t('速さ', 'Speed'),
          ico: 'ff',
          value: t(`${pace} 倍`, `${pace}×`),
          lines: [t('速くするには、経営の枝のスキルが要る。', 'Faster speeds need Operations skills.')],
          rows: [
            {
              k: 'seg',
              id: 'pace',
              label: t('進行速度', 'Game speed'),
              opts: PACES.map((x) => ({ value: String(x.v), label: x.v === 1 ? t('標準', 'Normal') : t(`${x.v} 倍`, `${x.v}×`) })),
              value: String(pace),
              lock: PACES.filter((x) => x.skill && !s.skills.includes(x.skill)).map((x) => String(x.v)),
              onLock: () => toast(t('スキルツリー「経営」で解放', 'Unlock it in the Operations skills')),
              set: (x) => {
                s.pace = Number(x);
                save();
                done();
              },
            },
          ],
        },
        {
          id: 'save',
          title: t('セーブ', 'Save'),
          ico: 'book',
          lines: [t('進み具合はこのブラウザに自動で残る。', 'Progress is saved in this browser automatically.')],
          // 束 Q（R4-15）：会社が消える操作は、危ない操作の見た目（赤）。押すと確かめの窓
          rows: [{ k: 'key', id: 'restart', label: t('最初から', 'Start over'), danger: true, confirm: t('いまの会社は消えます。', 'Your current company will be lost.'), fn: () => restart() }],
        },
      ],
    });
    first = null;
  });
}

function restart() {
  s = newP1();
  storyClear();
  selected = null;
  placing = null;
  closePop();
  closeSheet();
  menu = null;
  sub = null;
  save();
  speed = 1;
  renderAll();
}

function openTest() {
  sysSheet(t('テスト用', 'Test tools'), t('?test=2 のときだけ出ます。', 'Shown only with ?test=2.'), () => [
    [t('資金 +50,000', 'Funds +50,000'), () => (s.money += 50000)],
    [
      t('工事をすべて終える', 'Finish all construction'),
      () => {
        for (const b of s.buildings) if (b.owner === 'me' && b.left > 0) b.left = 1;
        advance(1);
      },
    ],
    [t('1 か月進める', 'Advance a month'), () => advance(daysToClose(s))],
    [t('カリスマ +10', 'Charisma +10'), () => (s.charismaBonus = (s.charismaBonus ?? 0) + 10)],
    [
      t('士気を下げる（雇った人 1 人・次の日に辞めたい）', 'Lower morale (one hire, wants to quit tomorrow)'),
      () => {
        const st = s.staff.find((x) => ![10001, 10002, 10003].includes(x.hero) && x.quit == null) ?? s.staff.find((x) => x.quit == null);
        if (!st) return;
        st.morale = 10;
        st.low = MORALE.quit.days;
        advance(1);
      },
    ],
    [t('最初から', 'Start over'), () => restart()],
    [t('自由建築モードへ', 'Free-build mode'), () => location.assign(`${import.meta.env.BASE_URL}?test=2&mode=free`)],
  ]);
}

// ---------------------------------------------------------------- 配置

/** 広い画面（PC）では、事業別メニューを画面の右に縦に並べる。スマホは下の帯のまま */
const RAIL = matchMedia('(min-width: 1000px) and (min-height: 560px) and (orientation: landscape)');
RAIL.addEventListener('change', () => renderAll());
// ---------------------------------------------------------------- つながった地図（隣のセクタ・シームレスな移動・進出・縮小の札）
// docs/ISLAND_PHASE1.md「つながった地図」。関所を開けるまで（s.land が無いあいだ）は何も出さない

/** いちばん縮小したとき：同じ階層の全セクタが画面に入る（いまの最小の 1/3 くらいまで） */
function minZoom(): number {
  if (!s.land) return 0.2;
  const cur = sectorDef(s.land.cur);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const d of layerOf(cur.tier)) {
    const g = gridDelta(cur.id, d.id) ?? [0, 0];
    for (const p of corners(g[0] * s.n, g[1] * s.n, s.n)) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
    }
  }
  const fit = Math.min((W - 24) / (x1 - x0), (H - 180) / (y1 - y0 + 300));
  return Math.max(0.02, Math.min(0.2 / 3, fit));
}
/** 同じ階層の全セクタのまんなか（ワールド座標）。縮小して全体を見るときにカメラを寄せる */
function layerCenter(): { x: number; y: number } | null {
  if (!s.land) return null;
  const cur = sectorDef(s.land.cur);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const d of layerOf(cur.tier)) {
    const g = gridDelta(cur.id, d.id) ?? [0, 0];
    for (const p of corners(g[0] * s.n, g[1] * s.n, s.n)) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
    }
  }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}
/** 縮小して全体に入ったら、階層のまんなかへカメラを寄せる（端のセクタの札が切れないように） */
function centerOverview(wasOv: boolean) {
  if (wasOv || !overviewOn()) return;
  const c = layerCenter();
  if (c) tween = { x0: cam.x, y0: cam.y, x1: c.x, y1: c.y, t0: performance.now() };
}
/** ホイール・「＋／−」で 1 段ずつ */
function zoomStep(dir: 1 | -1) {
  const wasOv = overviewOn();
  const zs = zoomSteps();
  cam.zoom = dir > 0 ? (zs.find((z) => z > cam.zoom + 1e-6) ?? zs[zs.length - 1]) : ([...zs].reverse().find((z) => z < cam.zoom - 1e-6) ?? zs[0]);
  dirty = true;
  if (placing) setGhost(...centerCell());
  centerOverview(wasOv);
}
const zoomBox = h('div', 'isl-zoom');
zoomBox.append(btn('+', () => zoomStep(1)), btn('−', () => zoomStep(-1)));
zoomBox.hidden = true;

// ---------------------------------------------------------------- 段 MAP1：見える化（流れの線・商圏）
// 段 UI10：地図の右下の「🔗 流れ」「❗ 印」「🏪 商圏」と凡例は外し、設定の画面の「🗺 地図の表示」（mapsetui.ts）で切り替える
/** 流れの線（既定オン。flags に覚える。チュートリアルの流れの案内では強制オン） */
const flowOn = () => mapSetOn(s, 'flow') || !!tour;
/** 商圏（既定オフ。置くモードは常に・店を押したときはその店だけ） */
const areaOn = () => mapSetOn(s, 'area');
/** いま地図に重ねるもの（毎フレーム。描くデータは mapviz.ts で memo） */
function vizNow(): MapViz {
  const selShop = selected != null && !placing ? s.buildings.find((b) => b.uid === selected && b.owner === 'me' && P1B[b.id]?.kind === 'shop') : null;
  return { lines: flowOn(), area: placing ? (P1B[placing.id]?.kind === 'shop' ? { only: null } : null) : areaOn() ? { only: null } : selShop ? { only: selShop.uid } : null, heat: placeHeat() };
}

/** 縮小して全体を見ている（1 セクタが画面の幅の 60% 未満） */
const overviewOn = () => !!s.land && s.n * 200 * cam.zoom < W * 0.6;

/** ワールド座標 → 画面 */
const toScreen = (i: number, j: number) => ({ x: ((i - j) * 100 - cam.x) * cam.zoom + W / 2, y: ((i + j) * 55 - cam.y) * cam.zoom + H / 2 });

/** 動かせないとき（ほかの画面・案内・置いている途中） */
const worldBusy = () => !!s.digRun || !!placing || !!tour || sheetOpen() || !!root.querySelector('.isl-modal, .isl-talk, .isl-picker') || tutOf(s) < TUT_DONE;

/** 移れなかったセクタ（中心が出るまで、もう一度は試さない。トーストが続かないように） */
let blockedTo: string | null = null;

/**
 * 出店済みの隣のセクタへ、地図をつないだまま移る。引き出しは出さない。
 * カメラは見た目が変わらないように付け直す（移った瞬間に画面が飛ばない）。
 */
function seamless(to: string): boolean {
  const land = s.land;
  if (!land) return false;
  const fromName = sectorDef(land.cur).name;
  const r = switchSector(s, to);
  if (r.err) {
    blockedTo = to;
    sfx.play('error');
    toast(r.err === 'manager' ? t('セクター長にできるヒーローがいません', 'No hero is free to be the sector head') : r.err === 'busy' ? t('ほかのセクターのセクター長です', 'That hero manages another sector') : t('このセクターへは移れません', 'You cannot move to this sector'));
    return false;
  }
  blockedTo = null;
  const d = camShift(r.delta[0], r.delta[1], s.n);
  cam.x -= d.x;
  cam.y -= d.y;
  gesture.shift(d.x, d.y);
  if (tween) {
    tween.x0 -= d.x;
    tween.x1 -= d.x;
    tween.y0 -= d.y;
    tween.y1 -= d.y;
  }
  // 前のセクタの動き（人・荷車・売上の数字）は捨てる
  anim.walkers = [];
  anim.crowd = [];
  anim.coins.clear();
  anim.plus = [];
  anim.buyer = null;
  closePop();
  selected = null;
  if (r.manager != null)
    toast(
      r.handed
        ? t(`${fromName}のセクター長は${heroName(r.manager)}に`, `${heroName(r.manager)} now heads ${fromName}`)
        : t(`${fromName}のセクター長に${heroName(r.manager)}を指名`, `${heroName(r.manager)} now heads ${fromName} (best available hero)`),
    );
  else if (r.back != null) toast(t(`${heroName(r.back)}が本社の仕事に戻りました`, `${heroName(r.back)} is back at HQ`));
  sfx.play('move');
  save();
  renderAll();
  return true;
}

/** 札・吹き出しから：そのセクタへ移り、カメラをそのセクタの真ん中へ */
function goSector(id: string) {
  const ov = overviewOn();
  if (!seamless(id)) return;
  closeSheet();
  const c = (s.n - 1) / 2;
  tween = { x0: cam.x, y0: cam.y, x1: 0, y1: c * 2 * 55, t0: performance.now(), dur: ov ? 500 : 700 };
}

/** 地図を動かして、画面の中心が隣の出店済みセクタに入ったら移る（境界から 1.5 マス以上入ったら） */
function checkSeamless() {
  if (!s.land || worldBusy()) return;
  const to = enteredSector(s, cam.x, cam.y);
  if (!to) {
    blockedTo = null;
    return;
  }
  if (to !== blockedTo) seamless(to);
}

/** 隣のセクタのマスを押したときの吹き出し */
function openSectorPop(id: string, i: number, j: number) {
  pop = [i, j];
  popSector = id;
  menu = null;
  sub = null;
  placing = null;
  selected = null;
  renderPop();
  centerOn(i, j);
}
function sectorPop(id: string): { title: string; body: HTMLElement } {
  const d = sectorDef(id);
  const st = s.land ? sectorState(s.land, id) : 'cloud';
  const body = h('div', 'isl-pop-body');
  body.append(h('small', 'isl-dim', tierLabel(d.tier)));
  if (d.profile.tag && st !== 'cloud') body.append(h('p', '', d.profile.tag));
  const row = h('div', 'isl-row');
  if (st === 'mine') {
    const b = sectorBadges(s).find((x) => x.id === id);
    if (b?.manager != null) body.append(h('p', 'isl-dim', t(`セクター長：${heroName(b.manager)}`, `Sector head: ${heroName(b.manager)}`)));
    row.append(btn(t(`${d.name}へ移動`, `Go to ${d.name}`), () => goSector(id), 'is-on'));
  } else if (st === 'open') {
    row.append(advanceBtn(id));
    if (letterLocked(s, id)) body.append(h('p', 'isl-warn', letterLockOf(s, id)));
  } else body.append(h('p', 'isl-warn', `🔒 ${needLine(s, d) ?? ''}`));
  if (row.childElementCount) body.append(row);
  uxw.deco?.(body, 'pop');
  return { title: st === 'cloud' ? '???' : d.name, body };
}

/** 「このセクタに進出（入国料 N G）」。資金が足りなければ灰色で「あと N G」 */
function advanceBtn(id: string): HTMLButtonElement {
  const d = sectorDef(id);
  // 調査依頼状が無い（Uncommon 以上）：押せず、理由はボタンの下（edgeEl・sectorPop）
  if (letterLocked(s, id)) {
    const b = btn(t(`このセクターに進出（入国料 ${money(d.fee)}）`, `Expand here (permit ${money(d.fee)})`), () => toast(letterLockOf(s, id)));
    b.disabled = true;
    return b;
  }
  // 会社として初めて上のランクへ（発掘 v2 の 7 段目）：入国料は取らず、先に確認の画面（災害と徴収）
  if (rankUpTier(s, id))
    return btn(t('このセクターに進出（災害と徴収あり）…', 'Expand here (disaster & levy)…'), () => {
      closePop();
      openRankUp(ctx, id);
    }, 'is-on');
  const short = d.fee - s.money;
  const b = btn(short > 0 ? t(`あと ${money(short)}`, `${money(short)} short`) : t(`このセクターに進出（入国料 ${money(d.fee)}）`, `Expand here (permit ${money(d.fee)})`), () => {
    closePop();
    startMove(ctx, id);
  }, short > 0 ? '' : 'is-on');
  b.disabled = short > 0;
  return b;
}

/** 地図の上に浮く札（境界の近くの「このセクタに進出」・縮小したときの状況の札） */
const worldUi = h('div', 'isl-world');
let worldKey = '';
let worldEls: { el: HTMLElement; i: number; j: number; dir?: { dx: number; dy: number } }[] = [];

function badgeEl(b: SectorBadge, mini: boolean): HTMLElement {
  const el = h('button', `isl-wbadge is-${b.state} ${mini ? 'is-mini' : ''}`);
  (el as HTMLButtonElement).type = 'button';
  el.style.setProperty('--tc', TIERS[b.tier].color);
  const gray = b.state === 'cloud' || b.state === 'locked' || b.state === 'soon';
  el.append(h('b', 'isl-wbadge-name', b.state === 'cloud' ? '???' : b.name));
  const row = h('span', 'isl-wbadge-row');
  const sz = mini ? 16 : 26;
  if (b.state === 'here' || b.state === 'mine') {
    // 1 位を 2 か月続けたのに発表がまだ：「👑 発表待ち」（縮小の札は 📜）
    row.append(h('span', `isl-wbadge-rank ${b.crown ? 'is-crown' : ''}`, b.crown ? '👑' : b.wait ? (mini ? '👑📜' : t('👑 発表待ち', '👑 Present')) : b.rank ? t(`${b.rank} 位`, `#${b.rank}`) : '—'));
    for (const x of b.items.slice(0, mini ? 1 : 3)) row.append(skuIcon(x, sz));
    if (b.state === 'here') row.append(h('span', 'isl-wbadge-here', mini ? '📍' : t('📍 いまここ', '📍 Here')));
    else if (b.manager != null) row.append(heroIcon(b.manager, sz));
    // 段 TRADE1b：輸入中の品（相手の町は「→ 品」・いまの町は「📦 品」）。木箱は仮の絵（docs/ISLAND_ART_TODO.md「段 TRADE1b」）
    if (b.feeds?.length) {
      const f = h('span', `isl-feed-badge ${b.state === 'here' ? 'is-in' : 'is-out'}`);
      f.append(h('span', 'isl-feed-crate', b.state === 'here' ? '📦' : '→'));
      for (const x of b.feeds.slice(0, mini ? 1 : 2)) f.append(skuIcon(x, sz));
      if (!mini) f.append(h('small', '', b.state === 'here' ? t('輸入中', 'Importing') : t('輸入中の品', 'Exporting')));
      el.append(row);
      el.append(f);
      if (!mini && b.lastRev != null && !gray) el.append(h('small', 'isl-wbadge-rev', t(`先月 ${money(b.lastRev)}`, `Last month ${money(b.lastRev)}`)));
      el.addEventListener('click', () => badgeClick(b));
      uxw.deco?.(el, 'badge');
      return el;
    }
  } else if (b.state === 'open' && letterLocked(s, b.id)) row.append(h('span', 'isl-wbadge-note', mini ? '🔒' : letterLockOf(s, b.id)));
  else if (b.state === 'open') row.append(h('span', 'isl-wbadge-note', mini ? t('未進出', 'New') : t(`未進出・入国料 ${money(b.fee)}`, `Not yet · permit ${money(b.fee)}`)));
  else row.append(h('span', 'isl-wbadge-note', mini ? '🔒' : `🔒 ${needLine(s, sectorDef(b.id)) ?? ''}`));
  el.append(row);
  if (!mini && b.lastRev != null && !gray) el.append(h('small', 'isl-wbadge-rev', t(`先月 ${money(b.lastRev)}`, `Last month ${money(b.lastRev)}`)));
  el.addEventListener('click', () => badgeClick(b));
  // 段 UIX3w：絵文字をドットの絵に（見た目は CSS の着せ替え）
  uxw.deco?.(el, 'badge');
  return el;
}
function badgeClick(b: SectorBadge) {
  if (b.state === 'mine') goSector(b.id);
  else if (b.state === 'open' && letterLocked(s, b.id)) toast(letterLockOf(s, b.id));
  else if (b.state === 'open') openSectorCard(b.id);
  else if (b.state === 'here') {
    const c = (s.n - 1) / 2;
    tween = { x0: cam.x, y0: cam.y, x1: 0, y1: c * 110, t0: performance.now(), z0: cam.zoom, z1: homeZoom(DPR, innerWidth < 600), dur: 600 };
  } else toast(needLine(s, sectorDef(b.id)) ?? '');
}

/**
 * 隣のセクタの境界の雲の上の町の名前（段 UI4・追加の要望）：ふだんは出さず、画面の中心が境界に近づいたら（world.ts の edgeNear）ふわっと出す。
 * 文字の札だけ（金色のボタンにしない）。押すと町の詳細と進出のポップアップ（openSectorCard）
 */
function edgeEl(id: string): HTMLElement {
  const d = sectorDef(id);
  const st = s.land ? sectorState(s.land, id) : 'cloud';
  const el = h('button', `isl-wname is-${st}`);
  (el as HTMLButtonElement).type = 'button';
  el.style.setProperty('--tc', TIERS[d.tier].color);
  el.append(h('span', 'isl-wedge-tier', d.tier), h('b', '', st === 'cloud' ? '???' : d.name));
  if (st === 'mine') el.append(h('small', '', '▶'));
  else if (st !== 'open') el.append(h('small', '', '🔒'));
  uxw.deco?.(el, 'badge');
  el.addEventListener('click', () => openSectorCard(id));
  return el;
}
/** 町の名前を押したポップアップ（UI1 のカードの形）：名前・ランク・ひと言・他社の数・需要の多い商品・入国料と「進出する」「閉じる」 */
function openSectorCard(id: string) {
  root.querySelector('.isl-sectm')?.remove();
  closePop();
  const d = sectorDef(id);
  const st = s.land ? sectorState(s.land, id) : 'cloud';
  const adv = advanceOf(s, id);
  const facts = sectorFacts(id);
  // 段 UIX3w：管制卓の窓へ（中身と進出の動きは同じ）
  if (uxw.sectorCard) {
    sfx.play('page');
    return uxw.sectorCard({
      host: root,
      id,
      state: st,
      kind: adv.k,
      fee: adv.fee,
      money: s.money,
      why: adv.k === 'letter' ? letterLockOf(s, id) : adv.k === 'locked' ? (needLine(s, d) ?? '') : '',
      rivals: facts.rivals,
      hot: facts.hot.map((k) => ({ icon: skuIcon(`${k}:C` as SkuT, 24), name: PRODUCT[k]?.name ?? k })),
      go: () => advanceGo(adv.k, { go: () => goSector(id), move: () => startMove(ctx, id), rankup: () => openRankUp(ctx, id) }),
    });
  }
}

/** 浮く札を作り直し（中身が変わったときだけ）、カメラに合わせて動かす */
function placeWorldUi() {
  const land = s.land;
  // 段 UX1（B-6）：ズームの ＋／− は最初の町でも出す（ホイール・ピンチのほかに拡大の手段が無かった）
  zoomBox.hidden = !!placing || digOpen();
  if (!land || worldBusy()) {
    worldUi.hidden = true;
    return;
  }
  const ov = overviewOn();
  const n = s.n;
  const c = (n - 1) / 2;
  const sw = n * 200 * cam.zoom;
  const mini = sw < 240;
  let key: string;
  let items: { id: string; i: number; j: number; dir?: { dx: number; dy: number }; make: () => HTMLElement }[];
  if (ov) {
    const bs = sectorBadges(s);
    key = `ov|${mini}|${JSON.stringify(bs)}|${Math.round(s.money)}|${s.letters.join()}`;
    items = bs.map((b) => ({ id: b.id, i: b.delta[0] * n + c, j: b.delta[1] * n + c, make: () => badgeEl(b, mini) }));
  } else {
    const w = worldOf(s);
    const adj = (w?.regions ?? []).filter((r) => r.adj);
    key = `edge|${land.cur}|${land.mine.join()}|${adj.map((r) => r.id).join()}|${Math.round(s.money)}|${s.letters.join()}`;
    // 隣のセクタ側の外周 3 マスの真ん中
    const mid = (STRIP - 1) / 2;
    items = adj.map((r) => {
      const [li, lj] = r.dx === 1 ? [mid, c] : r.dx === -1 ? [n - 1 - mid, c] : r.dy === 1 ? [c, mid] : [c, n - 1 - mid];
      return { id: r.id, i: li + r.oi, j: lj + r.oj, dir: { dx: r.dx, dy: r.dy }, make: () => edgeEl(r.id) };
    });
  }
  if (key !== worldKey) {
    worldKey = key;
    worldEls = items.map((x) => ({ el: x.make(), i: x.i, j: x.j, dir: x.dir }));
    worldUi.replaceChildren(...worldEls.map((x) => x.el));
  }
  worldUi.hidden = false;
  // 境界の町の名前：画面の中心が境界に近いときだけ（world.ts の edgeNear）
  const center = camCell(cam.x, cam.y);
  for (const x of worldEls) {
    const p = toScreen(x.i, x.j);
    const off = p.x < -40 || p.x > W + 40 || p.y < 40 || p.y > H - 40;
    if (x.dir) x.el.classList.toggle('is-near', !off && edgeNear(n, center, x.dir, [x.i, x.j]));
    x.el.hidden = off;
    if (off) continue;
    // 境界の札は、画面の左右の端で切れないように少し内側へ（縮小の札はセクタの真ん中のまま）
    const hw = ov ? 0 : x.el.offsetWidth / 2;
    // 境界の町の名前は、スマホでは右の「＋／−」ボタンに重ならないように少し内側へ
    const right = W - (root.classList.contains('is-rail') ? foot.getBoundingClientRect().width : 0) - (x.dir && W < 600 ? 64 : 0);
    const px = ov ? p.x : Math.max(hw + 6, Math.min(right - hw - 6, p.x));
    x.el.style.transform = `translate(${Math.round(px)}px, ${Math.round(p.y)}px) translate(-50%, -50%)`;
  }
}

/**
 * 束 Q（W1C）：値が変わったときだけ書く（同じ値を書いても、次に大きさを読んだときにその場でスタイルとレイアウトをやり直させる。
 * layout() は毎日の描き直しで呼ばれ、書く → 読むを 8 回ほど交互にしていた）。インラインの値と比べるので、ほかの所が書いても狂わない
 */
function setVar(e: HTMLElement, k: string, v: string) {
  if (e.style.getPropertyValue(k) !== v) e.style.setProperty(k, v);
}
function setStyle(e: HTMLElement, k: 'bottom' | 'top', v: string) {
  if (e.style[k] !== v) e.style[k] = v;
}
function layout() {
  uxm.lay?.();
  const rail = RAIL.matches;
  root.classList.toggle('is-rail', rail);
  setVar(root, '--rail-w', rail ? `${Math.round(foot.getBoundingClientRect().width)}px` : '0px');
  const top = hud.getBoundingClientRect().bottom + 8;
  // 画面（札）は上の帯の下から下の帯の上まで。まわりに地図が少し見える
  setVar(root, '--hud-h', `${Math.round(top)}px`);
  // 段 N1：テロップは上の帯のすぐ下。地図の上の札（ミッション・トースト・セクタの札）はテロップの下から（--news-h）
  const newsTop = Math.round(hud.getBoundingClientRect().bottom + 4);
  setVar(root, '--news-top', `${newsTop}px`);
  setVar(root, '--news-h', `${newsTop + ticker.el.offsetHeight + 8}px`);
  setVar(root, '--foot-h', rail ? '0px' : `${Math.round(innerHeight - foot.getBoundingClientRect().top)}px`);
  const bottom = rail ? 12 : innerHeight - foot.getBoundingClientRect().top + 8;
  setStyle(advisor, 'bottom', `${bottom}px`);
  // 「次の月に進む」：スマホは下の帯とマインちゃんの吹き出しの上、PC は右の帯の左・下から 24px
  if (!nextBtn.hidden) {
    const advOn = !advisor.hidden && advisor.style.display !== 'none' && advisor.getBoundingClientRect().height > 0;
    const dr = digRect();
    setStyle(nextBtn, 'bottom', `${rail ? 24 : innerHeight - (dr ? dr.top : advOn ? advisor.getBoundingClientRect().top : foot.getBoundingClientRect().top) + 8}px`);
  }
  // 段 UX1（B-3）：建てるバーは下の帯の上（置くモードで下の帯を隠しているときは画面の下から 12px。--foot-h は隠れた帯で狂う）
  if (!placeBox.hidden) {
    const fr = foot.getBoundingClientRect();
    setStyle(placeBox, 'bottom', `${rail || fr.height <= 0 ? 12 : innerHeight - fr.top + 8}px`);
  }
  placeToasts();
  setStyle(selBox, 'top', `${hud.getBoundingClientRect().top}px`);
  placePop();
}
/**
 * トーストの高さ：上の帯の下（建てるモードは選んでいる建物の札の下）。
 * 画面（シート）を開いているときは、その見出しの下へ（見出しと ✕ を隠さない。スマホではパネルの見出しの上に重なっていた）
 */
/** 段 N1：上の帯とテロップの下の端（テロップが隠れているときは上の帯） */
function newsBottom() {
  const r = ticker.el.getBoundingClientRect();
  return r.height && getComputedStyle(ticker.el).visibility !== 'hidden' ? r.bottom : hud.getBoundingClientRect().bottom;
}
function placeToasts() {
  let y = placing ? selBox.getBoundingClientRect().bottom + 8 : newsBottom() + 8;
  // （見出しがトーストより下なら、そのまま）
  // 段 UI3：部門の帯が見出しの下にあれば、その下へ
  // 段 UI5b：重なりは画面の見出し（✕ のある行）で調べ、置くのは部門の帯があればその下へ
  // （前は部門の帯の位置だけで調べたので、見出しの行が上の帯のすぐ下にあると、トーストが見出しに重なっていた：外交の「✔ 引き受ける」）
  const head = root.querySelector('.isl-sheet-head')?.getBoundingClientRect();
  const band = root.querySelector('.isl-sheet-box > .isl-dband')?.getBoundingClientRect();
  if (head && head.top < y + Math.max(40, toasts.offsetHeight)) y = Math.max(y, (band && band.height > 0 && band.top >= head.top ? band.bottom : head.bottom) + 6);
  // 段 UIX1a：新しい画面（入）では、開いている札・窓の中身に重ねない（上の帯の上へ）
  const top = `${Math.round(ux.toastTop?.(y) ?? y)}px`;
  if (toasts.style.top !== top) toasts.style.top = top;
}
function renderAll() {
  dirty = true;
  // 発掘との出会いの最後：スキルツリーを開いたら終わり
  if (s.flags.digMeet === 'skill' && root.querySelector('.isl-tree')) {
    s.flags.digMeet = 'done';
    save();
  }
  // 発掘場のパネルは、ほかの画面（シート・メニュー・建てる）を開いたら閉じる（時間を止める画面と重ねない）
  if (digOpen() && (sheetOpen() || menu || placing || tour)) closeDig();
  root.classList.toggle('is-dig', digOpen());
  if (!titleUp) tutTick();
  renderMissions();
  renderHud();
  renderFoot();
  renderPlace();
  renderAdvisor();
  renderNext();
  layout();
  if (titleUp) return;
  sectorChecks();
  capitalCheck();
  storyCheck();
  deptChecks();
  deptTalk();
  trophyCheck();
  lessonCheck();
  // 撤退した他社の店のシャッター：報告・画面を閉じて地図が見えたら
  if (pendingShutter.length && !root.querySelector('.isl-modal, .isl-rp-reveal') && !sheetOpen()) playShutters();
}
/** 段 UI6：トロフィーの判定（日が変わったか、判定に効く記録が変わったときだけ）。取ったら上に帯と音 */
let trophyKey = '';
function trophyCheck() {
  const key = `${s.day}|${!!s.flags.headEver}|${!!s.flags.landEpic}|${!!s.cleared}|${Object.keys(s.duo?.found ?? {}).length}`;
  if (key === trophyKey) return;
  trophyKey = key;
  const gotTrophies = trophyTick(s);
  trophyQ.push(...gotTrophies);
  if (gotTrophies.length) syncTrophies();
  trophyFlush();
}
/** 取ったトロフィーの帯の順番待ち：そのときのトースト・カード・会話・発掘画面が消えてから 1 つずつ（トーストの列に入れるので、あとのトーストとも重ならない） */
const trophyQ: TrophyDef[] = [];
let trophyWait = 0;
function trophyFlush() {
  if (!trophyQ.length || trophyWait) return;
  // 束 Q（所見 W5Q1-07 の 1・13）：物語の場面・章の題のカード・流れの案内・町への到着のあいだも待つ
  //（題のカードの上にトロフィーの知らせが出て、押すと棚が開いて場面が隠れた。流れの案内の最後の一言にお祝いが重なって読めなかった）
  const scene = storyPlaying || storyCard || !!tour || moving || arriveBusy || talkQ.length > 0 || !!root.querySelector('.uxs-title');
  if (scene || toasts.querySelector('.isl-toast') || holdToasts() || digOpen()) {
    trophyWait = window.setTimeout(() => {
      trophyWait = 0;
      trophyFlush();
    }, 400);
    return;
  }
  const d = trophyQ.shift()!;
  if (cheerTrophy(d, () => ((trophyWait = 0), trophyFlush()))) return void (trophyWait = -1);
  const e = trophyEl(d);
  e.dataset.text = d.id;
  cheerTrophyTap(e);
  toasts.append(e);
  placeToasts();
  sfx.play('win');
  ux.buzz?.([10, 40, 20]);
  trophyWait = window.setTimeout(() => {
    e.remove();
    trophyWait = 0;
    trophyFlush();
  }, 4000);
}
/**
 * 段 S1：受け継いだ教えのお知らせ（画面の中の大事な知らせ。1 つの教えで 1 回）。月の締めで s.lessons.fresh に入ったものを取り出し、
 * トロフィーと同じく、そのときのトースト・カード・会話・発掘画面が消えてから 1 つずつ（押すと教えの図鑑）
 */
const lessonQ: LessonItem[] = [];
let lessonWait = 0;
let lessonMsDay = -1;
let lessonTextTried = false;
/** 束 Q（W4T。R8-14）：月の締めを見分ける鍵（町と報告の数。開いた直後は知らせない） */
let lessonCallKey = '';
function lessonCheck() {
  // 束 Q（W4T）：節目の教え（ふだんは model.ts の step が毎日渡す。古いセーブを開いたときは、ここで、もう過ぎた節目のぶんを渡す）
  if (lessonMsDay !== s.day) {
    lessonMilestones(s, lessonMsDay === -1);
    lessonMsDay = s.day;
  }
  const fresh = s.lessons?.fresh.length ? takeFresh(s) : [];
  lessonQ.push(...fresh.map((hero) => ({ k: 'lesson' as const, hero })));
  // 束 Q（W4T。R8-14）：承認した提案が当たった月は、いちばん当たった 1 人が社長の判断にふれて 1 行（その月に教えを受け取った人は場面で言うので外す）
  const ck = `${s.sector ?? ''}|${s.reports.length}`;
  if (ck !== lessonCallKey) {
    const hit = lessonCallKey ? judgeHit(s, s.reports[s.reports.length - 1], fresh) : null;
    lessonCallKey = ck;
    if (hit) lessonQ.push({ k: 'call', ...hit });
  }
  if (!fresh.length && !lessonQ.length) return;
  if (fresh.length) save();
  lessonFlush();
}
/**
 * 教えのお知らせを 1 つずつ。はじめの 3 つ（lessonsay.ts の BIG_N）は、時間を止めて受け取る場面（偉人の一言 → その人の言葉 → マインちゃんが書き写し、図鑑の頁がめくれる）。
 * 4 つ目からは今までどおりの軽いお知らせ（押すと図鑑）
 */
function lessonFlush() {
  if (!lessonQ.length || lessonWait) return;
  // 進出・到着のひと続きと、待っている物語の場面（都の長との出会い ほか）が終わってから（教えの場面が、出会いの前や災害の前に割りこまない）
  if (arriveBusy || storyPlaying || storyCard || storyWaiting() || toasts.querySelector('.isl-toast') || holdToasts() || digOpen() || root.querySelector('.isl-modal, .isl-rp-reveal')) {
    lessonWait = window.setTimeout(() => {
      lessonWait = 0;
      lessonFlush();
    }, 400);
    return;
  }
  // 人ごとの文と声を読み込んでから出す（読み込む前は型の文になってしまう。読めなかったら、型の文のまま出す）
  if (!lessonTextTried && (!lessonsLoaded() || (!isEn && !voiceReady()))) {
    lessonWait = -1;
    void Promise.all([loadLessons(), loadVoice()])
      .catch(() => undefined)
      .then(() => {
        lessonTextTried = true;
        lessonWait = 0;
        lessonFlush();
      });
    return;
  }
  // 古いセーブを開いて前の節目のぶんを受け取ったときは、過ぎたこととして軽いお知らせだけ（時間を止めない）。
  // 束 Q（W5F・所見 W5Q1-07 の 12）：前は 1 つだけ大きく見せていたので、古いセーブを開くたびに「はじめての制覇、見事です」がまた出た
  const isLate = (h: number) => !!Object.values(s.lessons?.got ?? {}).find((g) => g.hero === h)?.late;
  // 束 Q（W3H）：軽いお知らせが 2 つ以上たまっていたら 1 つにまとめる（p1/lessonq.ts）
  const many = takeLight(lessonQ, (h) => isLate(h) || !(lessonBig(s) && hasLessonPage()));
  if (many) return lessonShow(lessonsPopEl(many, () => openLessons(ctx)), 'lessons');
  const it = lessonQ.shift()!;
  const hero = it.hero;
  const late = it.k === 'lesson' && isLate(hero);
  if (it.k === 'lesson' && lessonBig(s) && hasLessonPage() && !late) {
    // 受け取る場面：声と教えの文を読んでから会話の器へ（会話が閉じるまで、次のお知らせは待つ）
    s.lessons!.big = (s.lessons!.big ?? 0) + 1;
    save();
    lessonWait = -1;
    void Promise.resolve().then(() => {
        const pg = lessonScene(s, hero);
        const n = lessonPageNo(s, hero);
        if (pg[2]) pg[2] = { ...pg[2], el: () => lessonPageEl(hero, n) ?? h('div') };
        cheerSfx('lesson');
        talk(pg, lessonOk(), () => {
          lessonWait = 0;
          lessonFlush();
          // 受け取る場面のあとに待っている物（都の幕の題のカード・物語の場面）を出す（時間が止まっていても）
          renderAll();
        });
      });
    return;
  }
  lessonShow(it.k === 'call' ? callPopEl(hero, it.win, it.call) : lessonPopEl(hero, () => openLessons(ctx, hero)), `${it.k}:${hero}`, it.k === 'call');
}
/** 教えのお知らせを 1 つトーストの列に出して、6.5 秒後に次へ（押したら消して図鑑へ） */
function lessonShow(e: HTMLElement, key: string, call = false) {
  e.addEventListener('click', () => e.remove());
  e.dataset.text = key;
  toasts.append(e);
  placeToasts();
  sfx.play(call ? 'check' : 'levelup');
  lessonWait = window.setTimeout(() => {
    e.remove();
    lessonWait = 0;
    lessonFlush();
    // お知らせのあとに待っている物（都の幕の題のカード ほか）を出す（時間が止まっていても）
    if (!lessonQ.length && inCapital(s)) renderAll();
  }, 6500);
}
/** 段 UI6：初めて部長を任命するとき（候補を選ぶ前）のマインちゃんの一言。画面の上に出す */
headHooks.first = (go) => talk(HEAD_PICK_TALK().map((text) => ({ text })), t('部長を選ぶ', 'Pick a head'), go, { over: true });
/** 部門のお知らせ（新しく開いた部門・理解度の節目。1 回だけ。docs/ISLAND_PHASE1.md「部門」） */
function deptChecks() {
  const had = s.flags.depts?.includes('sales');
  const hadAcct = s.flags.depts?.includes('accounting');
  const hadCs = s.flags.depts?.includes('support');
  const hadLegal = s.flags.depts?.includes('legal');
  const dn = deptNews(s);
  if (!dn.length) return;
  for (const n of dn) news(n);
  // 営業の部門が開いた（Rare の町に初めて進出）：「新しい部門：営業」の演出（マインちゃんの紹介は、到着の案内のあと）
  if (!had && s.flags.depts?.includes('sales')) newDeptBanner('sales');
  // 経理・総務（段 F。Uncommon の町に初めて進出）
  else if (!hadAcct && s.flags.depts?.includes('accounting')) newDeptBanner('accounting');
  // カスタマーサポート（段 G。経理・総務より後に開いたとき＝段 G の前のセーブで Uncommon にいる）
  else if (!hadCs && s.flags.depts?.includes('support')) newDeptBanner('support');
  // 法務（段 H1。Epic の町に初めて進出）：部門の演出と紹介（段 H2 で中身：M&A・契約・特許・争い）
  else if (!hadLegal && s.flags.depts?.includes('legal')) newDeptBanner('legal');
  save();
}
/** 「新しい部門」の演出：画面の真ん中に部門のアイコンと名前（光って消える） */
function newDeptBanner(d: DeptId) {
  if (cheerDept(d)) return;
  const el = h('div', 'isl-newdept');
  el.style.setProperty('--br', DEPT[d].color);
  el.append(h('small', '', t('新しい部門', 'New department')), h('i', '', DEPT[d].icon), h('b', '', DEPT[d].name));
  for (let k = 0; k < 10; k++) {
    const sp = h('i', 'isl-spark');
    sp.style.setProperty('--a', `${k * 36}deg`);
    el.append(sp);
  }
  root.append(el);
  sfx.play('levelup');
  // 段 FX2：部門の色の花火を 1 発（明るい地図の上は縁で読める）。部門の名前に重ねないように、PC は帯の右上・スマホは帯の上の縁ではじける
  const r = el.getBoundingClientRect();
  // 花火は原点ではじける（打ち上げの玉は原点の下から昇る）
  const fx = innerWidth < 600 ? r.left + r.width / 2 : r.right + 20;
  playFx('firework-burst', fx, r.top + (innerWidth < 600 ? 0 : 20), { palette: rampOf(DEPT[d].color), opts: { core: FX_PAL.core }, delay: 250, seed: d.length * 7 });
  setTimeout(() => el.classList.add('is-out'), 2600);
  setTimeout(() => el.remove(), 3200);
}
/**
 * 部門の紹介（マインちゃん。営業・経理と総務・カスタマーサポート・法務。そのランクの町に初めて進出したあと 1 回ずつ）。
 * 段 UI2：到着の案内・災害の演出・移動が終わってから、1 日に 1 つずつ（Uncommon に着いた日に 12 枚続いていた。mine.ts の deptTalkNext）
 */
// ---------------------------------------------------------------- 束 Q（W2B）：物語の場面（器。中身は scenes.ts・決まりは story.ts・docs/STORY.md）

/** 場面を出している途中（題のカード → 会話。そのあいだはほかの場面を出さない） */
let storyPlaying = false;
/** 題のカードを出している途中（画面の束を読むあいだも。ほかの会話を待たせる） */
let storyCard = false;
/** 場面の 1 枚を、会話の 1 枚に（chief：その町の町の長） */
const scenePage = (pg: StoryPage): TutPage => (pg.chief ? { ...pg, who: chiefOf(pg.chief) ?? undefined, role: t('町の長', 'Town head') } : pg);
/** 出す場面が待っているか（見るだけ。印は付けない） */
function storyWaiting(): boolean {
  const tut = tutOf(s);
  return !!storyNext(s, tut < TUT_DONE ? (TUT[tut]?.id ?? null) : null);
}
/** 何も開いていないとき、出す場面があれば出す（renderAll から毎回） */
function storyCheck() {
  if (storyPlaying || talkQ.length || moving || talkWaits(uiNow()) || pendingReset(s)) return;
  const tut = tutOf(s);
  const sc = storyNext(s, tut < TUT_DONE ? (TUT[tut]?.id ?? null) : null);
  if (sc) playScene(sc);
}
/**
 * 場面を出す：題のカード（あれば）→ 会話 → 見たあとに起きること。始まった時点で「見た」にする（とばしても・途中で閉じても）。
 * replay：あゆみ・確かめの口から（記録も、見たあとに起きることも、変えない）
 */
function playScene(sc: StoryScene, o: { replay?: boolean; then?: () => void } = {}) {
  if (o.replay && isFinScene(sc.id)) return finaleReplay(sc.id); // 束 Q（W4D）：終章とエンディングは、短い版で見直す（finaleui.ts）
  storyPlaying = true;
  storyTaken(sc.id);
  if (!o.replay) {
    const d = date(s);
    storyMark(s, sc.id, { day: s.day, sec: s.sector ?? undefined, at: d ? [d.year, d.month, d.day] : undefined });
    save();
  }
  const run = () => {
    storyCard = false;
    talk(sc.pages(s).map(scenePage), sc.ok?.() ?? t('つづける', 'Continue'), () => {
      storyPlaying = false;
      if (!o.replay) {
        try {
          sc.after?.(s);
        } catch (e) {
          console.error(e);
        }
        save();
      }
      o.then?.();
      renderAll();
    });
  };
  if (sc.card && uxc.title) {
    storyCard = true;
    uxc.title({ root, no: sc.card.no(), title: sc.card.title(), bg: assetUrl((catalogRaw as { titleBg: string }).titleBg), done: run });
  } else run();
}
/** 「前」の場面（ランクアップの前など）があれば先に出してから next。無ければすぐ next */
function storyThen(ev: StoryEvent, next: () => void) {
  const sc = storyBefore(s, ev);
  if (!sc) return next();
  // 束 Q（W4S）：同じきっかけの場面が続くときは、並べた順に続けて出す（章の終わり → 次の章の題のカード）
  playScene(sc, { then: () => storyThen(ev, next) });
}
/** あゆみ：見た場面の一覧（研究ノートから）。押すと読み返す */
function openAyumi() {
  uxc.ayumi?.({
    root,
    items: seenList(s).map(({ scene, seen }) => ({
      id: scene.id,
      chapter: chapterName(scene.chapter),
      title: scene.title(),
      date: [seen.sec ? sectorDef(seen.sec).name : '', seen.at ? t(`${seen.at[0]} 年目 ${seen.at[1]} 月 ${seen.at[2]} 日`, `Y${seen.at[0]} M${seen.at[1]} D${seen.at[2]}`) : t('開業準備', 'Before opening')].filter(Boolean).join(t('・', ' · ')),
    })),
    play: (id) => {
      const sc = sceneOf(id);
      if (sc) playScene(sc, { replay: true });
    },
  });
}
storyHooks.ayumi = openAyumi;
finaleInit({ s: () => s, root, save, render: renderAll });
unlockInit({ root, s: () => s, save, free: () => !arriveBusy && !moving && !talkQ.length && !trophyQ.length && trophyWait === 0 && !lessonQ.length && !root.querySelector('.uxw-cel') && !talkWaits(uiNow()) && !needsIntro(s) && !pendingReset(s) && !storyPlaying && !storyCard && !storyWaiting() && !root.querySelector('.isl-modal'), openOrg: () => goSub('hr', 'org'), openPolicy: () => openPolicyView(ctx) }); // 束 Q（W3C） // 束 Q（W4D）：終章「Successor」（入口 startFinale は都の制覇から）

function deptTalk() {
  if (tutOf(s) >= TUT_DONE && unlockTick()) return; // 束 Q（W3C）：Rare の解放の札（unlockui.ts）
  // 段 UI5b：読み込んだときに兼任を外した（役職は 1 人 1 つ）：マインちゃんの一言（会話が出せるときに 1 回）
  if (s.flags.roleFix?.length && tutOf(s) >= TUT_DONE && !talkWaits(uiNow())) {
    const names = s.flags.roleFix.map((id) => heroName(id)).join(t('・', ', '));
    delete s.flags.roleFix;
    save();
    talk([{ text: t(`[[${names}]]が役職を兼ねていたので、1 つだけ残して、ほかの席は[[あなた]]に戻したよ。`, `[[${names}]] held two posts, so I kept one and gave the rest back to [[you]].`) }], t('組織図を見る', 'See the org chart'), () => goSub('hr', 'org'));
    return;
  }
  // 段 UI6：初めて部長を置けるようになった（どこかの部門の理解度 8）：部長を選ぶと操作の仕方が大きく変わることを、先に一言
  const hd = headTalkDue(s);
  if (hd && !talkWaits(uiNow()) && !needsIntro(s) && !pendingReset(s) && (s.flags.talkDay ?? -1) < s.day) {
    s.flags.headTalk = true;
    s.flags.talkDay = s.day;
    save();
    talk(HEAD_OPEN_TALK(hd).map((text) => ({ text })), t('組織図を開く', 'Open the org chart'), () => goSub('hr', 'org'));
    return;
  }
  // 束 Q（W5F・所見 W5Q2-05）：開業準備のまま 30 日たっても工房が無い：マインちゃんが 1 回だけ空き地へ連れていく
  if (prepNudgeDue(s) && !talkWaits(uiNow()) && !needsIntro(s) && !pendingReset(s) && !placing) {
    s.flags.prepNudge = s.sector ?? 'c1';
    save();
    talk([{ text: PREP_NUDGE() }], t('ここに建てる', 'Build here'), () => ctx.build?.('workshop'));
    return;
  }
  const k = deptTalkNext(s, uiNow(), { intro: needsIntro(s), reset: !!pendingReset(s) });
  // 段 K2：2 つ目からの「全社方針の枠 +1」は、マインちゃんでなくトーストで知らせる（到着の案内・災害の演出・移動が終わってから。1 回ずつ）
  if (!k && s.flags.polSlotTalk && !talkWaits(uiNow()) && !needsIntro(s) && !pendingReset(s) && tutOf(s) >= TUT_DONE && slotNews(s)) {
    save();
    toast(t('🎁 全社方針の枠 +1（経営方針で）', '🎁 A free +1 company-policy slot is ready (Strategy → Policies)'));
  }
  if (!k) return;
  s.flags.talkDay = s.day;
  if (k === 'foot') {
    // 段 UI5b：下の帯がグループの帯になった。会話のあと、人事の入っているグループ（管理）を光らせる（自分で押してもらう）
    s.flags.footTalk = true;
    save();
    talk(FOOT_TALK().map((text) => ({ text })), t('OK', 'OK'), () => {
      footGuide = DEPT.hr.group;
      footGuideAt = performance.now();
      renderAll();
    });
  } else if (k === 'polKnow' || k === 'polSlot') {
    // 段 K：石板のノウハウ・全社方針の枠 → 方針の画面
    if (k === 'polKnow') s.flags.polKnowTalk = true;
    else {
      s.flags.polSlotTalk = true;
      slotNews(s);
    }
    save();
    talk((k === 'polKnow' ? KNOW_TALK() : SLOT_TALK(slotsOf(s) + 1)).map((text) => ({ text })), t('方針を見る', 'See policies'), () => openPolicyView(ctx));
  } else if (k === 'budget') {
    // 段 I1：予算で任せるの紹介 → 予算と部門の画面
    s.flags.budgetTalk = true;
    save();
    talk(BUDGET_TALK().map((text) => ({ text })), t('予算を開く', 'Open budgets'), () => goSub('strategy', 'budget'));
  } else if (k === 'sales') {
    s.flags.salesTalk = true;
    save();
    talk(SALES_INTRO().map((text) => ({ text })), t('営業を開く', 'Open Sales'), () => goSub('sales', 'area'));
  } else if (k === 'acct') {
    s.flags.acctTalk = true;
    save();
    talk(ACCT_INTRO().map((text) => ({ text })), t('経理を開く', 'Open Accounting'), () => goSub('accounting', 'tax'));
  } else if (k === 'cs') {
    s.flags.csTalk = true;
    save();
    talk(CS_INTRO().map((text) => ({ text })), t('問い合わせを開く', 'Open inquiries'), () => goSub('support', 'inbox'));
  } else {
    s.flags.legalTalk = true;
    save();
    talk(LEGAL_INTRO().map((text) => ({ text })), t('M&A を開く', 'Open M&A'), () => goSub('legal', 'ma'));
  }
}
const csHooks = () => ({ skills: () => panelsOf('support'), sat: () => openSatScreen(), inbox: () => openInboxScreen(), pr: () => openPrScreen() });
/** カスタマーサポート → 問い合わせ・顧客満足度 */
function openInboxScreen() {
  goSub('support', 'inbox');
}
/** 顧客満足度（段 UI3：問い合わせの画面にまとめた。その部分へ） */
function openSatScreen() {
  goSub('support', 'sat');
}
/** 広報と企業の格（段 UI3：ランキングの画面にまとめた。その部分へ） */
function openPrScreen() {
  goSub('marketing', 'pr');
}
/** 経理 → 税と節税 */
function openTaxScreen() {
  openTax(ctx, { books: () => openBooks(ctx), skills: () => panelsOf('accounting') });
}
/** 法務の画面（M&A・契約・特許・争い）。どの画面からもほかの 3 つへ行ける */
const legalHooks = (): LegalHooks => ({ skills: () => panelsOf('legal'), ma: () => openLegalScreen('ma'), contract: () => openLegalScreen('contract'), patent: () => openLegalScreen('patent'), suit: () => openLegalScreen('suit') });
function openLegalScreen(k: 'ma' | 'contract' | 'patent' | 'suit', rid?: string) {
  if (k === 'ma') openLegalMA(ctx, legalHooks(), rid);
  else if (k === 'contract') openContract(ctx, legalHooks());
  else if (k === 'patent') openPatents(ctx, legalHooks());
  else openSuits(ctx, legalHooks());
}
/** その部門のパネル（スキルツリーのその枝へ） */
function panelsOf(d: DeptId) {
  menu = 'strategy';
  sub = 'tree';
  closeSheet();
  openSkills(ctx, d);
  renderAll();
}
/** 営業の画面（商圏の取り合い）を開く */
function openTradeScreen() {
  openTrade(ctx, {
    areaView: () => {
      closeMenu();
      areaOverlay.on = true;
      renderAreaPill();
      renderAll();
    },
    panels: () => {
      menu = 'strategy';
      sub = 'tree';
      closeSheet();
      openSkills(ctx, 'sales');
      renderAll();
    },
  });
}
/** 地図の商圏の塗り分けを出しているあいだの札（押すと消す）。段 UI10：営業の画面の「地図で商圏を見る」で一時的に出したときだけ、地図の上に小さく「🏪 商圏を表示中 ✕」 */
const areaPill = h('button', 'isl-area-pill');
areaPill.type = 'button';
areaPill.hidden = true;
areaPill.setAttribute('aria-label', t('商圏の表示を消す', 'Hide trade areas'));
areaPill.addEventListener('click', () => {
  areaOverlay.on = false;
  renderAreaPill();
  renderAll();
});
function renderAreaPill() {
  areaPill.hidden = !areaOverlay.on || !s.area;
  if (!s.area) areaOverlay.on = false;
  areaPill.replaceChildren(h('span', '', t('🏪 商圏を表示中', '🏪 Showing trade areas')), h('b', '', '✕'));
}
root.append(worldUi, signEl, spotEl, issueEl, meetEl, chiefEl, hud, ticker.el, sectorPill, areaPill, zoomBox, pointEl, missionBox, tourEl, toasts, advisor, nextBtn, placeBox, popEl, foot, selBox, ghostUi);
resize();
renderAll();
// 束 Q（R7-08）：高さの低い横長では「縦にして遊んでね」の札（出し入れは CSS・出ているあいだは時間を止める）
void import('../uix/screens/rotate').then((m) => m.installRotate());
// 始めたばかりの一覧は、題の画面のあと（startPlay）で開く

// ---------------------------------------------------------------- 地図の操作

/** ホイールと「＋／−」の段。関所を開けたあとは、同じ階層の全セクタが入るところまで縮小できる */
/** 段 MAP1：関所のあと（つながった地図）は、いちばん縮小から 0.25 までを 5 段に（最大と最小しか無かった） */
const zoomSteps = () => {
  const lo = minZoom();
  // R10-04：町の中の段は、1 ドットが端末の整数の画素（か 1/2・1/4）になる値
  const town = crispSteps(DPR);
  return s.land ? landZoomSteps(lo, town) : [...new Set([lo, ...town.filter((z) => z > lo)])].sort((a, b) => a - b);
};
const clampZoom = (z: number) => Math.max(minZoom(), Math.min(2, z));
/** 地図のマスを押した（1 本の指・マウスで canvas を押して、動かさずに離した） */
function tapMap(x: number, y: number) {
  // 発掘作業のあいだは、地図のマスを押しても吹き出しを出さない
  if (s.digRun) return busyDig();
  const [i, j] = pick(cam, W, H, x, y);
  // 束 Q（W2A）：手引きの光る空き地を押すと、その場で建つ
  if (!placing && quickBuild(i, j)) return;
  if (placing) {
    // 置いている建物のマスをもう一度押すと建てる。ほかのマスなら、そこを真ん中にして建物を動かす
    // 段 FACTORY1a：建て替えは、影のマスのどれを押しても建てる（2×2 は 4 マス）
    if ((placing.i === i && placing.j === j) || (placing.up && cells(placeDef(), placing.i, placing.j, placing.dir).some(([x, y]) => x === i && y === j))) tryPlace();
    else if (tutSpotNow()) {
      // 段 UX1（B-1）：チュートリアルの建築中は、光っている場所から動かさない（隣の荒れ地を押して「建てられません」が続いていた）
      sfx.play('error');
      toast(t('光っている場所に建ててみて！', 'Build on the glowing spot!'));
      tweenTo(placing.i, placing.j);
    } else {
      setGhost(i, j);
      tweenTo(i, j);
    }
    return;
  }
  if (menu) {
    menu = null;
    sub = null;
  }
  // つながった地図：隣のセクタのマスは、いまのセクタの操作の対象にしない（そのセクタの小さな吹き出し）
  const reg = worldOf(s)?.at(i, j);
  if (reg) {
    openSectorPop(reg.id, i, j);
    renderAll();
    return;
  }
  // 段 UX1（B-5）：建物の絵は基準のマスより上に伸びるので、空のマスを押したときは画面で手前（南）のマスの建物を選ぶ
  const [ti, tj] = tapTarget(s, i, j);
  // 道路は押しても何も出さない（地図を動かそうとして押してしまうことが多いので）。開いている吹き出しは閉じる
  if (ground(s, ti, tj) === 'road') {
    closePop();
    renderAll();
    return;
  }
  openPop(ti, tj);
  renderAll();
}
/** 段 UI10：地図の指の操作（gesture.ts）。canvas だけでなく、地図の上の印・札・吹き出しの上から始めた指も数える（2 本でピンチ） */
const gesture = mapGesture({
  cam,
  size: () => ({ W, H }),
  clampZoom,
  moved: () => {
    dirty = true;
    if (placing) setGhost(...centerCell());
  },
  tap: (x, y) => tapMap(x, y),
  pinchEnd: (zoom0) => {
    // R10-04：指を離したら、近いくっきりの段へ 0.15 秒で吸いつく（全体表示まで縮めたときはそのまま）
    const zs = snapZoom(cam.zoom, DPR);
    if (zs !== cam.zoom) tween = { x0: cam.x, y0: cam.y, x1: cam.x, y1: cam.y, z0: cam.zoom, z1: zs, t0: performance.now(), dur: 150 };
    // ピンチで全体まで縮小したら、階層のまんなかへ寄せる（はじめから全体だったときは寄せない）
    centerOverview(!!s.land && s.n * 200 * zoom0 < W * 0.6);
  },
  touched: () => {
    tween = null;
  },
});
/** 地図の上に重ねている層（印・札・町の長・手紙・吹き出し）。ここから始めた指もピンチに数える */
const MAP_LAYERS = '.isl-marks, .isl-world, .isl-meet, .isl-chief, .isl-pop';
const onMapLayer = (e: Event) => {
  const el = e.target as Element | null;
  return !!el && (el === canvas || (el instanceof Element && !!el.closest(MAP_LAYERS) && root.contains(el)));
};
const mapXY = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top] as const;
};
// 窓で先に受ける（印や札のボタンが指を受けても、地図の操作に数える）
addEventListener(
  'pointerdown',
  (e) => {
    // R5-04：建てた手応えの動きは、押せば飛ばす
    buildFx.drop.clear();
    buildFx.pop.clear();
    if (!onMapLayer(e)) return;
    const onCanvas = e.target === canvas;
    if (onCanvas) canvas.setPointerCapture(e.pointerId);
    gesture.down(e.pointerId, ...mapXY(e), onCanvas);
  },
  true,
);
addEventListener(
  'pointermove',
  (e) => {
    gesture.move(e.pointerId, ...mapXY(e));
  },
  true,
);
addEventListener(
  'pointerup',
  (e) => {
    gesture.up(e.pointerId, ...mapXY(e));
  },
  true,
);
addEventListener('pointercancel', (e) => gesture.cancel(e.pointerId), true);
// ピンチのあいだと直後は、印・札・吹き出しのボタンを押した扱いにしない
addEventListener(
  'click',
  (e) => {
    if (gesture.quiet() && onMapLayer(e)) {
      e.preventDefault();
      e.stopPropagation();
    }
  },
  true,
);
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoomStep(e.deltaY < 0 ? 1 : -1);
    if (placing) setGhost(...centerCell());
  },
  { passive: false },
);
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.tagName === 'SELECT') return;
  // 段 UI2：会話のあいだは、セリフ送り（スペース・Enter）だけ。ほかのキー（Esc・R・時間の ⏸）は効かない
  const talking = [...root.querySelectorAll<HTMLElement>('.isl-talk')].pop();
  if (talking) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      talkKeys.get(talking)?.();
    }
    return;
  }
  // 流れの案内も、タップで進む一言のときはスペース・Enter で進む
  if (tour) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      tourEl.querySelector<HTMLElement>('.isl-tour-box.is-click')?.click();
    }
    return;
  }
  if (e.key === 'Escape') {
    placing = null;
    closePop();
    closeSheet();
    menu = null;
    sub = null;
    renderAll();
  } else if (e.key === 'r' || e.key === 'R') {
    if (placing) {
      const ok = allowedDirs(s, placing.id, placing.i, placing.j, ignoreOf());
      if (ok.length) placing.dir = ok[(ok.indexOf(placing.dir) + 1) % ok.length];
    } else if (selected != null) turn(s, selected);
    renderAll();
  } else if (e.key === ' ') {
    e.preventDefault();
    speed = speed ? 0 : 1;
    renderHud();
  }
});
addEventListener('visibilitychange', () => {
  if (document.hidden) save();
});

// ---------------------------------------------------------------- 段 UIX1s：新しい音（<html class="is-uxc"> のときだけ鳴る）

/** いまの場面（BGM が替わる）。出ている画面から読むだけ。新しい画面は uxScene() で自分から指定する */
function uxSceneNow(): UxScene {
  if (digOpen() || bgmKey === 'bgmDig') return 'dig';
  if (bgmKey === 'bgmBoard') return 'board';
  if (root.querySelector('.is-report-sheet, .isl-rp-reveal')) return 'report';
  if (root.querySelector('.isl-sheet .isl-land')) return 'sector';
  return 'map';
}
uxSoundInit({
  scene: uxSceneNow,
  // 地図の曲の層を決める数字（読むだけ）：直近のエリアの順位・今月と先月の売上
  momentum: () => {
    const last = s.reports[s.reports.length - 1];
    const d = date(s);
    return { rank: last?.rank ?? null, companies: last?.area.length ?? 0, salesNow: monthRevenue(s), salesPrev: last?.revenue ?? null, salesPrev2: s.reports[s.reports.length - 2]?.revenue ?? null, day: d?.day ?? 1, days: DAYS };
  },
  root,
  pop: popEl,
  // 束 Q（W2D）：曲の色（会話・炎上や赤字）と環境音（地図＝波・工房と発掘＝槌）
  mood: () => (root.querySelector('.isl-talk') ? 'talk' : s.money < 0 || !statFlame.hidden ? 'tense' : null),
  ambient: () => (digOpen() || root.querySelector('.uxs-bench-stage') ? 'hammer' : uxSceneNow() === 'map' && !sheetOpen() ? 'waves' : null),
});
// 束 Q（W2D）：節目の祝い（p1/cheerfx.ts）
cheerInit({ root, s: () => s, save, free: () => !arriveBusy && !storyPlaying && !storyCard && !talkQ.length && !moving && !placing && !menu && !pop && !sheetOpen() && !root.querySelector('.isl-modal, .isl-rp-reveal, .isl-talk, .uxfw-win'), openTrophies: () => openTrophies(ctx), openDept: (d) => goSub(d, subsOf(d)[0]?.key ?? ''), openRanking: () => openRanking(ctx), money: () => statMoney, camWide: (k) => ((cam.x = 0), (cam.y = (s.n - 1) * 55), (cam.zoom = homeZoom(DPR, innerWidth < 600) * k), (tween = null), (dirty = true)), camHome: (ms) => { const z1 = homeZoom(DPR, innerWidth < 600); const at = homeAt(z1) ?? { x: 0, y: (s.n - 1) * 55 }; tween = { x0: cam.x, y0: cam.y, x1: at.x, y1: at.y, z0: cam.zoom, z1, t0: performance.now(), dur: ms }; } });

// ---------------------------------------------------------------- 時間

/** 1 日の長さ（ms）。標準 1.2 秒で、スキルで選べる進行速度で短くなる */
const dayMs = () => DAY_BASE_MS / (s.pace ?? 1);
let acc = 0;

// ---------------------------------------------------------------- 地図の上の動き（サイクルを見せる）

const anim = newAnim();
const pathCache = new Map<string, [number, number][] | null>();
function pathOf(a: [number, number], b: [number, number]) {
  const k = `${a}|${b}|${s.seed}`;
  if (!pathCache.has(k)) pathCache.set(k, roadPath(s, a, b));
  return pathCache.get(k) ?? null;
}
/** お客さんになるヒーロー（Common） */
const GUESTS = [1001, 1002, 1003, 1005, 1006, 1008, 1009, 1011, 1013, 1014, 1016, 1018].filter((id) => heroById.has(id));

/** 売れたら、近くの家からお客さんが歩いてきて、着いたら売上が浮かぶ */
function spawnCustomers(sales: { uid: number; yen: number }[]) {
  sales.forEach((x, k) => {
    const shop = s.buildings.find((b) => b.uid === x.uid);
    const homes = s.buildings.filter((b) => b.owner === 'town' && DEF[b.id].cat === 'home');
    let path: [number, number][] | null = null;
    if (shop && homes.length && anim.walkers.length < 40) {
      const near = [...homes].sort((a, b) => Math.abs(a.i - shop.i) + Math.abs(a.j - shop.j) - (Math.abs(b.i - shop.i) + Math.abs(b.j - shop.j))).slice(0, 10);
      const home = near[Math.floor(Math.random() * near.length)];
      path = pathOf(doorOf(home), doorOf(shop));
    }
    if (!path || path.length < 2) {
      addCoin(x.uid, x.yen, anim.clock);
      return;
    }
    anim.walkers.push({ hero: GUESTS[Math.floor(Math.random() * GUESTS.length)] ?? 1001, path, t0: anim.clock + k * 260, dur: Math.max(900, path.length * 190), uid: x.uid, yen: x.yen });
  });
}
function addCoin(uid: number, yen: number, t: number) {
  const list = anim.coins.get(uid) ?? [];
  list.push({ yen, t });
  while (list.length > 12) list.shift();
  anim.coins.set(uid, list);
  sfx.play('sale');
  coinFx(uid);
}
/** 建物の区画のまんなかの、手前の地面（ワールドの座標） */
function bldFoot(uid: number): [number, number] | null {
  const b = s.buildings.find((x) => x.uid === uid);
  const def = b ? defOf(b) : undefined;
  if (!b || !def) return null;
  const cs = cells(def, b.i, b.j, b.dir);
  return [cs.reduce((a, [i, j]) => a + (i - j) * 100, 0) / cs.length, cs.reduce((a, [i, j]) => a + (i + j) * 55, 0) / cs.length + 30];
}
/** 段 FX2：製造の槌の火花（工房の上。同じ工房は 1 秒に 1 つ・縮小の全体表示と発掘のあいだは出さない） */
function craftFx(uid: number) {
  if (overviewOn() || digOpen()) return;
  const at = bldFoot(uid);
  if (at) mapFx('hammer-sparks', at[0], at[1] - 40, { scale: Math.max(1, cam.zoom * 3), thin: `craft:${uid}`, seed: (uid * 17 + Math.floor(performance.now())) >>> 0 });
}
/** 地図の動きを減らす（端末の設定か、設定の「動きを減らす」） */
const stillMap = () => reduceMotion() || document.documentElement.classList.contains('is-calm');
/**
 * R5-04：置いた瞬間の手応え。マスごとに土ぼこり（poof）・足場が上から落ちてきて小さく弾む（render.ts の buildFx）。
 * 音はいまの「置いた」の音（tryPlace）。動きを減らす設定では出さない
 */
function buildHit(uid: number) {
  if (stillMap() || digOpen()) return;
  const b = s.buildings.find((x) => x.uid === uid);
  if (!b) return;
  const t0 = performance.now();
  buildFx.drop.set(uid, t0);
  const z = Math.max(1, cam.zoom * 3);
  cells(defOf(b), b.i, b.j, b.dir).forEach(([i, j], k) => mapFx('poof', (i - j) * 100, (i + j) * 55 + 20, { scale: z, palette: FX_PAL.dust, delay: DROP_MS * 0.75 + 40 * k, seed: uid * 11 + k }));
}
/** 段 FACTORY1a：建て替えが終わった：マスごとに足場が外れる土ぼこり（poof）と、まんなかで金の光（sunburst）。縮小の全体表示・発掘・reduced-motion では出さない */
function upFx(uid: number) {
  if (overviewOn() || digOpen() || reduceMotion()) return;
  const b = s.buildings.find((x) => x.uid === uid);
  if (!b) return;
  const cs = cells(defOf(b), b.i, b.j, b.dir);
  const z = Math.max(1, cam.zoom * 3);
  cs.forEach(([i, j], k) => mapFx('poof', (i - j) * 100, (i + j) * 55 + 20, { scale: z, palette: FX_PAL.dust, delay: 60 * k, seed: uid * 7 + k }));
  const at = bldFoot(uid);
  if (at) mapFx('sunburst', at[0], at[1] - 60, { scale: z * 1.5, palette: FX_PAL.gold, delay: 200, seed: uid * 13 });
}
/** 段 FX2：外交の依頼を届けたトーストの横で自社の色の光 */
function diploFx(e: HTMLElement | null) {
  toastFx(e, 'collect-burst', { palette: FX_PAL.ours, dy: 30 });
}
/** 売上のコイン（pixelfx。docs/ISLAND_FX.md）：お店の足もとからコインが跳ねる。同じお店は 0.35 秒に 1 回まで・縮小の全体表示と発掘のあいだは出さない */
const coinFxAt = new Map<number, number>();
function coinFx(uid: number) {
  const now = performance.now();
  if (now - (coinFxAt.get(uid) ?? -1e9) < 350 || overviewOn() || digOpen()) return;
  const b = s.buildings.find((x) => x.uid === uid);
  const def = b ? defOf(b) : undefined;
  if (!b || !def) return;
  const cs = cells(def, b.i, b.j, b.dir);
  // 区画のまんなかの、手前の地面
  const wx = cs.reduce((a, [i, j]) => a + (i - j) * 100, 0) / cs.length;
  const wy = cs.reduce((a, [i, j]) => a + (i + j) * 55, 0) / cs.length + 30;
  coinFxAt.set(uid, now);
  playFx('coin-pop', 0, 0, {
    layer: 'map',
    // 地図の拡大率に合わせる（拡大率 0.5 で 1 ドット＝1.5 CSS px。デバイスの画素で整数倍に丸める）
    scale: Math.max(1, cam.zoom * 3),
    seed: (uid * 31 + Math.floor(now)) >>> 0,
    anchor: () => (digOpen() ? null : { x: (wx - cam.x) * cam.zoom + W / 2, y: (wy - cam.y) * cam.zoom + H / 2 }),
  });
  // お金が入る瞬間：見えているお店から、上の帯の資金へ金貨が飛ぶ（束 Q・W1E。所見 R5-20）
  const sx = (wx - cam.x) * cam.zoom + W / 2;
  const sy = (wy - cam.y) * cam.zoom + H / 2;
  if (sx >= 0 && sx <= W && sy >= 0 && sy <= H) ux.coinsIn?.({ x: sx, y: sy - 20 });
}
// ---------------------------------------------------------------- 街の人通り（他社のお客さん・駅を行き交う人・散歩する人）

const CROWD_KEY = 'mycryptoisland.p1.crowd';
const CROWD_LEVELS = [
  { key: 'many', n: 30, name: t('多い', 'Busy') },
  { key: 'normal', n: 18, name: t('ふつう', 'Normal') },
  { key: 'few', n: 8, name: t('少ない', 'Quiet') },
  { key: 'none', n: 0, name: t('なし', 'Off') },
] as const;
let crowdLevel = 1;
try {
  const k = CROWD_LEVELS.findIndex((x) => x.key === localStorage.getItem(CROWD_KEY));
  if (k >= 0) crowdLevel = k;
} catch {
  // 既定はふつう
}
let nextCrowd = 0;
let roadCells: [number, number][] = [];
const anyOf = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** 道のりのひとつ（他社のお店へ・駅と家・散歩） */
function crowdPath(): [number, number][] | null {
  if (!roadCells.length) for (let j = 0; j < s.n; j++) for (let i = 0; i < s.n; i++) if (ground(s, i, j) === 'road') roadCells.push([i, j]);
  const homes = s.buildings.filter((b) => b.owner === 'town' && DEF[b.id].cat === 'home');
  const near = (b: { i: number; j: number }) => [...homes].sort((x, y) => Math.abs(x.i - b.i) + Math.abs(x.j - b.j) - (Math.abs(y.i - b.i) + Math.abs(y.j - b.j))).slice(0, 10);
  const r = Math.random();
  if (r < 0.4) {
    // 他社のお店：強い会社ほどお客さんが多い。入っていく人と、出てきて帰る人
    const stores = s.buildings.filter((b) => s.rivals.some((x) => x.id === b.owner));
    if (!stores.length || !homes.length) return null;
    const weight = (b: (typeof stores)[number]) => Object.values(s.rivals.find((x) => x.id === b.owner)?.sells ?? {}).reduce<number>((a, v) => a + (v ?? 0), 0.5);
    let w = Math.random() * stores.reduce((a, b) => a + weight(b), 0);
    let store = stores[0];
    for (const b of stores) if ((w -= weight(b)) <= 0) {
      store = b;
      break;
    }
    const home = anyOf(near(store));
    const p = pathOf(doorOf(home), doorOf(store));
    return p && Math.random() < 0.4 ? [...p].reverse() : p;
  }
  if (r < 0.7) {
    // 駅を行き交う人
    const st = s.buildings.find((b) => b.id === 'station');
    if (!st || !homes.length) return null;
    const p = pathOf(doorOf(st), doorOf(anyOf(homes)));
    return p && Math.random() < 0.5 ? [...p].reverse() : p;
  }
  // 散歩：道路の上をぶらぶら（ときどき公園へ）
  const park = s.buildings.find((b) => b.id === 'park');
  const a = anyOf(roadCells);
  const b = park && Math.random() < 0.35 ? doorOf(park) : anyOf(roadCells.filter(([i, j]) => Math.abs(i - a[0]) + Math.abs(j - a[1]) > 4 && Math.abs(i - a[0]) + Math.abs(j - a[1]) < 14));
  return b ? pathOf(a, b) : null;
}
/** 人通りを目標の人数に保つ（はじめは歩いている途中の人も置いて、街がすぐにぎわうように） */
function tickCrowd() {
  const target = CROWD_LEVELS[crowdLevel].n;
  anim.crowd = anim.crowd.filter((w) => anim.clock < w.t0 + w.dur);
  if (anim.crowd.length >= target) return;
  // 最初（とても少ないとき）は、歩いている途中の人を置いてすぐにぎわわせる
  const fresh = anim.crowd.length < target / 3;
  if (!fresh && anim.clock < nextCrowd) return;
  nextCrowd = anim.clock + 120 + Math.random() * 160;
  const p = crowdPath();
  if (!p || p.length < 3) return;
  const dur = p.length * (340 + Math.random() * 140);
  anim.crowd.push({ hero: anyOf(GUESTS) ?? 1001, path: p, t0: fresh ? anim.clock - Math.random() * dur * 0.7 : anim.clock, dur });
}

/** 時計を進めて、着いたお客さんの売上を出す */
function tickAnim(dtGame: number) {
  anim.clock += dtGame;
  tickCrowd();
  for (const w of anim.walkers) {
    if (!w.done && anim.clock >= w.t0 + w.dur) {
      w.done = true;
      if (w.uid != null && w.yen != null) addCoin(w.uid, w.yen, anim.clock);
    }
  }
  anim.walkers = anim.walkers.filter((w: Walker) => !w.done);
  anim.plus = anim.plus.filter((p) => anim.clock - p.t < 1500);
  // 調達係：往復の進み
  const trip = s.buyTrip;
  const ws = myWorkshop(s);
  const wh = wholesaler(s);
  if (trip && ws && wh) {
    const path = pathOf(doorOf(ws), doorOf(wh));
    const k = Math.max(0, Math.min(1, (trip.total - trip.left + acc / dayMs()) / trip.total));
    const carry = (Object.keys(trip.cargo)[0] ?? null) as Mat | null;
    anim.buyer = path ? { hero: trip.hero, path, k, carry } : null;
  } else anim.buyer = null;
  // 注文：納期の歩く日数のあいだ、問屋の人が卸問屋から工房へ歩いてくる
  const walk = walkDays(s);
  anim.couriers = [];
  if (ws && wh && s.orders?.length) {
    const path = pathOf(doorOf(wh), doorOf(ws));
    if (path)
      for (const o of s.orders) {
        if (o.from || o.left > walk) continue;
        const f = Math.max(0, Math.min(1, (walk - o.left + acc / dayMs()) / walk));
        anim.couriers.push({ hero: o.courier, path, f, carry: o.m });
      }
  }
  tradeAnim();
  // 流れの案内：卸問屋から工房へ、素材を届ける人
  if (tour?.deliver && ws && wh) {
    const path = pathOf(doorOf(ws), doorOf(wh));
    const f = Math.min(1, (performance.now() - tour.deliver.t0) / tour.deliver.dur);
    if (path) anim.buyer = { hero: tour.deliver.hero, path, k: 0.5 + f * 0.5, carry: tour.deliver.mat };
  }
}
/**
 * 段 TRADE1a：となり町からの取り寄せ。問屋の人は隣の問屋から境界をこえて工房（か境の拠点）へ歩く（支度の 1 日のあと）。
 * 境界の番所の遮断機は荷が通るあいだ上がり、通った瞬間に関税の金貨「−58 G」が弾ける（reduced-motion では弾けない）
 */
const tollSeen = new Map<number, number>();
function tradeAnim(walk = true) {
  const gates: NonNullable<typeof anim.gates> = [];
  const nbs = s.land && myWorkshop(s) ? tradeNeighbors(s) : [];
  const still = new Set<number>();
  for (const nb of nbs) {
    const r = crossRoute(s, nb.id);
    if (!r) continue;
    const [gi, gj] = r.cells[r.at];
    let up = false;
    for (const o of s.orders ?? []) {
      if (o.from !== nb.id) continue;
      const walkD = Math.max(1, o.total - 1);
      const f = Math.max(0, Math.min(1, (walkD - o.left + acc / dayMs()) / walkD));
      if (o.left > walkD) continue;
      if (walk) anim.couriers!.push({ hero: o.courier, path: r.cells, f, carry: o.m });
      const fc = r.at / Math.max(1, r.cells.length - 1);
      const span = 1.2 / Math.max(1, r.cells.length - 1);
      if (Math.abs(f - fc) < span) up = true;
      still.add(o.id);
      const prev = tollSeen.get(o.id) ?? 0;
      if (walk && prev < fc && f >= fc && !reduceMotion() && (o.duty ?? 0) > 0) (anim.tolls ??= []).push({ i: gi, j: gj, amt: o.duty ?? 0, t: anim.clock });
      if (walk) tollSeen.set(o.id, f);
    }
    gates.push({ i: gi, j: gj, d: nb.delta, up });
  }
  // 段 TRADE1b：輸入の幹線。週の到着の日にトラックが隣町の工房から境界の番所を通って境の拠点へ（通る瞬間に遮断機が上がり、関税の金貨）。
  // 縮小した地図では、町と町のあいだをトラックが往復し続ける
  const trucks: NonNullable<typeof anim.trucks> = [];
  const ov = overviewOn();
  const tday = feedNext({ day: s.day + 1 }) === 0;
  const act = activeFeeds(s);
  for (const id of new Set(act.map((a) => a.from))) {
    const r = feedRoute(s, id);
    const nb = tradeNeighbors(s).find((x) => x.id === id);
    if (!r || !nb || r.cells.length < 2) continue;
    const [gi, gj] = r.cells[r.at];
    const fc = r.at / Math.max(1, r.cells.length - 1);
    const span = 1.2 / Math.max(1, r.cells.length - 1);
    let up = false;
    if (ov) {
      const k = (performance.now() / 12000) % 1;
      trucks.push({ path: r.cells, f: k < 0.5 ? k * 2 : (1 - k) * 2, back: k >= 0.5 });
    } else if (tday) {
      const f = Math.max(0, Math.min(1, acc / dayMs()));
      trucks.push({ path: r.cells, f });
      if (Math.abs(f - fc) < span) up = true;
      const key = -(s.day * 8 + (id.charCodeAt(1) % 8));
      const prev = tollSeen.get(key) ?? 0;
      if (walk && prev < fc && f >= fc && !reduceMotion()) {
        const skus = act.filter((a) => a.from === id).map((a) => a.e.sku);
        const plan = weekPlan(s, id, skus);
        const amt = skus.reduce((a, x) => a + (plan.get(x) ?? 0) * feedPrice(s, id, x).duty, 0);
        if (amt > 0) (anim.tolls ??= []).push({ i: gi, j: gj, amt, t: anim.clock });
      }
      if (walk) tollSeen.set(key, f);
      still.add(key);
    }
    const same = gates.find((g) => g.i === gi && g.j === gj);
    if (same) same.up = same.up || up;
    else gates.push({ i: gi, j: gj, d: nb.delta, up });
  }
  anim.trucks = trucks;
  if (walk) for (const k of [...tollSeen.keys()]) if (!still.has(k)) tollSeen.delete(k);
  anim.gates = gates;
  if (anim.tolls) anim.tolls = anim.tolls.filter((x) => anim.clock - x.t < 1600);
}
// 動きを減らすか：設定の「動きを減らす」（自動＝端末の設定・入・切）は html の is-calm の 1 つにまとめてある（uix/prefs.ts。所見 R5-17）
const reduceMotion = () => document.documentElement.classList.contains('is-calm');
const animating = () => !!anim.mark || !!anim.tolls?.length || !!anim.trucks?.length || anim.crowd.length > 0 || anim.walkers.length > 0 || !!anim.buyer || s.trips.length > 0 || !!s.orders?.length || anim.plus.length > 0 || s.slots.some((sl) => sl.running) || [...anim.coins.values()].some((l) => l.some((c) => anim.clock - c.t < 2600));
let lastDraw = 0;
let last = performance.now();
let lastWater = -1;

/** 日を進める（報告が出たら止めて見せる） */
function advance(days: number) {
  ticking = true;
  for (let k = 0; k < days; k++) {
    // 流れの案内を見ているあいだの日数は、最初の月の締めまでの日数に数えない（案内の途中や直後に締めが来ないように）
    if (tour && s.open !== null && !s.reports.length) s.open++;
    // 操作がないまま進んだ日（発掘との出会い）
    if (!tour) idleDays++;
    const r = step(s);
    // 段 ST1：「ここまで研究を進める」：RP・お金が入ったあと、道の次のパネルが払えて下限を守れるなら自動で取る（時間は止めない）
    const gs = goalStep(s);
    if (gs.got.length) {
      sfx.play('levelup');
      for (const id of gs.got) news(t(`🎯 自動で「${SKILL[id]?.name ?? id}」を取りました`, `🎯 Auto-unlocked ${SKILL[id]?.name ?? id}`), { kind: 'promo' });
    }
    if (gs.reached) news(t(`🎯 目標の「${SKILL[gs.reached]?.name ?? gs.reached}」に届きました`, `🎯 Goal reached: ${SKILL[gs.reached]?.name ?? gs.reached}`), { kind: 'promo' });
    for (const b of r.finished) {
      fx.push({ uid: b.uid, start: performance.now() });
      // R5-04：完成で小さく跳ねる
      if (!stillMap()) buildFx.pop.set(b.uid, performance.now());
      news(t(`${bName(b)}が完成しました！`, `${bName(b)} is complete!`), { kind: 'build', group: 'built', name: bName(b) });
      sfx.play('done');
    }
    // 束 Q（W3H）：開いた日に店員を置いた：知らせ（押すとそのお店の吹き出し。替えるのは今の操作のまま）
    for (const c of r.clerked ?? []) clerkToast(c.uid, c.hero);
    // 束 Q（W3H の 2 回目）：締めの支払いのぶんを残すため、調達係の自動の仕入れを減らした（月に 1 回）
    if (r.cashCut) news(t('資金が少ないため、仕入れを減らしました', 'Low funds: buying scaled back'), { kind: 'trouble' });
    // 段 FACTORY1a：建て替えが終わった日：形と台の数が替わる。キラキラと、足場が外れる土ぼこり・光（pixelfx。reduced-motion では光らない）
    for (const b of r.rebuilt ?? []) {
      fx.push({ uid: b.uid, start: performance.now() });
      news(t(`🏭 ${bName(b)}が完成しました！ 作業台 ${s.slots.length} 台`, `🏭 Your ${bName(b)} is complete! ${s.slots.length} benches`), { kind: 'build', group: 'built', name: bName(b) });
      sfx.play('levelup');
      upFx(b.uid);
    }
    if (r.crafted.length) sfx.play('craft');
    // 段 DIG3：発掘隊（シャドーヒーロー）が打った：発掘画面の隊員を動かす
    if (r.dug?.length) noteCrewHits(r.dug);
    const wsb = myWorkshop(s);
    if (wsb) for (const m of r.made) anim.plus.push({ uid: wsb.uid, n: m.n, t: anim.clock });
    // 段 FX2：工房の上で槌の火花（同じ工房は 1 秒に 1 つ）
    if (wsb && r.made.length) craftFx(wsb.uid);
    if (r.sales.length) spawnCustomers(r.sales);
    // 開いている店内の様子に、買うお客さんを来させる
    for (const x of r.sales) shopSceneSale(x.uid, x.sku, x.yen);
    // 流れの案内で店内を見ているあいだは、レジで払うまで上の帯の数字に入れない
    if (tour && TOUR[tour.k].key === 'inside') tourUnpaid += r.sales.reduce((a, x) => a + x.yen, 0);
    if (tour) tourOn(r.made.length > 0 ? 'made' : null, r.delivered.some((x) => x.n > 0 && myShops(s).some((b) => b.uid === x.to)) ? 'dropped' : null);
    if (r.missions.length) sfx.play('mission');
    if (r.leveled?.length) levelNews(r.leveled);
    // 段 UI1：任せた提案（★3 のヒーローが自分で実行した）
    for (const x of takeAuto(s)) news(autoText(s, x));
    if (r.hr) hrNews(r.hr);
    // 段 UI5a（お店の自走）：店長が休んで、回す従業員もいないので閉まった（その月の初めの 1 回だけ。店長の一言）
    for (const uid of r.closed ?? []) {
      const key = `${uid}:${s.reports.length}`;
      if (closedTold.has(key)) continue;
      closedTold.add(key);
      const hero = s.shops[uid]?.staff;
      const b = s.buildings.find((x) => x.uid === uid);
      const nm = b ? DEF[b.id]?.name ?? '' : '';
      news(hero != null ? t(`${heroName(hero)}「休みの日は${nm}が閉まってしまいます。従業員 2 人いれば開けておけます」`, `${heroName(hero)}: “${nm} closes on my days off. Two staff could keep it open.”`) : t(`${nm}が閉まりました（店長が休み）`, `${nm} closed (manager off)`), { kind: 'trouble', group: 'closed', name: nm });
    }
    // 法務（段 H2）：M&A の話の進み・特許の審査が終わった
    if (r.legal) for (const x of legalToasts(r.legal)) news(x);
    // 外交（段 UI4）：使者の依頼がそろった・期限が切れた
    for (const q of r.diplo?.done ?? []) diploFx(toast(t(`🌐 ${landDef(q.land).name}へ納品 +${q.reward.toLocaleString('en-US')} G・+${q.rp} RP`, `🌐 Delivered ${landDef(q.land).name}’s request! +${q.reward.toLocaleString('en-US')} G, +${q.rp} RP, relations ${Math.round(relOf(s, q.land))}`)));
    for (const q of r.diplo?.late ?? []) news(t(`${landDef(q.land).name}の依頼が期限切れ…友好度が下がった（${Math.round(relOf(s, q.land))}）`, `${landDef(q.land).name}’s request expired… relations fell (${Math.round(relOf(s, q.land))})`), { kind: 'trouble', group: 'late', name: landDef(q.land).name });
    for (const g of r.grew) news(t(`${heroName(g.hero)}の ${g.stat.toUpperCase()} が 1 上がりました（バイトの経験）`, `${heroName(g.hero)}’s ${g.stat.toUpperCase()} rose by 1 (part-time work)`), { kind: 'hr', group: 'grew', name: heroName(g.hero) });
    if (r.procLv) {
      news(t(`調達ランクが Lv.${r.procLv} に上がりました`, `Buying rank is now Lv.${r.procLv}`), { kind: 'logi' });
      sfx.play('levelup');
    }
    // 段 N1：同じ日にできた物は 1 つの知らせに（「復刻 ブレイブホース・復刻 賢者の懐中時計ができました」）
    if (r.crafted.length) news(craftedText(r.crafted.map((x) => PRODUCT[skuParts(x)[0]].name)), { kind: 'logi' });
    for (const m of r.routes) news(t(`${MATS[m].name}のルートを開拓しました！`, `Opened a ${MATS[m].name} route!`), { kind: 'logi', group: 'route', name: MATS[m].name });
    for (const x of r.intel) news(t(`${rivalName(x.rid)}の調査が段階 ${x.lv} に進みました`, `Research on ${rivalName(x.rid)} reached stage ${x.lv}`));
    for (const k2 of r.developed) news(t(`${PRODUCT[k2].name}のアンコモンを開発しました！`, `Developed the ${PRODUCT[k2].name} Uncommon!`), { kind: 'logi', group: 'developed', name: PRODUCT[k2].name });
    // 技の修行が終わった
    for (const x of r.learned ?? []) {
      news(plain(t(`${heroName(x.hero)}が[[${SKILL[x.id]?.name ?? x.id}]]を身につけた！`, `${heroName(x.hero)} mastered [[${SKILL[x.id]?.name ?? x.id}]]!`)), { kind: 'hr', group: 'learned', name: heroName(x.hero) });
      sfx.play('levelup');
    }
    for (const id of r.missions) news(t(`依頼「${MISSIONS.find((m) => m.id === id)?.title ?? ''}」を達成しました`, `Request done: ${MISSIONS.find((m) => m.id === id)?.title ?? ''}`));
    // 束 Q（W3A）：依頼を済ませたら、次の依頼を自動で 1 つ受ける（p1/goallamps.ts）
    for (const _ of r.missions) autoAccept(s);
    // 束 Q（W3A）：町の声（はじめてのお店・1 位・制覇・復興・都。月に 2 本まで。p1/townvoice.ts）
    for (const x of townVoices(s, r)) news(x, { kind: 'voice' });
    // 段 K：新しく選べるようになった経営方針
    for (const id of takePolNews(s)) {
      const p = POLICY_OF[id];
      if (!p || p.open.k === 'start') continue;
      const kind = p.kind === 'corp' ? t('全社方針', 'company policy') : t(`${DEPT[p.dept].name}の方針`, `${DEPT[p.dept].name} policy`);
      const msg = t(`📜 ${kind}「${p.name}」が選べるようになりました`, `📜 New ${kind}: “${p.name}”`);
      if (holdReport(s)) heldNews.push(() => news(msg));
      else news(msg);
    }
    // 段 I2：四半期の目標の結果・経営会議のお知らせ
    if (r.board) {
      const bt = closeText(r.board);
      if (bt) {
        if (holdReport(s)) heldNews.push(() => news(bt));
        else news(bt);
      }
    }
    if (r.company) {
      const c = r.company;
      // 発掘作業のあいだに締めた月のトーストは、作業のあとにまとめて
      if (holdReport(s)) heldNews.push(() => companyNews(c));
      else companyNews(c);
    }
    // 注文が届いた：問屋の人が工房に入って在庫になり、卸問屋へ帰っていく
    // 段 TRADE1b：輸入のトラックが境の拠点に着いた「ユーホタウンから ゴブレット 40 個（関税 58 G）」
    // 束 Q・W4C：都の総力戦（援軍が届いた・部長が課題を解いた・社長の手で済んだ）
    if (r.capital?.aid) news(t(`援軍が旗艦店に着いた：${r.capital.aid} 個`, `Reinforcements reached the flagship: ${r.capital.aid}`), { kind: 'logi' });
    for (const d of r.capital?.self ?? []) toast(t(`都の課題：${TASK_OF[d].what()}（社長）`, `Capital task done: ${TASK_OF[d].what()} (you)`));
    for (const f of r.feeds ?? []) news(t(`${sectorDef(f.from).name}から ${skuName(f.sku)} ${f.n} 個（関税 ${money(f.duty)}）`, `${f.n} ${skuName(f.sku)} from ${sectorDef(f.from).name} (duty ${money(f.duty)})`), { kind: 'logi' });
    for (const o of r.orders ?? []) {
      // 段 TRADE1a：となり町からの取り寄せ「ユーホタウンから ガラス 10 個（関税 58 G）」
      if (o.from) {
        news(t(`${sectorDef(o.from).name}から ${MATS[o.m].name} ${o.qty} 個（関税 ${money(o.duty ?? 0)}）`, `${o.qty} ${MATS[o.m].name} from ${sectorDef(o.from).name} (duty ${money(o.duty ?? 0)})`), { kind: 'logi' });
        continue;
      }
      news(t(`${heroName(o.courier)}が${MATS[o.m].name} ${o.qty} 個を届けてくれました`, `${heroName(o.courier)} delivered ${o.qty} ${MATS[o.m].name}`), { kind: 'logi', group: 'delivered', name: MATS[o.m].name, value: o.qty });
      const ws2 = myWorkshop(s);
      const wh2 = wholesaler(s);
      const back = ws2 && wh2 ? pathOf(doorOf(ws2), doorOf(wh2)) : null;
      if (back) anim.walkers.push({ hero: o.courier, path: back, t0: anim.clock + 300, dur: walkDays(s) * dayMs() });
    }
    if (r.report) {
      const rep = r.report;
      // 束 Q（W3A）：余った資金の毎月の割り振り（決めていれば。p1/surplus.ts）
      if (s.flags.surplusPct) rep.alloc = allocate(s, nextMax(s)) ?? undefined;
      // 発掘作業のあいだ：月の締めは行うが、月末ポーズと月次報告の画面・ニュースのトーストは作業のあとにまとめて（finishDig）
      if (holdReport(s)) {
        heldNews.push(() => reportNews(rep));
        save();
        continue;
      }
      reportNews(rep);
      save();
      // 流れの案内のあいだは、終わってから出す
      if (tour) tourReport = rep;
      else {
        // 束 Q（W1C）R6-10：締めの計算のコマと、月次報告の画面を組むコマを分ける（1 コマに詰めると 0.12 秒〜止まっていた）。
        // 時間はこの場で止め（月末ポーズ）、画面は次のコマで開く
        speed = 0;
        s.monthPause = true;
        reportSoon = true;
        requestAnimationFrame(() => {
          reportSoon = false;
          showReport(rep);
        });
      }
      break;
    }
  }
  refreshSheet();
  refreshDig();
  if (pop && !(document.activeElement instanceof HTMLSelectElement && popEl.contains(document.activeElement))) renderPop();
  renderAll();
  ticking = false;
  checkMeet();
}

/**
 * ヒーローの育成（段 E1）：レベルアップのトースト。1 日に 2 人までは 1 人ずつ（「シップ 君が Lv 12 に！ PHY +1」）、
 * 3 人以上は 1 つにまとめる（くどくしない。名前は月次報告の「今月のレベルアップ」に）。上限 Lv に届いたら「昇格できる」
 */
/** 人事のお知らせ（段 E2）：カリスマ度が上がった・辞めたいの予告・思いとどまった・辞めた */
function hrNews(x: HrDay) {
  if (x.charisma) {
    const c = x.charisma;
    if (c.cap) toast(t(`👑 ${HERO_RARITY[c.cap].name}のヒーローを雇えます！`, `👑 Charisma ${c.from} → ${c.to}! You can now hire ${HERO_RARITY[c.cap].name} heroes`));
    else news(t(`👑 カリスマ度 ${c.from} → ${c.to}`, `👑 Charisma ${c.from} → ${c.to}`), { kind: 'hr' });
    if (c.cap) sfx.play('levelup');
  }
  for (const id of x.want) {
    const st = s.staff.find((y) => y.hero === id);
    toast(t(`😣 ${heroName(id)}が退職希望（${st ? quitLeft(s, st) : 0} 日後）`, `😣 ${heroName(id)} wants to quit (in ${st ? quitLeft(s, st) : 0} days). Talk them round in HR → Pay & welfare`));
    sfx.play('error');
  }
  for (const id of x.stay) news(t(`🙂 ${heroName(id)}が思いとどまってくれた`, `🙂 ${heroName(id)} decided to stay`), { kind: 'hr', group: 'stay', name: heroName(id) });
  for (const id of x.quit) {
    toast(t(`💼 ${heroName(id)}が会社を辞めました`, `💼 ${heroName(id)} left the company`));
    sfx.play('error');
  }
}
function levelNews(ups: LevelUp[]) {
  const names = (x: LevelUp) => (['phy', 'int', 'agi'] as const).filter((k) => (x.gain[k] ?? 0) > 0).map((k) => `${k.toUpperCase()} +${x.gain[k]}`).join(t('・', ', '));
  // 段 N1：レベルアップはテロップへ（育つ人が多いと、毎日のように左上に積まれていた）。段 N2：アイコン ⭐ は種類（hr）で付く。たまったら「N 人がレベルアップ（A・B・C）」に束なる
  if (ups.length <= 2)
    for (const x of ups) {
      const g = names(x);
      news(t(`${heroName(x.hero)}が Lv ${x.to} に！${g ? ` ${g}` : ''}`, `${heroName(x.hero)} reached Lv ${x.to}!${g ? ` ${g}` : ''}`), { kind: 'hr', group: 'levelup', name: heroName(x.hero) });
    }
  else for (const x of ups) news(t(`${ups.length} 人がレベルアップ！（くわしくは人事 → ヒーローの育成）`, `${ups.length} heroes leveled up! (HR → Hero growth)`), { kind: 'hr', group: 'levelup', name: heroName(x.hero) });
  // 段 N2：「NEWS」の札の光（newsFx）はやめた（トースト時代の名残。左上に白い粒が散って見えた）
  for (const x of ups) {
    for (const k of x.passives) news(t(`${heroName(x.hero)}のパッシブ「${PASSIVES[k].name}」が開いた`, `${heroName(x.hero)} unlocked the passive “${PASSIVES[k].name}”`), { kind: 'hr', group: 'passive', name: heroName(x.hero) });
    if (x.cap) news(t(`${heroName(x.hero)}が上限 Lv ${x.to}！ 強化アイテムで昇格できるよ`, `${heroName(x.hero)} hit the level cap (${x.to})! Promote with an item`), { kind: 'hr' });
  }
  cheerSfx('level');
}

function playShutters() {
  if (!pendingShutter.length) return;
  const now = performance.now();
  const b = s.buildings.find((x) => x.uid === pendingShutter[0]);
  if (b && tutOf(s) >= TUT_DONE) {
    cam.x = (b.i - b.j) * 100;
    cam.y = (b.i + b.j) * 55 - 40;
  }
  pendingShutter.forEach((uid, k) => shutterFx.set(uid, now + 300 + k * 500));
  // 段 FX2：シャッターが下りきったところで灰色の煙がぽんと出る（地図の層）
  pendingShutter.forEach((uid, k) => {
    const at = bldFoot(uid);
    if (at) mapFx('poof', at[0], at[1], { palette: FX_PAL.smoke, opts: { stars: [FX_PAL.gold[4], FX_PAL.gold[6], '#ffffff'] }, scale: Math.max(1, cam.zoom * 3), delay: 300 + k * 500 + 2100, seed: uid });
  });
  pendingShutter.length = 0;
  dirty = true;
}
/** 月の締めのトースト：他社の追随・撤退、OJT、他社の反撃 */
function reportNews(rep: NonNullable<ReturnType<typeof step>['report']>) {
  // 他社の追随：自社が売っている商品を、他社が真似して売り始めた
  for (const n of rep.news) {
    const [who, what, kind] = n.split('|');
    if (kind === 'out') news(plain(t(`${who}が[[${what}]]から撤退した（売れなかった）`, `${who} pulled out of [[${what}]] (it didn't sell)`)));
    // 復刻品の独占が切れて、他社が後追いしてきた
    else if (kind === 'copy') news(plain(t(`${who}が「${what}」を真似しはじめた`, `${who} started copying “${what}”`)));
    else news(plain(t(`${who}が[[${what}]]を売り始めた`, `${who} started selling [[${what}]]`)));
  }
  // カスタマーサポート（段 G）：問い合わせが届いた・炎上のおそれ・炎上
  const cr = rep.cs;
  if (cr) {
    const fresh = cr.got - cr.auto;
    if (fresh > 0) news(t(`🎧 問い合わせが ${fresh} 件届いた（カスタマーサポート → 問い合わせ）`, `🎧 ${fresh} new inquir${fresh > 1 ? 'ies' : 'y'} (Customer Support → Inquiries)`));
    if (cr.ignited) {
      toast(t('🔥 炎上！ 来店とブランド力が下がった', '🔥 Backlash! Visits and brand are down'));
      sfx.play('error');
    } else if (cr.warn && !s.cs?.warn?.done) toast(cr.warn === 'out' ? t('⚠ 炎上のおそれ：品切れが続いている', '⚠ Backlash risk: sell-outs keep happening. Another month and it blows up (act from Satisfaction)') : t('⚠ 炎上のおそれ：問い合わせの放置', '⚠ Backlash risk: ignored inquiries. Another month and it blows up (act from Satisfaction)'));
  }
  // OJT：担当のある人の能力が上がった
  if (rep.ojt) news(t(`OJT：${rep.ojt} 人の能力が 1 上がりました`, `OJT: ${rep.ojt} staff gained +1 in a stat`), { kind: 'hr' });
  // 他社の反撃：1 位を取った月から、他社が宣伝を始める
  const ra = rep.rally;
  if (ra) news(plain(t(`他社が反撃！ [[${ra.by}]]が宣伝を始めた（${ra.months} か月）`, `Rivals strike back! [[${ra.by}]] started advertising (${ra.months} months)`)), { kind: 'promo' });
  // 他社の巻き返し（Uncommon）：2 位の会社がセールを始めた
  const cb = rep.comeback;
  if (cb) news(plain(t(`[[${cb.by}]]がセールで巻き返してきた！（${cb.months} か月）`, `[[${cb.by}]] is fighting back with a sale! (${cb.months} months)`)), { kind: 'promo' });
  // 商圏の取り合い（Rare の町 ②）：他社の店の撤退（シャッターの演出）・空き店舗に他社が入った・会社が町から撤退
  const tr = rep.trade;
  if (tr) {
    for (const q of tr.quit) {
      // シャッターの演出は、報告を閉じて地図に戻ったときに（playShutters）
      shutterFx.set(q.uid, Infinity);
      pendingShutter.push(q.uid);
      news(t(`🏚 ${storeName(s, q.uid, q.rid)}が撤退した！ 空き店舗にすぐ出店できる`, `🏚 ${storeName(s, q.uid, q.rid)} closed! You can move into the vacant store`));
    }
    if (tr.quit.length) sfx.play('clear');
    // 調整 1：町から撤退した会社が戻ってきた（その会社の 1 軒目の出店は「戻ってきた」の 1 回にまとめる）
    const back = new Set(tr.back ?? []);
    if (back.size) {
      const names = [...back].map(rivalName);
      news(t(`🔁 ${names.join('・')}が町に戻ってきた！ 空き店舗に出店して、また張り合ってくる`, `🔁 ${names.join(', ')} ${names.length > 1 ? 'are' : 'is'} back in town! Opened in vacant stores to compete again`));
    }
    const rest = tr.refill.filter((q) => !back.delete(q.rid));
    // まとめて入った月は 1 つのトーストに（トーストは 3 つまでなので、「戻ってきた」が押し出されないように）
    if (rest.length === 1) news(t(`🏪 ${storeName(s, rest[0].uid, rest[0].rid)}が空き店舗に新しく出店した`, `🏪 ${storeName(s, rest[0].uid, rest[0].rid)} opened in a vacant store`));
    else if (rest.length > 1) news(t(`🏪 他社が空き店舗に ${rest.length} 軒、新しく出店した（営業）`, `🏪 Rivals opened in ${rest.length} vacant stores (Sales)`));
    for (const id of tr.gone) news(t(`${rivalName(id)}が町から撤退した！ ライバルが 1 社減った`, `${rivalName(id)} left town! One fewer rival`));
  }
}

/** 会社の月の締め：マネージャーのセクタの結果・四半期の決算 */
function companyNews(c: NonNullable<ReturnType<typeof step>['company']>) {
  for (const x of c.managed) {
    const name = sectorDef(x.id).name;
    // 被災した町の復興（発掘 v2 の 7 段目）：直した数・支援金が尽きた・担当の伸び
    const rv = x.revive;
    if (rv) {
      if (rv.fixed) news(t(`${name}：${rv.fixed} 軒を直した（${rv.all - rv.left} / ${rv.all} 軒）`, `${name}: rebuilt ${rv.fixed} (${rv.all - rv.left} / ${rv.all})`), { kind: 'build', group: 'revive', name, value: rv.fixed });
      if (rv.left === 0 && rv.fixed) toast(t(`🎉 ${name}の復興が終わった！`, `🎉 ${name} is fully rebuilt!${rv.refund ? ` (${money(rv.refund)} of funds returned)` : ''}`));
      else if (rv.out) toast(t(`🏚 ${name}：支援金が尽きた`, `🏚 ${name}: recovery funds ran out (send more from the land map)`));
      const g = Object.entries(rv.grow);
      const ups = g.map(([k, v]) => `${k.toUpperCase()} +${v}`).join(t('・', ' · '));
      if (g.length && x.hero != null) news(t(`${heroName(x.hero)}が復興の担当で成長！ ${ups}`, `${heroName(x.hero)} grew leading the rebuild! ${ups}`), { kind: 'hr' });
      if (x.rev === 0 && x.profit === 0) continue;
    }
    news(
      x.profit >= 0
        ? t(`${name}：利益 ${money(x.profit)}（本社へ ${money(x.toHQ)}・投資 ${money(x.invest)}）`, `${name}: profit ${money(x.profit)} (to HQ ${money(x.toHQ)}, reinvested ${money(x.invest)})`)
        : t(`${name}：赤字 ${money(-x.profit)}（本社が負担）`, `${name}: loss ${money(-x.profit)} (paid by HQ)`),
      { kind: 'sale', group: 'sector', name, value: x.profit },
    );
  }
  if (c.quarter) {
    sfx.play('report');
    const acct = menuDepts(s).includes('accounting');
    news(acct ? t(`第 ${c.quarter} 四半期の決算が出ました（経理 → 決算書）`, `Q${c.quarter} statements are ready (Accounting → Statements)`) : t(`第 ${c.quarter} 四半期の決算が出ました（経営企画 → 決算書）`, `Q${c.quarter} statements are ready (Strategy → Statements)`), { kind: 'sale' });
    // 経理（段 F）：四半期の税の報告
    if (c.tax) news(c.tax.saved > 0 ? t(`🧾 第 ${c.tax.q} 四半期の法人税 ${money(c.tax.paid)}（節税で −${money(c.tax.saved)}）`, `🧾 Q${c.tax.q} corporate tax ${money(c.tax.paid)} (saved ${money(c.tax.saved)})`) : t(`🧾 第 ${c.tax.q} 四半期の法人税 ${money(c.tax.paid)}`, `🧾 Q${c.tax.q} corporate tax ${money(c.tax.paid)}`), { kind: 'sale' });
  }
  // 経理（段 F）：決算の 1 か月前のお知らせ（あと ○○ G 投資すると、税が △△ G 減る）
  const hint = taxHint(s);
  if (hint) news(hint);
}

/** 月次報告の画面からほかの画面へ */
const reportHooks = () => ({ openSkills: (br?: string) => openSkills(ctx, br), openSupply: () => openSupply(ctx), openRanking: () => openRanking(ctx), openNotes: () => openNotes(ctx), openGrowth: () => openGrowth(ctx), openTrade: () => openTradeScreen(), openProps: () => openProps(ctx), openPay: () => openPayroll(ctx), openCs: () => openInboxScreen(), openLegal: () => openLegalScreen('ma'), openDiplo: () => goSub('sales', 'diplo'), openProposal: (plan: Plan, say: string, role: string, speech?: Speech) => {
  // 段 UI5a：月次報告の KPI ③「担当者からの提案」→ 提案書（報告は閉じる）
  closeSheet();
  openProposal(ctx, plan, { say, role, speech, done: () => renderAll() });
}, sfx: (k: Parameters<typeof sfx.play>[0]) => sfx.play(k) });

function showReport(r: NonNullable<ReturnType<typeof step>['report']>) {
  speed = 0;
  closeDig();
  // 月末ポーズ：報告を閉じても、「次の月に進む」を押すまで時間は止まったまま（音は発表のドラムロールから）
  s.monthPause = true;
  save();
  closePop();
  openMonthReport(ctx, r, reportHooks(), () => afterReport());
}
/** 月次報告（・発掘作業のまとめ報告）を閉じたあと：ランキングの紹介・制覇のお祝い。月末ポーズのまま */
function afterReport() {
  playShutters();
  storyEmit(s, { k: 'month', n: s.reports.length, sector: s.sector ?? 'c1', tier: s.tier ?? 'C' });
  if (tutOf(s) < TUT_DONE) {
    // チュートリアル中は、ランキングの紹介を案内の段（tut.ts の ranking）で出す
    s.flags.ranking = true;
    save();
    renderAll();
  } else if (!s.flags.ranking) {
    s.flags.ranking = true;
    save();
    // 段 UI2：もとは顔つきのモーダル（151 字）。会話 2 枚に
    talk(RANK_LINES().map((text) => ({ text })), t('ランキングを見る', 'Open ranking'), () => openRanking(ctx));
  } else if (s.cleared && !s.flags.clearSeen) {
    clearModal();
  } else if (cheerAreaTop(() => ((speed = 1), renderHud()))) {
    // 束 Q（W2D）：はじめてエリア 1 位になった月のお祝い（閉じたら時間を戻す）
  } else {
    speed = 1;
    renderHud();
  }
}

/** 初めての制覇のお祝い（フェーズ 1 クリア！）。月次報告のあと・発表で制覇したとき */
function clearModal() {
  s.flags.clearSeen = true;
  save();
  // 束 R（R9a・所見 W5Q3-03）：「関所を見る」は、開いている画面（前の札で開いたトロフィーの棚など）を閉じてから関所へ
  const acts: UxwAct[] = [[t('関所を見る', 'View the gate'), () => ((speed = 1), closeSheet(), showGate(), renderAll()), 'is-on'], [t('続ける', 'Keep going'), () => ((speed = 1), renderHud())]];
  // 段 UIX3w：管制卓のお祝いの札（中身は同じ）
  return uxw.cheer!({ host: root, kind: 'clear', title: t('はじめての町を制覇！', 'First town conquered!'), say: CLEAR_LINE(gateToll(s)), actions: acts });
}

/**
 * R10-12：開いた直後のカメラは、自社の建物（本店とお店）の重心を、地図の見えている範囲（上の帯の下〜下の帯の上）の真ん中に。
 * チュートリアルの途中と、すでにカメラを動かしたあとは動かさない
 */
/** 自社の建物が、見えている範囲（上の帯と下の帯を除いた所）の真ん中に来るカメラの位置。手引きの途中・自社の建物が無いときは null */
function homeAt(zoom: number): { x: number; y: number } | null {
  if (tutOf(s) < TUT_DONE) return null;
  const mine = s.buildings.filter((b) => b.owner === 'me');
  if (!mine.length) return null;
  const cx = mine.reduce((a, b) => a + (b.i - b.j) * 100, 0) / mine.length;
  const cy = mine.reduce((a, b) => a + (b.i + b.j) * 55, 0) / mine.length - 40;
  const top = newsBottom();
  const bottom = foot.getBoundingClientRect().top || H;
  return { x: cx, y: cy - ((top + bottom) / 2 - H / 2) / zoom };
}
function homeCam() {
  if (tween || gesture.quiet()) return;
  const at = homeAt(cam.zoom);
  if (!at) return;
  cam.x = at.x;
  cam.y = at.y;
  dirty = true;
}

/**
 * 時間を止める：建てているとき・メニュー・画面・吹き出し・窓を開いているとき。
 * 見習い期間（1 か月目のチュートリアル）は、放っておいても月が終わらないように、
 * 「⏩ で待つ」段（工事・初売上・締め）と流れの案内の見守り以外は時間を止める。
 */
function tutHold(): boolean {
  const st = tutStep();
  if (!st) return false;
  if (tour) return false;
  // 束 Q（W2A）：⏩ を押すまで工事は進まない（R3-26：読み終わる前に工事が終わらない）
  if (st.holdFF && !s.flags.ffTaught) return speed === 0;
  return hlOf(st, s) !== 'speed';
}
/** 発掘作業のあいだは止めない（研究ノートを開いていても流れる。憲章 1-2 の例外） */
/** 束 Q（W2B・R8-06）：石板を読んでいる（発掘の作業中でも、ゲームの時間と発掘の残り時間を止める） */
const tabletOpen = () => !!root.querySelector('.uxs-tab');
const uiHold = () => titleUp || tabletOpen() || (!s.digRun && (rotateHeld() || !!placing || !!menu || !!pop || sheetOpen() || !!root.querySelector('.isl-modal') || tutHold() || !!s.monthPause || meetPing));
let lastHeld = false;

/**
 * R6-18：札（シート）が地図を覆いきっているあいだは、地図を描かない（覆いが外れたコマで 1 回描く）。
 * 札が落ち着いているとき（uxm-rest）だけ、0.5 秒に 1 回、画面の 5 点に地図が出ているかを調べる
 */
/** R10-07：町の飾りを動かす間隔（1 秒に 8 コマ） */
const DECOR_MS = 125;
/** 飾りがあるか（自社か他社の建物がある。建物の数が変わったときだけ数え直す） */
let decorMemo = { n: -1, on: false };
function decorOn(): boolean {
  if (decorMemo.n !== s.buildings.length) decorMemo = { n: s.buildings.length, on: s.buildings.some((b) => b.owner !== 'town') };
  return decorMemo.on && !overviewOn();
}
let coverAt = -1e9;
let covered = false;
function mapCovered(now: number): boolean {
  if (!root.classList.contains('uxm-rest')) return (covered = false);
  if (now - coverAt < 500) return covered;
  coverAt = now;
  const pts: [number, number][] = [[0.5, 0.5], [0.15, 0.3], [0.85, 0.3], [0.15, 0.75], [0.85, 0.75]];
  covered = pts.every(([fx, fy]) => document.elementFromPoint(W * fx, H * fy) !== canvas);
  return covered;
}

/** 束 Q（W1C2）：1 日の小分け（チュートリアルの案内・発掘のあいだ・Common と Uncommon の町は今までどおり一気に） */
const daySl = daySlicer();
const slicedDays = () => !tour && !s.digRun && (s.tier === 'R' || s.tier === 'E' || s.tier === 'L');
/** 束 Q（R7-05）：毎コマの処理で例外が出ても、次のコマは必ず呼ぶ。出たら保存と時間を止めて知らせる（壊れたかもしれない状態でセーブを上書きしない） */
function frame(now: number) {
  try {
    if (saveStop !== 'error') frameBody(now);
  } catch (e) {
    console.error(e);
    stopSave('error');
  } finally {
    requestAnimationFrame(frame);
  }
}
function frameBody(now: number) {
  const dt = Math.min(250, now - last);
  last = now;
  // 建てているとき・メニューや画面・吹き出しを開いているときは、ゲームの時間を止める
  const held = uiHold();
  if (held !== lastHeld) {
    lastHeld = held;
    statDate.classList.toggle('is-held', held);
  }
  renderNext();
  maybeCard(now);
  // 段 UI5b：トーストが出ているあいだは毎フレーム置き直す（画面が下から出てくる動きのあいだに置いたトーストが、
  // 動きが終わると見出しに重なっていた：外交の「✔ 引き受ける」）
  if (toasts.childElementCount) placeToasts();
  if (talkQ.length) flushTalk();
  // 発掘作業の残り時間（現実の秒。ゲームの速さに寄らない）
  if (s.digRun && !titleUp && !tabletOpen()) {
    // 束 Q（W2A）：下見のあいだはゲームの時間を止めたまま（発掘の残り時間だけが減る）
    if (speed === 0 && s.flags.digTry !== 'run') speed = 1;
    if (runTick(s, dt)) finishDig();
    else refreshTimer();
  }
  // 束 Q（所見 W5Q2-02 のつづき）：発掘の最初の 1 打を待っているあいだ（残り時間が減りはじめる前）は、町の時間も進めない
  //（壁を押さずに置いておくと、残り時間は減らないのに町だけが進み、月の締めがいくつも過ぎていた）
  const digWait = !!s.digRun && runWaiting(s) && s.flags.digTry !== 'run';
  if (!held && !digWait) acc += dt * speed;
  if (!held && speed > 0 && !digWait) tickAnim(dt * speed);
  // 段 TRADE1a：止めているあいだも境界の番所は描く（問屋の人は動かさない）
  // 段 TRADE1b：縮小した地図のトラックは止めているあいだも往復する
  else if (s.land && (s.orders?.length || !anim.gates || overviewOn())) tradeAnim(false);
  anim.frac = held || speed === 0 ? anim.frac : Math.min(1, acc / dayMs());
  anim.speed = speed || 1;
  anim.dayMs = dayMs();
  let changed = false;
  // 束 Q（W1C）：1 コマで進めるのは 1 日まで（コマが遅れたとき、⏩ で 1 コマに 3 日ぶんを続けて計算して、さらに遅れていた）。
  // 遅れたぶんは捨てて、時間の進みを少し遅らせる（たまっても次のコマで 1 日ぶんまで）
  // 束 Q（W1C2）R6-02：Rare から上の町は、重い日を小分けで進める（dayslice.ts。終わるまで次の日へ進めない・結果は同じ）
  if (acc >= dayMs() && speed > 0 && !held && daySl.ready(s, slicedDays()) && daySl.run(s, () => advance(1))) {
    acc = Math.min(acc - dayMs(), dayMs());
    changed = true;
  }
  if (moneyAnim) {
    // 段 UIX1s：数字が回るあいだの「チチチ」
    uxSfx('tick');
    const k = Math.min(1, (now - moneyAnim.t0) / 700);
    shownMoney = moneyAnim.from + (moneyAnim.to - moneyAnim.from) * (1 - (1 - k) ** 2);
    moneyText(shownMoney);
    if (k >= 1) {
      shownMoney = moneyAnim.to;
      moneyAnim = null;
      statMoney.classList.remove('is-spending');
      renderHud();
    }
  }
  if (tween) {
    // rAF の時刻は、tween を作った performance.now() より前のことがある（混んだ端末）。負にしない（拡大率が負になっていた）
    const k = Math.max(0, Math.min(1, (now - tween.t0) / (tween.dur ?? 320)));
    const e = 1 - (1 - k) ** 3;
    cam.x = tween.x0 + (tween.x1 - tween.x0) * e;
    cam.y = tween.y0 + (tween.y1 - tween.y0) * e;
    if (tween.z0 != null && tween.z1 != null) cam.zoom = tween.z0 + (tween.z1 - tween.z0) * e;
    if (k >= 1) tween = null;
    dirty = true;
  }
  updatePoint();
  updateSign();
  updateSpot();
  updateMarks();
  updateIssues(now);
  uxm.frame?.(now);
  checkSeamless();
  if (tour) tourFrame(now);
  for (let k = fx.length - 1; k >= 0; k--) if (effectDone(fx[k], now)) fx.splice(k, 1);
  const wf = waterFrame(now);
  if (changed || fx.length || wf !== lastWater || loading()) dirty = true;
  // 他社の店の撤退のシャッターが下りているあいだ（月末ポーズで時間が止まっていても描き直す）
  if (shutterFx.size && [...shutterFx.values()].some((t0) => t0 !== Infinity && now - t0 > -1000 && now - t0 < 5000)) dirty = true;
  // 動いているものがあるときは、30 コマ/秒ほどで描き直す
  if (!held && speed > 0 && now - lastDraw > 33 && animating()) dirty = true;
  // 段 UX1（B-2）：「ここに建ててみて！」の金色の輪は、時間を止めていても脈打つ
  if (anim.mark && now - lastDraw > 33) dirty = true;
  // R5-04：建てた手応えの動き（0.35〜0.45 秒）のあいだは毎コマ
  if (buildFx.drop.size || buildFx.pop.size) {
    for (const m of [buildFx.drop, buildFx.pop]) for (const [k, t0] of m) if (now - t0 > POP_MS + 50) m.delete(k);
    dirty = true;
  }
  // R10-07：町の飾り（旗・のぼり・煙）は、計画中・一時停止でも 1 秒に 8 コマで動かす（時間は進めない）。
  // 窓が地図を覆っているとき（mapCovered）・タブが隠れているとき（rAF が止まる）・動きを減らす設定では動かさない
  if (now - lastDraw > DECOR_MS && !stillMap() && decorOn()) dirty = true;
  // 段 TRADE1b：縮小した地図の輸入のトラックは、時間を止めていても往復する
  if (anim.trucks?.length && overviewOn() && now - lastDraw > 33) dirty = true;
  lastWater = wf;
  // 発掘作業のあいだは画面全体が発掘画面なので、町（地図・人・荷車・建物）は描かない（ゲームの計算は上で進めている）
  if (dirty && !digOpen() && !mapCovered(now)) {
    dirty = false;
    // チュートリアル：建ててもらう場所に「ここに建ててみて！」
    const sp = tutSpotNow();
    const ms = sp ? null : mapSpotNow();
    anim.mark = sp ? { i: sp[0], j: sp[1], label: t('ここに建ててみて！', 'Build here!') } : ms ? { i: ms[0], j: ms[1], label: t('ここをタップ！', 'Tap here!') } : null;
    if (!anim.mark && tplMark) anim.mark = tplMark;
    const un = upNow();
    const ghost: P1Ghost | null = placing ? { id: placing.id, i: placing.i, j: placing.j, dir: placing.dir, ok: !placeErr(), area: P1B[placing.id]?.kind === 'shop', hot: has(s, 'flow') && !placing.move ? hotCells(s) : undefined, up: placing.up && un ? { lv: placing.up, spots: un.glow } : undefined } : null;
    lastDraw = now;
    const ov = overviewOn() ? overviewScale(cam.zoom, DPR) : null;
    drawP1(ctx2, s, cam, W, H, DPR, now, fx, ghost, placing?.move ?? selected, pop && selected == null ? pop : null, placeable(), anim, worldOf(s), ov, vizNow(), groundCtx);
    placePop();
    placeWorldUi();
    placeGhostUi();
  }
}
// 版が新しいセーブで始まったときは、最初のコマの前に止める札を出す（束 Q：R7-03）
if (saveStop) stopSave(saveStop);
requestAnimationFrame(frame);

// ---------------------------------------------------------------- 束 Q・W2G：題の画面と始まり方

const calmNow = () => document.documentElement.classList.contains('is-calm');
/**
 * 題の画面のうしろの町：真ん中から少し引いた絵を 1 回だけ描く。ゆっくり流れるのは canvas の CSS の動き（title.css。地図は描き直さない＝軽い。
 * 動きを減らすときは止まる）
 */
const TITLE_ZOOM = () => (innerWidth < 600 ? 0.2 : 0.3);
function titleCam() {
  tween = null;
  cam.zoom = TITLE_ZOOM();
  cam.x = 0;
  cam.y = (s.n - 1) * 55;
  dirty = true;
}
/**
 * 始めたばかりのとき：手引きの最初の段（工房）は、町の全景の上で最初の会話を出し、その最後のキー（建てる場所を選ぶ）で建築を開く（tut.ts の workshop の act）。
 * それ以外で自分の建物が無いとき（手引きのあとの新しい町）は、今までどおり一覧を開いておく
 */
function firstOpen() {
  if (s.buildings.some((b) => b.owner === 'me') || tutOf(s) === 0) return;
  // 束 Q（W3A）：型で開業の町は、到着の案内のあとに型の 1 枚（案内を見たあとなら、いま）
  if (tplDue(s)) return void (needsIntro(s) || tplOffer());
  openBuildTab();
}
/** 題の画面を抜けた（［はじめる］［つづきから］・幕の裏）：時間を動かし、最初の会話・お知らせを出す。町は引いた絵から、いつもの寄りへ */
function startPlay() {
  if (!titleUp) return;
  titleUp = false;
  try {
    sessionStorage.setItem(TITLE_PASSED, '1');
  } catch {
    // 保存先が使えなくても遊べる
  }
  if (titleShown) {
    // 引いた絵から、いつもの寄り（くっきりの段。crisp.ts）へ。手引きを終えていれば、自社の建物を見える範囲の真ん中に（homeAt）
    const z1 = homeZoom(DPR, innerWidth < 600);
    const at = homeAt(z1) ?? { x: 0, y: (s.n - 1) * 55 };
    tween = { x0: cam.x, y0: cam.y, x1: at.x, y1: at.y, z0: cam.zoom, z1, t0: performance.now(), dur: calmNow() ? 1 : 1200 };
  }
  // 読めなかったセーブの知らせ（束 Q・R7-03）は、題の画面を抜けて地図が見えてから
  if (brokenSave) setTimeout(() => toast(t('セーブを読めず新しく開始（控えあり）', 'Could not read your previous save, so a new game started (a backup of it was kept)')), 600);
  renderAll();
  firstOpen();
  welcomeBack();
  // 遊び始めた：オフラインの保存を始めてよい（src/island/swclient.ts）
  window.dispatchEvent(new Event('mcs:play'));
}
/**
 * 束 Q（W2A・R3-19・R1-18）：「つづきから」で開いた（前に閉じてから 30 分以上）：はじめの 2 秒は勝手に開く物（できごとのカード・会話）を
 * 待たせ、次の一手の行の所に「おかえりなさい。次の一手：◯◯」を 4 秒（窓にしない・押す手を増やさない）
 */
let autoHoldUntil = 0;
function welcomeBack() {
  const line = welcomeText(s, awayPrev, Date.now(), null);
  if (!line) return;
  autoHoldUntil = performance.now() + 2000;
  setTimeout(() => {
    nextCache = null;
    welcomeLine = welcomeText(s, awayPrev, Date.now(), nextNow()?.title ?? null);
    welcomeUntil = performance.now() + 4000;
    renderMissions();
    setTimeout(() => renderMissions(), 4100);
  }, 2000);
}
/** 題の画面に渡す「つづき」（セーブが無い＝手引きの最初で建物も無いときは null） */
function titleCont(): TitleCont | null {
  if (tutOf(s) === 0 && !s.buildings.some((b) => b.owner === 'me')) return null;
  const d = date(s);
  return { town: sectorDef(s.sector ?? 'c1').name, year: d?.year ?? null, month: d?.month ?? null, rank: s.reports[s.reports.length - 1]?.rank ?? null, ...(s.finale?.done ? { cleared: true } : {}) };
}
/** 題の画面が出ている（うしろの町を流す・抜けたら寄る）。出さずに始めたときは偽のまま */
let titleShown = false;
/** 題の画面を出す（skip：出さずに最初の絵を外してすぐ始める） */
function showTitle(skip: boolean) {
  titleUp = true;
  titleShown = !skip;
  if (titleShown) titleCam();
  if (!uxo.title) {
    document.getElementById('isl-splash')?.remove();
    return startPlay();
  }
  return uxo.title({ splash: document.getElementById('isl-splash'), skip, cont: titleCont(), version, play: startPlay, restart: () => (restart(), startPlay()) });
}
/** 題の画面を出す前に待つ長さの上限（地図の絵と書体。届かなくても、この時間で出す） */
const TITLE_WAIT_MS = 2500;
/**
 * 地図と上と下の帯がそろった：地図の絵と書体が届くのを少し待ってから（題の画面の中で町が描き足されたり、字が入れ替わったりしないように。R6-20）、
 * 最初の絵を題の画面に替える（題の画面を出さないときは、最初の絵を外してすぐ始める）
 */
const bootReady = () => {
  if (titleSkip) return void showTitle(true);
  const t0 = performance.now();
  const fonts = document.fonts?.ready ?? Promise.resolve();
  let fontsOk = false;
  void fonts.then(() => (fontsOk = true));
  const wait = () => {
    if ((fontsOk && !loading()) || performance.now() - t0 > TITLE_WAIT_MS) return void showTitle(false);
    requestAnimationFrame(wait);
  };
  wait();
};

// 段 UIX2m：上と下の帯・建物の吹き出しを新しい画面（方向 C）に入れ替える
// 束 Q（W2B）：物語の場面の中身は、起動のあとで読む（起動の束に入れない）
void import('./scenes').then((m) => {
  storyLoaded(s, m.SCENES);
  renderAll();
});
// 束 Q（W3F）：現場の時間（地図の上の現場の印と、2〜3 秒の手伝い。p1/fieldworkui.ts）
void import('./fieldworkui').then((m) => m.fieldInit({ root, s: () => s, save, at: toScreen, zoom: () => cam.zoom, focus: (i, j, sx, sy) => (tween = { x0: cam.x, y0: cam.y, x1: (i - j) * 100 - (sx - W / 2) / cam.zoom, y1: (i + j) * 55 - (sy - H / 2) / cam.zoom, t0: performance.now(), dur: 360 }), speed: (v?: number) => (v != null ? ((speed = v), renderHud(), v) : speed), busy: () => titleUp || !!placing || !!tour || overviewOn() || digOpen() || !!s.digRun || sheetOpen() || !!menu || !!pop || !!root.querySelector('.isl-modal, .isl-talk'), news: (x) => news(x), walkIn: (uid, n) => { const k0 = anim.walkers.length; spawnCustomers(Array.from({ length: n }, () => ({ uid, yen: 0 }))); for (const w of anim.walkers.slice(k0)) w.yen = undefined; }, coin: (uid, yen) => addCoin(uid, yen, anim.clock), plus: (uid, n) => anim.plus.push({ uid, n, t: anim.clock }), money: () => statMoney }));
void import('../uix/screens/mapui').then((m) => m.installMapUi({ s: () => s, root, hud, foot, pop: popEl, news: ticker.el, cam, size: () => ({ W, H }), unpaid: () => tourUnpaid, speed: () => speed, frac: () => anim.frac, hudBottom: newsBottom, sel: () => (selected != null ? (s.buildings.find((b) => b.uid === selected) ?? null) : null), popAt: () => pop, popSector: () => !!popSector, refresh: renderAll, next: () => nextMini.click(), api: { DAYS, date, daysToClose, monthRevenue, moveCost, chipOf: (st) => (hudChip && st === s ? hudChip.v : chipOf(st)), activeFx, sectorDef, tierLabel, tierColor: (tier) => TIERS[tier].color } }))
  .then(() => homeCam())
  .catch(() => undefined)
  .then(bootReady);
// ドット絵のエフェクトを暇なときに温めておく（初めて鳴らしたときに引っかからないように）
window.setTimeout(() => warmFx(), 3000);

// ---------------------------------------------------------------- 束 Q（QA キット）：確かめ用の口（本番の動きは変えない。docs/QA_KIT.md）

/** 開いている窓・会話・演出と、その場かぎりの覚え（待たせている会話・お知らせ・地図の上の動き）を片付ける（セーブを読み替える前に） */
function qaCalm() {
  if (digOpen()) closeDig();
  closeSheet();
  closePop();
  menu = null;
  sub = null;
  drawer = null;
  footGuide = null;
  placing = null;
  selected = null;
  tour = null;
  tourEl.hidden = true;
  tourEl.replaceChildren();
  tourUnpaid = 0;
  tourReport = null;
  talkQ.length = 0;
  trophyQ.length = 0;
  lessonQ.length = 0;
  lessonMsDay = -1;
  lessonCallKey = '';
  if (lessonWait > 0) clearTimeout(lessonWait);
  lessonWait = 0;
  cardToasts.length = 0;
  heldToasts = [];
  heldNews = [];
  townFx = [];
  pendingShutter.length = 0;
  pendingClear = null;
  cleared = null;
  tutSeen = new Set();
  tutOpen = null;
  tutIntro = -1;
  tutIntroAfter = 0;
  meetPing = false;
  idleDays = 0;
  moving = false;
  moneyAnim = null;
  tween = null;
  ticker.closeList();
  // 出ている効果（花火・紙ふぶき・金貨）も消す
  clearFx();
  for (const e of root.querySelectorAll('.isl-modal, .isl-talk, .isl-cardm, .isl-rp-reveal, .isl-disaster, .isl-newdept, .isl-praise, .isl-picker')) e.remove();
  toasts.replaceChildren();
  anim.walkers = [];
  anim.crowd = [];
  anim.coins.clear();
  anim.plus = [];
  anim.buyer = null;
  anim.revive = null;
  pathCache.clear();
  roadCells = [];
  closedTold.clear();
  acc = 0;
}
/** その場かぎりの「見た」の覚えを、いまの状態に合わせる（読み替えたとたんに「資金が減った」「エンブレムを獲得」が出ないように） */
function qaSync() {
  shownMoney = s.money;
  brandSeen = s.brandLog?.[0] ?? null;
  emblemSeen = s.emblem ?? 0;
  rpSeen = s.rp ?? 0;
  itemSeen = { ...s.heroItems };
  shownSector = null;
  trophyKey = '';
  cam.x = 0;
  cam.y = (s.n - 1) * 55;
  cam.zoom = homeZoom(DPR, innerWidth < 600);
  speed = 1;
}
/**
 * セーブ（JSON の文字列か、その中身）を読み込んで画面を描き直す。読めなければ false。
 * reload：localStorage に書いてページを読み直す（起動と同じ道。いちばん確か）。既定はその場で読み替える（「最初から」と同じやり方）
 */
function qaLoad(json: string | object, opt: { reload?: boolean } = {}): boolean {
  const raw = typeof json === 'string' ? json : JSON.stringify(json);
  const next = deserializeP1(raw);
  if (!next) return false;
  qaCalm();
  s = next;
  tutFix(s);
  qaSync();
  save();
  // 読み直す道：いまの状態も読み替えてから（読み直すまでのあいだの自動のセーブが、前の状態で上書きしないように）
  if (opt.reload) {
    location.reload();
    return true;
  }
  renderAll();
  // 始めたばかりのセーブなら、起動のときと同じ開き方（firstOpen）
  firstOpen();
  return true;
}
/**
 * いまの状態を「ふつうに遊んできた人の状態」にそろえる（qa.ts の settle）。セーブの外の印（トロフィーの記録）も、いま取れているぶんをお知らせ済みにする。
 * 開いている会話・窓は閉じる。何を「見た」にしたかの一覧を返す。既定では、開くのを待っている経営会議も推奨で決める（board: false で残す）
 */
function qaSettleNow(opt: SettleOpt = {}): string[] {
  qaCalm();
  const did = qaSettle(s, { board: true, ...opt });
  saveTrophies(trophyBookOf(s));
  resetTrophyBook();
  qaSync();
  save();
  renderAll();
  return did;
}

/**
 * 下の帯の画面の一覧（開いている部門 × サブタブ × まとめた画面の部分。menus.ts の SUB_DEFS から）。
 * id は `tab.<部門>.<サブタブ>`（まとめた画面の 2 つ目からの部分は、うしろに `.<部分>`）。off：まだ使えない（needs の条件）
 */
function qaScreens() {
  const out: { id: string; dept: Menu; sub: string; part: ScreenId; name: string; deptName: string; off: string | null }[] = [];
  for (const m of menuDepts(s))
    for (const x of subsOf(m)) {
      const parts = x.def.parts.filter((p) => p !== 'test' || TEST);
      parts.forEach((p, k) => out.push({ id: k === 0 ? `tab.${m}.${x.key}` : `tab.${m}.${x.key}.${p}`, dept: m, sub: x.key, part: p, name: x.name, deptName: DEPT[m].name, off: needsOff(x) ? (x.needs ?? 'off') : null }));
    }
  return out;
}
/**
 * 画面を id で開く（目録・撮影用）。開けたら true、開けなければ理由（英数字の短い名前）。
 * - `tab.<部門>.<サブタブ>[.<部分>]`：下の帯の画面（部長との会話に替わる部門も、詳しい画面のほうを開く）
 * - `shop`（1 軒目）・`shop.<uid>`：お店の画面／`deleg.<部門>`：担当の任命／`headtalk.<部門>`：部長との会話（人事）／`brand`：ブランド力
 */
function qaOpen(id: string): true | string {
  const [kind, a, b, c] = id.split('.');
  if (s.digRun) return 'digging';
  if (kind === 'tab') {
    const m = a as Menu;
    if (!menuDepts(s).includes(m)) return 'dept-closed';
    const x = subsOf(m).find((y) => y.key === b);
    if (!x) return 'no-sub';
    if (c && !x.def.parts.includes(c as ScreenId)) return 'no-part';
    if (needsOff(x)) return `needs-${x.needs ?? 'x'}`;
    if (subLocked(m, x.key)) return 'tutorial-lock';
    closePop();
    drawer = null;
    menu = m;
    openSub(x, (c as ScreenId | undefined) ?? null);
    return true;
  }
  closePop();
  closeSheet();
  menu = null;
  sub = null;
  if (kind === 'shop') {
    const shop = a ? myShops(s).find((x) => x.uid === Number(a)) : myShops(s)[0];
    if (!shop) return 'no-shop';
    openShop(ctx, shop.uid);
  } else if (kind === 'deleg') {
    if (!menuDepts(s).includes(a as Menu)) return 'dept-closed';
    openDeleg(ctx, a as Menu);
  } else if (kind === 'headtalk') {
    const m = a as Menu;
    if (!talkMode(s, m)) return 'no-talk-mode';
    menu = m;
    openHeadTalk(ctx, m, { detail: (key) => goSub(m, key) });
  } else if (kind === 'brand') openBrand(ctx);
  else return 'unknown';
  renderAll();
  return true;
}

(window as unknown as { islandDebug: unknown }).islandDebug = {
  /** 束 Q（W4D）：終章。play(part?)・ending()・replay(id)・reset()・state()・sfx() */
  finale: finaleDebug,
  /** 束 Q（W2B）：物語の場面。play(id)：出す（記録は変えない。{ mark: true } で本番と同じに見た記録も残す）・list()：登録した場面と見たか・due()：待っている場面・ayumi()：あゆみを開く */
  story: {
    play: (id: string, o: { mark?: boolean } = {}) => {
      const sc = sceneOf(id);
      if (!sc) return 'no-scene';
      playScene(sc, { replay: !o.mark });
      return 'ok';
    },
    list: () => allScenes().map((x) => ({ id: x.id, chapter: x.chapter, title: x.title(), on: x.on.k, dev: !!x.dev, seen: storySeen(s, x.id) })),
    due: () => storyDue(),
    ayumi: () => openAyumi(),
  },
  state: () => s,
  /** 束 Q（W3A）：余った資金の行き先の 1 枚・前の町の型で開業の 1 枚（出す町なら）を開く */
  w3a: { surplus: () => surplusOpen(), tpl: () => tplOffer() },
  /**
   * 束 Q・W4C：Legendary の都。open()：準備中（soon）を外し、依頼状 'L' を足す（このページのあいだだけ。セーブは変えない）・
   * go()：都へ進出（セクター長は手の空いた人）・panel()：都の総力戦の札を開く
   */
  capital: {
    open: () => {
      const d = SECTORS.find((x) => x.id === CAPITAL_ID)!;
      delete d.soon;
      if (!s.letters.includes('L')) s.letters.push('L');
      renderAll();
      return 'ok';
    },
    go: () => {
      const free = s.staff.find((x) => x.task == null && !x.heads?.length) ?? s.staff.find((x) => x.task !== 'manager');
      const e = moveSector(s, CAPITAL_ID, s.buildings.some((b) => b.owner === 'me') ? (free?.hero ?? null) : null);
      if (!e) afterMove(CAPITAL_ID, true, free?.hero ?? null);
      return e ?? 'ok';
    },
    panel: () => openCapital(ctx, money, ctx.showShop!),
    /** 都の札・題のカードが自分で開かないとき、どの条件で待っているか（確かめ用） */
    why: () => ({ arriveBusy, moving, placing: !!placing, pop: !!pop, tour: !!tour, sheet: sheetOpen(), talk: talkQ.length, story: storyPlaying, card: storyCard, modal: !!root.querySelector('.isl-modal, .isl-rp-reveal, .isl-picker, .uxs-title'), waiting: storyWaiting(), lesson: !!(lessonQ.length || lessonWait || s.lessons?.fresh.length), reportSoon, tourReport: !!tourReport, held: heldNews.length, dig: !!s.digRun }),
    /** 町の長の家のマス（発表の吹き出しを開く撮影用） */
    chief: () => {
      const b = chiefHome(s);
      return b ? [b.i, b.j] : null;
    },
    /** 工房（無ければ）と旗艦店を、いちばん見込みの良い場所に建てる（撮影用） */
    build: () => {
      if (!s.buildings.some((b) => b.owner === 'me' && b.id === 'workshop')) {
        const at = islandDebugAllowed('workshop');
        if (at) build(s, 'workshop', at[0], at[1], allowedDirs(s, 'workshop', at[0], at[1])[0]);
      }
      const r = buildFlagship(s);
      renderAll();
      return typeof r === 'string' ? r : 'ok';
    },
  },
  /** 束 Q（QA キット。docs/QA_KIT.md）：セーブを読み込んで描き直す・「ふつうに遊んできた人の状態」にそろえる・いま画面に出るもの */
  load: qaLoad,
  settle: qaSettleNow,
  /** 束 Q・W2G：題の画面を出す（開いている窓・会話は片付ける。［はじめる］［つづきから］でそのまま遊べる） */
  title: () => {
    if (titleUp) return false;
    qaCalm();
    renderAll();
    showTitle(false);
    return true;
  },
  pending: () => qaPending(s),
  /** 束 Q：下の帯の画面の一覧・画面を id で開く（`tab.<部門>.<サブタブ>[.<部分>]`・`shop`・`deleg.<部門>`・`headtalk.<部門>`・`brand`） */
  screens: qaScreens,
  open: qaOpen,
  /** 段 N1（撮影・確かめ用）：テロップの最近の知らせ・知らせを流す・一覧を開く */
  news: () => ticker.list(),
  newsPush: (text: string, opt?: NewsOpt) => news(text, opt),
  newsList: () => ticker.openList(),
  /** 提案・報告のカード（撮影スクリプト用）：月の締めのカードを作る・辞めたい・経理の助言・持ち場の提案を作って出す・受け箱のカードを出す */
  cardsNow: (opt: { comeback?: string; rally?: string } = {}) => {
    const last = s.reports[s.reports.length - 1];
    const r = { ...(last ?? ({} as P1Report)), month: (last?.month ?? 0) + 1, comeback: opt.comeback ? { by: opt.comeback, rid: '', months: 3, bonus: 0 } : undefined, rally: opt.rally ? { by: opt.rally, months: 2 } : undefined } as P1Report;
    cardsMonth(s, r);
    return s.cards?.inbox.map((c) => ({ id: c.id, src: c.src, pop: c.pop }));
  },
  cardsDay: (heroes: number[]) => cardsDay(s, heroes),
  cardsCompany: () => cardsCompany(s),
  cardDemo: (src: 'clerk' | 'crafter' | 'buyer' | 'idle', hero?: number) => {
    const d = demoDraft(s, src, hero);
    const c = d ? enqueue(s, d) : null;
    if (c) showCard(ctx, c, { done: cardDone, open: cardOpen });
    return c?.id ?? null;
  },
  /** 段 UI5c（撮影スクリプト用）：倉庫が埋まりそうな月の提案を作って出す。作れなければ null */
  pool: () => ({ used: poolUsedOf(s), cap: poolCapOf(s) }),
  stockDemo: () => {
    // 段 UI7h：月の締めと同じふるい分けのあと（推奨が承認になる手だけ。出さない月は null）
    const d = stockCard(s);
    const c = d ? enqueue(s, d) : null;
    if (c) showCard(ctx, c, { done: cardDone, open: cardOpen });
    return c?.id ?? null;
  },
  cardRaw: (d: Parameters<typeof enqueue>[1]) => {
    const c = enqueue(s, d);
    if (c) showCard(ctx, c, { done: cardDone, open: cardOpen });
    return c?.id ?? null;
  },
  /** 段 UI4（撮影スクリプト用）：できごとを作って出す（種類・乱数の塩）。作れなければ null */
  eventDemo: (kind: EvKind, salt = 0) => {
    const d = makeEvent(s, kind, salt);
    if (!d) return null;
    const c = enqueue(s, eventDraft(s, d));
    if (c) showCard(ctx, c, { done: cardDone, open: cardOpen });
    return c?.id ?? null;
  },
  /** 段 UI4（撮影スクリプト用）：外交の話を作って出す（meet は物語の会話のあとにカード） */
  diploDemo: (kind: 'meet' | 'trade' | 'req', land: LandId = 'ruby') => {
    const D = diploOf(s);
    if (!D.lands.some((x) => x.id === land)) D.lands.push({ id: land, rel: 30, met: Math.round(s.day / 30) });
    D.since ??= Math.round(s.day / 30);
    const L = D.lands.find((x) => x.id === land)!;
    const req = kind === 'req' ? reqTerms(s, land) : undefined;
    const dd = { kind, land, host: hostCost(s), ...(kind === 'req' ? { req: req ?? undefined } : { trade: tradeTerms(s, land) }) };
    const c = enqueue(s, diploDraft(s, dd));
    if (!c) return null;
    L.told = kind !== 'meet';
    if (!meetTalk(c)) showCard(ctx, c, { done: cardDone, open: cardOpen });
    return c.id;
  },
  /** 追加の要望（撮影スクリプト用）：主力商品のまとめ替えのシートを出す・境界の町の名前（位置と近いか）・町のポップアップ */
  /** 段 UI5a（撮影用）：工房の画面を開く */
  openWs: () => openWorkshop(ctx),
  /** 段 UI5a（撮影・確かめ用）：月次報告の KPI ③ の提案書を、いまの状態で開く。開けたら true */
  proposal: () => {
    const r = s.reports[s.reports.length - 1];
    const p = r ? reportProposal(s, r) : null;
    if (!p) return false;
    openProposal(ctx, p.plan, { say: p.say, role: p.role, speech: p.speech, done: () => renderAll() });
    return true;
  },
  edges: () => worldEls.filter((x) => x.dir).map((x) => ({ i: x.i, j: x.j, near: x.el.classList.contains('is-near'), text: x.el.textContent, dir: x.dir })),
  sectorCard: (id: string) => openSectorCard(id),
  cardShow: (id: number) => {
    const c = s.cards?.inbox.find((x) => x.id === id);
    if (c) showCard(ctx, c, { done: cardDone, open: cardOpen });
    return !!c;
  },
  setState: (next: P1State) => {
    s = next;
    renderAll();
  },
  advance,
  cam,
  /** マスの画面上の位置（撮影スクリプト用） */
  screenOf: (i: number, j: number) => ({ x: ((i - j) * 100 - cam.x) * cam.zoom + W / 2, y: ((i + j) * 55 - cam.y) * cam.zoom + H / 2 }),
  allowed: (id: string) => {
    for (let j = 0; j < s.n; j++) for (let i = 0; i < s.n; i++) if (allowedDirs(s, id, i, j).length && !canPlaceAt(s, id, i, j, allowedDirs(s, id, i, j)[0])) return [i, j];
    return null;
  },
  dirs: (id: string, i: number, j: number) => allowedDirs(s, id, i, j),
  placing: () => (placing ? { ...placing } : null),
  anim: () => anim,
  pop: (i: number, j: number) => {
    openPop(i, j);
    renderAll();
  },
  menu: (m: Menu | null) => (m ? pickMenu(m) : ((menu = null), renderAll())),
  /** 下の帯の小メニューを開く（撮影スクリプト用） */
  sub: goSub,
  bgm: () => ({ key: bgmKey }),
  // 段 UIX1s：新しい音の様子（確かめ用）
  uxs: () => uxSound(),
  /** 段 I2（撮影・確かめ用）：いまの状態で経営会議の議題を作る（四半期の締めと同じ）・開く・議題の中身 */
  board: {
    make: () => {
      const m = Math.round(s.day / 30);
      const c = boardQuarter(s, Math.max(1, Math.floor(m / 3)), m);
      return c?.open ?? 0;
    },
    open: () => openBoard(ctx, boardHooks()),
    agenda: () => boardOf(s).agenda,
    /** 会議が開かない理由（maybeCard の条件） */
    why: () => ({ due: boardDue(s), placing: !!placing, menu, pop: !!pop, sheet: sheetOpen(), tour: !!tour, dig: !!s.digRun || digOpen(), meetPing, tut: tutOf(s) }),
    state: () => boardOf(s),
  },
  /** 段 K（撮影・確かめ用）：手（PropAct）の提案書を、いまの方針で開く */
  proposalOf: async (acts: unknown[], dept: string, card?: number, hero: number | null = null) => {
    const P = await import('./plan');
    openProposal(ctx, P.planOf(s, acts as never, { hero, q: 0.9, dept: dept as never }), { done: () => renderAll(), force: true, ...(card != null ? { card } : {}) });
  },
  /** 段 K（撮影・確かめ用）：方針の画面・研究ノート・発掘の画面の石板の窓 */
  policy: () => openPolicyView(ctx),
  /** 段 UI7g（撮影スクリプト用）：受け箱（経営企画 → 部長の提案。上に会社の課題の一覧） */
  props: () => openProps(ctx),
  notesOpen: () => openNotes(ctx),
  tablet: (id: string) => debugTablet(id),
  tick: () => renderAll(),

  /** 段 UIX3a（撮影・確かめ用）：お知らせ・トロフィーのお知らせ・窓・ミッションの一覧・設定を出す */
  toast: (text: string, img?: string) => toast(text, img),
  trophyDemo: (d: TrophyDef) => {
    trophyQ.push(d);
    trophyFlush();
  },
  modalDemo: (title: string, body: string, face = false) => modal(title, body, [[t('やり直す', 'Start over'), () => undefined, 'is-danger'], [t('やめる', 'Cancel'), () => undefined, 'is-on']], face),
  missions: () => openMissions(ctx),
  settings: () => openSettings(),
  /** 建てる・置くモードを始める（撮影スクリプト用） */
  place: (id: string) => startPlacing(id),
  /** 段 UX1（撮影スクリプト用）：まだ掘りきっていない荒れ地の 1 マス目 */
  wasteCell: (): [number, number] | null => {
    for (let j = 0; j < s.n; j++) for (let i = 0; i < s.n; i++) if (wasteAt(s, i, j) >= 0 && !s.dig?.sites[wasteAt(s, i, j)]?.revived) return [i, j];
    return null;
  },
  /** つながった地図（撮影スクリプト用）：描いている隣のセクタ・縮小の札・いちばん縮小 */
  world: () => worldOf(s)?.regions.map((r) => ({ id: r.id, tier: r.tier, kind: r.kind, dx: r.dx, dy: r.dy })) ?? [],
  badges: () => sectorBadges(s),
  minZoom: () => minZoom(),
  /** 発掘作業（撮影スクリプト用）：荒れ地 k で始める・終える */
  dig: (k?: number) => startDig(k ?? s.dig?.cur ?? 0),
  digEnd: () => finishDig(),
  digOpen: () => digOpen(),
  /** 撮影スクリプト用：いまの荒れ地の壁の層 layer の (x, y) に、エクステ id（Epic なら 2 × 2）を埋める */
  digPlace: (id: number, x: number, y: number, layer = 0) => {
    const L = digSite(s);
    const f = L ? placeFind(L, { kind: 'ext', id }, x, y, layer) : null;
    refreshDig();
    return f ? { size: f.size } : null;
  },
  /** 段 DIG3（撮影スクリプト用）：いまの壁（爆弾の候補を動かして撮る）・爆発を起こす */
  digWall: () => digSite(s),
  digDetonate: (x: number, y: number) => {
    const h = detonate(s, x, y);
    refreshDig();
    return h;
  },
  /** 撮影スクリプト用：Epic のエクステの id（1 つ目） */
  epicId: () => allSeries.flatMap((x) => x.items).find((e) => e.rarity === 'Epic')?.id ?? null,
  /** 荒れ地の左上のマス（撮影スクリプト用） */
  wastes: () => wasteSpots(s.sector ?? 'c1'),
  /** 撮影スクリプト用：ダンジョンの番号・遺物の展示館の画面・展示館を建てる */
  DUNGEON,
  museum: () => openMuseum(ctx),
  /** 段 S1（撮影・確かめ用）：教えの図鑑を開く */
  lessons: () => openLessons(ctx),
  /** 撮影スクリプト用：ランドマップ・ランクアップの進出の確認（発掘 v2 の 7 段目） */
  land: () => openLand(ctx),
  rankUp: (id: string) => openRankUp(ctx, id),
  /** 撮影スクリプト用：スキルツリーを開く（focus のパネルを真ん中に・選んだ状態で） */
  skills: (focus?: string) => openSkills(ctx, focus),
  /** 撮影スクリプト用（段 UI5b）：k 番目の月次報告を開く（無ければ最後） */
  reportOpen: (k?: number) => {
    const r = s.reports[k ?? s.reports.length - 1];
    if (r) openMonthReport(ctx, r, reportHooks());
    return !!r;
  },
  speed: (v?: number) => (v != null ? ((speed = v), renderHud()) : speed),
  /** ドット絵のエフェクト（撮影・計測用）：鳴らす・数える・止める（比べる前の画面を撮る） */
  fx: { play: (id: FxId, x: number, y: number, o?: Parameters<typeof playFx>[3]) => playFx(id, x, y, o), stats: (reset?: boolean) => fxStats(reset), enable: (v: boolean) => setFxEnabled(v), clear: () => clearFx(), coin: (uid: number) => coinFx(uid), letter: (conquered: boolean) => letterFx(conquered), letterDemo: (conquered: boolean) => showLetter(120, conquered ? null : 'U', null, 0, conquered), town: (kind: 'revive' | 'dungeon', site: number) => (townFx.push({ kind, site, homes: 0 }), townFxNow()), dept: (d: DeptId) => newDeptBanner(d), gate: () => (gateOf(s) && centerOn(gateOf(s)!.i, gateOf(s)!.j), gateFx()), level: (v?: FxLevel) => (v ? setFxLevel(v) : fxLevel()), levels: (hero: number) => levelNews([{ hero, from: 4, to: 5, gain: { phy: 1 }, passives: [], cap: false }]), diplo: () => diploFx(toast(t('🌐 依頼を届けた！（撮影）', '🌐 Delivered! (demo)'))), craft: () => { const w = myWorkshop(s); if (w) craftFx(w.uid); }, poof: (uid: number) => { pendingShutter.push(uid); playShutters(); } },
  /** 発掘との出会い（撮影スクリプト用）：操作がないまま進んだ日数 */
  idle: (v?: number) => (v != null ? (idleDays = v) : idleDays),
};
