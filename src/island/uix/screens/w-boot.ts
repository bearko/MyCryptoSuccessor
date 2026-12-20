/**
 * 段 UIX3w：世界の場面（町の制覇・ランドマップと進出・発掘）の新しい画面を、差し込み口へ入れる（s-boot.ts の install から呼ぶ）。
 * 切のときは、このファイルも、ここから読む画面と CSS も読まない。
 */
import type { UxwDeps } from '../../p1/uxw';
import { cheerMiniUx, openCelebrateUx, townPlateUx } from './cheer';
import { openCheerUx, openLetterUx } from './conquer';
import { digUx } from './dig';
import { notesUx } from './notes';
import { openDisasterUx, roadUx } from './disaster';
import { decoWorldUx, landPickUx, openLandUx, openRankUpUx, openSectorCardUx } from './land';
import { siteUx } from './site';
import { setW } from './w-deps';
import { uxw } from './w-slots';

/** 本体の関数の束を受け取って、差し込み口へ入れる */
export function installW(d: UxwDeps) {
  setW(d);
  uxw.letter = openLetterUx;
  uxw.cheer = openCheerUx;
  uxw.celebrate = openCelebrateUx;
  uxw.cheerMini = cheerMiniUx;
  uxw.townPlate = townPlateUx;
  uxw.land = openLandUx;
  uxw.landPick = landPickUx;
  uxw.rankUp = openRankUpUx;
  uxw.sectorCard = openSectorCardUx;
  uxw.deco = decoWorldUx;
  uxw.dig = digUx;
  uxw.notes = notesUx;
  uxw.disaster = openDisasterUx;
  uxw.road = roadUx;
  uxw.site = siteUx;
}
