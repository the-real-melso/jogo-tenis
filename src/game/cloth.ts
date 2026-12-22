import * as THREE from 'three';

/** Pano simulado por pontos: a linha de cima fica presa e o resto cai, balança e não atravessa o corpo. */
export class Cloth {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private old: Float32Array;
  private rest: Float32Array;
  private links: [number, number, number][] = [];
  private t = 0;

  /** `shape(u, v)`: posição de repouso; u de 0 a 1 na largura, v de 0 (preso) a 1 (barra). `body` = raio que o pano contorna. */
  constructor(private nx: number, ny: number, shape: (u: number, v: number) => [number, number, number], material: THREE.Material, private body: number) {
    const n = nx * ny, idx: number[] = [];
    this.pos = new Float32Array(n * 3);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      this.pos.set(shape(i / (nx - 1), j / (ny - 1)), (j * nx + i) * 3);
      if (i && j) { const d = j * nx + i, c = d - 1, b = d - nx, a = b - 1; idx.push(a, c, b, b, c, d); }
    }
    this.old = this.pos.slice();
    this.rest = this.pos.slice();
    const link = (a: number, b: number) => this.links.push([a, b, Math.hypot(...[0, 1, 2].map((k) => this.pos[a * 3 + k] - this.pos[b * 3 + k]))]);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * nx + i;
      if (j) link(a - nx, a);
      if (i) link(a - 1, a);
      if (i && j) link(a - nx - 1, a);
      if (j > 1) link(a - nx * 2, a);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    // Onde cada ponto fica no tecido esticado, para a estampa não escorregar quando ele se mexe.
    const flat = new Float32Array(n * 3), wide = Math.hypot(this.pos[nx * 3 * (ny - 1)] - this.pos[n * 3 - 3], this.pos[nx * 3 * (ny - 1) + 2] - this.pos[n * 3 - 1]) || 0.1;
    for (let i = 0; i < n; i++) flat.set([((i % nx) / (nx - 1)) * wide, this.pos[i * 3 + 1], 0], i * 3);
    g.setAttribute('rest', new THREE.BufferAttribute(flat, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** `pin` leva um ponto do repouso à posição atual do peito; `dx`, `dz` = quanto o corpo andou. */
  update(dt: number, pin: THREE.Matrix4, dx: number, dz: number) {
    const { pos, old, rest, nx } = this, n = pos.length / 3;
    const h = Math.min(dt, 1 / 30);
    this.t += h;
    if (!h) return;
    if (Math.hypot(dx, dz) > 1) dx = dz = 0; // mudou de lugar entre pontos
    const gust = Math.sin(this.t * 1.7) * 0.6 + Math.sin(this.t * 4.1) * 0.35;
    const v = new THREE.Vector3();
    for (let i = nx; i < n; i++) for (let k = 0; k < 3; k++) {
      const a = i * 3 + k, p = pos[a], move = k === 0 ? dx : k === 2 ? dz : 0;
      const force = k === 1 ? -9 : k === 0 ? gust : -0.5 + gust * 0.4;
      pos[a] = p - move + (p - old[a]) * 0.965 + force * h * h;
      old[a] = p - move;
    }
    for (let it = 0; it < 5; it++) {
      for (let i = 0; i < nx; i++) v.fromArray(rest, i * 3).applyMatrix4(pin).toArray(pos, i * 3);
      for (const [a, b, len] of this.links) {
        const x = pos[b * 3] - pos[a * 3], y = pos[b * 3 + 1] - pos[a * 3 + 1], z = pos[b * 3 + 2] - pos[a * 3 + 2];
        const d = Math.hypot(x, y, z) || 1e-6, f = (d - len) / d, wa = a < nx ? 0 : b < nx ? 1 : 0.5, wb = b < nx ? 0 : a < nx ? 1 : 0.5;
        pos[a * 3] += x * f * wa; pos[a * 3 + 1] += y * f * wa; pos[a * 3 + 2] += z * f * wa;
        pos[b * 3] -= x * f * wb; pos[b * 3 + 1] -= y * f * wb; pos[b * 3 + 2] -= z * f * wb;
      }
      for (let i = nx; i < n; i++) {
        const x = pos[i * 3], z = pos[i * 3 + 2], r = Math.hypot(x, z);
        if (r < this.body) { pos[i * 3] = (x / (r || 1)) * this.body; pos[i * 3 + 2] = ((r ? z : -1) / (r || 1)) * this.body; }
        pos[i * 3 + 1] = Math.max(0.03, pos[i * 3 + 1]);
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}
