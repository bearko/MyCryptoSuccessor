import { describe, expect, it } from 'vitest';
import { newP1 } from '../src/island/p1/model';
import { SECTORS } from '../src/island/p1/data';
import { LOOK_HOMES, cellHash, townLooks } from '../src/island/p1/townlook';

/** 町を作ったときの町並みの指紋（遊びにかかわる値：建物の id・位置・向き・持ち主・世帯・地面・広さ・乱数の種） */
function fingerprint(s: ReturnType<typeof newP1>): string {
  const str = JSON.stringify({ n: s.n, seed: s.seed, sector: s.sector, ground: s.ground, b: s.buildings.map((b) => [b.uid, b.id, b.i, b.j, b.dir, b.owner, b.left]), nextUid: s.nextUid });
  let h = 2166136261;
  for (let k = 0; k < str.length; k++) {
    h ^= str.charCodeAt(k);
    h = Math.imul(h, 16777619);
  }
  return `${str.length}:${(h >>> 0).toString(16)}`;
}

/**
 * R10-03 の前（main a480905。8db2854 でも同じ）で作った指紋。見た目の選び方を足しても、町を作る遊びの値は 1 つも変わらない。
 * （町の組み立て populate・data.ts は触っていない。見た目は townlook.ts が描くときに選ぶだけ）
 */
const BEFORE: Record<string, string> = {
  c1: '3935:890670f2',
  c2: '3940:92cf6961',
  c3: '3935:114dd5d0',
  c4: '4430:ac0c18b2',
  c5: '3939:b09d2266',
  c6: '3634:8e33ac5',
  c7: '3940:240cf3a',
  c8: '3939:ae0a9773',
  u1: '6575:80a3106c',
  u2: '6576:a2af5a29',
  u3: '6576:49f45c99',
  u4: '6576:94a4271f',
  u5: '7450:598db1ef',
  r1: '7198:91398e71',
  r2: '7198:ae069a3b',
  r3: '7183:bd616e9',
  r4: '8084:5050fee9',
  e1: '11014:a9d316fa',
  e2: '10127:b1d6fb7a',
  e3: '11931:e3190398',
  // 束 Q-4c：都の中身（老舗 4 社・家 ×1.4 ほか）を入れたので、都だけ値が変わった（ほかの 20 町は前と同じ）
  l1: '11725:5f743d3',
};

describe('R10-03：町の見た目はランクと町の個性で変わるが、遊びの値は変えない', () => {
  it('全 21 町：町を作ったときの状態が前と同じ', () => {
    const got: Record<string, string> = {};
    for (const sec of SECTORS) got[sec.id] = fingerprint(newP1(20261219, sec.tier as never, sec.id));
    expect(Object.keys(got)).toHaveLength(21);
    expect(got).toEqual(BEFORE);
  });
  it('見た目を選んでも状態を書き換えない・同じ町はいつも同じ見た目', () => {
    for (const sec of SECTORS) {
      const s = newP1(7, sec.tier as never, sec.id);
      const fp = fingerprint(s);
      const a = townLooks(sec.id, sec.tier, s.n, s.buildings);
      const b = new Map(a);
      townLooks('x', 'C', 1, []);
      expect(townLooks(sec.id, sec.tier, s.n, s.buildings)).toEqual(b);
      expect(fingerprint(s)).toBe(fp);
      // 替えるのは町の住宅だけ
      for (const uid of a.keys()) {
        const bd = s.buildings.find((x) => x.uid === uid)!;
        expect(bd.owner).toBe('town');
        expect(LOOK_HOMES.has(bd.id)).toBe(true);
      }
    }
  });
  it('ランクが上がるほど町並みが変わる（Common は目印だけ・Epic は住宅の 3 割ほど）', () => {
    const share = (id: string) => {
      const sec = SECTORS.find((x) => x.id === id)!;
      const s = newP1(7, sec.tier as never, id);
      const homes = s.buildings.filter((b) => b.owner === 'town' && LOOK_HOMES.has(b.id)).length;
      const looks = townLooks(id, sec.tier, s.n, s.buildings);
      return { n: looks.size, kinds: new Set(looks.values()).size, ratio: looks.size / homes };
    };
    expect(share('c1').n).toBe(0);
    expect(share('c5').n).toBeGreaterThanOrEqual(2);
    expect(share('u1').ratio).toBeGreaterThan(0.08);
    expect(share('r1').ratio).toBeGreaterThan(share('u1').ratio - 0.05);
    expect(share('e1').ratio).toBeGreaterThan(0.25);
    expect(share('e1').kinds).toBeGreaterThanOrEqual(4);
  });
  it('マスから決まる値は遊びの乱数を使わない（同じ入力なら同じ値・0〜1）', () => {
    expect(cellHash('c1', 3, 4)).toBe(cellHash('c1', 3, 4));
    expect(cellHash('c1', 3, 4)).not.toBe(cellHash('c2', 3, 4));
    for (let k = 0; k < 50; k++) {
      const v = cellHash('e1', k, 50 - k, 2);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
