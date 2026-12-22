import { expect, test } from 'vitest';
import { COURT, launch, predictContact, stepBall, type Ball } from '../src/game/physics';

const run = (b: Ball, until: (r: string | null) => boolean, max = 4) => {
  for (let t = 0; t < max; t += 1 / 120) { const r = stepBall(b, 1 / 120); if (until(r)) return t; }
  return null;
};

test('a bola lançada cai no alvo no tempo pedido, passando pela rede', () => {
  for (const T of [0.9, 1.2, 1.5]) {
    const from = { x: 1, y: 1, z: 12 }, to = { x: -3, y: 0, z: -8 };
    const b: Ball = { p: { ...from }, v: launch(from, to, T) };
    let net = false;
    const t = run(b, (r) => { net ||= r === 'net'; return r === 'bounce'; });
    expect(net).toBe(false);
    expect(t!).toBeCloseTo(T, 1);
    expect(b.p.x).toBeCloseTo(-3, 0);
    expect(b.p.z).toBeCloseTo(-8, 0);
  }
});

test('bola baixa para na rede', () => {
  const b: Ball = { p: { x: 0, y: 0.8, z: 3 }, v: { x: 0, y: 0, z: -12 } };
  expect(run(b, (r) => r === 'net')).not.toBeNull();
  expect(b.p.z).toBeGreaterThan(0);
});

test('o ponto de contato fica depois do quique, em altura confortável', () => {
  const from = { x: 0, y: 1, z: -12 };
  const c = predictContact({ p: from, v: launch(from, { x: 2, y: 0, z: 8 }, 1.3) });
  expect(c.time).toBeGreaterThan(c.bounce);
  expect(c.y).toBeGreaterThan(0.5);
  expect(c.y).toBeLessThan(1.5);
  expect(c.z).toBeGreaterThan(8);
  expect(c.z).toBeLessThan(COURT.halfLength + 4);
});

test('topspin cai no mesmo alvo e salta mais; slice quica baixo', () => {
  const shot = (spin: number) => {
    const from = { x: 0, y: 1, z: 12 }, to = { x: 1, y: 0, z: -8 };
    const b: Ball = { p: { ...from }, v: launch(from, to, 1.3, spin), spin };
    const c = predictContact({ p: { ...b.p }, v: { ...b.v }, spin });
    while (stepBall(b, 1 / 240) !== 'bounce');
    expect(b.p.x).toBeCloseTo(1, 1);
    expect(b.p.z).toBeCloseTo(-8, 0);
    return c.y;
  };
  expect(shot(1)).toBeGreaterThan(shot(0) * 1.2);
  expect(shot(-1)).toBeLessThan(shot(0) * 0.75);
});
