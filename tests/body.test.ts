import { expect, test } from 'vitest';
import { BodyTracker, framing, type Point } from '../src/body';

/** Pessoa de frente, imagem não espelhada: a direita dela fica à esquerda da imagem. */
export function person(over: Record<number, Partial<Point>> = {}): Point[] {
  const p: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
  p[0] = { x: 0.5, y: 0.2, visibility: 1 };
  p[11] = { x: 0.6, y: 0.35, visibility: 1 };
  p[12] = { x: 0.4, y: 0.35, visibility: 1 };
  p[23] = { x: 0.56, y: 0.75, visibility: 1 };
  p[24] = { x: 0.44, y: 0.75, visibility: 1 };
  p[15] = { x: 0.8, y: 0.5, visibility: 1 };
  p[16] = { x: 0.2, y: 0.5, visibility: 1 };
  for (const [i, o] of Object.entries(over)) p[+i] = { ...p[+i], ...o };
  return p;
}

test('u é positivo no lado da mão dominante, para destros e canhotos', () => {
  expect(new BodyTracker('right').sample(person(), 1, 0)!.u).toBeCloseTo(0.75);
  expect(new BodyTracker('left').sample(person(), 1, 0)!.u).toBeCloseTo(0.75);
  expect(new BodyTracker('right').sample(person({ 16: { x: 0.7 } }), 1, 0)!.u).toBeCloseTo(-0.5);
});

test('sem ombros visíveis não há amostra', () => {
  expect(new BodyTracker('right').sample(person({ 11: { visibility: 0.1 } }), 1, 0)).toBeNull();
});

test('quadril fora do quadro ainda permite medir pela largura dos ombros', () => {
  const s = new BodyTracker('right').sample(person({ 23: { y: 1.2 }, 24: { y: 1.2 } }), 1, 0);
  expect(s!.u).toBeGreaterThan(0.5);
});

test('avisos de enquadramento', () => {
  expect(framing(person())).toBeNull();
  expect(framing(null)).toMatch(/não estou vendo/i);
  expect(framing(person({ 0: { y: -0.05 } }))).toMatch(/cabeça/i);
  expect(framing(person({ 23: { y: 1.1 }, 24: { y: 1.1 } }))).toMatch(/afaste/i);
  expect(framing(person({ 11: { x: 1.05 } }))).toMatch(/centro/i);
  expect(framing(person({ 23: { y: 0.42 }, 24: { y: 0.42 } }))).toMatch(/perto/i);
});
