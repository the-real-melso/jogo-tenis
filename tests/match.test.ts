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
    until(() => m.phase === 'serve' && m.canServe);
    m.swing('forehand', 0.2, 0);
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
    expect(Math.abs(Math.abs(g.m.contact!.x - g.m.me.x) - 0.75)).toBeLessThan(0.3);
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
