/**
 * 段 UIX3a：この段の画面を、差し込み口（uxc）へ入れる（入のときだけ。s-boot.ts の install() から呼ぶ）。
 * 切のときは、このファイルも、ここから読む画面と CSS も読まない。
 */
import { nextLineEl } from './nextline';
import { openSignUx } from './prologue';
import type { UxcDeps } from '../../p1/uxc';
import { setC } from './c-deps';
import { installDress } from './c-dress';
import { uxc } from './c-slots';
import { drawerUx, pickExtUx, pickHeroUx } from './picker';
import { showTalkUx } from './talk';

let dressed = false;
export function installC(d: UxcDeps) {
  setC(d);
  uxc.talk = showTalkUx;
  // 束 Q（W2A）：次の一手の 1 行・序章の看板
  uxc.nextLine = nextLineEl;
  uxc.sign = openSignUx;
  uxc.drawer = drawerUx;
  uxc.pickHero = pickHeroUx;
  uxc.pickExt = pickExtUx;
  // 束 Q（W2B）：物語の画面（題のカード・石板・あゆみ）は、はじめて開くときに読む（起動の束に入れない）
  uxc.title = (o) => void import('./story').then((m) => m.titleCardUx(o));
  uxc.tablet = (o) => void import('./story').then((m) => m.tabletUx(o));
  uxc.ayumi = (o) => void import('./story').then((m) => m.ayumiUx(o));
  // 束 Q（W4D）：終章とエンディング（起動の束に入れない）
  uxc.finale = (o) => void import('./finale').then((m) => m.playFinaleUx(o));
  // 今の要素のまま着せ替える画面（お知らせ・窓・チュートリアル ほか）：絵文字をドットの絵に・主役のボタンを前の層へ
  const root = typeof document !== 'undefined' ? document.getElementById('isl-ui') : null;
  if (root && !dressed) {
    dressed = true;
    installDress(root);
  }
}
