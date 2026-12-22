import { expect, test } from 'vitest';
import { makePrompts, Trial, TIMING as T } from '../src/trial';

const step = T.prompt + T.rest;
const at = (i: number) => T.countdown + i * step + 500;
const still = T.countdown + 10 * step + 500;

test('cinco de cada golpe', () => {
  const p = makePrompts();
  expect(p).toHaveLength(10);
  expect(p.filter((x) => x === 'forehand')).toHaveLength(5);
});

test('9 de 10 e nada parado: aprovado', () => {
  const p = makePrompts();
  const t = new Trial(0, p);
  p.slice(0, 9).forEach((s, i) => t.swing(s, at(i)));
  expect(t.view(T.countdown + 10 * step + T.still + 1).phase).toBe('done');
  expect(t.report()).toMatchObject({ correct: 9, missed: 1, wrong: 0, falseStill: 0, passed: true });
});

test('golpe trocado, golpe extra e disparo parado são contados', () => {
  const p = makePrompts();
  const t = new Trial(0, p);
  p.forEach((s, i) => t.swing(s, at(i)));
  t.swing('forehand', at(0) + 900);
  t.swing('forehand', still + T.settle);
  expect(t.report()).toMatchObject({ correct: 10, extra: 1, falseStill: 1, passed: false });
  const w = new Trial(0, ['forehand']);
  w.swing('backhand', at(0));
  expect(w.report()).toMatchObject({ wrong: 1, correct: 0, passed: false });
});

test('fases e instrução em cada momento', () => {
  const t = new Trial(1000, makePrompts());
  expect(t.view(1000).phase).toBe('countdown');
  expect(t.view(1000 + at(0))).toMatchObject({ phase: 'prompt', index: 0 });
  expect(t.view(1000 + T.countdown + T.prompt + 10).phase).toBe('rest');
  expect(t.view(1000 + still).phase).toBe('still');
});

test('guarda a maior velocidade de cada pedido para ajustar a sensibilidade', () => {
  const t = new Trial(0, makePrompts());
  t.motion(2, at(0));
  t.motion(3.1, at(0) + 50);
  expect(t.report().rows[0]).toMatchObject({ got: null, peak: 3.1 });
});
