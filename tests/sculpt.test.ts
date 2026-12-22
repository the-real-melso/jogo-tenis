import { expect, test } from 'vitest';
import { addSkin, sculpt } from '../src/game/sculpt';

test('a esfera esculpida tem o raio certo, é fechada e olha para fora', () => {
  const g = sculpt([{ a: [0, 1, 0], r: 0.2 }], 0.03);
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index!;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i) - 1, p.getZ(i)];
    expect(Math.hypot(x, y, z)).toBeCloseTo(0.2, 1.7);
    expect(x * n.getX(i) + y * n.getY(i) + z * n.getZ(i)).toBeGreaterThan(0.15);
  }
  const edges = new Map<string, number>();
  let volume = 0;
  for (let i = 0; i < ix.count; i += 3) {
    const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
    t.forEach((a, k) => { const b = t[(k + 1) % 3]; const key = a < b ? `${a}-${b}` : `${b}-${a}`; edges.set(key, (edges.get(key) ?? 0) + 1); });
    const [a, b, c] = t.map((v) => [p.getX(v), p.getY(v) - 1, p.getZ(v)]);
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  expect([...edges.values()].every((n) => n === 2)).toBe(true);
  expect(volume).toBeGreaterThan(0.028); // positivo = faces viradas para fora; 4/3πr³ = 0.0335
});

test('os pesos somam um e seguem o osso mais próximo', () => {
  const g = addSkin(sculpt([{ a: [0, 0, 0], b: [0, 1, 0], r: 0.08 }], 0.04), [[[0, 0, 0], [0, 0.5, 0]], [[0, 0.5, 0], [0, 1, 0]]], [0, 1]);
  const p = g.attributes.position, w = g.attributes.skinWeight, s = g.attributes.skinIndex;
  for (let i = 0; i < p.count; i++) {
    expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 4);
    if (Math.abs(p.getY(i) - 0.5) > 0.2) expect(s.getX(i)).toBe(p.getY(i) > 0.5 ? 1 : 0);
  }
});
