import { expect, test } from 'vitest';
import { Score } from '../src/game/score';

const play = (s: Score, seq: string) => { for (const c of seq) s.point(c === 'm' ? 'me' : 'cpu'); return s; };

test('ganha com 7 e dois de vantagem', () => {
  expect(play(new Score('me'), 'mmmmmm').winner).toBeNull();
  expect(play(new Score('me'), 'mmmmmmm').winner).toBe('me');
  expect(play(new Score('me'), 'mcmcmcmcmcmcm').winner).toBeNull(); // 7 a 6
  expect(play(new Score('me'), 'mcmcmcmcmcmcmm').winner).toBe('me'); // 8 a 6
  expect(play(new Score('me'), 'mcmcmcmcmcmcmccc').winner).toBe('cpu'); // 7 a 9
});

test('saque: um ponto do primeiro, depois dois de cada', () => {
  const s = new Score('me');
  const order = [];
  for (let i = 0; i < 7; i++) { order.push(s.server === 'me' ? 'm' : 'c'); s.point(i % 2 ? 'me' : 'cpu'); }
  expect(order.join('')).toBe('mccmmcc');
});

test('depois do fim o placar não muda', () => {
  const s = play(new Score('me'), 'mmmmmmmccc');
  expect([s.me, s.cpu]).toEqual([7, 0]);
});
