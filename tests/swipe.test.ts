import { expect, test } from 'vitest';
import { levelFor } from '../src/game/rivals';
import { Match, type GameEvent } from '../src/game/match';
import { readGesture, type Touch } from '../src/swipe';
import { simulate } from './simulate';

/** Caminho por pontos [ms, x, y], com amostras a cada 8 ms, numa tela de 390 de altura. */
function read(keys: [number, number, number][]) {
  const path: Touch[] = [];
  keys.forEach(([t, x, y], i) => {
    if (!i) return path.push({ t, x, y });
    const [t0, x0, y0] = keys[i - 1], n = Math.max(1, Math.round((t - t0) / 8));
    for (let k = 1; k <= n; k++) path.push({ t: t0 + ((t - t0) * k) / n, x: x0 + ((x - x0) * k) / n, y: y0 + ((y - y0) * k) / n });
  });
  return readGesture(path, 390) as { kind: string; aim: number; power: number; delay: number };
}

test('toque curto continua sendo toque', () => {
  expect(read([[0, 100, 200], [60, 103, 202]]).kind).toBe('tap');
});
test('a direção do dedo vira a mira e a velocidade vira força', () => {
  expect(read([[0, 400, 300], [150, 400, 150]])).toMatchObject({ kind: 'drive', aim: 0 });
  expect(read([[0, 400, 300], [150, 300, 200]]).aim).toBeCloseTo(-1);
  expect(read([[0, 400, 300], [150, 500, 200]]).aim).toBeCloseTo(1);
  expect(read([[0, 400, 300], [120, 400, 120]]).power).toBeGreaterThan(read([[0, 400, 300], [400, 400, 120]]).power + 0.4);
});
test('para baixo é slice; descer e subir é lob, com a direção da subida', () => {
  expect(read([[0, 400, 150], [150, 430, 300]])).toMatchObject({ kind: 'slice' });
  const lob = read([[0, 400, 200], [120, 400, 280], [300, 460, 160]]);
  expect(lob.kind).toBe('lob');
  expect(lob.aim).toBeCloseTo(0.5);
});
test('apoiar o dedo e esperar a bola não atrapalha', () => {
  const g = read([[0, 300, 200], [100, 400, 300], [900, 400, 300], [1050, 400, 150]]);
  expect(g).toMatchObject({ kind: 'drive' });
  expect(Math.abs(g.aim)).toBeLessThan(0.1);
  expect(g.power).toBeGreaterThan(0.5);
});

/** Bate no tempo certo com a mira pedida e devolve onde a bola veio e onde quicou. */
function land(shot: 'drive' | 'lob', aim: number, seed: number, hand: 'right' | 'left') {
  let at: number | null = null, mine = false;
  const m: Match = new Match({ hand, seed, level: { ...levelFor('medium', 'scarecrow'), error: 0 }, onEvent: (e: GameEvent) => {
    if (e.type === 'hit') mine = e.by === 'me' && e.kind !== 'serve';
    if (e.type === 'bounce' && mine && at === null) at = e.at.x;
  } });
  let from: number | null = null;
  for (let i = 0; i < 120 * 25 && at === null; i++) {
    m.step(1 / 120);
    if (m.canServe) m.swing('forehand', 0.2, 0);
    if (from === null && m.phase === 'rally' && m.receiver === 'me' && m.contact && !m.high && m.time >= m.contact.time) {
      from = m.contact.x;
      m.swing(shot === 'lob' ? 'lob' : m.side!, 0.5, 0, 0, aim);
    }
  }
  return from === null || at === null ? null : { from, at: at as number };
}
for (const hand of ['right', 'left'] as const) for (const shot of ['drive', 'lob'] as const)
  test(`reto vai na paralela e diagonal cruza, dentro da quadra (${shot}, ${hand})`, () => {
    let seen = 0;
    for (let seed = 1; seed < 25; seed++) {
      const straight = land(shot, 0, seed, hand);
      if (!straight || Math.abs(straight.from) < 1) continue;
      seen++;
      const s = Math.sign(straight.from), cross = land(shot, -s, seed, hand)!;
      expect(straight.at * s).toBeGreaterThan(0.5);
      expect(cross.at * s).toBeLessThan(-1);
      for (const r of [straight, cross]) expect(Math.abs(r.at)).toBeLessThan(4.1);
    }
    expect(seen).toBeGreaterThan(5);
  });

test('mirar ajuda, mas não dispensa olhar a bola', () => {
  expect(simulate(0, 40, 'aim').win).toBeLessThan(0.2);
  expect(simulate(0.18, 40, false, levelFor('easy', 'scarecrow'), true).win).toBeGreaterThan(0.6);
  const medium = simulate(0.14, 40, false, levelFor('medium', 'scarecrow'), true).win, hard = simulate(0.14, 40, false, levelFor('hard', 'scarecrow'), true).win;
  console.log('mirando: médio', medium, 'difícil', hard);
  expect(medium).toBeLessThan(0.95);
  expect(hard).toBeLessThan(0.6);
});
