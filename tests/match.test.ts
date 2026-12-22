import { expect, test } from 'vitest';
import { levelFor } from '../src/game/rivals';
import { Match, type GameEvent } from '../src/game/match';

const DT = 1 / 120;
function setup(hand: 'right' | 'left' = 'right', seed = 3) {
  const events: GameEvent[] = [];
  const m = new Match({ hand, seed, level: { ...levelFor('medium', 'scarecrow'), error: 0 }, onEvent: (e) => events.push(e) });
  const until = (f: () => boolean, max = 20) => {
    for (let t = 0; t < max; t += DT) { if (f()) return true; m.step(DT); }
    return false;
  };
  /** Saca e espera a IA devolver. */
  const incoming = () => {
    until(() => { if (m.canServe) m.swing('forehand', 0.2, 0); return m.phase === 'rally'; });
    return until(() => m.phase === 'rally' && m.receiver === 'me');
  };
  const last = (type: string) => [...events].reverse().find((e) => e.type === type) as any;
  return { m, events, until, incoming, last };
}

test('o saque espera o jogador e depois a IA devolve', () => {
  const g = setup();
  expect(g.until(() => g.m.phase === 'rally', 8)).toBe(false);
  expect(g.incoming()).toBe(true);
});

test('o personagem chega sozinho à bola', () => {
  for (let seed = 1; seed < 15; seed++) {
    const g = setup('right', seed);
    if (!g.incoming()) continue;
    g.until(() => g.m.time >= g.m.contact!.time);
    expect(Math.abs(Math.abs(g.m.contact!.x - g.m.me.x) - (g.m.high ? 0.26 : 0.75))).toBeLessThan(0.3);
  }
});

for (const hand of ['right', 'left'] as const)
  test(`cedo cruza, tarde abre (${hand})`, () => {
    const aim = (err: number) => {
      const g = setup(hand);
      g.incoming();
      const c = g.m.contact!;
      g.until(() => g.m.time >= c.time + err);
      g.m.swing(g.m.side!, 0.5, 0);
      expect(g.last('hit').by).toBe('me');
      return g.m.ball.v.x;
    };
    const g = setup(hand);
    g.incoming();
    const s = g.m.stance; // lado da tela em que a bola está
    expect((aim(0.15) - aim(-0.15)) * s).toBeGreaterThan(3);
  });

test('o atraso da câmera é descontado do momento do golpe', () => {
  const g = setup();
  g.incoming();
  const c = g.m.contact!;
  g.until(() => g.m.time >= c.time + 0.15);
  g.m.swing(g.m.side!, 0.5, 0.15);
  expect(Math.abs(g.last('hit').timing)).toBeLessThan(0.06);
});

test('golpe cedo demais fura e trava por um instante', () => {
  const g = setup();
  g.incoming();
  const c = g.m.contact!;
  g.until(() => g.m.time >= c.time - 0.45);
  g.m.swing(g.m.side!, 0.5, 0);
  expect(g.last('whiff')).toBeTruthy();
  g.until(() => g.m.time >= c.time);
  const before = g.events.length;
  g.m.swing(g.m.side!, 0.5, 0);
  expect(g.events.slice(before).some((e) => e.type === 'hit')).toBe(false);
});

test('lado trocado devolve bola mais lenta', () => {
  const speed = (wrong: boolean) => {
    const g = setup();
    g.incoming();
    g.until(() => g.m.time >= g.m.contact!.time);
    const other = g.m.side === 'forehand' ? 'backhand' : 'forehand';
    g.m.swing(wrong ? other : g.m.side!, 0.8, 0);
    return Math.abs(g.m.ball.v.z);
  };
  expect(speed(true)).toBeLessThan(speed(false) * 0.85);
});

test('sem rebater, o ponto é da IA e o jogo segue', () => {
  const g = setup();
  g.incoming();
  expect(g.until(() => g.m.phase === 'point')).toBe(true);
  expect([g.m.score.me, g.m.score.cpu]).toEqual([0, 1]);
  expect(g.until(() => g.m.phase === 'rally' && g.m.receiver === 'me')).toBe(true); // agora a IA saca
});

/** Espera a IA levantar uma bola alta. */
function lobbed(seed = 3) {
  const events: GameEvent[] = [];
  const m = new Match({ hand: 'right', seed, level: { ...levelFor('medium', 'scarecrow'), error: 0, cpuLob: 1 }, onEvent: (e) => events.push(e) });
  for (let i = 0; i < 2400 && !(m.phase === 'rally' && m.receiver === 'me'); i++) { if (m.canServe) m.swing('forehand', 0.2, 0); m.step(DT); }
  return { m, events, hits: () => events.filter((e) => e.type === 'hit' && e.by === 'me' && e.kind !== 'serve') as any[] };
}

test('bola alta aceita smash, que é bem mais rápido que o golpe comum', () => {
  const speed = (shot: 'overhead' | 'forehand') => {
    const g = lobbed();
    expect(g.m.high).toBe(true);
    while (g.m.time < g.m.contact!.time) g.m.step(DT);
    g.m.swing(shot, 0.5, 0);
    expect(g.hits()[0].kind).toBe(shot === 'overhead' ? 'smash' : 'drive');
    return Math.abs(g.m.ball.v.z);
  };
  expect(speed('overhead')).toBeGreaterThan(speed('forehand') * 1.4);
});

test('subir o braço para o smash e baixá-lo numa bola comum não contam', () => {
  const g = lobbed();
  while (g.m.time < g.m.contact!.time - 0.7) g.m.step(DT);
  g.m.swing('lob', 0.5, 0);
  expect(g.events.some((e) => e.type === 'whiff')).toBe(false);
  while (g.m.time < g.m.contact!.time) g.m.step(DT);
  g.m.swing('overhead', 0.5, 0);
  expect(g.hits()[0].kind).toBe('smash');

  const h = setup();
  h.incoming();
  h.until(() => h.m.time >= h.m.contact!.time);
  h.m.swing('overhead', 0.5, 0);
  expect(h.last('whiff')).toBeUndefined();
  h.m.swing(h.m.side!, 0.5, 0);
  expect(h.last('hit').kind).toBe('drive');
});

test('lob no tempo cai fundo e a IA só devolve; smash e lob caem dentro da quadra', () => {
  for (const shot of ['lob', 'overhead'] as const) for (const err of [-0.15, 0, 0.15]) {
    const g = shot === 'lob' ? setup() : { ...lobbed(), incoming: () => true, until: null };
    g.incoming();
    while (g.m.time < g.m.contact!.time + err) g.m.step(DT);
    g.m.swing(shot, 0.8, 0);
    const n = g.events.length;
    while (!g.events.slice(n).some((e) => e.type === 'bounce')) g.m.step(DT);
    const at = (g.events.slice(n).find((e) => e.type === 'bounce') as any).at;
    expect(Math.abs(at.x)).toBeLessThan(4.2);
    expect(at.z).toBeLessThan(-5);
    expect(at.z).toBeGreaterThan(-11.9);
  }
});

test('saque só vale com a bola no ar, e por cima sai mais forte', () => {
  const serve = (shot: 'forehand' | 'overhead') => {
    const g = setup();
    g.until(() => g.m.canServe);
    g.m.swing(shot, 0.5, 0);
    expect(g.m.phase).toBe('serve'); // a bola ainda está na mão
    g.until(() => !!g.last('toss'));
    const t = g.m.time;
    g.m.swing('lob', 0.5, 0);
    expect(g.m.phase).toBe('serve'); // só levantou o braço
    g.until(() => g.m.time >= t + 0.53);
    g.m.swing(shot, 0.5, 0);
    expect(g.m.phase).toBe('rally');
    return Math.abs(g.m.ball.v.z);
  };
  expect(serve('overhead')).toBeGreaterThan(serve('forehand') * 1.1);
});

test('subir o braço cedo, para se preparar, não fura nem trava o golpe seguinte', () => {
  const g = setup();
  g.incoming();
  const c = g.m.contact!;
  g.until(() => g.m.time >= c.time - 0.5);
  g.m.swing('lob', 0.5, 0);
  expect(g.last('whiff')).toBeUndefined();
  g.until(() => g.m.time >= c.time);
  g.m.swing(g.m.side!, 0.5, 0);
  expect(g.last('hit').kind).toBe('drive');
});
