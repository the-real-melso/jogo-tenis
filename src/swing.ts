import type { ArmSample } from './body';

export type Stroke = 'forehand' | 'backhand';
/** `overhead` = de cima para baixo (saque, smash); `lob` = de baixo para cima. */
export type Shot = Stroke | 'overhead' | 'lob';
/** `lift`: quanto a mão subiu para cada tronco andado de lado; negativo = desceu. */
export interface Swing { shot: Shot; t: number; speed: number; lift: number }

/** Distâncias em troncos (cerca de 0,5 m), tempos em ms, velocidades em troncos/s. */
export const SWING = {
  window: 500,        // até quando olhar para trás à procura do início do golpe
  maxGap: 250,        // intervalo maior que isto = corpo perdido; recomeça
  travel: 0.45,       // deslocamento lateral mínimo
  forehandStart: 0.55, // começa fora do ombro dominante
  backhandStart: -0.05, // começa do lado oposto do corpo
  backhandLine: 0.15, // e cruza para o lado dominante
  overheadStart: -0.7, // acima da cabeça
  lobStart: 0.55,     // perto do quadril
  lobSide: 0.75,      // mais aberto que isto é preparação de forehand, não lob
  rise: 0.5,          // deslocamento vertical mínimo
  cooldown: 500,
  rearmSpeed: 1.5,    // o braço precisa desacelerar para armar de novo
};

/** Inclinação do golpe → efeito, de -1 (slice) a 1 (topspin). Golpe quase reto não leva efeito. */
export function spinOf(lift: number) {
  const steep = Math.abs(lift) - 0.35;
  return steep <= 0 ? 0 : Math.sign(lift) * Math.min(1, 0.45 + steep * 0.9);
}

/**
 * A preparação de um golpe tem a mesma direção do golpe oposto. O que os separa é
 * de onde o movimento começa, por isso cada golpe exige um lado de partida.
 */
export class SwingDetector {
  private history: ArmSample[] = [];
  private prevVu = 0;
  private prevVv = 0;
  /** Um lob pode ser só o braço subindo para se preparar: não trava o golpe seguinte. */
  private raising = false;
  /** De onde cada golpe precisa partir; a calibração ajusta. */
  forehandStart = SWING.forehandStart;
  backhandStart = SWING.backhandStart;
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
      this.prevVu = this.prevVv = this.speed = 0;
      return null;
    }
    const vu = ((s.u - last.u) / dt) * 1000;
    const vv = ((s.v - last.v) / dt) * 1000;
    const { prevVu, prevVv } = this;
    this.prevVu = vu;
    this.prevVv = vv;
    this.speed = Math.abs(vu);

    if (!this.armed && !this.raising) this.history = [s];
    if (!this.armed && s.t >= this.lockedUntil && Math.hypot(vu, vv) < SWING.rearmSpeed) {
      this.armed = true;
      if (!this.raising) return null;
      this.raising = false;
    }
    if (!this.armed && !this.raising) return null;
    this.history.push(s);
    while (s.t - this.history[0].t > SWING.window) this.history.shift();

    const vs = this.history.map((h) => h.v);
    const steadyV = Math.sign(vv) === Math.sign(prevVv) && Math.abs(prevVv) >= this.minSpeed * 0.35;
    if (steadyV && vv >= this.minSpeed && vv >= Math.abs(vu) * 0.6) {
      const top = Math.min(...vs);
      if (top <= SWING.overheadStart && s.v - top >= SWING.rise * 0.7) return this.fire('overhead', s, vv, 0);
    }
    if (this.armed && Math.max(...this.history.map((h) => Math.abs(h.u))) < SWING.lobSide && steadyV && -vv >= this.minSpeed && -vv > Math.abs(vu) * 2) {
      const low = Math.max(...vs);
      if (low >= SWING.lobStart && low - s.v >= SWING.rise) return this.fire('lob', s, -vv, 0);
    }

    // Dois intervalos seguidos na mesma direção: descarta saltos do marcador.
    const steady = Math.sign(vu) === Math.sign(prevVu) && Math.abs(prevVu) >= this.minSpeed * 0.35;
    if (Math.abs(vu) < this.minSpeed || !steady || Math.abs(vu) < Math.abs(vv) * 0.5) return null;

    const us = this.history.map((h) => h.u);
    let stroke: Stroke | null = null;
    if (vu < 0) {
      const start = Math.max(...us);
      if (start >= this.forehandStart && start - s.u >= SWING.travel) stroke = 'forehand';
    } else {
      const start = Math.min(...us);
      if (start <= this.backhandStart && s.u - start >= SWING.travel && s.u >= SWING.backhandLine) stroke = 'backhand';
    }
    if (!stroke) return null;
    const from = this.history[us.lastIndexOf(vu < 0 ? Math.max(...us) : Math.min(...us))];
    return this.fire(stroke, s, Math.abs(vu), (from.v - s.v) / Math.abs(from.u - s.u));
  }

  private fire(shot: Shot, s: ArmSample, speed: number, lift: number): Swing {
    this.armed = false;
    this.raising = shot === 'lob';
    this.lockedUntil = s.t + SWING.cooldown;
    return { shot, t: s.t, speed, lift };
  }
}
