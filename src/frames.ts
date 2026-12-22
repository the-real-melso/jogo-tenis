/** Mede a fluidez da partida inteira: a mediana esconde engasgos, então guarda também os piores momentos e o que acontecia neles. */
export class FrameLog {
  private bins = new Uint32Array(400); // 1 ms cada
  private count = 0;
  private span = 0;
  private n = 0;
  private what = '';
  private played = 0;
  private worst: { fps: number; what: string; at: number } | null = null;
  private stalls = 0;

  /** `ms` do quadro e o que estava em jogo. Os primeiros 2 s ficam fora: ainda é carregamento. */
  add(ms: number, what: string) {
    if (ms <= 0 || ms > 2000) return; // voltou de segundo plano
    this.played += ms;
    if (this.played < 2000) return;
    this.bins[Math.min(399, Math.round(ms))]++;
    this.count++;
    if (ms > 100) this.stalls++;
    if (!this.n) this.what = what;
    this.span += ms;
    this.n++;
    if (this.span < 1000) return;
    const fps = (this.n * 1000) / this.span;
    if (!this.worst || fps < this.worst.fps) this.worst = { fps, what: this.what, at: this.played / 1000 };
    this.span = this.n = 0;
  }
  /** Tempo de quadro que só a fração `q` dos quadros passa. */
  private slowest(q: number) {
    let left = this.count * q;
    for (let ms = 399; ms > 0; ms--) if ((left -= this.bins[ms]) <= 0) return ms;
    return 1;
  }
  get summary() {
    if (!this.count) return 'sem medida';
    const fps = (ms: number) => Math.round(1000 / ms), { worst: w } = this;
    return `${fps(this.slowest(0.5))} quadros/s (5% piores: ${fps(this.slowest(0.05))}; travadas: ${this.stalls})`
      + (w ? `; pior segundo: ${Math.round(w.fps)}, aos ${Math.round(w.at)} s, ${w.what}` : '');
  }
}
