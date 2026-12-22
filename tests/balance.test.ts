import { expect, test } from 'vitest';
import { simulate } from './simulate';

test('nível médio: tempo bom vence, tempo mediano disputa, braço sem parar perde', () => {
  const good = simulate(0.11), mid = simulate(0.14), weak = simulate(0.2), spam = simulate(0, 60, true);
  for (const s of [good, mid, weak, spam]) expect(s.unfinished).toBe(0);
  expect(good.win).toBeGreaterThan(0.7);
  expect(mid.win).toBeGreaterThan(0.3);
  expect(mid.win).toBeLessThan(0.75);
  expect(weak.win).toBeLessThan(0.2);
  expect(spam.win).toBeLessThan(0.1);
  expect(mid.rally).toBeGreaterThan(4);
  expect(mid.rally).toBeLessThan(10);
});
