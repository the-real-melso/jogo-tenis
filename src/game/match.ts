import type { Hand } from '../body';
import type { Shot, Stroke } from '../swing';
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
  serveFlight: number; // s de voo do saque da IA
  squeeze: number;    // quanto a troca longa aperta, de 0 a 1
  cpuLob: number;     // chance de a IA mandar por cima
  cpuSpin: number;    // efeito preferido da IA, de -1 (slice) a 1 (topspin)
  cpuMixed?: boolean; // efeito em toda bola, ora um, ora outro
}
export type Reason = 'out' | 'net' | 'missed';
export type Kind = 'drive' | 'serve' | 'smash' | 'lob';
export type GameEvent =
  /** timing: -1 cedo … 0 no tempo … 1 tarde; offset: o mesmo em segundos (null no saque e na IA). */
  | { type: 'hit'; by: Who; stroke: Stroke; power: number; timing: number; offset: number | null; wrongSide: boolean; kind: Kind; spin: number }
  | { type: 'whiff'; why: 'early' | 'late' }
  | { type: 'bounce'; at: Vec }
  | { type: 'net' }
  | { type: 'toss' }
  | { type: 'point'; to: Who; loser: Who; reason: Reason }
  /** Só no treino: onde foi parar a bola do jogador. */
  | { type: 'ball'; result: 'target' | 'in' | Reason }
  | { type: 'over'; winner: Who };

export interface Runner { x: number; z: number; vx: number; vz: number }

const MY_SPEED = 6.5;
const ARM = 0.75; // distância lateral do corpo à bola
const HOME = 12.4;
const AIM = 6; // m para o lado que uma diagonal de 45° na tela pede
const LINE = 3.55; // a mira mais aberta: perto da linha, mas dentro
const WHIFF_LOCK = 0.6;
const MAX_DELAY = 0.3;
const TOSS = { up: 5.2, from: 1.4, gap: 0.6 };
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

  protected rand: () => number;
  protected level: Level;
  protected emit: (e: GameEvent) => void;
  protected handX: number;
  /** Segundos entre um ponto e o próximo saque. */
  protected pause = 2;
  protected phaseStart = 0;
  protected bounces = 0;
  private shots = 0;
  protected dead = false;
  private lofted = false;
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

  /** Janela de acerto em segundos. */
  private get window() { return this.level.window * (1 - 0.4 * this.pressure); }
  /** Troca longa aperta os dois lados: 0 no saque, 1 depois de muitos golpes. */
  private get pressure() { return Math.min(1, this.shots / 12) * this.level.squeeze; }
  get canServe() { return this.phase === 'serve' && this.score.server === 'me' && this.time - this.phaseStart > 0.7; }
  /** A bola do saque está no ar? Antes disso, baixar o braço não conta. */
  private get tossed() { return this.time >= this.tossAt; }
  /** A bola em jogo veio de um lob? Só essas aceitam smash. */
  get high() { return !!this.contact && this.lofted; }

  // ---------- jogador ----------
  /** `power` de 0 a 1; `delay` = segundos entre o movimento real e a detecção; `spin` de -1 (slice) a 1 (topspin).
   * `aim` = direção pedida com o dedo (0 = reto, 1 = 45° à direita); sem ela, quem decide a direção é o tempo. */
  swing(shot: Shot, power: number, delay: number, spin = 0, aim?: number) {
    const at = this.time - clamp(delay, 0, MAX_DELAY);
    if (this.phase === 'serve') {
      // O braço sobe antes de sacar: esse movimento não é golpe.
      if (this.canServe && this.tossed && shot !== 'lob') this.serve('me', shot, power, (at - (this.tossAt + TOSS.up / 9.81)) / 0.35, aim);
      return;
    }
    if (this.phase !== 'rally' || this.dead || this.receiver !== 'me' || !this.contact || this.time < this.lockedUntil) return;
    // Braço subindo para o smash, ou baixando depois de um golpe: não é golpe nem erro.
    if (shot === (this.high ? 'lob' : 'overhead')) return;
    const offset = at - this.contact.time;
    const timing = offset / (this.window * (shot === 'overhead' ? 1.15 : 1));
    // Levantar o braço antes da hora é preparação, não erro.
    if (shot === 'lob' && (Math.abs(timing) > 1 || !this.bounces)) return;
    if (Math.abs(timing) > 1 || !this.bounces) {
      this.lockedUntil = this.time + WHIFF_LOCK;
      this.emit({ type: 'whiff', why: timing < 0 ? 'early' : 'late' });
      return;
    }
    const side = this.side!;
    const base = { type: 'hit', by: 'me', timing, offset } as const;
    // Reto na tela segue pela paralela; na diagonal cruza. Fora do tempo, a mira escapa e pode sair.
    const toward = (byTime: number, late: number) => (aim === undefined ? this.stance * timing * byTime
      : clamp(clamp(this.contact!.x, -3, 3) + aim * AIM, -LINE, LINE) + this.stance * Math.sign(timing) * timing * timing * late) + this.spread(0.3);
    if (shot === 'overhead') {
      const p = clamp(power, 0, 1);
      this.fly('me', { x: toward(4.6, 1.6), y: 0, z: -(8.2 + 1.4 * p) }, 0.88 - 0.14 * p);
      this.emit({ ...base, stroke: side, power: 0.6 + 0.4 * p, wrongSide: false, kind: 'smash', spin: 0 });
      return;
    }
    if (shot === 'lob') {
      // No tempo cai no fundo; fora dele fica curto, aberto e a IA pode atacar, ou sai.
      const good = 1 - Math.abs(timing);
      this.fly('me', { x: toward(6.6, 5), y: 0, z: -(6.4 + 4 * good) }, 1.95 + 0.25 * good, 0, true);
      this.shots = Math.floor(this.shots / 2); // respiro: alivia a pressão da troca
      this.emit({ ...base, stroke: side, power: 0.25, wrongSide: false, kind: 'lob', spin: 0 });
      return;
    }
    const wrongSide = shot !== side;
    const p = wrongSide ? 0 : clamp(power, 0, 1), sp = wrongSide ? 0 : clamp(spin, -1, 1);
    // Cedo cruza, tarde abre; nas pontas da janela a bola sai. Topspin segura mais a bola dentro.
    const x = toward((5 - 0.5 * Math.max(0, sp)) * (wrongSide ? 0.4 : 1), 2.2);
    // Slice cai curto e lento, para puxar a IA para a frente.
    const z = wrongSide ? -5.5 : -(6.6 + 2.8 * p) - 1.8 * Math.min(0, sp) + this.spread(0.4);
    this.fly('me', { x, y: 0, z }, (wrongSide ? 1.6 : 1.45 - 0.45 * p) * (sp < 0 ? 1 - 0.12 * sp : 1 - 0.05 * sp), sp);
    this.emit({ ...base, stroke: shot, power: p, wrongSide, kind: 'drive', spin: sp });
  }

  // ---------- relógio ----------
  step(dt: number) {
    if (this.phase === 'over') return;
    this.time += dt;
    if (this.phase === 'serve') this.stepServe(dt);
    else {
      this.stepBall(dt);
      if (this.phase === 'rally' && this.receiver === 'cpu') this.cpuHit();
      if (this.phase === 'point' && this.time - this.phaseStart > this.pause) this.nextPoint();
    }
    this.run(dt);
  }

  protected nextPoint() {
    const winner = this.score.winner;
    if (!winner) return this.startServe();
    this.phase = 'over';
    this.emit({ type: 'over', winner });
  }

  // ---------- saque ----------
  protected startServe() {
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

  protected stepServe(dt: number) {
    const t = this.time - this.tossAt;
    if (t < 0) return;
    if (t < dt) this.emit({ type: 'toss' });
    this.ball.p.y = TOSS.from + TOSS.up * t - 4.905 * t * t;
    if (this.score.server === 'cpu' && t >= TOSS.up / 9.81) return this.serve('cpu', 'overhead', 0.5, 0);
    if (this.ball.p.y < TOSS.from) {
      this.holdBall();
      this.tossAt = this.time + TOSS.gap; // ninguém bateu: joga a bola de novo
    }
  }

  /** O saque sempre entra. O tempo decide velocidade e direção; por cima sai bem mais forte. */
  private serve(by: Who, shot: Shot, power: number, rawTiming: number, aim?: number) {
    const timing = clamp(rawTiming, -1, 1);
    const quality = 1 - Math.abs(timing);
    const zSign = by === 'me' ? -1 : 1;
    const boxX = -Math.sign(by === 'me' ? this.me.x : this.cpu.x);
    const spot = by === 'me' ? clamp(2.05 + boxX * (aim === undefined ? this.handX * timing : clamp(aim * 1.5, -1, 1)) * 1.5, 0.6, 3.5) : 1 + this.rand() * 2.2;
    this.ball.p.y = Math.max(this.ball.p.y, 2.4);
    const [slow, gain] = shot === 'overhead' ? [1.12, 0.26] : [1.2, 0.2];
    const T = by === 'me' ? slow - gain * quality - 0.1 * clamp(power, 0, 1) : this.level.serveFlight;
    this.phase = 'rally';
    this.fly(by, { x: boxX * spot, y: 0, z: zSign * 5.4 }, T);
    this.emit({ type: 'hit', by, stroke: 'forehand', power, timing, offset: null, wrongSide: false, kind: 'serve', spin: 0 });
  }

  // ---------- bola ----------
  protected fly(by: Who, to: Vec, T: number, spin = 0, lofted = false) {
    this.lofted = lofted;
    this.ball.spin = spin;
    this.ball.v = launch(this.ball.p, to, T, spin);
    this.bounces = 0;
    this.shots++;
    this.hitAt = this.time;
    this.receiver = other(by);
    this.cpuDone = false;
    const c = predictContact(this.ball);
    this.contact = { ...c, time: c.time + this.time, bounce: c.bounce + this.time };
    if (this.receiver !== 'me') { this.side = null; return; }
    // Na dúvida, forehand: é o golpe mais natural.
    const fore = lofted || (c.x - this.me.x) * this.handX >= -0.5;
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

  protected award(loser: Who, reason: Reason) {
    this.dead = true;
    this.score.point(other(loser));
    this.phase = 'point';
    this.phaseStart = this.time;
    this.contact = this.side = null;
    this.emit({ type: 'point', to: other(loser), loser, reason });
  }

  // ---------- IA e corrida ----------
  protected cpuHit() {
    const c = this.contact;
    if (!c || this.dead || this.cpuDone || !this.bounces || this.time < c.time) return;
    this.cpuDone = true;
    const reach = Math.hypot(Math.abs(this.cpu.x - c.x) - ARM, this.cpu.z - c.z);
    const stretch = clamp(reach / this.level.cpuReach, 0, 1.01);
    if (stretch > 1) return; // não chegou
    const { high } = this, deep = c.z < -13.2;
    const stroke: Stroke = c.x < this.cpu.x ? 'forehand' : 'backhand';
    const bad = this.rand() < this.level.error + 0.3 * stretch * stretch + 0.12 * this.pressure + (high && !deep ? 0.06 : 0);
    const dir = this.rand() < 0.5 ? -1 : 1;
    let target: Vec = { x: dir * (0.6 + this.rand() * (this.level.cpuAim - 0.6)), y: 0, z: 7 + this.rand() * 2.5 };
    let T = this.level.cpuFlight * (1 - 0.2 * this.pressure) + 0.2 * stretch;
    let kind: Kind = 'drive', spin = this.rand() < 0.5 ? this.level.cpuSpin : this.level.cpuMixed ? -this.level.cpuSpin : 0;
    if (high && deep) { target = { x: target.x * 0.4, y: 0, z: 6.5 }; T *= 1.2; spin = 0; } // lob no fundo: só devolve
    else if (high) { kind = 'smash'; T *= 0.72; spin = 0; } // lob curto: ataca
    else if (this.rand() < this.level.cpuLob * (stretch > 0.6 ? 3 : 1)) { kind = 'lob'; target = { x: target.x * 0.5, y: 0, z: 7.6 + this.rand() * 1.6 }; T = 2.3; spin = 0; }
    if (bad) { spin = 0; kind = 'drive'; }
    if (bad && this.rand() < 0.4) { target = { x: target.x, y: 0, z: 2 }; T = 0.6; } // na rede
    else if (bad) target = this.rand() < 0.5 ? { ...target, x: dir * 4.9 } : { ...target, z: 13 };
    this.fly('cpu', target, T, spin, kind === 'lob');
    this.emit({ type: 'hit', by: 'cpu', stroke, power: 0.5, timing: 0, offset: null, wrongSide: false, kind, spin });
  }

  protected run(dt: number) {
    if (this.phase === 'serve') return;
    const live = this.phase === 'rally' && this.contact;
    const mine = live && this.receiver === 'me';
    this.move(this.me, mine ? this.contact!.x - this.stance * ARM * (this.high ? 0.35 : 1) : 0, mine ? this.contact!.z : HOME, MY_SPEED, dt);

    const theirs = live && this.receiver === 'cpu';
    if (theirs && this.time - this.hitAt < this.level.cpuReaction) return this.move(this.cpu, this.cpu.x, this.cpu.z, this.level.cpuSpeed, dt);
    const cx = this.contact?.x ?? 0;
    this.move(this.cpu, theirs ? cx + (cx < this.cpu.x ? ARM : -ARM) : 0, theirs ? this.contact!.z : -HOME, this.level.cpuSpeed, dt);
  }

  protected move(r: Runner, x: number, z: number, max: number, dt: number) {
    const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz);
    const speed = Math.min(max, d * 8); // freia ao chegar
    const k = Math.min(1, dt * 12);
    r.vx += ((d ? (dx / d) * speed : 0) - r.vx) * k;
    r.vz += ((d ? (dz / d) * speed : 0) - r.vz) * k;
    r.x += r.vx * dt;
    r.z += r.vz * dt;
  }

  protected spread(m: number) { return (this.rand() - 0.5) * 2 * m; }
}
