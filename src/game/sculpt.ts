import * as THREE from 'three';
import type { V3 } from './art';

/** Bolota: cápsula de `a` a `b` (raio `r`→`r2`) ou elipsoide em `a` com proporções `s`. */
export interface Blob { a: V3; b?: V3; r: number; r2?: number; s?: V3; k?: number; cut?: boolean }

function blobAt(o: Blob, x: number, y: number, z: number) {
  let px = x - o.a[0], py = y - o.a[1], pz = z - o.a[2];
  if (o.s) {
    px /= o.s[0]; py /= o.s[1]; pz /= o.s[2];
    return (Math.sqrt(px * px + py * py + pz * pz) - o.r) * Math.min(o.s[0], o.s[1], o.s[2]);
  }
  let r = o.r;
  if (o.b) {
    const bx = o.b[0] - o.a[0], by = o.b[1] - o.a[1], bz = o.b[2] - o.a[2];
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
    px -= bx * t; py -= by * t; pz -= bz * t;
    r += ((o.r2 ?? o.r) - o.r) * t;
  }
  return Math.sqrt(px * px + py * py + pz * pz) - r;
}

/** Funde as bolotas como massa de modelar e devolve a malha lisa da superfície. */
export function sculpt(blobs: Blob[], cell: number, wrinkle: (x: number, y: number, z: number) => number = () => 0): THREE.BufferGeometry {
  const f = (x: number, y: number, z: number) => {
    let d = 1e3;
    for (const o of blobs) {
      const k = o.k ?? 0.03, e = blobAt(o, x, y, z);
      if (o.cut) { const h = Math.max(0, k - Math.abs(d + e)) / k; d = Math.max(d, -e) + h * h * k * 0.25; }
      else { const h = Math.max(0, k - Math.abs(d - e)) / k; d = Math.min(d, e) - h * h * k * 0.25; }
    }
    return d < 0.05 ? d + wrinkle(x, y, z) : d;
  };
  const lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3];
  for (const o of blobs) if (!o.cut) for (const p of [o.a, o.b ?? o.a]) for (let i = 0; i < 3; i++) {
    const r = Math.max(o.r, o.r2 ?? 0) * (o.s ? o.s[i] : 1) + cell * 3 + 0.02;
    lo[i] = Math.min(lo[i], p[i] - r);
    hi[i] = Math.max(hi[i], p[i] + r);
  }
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  const at = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const val = new Float32Array(nx * ny * nz);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) val[at(x, y, z)] = f(lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell);

  // Surface nets: um vértice por célula cortada, no meio dos cruzamentos.
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const e = cell * 0.6;
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let n = 0, sx = 0, sy = 0, sz = 0;
    for (let axis = 0; axis < 3; axis++) for (let c = 0; c < 4; c++) {
      const u = c & 1, v = c >> 1;
      const [ax, ay, az] = axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0];
      const a = val[at(x + ax, y + ay, z + az)];
      const b = val[at(x + ax + (axis === 0 ? 1 : 0), y + ay + (axis === 1 ? 1 : 0), z + az + (axis === 2 ? 1 : 0))];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      sx += ax + (axis === 0 ? t : 0); sy += ay + (axis === 1 ? t : 0); sz += az + (axis === 2 ? t : 0);
      n++;
    }
    if (!n) continue;
    const px = lo[0] + (x + sx / n) * cell, py = lo[1] + (y + sy / n) * cell, pz = lo[2] + (z + sz / n) * cell;
    vert[at(x, y, z)] = pos.length / 3;
    pos.push(px, py, pz);
    const gx = f(px + e, py, pz) - f(px - e, py, pz), gy = f(px, py + e, pz) - f(px, py - e, pz), gz = f(px, py, pz + e) - f(px, py, pz - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    nor.push(gx / l, gy / l, gz / l);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const v = val[at(x, y, z)] < 0;
    if (v !== val[at(x + 1, y, z)] < 0) quad(vert[at(x, y - 1, z - 1)], vert[at(x, y, z - 1)], vert[at(x, y, z)], vert[at(x, y - 1, z)], !v);
    if (v !== val[at(x, y + 1, z)] < 0) quad(vert[at(x - 1, y, z - 1)], vert[at(x - 1, y, z)], vert[at(x, y, z)], vert[at(x, y, z - 1)], !v);
    if (v !== val[at(x, y, z + 1)] < 0) quad(vert[at(x - 1, y - 1, z)], vert[at(x, y - 1, z)], vert[at(x, y, z)], vert[at(x - 1, y, z)], !v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Prende cada vértice aos ossos mais próximos, com peso que cai com a distância. */
export function addSkin(g: THREE.BufferGeometry, segments: [V3, V3][], bones: number[]) {
  const p = g.attributes.position, n = p.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const near = bones.map((b) => ({ b, w: 1 / (0.004 + Math.max(0, blobAt({ a: segments[b][0], b: segments[b][1], r: 0 }, p.getX(i), p.getY(i), p.getZ(i)))) ** 5 })).sort((a, b) => b.w - a.w).slice(0, 4);
    const sum = near.reduce((s, x) => s + x.w, 0);
    near.forEach((x, k) => { si[i * 4 + k] = x.b; sw[i * 4 + k] = x.w / sum; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}
