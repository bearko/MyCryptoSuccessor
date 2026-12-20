// 束 R（R9c）：PC の説明の窓が右の帯（部門の帯・下の帯のキーの列）を隠さない置き方と、奥義の予告を表にする分け方
import { describe, expect, it } from 'vitest';
import { sideFits, sidePlace, sideRoom, sideTop } from '../src/island/uix/win';
import { masteryFacts, masterySplit } from '../src/island/uix/screens/mastery';

describe('PC の説明の窓の置き場所（右の帯を隠さない）', () => {
  // 1280×800：札 52〜808・右の帯（部門の帯 868〜1152・上 12〜190）・キーの列 1162〜
  const list = { left: 52, right: 808, top: 170, bottom: 790 };
  it('キーの列があれば、その手前までを幅として並べる（窓の右端がキーの列にかからない）', () => {
    const vw = sideRoom(1280, 1162, list);
    expect(vw).toBe(1162);
    expect(sideFits(list, vw)).toBe(true);
    const at = sidePlace(list, vw);
    expect(at.left).toBeGreaterThanOrEqual(list.right);
    expect(at.left + at.width).toBeLessThanOrEqual(1162);
  });
  it('キーの列が札より左（ありえない並び）や無いときは、画面の幅のまま', () => {
    expect(sideRoom(1280, null, list)).toBe(1280);
    expect(sideRoom(1280, 600, list)).toBe(1280);
  });
  it('部門の帯と横に重なるなら、帯の下から始める。帯の下の空きが少なければ、今までどおり札の上から', () => {
    const at = sidePlace(list, 1162);
    const band = { left: 868, right: 1152, bottom: 190 };
    expect(sideTop(at, list, band)).toEqual({ top: 198, height: 592 });
    expect(sideTop(at, list, null)).toEqual({ top: 170, height: 620 });
    expect(sideTop(at, { top: 170, bottom: 400 }, band)).toEqual({ top: 170, height: 230 });
    expect(sideTop({ left: 100, width: 300 }, list, band)).toEqual({ top: 170, height: 620 });
  });
});

describe('奥義の予告を「名前 → 効果」の表に（文は変えない）', () => {
  it('最初の「：」で分け、うしろの準備中の括弧書きを外す', () => {
    expect(masterySplit('奥義 1：税率 −5%（準備中）')).toEqual(['奥義 1', '税率 −5%']);
    expect(masterySplit('マーケ × カスタマーサポート：炎上の被害 半分・リピーター +15%（両方の理解度 10・準備中）')).toEqual(['マーケ × カスタマーサポート', '炎上の被害 半分・リピーター +15%']);
    expect(masterySplit('Mastery 2: morale never drops (coming soon)')).toEqual(['Mastery 2', 'morale never drops']);
  });
  it('表は 5 行まで・改行で 2 本入っている文も 1 行ずつ', () => {
    const rows = masteryFacts(['奥義 1：A（準備中）', '奥義 2：B（準備中）', '奥義 3：C（準備中）', 'X × Y：D（準備中）\nZ × W：E（準備中）', '余り：F']);
    expect(rows).toHaveLength(5);
    expect(rows[4]).toEqual(['Z × W', 'E']);
  });
});
