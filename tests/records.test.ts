import { expect, test } from 'vitest';
import { addResult, empty, parseRecords, rowKey, type Result } from '../src/records';

const game = (me: number, cpu: number, rally = 5): Result => ({ foe: 'count', level: 'easy', way: 'dedo', rally, me, cpu });
const key = rowKey('count', 'easy', 'dedo');

test('conta vitórias e guarda o melhor placar', () => {
  let r = empty();
  for (const g of [game(7, 5), game(3, 7), game(7, 1), game(7, 4)]) r = addResult(r, g).records;
  expect(r.rows[key]).toEqual({ games: 4, wins: 3, best: [7, 1] });
  expect(r.streak).toBe(2);
});
test('avisa só o que foi superado', () => {
  const a = addResult(empty(), game(3, 7, 8));
  expect(a.news).toEqual([]);
  const b = addResult(a.records, game(7, 5, 12));
  expect(b.news).toEqual(['troca de 12 golpes (antes 8)', 'primeira vitória contra este rival, neste nível']);
  expect(addResult(b.records, game(5, 7, 3)).news).toEqual([]);
});
test('treino guarda alvos sem mexer nas partidas', () => {
  const t = (targets: number): Result => ({ foe: 'machine', level: 'easy', way: 'camera', rally: 30, targets });
  const a = addResult(empty(), t(6)), b = addResult(a.records, t(9));
  expect([a.news, b.news]).toEqual([[], ['9 alvos no treino (antes 6)']]);
  expect(b.records.rally).toBe(0);
  expect(addResult(b.records, t(2)).records.targets['easy-camera']).toBe(9);
});
test('vai e volta do aparelho, e dado estragado não derruba', () => {
  const r = addResult(empty(), game(7, 2)).records;
  expect(parseRecords(JSON.stringify(r))).toEqual(r);
  for (const bad of [null, '', '{', '5', '[]', '{"rows":{"count-easy-dedo":{"games":-1}},"rally":"x"}']) expect(parseRecords(bad)).toEqual(empty());
});
