import { Match, type Level } from '../src/game/match';
import { levelFor } from '../src/game/rivals';
import { rng } from '../src/game/rng';

/** Joga partidas com um jogador simulado cujo erro de tempo tem desvio `sd` (s). */
export function simulate(sd: number, games = 60, spam: boolean | 'lob' | 'aim' = false, level: Level = levelFor('medium', 'scarecrow'), aimed = false) {
  let wins = 0, points = 0, hits = 0, unfinished = 0;
  for (let seed = 1; seed <= games; seed++) {
    const r = rng(seed * 7919);
    const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
    let plan = 0, planned: unknown = null, nextSpam = 0;
    const m = new Match({ hand: 'right', seed, level: level, onEvent: (e) => { if (e.type === 'hit') hits++; if (e.type === 'point') points++; } });
    let t = 0;
    for (; t < 1200 && m.phase !== 'over'; t += 1 / 120) {
      m.step(1 / 120);
      if (spam) {
        if (m.canServe) m.swing('forehand', 0.5, 0);
        if (m.time > nextSpam) { nextSpam = m.time + 0.55; m.swing(spam === 'lob' ? 'lob' : spam === 'aim' ? m.side ?? 'forehand' : r() < 0.5 ? 'forehand' : 'backhand', 0.5, 0, 0, spam === 'aim' ? r() * 2 - 1 : undefined); }
        continue;
      }
      if (m.phase === 'serve' && m.canServe) m.swing('forehand', 0.4, 0);
      if (m.phase !== 'rally' || m.receiver !== 'me' || !m.contact) continue;
      if (planned !== m.contact) { planned = m.contact; plan = m.contact.time + gauss() * sd; }
      if (plan && m.time >= plan) {
        plan = 0;
        // Com o dedo não há lado errado, e a mira é longe de onde a IA está.
        if (aimed) { m.swing(m.high ? 'overhead' : m.side!, 0.2 + r() * 0.6, 0, 0, (m.cpu.x > 0 ? -1 : 1) * (0.2 + r() * 0.8)); continue; }
        const right = r() > 0.07;
        m.swing(right ? m.side! : m.side === 'forehand' ? 'backhand' : 'forehand', 0.2 + r() * 0.6, 0);
      }
    }
    if (m.phase !== 'over') unfinished++;
    if (m.score.winner === 'me') wins++;
  }
  return { win: wins / games, rally: hits / points, unfinished };
}
