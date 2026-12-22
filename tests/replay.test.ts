import { expect, test } from 'vitest';
import { Match, type GameEvent } from '../src/game/match';
import { Player, Recorder } from '../src/game/replay';
import { levelFor } from '../src/game/rivals';

function play(seed: number) {
  const rec = new Recorder(), points: number[] = [];
  let hits = 0, m: Match | null = null;
  m = new Match({ hand: 'right', seed, level: levelFor('easy', 'scarecrow'), onEvent: (e: GameEvent) => {
    if (m) rec.event(m, e);
    if (e.type === 'toss') hits = 0;
    if (e.type === 'hit') hits++;
    if (e.type === 'point') points.push(hits);
  } });
  let plan: unknown = null, at = 0;
  for (let i = 0; i < 120 * 1200 && m.phase !== 'over'; i++) {
    m.step(1 / 120);
    if (i % 2) rec.frame(m);
    if (m.canServe) m.swing('forehand', 0.5, 0);
    if (m.phase !== 'rally' || m.receiver !== 'me' || !m.contact) continue;
    if (plan !== m.contact) { plan = m.contact; at = m.contact.time + Math.sin(i) * 0.12; }
    if (at && m.time >= at) { at = 0; m.swing(m.side!, 0.5, 0); }
  }
  return { rec, points };
}

test('guarda um dos pontos mais longos, inteiro', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { rec, points } = play(seed), c = rec.best!;
    expect(points).toContain(c.hits);
    expect(c.hits).toBeGreaterThanOrEqual(Math.max(...points) - 7);
    const long = c.frames[c.frames.length - 1].t - c.frames[0].t;
    expect(long).toBeLessThanOrEqual(20);
    if (long < 19) expect(c.marks.filter((k) => k.e.type === 'hit')).toHaveLength(c.hits);
    for (let i = 1; i < c.frames.length; i++) expect(c.frames[i].t - c.frames[i - 1].t).toBeLessThan(0.05);
    expect(c.marks.some((k) => k.e.type === 'point')).toBe(true);
  }
});
test('toca até o fim, sem saltos na bola e com câmera lenta no último golpe', () => {
  const { rec } = play(2), clip = rec.best!, p = new Player(clip);
  let marks = 0, slow = 0, n = 0, last = clip.frames[0].ball.p;
  for (; !p.done && n < 20000; n++) {
    const s = p.step(1 / 60), b = s.scene.ball.p;
    marks += s.marks.length;
    if (p.slowing) slow++;
    expect(Math.hypot(b.x - last.x, b.y - last.y, b.z - last.z)).toBeLessThan(1.6);
    last = b;
    const c = p.shot(s.scene).from;
    expect(Math.abs(c.x)).toBeLessThan(6.5);
    expect(c.y).toBeGreaterThan(1);
  }
  expect(p.done).toBe(true);
  expect(marks).toBe(clip.marks.length);
  expect(slow).toBeGreaterThan(60);
});
