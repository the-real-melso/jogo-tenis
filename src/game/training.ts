import { Match, type GameEvent, type Reason } from './match';
import { COURT } from './physics';
import type { Who } from './score';

export interface Target { x: number; z: number; r: number }
export type Lesson = 'forehand' | 'backhand' | 'smash' | 'lob' | 'mix';
/** A aula: cada bloco e quantas bolas ele tem. */
export const LESSONS: [Lesson, number][] = [['forehand', 5], ['backhand', 5], ['smash', 5], ['lob', 4], ['mix', 5]];
export const PLAN = LESSONS.flatMap(([l, n]) => Array<Lesson>(n).fill(l));
export const MACHINE = { x: 0, y: 1.62, z: -10.1 };
const WAIT = 1.1;

/** Treino: a máquina lança e nunca rebate; vale acertar o alvo do outro lado. Não há placar de partida. */
export class Training extends Match {
  target: Target | null = null;
  /** Bolas já lançadas, contando a que está em jogo. */
  count = 0;
  onTarget = 0;
  inside = 0;
  private ready = false;
  private told = false;

  constructor(o: ConstructorParameters<typeof Match>[0]) {
    super(o);
    const out = this.emit;
    this.emit = (e: GameEvent) => {
      out(e);
      if (e.type === 'bounce' && this.phase === 'rally' && this.receiver === 'cpu' && !this.told) this.landed(e.at.x, e.at.z);
    };
    this.pause = 0.7;
    this.ready = true;
    this.startServe();
  }

  get lesson(): Lesson { return PLAN[Math.min(this.count, PLAN.length) - 1] ?? 'forehand'; }
  override get canServe() { return false; }

  protected override startServe() {
    if (!this.ready) return; // chamado pelo construtor da base, antes da hora
    this.phase = 'serve';
    this.phaseStart = this.time;
    this.contact = this.side = null;
    this.dead = this.told = false;
    this.count++;
    this.receiver = 'me';
    Object.assign(this.cpu, { x: MACHINE.x, z: MACHINE.z - 1.1, vx: 0, vz: 0 });
    this.ball.p = { ...MACHINE };
    this.ball.v = { x: 0, y: 0, z: 0 };
    this.ball.spin = 0;
    const side = this.rand() < 0.5 ? -1 : 1;
    this.target = this.lesson === 'lob' ? { x: side * 1.1, z: -10, r: 1.7 } : { x: side * (1 + this.rand() * 1.2), z: -8, r: 1.6 };
  }

  protected override stepServe() {
    if (this.time - this.phaseStart < WAIT) return;
    const kind = this.lesson === 'mix' ? (['forehand', 'backhand', 'smash'] as const)[Math.floor(this.rand() * 3)] : this.lesson;
    const lane = (kind === 'backhand' ? -1.5 : 1.3) * this.handX + this.spread(0.4);
    this.phase = 'rally';
    if (kind === 'smash') this.fly('cpu', { x: this.spread(1), y: 0, z: 8 }, 2.3, 0, true);
    else this.fly('cpu', { x: lane, y: 0, z: 7.4 + this.spread(0.4) }, this.level.cpuFlight * 1.1);
    this.emit({ type: 'hit', by: 'cpu', stroke: 'forehand', power: 0.3, timing: 0, offset: null, wrongSide: false, kind: 'drive', spin: 0 });
  }

  private landed(x: number, z: number) {
    if (Math.abs(x) > COURT.halfWidth + 0.05 || z > 0 || z < -COURT.halfLength - 0.05) return;
    const t = this.target!;
    const hit = Math.hypot(x - t.x, z - t.z) <= t.r;
    this.told = true;
    this.inside++;
    if (hit) this.onTarget++;
    this.emit({ type: 'ball', result: hit ? 'target' : 'in' });
  }

  protected override award(_loser: Who, reason: Reason) {
    this.dead = true;
    this.phase = 'point';
    this.phaseStart = this.time;
    this.contact = this.side = null;
    if (!this.told) this.emit({ type: 'ball', result: reason });
  }
  protected override nextPoint() {
    if (this.count < PLAN.length) return this.startServe();
    this.phase = 'over';
    this.target = null;
    this.emit({ type: 'over', winner: 'me' });
  }
  protected override cpuHit() { /* a máquina não rebate */ }
  protected override move(...a: Parameters<Match['move']>) { if (a[0] !== this.cpu) super.move(...a); }
}
