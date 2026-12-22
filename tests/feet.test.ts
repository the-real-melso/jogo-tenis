import { expect, test } from 'vitest';
import { Feet } from '../src/game/feet';

/** Corre com a velocidade dada e mede quanto um pé apoiado andou, e o maior afastamento do corpo. */
function run(vel: (t: number) => [number, number], seconds = 4, dt = 1 / 60) {
  const f = new Feet();
  let vx = 0, vz = 0, x = 0, z = 0, slid = 0, far = 0, steps = 0;
  for (let t = 0; t < seconds; t += dt) {
    const [wx, wz] = vel(t), k = Math.min(1, dt * 12); // a mesma arrancada da partida
    vx += (wx - vx) * k; vz += (wz - vz) * k;
    x += vx * dt; z += vz * dt;
    const was = f.feet.map((p) => ({ ...p }));
    f.update(dt, [{ x: x - 0.12, z }, { x: x + 0.12, z }], vx, vz);
    f.feet.forEach((p, i) => {
      if (was[i].t >= 1 && p.t < 1) steps++;
      if (t > dt && was[i].t >= 1 && p.t >= 1) slid = Math.max(slid, Math.hypot(p.x - was[i].x, p.z - was[i].z));
      far = Math.max(far, Math.hypot(p.x - x, p.z - z));
    });
  }
  return { slid, far, steps, up: Math.max(...f.feet.map((p) => p.up)) };
}

test('pé apoiado não desliza, em qualquer direção', () => {
  for (const [vx, vz] of [[3, 0], [-5, 0], [0, 4], [3, -3], [0.6, 0]]) expect(run(() => [vx, vz]).slid).toBe(0);
});
test('pés acompanham o corpo mesmo no pique', () => {
  for (const v of [2, 4, 6]) expect(run(() => [v, 0]).far).toBeLessThan(0.95);
});
test('troca brusca de direção não deixa o pé para trás', () => {
  expect(run((t) => [Math.sin(t * 5) > 0 ? 5 : -5, 0]).far).toBeLessThan(0.95);
});
test('parado, os dois pés ficam no chão', () => {
  const r = run((t) => [t < 1 ? 3 : 0, 0]);
  expect(r.up).toBe(0);
  expect(run(() => [0, 0]).steps).toBe(0);
});
test('mudar de lugar entre pontos não estica as pernas', () => {
  const f = new Feet(), at = (x: number) => [{ x: x - 0.1, z: 0 }, { x: x + 0.1, z: 0 }] as [{ x: number; z: number }, { x: number; z: number }];
  f.update(1 / 60, at(0), 0, 0);
  f.update(1 / 60, at(4), 0, 0);
  expect(f.feet[0].x).toBeCloseTo(3.9);
});
