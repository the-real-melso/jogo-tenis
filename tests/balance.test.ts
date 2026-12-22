import { expect, test } from 'vitest';
import { LEVEL_IDS, levelFor, RIVAL_IDS } from '../src/game/rivals';
import { simulate } from './simulate';

// Desvio do tempo de golpe do jogador simulado, em segundos.
const GOOD = 0.09, AVERAGE = 0.14, BEGINNER = 0.18;

for (const rival of RIVAL_IDS)
  test(`níveis graduados contra ${rival}`, () => {
    const win = (sd: number, level: (typeof LEVEL_IDS)[number]) => {
      const r = simulate(sd, 40, false, levelFor(level, rival));
      expect(r.unfinished).toBe(0);
      return r.win;
    };
    expect(win(BEGINNER, 'easy')).toBeGreaterThan(0.6);
    const medium = win(AVERAGE, 'medium');
    expect(medium).toBeGreaterThan(0.3);
    expect(medium).toBeLessThan(0.85);
    expect(win(AVERAGE, 'hard')).toBeLessThan(0.3);
    expect(win(GOOD, 'hard')).toBeGreaterThan(0.3);
  });

test('balançar o braço sem parar perde até no médio', () => {
  expect(simulate(0, 40, true).win).toBeLessThan(0.1);
});

test('mandar lob sem parar e sem mirar o tempo também perde', () => {
  expect(simulate(0, 40, 'lob').win).toBeLessThan(0.2);
});
