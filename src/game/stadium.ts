import * as THREE from 'three';
import { canvasTexture, glow, merged, part, surface, taper, type Quality, type V3 } from './art';
import { Place, type Paint } from './place';

const PAINT: Paint = {
  court: 'vec3(0.068, 0.022, 0.150)', alley: 'vec3(0.040, 0.018, 0.082)', out: 'vec3(0.016, 0.050, 0.052)', around: 'paint', plain: 0x46287a, plainOut: 'vec3(0.022, 0.062, 0.064)',
  aroundTint: `float g = dot(tone, vec3(0.33)), n = fbm(p * 0.8); float worn = smoothstep(0.050, 0.004, ph.g - ph.r) * 0.8, wet = smoothstep(0.48, 0.60, fbm(p * 0.42 + 21.0));
    c = mix(vec3(0.014, 0.060, 0.060) * (0.5 + g * 0.6) * (0.6 + n * 0.8), vec3(0.085, 0.088, 0.092) * (0.4 + g * 0.45), worn);
    r = mix(clamp(r + 0.15, 0.55, 1.0), 0.46, wet); c *= 1.0 - wet * 0.25;`,
};
const ROWS = 9, DEEP = 1, RISE = 0.52, WALL = 1.15; // degraus: fundura, subida e altura do muro
const HALF = 11.4, BACK = -21, ROUND = 6, FRONT = 15; // por dentro do muro
const GHOST = 0x7dffd8;

/** Caminho do muro, da frente esquerda até a frente direita; `d` = metros para fora. Devolve também a direção que olha para a quadra. */
function along(s: number, d: number) {
  const side = FRONT - (BACK + ROUND), arc = (Math.PI / 2) * ROUND, back = (HALF - ROUND) * 2, all = side * 2 + arc * 2 + back;
  let k = Math.min(1, Math.max(0, s)) * all;
  if (k < side) return { x: -HALF - d, z: FRONT - k, face: Math.PI / 2 };
  k -= side;
  if (k < arc) { const a = k / ROUND; return { x: -HALF + ROUND - Math.cos(a) * (ROUND + d), z: BACK + ROUND - Math.sin(a) * (ROUND + d), face: Math.PI / 2 - a }; }
  k -= arc;
  if (k < back) return { x: -HALF + ROUND + k, z: BACK - d, face: 0 };
  k -= back;
  if (k < arc) { const a = k / ROUND; return { x: HALF - ROUND + Math.sin(a) * (ROUND + d), z: BACK + ROUND - Math.cos(a) * (ROUND + d), face: -a }; }
  return { x: HALF + d, z: BACK + ROUND + k - arc, face: -Math.PI / 2 };
}

/** Estádio em ruínas, à noite, lotado de esqueletos e fantasmas que torcem de verdade. */
export class Stadium extends Place {
  private joy = { value: 0 };
  private board: { ctx: CanvasRenderingContext2D; map: THREE.CanvasTexture; shown: string } | null = null;

  constructor(q: Quality) {
    super(q);
    this.floor(PAINT);
    this.net();
    this.stands();
    this.arcade();
    this.crowd();
    this.banners();
    this.lights();
    this.umpire();
    this.scoreboard();
    this.air('vec3(0.020, 0.075, 0.085)', 'vec3(0.10, 0.26, 0.23)');
  }
  override cheer(forMe: boolean) { this.joy.value = forMe ? 1 : 0.55; }
  override update(dt: number, ball: { x: number; z: number }) {
    super.update(dt, ball);
    this.joy.value = Math.max(0, this.joy.value - dt * 0.42);
  }

  /** Muro e degraus: um perfil em escada levado pelo caminho. */
  private stands() {
    const n = 110, pos: number[] = [], nor: number[] = [];
    const strip = (d0: number, y0: number, d1: number, y1: number) => {
      const flat = Math.abs(y0 - y1) < 0.01;
      for (let i = 0; i < n; i++) {
        const [a, b, c, d] = [along(i / n, d0), along((i + 1) / n, d0), along((i + 1) / n, d1), along(i / n, d1)];
        const P = [[a.x, y0, a.z], [b.x, y0, b.z], [c.x, y1, c.z], [d.x, y1, d.z]], F = [a, b, b, a].map((v) => flat ? [0, 1, 0] : [Math.sin(v.face), 0, Math.cos(v.face)]);
        for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...P[k]); nor.push(...F[k]); }
      }
    };
    strip(0, 0, 0, WALL);
    strip(0, WALL, 0.35, WALL);
    strip(0.35, WALL, 0.35, WALL - 0.3);
    strip(0.35, WALL - 0.3, 1.2, WALL - 0.3);
    for (let i = 0; i < ROWS; i++) { const d = 1.2 + i * DEEP, y = WALL - 0.3 + i * RISE; strip(d, y, d, y + RISE); strip(d, y + RISE, d + DEEP, y + RISE); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const m = new THREE.Mesh(g, surface({
      color: 0x4c5358, rough: 0.95, double: true, bump: 'fbm(p * 6.0) * 0.05', tint: 'float a = fbm(p * 1.6), b = fbm(p * 9.0); c *= 0.4 + b * 0.9; c = mix(c, vec3(0.030, 0.060, 0.035), smoothstep(0.5, 0.68, a) * 0.7);',
      photo: { name: 'wall', how: 'tri', size: 3, strength: 1.5, tint: 'float a = fbm(p * 0.9); c = ph * vec3(0.55, 0.66, 0.70) * (0.35 + fbm(p * 2.0) * 0.9); c = mix(c, vec3(0.022, 0.045, 0.026), smoothstep(0.5, 0.7, a) * 0.7);' },
    }, this.q));
    m.receiveShadow = true;
    // Terra em volta e atrás, para nada flutuar.
    const land = new THREE.Mesh(new THREE.PlaneGeometry(260, 200).rotateX(-Math.PI / 2).translate(0, -0.06, -50), new THREE.MeshStandardMaterial({ color: 0x0c1416, roughness: 1 }));
    this.root.add(m, land);
  }

  /** Arcos ogivais no alto, alguns quebrados, com o céu atrás. */
  private arcade() {
    const w = 3, h = 4.1, s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([x, y]) => new THREE.Vector2(x, y)));
    const hole = new THREE.Path();
    hole.moveTo(-1, 0.55); hole.lineTo(-1, 2); hole.quadraticCurveTo(-0.95, 2.9, 0, 3.6); hole.quadraticCurveTo(0.95, 2.9, 1, 2); hole.lineTo(1, 0.55); hole.closePath();
    s.holes.push(hole);
    const top = WALL - 0.3 + ROWS * RISE, out = 1.2 + ROWS * DEEP;
    const pieces = [part(new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 8 }), [0, 0, -0.3]),
      part(new THREE.BoxGeometry(0.42, h + 0.7, 0.85), [-w / 2, h / 2, 0]), part(new THREE.ConeGeometry(0.34, 1.3, 4), [-w / 2, h + 0.95, 0], [0, Math.PI / 4, 0]), part(new THREE.BoxGeometry(w, 0.2, 0.9), [0, h + 0.05, 0])];
    const one = merged(pieces, surface({ color: 0x39434a, rough: 0.95, tint: 'c *= 0.45 + fbm(p * 3.0);', photo: { name: 'wall', how: 'tri', size: 3, strength: 1.4, tint: 'c = ph * vec3(0.34, 0.43, 0.48) * (0.4 + fbm(p * 1.4));' } }, this.q));
    const n = 39, m = new THREE.InstancedMesh(one.geometry, one.material as THREE.Material, n), o = this.dummy;
    for (let i = 0; i < n; i++) {
      const a = along((i + 0.5) / n, out), b = along((i + 0.02) / n, out), c = along((i + 0.98) / n, out);
      o.position.set(a.x, top - 0.05, a.z);
      o.rotation.set(0, a.face, 0);
      // O arco se estica para encostar no vizinho; uns ruíram.
      o.scale.set(Math.hypot(b.x - c.x, b.z - c.z) / w * 1.03, this.rand() < 0.2 ? this.r(0.3, 0.55) : this.r(0.94, 1.04), 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.frustumCulled = false;
    this.root.add(m);
  }

  /** Quem assiste: esqueletos e fantasmas repetidos, cada um com seu tamanho, cor e ritmo. */
  private crowd() {
    const fine = this.q === 'high', ball = (r: number, w = fine ? 10 : 6, h = fine ? 8 : 5) => new THREE.SphereGeometry(r, w, h);
    const bone = 0xb9b79c, dark = 0x08090a;
    // `part` guarda a cor; a cor preta marca as órbitas, e o atributo `arm` diz o que sobe ao torcer.
    const build = (body: THREE.BufferGeometry[], arms: THREE.BufferGeometry[], glowing: THREE.BufferGeometry[]) => {
      const list = [...body.map((g) => [g, 0, 0] as const), ...arms.map((g) => [g, 1, 0] as const), ...glowing.map((g) => [g, 0, 1] as const)];
      for (const [g, arm, lit] of list) { const n = g.attributes.position.count; g.setAttribute('kind', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? lit : arm)), 2)); }
      return merged(list.map(([g]) => g), new THREE.MeshBasicMaterial(), false).geometry;
    };
    const limb = (pts: V3[], r: number) => part(taper(pts, r, r * 0.7, 3, fine ? 5 : 3), [0, 0, 0], [0, 0, 0], [1, 1, 1], bone);
    const skeleton = build([
      part(ball(0.15), [0, 0.98, 0.02], [0, 0, 0], [0.92, 1.05, 1], bone), part(new THREE.BoxGeometry(0.15, 0.1, 0.13), [0, 0.84, 0.06], [0.1, 0, 0], [1, 1, 1], bone),
      ...[-1, 1].map((s) => part(ball(0.042, 6, 5), [s * 0.055, 0.985, 0.15], [0, 0, 0], [1, 1.1, 0.5], dark)),
      part(new THREE.BoxGeometry(0.1, 0.012, 0.02), [0, 0.835, 0.125], [0, 0, 0], [1, 1, 1], dark),
      limb([[0, 0.05, -0.02], [0, 0.4, -0.05], [0, 0.82, 0]], 0.03),
      ...[0.68, 0.58, 0.48, 0.39].slice(0, fine ? 4 : 3).map((y, i) => part(new THREE.TorusGeometry(0.15 - i * 0.016, 0.017, 4, fine ? 12 : 7), [0, y, 0], [Math.PI / 2, 0, 0], [1, 0.7, 1], bone)),
      part(ball(0.13, 7, 5), [0, 0.12, 0], [0, 0, 0], [1.1, 0.55, 0.8], bone),
      ...[-1, 1].map((s) => limb([[s * 0.09, 0.1, 0], [s * 0.13, 0.13, 0.4], [s * 0.13, -0.3, 0.42]], 0.028)),
    ], [-1, 1].map((s) => limb([[s * 0.17, 0.72, 0], [s * 0.27, 0.45, 0.05], [s * 0.14, 0.24, 0.3]], 0.024)), []);
    const sheet = new THREE.LatheGeometry([[0, 1.1], [0.11, 1.07], [0.17, 0.96], [0.17, 0.84], [0.2, 0.68], [0.25, 0.4], [0.31, 0.05], [0.35, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), fine ? 16 : 9);
    const sp = sheet.attributes.position;
    for (let i = 0; i < sp.count; i++) { const y = sp.getY(i), a = Math.atan2(sp.getX(i), sp.getZ(i)), k = 1 + Math.sin(a * 6) * 0.13 * Math.max(0, 0.7 - y); sp.setXYZ(i, sp.getX(i) * k, y + (y < 0 ? Math.sin(a * 5) * 0.1 : 0), sp.getZ(i) * k); }
    sheet.computeVertexNormals();
    const white = 0xc3e8df;
    const ghost = build([
      part(sheet, [0, 0, 0], [0, 0, 0], [1, 1, 1], white),
      ...[-1, 1].map((s) => part(ball(0.04, 6, 5), [s * 0.062, 0.94, 0.15], [0, 0, 0], [1, 1.5, 0.5], dark)), part(ball(0.036, 6, 5), [0, 0.8, 0.168], [0, 0, 0], [1, 1.6, 0.5], dark),
    ], [-1, 1].map((s) => part(taper([[s * 0.14, 0.72, 0.04], [s * 0.3, 0.6, 0.12], [s * 0.34, 0.5, 0.26]], 0.06, 0.03, 3, fine ? 6 : 4), [0, 0, 0], [0, 0, 0], [1, 1, 1], white)), []);
    // Vulto de capuz: só o contorno e dois olhos acesos.
    const hood = build([
      part(new THREE.ConeGeometry(0.34, 1.25, fine ? 10 : 6), [0, 0.42, 0], [0, 0, 0], [1, 1, 0.8], 0x16181f), part(ball(0.17), [0, 0.93, 0], [0, 0, 0], [1, 1.15, 1], 0x1a1c25), part(ball(0.12), [0, 0.93, 0.075], [0, 0, 0], [1, 1.1, 0.8], 0x020203),
    ], [-1, 1].map((s) => part(taper([[s * 0.14, 0.7, 0], [s * 0.3, 0.45, 0.08], [s * 0.2, 0.3, 0.26]], 0.06, 0.05, 3, 5), [0, 0, 0], [0, 0, 0], [1, 1, 1], 0x16181f)), [-1, 1].map((s) => part(ball(0.022, 6, 5), [s * 0.045, 0.95, 0.165], [0, 0, 0], [1, 1, 1], 0xffb347)));

    const spots: { x: number; y: number; z: number; face: number }[] = [], step = fine ? 0.66 : 1.05;
    for (let row = 0; row < ROWS; row++) {
      const d = 1.2 + row * DEEP + DEEP * 0.45, count = Math.floor(88 / step);
      for (let i = 0; i < count; i++) {
        const a = along((i + 0.5 + this.r(-0.2, 0.2)) / count, d);
        // Escadas entre as alas, buracos, e ninguém atrás da câmera.
        if (i % Math.round(9 / step * 0.95) === 0 || this.rand() < 0.2 || a.z > 9) continue;
        spots.push({ x: a.x, y: WALL - 0.3 + (row + 1) * RISE, z: a.z, face: a.face });
      }
    }
    const shares: [THREE.BufferGeometry, number, number][] = [[skeleton, 0.46, 0], [ghost, 0.8, 0.5], [hood, 1, 0]];
    const lots: (typeof spots)[] = [[], [], []];
    for (const p of spots) { const k = this.rand(); lots[shares.findIndex(([, upTo]) => k <= upTo)].push(p); }
    shares.forEach(([g, , shine], k) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: k === 1 ? THREE.DoubleSide : THREE.FrontSide });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.time = this.wind; sh.uniforms.joy = this.joy;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 kind; uniform float time, joy; varying float vLit, vTall;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vLit = kind.y; vTall = position.y;
            float ph = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].y * 1.7 + instanceMatrix[3].z * 0.53) * 6.283;
            // Torcida: pula e levanta os braços, cada um a seu tempo; antes disso só balança.
            float up = joy * smoothstep(0.0, 0.25, joy) * (0.6 + 0.4 * sin(ph * 3.0)), beat = abs(sin(time * (6.0 + sin(ph)) + ph));
            float lift = kind.x * up * (0.75 + 0.35 * sin(time * 9.0 + ph));
            float far = clamp((0.72 - transformed.y) * 2.2, 0.0, 1.0);
            transformed.y += lift * far * 1.5; transformed.x *= 1.0 + lift * far * 0.7; transformed.z *= 1.0 - lift * far * 0.6;
            transformed.x += sin(time * 0.9 + ph) * 0.05 * transformed.y;
            transformed.y += beat * up * 0.22 + ${k === 1 ? 'sin(time * 1.3 + ph) * 0.06' : '0.0'};`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit, vTall;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            totalEmissiveRadiance += diffuseColor.rgb * vLit * 3.0;
            ${shine ? `float rim = 1.0 - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.25, 0.95, 0.78) * (0.05 + rim * rim * 0.45) * smoothstep(-0.2, 0.9, vTall) * ${shine.toFixed(1)};` : ''}`);
      };
      m.customProgramCacheKey = () => `crowd${k}`;
      const lot = lots[k], mesh = new THREE.InstancedMesh(g, m, lot.length), o = this.dummy, c = new THREE.Color();
      lot.forEach((p, i) => {
        o.position.set(p.x, p.y + (k === 1 ? 0.12 : 0.02), p.z);
        o.rotation.set(0, p.face + this.r(-0.25, 0.25), 0);
        o.scale.setScalar(this.r(0.88, 1.15));
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        mesh.setColorAt(i, c.setScalar(this.r(0.35, 0.85)));
      });
      mesh.frustumCulled = false;
      this.root.add(mesh);
    });
  }

  /** Estandartes rasgados no muro, com brasões do jogo, e bandeirolas no alto. */
  private banners() {
    const map = canvasTexture(1024, 256, (c) => {
      const tones = [['#4a1524', '#c9a65a'], ['#123c3c', '#b9c9b0'], ['#33204f', '#d08a3c'], ['#1c2430', '#b8b8c8']];
      tones.forEach(([back, ink], i) => {
        c.save(); c.translate(i * 256, 0);
        c.fillStyle = back; c.fillRect(6, 0, 244, 256);
        c.strokeStyle = c.fillStyle = ink; c.lineWidth = 7; c.strokeRect(20, 14, 216, 210);
        c.translate(128, 116); c.lineWidth = 8;
        if (i === 0) { c.beginPath(); c.moveTo(0, 18); for (const s of [1, -1]) { const p = [[24, -4], [44, -34], [88, -18], [66, 0], [58, 26], [34, 14], [0, 40]]; if (s < 0) p.reverse().shift(); p.forEach(([x, y]) => c.lineTo(x * s, y)); } c.fill(); }
        if (i === 1) { c.beginPath(); c.ellipse(0, -18, 38, 48, 0, 0, 7); c.stroke(); for (let k = -2; k < 3; k++) { c.lineWidth = 3; c.beginPath(); c.moveTo(k * 13, -62); c.lineTo(k * 13, 26); c.moveTo(-36, -18 + k * 16); c.lineTo(36, -18 + k * 16); c.stroke(); } c.lineWidth = 11; c.beginPath(); c.moveTo(0, 30); c.lineTo(0, 84); c.stroke(); }
        if (i === 2) { c.beginPath(); c.ellipse(0, 6, 62, 48, 0, 0, 7); c.fill(); c.fillRect(-6, -62, 13, 24); c.fillStyle = back; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 12, -2); c.lineTo(s * 38, -4); c.lineTo(s * 26, -24); c.fill(); } c.beginPath(); c.moveTo(-40, 14); c.lineTo(-14, 22); c.lineTo(0, 14); c.lineTo(14, 22); c.lineTo(40, 14); c.lineTo(0, 44); c.fill(); }
        if (i === 3) { c.beginPath(); c.arc(0, -10, 44, 0, 7); c.fill(); c.fillRect(-24, 22, 48, 30); c.fillStyle = back; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 17, -8, 12, 0, 7); c.fill(); c.fillRect(s * 9 - 2, 34, 4, 20); } }
        c.restore();
      });
      // Desbotado e com a barra rasgada.
      for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(0,0,0,${this.rand() * 0.2})`; c.fillRect(this.rand() * 1024, this.rand() * 256, 1 + this.rand() * 26, 1 + this.rand() * 2); }
      c.globalCompositeOperation = 'destination-out';
      for (let x = 0; x < 1024; x += 10) { const h = 6 + this.rand() ** 3 * 70; c.beginPath(); c.moveTo(x - 9, 256); c.lineTo(x + this.r(-4, 4), 256 - h); c.lineTo(x + 9, 256); c.fill(); }
    });
    const n = this.q === 'high' ? 24 : 14, pos: number[] = [], uv: number[] = [], nor: number[] = [];
    for (let i = 0; i < n; i++) {
      const mid = 0.16 + (i + 0.5) / n * 0.68, w = 0.011, k = i % 4, bend = this.r(0.02, 0.09);
      for (let y = 0; y < 4; y++) {
        const at = (sx: number, v: number): [V3, number, number] => { const a = along(mid + sx * w, -0.05 - bend * Math.sin(v * 3)); return [[a.x, WALL + 0.02 - v * 1.05, a.z], (k + 0.5 + sx * 0.5) / 4, 1 - v]; };
        const q4 = [at(-1, y / 4), at(1, y / 4), at(1, (y + 1) / 4), at(-1, (y + 1) / 4)], f = along(mid, 0).face;
        for (const j of [0, 3, 1, 1, 3, 2]) { pos.push(...q4[j][0]); uv.push(q4[j][1], q4[j][2]); nor.push(Math.sin(f), 0, Math.cos(f)); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const cloth = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }));
    cloth.receiveShadow = true;
    this.root.add(cloth);

    const flag = new THREE.PlaneGeometry(1.5, 0.7, 6, 1).translate(0.75, 0, 0), p = flag.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - p.getX(i) / 1.6));
    const pole = new THREE.CylinderGeometry(0.03, 0.04, 2.6, 5).translate(0, -0.9, 0), m = new THREE.MeshStandardMaterial({ color: 0x7a2438, side: THREE.DoubleSide, roughness: 1 });
    m.onBeforeCompile = (sh) => { sh.uniforms.time = this.wind; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(position.x * 4.0 - time * 5.0 + instanceMatrix[3].x) * 0.16 * position.x;'); };
    const spots = [0.2, 0.3, 0.4, 0.46, 0.54, 0.6, 0.7, 0.8], flags = new THREE.InstancedMesh(flag, m, spots.length), poles = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ color: 0x101416, roughness: 0.7 }), spots.length);
    spots.forEach((s, i) => { const a = along(s, 1.2 + ROWS * DEEP), o = this.dummy; o.position.set(a.x, 12.2, a.z); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); flags.setMatrixAt(i, o.matrix); poles.setMatrixAt(i, o.matrix); });
    flags.frustumCulled = poles.frustumCulled = false;
    this.root.add(flags, poles);
  }

  /** Torres de ferro com fogo-fátuo no lugar dos refletores. */
  private lights() {
    const iron: THREE.BufferGeometry[] = [], fire: THREE.BufferGeometry[] = [], shafts: THREE.BufferGeometry[] = [];
    const tower = (x: number, z: number, h: number) => {
      const s = -Math.sign(x), lx = x + s * 1.1;
      iron.push(part(taper([[x, 0, z], [x - s * 0.3, h * 0.5, z], [x, h * 0.9, z], [lx, h, z + 0.5]], 0.17, 0.09, 14, 7)));
      for (let y = 1; y < h - 1.5; y += 1.2) iron.push(part(new THREE.TorusGeometry(0.24, 0.035, 5, 10), [x - s * 0.3 * Math.sin((y / h) * Math.PI), y, z], [Math.PI / 2, 0, 0]));
      for (let i = 0; i < 6; i++) {
        const cx = lx + ((i % 3) - 1) * 0.62, cy = h - 0.35 - Math.floor(i / 3) * 0.72;
        iron.push(part(new THREE.TorusGeometry(0.27, 0.045, 6, 14), [cx, cy, z + 0.75]), part(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4), [cx, cy + 0.4, z + 0.7]));
        fire.push(part(new THREE.SphereGeometry(0.17, 10, 8), [cx, cy, z + 0.75], [0, 0, 0], [1, 1.25, 1], GHOST));
      }
      // O facho desce até a quadra.
      const from = new THREE.Vector3(lx, h - 0.7, z + 0.8), dir = new THREE.Vector3(x * 0.12, 0, z * 0.35).sub(from), len = dir.length();
      const cone = new THREE.CylinderGeometry(0.7, 5, len, 24, 1, true).translate(0, -len / 2, 0);
      cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize())).translate(from.x, from.y, from.z);
      shafts.push(cone);
      const halo = glow('rgba(120,255,215,.75)', 5.5);
      halo.position.set(lx, h - 0.7, z + 0.9);
      this.root.add(halo);
      this.lamps.push({ glow: halo });
    };
    tower(-16.5, -25, 14.5); tower(16.5, -25, 14.5); tower(-20.5, -5, 13); tower(20.5, -5, 13);
    const flame = merged(fire, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), false);
    (flame.material as THREE.MeshBasicMaterial).color.setScalar(2.4);
    this.root.add(merged(iron, this.iron()), flame);
    for (const g of shafts) {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vUv; varying vec3 vN, vP; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vP = p.xyz; gl_Position = projectionMatrix * p; }',
        fragmentShader: 'varying vec2 vUv; varying vec3 vN, vP; void main(){ float e = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(vec3(0.30, 0.95, 0.78) * pow(e, 2.5) * pow(vUv.y, 2.2) * 0.10, 1.0); }',
      }));
      m.frustumCulled = false;
      this.root.add(m);
    }
    // Piras no muro: a luz quente que recorta os jogadores.
    const bowls: THREE.BufferGeometry[] = [], embers: THREE.BufferGeometry[] = [];
    for (const [x, z] of [[-10.6, -12.5], [10.6, -12.5], [-10.6, 0], [10.6, 0]]) {
      bowls.push(part(new THREE.CylinderGeometry(0.42, 0.16, 0.42, 12, 1), [x, 1.35, z]), part(new THREE.CylinderGeometry(0.08, 0.2, 1.2, 8), [x, 0.6, z]));
      for (let i = 0; i < 5; i++) embers.push(part(new THREE.ConeGeometry(0.13, this.r(0.4, 0.85), 6), [x + this.r(-0.16, 0.16), 1.75, z + this.r(-0.16, 0.16)], [this.r(-0.2, 0.2), 0, this.r(-0.2, 0.2)], [1, 1, 1], i % 2 ? 0xff9a3c : 0xffc766));
      const halo = glow('rgba(255,150,60,.8)', 2.6);
      halo.position.set(x, 1.85, z);
      this.root.add(halo);
      const lamp: (typeof this.lamps)[number] = { glow: halo };
      if (this.q === 'high') { lamp.light = new THREE.PointLight(0xff9a48, 26, 11, 1.9); lamp.light.position.set(x * 0.95, 2, z); this.root.add(lamp.light); }
      this.lamps.push(lamp);
    }
    const flames = merged(embers, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), false);
    (flames.material as THREE.MeshBasicMaterial).color.setScalar(3);
    this.root.add(merged(bowls, this.iron()), flames);
  }

  /** O juiz: um esqueleto de cartola numa cadeira alta demais. */
  private umpire() {
    const x = -8.3, wood: THREE.BufferGeometry[] = [], bone: THREE.BufferGeometry[] = [], hat: THREE.BufferGeometry[] = [];
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) wood.push(part(taper([[x + a * 0.55, 0, b * 0.5], [x + a * 0.42 + 0.04, 1.2, b * 0.36], [x + a * 0.33, 2.25, b * 0.32]], 0.06, 0.045, 6, 6)));
    for (let i = 0; i < 5; i++) wood.push(part(new THREE.BoxGeometry(0.05, 0.06, 0.95 - i * 0.07), [x + 0.52 - i * 0.04, 0.35 + i * 0.42, 0], [0.04 * (i % 2 ? 1 : -1), 0, 0]));
    wood.push(part(new THREE.BoxGeometry(0.8, 0.08, 0.8), [x, 2.27, 0]), part(new THREE.BoxGeometry(0.07, 1.15, 0.74), [x - 0.37, 2.85, 0], [0, 0, 0.1]));
    for (const s of [-1, 1]) wood.push(part(new THREE.BoxGeometry(0.7, 0.05, 0.08), [x, 2.68, s * 0.38]));
    const b = (pts: V3[], r: number) => bone.push(part(taper(pts, r, r * 0.8, 5, 6)));
    b([[x - 0.1, 2.35, 0], [x - 0.16, 2.7, 0], [x - 0.08, 3.12, 0]], 0.035);
    for (let i = 0; i < 5; i++) bone.push(part(new THREE.TorusGeometry(0.17 - i * 0.014, 0.018, 5, 16), [x - 0.11 - (i > 1 ? 0.03 : 0), 3 - i * 0.1, 0], [Math.PI / 2, 0, 0], [0.75, 1, 1]));
    for (const s of [-1, 1]) {
      b([[x - 0.1, 3.04, s * 0.19], [x + 0.02, 2.76, s * 0.33], [x + 0.28, 2.74, s * 0.34]], 0.024);
      b([[x - 0.08, 2.36, s * 0.1], [x + 0.42, 2.42, s * 0.14], [x + 0.46, 1.95, s * 0.13], [x + 0.58, 1.9, s * 0.13]], 0.03);
    }
    bone.push(part(new THREE.SphereGeometry(0.17, 18, 14), [x - 0.02, 3.32, 0], [0, 0, 0], [1.05, 1.08, 0.92]), part(new THREE.BoxGeometry(0.15, 0.11, 0.16), [x + 0.06, 3.17, 0], [0, 0, -0.1]));
    for (const s of [-1, 1]) hat.push(part(new THREE.SphereGeometry(0.048, 8, 8), [x + 0.125, 3.34, s * 0.065], [0, 0, 0], [0.5, 1.1, 1]));
    hat.push(part(new THREE.CylinderGeometry(0.27, 0.27, 0.025, 20), [x - 0.03, 3.45, 0], [0, 0, -0.12]), part(new THREE.CylinderGeometry(0.18, 0.15, 0.36, 18), [x - 0.01, 3.63, 0], [0, 0, -0.12]));
    this.root.add(
      merged(wood, surface({ color: 0x4a3322, rough: 0.9, tint: 'c *= 0.5 + fbm(p * 9.0);', photo: { name: 'wood', how: 'tri', size: 0.8, tint: 'c = ph * vec3(0.75, 0.62, 0.52) * (0.5 + fbm(p * 5.0));' } }, this.q)),
      merged(bone, surface({ color: 0xc9c3a4, rough: 0.7, bump: 'fbm(p * 40.0) * 0.004', tint: 'c *= 0.5 + fbm(p * 14.0) * 0.9;' }, this.q)), merged(hat, surface({ color: 0x0c0b10, rough: 0.9 }, this.q)));
  }

  /** Placar de madeira no fundo, que mostra o jogo de verdade. */
  private scoreboard() {
    const z = BACK - 1.4, y = 4.05, wood: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) wood.push(part(taper([[s * 2.7, 0.6, z - 0.1], [s * 2.85, 3, z - 0.1], [s * 2.6, 5.9, z - 0.1]], 0.16, 0.11, 8, 7)));
    wood.push(part(new THREE.BoxGeometry(5.6, 2.3, 0.18), [0, y, z], [0, 0, 0.015]));
    for (const s of [-1, 1]) wood.push(part(new THREE.BoxGeometry(5.95, 0.16, 0.3), [0, y + s * 1.15, z], [0, 0, 0.015 + s * 0.012]));
    this.root.add(merged(wood, surface({ color: 0x3a281b, rough: 0.9, tint: 'c *= 0.5 + fbm(p * 5.0);', photo: { name: 'wood', how: 'tri', size: 1.6, tint: 'c = ph * vec3(0.5, 0.42, 0.38) * (0.5 + fbm(p * 2.0));' } }, this.q)));
    let ctx!: CanvasRenderingContext2D;
    const map = canvasTexture(512, 208, (c) => { ctx = c; });
    this.board = { ctx, map, shown: '' };
    const face = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.05), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }));
    face.position.set(0, y, z + 0.11);
    face.rotation.z = 0.015;
    this.root.add(face);
  }
  override score(me: string, cpu: string) {
    const b = this.board, key = `${me}|${cpu}`;
    if (!b || b.shown === key) return;
    b.shown = key;
    const { ctx: c } = b;
    c.clearRect(0, 0, 512, 208);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowBlur = 22;
    for (const [text, x, color] of [[me, 134, '#b6ff6a'], [cpu, 378, '#ffd9a0']]) {
      c.fillStyle = c.shadowColor = color as string;
      c.font = "150px 'Mystery Quest', Georgia, serif";
      c.fillText(text as string, x as number, 112);
    }
    c.fillRect(252, 78, 8, 8); c.fillRect(252, 128, 8, 8);
    b.map.needsUpdate = true;
  }
}
