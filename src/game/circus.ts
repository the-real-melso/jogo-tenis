import * as THREE from 'three';
import { canvasTexture, glow, merged, part, surface, taper, type Quality, type V3 } from './art';
import { horseshoe, Place, type Paint } from './place';

const PAINT: Paint = {
  court: 'vec3(0.150, 0.016, 0.022)', alley: 'vec3(0.075, 0.012, 0.020)', out: 'vec3(0.070, 0.044, 0.022)', around: 'leaves', plain: 0x7a1c24, plainOut: 'vec3(0.080, 0.056, 0.034)',
  aroundTint: `float n = fbm(p * 0.7), k = fbm(p * 5.0); vec3 dust = vec3(0.150, 0.100, 0.056) * (0.55 + n * 0.7) * (0.75 + k * 0.5);
    float muddy = smoothstep(0.50, 0.64, fbm(p * 0.42 + 21.0)); c = mix(dust * (0.6 + min(dot(tone, vec3(0.33)), 1.4) * 0.45), ph * vec3(1.2, 0.8, 0.5), smoothstep(0.56, 0.70, fbm(p * 0.9 + 7.0)) * 0.8);
    c *= 1.0 - muddy * 0.4; r = mix(1.0, 0.5, muddy);`,
};
const RED = 0x6e1420, CREAM = 0xb9a27a, GOLD = 0x9a6c24, TEAL = 0x1f5054, INK = 0x0c0a10;
const HALF = 11.2, BACK = -20.4, WALL = 2.7;
/** Quanto a lona do muro desce no pedaço `s` do caminho: dois trechos caíram e mostram o parque lá fora. */
const drop = (s: number) => [[0.60, 0.035], [0.335, 0.025]].reduce((v, [at, w]) => Math.max(v, Math.exp(-(((s - at) / w) ** 4))), 0) * 0.62;
const along = horseshoe(HALF, BACK, 5, 13);

/** Circo abandonado: lona rasgada, roda-gigante, carrossel e bonecos de mola que saltam da caixa a cada ponto. */
export class Circus extends Place {
  private joy = { value: 0 };
  private wheel = new THREE.Group();
  private cabins!: THREE.InstancedMesh;
  private ride = new THREE.Group();
  private jacks: { x: number; z: number; face: number; size: number; phase: number }[] = [];
  private heads!: THREE.InstancedMesh;
  private springs!: THREE.InstancedMesh;
  private eyes!: THREE.InstancedMesh;
  private eyeSpots: { p: V3; phase: number }[] = [];
  private spin = 0;

  constructor(q: Quality) {
    super(q);
    this.floor(PAINT);
    this.net();
    this.canvas();
    this.masts();
    this.bulbs();
    this.ferris();
    this.carousel();
    this.coaster();
    this.wagons();
    this.props();
    this.boxes();
    this.scoreboard(BACK - 0.7, 3.5);
    this.air('vec3(0.060, 0.040, 0.105)', 'vec3(0.26, 0.13, 0.22)');
  }
  override cheer(forMe: boolean) { this.joy.value = forMe ? 1 : 0.6; }

  override update(dt: number, ball: { x: number; z: number }) {
    super.update(dt, ball);
    const { t, dummy: o } = this, joy = (this.joy.value = Math.max(0, this.joy.value - dt * 0.4));
    // Os brinquedos giram sozinhos, e correm quando o ponto acaba.
    this.spin += dt * (0.05 + joy * 0.35);
    this.wheel.rotation.z = this.spin;
    this.ride.rotation.y = -this.spin * 2.4;
    o.scale.setScalar(1);
    for (let i = 0; i < CABINS; i++) {
      const a = (i / CABINS) * Math.PI * 2 + this.spin;
      o.position.set(WHEEL.x + Math.cos(a) * WHEEL.r, WHEEL.y + Math.sin(a) * WHEEL.r, WHEEL.z);
      o.rotation.set(0, 0, Math.sin(t * 0.8 + i * 1.9) * 0.14 + (i === 4 ? 0.9 : 0));
      o.updateMatrix();
      this.cabins.setMatrixAt(i, o.matrix);
    }
    this.cabins.instanceMatrix.needsUpdate = true;
    this.jacks.forEach((j, i) => {
      // Salto com mola: passa do ponto e balança até parar; depois volta para a caixa.
      const k = joy > 0 ? Math.min(1, (1 - joy) * 5 + 0.15) : 0, up = joy > 0 ? Math.min(1, joy * 3) * (1 - Math.cos(k * 9 + j.phase * 0.2) * Math.exp(-k * 3.2)) : 0;
      const h = (0.12 + up * 1.15) * j.size, sway = Math.sin(t * 7 + j.phase) * 0.22 * up;
      o.position.set(j.x, 0.72 * j.size, j.z);
      o.rotation.set(0, j.face, 0);
      o.rotateZ(sway);
      o.scale.set(j.size, h, j.size);
      o.updateMatrix();
      this.springs.setMatrixAt(i, o.matrix);
      o.translateY(h);
      o.rotateZ(sway);
      o.scale.setScalar(j.size);
      o.updateMatrix();
      this.heads.setMatrixAt(i, o.matrix);
    });
    this.springs.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = true;
    this.eyeSpots.forEach((e, i) => {
      const blink = (t + e.phase) % 4.7 < 0.14 ? 0.08 : 1;
      for (const s of [0, 1]) {
        o.position.set(e.p[0], e.p[1] + Math.sin(t + e.phase) * 0.04, e.p[2] + (s ? 0.11 : -0.11));
        o.rotation.set(0, e.p[0] < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
        o.scale.set(0.065, 0.085 * blink, 0.03);
        o.updateMatrix();
        this.eyes.setMatrixAt(i * 2 + s, o.matrix);
      }
    });
    this.eyes.instanceMatrix.needsUpdate = true;
  }

  /** Madeira ou metal pintado à mão, descascando; a cor vem de cada peça. */
  private painted() {
    const peel = 'float a = fbm(p * 5.0), b = fbm(p * 22.0); c = mix(c, vec3(0.060, 0.042, 0.030), smoothstep(0.54, 0.66, a)); c *= 0.5 + b * 0.85;';
    return surface({ color: 0xffffff, vertexColors: true, rough: 0.75, bump: 'fbm(p * 16.0) * 0.010', tint: peel, photo: { name: 'wood', how: 'tri', size: 1.2, strength: 0.9, tint: `vec3 wood = ph * 0.4; c *= 0.45 + min(dot(tone, vec3(0.33)), 1.6) * 0.5; float a = fbm(p * 5.0); c = mix(c, wood, smoothstep(0.53, 0.60, a)); c *= 0.6 + fbm(p * 14.0) * 0.7;` } }, this.q);
  }

  /** Lona listrada, suja e furada. Uma folha serve para o muro e para os restos do teto. */
  private canvas() {
    const map = canvasTexture(1024, 512, (c) => {
      for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#7f7058' : '#5c1620'; c.fillRect(i * 128, 0, 129, 512); }
      for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${this.rand() < 0.7 ? '12,8,12' : '150,125,90'},${this.rand() * 0.13})`; const w = 2 + this.rand() * 14; c.fillRect(this.rand() * 1024, this.rand() * 512, w, 10 + this.rand() * 130); }
      const g = c.createLinearGradient(0, 512, 0, 250);
      g.addColorStop(0, 'rgba(16,10,8,.85)'); g.addColorStop(1, 'rgba(16,10,8,0)');
      c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
      // Remendos costurados
      for (const [x, y, w, h, tone] of [[170, 150, 80, 64, '#3d4a48'], [610, 260, 96, 70, '#6a5030'], [880, 110, 60, 76, '#43203c']] as const) {
        c.fillStyle = tone; c.fillRect(x, y, w, h); c.strokeStyle = '#c0ad84'; c.lineWidth = 2.5; c.setLineDash([9, 7]); c.strokeRect(x + 5, y + 5, w - 10, h - 10);
      }
      c.globalCompositeOperation = 'destination-out';
      for (const [x, y, s] of [[330, 190, 1], [735, 120, 0.7], [960, 330, 0.9], [90, 330, 0.6]]) { c.beginPath(); c.moveTo(x, y); for (const [a, b] of [[14, 46], [34, 60], [20, 92], [26, 140], [4, 104], [-12, 118], [-8, 66], [-24, 40]]) c.lineTo(x + a * s, y + b * s); c.fill(); }
    });
    map.wrapS = THREE.RepeatWrapping;
    const cloth = (m: THREE.Texture) => new THREE.MeshStandardMaterial({ map: m, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 });
    const n = this.q === 'high' ? 260 : 130, rows = 5, wall = new THREE.PlaneGeometry(1, 1, n, rows), p = wall.attributes.position, uv = wall.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const s = uv.getX(i), v = uv.getY(i), sag = Math.abs(Math.sin(s * Math.PI * POSTS)), fold = Math.sin(s * 420) * 0.07 + Math.sin(s * 173) * 0.05;
      const top = WALL * (1 - drop(s)) - (1 - sag ** 0.6) * -0.12 - sag * 0.22, a = along(s, fold * (1.2 - v * 0.6) + (1 - v) * 0.08);
      p.setXYZ(i, a.x, top * v, a.z);
      uv.setXY(i, s * 8, v * 0.98);
    }
    wall.computeVertexNormals();
    const mesh = new THREE.Mesh(wall, cloth(map));
    mesh.receiveShadow = true;
    this.root.add(mesh);

    // Restos do teto: folhas que sobem do muro até o cabo e acabam em tiras.
    const torn = canvasTexture(1024, 512, (c) => {
      c.drawImage(map.image as HTMLCanvasElement, 0, 0);
      c.globalCompositeOperation = 'destination-out';
      for (let x = 0; x < 1024; x += 64) { const h = 16 + this.rand() ** 3 * 210, w = this.r(20, 40); c.beginPath(); c.moveTo(x - w, 0); c.lineTo(x - w * 0.3, h * 0.6); c.lineTo(x + this.r(-8, 8), h); c.lineTo(x + w * 0.4, h * 0.45); c.lineTo(x + w, 0); c.fill(); }
    });
    torn.wrapS = THREE.RepeatWrapping;
    const sheets: THREE.BufferGeometry[] = [];
    for (const [s, z0, z1, reach] of [[-1, -19, -13.6, 1], [-1, -13.2, -8.4, 0.62], [-1, -8, -2.4, 0.9], [-1, -2, 3.5, 0.5], [1, -19, -14.2, 0.7], [1, -13.6, -8, 1], [1, -7.4, -3, 0.45], [1, -2.6, 3.5, 0.85]]) {
      const g = new THREE.PlaneGeometry(1, 1, 14, 10), q = g.attributes.position, w = g.attributes.uv;
      for (let i = 0; i < q.count; i++) {
        const u = w.getX(i), v = w.getY(i), k = v * reach, belly = Math.sin(k * Math.PI) * -0.9 - Math.sin(u * Math.PI) * 0.35 * k;
        q.setXYZ(i, s * (HALF - k * 2.3), WALL - 0.1 + k * 7 + belly + Math.sin(u * 19) * 0.06, z0 + (z1 - z0) * (u + (0.5 - u) * v * (1 - reach) * 0.7));
        w.setXY(i, (z0 + u * (z1 - z0)) / 5, v * 0.98);
      }
      g.computeVertexNormals();
      sheets.push(g.toNonIndexed());
    }
    const roof = merged(sheets, cloth(torn), false);
    (roof.material as THREE.Material).onBeforeCompile = (sh) => { sh.uniforms.time = this.wind; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat k = max(0.0, position.y - 3.0) * 0.05; transformed.x += sin(time * 1.1 + position.z * 0.9) * k; transformed.y += sin(time * 1.7 + position.z * 1.7) * k * 0.6;'); };
    this.root.add(roof);
    const land = new THREE.Mesh(new THREE.PlaneGeometry(260, 200).rotateX(-Math.PI / 2).translate(0, -0.06, -50), new THREE.MeshStandardMaterial({ color: 0x2a1f1c, roughness: 1 }));
    this.root.add(land);
  }

  /** Estacas do muro, quatro mastros altos e os cabos entre eles. */
  private masts() {
    const parts: THREE.BufferGeometry[] = [], rope: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= POSTS; i++) {
      const s = i / POSTS, a = along(s, 0.06), h = WALL + 0.28;
      parts.push(part(new THREE.CylinderGeometry(0.055, 0.075, h, 7), [a.x, h / 2, a.z], [this.r(-0.04, 0.04), 0, this.r(-0.04, 0.04)], [1, 1, 1], i % 2 ? RED : CREAM), part(new THREE.SphereGeometry(0.12, 8, 6), [a.x, h + 0.06, a.z], [0, 0, 0], [1, 1, 1], GOLD));
      const out = along(s, 2.2);
      if (i % 2) rope.push(part(taper([[a.x, h, a.z], [(a.x + out.x) / 2, h * 0.46, (a.z + out.z) / 2], [out.x, 0, out.z]], 0.018, 0.018, 4, 4)));
    }
    for (const [x, z] of MASTS) {
      for (let i = 0; i < 9; i++) parts.push(part(new THREE.CylinderGeometry(0.15 - i * 0.008, 0.158 - i * 0.008, 1.27, 9), [x + Math.sin(i * 0.5) * 0.05, 0.63 + i * 1.26, z], [0, i, 0], [1, 1, 1], i % 2 ? CREAM : RED));
      parts.push(part(new THREE.SphereGeometry(0.3, 12, 10), [x, 11.6, z], [0, 0, 0], [1, 1, 1], GOLD), part(new THREE.ConeGeometry(0.1, 0.9, 6), [x, 12.2, z], [0, 0, 0], [1, 1, 1], GOLD));
      parts.push(part(new THREE.ConeGeometry(0.34, 1.5, 3), [x + 0.75, 12.35, z], [0, 0, -Math.PI / 2], [1, 1, 0.08], x * z > 0 ? TEAL : RED));
    }
    for (const s of [-1, 1]) rope.push(part(taper([[s * 9.7, 10.4, -17.4], [s * 8.9, 9.6, -8], [s * 9.7, 10.4, 1.5]], 0.03, 0.03, 12, 4)));
    this.root.add(merged(parts, this.painted()), merged(rope, new THREE.MeshStandardMaterial({ color: 0x17120f, roughness: 1 }), false));
  }

  /** Varais de lâmpadas: algumas queimadas, e uma onda de luz que corre quando o ponto acaba. */
  private bulbs() {
    const spots: V3[] = [], wires: THREE.BufferGeometry[] = [];
    const line = (a: V3, b: V3, sag: number, gap: number) => {
      const at = (k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (b[2] - a[2]) * k];
      const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / gap);
      wires.push(part(taper([0, 0.17, 0.33, 0.5, 0.67, 0.83, 1].map(at), 0.014, 0.014, 18, 3)));
      for (let i = 1; i < n; i++) { const p = at(i / n); spots.push([p[0], p[1] - 0.1, p[2]]); }
    };
    line([-9.7, 11, -17.4], [9.7, 11, -17.4], 2.6, 0.8);
    for (const s of [-1, 1]) { line([s * 9.7, 11, -17.4], [s * 9.7, 11, 1.5], 2.2, 0.8); line([s * 9.7, 11, -17.4], [s * 4, 13.5, -40], 1.5, 1.1); }
    const g = new THREE.SphereGeometry(0.085, 8, 6), m = this.lit('vec3(5.0, 2.7, 1.0)');
    const mesh = new THREE.InstancedMesh(g, m, spots.length), c = new THREE.Color();
    spots.forEach((p, i) => { this.dummy.position.set(...p); this.dummy.rotation.set(0, 0, 0); this.dummy.scale.set(1, 1.25, 1); this.dummy.updateMatrix(); mesh.setMatrixAt(i, this.dummy.matrix); mesh.setColorAt(i, c.setScalar(this.rand() < 0.2 ? 0.02 : 1)); });
    mesh.frustumCulled = false;
    this.root.add(mesh, merged(wires, new THREE.MeshBasicMaterial({ color: 0x0c090c }), false));
    for (const [x, z] of MASTS) {
      const halo = glow('rgba(255,170,85,.8)', 2.8), lamp: (typeof this.lamps)[number] = { glow: halo };
      halo.position.set(x * 0.965, 3.1, z);
      this.root.add(halo);
      if (this.q === 'high') { lamp.light = new THREE.PointLight(0xffa860, 26, 13, 1.8); lamp.light.position.set(x * 0.92, 3, z); this.root.add(lamp.light); }
      this.lamps.push(lamp);
    }
    // Lampião em cada mastro
    this.root.add(merged(MASTS.map(([x, z]) => part(new THREE.SphereGeometry(0.17, 10, 8), [x * 0.965, 3.1, z], [0, 0, 0], [1, 1.2, 1])), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.4, 2.4, 0.9), fog: false }), false));
  }
  /** Lâmpada que pisca: a cor de cada uma multiplica o brilho; zero está queimada. */
  private lit(color: string) {
    const m = new THREE.MeshBasicMaterial({ fog: false });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.time = this.wind; sh.uniforms.joy = this.joy;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vId;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvId = float(gl_InstanceID);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vId; uniform float time, joy;')
        .replace('#include <color_fragment>', `#include <color_fragment>\nfloat wave = 0.5 + 0.5 * sin(vId * 1.05 - time * 14.0), bad = step(0.93, fract(vId * 0.618)) * step(0.4, fract(sin(floor(time * 9.0) + vId) * 43.7));
          diffuseColor.rgb *= ${color} * mix(0.62, 0.25 + 1.5 * wave, smoothstep(0.0, 0.2, joy)) * (1.0 - bad * 0.85);`);
    };
    m.customProgramCacheKey = () => `lit${color}`;
    return m;
  }

  private ferris() {
    const { x, y, z, r } = WHEEL, iron: THREE.BufferGeometry[] = [], stand: THREE.BufferGeometry[] = [], round = this.q === 'high' ? 72 : 40;
    for (const d of [-0.7, 0.7]) {
      iron.push(part(new THREE.TorusGeometry(r, 0.09, 5, round), [0, 0, d]), part(new THREE.TorusGeometry(r * 0.72, 0.06, 4, round), [0, 0, d]));
      for (let i = 0; i < CABINS; i++) { const a = (i / CABINS) * Math.PI * 2; iron.push(part(new THREE.CylinderGeometry(0.045, 0.045, r, 4), [Math.cos(a) * r / 2, Math.sin(a) * r / 2, d], [0, 0, a - Math.PI / 2])); const b = a + Math.PI / CABINS; iron.push(part(new THREE.CylinderGeometry(0.035, 0.035, r * 0.42, 4), [Math.cos(b) * r * 0.86, Math.sin(b) * r * 0.86, d], [0, 0, a + (i % 2 ? 0.7 : -0.7)])); }
      for (const s of [-1, 1]) stand.push(part(taper([[x + s * 5, -0.5, z + d * 2.4], [x, y, z + d * 1.4]], 0.26, 0.16, 3, 6)));
    }
    iron.push(part(new THREE.CylinderGeometry(0.5, 0.5, 2.4, 12), [0, 0, 0], [Math.PI / 2, 0, 0]));
    const rust = this.iron();
    this.wheel.position.set(x, y, z);
    this.wheel.add(merged(iron, rust, false));
    const n = 48, lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 6, 5), this.lit('vec3(4.6, 1.5, 1.9)'), n), c = new THREE.Color(), o = this.dummy;
    o.rotation.set(0, 0, 0); o.scale.setScalar(1);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.85); o.updateMatrix(); lamps.setMatrixAt(i, o.matrix); lamps.setColorAt(i, c.setScalar(this.rand() < 0.35 ? 0.03 : 1)); }
    lamps.frustumCulled = false;
    this.wheel.add(lamps);
    const cabin = merged([
      part(new THREE.CylinderGeometry(0.75, 0.5, 0.85, 8), [0, -1.5, 0], [0, 0, 0], [1, 1, 1], 0xffffff), part(new THREE.ConeGeometry(0.95, 0.6, 8), [0, -0.1, 0], [0, 0, 0], [1, 1, 1], CREAM),
      ...[0, 1, 2, 3].map((i) => part(new THREE.CylinderGeometry(0.03, 0.03, 1, 4), [Math.cos(i * 1.57 + 0.78) * 0.62, -0.72, Math.sin(i * 1.57 + 0.78) * 0.62], [0, 0, 0], [1, 1, 1], INK)),
    ], new THREE.MeshBasicMaterial(), false).geometry;
    this.cabins = new THREE.InstancedMesh(cabin, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), CABINS);
    for (let i = 0; i < CABINS; i++) this.cabins.setColorAt(i, c.set([RED, GOLD, TEAL, 0x4a2a5c][i % 4]));
    this.cabins.frustumCulled = false;
    this.root.add(this.wheel, this.cabins, merged(stand, rust, false));
  }

  /** Carrossel com cavalos de osso, atrás da parte da lona que caiu. */
  private carousel() {
    const at: V3 = [8.6, 0, -29.5], still: THREE.BufferGeometry[] = [], turn: THREE.BufferGeometry[] = [], R = 4.6;
    still.push(part(new THREE.CylinderGeometry(R + 0.4, R + 0.6, 1, 28), [0, 0.5, 0], [0, 0, 0], [1, 1, 1], RED), part(new THREE.CylinderGeometry(R + 0.45, R + 0.45, 0.12, 28), [0, 1.02, 0], [0, 0, 0], [1, 1, 1], GOLD));
    turn.push(part(new THREE.CylinderGeometry(0.9, 1.1, 3.8, 10), [0, 2.9, 0], [0, 0, 0], [1, 1, 1], TEAL));
    // Copa em gomos vermelhos e creme, com barra recortada.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      turn.push(part(new THREE.ConeGeometry(R + 0.55, 1.9, 2, 1, true, 0, Math.PI / 8), [0, 5.8, 0], [0, a, 0], [1, 1, 1], i % 2 ? CREAM : RED));
      turn.push(part(new THREE.CircleGeometry(0.88, 10, Math.PI, Math.PI), [Math.sin(a + Math.PI / 16) * (R + 0.5), 4.9, Math.cos(a + Math.PI / 16) * (R + 0.5)], [0, a + Math.PI / 16, 0], [1, 0.75, 1], i % 2 ? GOLD : TEAL));
    }
    turn.push(part(new THREE.SphereGeometry(0.4, 12, 10), [0, 6.95, 0], [0, 0, 0], [1, 1, 1], GOLD));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, y = 2.35 + Math.sin(i * 2.4) * 0.38, bone: THREE.BufferGeometry[] = [], w = 0xb8ad92;
      const limb = (p: V3[], r: number, tone = w) => bone.push(part(taper(p, r, r * 0.6, 5, 5), [0, 0, 0], [0, 0, 0], [1, 1, 1], tone));
      limb([[-0.75, 0.1, 0], [-0.2, 0.16, 0], [0.55, 0.12, 0]], 0.09);
      limb([[0.5, 0.12, 0], [0.82, 0.5, 0], [0.92, 0.85, 0]], 0.12);
      bone.push(part(new THREE.ConeGeometry(0.17, 0.62, 7), [1.13, 0.76, 0], [0, 0, -2.2], [1, 1, 0.7], w), part(new THREE.SphereGeometry(0.045, 6, 5), [1.06, 0.88, 0.1], [0, 0, 0], [1, 1, 1], INK));
      for (let k = 0; k < 5; k++) bone.push(part(new THREE.TorusGeometry(0.24 - Math.abs(k - 1.5) * 0.025, 0.028, 4, 9), [0.42 - k * 0.2, -0.05, 0], [0, Math.PI / 2, 0], [0.8, 1.15, 1], w));
      for (const s of [-1, 1]) { limb([[0.5, 0, s * 0.12], [0.82, -0.25, s * 0.14], [0.6, -0.58, s * 0.14]], 0.05); limb([[-0.7, 0.02, s * 0.12], [-0.6, -0.34, s * 0.14], [-1.05, -0.62, s * 0.14]], 0.055); }
      limb([[-0.78, 0.12, 0], [-1.1, 0.2, 0], [-1.25, -0.35, 0]], 0.07, RED);
      bone.push(part(new THREE.SphereGeometry(0.24, 8, 6), [-0.1, 0.26, 0], [0, 0, 0], [1.2, 0.45, 1], i % 2 ? RED : TEAL), part(new THREE.CylinderGeometry(0.035, 0.035, 3.9, 5), [-0.1, 3 - y, 0], [0, 0, 0], [1, 1, 1], GOLD));
      const m = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, y, 3.6));
      for (const g of bone) turn.push(g.applyMatrix4(m));
    }
    const paint = this.painted();
    paint.side = THREE.DoubleSide;
    this.ride.add(merged(turn, paint, false));
    this.ride.position.set(...at);
    const base = merged(still, paint, false), halo = glow('rgba(255,150,90,.55)', 11);
    base.position.set(...at);
    halo.position.set(at[0], 4, at[2] + 2);
    this.root.add(base, this.ride, halo);
    this.lamps.push({ glow: halo });
  }

  /** Montanha-russa quebrada e tendas, só contorno contra o céu. */
  private coaster() {
    const dark: THREE.BufferGeometry[] = [], path: V3[] = [[2, 3, -66], [8, 7, -64], [15, 14.5, -62], [21, 8, -62], [26, 5, -62], [32, 11, -62], [37, 17.5, -63], [42, 9, -64], [50, 4, -66]];
    for (const d of [-0.5, 0.5]) dark.push(part(taper(path.map(([x, y, z]) => [x, y, z + d]), 0.16, 0.16, 90, 4)));
    const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)));
    for (let i = 0; i <= 34; i++) { const p = curve.getPointAt(i / 34); if (i === 22 || i === 23) continue; dark.push(part(new THREE.CylinderGeometry(0.09, 0.13, p.y, 4), [p.x, p.y / 2, p.z])); if (i % 2) dark.push(part(new THREE.CylinderGeometry(0.06, 0.06, 5, 3), [p.x, p.y * 0.5, p.z], [0, 0, i % 4 === 1 ? 0.6 : -0.6])); }
    for (const [x, z, r, h] of [[-36, -52, 7, 8], [-1, -58, 6, 7.5], [-52, -34, 8, 9], [47, -38, 7, 8], [-27, -62, 8, 11], [24, -46, 5, 6]]) {
      dark.push(part(new THREE.CylinderGeometry(r, r, h * 0.4, 12), [x, h * 0.2, z]), part(new THREE.LatheGeometry([[r * 1.08, 0], [r * 0.5, h * 0.28], [r * 0.12, h * 0.55], [0, h * 0.72]].map(([a, b]) => new THREE.Vector2(a, b)), 14), [x, h * 0.4, z], [0, 0, 0.03]), part(new THREE.ConeGeometry(0.4, 1.7, 3), [x + 0.8, h * 1.16, z], [0, 0, -Math.PI / 2], [1, 1, 0.1]), part(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 4), [x, h * 1.12, z]));
    }
    for (const [x, z, w, h] of [[-95, -92, 55, 13], [-40, -104, 50, 9], [18, -108, 55, 10], [80, -96, 60, 15], [-88, -50, 30, 9], [92, -52, 32, 10]]) dark.push(part(new THREE.SphereGeometry(1, 20, 10), [x, -1, z], [0, 0, 0], [w, h, 12]));
    this.root.add(merged(dark, new THREE.MeshStandardMaterial({ color: 0x1c1320, roughness: 1, side: THREE.DoubleSide }), false));
  }

  /** Jaulas de rodas; lá dentro, só olhos. */
  private wagons() {
    const parts: THREE.BufferGeometry[] = [], bars: THREE.BufferGeometry[] = [];
    for (const [x, z, tone] of [[-10.1, -9.4, TEAL], [10.1, -5.6, 0x4a2350]]) {
      const s = -Math.sign(x), add = (g: THREE.BufferGeometry, p: V3, c: number, turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1]) => parts.push(part(g, [x + p[0], p[1], z + p[2]], turn, size, c));
      add(new THREE.BoxGeometry(1.5, 0.22, 3.6), [0, 0.72, 0], RED); add(new THREE.BoxGeometry(1.4, 1.6, 0.1), [0, 1.6, 1.72], tone); add(new THREE.BoxGeometry(1.4, 1.6, 0.1), [0, 1.6, -1.72], tone);
      add(new THREE.BoxGeometry(0.1, 1.6, 3.4), [-s * 0.66, 1.6, 0], INK); add(new THREE.BoxGeometry(1.36, 0.05, 3.4), [0, 0.86, 0], INK);
      add(new THREE.CylinderGeometry(0.95, 0.95, 3.75, 14, 1, false, 0, Math.PI), [0, 2.36, 0], RED, [Math.PI / 2, 0, Math.PI / 2 * 0], [0.85, 1, 0.42]);
      add(new THREE.BoxGeometry(1.66, 0.12, 3.8), [0, 2.4, 0], GOLD);
      // Recortes dourados na testeira
      for (let i = 0; i < 7; i++) add(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 12), [s * 0.8, 2.34, -1.56 + i * 0.52], GOLD, [0, 0, Math.PI / 2]);
      for (const d of [-1.15, 1.15]) {
        add(new THREE.TorusGeometry(0.44, 0.07, 6, 18), [s * 0.82, 0.48, d], GOLD, [0, Math.PI / 2, 0]);
        for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.05, 0.86, 0.08), [s * 0.82, 0.48, d], i % 2 ? CREAM : RED, [(i / 5) * Math.PI, 0, 0]);
      }
      for (let i = 0; i < 12; i++) bars.push(part(new THREE.CylinderGeometry(0.028, 0.028, 1.5, 6), [x + s * 0.66, 1.6, z - 1.54 + i * 0.28], [0, 0, i === 5 ? 0.16 : 0]));
      for (const [d, y] of [[-0.85, 1.35], [0.35, 1.7], [1.15, 1.2]]) this.eyeSpots.push({ p: [x + s * 0.3, y, z + d], phase: this.r(0, 9) });
    }
    this.eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.3, 0.25), fog: false }), this.eyeSpots.length * 2);
    this.eyes.frustumCulled = false;
    this.root.add(merged(parts, this.painted()), merged(bars, this.iron()), this.eyes);
  }

  /** Bilheteria, canhão, pedestais, bolas, argolas e balões murchando. */
  private props() {
    const parts: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, p: V3, c: number, turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1]) => parts.push(part(g, p, turn, size, c));
    // Bilheteria
    const [bx, bz] = [-8.7, -16.6];
    add(new THREE.BoxGeometry(1.5, 1.1, 1.2), [bx, 0.55, bz], RED); for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.14, 1.2, 1.2), [bx + s * 0.68, 1.7, bz], CREAM);
    add(new THREE.BoxGeometry(1.3, 1.2, 0.08), [bx, 1.7, bz - 0.55], INK); add(new THREE.BoxGeometry(1.7, 0.08, 0.5), [bx, 1.12, bz + 0.6], GOLD); add(new THREE.ConeGeometry(1.35, 1.1, 4), [bx, 2.85, bz], RED, [0, Math.PI / 4, 0.05]); add(new THREE.SphereGeometry(0.13, 8, 6), [bx + 0.03, 3.45, bz], GOLD);
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.15, 0.95, 0.04), [bx - 0.6 + i * 0.3, 0.56, bz + 0.61], i % 2 ? CREAM : TEAL);
    // Canhão do homem-bala
    const [cx, cz] = [8.9, -14.6];
    add(new THREE.LatheGeometry([[0, 0], [0.42, 0.05], [0.5, 0.35], [0.42, 1], [0.36, 2.3], [0.47, 2.36], [0.47, 2.6], [0.33, 2.6], [0.3, 1.9]].map(([a, b]) => new THREE.Vector2(a, b)), 18), [cx + 0.5, 0.75, cz], TEAL, [0.2, 0, 0.95]);
    for (const y of [0.5, 1.4]) add(new THREE.TorusGeometry(0.45, 0.05, 6, 18), [cx + 0.5 - Math.sin(0.95) * y, 0.75 + Math.cos(0.95) * y, cz + 0.1 + y * 0.1], GOLD, [Math.PI / 2 + 0.2, 0.95, 0]);
    for (const d of [-0.5, 0.62]) { add(new THREE.TorusGeometry(0.55, 0.09, 6, 20), [cx + 0.2, 0.62, cz + d], RED); for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.08, 1.05, 0.06), [cx + 0.2, 0.62, cz + d], GOLD, [0, 0, i * Math.PI / 4]); }
    // Pedestais com estrelas e bolas
    for (const [x, z, k] of [[-9.3, -2.6, 1], [9.2, 0.6, 0.9], [-7.6, -18.3, 0.75]]) {
      add(new THREE.CylinderGeometry(0.55 * k, 0.75 * k, 0.6 * k, 16), [x, 0.3 * k, z], RED); add(new THREE.CylinderGeometry(0.6 * k, 0.6 * k, 0.07, 16), [x, 0.62 * k, z], GOLD);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; add(new THREE.ConeGeometry(0.12 * k, 0.4 * k, 3), [x + Math.sin(a) * 0.68 * k, 0.3 * k, z + Math.cos(a) * 0.68 * k], i % 2 ? CREAM : GOLD, [0.32 * Math.cos(a), a, 0], [1, 1, 0.3]); }
    }
    for (const [x, z, r] of [[-9.3, -2.6, 0.5], [8.1, -17.6, 0.42], [-8.9, 4.4, 0.4]]) {
      const g = new THREE.SphereGeometry(r, 20, 12).toNonIndexed(), y = x === -9.3 ? 0.65 + r : r;
      const ball = part(g, [0, 0, 0]), pos = ball.attributes.position, col = ball.attributes.color, c = new THREE.Color();
      for (let i = 0; i < pos.count; i += 3) { const a = Math.atan2(pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2), pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)); c.set(Math.abs(pos.getY(i)) > r * 0.86 ? GOLD : Math.floor((a / Math.PI + 1) * 4) % 2 ? CREAM : TEAL); for (const k of [0, 1, 2]) c.toArray(col.array, (i + k) * 3); }
      parts.push(ball.applyMatrix4(new THREE.Matrix4().makeRotationZ(x * 0.13)).applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z)));
    }
    add(new THREE.TorusGeometry(0.75, 0.05, 6, 26), [9.9, 0.76, -10.2], GOLD, [0, 1.25, 0]); add(new THREE.TorusGeometry(0.75, 0.05, 6, 26), [8.9, 0.06, 3.4], RED, [Math.PI / 2, 0, 0]);
    this.root.add(merged(parts, this.painted()));

    // Balões presos: balançam com o vento; de perto, borracha com brilho.
    const balloon = merged([part(new THREE.SphereGeometry(0.3, 14, 12), [0, 0, 0], [0, 0, 0], [1, 1.2, 1]), part(new THREE.ConeGeometry(0.06, 0.1, 6), [0, -0.39, 0]), part(new THREE.CylinderGeometry(0.008, 0.008, 2.2, 3), [0, -1.5, 0], [0, 0, 0], [1, 1, 1], 0x222222)], new THREE.MeshBasicMaterial(), false).geometry;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28 }), spots = [[-9.3, -7.4, 5], [9.4, -3.6, 5], [bx + 0.7, bz + 0.3, 4]].flatMap(([x, z, n]) => Array.from({ length: n }, () => [x + this.r(-0.55, 0.55), 3.4 + this.r(-0.6, 0.6), z + this.r(-0.55, 0.55)]));
    m.onBeforeCompile = (sh) => { sh.uniforms.time = this.wind; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat k = clamp((position.y + 2.6) / 2.6, 0.0, 1.2); transformed.x += sin(time * 0.9 + instanceMatrix[3].x * 5.0) * 0.22 * k * k; transformed.z += cos(time * 0.7 + instanceMatrix[3].z * 5.0) * 0.16 * k * k;'); };
    const mesh = new THREE.InstancedMesh(balloon, m, spots.length), c = new THREE.Color(), o = this.dummy;
    spots.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.scale.setScalar(this.r(0.75, 1.1)); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set([0xa01c2c, 0xb4862c, 0x2c6f70, 0x6a3a80][i % 4])); });
    mesh.castShadow = true;
    this.root.add(mesh);
  }

  /** Caixas de surpresa: os bonecos ficam encolhidos e saltam quando o ponto acaba. */
  private boxes() {
    const box: THREE.BufferGeometry[] = [];
    for (const [x, z, size] of [[-8.4, -12.6, 1.05], [-9.5, 0.6, 1.2], [8.6, -9.2, 1.1], [9.5, -1.2, 1.15], [-3.4, -19.2, 1], [4.6, -19.2, 1.1]]) {
      const face = Math.atan2(-x, 6 - z) * 0.8, j = { x, z, face, size, phase: this.r(0, 9) }, local: THREE.BufferGeometry[] = [], i = this.jacks.push(j);
      const tones = i % 2 ? [RED, CREAM] : [TEAL, GOLD];
      for (const [px, pz, w, d] of [[0, 0.33, 0.7, 0.05], [0, -0.33, 0.7, 0.05], [0.33, 0, 0.05, 0.7], [-0.33, 0, 0.05, 0.7]]) local.push(part(new THREE.BoxGeometry(w, 0.7, d), [px, 0.36, pz], [0, 0, 0], [1, 1, 1], tones[0]));
      for (const y of [0.05, 0.69]) for (const s of [-1, 1]) local.push(part(new THREE.BoxGeometry(0.78, 0.07, 0.08), [0, y, s * 0.35], [0, 0, 0], [1, 1, 1], GOLD), part(new THREE.BoxGeometry(0.08, 0.07, 0.78), [s * 0.35, y, 0], [0, 0, 0], [1, 1, 1], GOLD));
      local.push(part(new THREE.CircleGeometry(0.21, 4), [0, 0.37, 0.36], [0, 0, 0], [1, 1.2, 1], tones[1]), part(new THREE.BoxGeometry(0.7, 0.05, 0.7), [0, 1, -0.5], [-1.95, 0, 0], [1, 1, 1], tones[1]), part(new THREE.TorusGeometry(0.09, 0.02, 5, 10), [0.44, 0.4, 0], [0, Math.PI / 2, 0], [1, 1, 1], GOLD));
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, face, 0)), new THREE.Vector3(size, size, size));
      for (const g of local) box.push(g.applyMatrix4(m));
    }
    this.root.add(merged(box, this.painted()));
    const coil: V3[] = Array.from({ length: 41 }, (_, i) => [Math.cos(i * 0.98) * 0.16, i / 40, Math.sin(i * 0.98) * 0.16]);
    this.springs = new THREE.InstancedMesh(part(taper(coil, 0.022, 0.022, 120, 4)), new THREE.MeshStandardMaterial({ color: 0x8b8578, metalness: 0.8, roughness: 0.4 }), this.jacks.length);
    // Cabeça de boneco: porcelana trincada, olheiras, sorriso torto e gorro de três pontas com guizos.
    const h: THREE.BufferGeometry[] = [part(new THREE.SphereGeometry(0.27, 20, 14), [0, 0.3, 0], [0, 0, 0], [0.95, 1.1, 0.95], 0xc9bda2), part(new THREE.ConeGeometry(0.34, 0.24, 14, 1, true), [0, 0.04, 0], [0, 0, 0], [1, 1, 1], RED), part(new THREE.SphereGeometry(0.06, 10, 8), [0, 0.28, 0.27], [0, 0, 0], [1, 1, 1], 0xa3141c)];
    for (const s of [-1, 1]) h.push(part(new THREE.SphereGeometry(0.075, 10, 8), [s * 0.105, 0.38, 0.2], [0, 0, 0], [1, 1.25, 0.5], INK), part(new THREE.SphereGeometry(0.028, 8, 6), [s * 0.1, 0.375, 0.243], [0, 0, 0], [1, 1, 0.6], 0xffe2a0), part(new THREE.SphereGeometry(0.05, 8, 6), [s * 0.17, 0.23, 0.175], [0, 0, 0], [1, 0.8, 0.4], 0x8a2a2a));
    h.push(part(new THREE.TorusGeometry(0.12, 0.018, 5, 14, Math.PI * 0.9), [0, 0.225, 0.225], [0.3, 0, Math.PI * 1.05], [1, 0.75, 1], INK));
    for (const [a, tone] of [[-1.05, RED], [0, GOLD], [1.05, TEAL]]) { const X = Math.sin(a), Y = Math.cos(a); h.push(part(taper([[X * 0.1, 0.46, -0.04], [X * 0.3, 0.55 + Y * 0.16, -0.06], [X * 0.46, 0.46 + Y * 0.24, -0.02]], 0.17, 0.03, 7, 8), [0, 0, 0], [0, 0, 0], [1, 1, 1], tone), part(new THREE.SphereGeometry(0.05, 8, 6), [X * 0.48, 0.42 + Y * 0.26, -0.02], [0, 0, 0], [1, 1, 1], 0xd0a040)); }
    this.heads = new THREE.InstancedMesh(merged(h, new THREE.MeshBasicMaterial(), false).geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }), this.jacks.length);
    this.heads.castShadow = true;
    this.heads.frustumCulled = this.springs.frustumCulled = false;
    this.root.add(this.springs, this.heads);
  }
}
const POSTS = 22, CABINS = 12;
const WHEEL = { x: -15.5, y: 10.2, z: -48, r: 9.2 };
const MASTS = [[-9.7, -17.4], [9.7, -17.4], [-9.7, 1.5], [9.7, 1.5]];
