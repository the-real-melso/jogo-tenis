/** Teclas de direção: valem enquanto seguradas e por um instante depois de soltas, porque muito teclado não aceita três teclas juntas. */
export const LINGER = 350; // ms
const DIRS: Record<string, [axis: 'x' | 'y', sign: 1 | -1]> = {
  arrowleft: ['x', -1], a: ['x', -1], arrowright: ['x', 1], d: ['x', 1],
  arrowup: ['y', 1], w: ['y', 1], arrowdown: ['y', -1], s: ['y', -1],
};
export class Directions {
  private held = new Map<string, number>(); // tecla -> quando foi apertada
  private last = { x: { sign: 0, at: -Infinity }, y: { sign: 0, at: -Infinity } };

  /** Devolve se a tecla é de direção. */
  down(key: string, now: number) {
    if (!DIRS[key]) return false;
    if (!this.held.has(key)) this.held.set(key, now);
    return true;
  }
  up(key: string, now: number) {
    if (!this.held.delete(key)) return;
    const [axis, sign] = DIRS[key];
    this.last[axis] = { sign, at: now };
  }
  /** Janela perdeu o foco: o `keyup` não chega. */
  clear() {
    this.held.clear();
    this.last.x.at = this.last.y.at = -Infinity;
  }
  /** x: direita = 1; y: cima = 1. Com as duas opostas, vale a última apertada. */
  read(now: number) {
    const axis = (a: 'x' | 'y') => {
      const pressed = [...this.held].filter(([k]) => DIRS[k][0] === a).sort((p, q) => q[1] - p[1])[0];
      if (pressed) return DIRS[pressed[0]][1];
      return now - this.last[a].at < LINGER ? this.last[a].sign : 0;
    };
    return { x: axis('x'), y: axis('y') };
  }
}
