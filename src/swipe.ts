/** Um ponto do dedo: ms e pixels (y cresce para baixo). */
export interface Touch { t: number; x: number; y: number }
/**
 * `aim`: metros para o lado por metro à frente, na tela: 0 = reto, 1 = diagonal de 45°. Positivo = direita.
 * `delay`: há quanto tempo, em s, foi o meio do golpe.
 */
export type Gesture = { kind: 'tap'; delay: number } | { kind: 'drive' | 'slice' | 'lob'; aim: number; power: number; delay: number };

const PAUSE = 160;      // dedo parado por mais que isto separa a espera do golpe
const TAP = 0.05;       // menos que isto (em alturas de tela) é toque
const DIP = 0.07;       // quanto descer antes de subir para ser lob
const SLOW = 0.6, FAST = 3.2; // alturas de tela por segundo
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Lê o caminho do dedo. `size` = menor lado da tela, para dar no mesmo em qualquer aparelho. */
export function readGesture(path: Touch[], size: number): Gesture {
  const end = path[path.length - 1];
  // Só o último movimento contínuo conta: dá para apoiar o dedo e esperar a bola.
  let from = 0, anchor = 0;
  for (let i = 1; i < path.length; i++) {
    if (Math.hypot(path[i].x - path[anchor].x, path[i].y - path[anchor].y) < size * 0.015) continue;
    if (path[i].t - path[anchor].t > PAUSE) from = i - 1;
    anchor = i;
  }
  const p = path.slice(from);
  const low = p.reduce((a, b) => (b.y > a.y ? b : a));
  const dipped = (low.y - p[0].y) / size >= DIP && (low.y - end.y) / size >= DIP;
  const start = dipped ? low : p[0];
  const dx = (end.x - start.x) / size, up = (start.y - end.y) / size, far = Math.hypot(dx, up);
  if (far < TAP) return { kind: 'tap', delay: Math.min(0.15, (end.t - path[0].t) / 1000) };
  const time = Math.max(0.03, (end.t - start.t) / 1000);
  return {
    kind: dipped ? 'lob' : up >= -0.35 * Math.abs(dx) ? 'drive' : 'slice',
    aim: clamp(dx / Math.max(Math.abs(up), 0.01), -1.5, 1.5),
    power: clamp((far / time - SLOW) / (FAST - SLOW), 0, 1),
    delay: Math.min(0.15, time / 2),
  };
}
