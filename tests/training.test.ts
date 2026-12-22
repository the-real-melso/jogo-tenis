import { expect, test } from 'vitest';
import type { GameEvent } from '../src/game/match';
import { levelFor } from '../src/game/rivals';
import { PLAN, Training } from '../src/game/training';

function play(hit: (m: Training) => void, hand: 'right' | 'left' = 'right') {
  const events: GameEvent[] = [], seen: string[] = [];
  const m = new Training({ hand, seed: 4, level: levelFor('easy', 'scarecrow'), onEvent: (e) => events.push(e) });
  let last: unknown = null, i = 0;
  for (; i < 120 * 400 && m.phase !== 'over'; i++) {
    m.step(1 / 120);
    if (m.phase !== 'rally' || m.receiver !== 'me' || !m.contact || m.contact === last || m.time < m.contact.time) continue;
    last = m.contact;
    seen.push(m.high ? 'high' : m.side!);
    hit(m);
  }
  return { m, seen, results: events.filter((e) => e.type === 'ball').map((e) => (e as { result: string }).result) };
}

for (const hand of ['right', 'left'] as const)
  test(`cada bloco manda a bola certa e o treino termina (${hand})`, () => {
    const { m, seen, results } = play((m) => m.swing(m.high ? 'overhead' : m.lesson === 'lob' ? 'lob' : m.side!, 0.5, 0), hand);
    expect(m.phase).toBe('over');
    expect(seen.slice(0, 15)).toEqual([...Array(5).fill('forehand'), ...Array(5).fill('backhand'), ...Array(5).fill('high')]);
    expect(results).toHaveLength(PLAN.length);
    expect(m.inside).toBe(PLAN.length);
    expect([m.score.me, m.score.cpu]).toEqual([0, 0]);
  });

test('sem rebater, cada bola conta como perdida e a aula segue', () => {
  const { m, results } = play(() => {});
  expect(m.phase).toBe('over');
  expect(results).toEqual(Array(PLAN.length).fill('missed'));
});

test('dá para acertar o alvo escolhendo o momento', () => {
  const events: GameEvent[] = [];
  const m = new Training({ hand: 'right', seed: 4, level: levelFor('easy', 'scarecrow'), onEvent: (e) => events.push(e) });
  let done: unknown = null;
  while (m.phase !== 'over') {
    m.step(1 / 120);
    if (m.phase !== 'rally' || m.receiver !== 'me' || !m.contact || m.contact === done) continue;
    const want = (m.target!.x * m.stance) / 5; // cedo cruza, tarde abre
    if (m.time < m.contact.time + want * 0.36) continue;
    done = m.contact;
    m.swing(m.high ? 'overhead' : m.side!, 0.5, 0);
  }
  expect(m.onTarget).toBeGreaterThan(PLAN.length * 0.7);
});
