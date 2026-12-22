export type Who = 'me' | 'cpu';
export const other = (w: Who): Who => (w === 'me' ? 'cpu' : 'me');

/** Tie-break até 7, com dois pontos de vantagem. */
export class Score {
  me = 0;
  cpu = 0;
  constructor(private first: Who) {}

  get total() { return this.me + this.cpu; }
  /** Um saque do primeiro, depois dois de cada. */
  get server(): Who { return ((this.total + 1) >> 1) % 2 === 0 ? this.first : other(this.first); }
  get winner(): Who | null {
    if (Math.max(this.me, this.cpu) < 7 || Math.abs(this.me - this.cpu) < 2) return null;
    return this.me > this.cpu ? 'me' : 'cpu';
  }
  point(who: Who) { if (!this.winner) this[who]++; }
}
