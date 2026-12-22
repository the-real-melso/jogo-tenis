import type { ArmSample } from './body';

/** O que a calibração aprende. Velocidades em troncos/s, posições em troncos. */
export interface Calib { minSpeed: number; full: number; forehandStart: number; backhandStart: number }

export const CALIB = { settle: 1000, still: 3000, swing: 7000, needed: 3 };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rank = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];

/** 3 s parado para conhecer a posição de espera e o tremor; 7 s batendo para conhecer a força. */
export class Calibration {
  private phase: 'wait' | 'still' | 'swing' | 'done' = 'wait';
  private since: number;
  private last: ArmSample | null = null;
  private rest: number[] = [];
  private noise: number[] = [];
  private reach = 0;
  private peaks: number[] = [];
  private run = { sign: 0, peak: 0, travel: 0 };

  constructor(now: number) { this.since = now; }

  /** `framed` = o corpo está bem no quadro. Fora dele, o relógio espera ou recomeça. */
  tick(now: number, framed: boolean) {
    if (this.phase === 'done') return;
    if (!framed) {
      if (this.phase === 'still') { this.phase = 'wait'; this.rest = []; this.noise = []; }
      if (this.phase === 'wait') this.since = now;
      return;
    }
    const spent = now - this.since;
    if (this.phase === 'wait' && spent >= CALIB.settle) this.go('still', now);
    else if (this.phase === 'still' && spent >= CALIB.still) this.go('swing', now);
    // Quem bate com calma ganha mais tempo, até o dobro.
    else if (this.phase === 'swing' && spent >= CALIB.swing * (this.peaks.length < CALIB.needed ? 2 : 1)) { this.endRun(); this.go('done', now); }
  }
  private go(phase: 'still' | 'swing' | 'done', now: number) { this.phase = phase; this.since = now; this.last = null; }

  view(now: number) {
    const total = this.phase === 'still' ? CALIB.still : this.phase === 'swing' ? CALIB.swing : 0;
    return { phase: this.phase, left: Math.max(0, total - (now - this.since)) };
  }

  push(s: ArmSample) {
    const { last } = this;
    this.last = s;
    if (this.phase === 'still') this.rest.push(s.u);
    if (!last || s.t <= last.t || s.t - last.t > 250) return this.endRun();
    const vu = ((s.u - last.u) / (s.t - last.t)) * 1000;
    if (this.phase === 'still') this.noise.push(Math.abs(vu));
    if (this.phase !== 'swing') return;
    this.reach = Math.max(this.reach, s.u);
    const sign = Math.abs(vu) > 1.5 ? Math.sign(vu) : 0;
    if (sign !== this.run.sign) this.endRun();
    if (!sign) return;
    this.run.sign = sign;
    this.run.peak = Math.max(this.run.peak, Math.abs(vu));
    this.run.travel += Math.abs(s.u - last.u);
  }
  private endRun() {
    if (this.run.travel >= 0.45) this.peaks.push(this.run.peak);
    this.run = { sign: 0, peak: 0, travel: 0 };
  }

  /** null = não deu para medir: poucos golpes, ou lentos demais. */
  result(): Calib | null {
    // A preparação também conta como movimento, só que mais lento: os golpes são a parte de cima da lista.
    const full = this.peaks.length ? rank(this.peaks, 0.7) : 0;
    if (this.peaks.length < CALIB.needed || full < 3.5 || !this.rest.length) return null;
    const rest = rank(this.rest, 0.5), noise = this.noise.length ? rank(this.noise, 0.95) : 0;
    const minSpeed = clamp(Math.max(full * 0.42, noise * 2), 2, Math.min(4.5, full * 0.7));
    return {
      minSpeed, full,
      // Quem espera com o braço mais aberto precisa abrir mais para contar como forehand; idem do outro lado.
      forehandStart: Math.max(0.45, Math.min(clamp(rest + 0.25, 0.5, 0.8), Math.max(rest + 0.15, this.reach * 0.85))),
      backhandStart: clamp(rest - 0.15, -0.3, -0.05),
    };
  }
}

/** Lê o que foi salvo; qualquer coisa estranha vira null. */
export function parseCalib(text: string | null): Calib | null {
  try {
    const c = JSON.parse(text ?? 'null');
    const ok = c && ['minSpeed', 'full', 'forehandStart', 'backhandStart'].every((k) => Number.isFinite(c[k])) && c.minSpeed >= 2 && c.minSpeed <= 6 && c.full > c.minSpeed;
    return ok ? c : null;
  } catch { return null; }
}
