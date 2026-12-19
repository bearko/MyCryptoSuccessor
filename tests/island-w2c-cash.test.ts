// 束 Q（W2C・所見 R3-21）：上の帯の資金の赤い数に添える理由（増えた費用の大きい順に 2 行まで）
import { describe, expect, it } from 'vitest';
import { costWhy } from '../src/island/uix/screens/hud';

describe('お金が減る理由', () => {
  it('増えた費用の大きい順に 2 行まで', () => {
    expect(costWhy({ materials: 2400, wages: 2711, ads: 10 })).toEqual(['−2,711 給料', '−2,400 素材']);
  });
  it('理由が無ければ空（売上の入りなど）', () => {
    expect(costWhy({})).toEqual([]);
    expect(costWhy({ unknown: 500 })).toEqual([]);
  });
});
