// 束 Q（通しの確かめの軽い所見 W5Q1-07 の 16）：ランドマップの要約と進出の画面が、同じことを言う。
// はじめて上のランクへ進むときは、出店許可申請の費用はかからない（災害と徴収が起きる）。要約は「出店許可 150,000 G」と書いていた
import { describe, expect, it } from 'vitest';
import { SECTORS } from '../src/island/p1/data';
import { stateText } from '../src/island/p1/landui';
import { rankUpTier } from '../src/island/p1/reset';
import { newP1, openGate } from '../src/island/p1/model';

describe('ランドマップの要約の 1 行', () => {
  it('はじめて上のランクへ進む町は「◯◯ へ進出（出店許可の費用なし）」。同じランクの町は「出店許可 N G」', () => {
    const s = newP1(1);
    s.money = 1e7;
    s.cleared = true;
    openGate(s);
    expect(s.land).toBeTruthy();
    const up = SECTORS.find((d) => d.tier === 'U' && !d.soon)!;
    const same = SECTORS.find((d) => d.tier === 'C' && d.id !== (s.sector ?? 'c1') && !d.soon)!;
    expect(rankUpTier(s, up.id)).toBe('U');
    expect(stateText(s, up, 'open')).toMatch(/へ進出（出店許可の費用なし）/);
    expect(rankUpTier(s, same.id)).toBeNull();
    expect(stateText(s, same, 'open')).toMatch(/^出店許可 /);
  });
});
