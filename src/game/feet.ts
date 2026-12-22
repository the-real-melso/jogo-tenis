/** Passos no chão, em metros do mundo. Pé apoiado não se move; quando o corpo se afasta demais dele, dá um passo. */
export interface Foot { x: number; z: number; /** altura fora do chão */ up: number }
interface Step extends Foot { fx: number; fz: number; t: number }

export class Feet {
  readonly feet: [Step, Step] = [0, 1].map(() => ({ x: 0, z: 0, up: 0, fx: 0, fz: 0, t: 1 })) as [Step, Step];
  private turn = 0;
  private started = false;

  /** `rest` = onde cada pé ficaria com o corpo parado; `vx`, `vz` = velocidade do corpo em m/s. */
  update(dt: number, rest: [{ x: number; z: number }, { x: number; z: number }], vx: number, vz: number) {
    const speed = Math.hypot(vx, vz), { feet } = this;
    // O pé cai à frente do corpo, para ele passar por cima.
    const lead = 0.075, goal = rest.map((r) => ({ x: r.x + vx * lead, z: r.z + vz * lead }));
    const off = feet.map((f, i) => Math.hypot(f.x - goal[i].x, f.z - goal[i].z));
    if (!this.started || Math.max(...off) > 1.8) { // mudou de lugar entre pontos
      this.started = true;
      feet.forEach((f, i) => Object.assign(f, { x: rest[i].x, z: rest[i].z, up: 0, t: 1 }));
      return;
    }
    const slack = 0.1 + Math.min(0.12, speed * 0.05);
    if (feet.every((f) => f.t >= 1)) {
      // Em movimento os pés se alternam; parado, anda o que estiver mais fora do lugar.
      const i = speed > 0.8 ? this.turn : off[0] > off[1] ? 0 : 1;
      if (off[i] > slack) this.lift(i);
    } else {
      // Correndo, um pé sai do chão um pouco antes de o outro chegar.
      const air = feet[0].t < 1 ? 0 : 1, other = 1 - air;
      if (speed > 3 && feet[other].t >= 1 && feet[air].t > 0.8 && off[other] > slack) this.lift(other);
    }
    const time = Math.max(0.15, 0.24 - speed * 0.02);
    feet.forEach((f, i) => {
      if (f.t >= 1) return;
      f.t = Math.min(1, f.t + dt / time);
      const k = f.t * f.t * (3 - 2 * f.t);
      f.x = f.fx + (goal[i].x - f.fx) * k;
      f.z = f.fz + (goal[i].z - f.fz) * k;
      f.up = f.t >= 1 ? 0 : Math.sin(Math.PI * f.t) * Math.min(0.2, 0.05 + speed * 0.035);
    });
  }
  private lift(i: number) {
    const f = this.feet[i];
    Object.assign(f, { fx: f.x, fz: f.z, t: 0 });
    this.turn = 1 - i;
  }
}
