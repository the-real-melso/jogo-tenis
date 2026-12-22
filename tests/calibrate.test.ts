import { expect, test } from 'vitest';
import { Calibration, parseCalib } from '../src/calibrate';
import { SwingDetector } from '../src/swing';

/** Parado em `rest`, depois golpes de um lado ao outro com velocidade média `speed`. */
function run(rest: number, speed: number, o: { swings?: boolean; lostAt?: number; every?: number } = {}) {
  const c = new Calibration(0);
  let u = rest, dir = 1;
  const seen: { t: number; u: number; v: number }[] = [];
  let t = 0;
  for (; t < 30000 && c.view(t).phase !== 'done'; t += 33) {
    const lost = o.lostAt !== undefined && t >= o.lostAt && t < o.lostAt + 1500;
    c.tick(t, !lost);
    if (lost) continue;
    const { phase } = c.view(t);
    if (phase === 'swing' && o.swings !== false) {
      if (Math.floor(t / (o.every ?? 900)) % 2 === 0 ? dir < 0 : dir > 0) dir = -dir;
      u = Math.max(-0.7, Math.min(1.1, u + (dir * speed * 33) / 1000));
    } else u = rest + Math.sin(t) * 0.01;
    const s = { t, u, v: 0.4 };
    seen.push(s);
    c.push(s);
  }
  return { c, t, result: c.result(), seen };
}

test('leva cerca de 10 s e acompanha a força de cada um', () => {
  const soft = run(0.1, 5), hard = run(0.1, 11);
  expect(soft.t).toBeGreaterThan(9500);
  expect(soft.t).toBeLessThan(12000);
  expect(soft.result!.minSpeed).toBeLessThan(hard.result!.minSpeed);
  expect(soft.result!.minSpeed).toBeLessThan(5 * 0.7);
  expect(hard.result!.full).toBeGreaterThan(9);
});

test('quem espera com o braço aberto não tem a preparação do backhand lida como forehand', () => {
  const { result } = run(0.6, 8);
  const d = new SwingDetector(result!.minSpeed);
  d.forehandStart = result!.forehandStart;
  d.backhandStart = result!.backhandStart;
  const us = [0.6, 0.6, 0.6, 0.35, 0.05, -0.25, -0.5, -0.5];
  expect(us.map((u, i) => d.push({ t: i * 33, u, v: 0.4 })).filter(Boolean)).toEqual([]);
});

test('sem golpes, ou só com movimento lento, não grava nada', () => {
  expect(run(0.1, 8, { swings: false }).result).toBeNull();
  expect(run(0.1, 2).result).toBeNull();
});

test('sair do quadro enquanto está parado recomeça a contagem', () => {
  const { t, result } = run(0.1, 8, { lostAt: 2000 });
  expect(t).toBeGreaterThan(13000);
  expect(result).not.toBeNull();
});

test('calibração salva estragada é ignorada', () => {
  expect(parseCalib(null)).toBeNull();
  expect(parseCalib('{oi')).toBeNull();
  expect(parseCalib('{"minSpeed":"x"}')).toBeNull();
  expect(parseCalib(JSON.stringify({ minSpeed: 3, full: 7, forehandStart: 0.5, backhandStart: -0.1 }))).toMatchObject({ full: 7 });
});

test('quem bate devagar, um golpe a cada 3 s, também termina', () => {
  const { t, result } = run(0.1, 8, { every: 3000 });
  expect(result).not.toBeNull();
  expect(t).toBeLessThan(19000);
});
