import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { runWeak } from '../scripts/island/weak';
it('weak', () => {
  const r = runWeak('guided', Number(process.env.SEED ?? 1));
  const lines = r.months.filter((m) => m.sector !== 'c1').map((m) => `${m.sector} m${m.m} rk${m.rank} rev${m.rev} top${m.top} $${m.money} staff${m.staff} idle${m.idle} b${m.benches} sh${m.shops} rp${m.rp} st${m.streak} tp${m.topics.join('/')} jam:${m.jam} stall:${m.stall} | ${m.moves.join(' ; ')} || ${m.notes.slice(0,3).join(' ; ')}`);
  writeFileSync('/tmp/w3a/weak-' + (process.env.TAG ?? 'x') + '.txt', [r.stop, JSON.stringify(r.towns), ...lines].join('\n'));
}, 1200000);
