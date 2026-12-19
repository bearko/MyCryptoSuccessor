/**
 * 束 Q（W5E）：偉人の英語の声（voice_en.json）。
 * - 鍵は日本語の声（voice.json）にある人だけ・口ぐせと承認・成功のセリフがそろっている・1 行 60 字まで。
 * - 英語の表示では、決まったセリフ（lineOf）と口ぐせ（voiceQuip）が英語の声から出て、日本語の字が混ざらない。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

(globalThis as { MCW_LANG?: string }).MCW_LANG = 'en';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')) as Record<string, { tic: string[]; l: Record<string, string[]> }>;
const EN = read('../src/island/p1/heroes/voice_en.json');
const JA = read('../src/island/p1/heroes/voice.json');
const JP = /[぀-ヿ㐀-鿿＀-￯]/;

describe('偉人の英語の声', () => {
  it('よく出る人（最初の Common 8・Legendary・町の長）がそろい、形が正しい', () => {
    const need = [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 4002, 5001, 5004, 5008, 5011, 5027, 2023, 2006, 2026, 2030, 2036, 3037, 4007];
    for (const id of need) expect(EN[String(id)], String(id)).toBeTruthy();
    for (const [id, v] of Object.entries(EN)) {
      expect(JA[id], `voice.json に ${id} が無い`).toBeTruthy();
      expect(v.tic.length, id).toBeGreaterThan(0);
      for (const k of ['approved', 'success']) expect(v.l[k]?.length, `${id} ${k}`).toBeGreaterThan(0);
      for (const x of [...v.tic, ...Object.values(v.l).flat()]) {
        expect([...x].length, `${id}: ${x}`).toBeLessThanOrEqual(60);
        expect(JP.test(x), `${id}: ${x}`).toBe(false);
      }
    }
  });

  it('英語の表示では lineOf・voiceQuip が英語の声を返す', async () => {
    const V = await import('../src/island/p1/voice');
    await V.loadVoice();
    const ok = V.lineOf(5001, 'approved');
    expect(ok).toBe(EN['5001'].l.approved[0]);
    const q = V.voiceQuip(1003, 'sell', 3);
    expect(EN['1003'].tic).toContain(q);
    // 文を組み立てる声（日本語の型）は英語では使わない
    expect(V.voiceOf(5001)).toBeNull();
    expect(V.voiceSay(5001, 'x')).toBeNull();
    expect(V.voiceToast(5001, 'success', 'Nobunaga Oda')).toMatch(/^💬 Nobunaga Oda: “.+”$/);
  });
});
