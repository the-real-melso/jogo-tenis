import type { Stroke } from './swing';

/** Duração de cada fase, em ms. `settle` é a folga antes de cobrar imobilidade. */
export const TIMING = { countdown: 8000, prompt: 2500, rest: 1700, still: 17000, settle: 2000 };
export interface Row { want: Stroke; got: Stroke | null; peak: number }
export interface View { phase: 'countdown' | 'prompt' | 'rest' | 'still' | 'done'; index: number; left: number }

/** Cinco de cada golpe, em ordem sorteada. */
export function makePrompts(): Stroke[] {
  const p: Stroke[] = Array.from({ length: 10 }, (_, i) => (i % 2 ? 'backhand' : 'forehand'));
  for (let i = p.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

/** Teste guiado da Etapa 1: pede golpes e depois imobilidade, e mede o critério de pronto. */
export class Trial {
  private rows: Row[];
  private extra = 0;
  private falseStill = 0;
  constructor(private start: number, prompts: Stroke[]) {
    this.rows = prompts.map((want) => ({ want, got: null, peak: 0 }));
  }

  view(now: number): View {
    let t = now - this.start;
    if (t < TIMING.countdown) return { phase: 'countdown', index: 0, left: TIMING.countdown - t };
    t -= TIMING.countdown;
    const step = TIMING.prompt + TIMING.rest;
    const index = Math.floor(t / step);
    if (index < this.rows.length) {
      const into = t - index * step;
      return into < TIMING.prompt
        ? { phase: 'prompt', index, left: TIMING.prompt - into }
        : { phase: 'rest', index, left: step - into };
    }
    const left = this.rows.length * step + TIMING.still - t;
    return { phase: left > 0 ? 'still' : 'done', index: this.rows.length, left: Math.max(0, left) };
  }

  swing(stroke: Stroke, now: number) {
    const v = this.view(now);
    if (v.phase === 'prompt' || v.phase === 'rest') {
      const row = this.rows[v.index];
      // Um golpe que termina logo após o pedido ainda é resposta a ele.
      if (row.got === null) row.got = stroke;
      else this.extra++;
    } else if (v.phase === 'still' && v.left <= TIMING.still - TIMING.settle) this.falseStill++;
  }

  motion(speed: number, now: number) {
    const v = this.view(now);
    if (v.phase === 'prompt') this.rows[v.index].peak = Math.max(this.rows[v.index].peak, speed);
  }

  report() {
    const correct = this.rows.filter((r) => r.got === r.want).length;
    const missed = this.rows.filter((r) => r.got === null).length;
    return {
      rows: this.rows, correct, missed, wrong: this.rows.length - correct - missed,
      extra: this.extra, falseStill: this.falseStill, passed: correct >= 9 && this.falseStill === 0,
    };
  }
}
