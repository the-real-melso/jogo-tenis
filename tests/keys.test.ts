import { expect, test } from 'vitest';
import { Directions, LINGER } from '../src/keys';

test('segurada vale sempre; solta vale só por um instante', () => {
  const d = new Directions();
  expect(d.down('arrowleft', 0)).toBe(true);
  expect(d.read(9000)).toEqual({ x: -1, y: 0 });
  d.up('arrowleft', 9000);
  expect(d.read(9000 + LINGER - 1).x).toBe(-1);
  expect(d.read(9000 + LINGER).x).toBe(0);
});
test('mira e efeito juntos, com setas ou letras', () => {
  const d = new Directions();
  d.down('d', 0); d.down('arrowup', 5);
  expect(d.read(10)).toEqual({ x: 1, y: 1 });
});
test('opostas: vale a última, e volta para a que ficou', () => {
  const d = new Directions();
  d.down('a', 0); d.down('d', 10);
  expect(d.read(20).x).toBe(1);
  d.up('d', 30);
  expect(d.read(40).x).toBe(-1);
});
test('perder o foco solta tudo, e outras teclas não contam', () => {
  const d = new Directions();
  d.down('w', 0); d.clear();
  expect(d.read(1)).toEqual({ x: 0, y: 0 });
  expect(d.down('f', 2)).toBe(false);
});
