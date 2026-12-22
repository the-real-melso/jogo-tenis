import { expect, test } from 'vitest';
import { Match, type GameEvent } from '../src/game/match';
import { LEVEL_IDS, levelFor, pick, RIVAL_IDS } from '../src/game/rivals';

test('todo saque da IA entra, em qualquer combinação', () => {
  for (const l of LEVEL_IDS) for (const r of RIVAL_IDS) {
    const events: GameEvent[] = [];
    const m = new Match({ hand: 'right', seed: 5, level: levelFor(l, r), onEvent: (e) => events.push(e) });
    // Sem rebater, a IA saca nos pontos 2 e 3; o ponto precisa acabar porque o jogador não rebateu.
    for (let i = 0; i < 120 * 60; i++) {
      m.step(1 / 120);
      if (m.canServe) m.swing('forehand', 0.5, 0);
    }
    const aces = events.filter((e, i) => e.type === 'hit' && e.by === 'cpu' && e.serve && events.slice(i).find((x) => x.type === 'point' && x.reason !== 'missed') === events.slice(i).find((x) => x.type === 'point'));
    expect(events.some((e) => e.type === 'hit' && e.by === 'cpu' && e.serve)).toBe(true);
    expect(aces).toEqual([]);
  }
});

test('cada adversário tem a sua marca', () => {
  const [wall, count, digger] = (['scarecrow', 'count', 'digger'] as const).map((r) => levelFor('medium', r));
  expect(wall.error).toBeLessThan(count.error);
  expect(count.cpuFlight).toBeLessThan(wall.cpuFlight);
  expect(count.cpuAim).toBeGreaterThan(wall.cpuAim);
  expect(digger.serveFlight).toBeLessThan(Math.min(wall.serveFlight, count.serveFlight));
  expect(digger.cpuSpeed).toBeLessThan(wall.cpuSpeed);
});

test('escolha salva inválida cai no padrão', () => {
  expect(pick(LEVEL_IDS, null, 'medium')).toBe('medium');
  expect(pick(LEVEL_IDS, 'xyz', 'medium')).toBe('medium');
  expect(pick(LEVEL_IDS, 'hard', 'medium')).toBe('hard');
});
