import type { ArmSample } from './body';

export type Stroke = 'forehand' | 'backhand';
export interface Swing { stroke: Stroke; t: number; speed: number }

/** Distâncias em troncos (cerca de 0,5 m), tempos em ms, velocidades em troncos/s. */
export const SWING = {
  window: 500,        // até quando olhar para trás à procura do início do golpe
  maxGap: 250,        // intervalo maior que isto = corpo perdido; recomeça
  travel: 0.45,       // deslocamento lateral mínimo
  forehandStart: 0.55, // começa fora do ombro dominante
  backhandStart: -0.05, // começa do lado oposto do corpo
  backhandLine: 0.15, // e cruza para o lado dominante
  cooldown: 500,
  rearmSpeed: 1.5,    // o braço precisa desacelerar para armar de novo
};

/**
 * A preparação de um golpe tem a mesma direção do golpe oposto. O que os separa é
 * de onde o movimento começa, por isso cada golpe exige um lado de partida.
 */
export class SwingDetector {
  private history: ArmSample[] = [];
  private prevVu = 0;
  private lockedUntil = -Infinity;
  private armed = true;
  /** Velocidade lateral mais recente, para diagnóstico. */
  speed = 0;

  constructor(public minSpeed: number) {}

  push(s: ArmSample): Swing | null {
    const last = this.history[this.history.length - 1];
    const dt = last ? s.t - last.t : 0;
    if (last && dt <= 0) return null;
    if (!last || dt > SWING.maxGap) {
      this.history = [s];
      this.prevVu = this.speed = 0;
      return null;
    }
    const vu = ((s.u - last.u) / dt) * 1000;
    const vv = ((s.v - last.v) / dt) * 1000;
    const prevVu = this.prevVu;
    this.prevVu = vu;
    this.speed = Math.abs(vu);

    if (!this.armed) {
      this.history = [s];
      if (s.t >= this.lockedUntil && Math.hypot(vu, vv) < SWING.rearmSpeed) this.armed = true;
      return null;
    }
    this.history.push(s);
    while (s.t - this.history[0].t > SWING.window) this.history.shift();

    // Dois intervalos seguidos na mesma direção: descarta saltos do marcador.
    const steady = Math.sign(vu) === Math.sign(prevVu) && Math.abs(prevVu) >= this.minSpeed * 0.35;
    if (Math.abs(vu) < this.minSpeed || !steady || Math.abs(vu) < Math.abs(vv) * 0.5) return null;

    const us = this.history.map((h) => h.u);
    let stroke: Stroke | null = null;
    if (vu < 0) {
      const start = Math.max(...us);
      if (start >= SWING.forehandStart && start - s.u >= SWING.travel) stroke = 'forehand';
    } else {
      const start = Math.min(...us);
      if (start <= SWING.backhandStart && s.u - start >= SWING.travel && s.u >= SWING.backhandLine) stroke = 'backhand';
    }
    if (!stroke) return null;
    this.armed = false;
    this.lockedUntil = s.t + SWING.cooldown;
    return { stroke, t: s.t, speed: Math.abs(vu) };
  }
}
