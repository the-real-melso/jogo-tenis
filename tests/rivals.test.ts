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
    const aces = events.filter((e, i) => e.type === 'hit' && e.by === 'cpu' && e.kind === 'serve' && events.slice(i).find((x) => x.type === 'point' && x.reason !== 'missed') === events.slice(i).find((x) => x.type === 'point'));
    expect(events.some((e) => e.type === 'hit' && e.by === 'cpu' && e.kind === 'serve')).toBe(true);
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

test('a bruxa põe efeito em toda bola de troca, dos dois tipos', () => {
  const spins: number[] = [];
  const m: Match = new Match({ hand: 'right', seed: 4, level: { ...levelFor('medium', 'witch'), error: 0 }, onEvent: (e) => { if (e.type === 'hit' && e.by === 'cpu' && e.kind === 'drive') spins.push(e.spin); } });
  for (let i = 0; i < 120 * 200 && m.phase !== 'over'; i++) {
    m.step(1 / 120);
    if (m.canServe) m.swing('forehand', 0.5, 0);
    if (m.phase === 'rally' && m.receiver === 'me' && m.contact && Math.abs(m.time - m.contact.time) < 0.01) m.swing(m.side!, 0.5, 0);
  }
  const both = spins.filter((s) => s !== 0);
  expect(both.length).toBeGreaterThan(4);
  expect(Math.min(...both)).toBeLessThan(0);
  expect(Math.max(...both)).toBeGreaterThan(0);
});

test('escolha salva inválida cai no padrão', () => {
  expect(pick(LEVEL_IDS, null, 'medium')).toBe('medium');
  expect(pick(LEVEL_IDS, 'xyz', 'medium')).toBe('medium');
  expect(pick(LEVEL_IDS, 'hard', 'medium')).toBe('hard');
});

test('só o lob da IA vira bola de smash, em qualquer nível', () => {
  let high = 0, lobs = 0;
  for (const l of LEVEL_IDS) for (const r of RIVAL_IDS) {
    const m: Match = new Match({ hand: 'right', seed: 9, level: levelFor(l, r), onEvent: (e) => {
      if (e.type !== 'hit' || e.by !== 'cpu') return;
      if (e.kind === 'lob') lobs++;
      if (m.high) high++;
      if (m.high) expect(e.kind).toBe('lob');
    } });
    for (let i = 0; i < 120 * 400 && m.phase !== 'over'; i++) {
      m.step(1 / 120);
      if (m.canServe) m.swing('forehand', 0.5, 0);
      if (m.phase === 'rally' && m.receiver === 'me' && m.contact && m.time >= m.contact.time) m.swing(m.side!, 0.4, 0);
    }
  }
  expect(lobs).toBeGreaterThan(5);
  expect(high).toBe(lobs);
});
