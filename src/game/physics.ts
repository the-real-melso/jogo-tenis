/** Metros e segundos. x = largura, y = altura, z = comprimento; o jogador fica em z > 0. */
export interface Vec { x: number; y: number; z: number }
/** `spin`: 1 = topspin (cai antes e salta), -1 = slice (flutua e quica baixo). */
export interface Ball { p: Vec; v: Vec; spin?: number }
/** Onde e quando a bola estará boa para bater, contado a partir de agora. */
export interface Contact { time: number; bounce: number; x: number; y: number; z: number }

export const COURT = { halfWidth: 4.115, halfLength: 11.885, service: 6.4, net: 0.914 };
export const BALL_RADIUS = 0.05;
const G = 9.81;
const pull = (spin = 0) => G * (1 + 0.3 * spin);
const RESTITUTION = 0.62; // altura do quique
const GRIP = 0.72; // velocidade horizontal que sobra após o quique
const DEEPEST_CONTACT = 15; // ninguém recua além disto

/** Velocidade para ir de `from` a `to` (no chão) em T segundos. */
export function launch(from: Vec, to: Vec, T: number, spin = 0): Vec {
  return { x: (to.x - from.x) / T, y: (BALL_RADIUS - from.y) / T + (pull(spin) * T) / 2, z: (to.z - from.z) / T };
}

export function stepBall(b: Ball, dt: number): 'bounce' | 'net' | null {
  const { p, v } = b;
  const z0 = p.z, g = pull(b.spin), spin = b.spin ?? 0;
  p.x += v.x * dt;
  p.y += v.y * dt - (g * dt * dt) / 2;
  p.z += v.z * dt;
  v.y -= g * dt;
  let event: 'bounce' | 'net' | null = null;
  if (z0 * p.z <= 0 && z0 !== 0 && p.y < COURT.net && Math.abs(p.x) < COURT.halfWidth + 0.9) {
    p.z = Math.sign(z0) * 0.1;
    v.x *= 0.1; v.y = 0; v.z *= -0.05;
    event = 'net';
  }
  if (p.y <= BALL_RADIUS && v.y < 0) {
    p.y = BALL_RADIUS;
    v.y *= -RESTITUTION * (1 + 0.12 * spin); v.x *= GRIP + 0.1 * spin; v.z *= GRIP + 0.1 * spin;
    b.spin = 0; // o quique gasta o efeito
    event ??= 'bounce';
  }
  return event;
}

/** O ponto mais alto depois do quique, sem deixar a bola passar do fundo. */
export function predictContact(ball: Ball): Contact {
  const b: Ball = { p: { ...ball.p }, v: { ...ball.v }, spin: ball.spin };
  const dt = 1 / 120;
  let bounce = 0;
  for (let t = dt; t < 5; t += dt) {
    const e = stepBall(b, dt);
    if (e === 'bounce' && !bounce) bounce = t;
    if (bounce && t > bounce && (b.v.y <= 0 || Math.abs(b.p.z) > DEEPEST_CONTACT)) return { time: t, bounce, ...b.p };
  }
  return { time: 5, bounce: bounce || 5, ...b.p };
}
