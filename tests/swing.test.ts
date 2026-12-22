import { expect, test } from 'vitest';
import { SwingDetector } from '../src/swing';

type Key = [ms: number, u: number, v?: number];
let lifts: number[] = [];
/** Interpola pontos-chave na taxa pedida e devolve os golpes detectados. */
function play(keys: Key[], fps = 30, noise = 0) {
  const d = new SwingDetector(3.5);
  const out: string[] = [];
  lifts = [];
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
  const end = keys[keys.length - 1][0];
  for (let t = 0; t <= end; t += 1000 / fps) {
    const i = Math.max(1, keys.findIndex((k) => k[0] >= t));
    const [a, b] = [keys[i - 1], keys[i]];
    const f = (t - a[0]) / (b[0] - a[0]);
    const s = f * f * (3 - 2 * f);
    const r = d.push({ t, u: a[1] + (b[1] - a[1]) * s + rnd(), v: (a[2] ?? 0.4) + ((b[2] ?? 0.4) - (a[2] ?? 0.4)) * s + rnd() });
    if (r) { out.push(r.shot); lifts.push(r.lift); }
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
  expect(play([[0, 0.4, 0.4], [300, 0.3, -1], [800, 0.3, -1]])).toEqual([]);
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

for (const fps of [15, 30, 60]) {
  test(`de cima para baixo é um só golpe por cima a ${fps} quadros/s`, () => {
    // espera → sobe → bate cruzando o corpo → volta
    expect(play([[0, 0.2, 0.4], [300, 0.2, 0.4], [900, 0.4, -1.1], [1100, 0.4, -1.1], [1350, -0.2, 0.5], [2200, 0.1, 0.4]], fps)).toEqual(['overhead']);
  });
  test(`de baixo para cima é um lob a ${fps} quadros/s`, () => {
    expect(play([[0, 0.2, 0.4], [300, 0.2, 0.4], [800, 0.25, 0.95], [1100, 0.1, -0.5], [1400, 0.1, -0.5], [2300, 0.1, 0.4]], fps)).toEqual(['lob']);
  });
}

test('levantar o braço caído não atrapalha o golpe por cima logo depois', () => {
  expect(play([[0, 0.3, 1], [200, 0.3, 1], [480, 0.35, -1.1], [560, 0.35, -1.1], [800, 0, 0.4], [1600, 0, 0.4]])).toEqual(['lob', 'overhead']);
});

test('baixar o braço devagar depois do golpe não é golpe por cima', () => {
  expect(play([[0, 1, 0.5], [300, 1, 0.5], [550, -0.5, -0.8], [900, -0.5, -0.8], [1900, 0.1, 0.4], [2500, 0.1, 0.4]])).toEqual(['forehand']);
});

test('a inclinação separa topspin de slice', () => {
  play([[0, 1, 0.9], [300, 1, 0.9], [550, -0.5, -0.3], [900, -0.5, -0.3]]);
  expect(lifts[0]).toBeGreaterThan(0.5);
  play([[0, 1, -0.4], [300, 1, -0.4], [550, -0.5, 0.7], [900, -0.5, 0.7]]);
  expect(lifts[0]).toBeLessThan(-0.5);
  play(forehand);
  expect(Math.abs(lifts[0])).toBeLessThan(0.1);
});

// Trajetória medida num vídeo: o braço sai de baixo, sobe aberto pela lateral e então bate.
const RISE: [number, number][] = [[0.38, 1.09], [0.53, 1.07], [0.72, 1.02], [0.94, 0.92], [1.12, 0.77], [1.29, 0.46], [1.38, 0.24], [1.36, 0.05], [1.38, -0.06], [1.38, -0.02], [1.35, 0.21], [0.9, 0.92], [0.38, 1.09], [-0.12, 0.99], [-0.42, 0.81], [-0.38, 0.78]];
test('preparar o forehand levantando o braço pela lateral não vira lob, em qualquer ritmo', () => {
  for (const ms of [33, 42, 50, 66]) {
    const d = new SwingDetector(3.5);
    expect(RISE.map(([u, v], i) => d.push({ t: i * ms, u, v })?.shot).filter(Boolean)).toEqual(['forehand']);
  }
});

test('subir a mão pela frente e bater logo em seguida ainda conta o golpe', () => {
  const got = play([[0, 0.3, 1], [200, 0.3, 1], [430, 0.6, -0.1], [600, 1.05, 0.1], [650, 1.05, 0.1], [880, -0.4, 0.3], [1500, -0.4, 0.3]]);
  expect(got[got.length - 1]).toBe('forehand');
});
