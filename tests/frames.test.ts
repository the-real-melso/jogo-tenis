import { expect, test } from 'vitest';
import { FrameLog } from '../src/frames';

test('mostra o normal, os piores e onde aconteceu', () => {
  const f = new FrameLog();
  for (let i = 0; i < 600; i++) f.add(16.7, 'saque');
  for (let i = 0; i < 40; i++) f.add(50, 'troca com 9 golpes');
  f.add(180, 'troca com 9 golpes');
  for (let i = 0; i < 600; i++) f.add(16.7, 'saque');
  expect(f.summary).toMatch(/^59 quadros\/s/);
  expect(f.summary).toContain('travadas: 1');
  expect(f.summary).toMatch(/pior segundo: (1\d|20), aos 1\d s, troca com 9 golpes/);
});
test('carregamento e volta de segundo plano ficam fora', () => {
  const f = new FrameLog();
  expect(f.summary).toBe('sem medida');
  f.add(900, 'saque'); f.add(900, 'saque'); f.add(60000, 'saque');
  for (let i = 0; i < 300; i++) f.add(16, 'saque');
  expect(f.summary).toContain('travadas: 0');
});
