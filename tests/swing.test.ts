import { expect, test } from 'vitest';
import { SwingDetector } from '../src/swing';

type Key = [ms: number, u: number, v?: number];
/** Interpola pontos-chave na taxa pedida e devolve os golpes detectados. */
function play(keys: Key[], fps = 30, noise = 0) {
  const d = new SwingDetector(3.5);
  const out: string[] = [];
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
  const end = keys[keys.length - 1][0];
  for (let t = 0; t <= end; t += 1000 / fps) {
    const i = Math.max(1, keys.findIndex((k) => k[0] >= t));
    const [a, b] = [keys[i - 1], keys[i]];
    const f = (t - a[0]) / (b[0] - a[0]);
    const s = f * f * (3 - 2 * f);
    const r = d.push({ t, u: a[1] + (b[1] - a[1]) * s + rnd(), v: (a[2] ?? 0.4) + ((b[2] ?? 0.4) - (a[2] ?? 0.4)) * s + rnd() });
    if (r) out.push(r.stroke);
  }
  return out;
}
// pronto → prepara → bate → segura → volta
const forehand: Key[] = [[0, 0.1], [300, 0.1], [700, 1], [950, -0.5], [1200, -0.5], [1900, 0.1], [2300, 0.1]];
const backhand: Key[] = [[0, 0.1], [300, 0.1], [700, -0.5], [950, 1], [1200, 1], [1900, 0.1], [2300, 0.1]];

for (const fps of [15, 24, 30, 60]) {
  test(`um golpe por movimento a ${fps} quadros/s`, () => {
    expect(play(forehand, fps)).toEqual(['forehand']);
    expect(play(backhand, fps)).toEqual(['backhand']);
  });
}

test('preparação rápida não conta como o golpe oposto', () => {
  expect(play([[0, 0.1], [300, 0.1], [480, 1], [1500, 1]])).toEqual([]);
  expect(play([[0, 0.45], [300, 0.45], [480, -0.4], [1500, -0.4]])).toEqual([]);
});

test('volta rápida logo depois do golpe não conta', () => {
  expect(play([[0, 1], [300, 1], [550, -0.5], [600, -0.5], [900, 0.4], [1500, 0.4]])).toEqual(['forehand']);
});

test('troca de golpes seguida funciona', () => {
  expect(play([[0, 1], [300, 1], [550, -0.5], [1500, -0.5], [1750, 1], [2000, 1]])).toEqual(['forehand', 'backhand']);
});

test('parado com tremor, movimento lento e braço subindo não disparam', () => {
  expect(play([[0, 0.3], [15000, 0.3]], 30, 0.04)).toEqual([]);
  expect(play([[0, 1], [1500, -0.5], [3000, 1]])).toEqual([]);
  expect(play([[0, 0.7, 1], [250, 0.1, -1.2], [800, 0.1, -1.2]])).toEqual([]);
});

test('salto do marcador por um quadro não dispara', () => {
  const d = new SwingDetector(3.5);
  const us = [0.8, 0.8, 0.8, -0.3, 0.8, 0.8, 0.8];
  expect(us.map((u, i) => d.push({ t: i * 33, u, v: 0 })).filter(Boolean)).toEqual([]);
});

test('perda do corpo no meio do movimento não vira golpe', () => {
  const d = new SwingDetector(3.5);
  d.push({ t: 0, u: 1, v: 0 });
  d.push({ t: 33, u: 0.8, v: 0 });
  expect(d.push({ t: 600, u: -0.5, v: 0 })).toBeNull();
});
