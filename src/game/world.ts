import * as THREE from 'three';
import { BALL_GREEN, canvasTexture, glow, merged, NOISE, part, surface, taper, type Quality, type V3 } from './art';
import { photos } from './photos';
import { COURT } from './physics';
import { rng } from './rng';

const { halfWidth: W, halfLength: L, service: S } = COURT;
const FLAME = 0xffa850;

/** Cenário fixo e seus enfeites vivos. `update` recebe a bola para os olhos a seguirem. */
export class World {
  readonly root = new THREE.Group();
  private rand = rng(1313); // sempre a mesma paisagem
  private t = 0;
  private wind = { value: 0 };
  private eyes!: THREE.InstancedMesh;
  private eyeSpots: { p: V3; size: number; phase: number }[] = [];
  private bats: THREE.Group[] = [];
  private mist: THREE.Mesh[] = [];
  private lamps: { glow: THREE.Sprite; light?: THREE.PointLight }[] = [];

  constructor(private q: Quality) {
    this.ground();
    this.court();
    this.net();
    this.grass();
    this.trees();
    this.graveyard();
    this.statues();
    this.litter();
    this.forest();
    this.pumpkins();
    this.village();
    this.lanterns();
    this.watchers();
    this.air();
  }

  private r(a: number, b: number) { return a + this.rand() * (b - a); }
  /** Altura do terreno: plano em volta da quadra, morros ao longe. */
  private height(x: number, z: number) {
    const far = Math.max(0, Math.hypot(Math.max(0, Math.abs(x) - 8), Math.max(0, -z - 17)) - 1.5), k = Math.min(1, far / 26);
    const roll = Math.sin(x * 0.13 + 1) * 1.6 + Math.cos(z * 0.16 + x * 0.07) * 1.3 + Math.sin(x * 0.31 + z * 0.2) * 0.5;
    return -0.05 + k * k * (2.4 + roll) + Math.max(0, -z - 48) * 0.1 * (1 + Math.sin(x * 0.045 + 0.6) * 0.8);
  }

  private ground() {
    const g = new THREE.PlaneGeometry(230, 150, 92, 60).rotateX(-Math.PI / 2).translate(0, 0, -44);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.height(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, surface({
      color: 0x4b4032, rough: 0.97, bump: 'fbm(p * 5.0) * 0.09 + fbm(p * 1.3) * 0.12',
      tint: 'float a = fbm(p * 0.5), b = fbm(p * 6.0); c = mix(c, vec3(0.060, 0.058, 0.030), smoothstep(0.35, 0.6, a)); c *= 0.45 + b * 1.05;',
      photo: { name: 'leaves', how: 'top', tint: 'float a = fbm(p * 0.22), b = fbm(p * 1.1 + 4.0); c = ph * mix(vec3(2.5, 1.75, 1.25), vec3(1.0, 1.05, 0.8), smoothstep(0.35, 0.6, a)) * (0.55 + b); c = mix(c, vec3(0.045, 0.042, 0.022) * (0.5 + b), smoothstep(26.0, 50.0, -p.z) * 0.8);' },
    }, this.q));
    m.receiveShadow = true;
    this.root.add(m);
  }

  private court() {
    const lines = `
      float e = fwidth(p.x) + 0.004, f = fwidth(p.z) + 0.004;
      #define LINE(d, w, a) (1.0 - smoothstep((w) - (a) * 0.5, (w) + (a), abs(d)))
      float inX = step(abs(p.x), ${(W + 0.05).toFixed(3)}), inZ = step(abs(p.z), ${(L + 0.06).toFixed(3)});
      float ln = max(LINE(abs(p.x) - ${W.toFixed(3)}, 0.05, e) * inZ, LINE(abs(p.z) - ${L.toFixed(3)}, 0.065, f) * inX);
      ln = max(ln, LINE(abs(p.z) - ${S.toFixed(3)}, 0.05, f) * inX);
      ln = max(ln, LINE(p.x, 0.05, e) * step(abs(p.z), ${S.toFixed(3)}));`;
    if (photos()) {
      // Em volta, paralelepípedo molhado; no centro, um piso de cimento pintado, um dedo acima.
      const around = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 + 6.4, L * 2 + 10).rotateX(-Math.PI / 2).translate(0, 0.002, 0.4), surface({
        color: 0xffffff, photo: { name: 'cobble', how: 'top', strength: 1.3, tint: `float n = fbm(p * 0.7), wet = smoothstep(0.46, 0.60, fbm(p * 0.42 + 21.0));
          c = ph * vec3(0.62, 0.64, 0.74) * (0.45 + n * 0.9);
          c = mix(c, vec3(0.030, 0.036, 0.016), smoothstep(0.52, 0.68, fbm(p * 1.6 + 2.0)) * 0.55 * smoothstep(0.9, 0.5, tone.g));
          r = mix(r, 0.24 + 0.2 * smoothstep(0.6, 1.2, tone.g), wet); c *= 1.0 - wet * 0.42;` },
      }, this.q));
      const X = W + 0.32, Z = L + 0.42;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(X * 2, 0.05, Z * 2).translate(0, -0.008, 0), surface({
        color: 0xffffff, photo: { name: 'paint', how: 'top', strength: 1.1, tint: `float g = dot(tone, vec3(0.33)), n = fbm(p * 1.1);
          float worn = smoothstep(0.050, 0.004, ph.g - ph.r) * 0.85, side = step(0.0165, p.y);
          float wet = smoothstep(0.50, 0.62, fbm(p * 0.42 + 21.0));
          ${lines}
          float inside = step(abs(p.x), ${W.toFixed(3)}) * step(abs(p.z), ${L.toFixed(3)});
          vec3 bare = vec3(0.115, 0.108, 0.108) * (0.4 + g * 0.45), blue = mix(vec3(0.034, 0.036, 0.046), vec3(0.014, 0.048, 0.165), inside) * (0.45 + g * 0.6) * (0.7 + n * 0.6);
          c = mix(blue, bare, worn);
          c = mix(c, vec3(0.78, 0.76, 0.70) * (0.55 + 0.4 * min(g, 1.2)), ln * (0.96 - worn * 0.30));
          c = mix(vec3(0.05), c, side);
          r = mix(clamp(r + 0.12, 0.45, 1.0), 0.34, wet * (1.0 - worn * 0.5)); c *= 1.0 - wet * 0.18 * (1.0 - ln);` },
      }, this.q));
      around.receiveShadow = slab.receiveShadow = true;
      this.root.add(around, slab);
    } else this.root.add(this.paintedFloor(lines));
    // Meio-fio de pedras tortas em volta do piso
    const stones: THREE.BufferGeometry[] = [], hw = W + 3.2, hl = L + 5;
    const stone = (x: number, z: number, along: boolean) => stones.push(part(new THREE.BoxGeometry(along ? 0.3 : this.r(0.6, 0.85), this.r(0.14, 0.26), along ? this.r(0.6, 0.85) : 0.3, 2, 2, 2), [x + this.r(-0.06, 0.06), 0.03, z], [this.r(-0.08, 0.08), this.r(-0.12, 0.12), this.r(-0.08, 0.08)]));
    for (let z = -hl + 0.4; z < hl; z += 0.88) { stone(-hw, z, true); stone(hw, z, true); }
    for (let x = -hw; x < hw; x += 0.88) stone(x, -hl + 0.4, false);
    this.root.add(merged(stones, this.stone(0x5d5a5c)));
  }
  private paintedFloor(lines: string) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 + 6.4, L * 2 + 10).rotateX(-Math.PI / 2).translate(0, 0.004, 0.4), surface({
      color: 0x1d3a72, rough: 0.7,
      bump: 'fbm(p * 22.0) * 0.010 + smoothstep(0.03, 0.0, abs(fbm(p * 0.9 + 3.0) - 0.47)) * -0.02',
      // Pintura gasta, rachaduras, poças rasas; as linhas ficam retas e claras.
      tint: `float n = fbm(p * 0.8), g = fbm(p * 13.0), w = fbm(p * 2.6 + 9.0);
        float inside = step(abs(p.x), ${W.toFixed(3)}) * step(abs(p.z), ${L.toFixed(3)});
        c = mix(vec3(0.050, 0.048, 0.056), c, inside);
        c *= 0.62 + g * 0.42 + n * 0.35;
        c = mix(c, vec3(0.085, 0.080, 0.085), smoothstep(0.60, 0.70, w) * 0.5);
        c *= 1.0 - smoothstep(0.022, 0.0, abs(fbm(p * 0.9 + 3.0) - 0.47)) * 0.6;
        float wet = smoothstep(0.50, 0.62, fbm(p * 0.42 + 21.0));
        ${lines}
        c = mix(c, vec3(0.80, 0.77, 0.70) * (0.72 + g * 0.45), ln * (0.80 + smoothstep(0.7, 0.4, w) * 0.2));
        r = mix(r + g * 0.16, 0.50 + g * 0.14 - 0.20 * (1.0 - inside), wet); c *= 1.0 - wet * 0.22 * (1.0 - ln);`,
    }, this.q));
    m.receiveShadow = true;
    return m;
  }
  private stone(color: number) {
    return surface({ color, rough: 0.92, bump: 'fbm(p * 8.0) * 0.05 + fbm(p * 40.0) * 0.006', tint: 'float a = fbm(p * 3.0), b = fbm(p * 14.0); c *= 0.45 + b; c = mix(c, vec3(0.055, 0.075, 0.030), smoothstep(0.50, 0.66, a) * 0.75);',
      photo: { name: 'rock', how: 'tri', strength: 1.4, tint: 'c = c * 0.9 * (0.25 + 0.75 * tone) * (0.55 + fbm(p * 2.0) * 0.9);' } }, this.q);
  }

  private net() {
    const w = W * 2 + 1.8;
    const map = canvasTexture(2048, 160, (c) => {
      c.strokeStyle = 'rgba(38,36,40,.95)';
      c.lineWidth = 2.2;
      for (let x = 0; x <= 2048; x += 14) { c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x + Math.sin(x) * 4, 80, x + Math.sin(x * 1.7) * 3, 160); c.stroke(); }
      for (let y = 8; y < 160; y += 14) { c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= 2048; x += 32) c.lineTo(x, y + Math.sin(x * 0.02 + y) * 2.2); c.stroke(); }
      c.strokeStyle = 'rgba(205,205,215,.6)';
      c.lineWidth = 1.2;
      for (const [x, d] of [[0, 1], [2048, -1], [700, 1], [1500, -1]]) for (let k = 0; k < 7; k++) {
        const L2 = x % 2048 ? 90 : 190;
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x + d * L2 * Math.cos(k * 0.25), L2 * Math.sin(k * 0.25)); c.stroke();
        c.beginPath(); c.moveTo(x + d * k * L2 / 7, 0); c.quadraticCurveTo(x + d * k * L2 / 13, k * L2 / 13, x, k * L2 / 7); c.stroke();
      }
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, COURT.net), new THREE.MeshStandardMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9 }));
    mesh.position.y = COURT.net / 2;
    mesh.receiveShadow = true;
    const tape = merged([part(new THREE.BoxGeometry(w, 0.07, 0.035, 40, 1, 1), [0, COURT.net, 0]), part(new THREE.BoxGeometry(0.05, COURT.net, 0.02), [0, COURT.net / 2, 0])], surface({ color: 0xd8d2c4, rough: 0.9, tint: 'c *= 0.62 + fbm(p * 7.0) * 0.6;' }, this.q));
    const posts = merged([-1, 1].flatMap((s) => [
      part(taper([[s * (w / 2 + 0.03), -0.1, 0], [s * (w / 2 + 0.09), 0.5, 0], [s * (w / 2), 1.12, 0]], 0.085, 0.062, 10, 10)),
      part(new THREE.SphereGeometry(0.095, 16, 12), [s * (w / 2), 1.19, 0]),
    ]), this.iron());
    this.root.add(mesh, tape, posts);
  }
  private iron() { return surface({ color: 0x1d1a1c, rough: 0.5, metal: 0.75, bump: 'fbm(p * 30.0) * 0.006', tint: 'float a = fbm(p * 9.0); c = mix(c, vec3(0.17, 0.065, 0.028), smoothstep(0.46, 0.66, a)); r += smoothstep(0.46, 0.66, a) * 0.45;' }, this.q); }

  /** Capim seco que balança e acende contra a lua. */
  private grass() {
    const blades: number[] = [], tone: number[] = [], normals: number[] = [];
    for (let b = 0; b < 8; b++) {
      const a = this.r(0, 6.28), d = this.r(0, 0.2), h = this.r(0.45, 1), lean = this.r(0.1, 0.42), f = this.r(0, 6.28), w = 0.017;
      const [x, z, lx, lz] = [Math.cos(a) * d, Math.sin(a) * d, Math.cos(f) * lean, Math.sin(f) * lean];
      const [px, pz] = [-Math.sin(f) * w, Math.cos(f) * w];
      const at = (k: number, s: number): V3 => [x + lx * k * k + px * s * (1 - k), h * k, z + lz * k * k + pz * s * (1 - k)];
      for (const [k, s] of [[0, -1], [0, 1], [0.55, 1], [0, -1], [0.55, 1], [0.55, -1], [0.55, -1], [0.55, 1], [1, 0]]) { blades.push(...at(k, s)); tone.push(k); normals.push(0, 1, 0); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('tip', new THREE.Float32BufferAttribute(tone, 1));
    const mat = new THREE.MeshStandardMaterial({ color: 0x8a744a, roughness: 0.85, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.wind = this.wind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float tip; varying float vTip; uniform float wind;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTip = tip; vec4 gp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); transformed.x += (sin(wind * 1.6 + gp.x * 0.5 + gp.z * 0.35) + 0.4 * sin(wind * 4.3 + gp.x * 2.0)) * tip * tip * 0.13;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTip;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.16 + vTip * 1.0;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vTip * vTip * vec3(0.85, 0.46, 0.24) * 0.6;');
    };
    const n = this.q === 'high' ? 5200 : 1500;
    const mesh = new THREE.InstancedMesh(g, mat, n), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let x = 0, z = 0;
      do {
        const s = this.rand() < 0.5 ? -1 : 1;
        if (this.rand() < 0.76) { x = s * (7.5 + this.rand() ** 1.7 * 19); z = this.r(-28, 13); } else { x = this.r(-17, 17); z = -17.3 - this.rand() ** 1.6 * 20; }
      } while (Math.sin(x * 0.7 + z * 0.4) + Math.cos(z * 0.6 - x * 0.3) < this.r(-1.9, -0.2));
      o.position.set(x, this.height(x, z) - 0.02, z);
      o.rotation.set(0, this.r(0, 6.28), 0);
      const k = this.r(0.45, 1.05);
      o.scale.set(k * 1.25, k * (Math.abs(x) < 9 ? 0.7 : 1), k * 1.25);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.setHSL(0.1 + this.r(-0.02, 0.03), this.r(0.2, 0.45), this.r(0.4, 0.75)));
    }
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.root.add(mesh);
  }

  private trees() {
    const wood: THREE.BufferGeometry[] = [], leaves: THREE.Matrix4[] = [], detail = this.q === 'high';
    const side = new THREE.Vector3(), o = new THREE.Object3D();
    const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number, near: boolean) => {
      const pts = [from.clone()], p = from.clone(), d = dir.clone(), steps = depth > 1 ? 5 : 3;
      for (let i = 0; i < steps; i++) {
        d.add(new THREE.Vector3(this.r(-1, 1), this.r(-0.35, 0.55), this.r(-1, 1)).multiplyScalar(0.27)).normalize();
        p.addScaledVector(d, len / steps);
        pts.push(p.clone());
      }
      wood.push(part(taper(pts.map((v) => v.toArray()), r, r * (depth ? 0.55 : 0.15), depth > 2 ? 12 : depth ? 6 : 3, depth > 2 ? 10 : depth > 1 ? 6 : 4)));
      if (depth <= 1) for (let i = 0; i < 2; i++) if (this.rand() < 0.5) {
        o.position.copy(pts[1 + i]).add(side.set(this.r(-0.12, 0.12), this.r(-0.15, 0.02), this.r(-0.12, 0.12)));
        o.rotation.set(this.r(0, 6), this.r(0, 6), this.r(0, 6));
        o.scale.setScalar(this.r(0.07, 0.15));
        o.updateMatrix();
        leaves.push(o.matrix.clone());
      }
      if (!depth) return;
      const kids = depth > 2 ? 5 : near && detail ? 4 : 3;
      for (let i = 0; i < kids; i++) {
        const a = i * 2.4 + this.r(0, 1), spread = this.r(0.55, 1.15);
        const nd = d.clone().add(side.set(Math.cos(a), 0.12, Math.sin(a)).multiplyScalar(spread)).normalize();
        grow(pts[Math.max(1, steps - (i % 3))], nd, len * this.r(0.52, 0.76), r * (0.42 + this.rand() * 0.12), depth - 1, near);
      }
    };
    for (const [x, z, h, near] of [[-10.8, -16, 8, 1], [-15, -5, 9.5, 1], [-12.2, 3.5, 7.5, 1], [12.6, -20, 7, 1], [16, -8, 9.5, 1], [12.6, 2.5, 7.5, 1], [-23, -25, 10, 0], [27, -27, 10, 0], [-6, -31, 7, 0], [-33, -36, 11, 0]] as const) {
      const y = this.height(x, z) - 0.15, r = h * 0.045;
      grow(new THREE.Vector3(x, y, z), new THREE.Vector3(this.r(-0.25, 0.25), 1, this.r(-0.15, 0.15)).normalize(), h * 0.42, r, near ? 3 : 2, !!near);
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + this.r(-0.2, 0.2), c = Math.cos(a), s = Math.sin(a); wood.push(part(taper([[x + c * r * 0.3, y + r * 2.4, z + s * r * 0.3], [x + c * r * 1.6, y + r * 0.7, z + s * r * 1.6], [x + c * r * 4, y, z + s * r * 4]], r * 0.55, r * 0.12, 6, 6))); }
    }
    this.root.add(merged(wood, surface({ color: 0x3c3129, rough: 0.95, bump: 'fbm(vec3(p.x * 16.0, p.y * 3.0, p.z * 16.0)) * 0.06', tint: 'c *= 0.45 + fbm(vec3(p.x * 14.0, p.y * 3.0, p.z * 14.0)) * 1.15;',
      photo: { name: 'bark', how: 'tri', strength: 1.6, tint: 'c = ph * vec3(0.42, 0.36, 0.34) * (0.5 + fbm(p * 1.3) * 0.9);' } }, this.q)));
    const leaf = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 5), new THREE.MeshStandardMaterial({ color: 0x5a3216, emissive: 0x5a2408, emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.8 }), leaves.length);
    leaves.forEach((m, i) => leaf.setMatrixAt(i, m));
    leaf.frustumCulled = false;
    this.root.add(leaf);
  }

  /** Cerca de ferro torta e lápides. */
  private graveyard() {
    const g: THREE.BufferGeometry[] = [], tombs: THREE.BufferGeometry[] = [];
    const picket = (x: number, z: number, side: boolean) => {
      if (this.rand() < 0.06) return;
      const h = this.r(1.15, 1.42), a = this.r(-0.07, 0.07), turn: V3 = side ? [a, 0, 0] : [0, 0, a];
      g.push(part(new THREE.CylinderGeometry(0.017, 0.02, h, 6), [x, h / 2, z], turn), part(new THREE.ConeGeometry(0.043, 0.16, 6), [x, h + 0.05, z], turn), part(new THREE.SphereGeometry(0.03, 8, 6), [x, h - 0.04, z], turn));
    };
    for (let x = -8.4; x <= 8.5; x += 0.42) picket(x, -17.6, false);
    for (let z = -17.4; z <= 5; z += 0.46) { picket(-8.5, z, true); picket(8.5, z, true); }
    for (const y of [0.3, 0.98]) {
      g.push(part(new THREE.BoxGeometry(17, 0.035, 0.03), [0, y, -17.6]));
      for (const s of [-1, 1]) g.push(part(new THREE.BoxGeometry(0.03, 0.035, 22.6), [s * 8.5, y, -6.3]));
    }
    for (const s of [-1, 1]) for (const z of [-17.6, -10, -2.4, 5]) g.push(part(new THREE.CylinderGeometry(0.06, 0.07, 1.7, 8), [s * 8.5, 0.8, z]), part(new THREE.SphereGeometry(0.1, 12, 8), [s * 8.5, 1.72, z]));
    this.root.add(merged(g, this.iron()));

    const slab = new THREE.Shape();
    slab.moveTo(-0.4, 0); slab.lineTo(-0.4, 0.75); slab.absarc(0, 0.75, 0.4, Math.PI, 0, true); slab.lineTo(0.4, 0); slab.closePath();
    const cross = new THREE.Shape([[-0.1, 0], [-0.09, 0.78], [-0.4, 0.76], [-0.4, 0.98], [-0.09, 0.97], [-0.1, 1.4], [0.1, 1.4], [0.09, 0.97], [0.4, 0.98], [0.4, 0.76], [0.09, 0.78], [0.1, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const [x, z, k] of [[-10, -12, 0], [-11.6, -7.6, 1], [-9.9, -3.6, 0], [-11.2, 0.6, 0], [10.1, -13, 1], [10, -5.4, 0], [12.4, -4.6, 0], [10.4, 0.2, 1], [-5.6, -20.4, 1], [3.6, -20.6, 0], [-1.6, -22, 0], [12.4, -12.5, 0]]) {
      const geo = new THREE.ExtrudeGeometry(k ? cross : slab, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 14 });
      const s = this.r(0.85, 1.25);
      tombs.push(part(geo, [x, this.height(x, z) - 0.12, z], [this.r(-0.16, 0.1), this.r(-0.4, 0.4), this.r(-0.17, 0.17)], [s, s, s]));
    }
    this.root.add(merged(tombs, this.stone(0x77757a)));
  }

  /** Duas estátuas guardam o fundo da quadra. */
  private statues() {
    const kit = photos();
    if (!kit || this.q !== 'high') return;
    const { map, relief } = kit.tex.statue;
    const m = new THREE.MeshStandardMaterial({ color: 0x8f8f9c, map, normalMap: relief, roughness: 1 });
    // O terceiro canal do relevo guarda a aspereza; a altura da normal é recalculada.
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = texture2D(normalMap, vNormalMapUv).b;')
        .replace('#include <normal_fragment_maps>', 'vec2 rn = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0; normal = normalize(tbn * vec3(rn, sqrt(max(1.0 - dot(rn, rn), 0.05))));');
    };
    const base: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const o = new THREE.Mesh(kit.statue, m);
      o.position.set(s * 6.35, 0.62, -15.4);
      o.rotation.y = -s * 0.35;
      o.scale.setScalar(0.95);
      o.castShadow = o.receiveShadow = true;
      this.root.add(o);
      base.push(part(new THREE.BoxGeometry(1.15, 0.2, 1.15, 3, 1, 3), [s * 6.35, 0.1, -15.4]), part(new THREE.BoxGeometry(0.92, 0.44, 0.92, 3, 2, 3), [s * 6.35, 0.41, -15.4]));
    }
    this.root.add(merged(base, this.stone(0x77757a)));
  }

  /** Mata seca nos morros: um só desenho de árvore repetido, para o horizonte não ficar vazio. */
  private forest() {
    if (!photos() || this.q !== 'high') return;
    const wood: THREE.BufferGeometry[] = [];
    const branch = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
      const mid = from.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(this.r(-0.1, 0.1), 0, this.r(-0.1, 0.1)).multiplyScalar(len)), end = from.clone().addScaledVector(dir, len).add(new THREE.Vector3(0, len * 0.08, 0));
      wood.push(part(taper([from.toArray(), mid.toArray(), end.toArray()], r, r * 0.45, 3, 4)));
      if (depth) for (let i = 0; i < 4; i++) {
        const a = i * 1.7 + this.r(0, 1), at = i < 2 ? end : mid;
        branch(at, dir.clone().add(new THREE.Vector3(Math.cos(a), 0.1, Math.sin(a)).multiplyScalar(this.r(0.5, 0.95))).normalize(), len * this.r(0.45, 0.7), r * 0.42, depth - 1);
      }
    };
    branch(new THREE.Vector3(), new THREE.Vector3(0.05, 1, 0).normalize(), 3, 0.17, 2);
    const one = merged(wood, new THREE.MeshStandardMaterial({ color: 0x1c1719, roughness: 1 }), false);
    const n = 150, mesh = new THREE.InstancedMesh(one.geometry, one.material as THREE.Material, n), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      let x = 0, z = 0;
      do { x = this.r(-85, 85); z = this.r(-88, -26); } while (Math.abs(x) < 17 && z > -46 || Math.sin(x * 0.11 + 2) + Math.cos(z * 0.13 + x * 0.05) < this.r(-0.7, 0.9) || (x > 12 && x < 32 && z < -40));
      o.position.set(x, this.height(x, z) - 0.2, z);
      o.rotation.set(this.r(-0.08, 0.08), this.r(0, 6.28), this.r(-0.1, 0.1));
      o.scale.set(1, this.r(0.9, 1.3), 1).multiplyScalar(this.r(0.8, 1.5));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.frustumCulled = false;
    this.root.add(mesh);
  }

  /** Abóboras talhadas com vela dentro, junto à cerca. */
  private pumpkins() {
    if (!photos() || this.q !== 'high') return;
    const skins: THREE.BufferGeometry[] = [], stems: THREE.BufferGeometry[] = [], fire: THREE.BufferGeometry[] = [];
    const tri = (pts: [number, number][]) => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
    for (const [x, z, k, turn] of [[-6.7, 9.3, 0.42, 0.6], [-7, 8.3, 0.28, 0.8], [6.8, 7.2, 0.36, -0.6], [-6.8, -6.4, 0.38, 0.5], [6.9, -5.2, 0.42, -0.5], [6.5, -6.1, 0.27, -0.2], [-3.4, -16, 0.36, 0.1], [3.1, -16.1, 0.42, -0.1]] as const) {
      const g = new THREE.SphereGeometry(k, 40, 20), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const f = 0.9 + 0.1 * Math.abs(Math.cos(Math.atan2(p.getX(i), p.getZ(i)) * 5)), y = p.getY(i); p.setXYZ(i, p.getX(i) * f, y * 0.8 * (1 - 0.14 * Math.max(0, y / k) ** 3), p.getZ(i) * f); }
      g.computeVertexNormals();
      const y = k * 0.76, put = (s: THREE.BufferGeometry) => fire.push(part(s, [x + Math.sin(turn) * k * 0.985, y, z + Math.cos(turn) * k * 0.985], [0, turn, 0], [k, k, k], 0xffa23a));
      skins.push(part(g, [x, y, z], [0, turn, 0]));
      stems.push(part(taper([[x, y + k * 0.6, z], [x + k * 0.05, y + k * 0.85, z], [x + k * 0.25, y + k * 1.02, z]], k * 0.12, k * 0.06, 6, 7)));
      for (const s of [-1, 1]) put(tri([[s * 0.36, 0.12], [s * 0.1, 0.14], [s * 0.2, 0.36]]));
      put(tri([[-0.42, -0.1], [-0.3, -0.17], [-0.24, -0.1], [-0.12, -0.2], [-0.04, -0.13], [0.06, -0.21], [0.14, -0.13], [0.26, -0.18], [0.42, -0.08], [0.24, -0.34], [0, -0.4], [-0.24, -0.34]]));
    }
    const flame = merged(fire, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), false);
    (flame.material as THREE.MeshBasicMaterial).color.setScalar(3);
    this.root.add(merged(skins, surface({ color: 0x9c3d0c, rough: 0.5, bump: 'fbm(p * 26.0) * 0.012', tint: 'c *= 0.5 + fbm(p * 9.0) * 1.0; c = mix(c, vec3(0.05, 0.04, 0.02), smoothstep(0.6, 0.72, fbm(p * 17.0)) * 0.6); r += fbm(p * 12.0) * 0.4 - 0.2;' }, this.q)),
      merged(stems, surface({ color: 0x3a3a1c, rough: 0.9 }, this.q)), flame);
  }

  /** Folhas caídas nas beiradas, onde não atrapalham a bola. */
  private litter() {
    if (!photos() || this.q !== 'high') return;
    const g = new THREE.PlaneGeometry(1, 1, 2, 4).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), w = Math.sqrt(Math.max(0, 1 - (z * 2) ** 2)) * (0.75 - z * 0.3);
      p.setXYZ(i, x * w, Math.abs(x) * 0.35 + z * z * 0.7, z);
    }
    g.computeVertexNormals();
    const n = 900, mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 }), n), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const edge = this.rand() ** 2 * 2.6, s = this.rand() < 0.5 ? -1 : 1;
      if (this.rand() < 0.78) o.position.set(s * (W + 3.1 - edge), 0.012, this.r(-L - 4, L + 5)); else o.position.set(this.r(-W - 3, W + 3), 0.012, -L - 4.4 + edge);
      o.rotation.set(this.r(-0.3, 0.3), this.r(0, 6.28), this.r(-0.3, 0.3));
      o.scale.setScalar(this.r(0.07, 0.15));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.setHSL(this.r(0.03, 0.09), this.r(0.45, 0.75), this.r(0.10, 0.26)));
    }
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  /** Casarões tortos no horizonte, com janelas acesas. */
  private village() {
    const walls: THREE.BufferGeometry[] = [], roofs: THREE.BufferGeometry[] = photos() ? [] : walls, lit: THREE.BufferGeometry[] = [];
    const tower = (x: number, z: number, w: number, h: number, lean: number, roof: number) => {
      const y0 = this.height(x, z) - 0.6, up = (y: number, dx = 0): V3 => [x + dx - Math.sin(lean) * y, y0 + y, z];
      walls.push(part(new THREE.CylinderGeometry(w * 0.72, w * 0.6, h, 4), up(h / 2), [0, Math.PI / 4, lean]));
      roofs.push(part(new THREE.CylinderGeometry(0.02, w * 0.98, roof, 4, 3), up(h + roof / 2 - 0.1), [0, Math.PI / 4, lean * 1.5]));
      walls.push(part(new THREE.CylinderGeometry(w * 0.09, w * 0.12, roof * 0.6, 4), up(h + roof * 0.42, w * 0.42), [0, 0.7, lean]));
      for (let y = h * 0.35; y < h * 0.92; y += 1.5) for (const s of [-1, 1]) if (this.rand() > 0.4) {
        const [px, py] = up(y);
        lit.push(part(new THREE.PlaneGeometry(w * 0.13, w * 0.27), [px + s * w * 0.22, py, z + w * 0.52], [0, 0, lean], [1, 1, 1], 0xffa040));
      }
    };
    for (const h of [[-37, -52, 3, 5, 0.05, 5], [-31, -50, 2.2, 9, -0.05, 6.5], [-27.5, -53, 3.6, 5, 0.06, 5.5], [-20, -55, 1.8, 8, 0.05, 5.5], [-14.5, -56, 2.8, 3.6, -0.05, 4], [5, -58, 2.4, 3.2, 0.06, 4.4], [34, -54, 2.4, 7.5, 0.06, 6], [39, -52, 3.4, 5, -0.05, 5]] as [number, number, number, number, number, number][]) tower(...h);
    const windows = merged(lit, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), false);
    (windows.material as THREE.MeshBasicMaterial).color.setScalar(1.6);
    this.root.add(merged(walls, surface({ color: 0x2a2530, rough: 0.95, tint: 'c *= 0.6 + fbm(p * 2.0) * 0.8;',
      photo: { name: 'wall', how: 'tri', size: 5, strength: 1.5, tint: 'c = ph * vec3(0.34, 0.32, 0.40) * (0.5 + fbm(p * 0.8));' } }, this.q)), windows);
    if (roofs !== walls) this.root.add(merged(roofs, surface({ color: 0xffffff, photo: { name: 'roof', how: 'tri', size: 4, strength: 1.5, tint: 'c = ph * vec3(0.16, 0.14, 0.20) * (0.5 + fbm(p * 0.8));' } }, this.q)));
  }

  private lanterns() {
    const poles: THREE.BufferGeometry[] = [], flames: THREE.BufferGeometry[] = [];
    for (const [x, z, s] of [[-7.9, -13, 1], [7.9, -13, -1], [-7.9, 0.4, 1], [7.9, 0.4, -1]]) {
      const lx = x + s * 0.8;
      poles.push(part(taper([[x, -0.1, z], [x - s * 0.12, 1.5, z], [x + s * 0.02, 2.75, z], [x + s * 0.5, 3.1, z], [lx, 2.92, z], [lx, 2.72, z]], 0.06, 0.02, 24, 8)));
      poles.push(part(new THREE.CylinderGeometry(0.09, 0.13, 0.2, 10), [x, 0.08, z]));
      poles.push(part(new THREE.ConeGeometry(0.21, 0.19, 6), [lx, 2.66, z]), part(new THREE.CylinderGeometry(0.13, 0.1, 0.05, 6), [lx, 2.2, z]));
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; poles.push(part(new THREE.CylinderGeometry(0.009, 0.009, 0.4, 4), [lx + Math.sin(a) * 0.145, 2.4, z + Math.cos(a) * 0.145])); }
      flames.push(part(new THREE.SphereGeometry(0.075, 10, 8), [lx, 2.37, z], [0, 0, 0], [1, 1.7, 1], FLAME));
      const halo = glow('rgba(255,150,60,.8)', 1.9);
      halo.position.set(lx, 2.4, z);
      this.root.add(halo);
      const lamp: (typeof this.lamps)[number] = { glow: halo };
      if (this.q === 'high') {
        lamp.light = new THREE.PointLight(0xff9a48, 26, 11, 1.9);
        lamp.light.position.set(lx, 2.35, z);
        this.root.add(lamp.light);
      }
      this.lamps.push(lamp);
    }
    const fire = merged(flames, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), false);
    (fire.material as THREE.MeshBasicMaterial).color.setScalar(4);
    this.root.add(merged(poles, this.iron()), fire);
  }

  /** A plateia: pares de olhos no escuro, que piscam e seguem a bola. */
  private watchers() {
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) this.eyeSpots.push({ p: [s * this.r(9.6, 14), 0, this.r(-16, 1)], size: this.r(0.07, 0.11), phase: this.r(0, 9) });
    for (let i = 0; i < 5; i++) this.eyeSpots.push({ p: [this.r(-7.5, 7.5), 0, this.r(-21, -18.6)], size: this.r(0.08, 0.12), phase: this.r(0, 9) });
    for (const e of this.eyeSpots) e.p[1] = this.height(e.p[0], e.p[2]) + this.r(0.7, 1.4);
    const g = new THREE.SphereGeometry(1, 12, 10);
    const m = new THREE.MeshBasicMaterial({ color: 0xffb84a, fog: false });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <color_fragment>', 'diffuseColor.rgb *= 1.35 * smoothstep(0.16, 0.26, length(vL.xy * vec2(1.0, 0.45)) * step(0.0, vL.z) + step(vL.z, 0.0)) * (1.0 - 0.55 * dot(vL.xy, vL.xy));');
    };
    this.eyes = new THREE.InstancedMesh(g, m, this.eyeSpots.length * 2);
    this.eyes.frustumCulled = false;
    this.root.add(this.eyes);
  }

  /** Morcegos e bancos de névoa. */
  private air() {
    for (let i = 0; i < 6; i++) {
      const bat = new THREE.Group();
      for (const s of [-1, 1]) {
        const wing = new THREE.Shape([[0, 0.1], [0.5, 0.42], [1.15, 0.2], [0.92, -0.06], [0.7, 0.04], [0.5, -0.16], [0.3, 0], [0, -0.16]].map(([x, y]) => new THREE.Vector2(x * s, y)));
        bat.add(new THREE.Mesh(new THREE.ShapeGeometry(wing), new THREE.MeshBasicMaterial({ color: 0x07060a, side: THREE.DoubleSide, fog: false })));
      }
      bat.scale.setScalar(this.r(0.55, 0.9));
      this.bats.push(bat);
      this.root.add(bat);
    }
    for (const [z, y, w, h, k] of [[-44, 3.6, 150, 9, 0.5], [-29, 1.7, 90, 4.6, 0.42], [-18.8, 0.9, 44, 2.6, 0.34]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { wind: this.wind, k: { value: k }, w: { value: w } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vUv; uniform float wind, k, w;\n${NOISE}
          void main(){ float n = fbm(vec3((vUv.x * w - wind * 0.35) * 0.16, vUv.y * 1.6, wind * 0.05));
            float a = smoothstep(0.28, 0.75, n) * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.45, vUv.y) * smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
            float m = exp(-pow((vUv.x - 0.5) * w - 13.0, 2.0) / 260.0);
            gl_FragColor = vec4(mix(vec3(0.085, 0.080, 0.14), vec3(0.40, 0.24, 0.18), m), a * k);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      m.position.set(0, y, z);
      this.mist.push(m);
      this.root.add(m);
    }
  }

  private dummy = new THREE.Object3D();
  update(dt: number, ball: { x: number; z: number }) {
    this.t += dt;
    this.wind.value += dt;
    const { t, dummy } = this;
    this.eyeSpots.forEach((e, i) => {
      const blink = (t + e.phase) % 4.3 < 0.14 ? 0.06 : 1;
      for (const s of [0, 1]) {
        dummy.position.set(e.p[0] + (s ? 1 : -1) * e.size * 1.3, e.p[1] + Math.sin(t * 1.1 + e.phase) * 0.03, e.p[2]);
        dummy.rotation.y = Math.max(-0.75, Math.min(0.75, (ball.x - e.p[0]) * 0.055));
        dummy.scale.set(e.size, e.size * 0.85 * blink, e.size);
        dummy.updateMatrix();
        this.eyes.setMatrixAt(i * 2 + s, dummy.matrix);
      }
    });
    this.eyes.instanceMatrix.needsUpdate = true;
    this.bats.forEach((b, i) => {
      const a = t * (0.16 + i * 0.02) + i * 1.7;
      b.position.set(15 + Math.sin(a) * (12 + i * 3), 9.5 + Math.sin(a * 2.3 + i) * 2.2, -46 + Math.cos(a) * 5);
      b.children.forEach((w, k) => (w.rotation.y = (k ? -1 : 1) * Math.sin(t * 11 + i) * 0.95));
    });
    this.lamps.forEach((l, i) => {
      const f = 0.85 + Math.sin(t * 9 + i * 2) * 0.07 + Math.sin(t * 23 + i) * 0.06;
      l.glow.material.opacity = f * 0.75;
      if (l.light) l.light.intensity = 26 * f;
    });
  }
}

/** Faíscas da raquetada e poeira do quique, num conjunto fixo reaproveitado. */
export class Sparks {
  readonly mesh: THREE.InstancedMesh;
  private bits = Array.from({ length: 48 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, size: 0 }));
  private next = 0;
  private dummy = new THREE.Object3D();
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.bits.length);
    this.mesh.frustumCulled = false;
    const c = new THREE.Color(0xffffff);
    this.bits.forEach((_, i) => this.mesh.setColorAt(i, c));
  }
  burst(at: { x: number; y: number; z: number }, n: number, hot: boolean) {
    const c = new THREE.Color(hot ? BALL_GREEN : 0x8d8078).multiplyScalar(hot ? 1.5 : 0.7);
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.next];
      const a = Math.random() * 6.3, s = hot ? 2 + Math.random() * 3 : 0.6 + Math.random() * 1.3;
      b.p.set(at.x, Math.max(0.05, at.y), at.z);
      b.v.set(Math.cos(a) * s, hot ? Math.sin(a) * s + 1 : 0.8 + Math.random() * 1.2, hot ? (Math.random() - 0.5) * 2 : Math.sin(a) * s);
      b.life = 1;
      b.size = (hot ? 0.035 : 0.03) * (0.6 + Math.random() * 0.8);
      this.mesh.setColorAt(this.next, c);
      this.next = (this.next + 1) % this.bits.length;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number) {
    this.bits.forEach((b, i) => {
      b.life = Math.max(0, b.life - dt * 2.4);
      b.v.y -= 7 * dt;
      b.p.addScaledVector(b.v, dt);
      this.dummy.position.copy(b.p);
      this.dummy.scale.setScalar(b.life * b.size);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
