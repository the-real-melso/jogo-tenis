import type { Hand } from '../body';
import type { Stroke } from '../swing';
import { COURT, launch, predictContact, stepBall, type Ball, type Contact, type Vec } from './physics';
import { rng } from './rng';
import { other, Score, type Who } from './score';

export interface Level {
  window: number;     // folga para acertar o tempo, em s, para cada lado
  cpuSpeed: number;   // m/s
  cpuReaction: number; // s
  cpuReach: number;   // m
  cpuFlight: number;  // s de voo da bola da IA: menor = mais rápida
  cpuAim: number;     // até onde ela abre, em m
  error: number;      // chance de erro por golpe
}
/** Um só nível por enquanto; os outros entram na Etapa 3. */
export const LEVELS = {
  medium: { window: 0.28, cpuSpeed: 3.7, cpuReaction: 0.35, cpuReach: 1.0, cpuFlight: 1.35, cpuAim: 3, error: 0.08 },
} satisfies Record<string, Level>;

export type Reason = 'out' | 'net' | 'missed';
export type GameEvent =
  /** timing: -1 cedo … 0 no tempo … 1 tarde; offset: o mesmo em segundos (null no saque e na IA). */
  | { type: 'hit'; by: Who; stroke: Stroke; power: number; timing: number; offset: number | null; wrongSide: boolean; serve: boolean }
  | { type: 'whiff'; why: 'early' | 'late' }
  | { type: 'bounce'; at: Vec }
  | { type: 'net' }
  | { type: 'toss' }
  | { type: 'point'; to: Who; loser: Who; reason: Reason }
  | { type: 'over'; winner: Who };

export interface Runner { x: number; z: number; vx: number; vz: number }

const MY_SPEED = 6.5;
const ARM = 0.75; // distância lateral do corpo à bola
const HOME = 12.4;
const WHIFF_LOCK = 0.6;
const MAX_DELAY = 0.3;
const TOSS = { up: 5.2, from: 1.4, gap: 0.9 };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class Match {
  time = 0;
  phase: 'serve' | 'rally' | 'point' | 'over' = 'serve';
  readonly score: Score;
  readonly ball: Ball = { p: { x: 0, y: 1, z: HOME }, v: { x: 0, y: 0, z: 0 } };
  readonly me: Runner = { x: 0, z: HOME, vx: 0, vz: 0 };
  readonly cpu: Runner = { x: 0, z: -HOME, vx: 0, vz: 0 };
  receiver: Who = 'cpu';
  /** Ponto de contato de quem recebe; `time` aqui é o relógio da partida. */
  contact: Contact | null = null;
  /** Golpe esperado do jogador e lado da tela em que a bola chega (1 = direita). */
  side: Stroke | null = null;
  stance = 1;

  private rand: () => number;
  private level: Level;
  private emit: (e: GameEvent) => void;
  private handX: number;
  private phaseStart = 0;
  private bounces = 0;
  private shots = 0;
  private dead = false;
  private cpuDone = false;
  private lockedUntil = 0;
  private hitAt = 0;
  private tossAt = Infinity;

  constructor(o: { hand: Hand; seed: number; level: Level; onEvent: (e: GameEvent) => void }) {
    this.rand = rng(o.seed);
    this.level = o.level;
    this.emit = o.onEvent;
    this.handX = o.hand === 'right' ? 1 : -1;
    this.score = new Score('me');
    this.startServe();
  }

  /** Janela de acerto em segundos, para desenhar o anel. */
  get window() { return this.level.window * (1 - 0.4 * this.pressure); }
  /** Troca longa aperta os dois lados: 0 no saque, 1 depois de muitos golpes. */
  private get pressure() { return Math.min(1, this.shots / 12); }
  get canServe() { return this.phase === 'serve' && this.score.server === 'me' && this.time - this.phaseStart > 0.7; }

  // ---------- jogador ----------
  /** `power` de 0 a 1; `delay` = segundos entre o movimento real e a detecção. */
  swing(stroke: Stroke, power: number, delay: number) {
    const at = this.time - clamp(delay, 0, MAX_DELAY);
    if (this.phase === 'serve') {
      if (this.canServe) this.serve('me', stroke, power, (at - (this.tossAt + TOSS.up / 9.81)) / 0.35);
      return;
    }
    if (this.phase !== 'rally' || this.dead || this.receiver !== 'me' || !this.contact || this.time < this.lockedUntil) return;
    const offset = at - this.contact.time;
    const timing = offset / this.window;
    if (Math.abs(timing) > 1 || !this.bounces) {
      this.lockedUntil = this.time + WHIFF_LOCK;
      this.emit({ type: 'whiff', why: timing < 0 ? 'early' : 'late' });
      return;
    }
    const wrongSide = stroke !== this.side;
    const p = wrongSide ? 0 : clamp(power, 0, 1);
    // Cedo cruza, tarde abre; nas pontas da janela a bola sai.
    const x = this.stance * timing * 5 * (wrongSide ? 0.4 : 1) + this.spread(0.3);
    const z = wrongSide ? -5.5 : -(6.6 + 2.8 * p) + this.spread(0.4);
    this.fly('me', { x, y: 0, z }, wrongSide ? 1.6 : 1.45 - 0.45 * p);
    this.emit({ type: 'hit', by: 'me', stroke, power: p, timing, offset, wrongSide, serve: false });
  }

  // ---------- relógio ----------
  step(dt: number) {
    if (this.phase === 'over') return;
    this.time += dt;
    if (this.phase === 'serve') this.stepServe(dt);
    else {
      this.stepBall(dt);
      if (this.phase === 'rally' && this.receiver === 'cpu') this.cpuHit();
      if (this.phase === 'point' && this.time - this.phaseStart > 2) this.nextPoint();
    }
    this.run(dt);
  }

  private nextPoint() {
    const winner = this.score.winner;
    if (!winner) return this.startServe();
    this.phase = 'over';
    this.emit({ type: 'over', winner });
  }

  // ---------- saque ----------
  private startServe() {
    this.phase = 'serve';
    this.phaseStart = this.time;
    this.contact = this.side = null;
    this.tossAt = this.time + 1.2;
    this.dead = false;
    this.shots = 0;
    const right = this.score.total % 2 === 0 ? 1 : -1;
    const server = this.score.server;
    this.receiver = other(server);
    Object.assign(this.me, { x: right * (server === 'me' ? 1 : 2.2), z: server === 'me' ? COURT.halfLength + 0.2 : HOME + 0.6, vx: 0, vz: 0 });
    Object.assign(this.cpu, { x: -right * (server === 'cpu' ? 1 : 2.2), z: server === 'cpu' ? -COURT.halfLength - 0.2 : -HOME - 0.6, vx: 0, vz: 0 });
    this.holdBall();
  }

  private holdBall() {
    const mine = this.score.server === 'me';
    const who = mine ? this.me : this.cpu;
    this.ball.p = { x: who.x + (mine ? 0.45 : -0.45), y: TOSS.from, z: who.z + (mine ? -0.4 : 0.4) };
    this.ball.v = { x: 0, y: 0, z: 0 };
  }

  private stepServe(dt: number) {
    const t = this.time - this.tossAt;
    if (t < 0) return;
    if (t < dt) this.emit({ type: 'toss' });
    this.ball.p.y = TOSS.from + TOSS.up * t - 4.905 * t * t;
    if (this.score.server === 'cpu' && t >= TOSS.up / 9.81) return this.serve('cpu', 'forehand', 0.5, 0);
    if (this.ball.p.y < TOSS.from) {
      this.holdBall();
      this.tossAt = this.time + TOSS.gap; // ninguém bateu: joga a bola de novo
    }
  }

  /** O saque sempre entra; o tempo decide velocidade e direção. */
  private serve(by: Who, stroke: Stroke, power: number, rawTiming: number) {
    const timing = clamp(rawTiming, -1, 1);
    const quality = 1 - Math.abs(timing);
    const zSign = by === 'me' ? -1 : 1;
    const boxX = -Math.sign(by === 'me' ? this.me.x : this.cpu.x);
    const spot = by === 'me' ? clamp(2.05 + boxX * this.handX * timing * 1.5, 0.6, 3.5) : 1 + this.rand() * 2.2;
    this.ball.p.y = Math.max(this.ball.p.y, 2.4);
    const T = by === 'me' ? 1.2 - 0.2 * quality - 0.1 * clamp(power, 0, 1) : 1.05;
    this.phase = 'rally';
    this.fly(by, { x: boxX * spot, y: 0, z: zSign * 5.4 }, T);
    this.emit({ type: 'hit', by, stroke, power, timing, offset: null, wrongSide: false, serve: true });
  }

  // ---------- bola ----------
  private fly(by: Who, to: Vec, T: number) {
    this.ball.v = launch(this.ball.p, to, T);
    this.bounces = 0;
    this.shots++;
    this.hitAt = this.time;
    this.receiver = other(by);
    this.cpuDone = false;
    const c = predictContact(this.ball);
    this.contact = { ...c, time: c.time + this.time, bounce: c.bounce + this.time };
    if (this.receiver !== 'me') { this.side = null; return; }
    // Na dúvida, forehand: é o golpe mais natural.
    const fore = (c.x - this.me.x) * this.handX >= -0.5;
    this.side = fore ? 'forehand' : 'backhand';
    this.stance = fore ? this.handX : -this.handX;
  }

  private stepBall(dt: number) {
    // Depois do ponto ideal a bola "espera" um pouco: esconde o atraso da câmera.
    const c = this.contact;
    const hang = this.phase === 'rally' && this.receiver === 'me' && c && this.time > c.time && this.time < c.time + this.window + MAX_DELAY;
    const event = stepBall(this.ball, hang ? dt * 0.35 : dt);
    if (event === 'net') this.emit({ type: 'net' });
    if (event === 'bounce') this.emit({ type: 'bounce', at: { ...this.ball.p } });
    if (!event || this.dead || this.phase !== 'rally') return;

    const hitter = other(this.receiver);
    if (event === 'net') return this.award(hitter, 'net');
    this.bounces++;
    if (this.bounces === 2) return this.award(this.receiver, 'missed');
    const { x, z } = this.ball.p;
    const inside = Math.abs(x) <= COURT.halfWidth + 0.05 && Math.abs(z) <= COURT.halfLength + 0.05 && Math.sign(z) === (this.receiver === 'me' ? 1 : -1);
    if (!inside) this.award(hitter, 'out');
  }

  private award(loser: Who, reason: Reason) {
    this.dead = true;
    this.score.point(other(loser));
    this.phase = 'point';
    this.phaseStart = this.time;
    this.contact = this.side = null;
    this.emit({ type: 'point', to: other(loser), loser, reason });
  }

  // ---------- IA e corrida ----------
  private cpuHit() {
    const c = this.contact;
    if (!c || this.dead || this.cpuDone || !this.bounces || this.time < c.time) return;
    this.cpuDone = true;
    const reach = Math.hypot(Math.abs(this.cpu.x - c.x) - ARM, this.cpu.z - c.z);
    const stretch = clamp(reach / this.level.cpuReach, 0, 1.01);
    if (stretch > 1) return; // não chegou
    const stroke: Stroke = c.x < this.cpu.x ? 'forehand' : 'backhand';
    const bad = this.rand() < this.level.error + 0.3 * stretch * stretch + 0.12 * this.pressure;
    const dir = this.rand() < 0.5 ? -1 : 1;
    let target: Vec = { x: dir * (0.6 + this.rand() * (this.level.cpuAim - 0.6)), y: 0, z: 7 + this.rand() * 2.5 };
    let T = this.level.cpuFlight * (1 - 0.2 * this.pressure) + 0.2 * stretch;
    if (bad && this.rand() < 0.4) { target = { x: target.x, y: 0, z: 2 }; T = 0.6; } // na rede
    else if (bad) target = this.rand() < 0.5 ? { ...target, x: dir * 4.9 } : { ...target, z: 13 };
    this.fly('cpu', target, T);
    this.emit({ type: 'hit', by: 'cpu', stroke, power: 0.5, timing: 0, offset: null, wrongSide: false, serve: false });
  }

  private run(dt: number) {
    if (this.phase === 'serve') return;
    const live = this.phase === 'rally' && this.contact;
    const mine = live && this.receiver === 'me';
    this.move(this.me, mine ? this.contact!.x - this.stance * ARM : 0, mine ? this.contact!.z : HOME, MY_SPEED, dt);

    const theirs = live && this.receiver === 'cpu';
    if (theirs && this.time - this.hitAt < this.level.cpuReaction) return this.move(this.cpu, this.cpu.x, this.cpu.z, this.level.cpuSpeed, dt);
    const cx = this.contact?.x ?? 0;
    this.move(this.cpu, theirs ? cx + (cx < this.cpu.x ? ARM : -ARM) : 0, theirs ? this.contact!.z : -HOME, this.level.cpuSpeed, dt);
  }

  private move(r: Runner, x: number, z: number, max: number, dt: number) {
    const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz);
    const speed = Math.min(max, d * 8); // freia ao chegar
    const k = Math.min(1, dt * 12);
    r.vx += ((d ? (dx / d) * speed : 0) - r.vx) * k;
    r.vz += ((d ? (dz / d) * speed : 0) - r.vz) * k;
    r.x += r.vx * dt;
    r.z += r.vz * dt;
  }

  private spread(m: number) { return (this.rand() - 0.5) * 2 * m; }
}
