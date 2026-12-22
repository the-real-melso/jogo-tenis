import * as THREE from 'three';
import { BALL_GREEN, canvasTexture, glow, part, solid, taper } from './art';
import { COURT } from './physics';
import { rng } from './rng';

const { halfWidth: W, halfLength: L, service: S } = COURT;
const AMBER = 0xffb04a;
type V3 = [number, number, number];

/** Cenário fixo e seus enfeites vivos. `update` recebe o x da bola para os olhos a seguirem. */
export class World {
  readonly root = new THREE.Group();
  private eyes!: THREE.InstancedMesh;
  private pupils!: THREE.InstancedMesh;
  private eyeSpots: { p: V3; size: number; phase: number }[] = [];
  private bats: THREE.Group[] = [];
  private mist: THREE.Mesh[] = [];
  private lamps: THREE.Sprite[] = [];
  private rand = rng(1313); // sempre a mesma paisagem
  private t = 0;

  constructor() {
    this.sky();
    this.ground();
    this.court();
    this.net();
    this.village();
    this.trees();
    this.graveyard();
    this.lanterns();
    this.watchers();
    this.flock();
  }

  private r(a: number, b: number) { return a + this.rand() * (b - a); }

  private sky() {
    const map = canvasTexture(1536, 512, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#120c2c');
      g.addColorStop(0.55, '#2c1c62');
      g.addColorStop(1, '#6a4596');
      c.fillStyle = g;
      c.fillRect(0, 0, 1536, 512);
      for (let i = 0; i < 170; i++) {
        c.fillStyle = `rgba(230,220,255,${this.r(0.25, 0.9)})`;
        c.beginPath();
        c.arc(this.r(0, 1536), this.r(0, 400), this.r(0.6, 1.9), 0, 7);
        c.fill();
      }
      // Lua com halo e crateras
      const [x, y, R] = [1010, 352, 96];
      const halo = c.createRadialGradient(x, y, R * 0.8, x, y, R * 2.6);
      halo.addColorStop(0, 'rgba(255,236,190,.55)');
      halo.addColorStop(1, 'rgba(255,236,190,0)');
      c.fillStyle = halo;
      c.fillRect(x - 300, y - 300, 600, 600);
      c.fillStyle = '#fff0c8';
      c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
      c.save(); c.clip();
      c.fillStyle = 'rgba(196,164,140,.42)';
      for (const [dx, dy, r] of [[-35, -30, 22], [30, -48, 12], [38, 14, 26], [-20, 38, 17], [-62, 12, 11], [8, -8, 9], [60, -22, 8], [18, 62, 13]]) {
        c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.85, 0.4, 0, 7); c.fill();
      }
      c.fillStyle = 'rgba(120,84,150,.28)';
      c.beginPath(); c.arc(x - 34, y + 18, R * 1.25, 0, 7); c.rect(x + 200, y - 200, -400, 400); c.fill('evenodd');
      c.restore();
      // Nuvens rasgadas
      for (const [cx, cy, w] of [[300, 210, 260], [880, 392, 200], [1150, 330, 190], [1370, 190, 200], [560, 330, 190], [90, 340, 180]]) {
        c.fillStyle = 'rgba(24,14,54,.62)';
        c.beginPath();
        c.moveTo(cx - w, cy);
        c.bezierCurveTo(cx - w * 0.4, cy - 34, cx - w * 0.1, cy + 6, cx + w * 0.2, cy - 20);
        c.bezierCurveTo(cx + w * 0.5, cy - 30, cx + w * 0.6, cy - 4, cx + w, cy - 8);
        c.bezierCurveTo(cx + w * 0.4, cy + 22, cx - w * 0.3, cy + 16, cx - w, cy);
        c.fill();
      }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(210, 70), new THREE.MeshBasicMaterial({ map, fog: false, depthWrite: false }));
    m.position.set(0, 26, -72);
    m.renderOrder = -1;
    this.root.add(m);
  }

  private ground() {
    const g = new THREE.PlaneGeometry(190, 110, 38, 26).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) - 20;
      // Plano em volta da quadra; morros só ao longe.
      const far = Math.max(0, Math.hypot(Math.max(0, Math.abs(x) - 9), Math.max(0, -z - 17)) - 2);
      p.setXYZ(i, x, -0.06 + Math.min(1, far / 14) * (1.3 + Math.sin(x * 0.21) * 1.1 + Math.cos(z * 0.33 + x * 0.1) * 0.8), z);
    }
    g.computeVertexNormals();
    this.root.add(solid([part(g, 0x2f2358)], 0));
  }

  private court() {
    const w = W * 2 + 5, l = L * 2 + 9;
    // Só o piso em volta é torto; as linhas são geometria reta, por cima.
    const map = canvasTexture(560, 1024, (c) => {
      const px = 560 / w, pz = 1024 / l;
      c.fillStyle = '#33265f';
      c.fillRect(0, 0, 560, 1024);
      // Lajes irregulares da borda
      for (let y = 0; y < 1024; y += 34) for (let x = 0; x < 560; x += 46) {
        c.fillStyle = `hsl(${252 + this.r(-8, 10)} 36% ${this.r(24, 31)}%)`;
        c.beginPath();
        const j = () => this.r(-5, 5);
        c.moveTo(x + 2 + j(), y + 2 + j()); c.lineTo(x + 43 + j(), y + 2 + j()); c.lineTo(x + 43 + j(), y + 31 + j()); c.lineTo(x + 2 + j(), y + 31 + j());
        c.fill();
      }
      const [x0, y0, cw, ch] = [2.5 * px, 4.5 * pz, W * 2 * px, L * 2 * pz];
      const g = c.createLinearGradient(0, y0, 0, y0 + ch);
      g.addColorStop(0, '#5546ac'); g.addColorStop(0.5, '#4a3c9c'); g.addColorStop(1, '#4f41a6');
      c.fillStyle = g;
      c.fillRect(x0, y0, cw, ch);
      c.save();
      c.beginPath(); c.rect(x0, y0, cw, ch); c.clip();
      // Luz da lua, manchas e rachaduras discretas: a bola precisa continuar visível.
      const moon = c.createRadialGradient(350, 380, 10, 350, 380, 330);
      moon.addColorStop(0, 'rgba(190,176,255,.24)'); moon.addColorStop(1, 'rgba(190,176,255,0)');
      c.fillStyle = moon;
      c.fillRect(0, 0, 560, 1024);
      for (let i = 0; i < 60; i++) {
        c.fillStyle = `rgba(28,16,72,${this.r(0.04, 0.1)})`;
        c.beginPath(); c.ellipse(this.r(0, 560), this.r(0, 1024), this.r(12, 50), this.r(8, 34), this.r(0, 3), 0, 7); c.fill();
      }
      c.strokeStyle = 'rgba(24,14,62,.4)';
      c.lineWidth = 1.6;
      for (let i = 0; i < 12; i++) {
        let x = this.r(x0, x0 + cw), y = this.r(y0, y0 + ch), a = this.r(0, 6.3);
        c.beginPath(); c.moveTo(x, y);
        for (let k = 0; k < 6; k++) { a += this.r(-0.8, 0.8); x += Math.cos(a) * 15; y += Math.sin(a) * 15; c.lineTo(x, y); }
        c.stroke();
      }
      c.restore();
    });
    const g = new THREE.PlaneGeometry(w, l, 14, 34).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getX(i)) > w / 2 - 0.1) p.setX(i, p.getX(i) + Math.sin(p.getZ(i) * 0.55) * 0.55);
      if (Math.abs(p.getZ(i)) > l / 2 - 0.1) p.setZ(i, p.getZ(i) + Math.sin(p.getX(i) * 0.8) * 0.5);
    }
    this.root.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map })));

    const lines: THREE.BufferGeometry[] = [];
    const line = (a: number, b: number, x: number, z: number) => lines.push(part(new THREE.PlaneGeometry(a, b).rotateX(-Math.PI / 2), 0xf6f1ff, [x, 0.012, z]));
    for (const s of [-1, 1]) { line(0.1, L * 2, s * W, 0); line(W * 2 + 0.1, 0.13, 0, s * L); line(W * 2, 0.1, 0, s * S); }
    line(0.1, S * 2, 0, 0);
    const m = solid(lines, 0);
    m.material = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.root.add(m);
  }

  private net() {
    const w = W * 2 + 1.8;
    const map = canvasTexture(1024, 96, (c) => {
      c.strokeStyle = 'rgba(214,204,255,.62)';
      c.lineWidth = 1.5;
      for (let x = 0; x <= 1024; x += 12) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + Math.sin(x) * 3, 96); c.stroke(); }
      for (let y = 6; y < 96; y += 11) { c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= 1024; x += 32) c.lineTo(x, y + Math.sin(x * 0.02 + y) * 1.8); c.stroke(); }
      // Teias nos cantos
      c.strokeStyle = 'rgba(240,235,255,.75)';
      for (const [x, d] of [[0, 1], [1024, -1]]) for (let k = 1; k < 6; k++) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x + d * 110 * Math.cos(k * 0.27), 110 * Math.sin(k * 0.27)); c.stroke();
        c.beginPath(); c.moveTo(x + d * k * 17, 0); c.quadraticCurveTo(x + d * k * 9, k * 9, x, k * 17); c.stroke();
      }
    });
    const net = new THREE.Mesh(new THREE.PlaneGeometry(w, COURT.net), new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    net.position.y = COURT.net / 2;
    const post = (s: number) => [
      part(taper([[s * (w / 2 + 0.05), -0.1, 0], [s * (w / 2 + 0.16), 0.5, 0], [s * (w / 2), 1.15, 0]], 0.1, 0.07), 0x5b3f78),
      part(new THREE.SphereGeometry(0.12, 10, 8), 0xe8dcff, [s * (w / 2), 1.24, 0]),
    ];
    this.root.add(net, solid([part(new THREE.BoxGeometry(w, 0.075, 0.05), 0xffffff, [0, COURT.net, 0]), ...post(-1), ...post(1)], 0.02));
  }

  /** Casas tortas no horizonte, com janelas acesas. */
  private village() {
    const walls: THREE.BufferGeometry[] = [], lit: THREE.BufferGeometry[] = [];
    const house = (x: number, z: number, w: number, h: number, lean: number, roof: number) => {
      const turn: V3 = [0, this.r(-0.25, 0.25), lean];
      const up = (y: number): V3 => [x - Math.sin(lean) * y, y * Math.cos(lean), z];
      const tone = [0x2a1d55, 0x33225f, 0x241a4c][Math.floor(this.r(0, 3))];
      walls.push(part(new THREE.CylinderGeometry(w * 0.78, w * 0.58, h, 4), tone, up(h / 2), [0, turn[1] + Math.PI / 4, lean]));
      walls.push(part(new THREE.ConeGeometry(w * 1.02, roof, 4), 0x170f35, up(h + roof / 2 - 0.05), [0, turn[1] + Math.PI / 4, lean * 1.7]));
      for (let y = h * 0.4; y < h * 0.9; y += 1.7) for (const s of [-1, 1]) if (this.rand() > 0.35) {
        const [px, py] = up(y);
        lit.push(part(new THREE.PlaneGeometry(w * 0.2, w * 0.34), AMBER, [px + s * w * 0.24, py, z + w * 0.62], [0, 0, lean + this.r(-0.1, 0.1)]));
      }
    };
    for (const [x, z, w, h, lean, roof] of [[-31, -46, 3.4, 5, 0.07, 6], [-24, -43, 2.3, 9.5, -0.09, 6.5], [-18, -47, 3.2, 4.5, 0.1, 4.5], [-11.5, -49, 2.1, 7, 0.06, 5], [9, -50, 2.6, 4, -0.08, 4.5], [33, -46, 2.6, 8, 0.1, 6], [40, -44, 3.6, 5, -0.06, 5], [-40, -44, 2.6, 7, 0.1, 5]] as const) house(x, z, w, h, lean, roof);
    const m = solid(lit, 0);
    m.material = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.root.add(solid(walls, 0.09), m);
  }

  private tree(x: number, z: number, h: number, bend: number): THREE.BufferGeometry[] {
    const out: THREE.BufferGeometry[] = [];
    const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number, curl: number) => {
      const pts: V3[] = [from.toArray()];
      const p = from.clone(), d = dir.clone();
      for (let i = 0; i < 3; i++) {
        d.applyAxisAngle(new THREE.Vector3(0, 0, 1), curl * (i + 1) * 0.5).normalize();
        p.addScaledVector(d, len / 3);
        pts.push(p.toArray());
      }
      out.push(part(taper(pts, r, r * (depth ? 0.5 : 0.12), depth > 1 ? 8 : 5, depth > 1 ? 7 : 4), 0x3a2766));
      if (!depth) return;
      const n = depth > 1 ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const s = i % 2 ? 1 : -1;
        const nd = d.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), s * this.r(0.35, 1)).add(new THREE.Vector3(0, 0, this.r(-0.35, 0.35))).normalize();
        const start = new THREE.Vector3(...pts[i < 2 ? 3 : 2]);
        grow(start, nd, len * this.r(0.5, 0.72), r * 0.46, depth - 1, s * this.r(0.12, 0.4));
      }
    };
    grow(new THREE.Vector3(x, -0.2, z), new THREE.Vector3(0, 1, 0), h * 0.5, h * 0.05, 2, bend);
    for (let i = 0; i < 4; i++) out.push(part(new THREE.ConeGeometry(h * 0.03, h * 0.16, 5), 0x3a2766, [x + Math.sin(i * 1.7) * h * 0.05, 0, z + Math.cos(i * 1.7) * h * 0.05], [Math.cos(i * 1.7) * 0.9, 0, -Math.sin(i * 1.7) * 0.9]));
    return out;
  }

  private trees() {
    const all: THREE.BufferGeometry[] = [];
    for (const [x, z, h, b] of [[-10.5, -19, 9, 0.14], [-16, -9, 11, -0.12], [-13, 1, 8.5, 0.16], [11.5, -21, 8, -0.15], [15.5, -11, 11.5, 0.13], [13, 0.5, 8.5, -0.16], [-22, -25, 10, 0.1], [23, -27, 10, -0.1]]) all.push(...this.tree(x, z, h, b));
    this.root.add(solid(all, 0.045));
  }

  /** Cerca de ferro torta e lápides. */
  private graveyard() {
    const g: THREE.BufferGeometry[] = [];
    const iron = 0x1a1136;
    const picket = (x: number, z: number, side: boolean) => {
      const h = this.r(1.15, 1.5), a = this.r(-0.1, 0.1);
      g.push(part(new THREE.CylinderGeometry(0.035, 0.04, h, 5), iron, [x, h / 2, z], side ? [a, 0, 0] : [0, 0, a]));
      g.push(part(new THREE.ConeGeometry(0.085, 0.24, 4), iron, [x, h + 0.08, z], side ? [a, 0, 0] : [0, 0, a]));
    };
    for (let x = -8.8; x <= 8.9; x += 0.8) picket(x, -17.6, false);
    for (let z = -17; z <= 4; z += 0.95) { picket(-8.9, z, true); picket(8.9, z, true); }
    for (const y of [0.35, 0.95]) {
      g.push(part(new THREE.BoxGeometry(17.8, 0.06, 0.05), iron, [0, y, -17.6], [0, 0, y > 0.5 ? 0.008 : -0.008]));
      for (const s of [-1, 1]) g.push(part(new THREE.BoxGeometry(0.05, 0.06, 21.6), iron, [s * 8.9, y, -6.8]));
    }
    for (const [x, z, k] of [[-10.6, -13, 0], [-12.4, -5, 1], [-10.4, -3, 2], [-11.2, 4, 0], [10.6, -14.5, 1], [10.7, -5, 0], [12.6, -5.5, 2], [11, 4.5, 1], [-5.6, -20.5, 2], [4.4, -20.8, 0]] as const) {
      const tone = 0x8478b8, a = this.r(-0.2, 0.2);
      if (k === 2) {
        g.push(part(new THREE.BoxGeometry(0.2, 1.5, 0.18), tone, [x, 0.7, z], [0, 0, a]), part(new THREE.BoxGeometry(0.85, 0.2, 0.18), tone, [x - Math.sin(a) * 0.3, 1.05, z], [0, 0, a]));
      } else {
        g.push(part(new THREE.BoxGeometry(0.85, 1, 0.22), tone, [x, 0.45, z], [0, 0, a]));
        g.push(part(new THREE.CylinderGeometry(0.425, 0.425, 0.22, 14), tone, [x - Math.sin(a) * 0.5, 0.95, z], [Math.PI / 2, a, 0], k ? [1, 1, 1.35] : [1, 1, 1]));
      }
    }
    this.root.add(solid(g, 0.022));
  }

  private lanterns() {
    const poles: THREE.BufferGeometry[] = [], flames: THREE.BufferGeometry[] = [];
    for (const [x, z, s] of [[-7.4, -12.5, 1], [7.4, -12.5, -1], [-7.7, 1, 1], [7.7, 1, -1]]) {
      poles.push(part(taper([[x, -0.1, z], [x - s * 0.25, 1.3, z], [x + s * 0.12, 2.6, z], [x + s * 0.75, 2.9, z], [x + s * 0.85, 2.6, z]], 0.09, 0.035, 14, 6), 0x1a1136));
      poles.push(part(new THREE.ConeGeometry(0.27, 0.24, 6), 0x1a1136, [x + s * 0.85, 2.55, z]));
      flames.push(part(new THREE.CylinderGeometry(0.19, 0.13, 0.36, 6), 0xffc266, [x + s * 0.85, 2.26, z]));
      const light = glow('rgba(255,170,70,.75)', 2.6);
      light.position.set(x + s * 0.85, 2.26, z);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(2.1, 24), new THREE.MeshBasicMaterial({ map: light.material.map, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x + s * 0.5, 0.02, z);
      this.lamps.push(light);
      this.root.add(light, pool);
    }
    const fire = solid(flames, 0);
    fire.material = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.root.add(solid(poles, 0.025), fire);
  }

  /** A plateia: pares de olhos no escuro, que piscam e seguem a bola. */
  private watchers() {
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) this.eyeSpots.push({ p: [s * this.r(9.8, 14.5), this.r(0.45, 1.5), this.r(-16, 3.5)], size: this.r(0.12, 0.2), phase: this.r(0, 9) });
    for (let i = 0; i < 6; i++) this.eyeSpots.push({ p: [this.r(-7.5, 7.5), this.r(0.5, 1.3), this.r(-21, -18.6)], size: this.r(0.13, 0.2), phase: this.r(0, 9) });
    const g = new THREE.SphereGeometry(1, 10, 8), n = this.eyeSpots.length * 2;
    this.eyes = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffe08a }), n);
    this.pupils = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x0b0616 }), n);
    this.eyes.frustumCulled = this.pupils.frustumCulled = false;
    this.root.add(this.eyes, this.pupils);
  }

  private flock() {
    for (let i = 0; i < 5; i++) {
      const bat = new THREE.Group();
      for (const s of [-1, 1]) {
        const shape = new THREE.Shape([[0, 0.1], [0.5, 0.42], [1.15, 0.2], [0.92, -0.06], [0.7, 0.04], [0.5, -0.16], [0.3, 0], [0, -0.16]].map(([x, y]) => new THREE.Vector2(x * s, y)));
        bat.add(new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0x0f0824, side: THREE.DoubleSide, fog: false })));
      }
      this.bats.push(bat);
      this.root.add(bat);
    }
    const map = canvasTexture(256, 64, (c) => {
      for (let i = 0; i < 16; i++) {
        const x = 24 + this.rand() * 208, y = 34 + this.rand() * 12, r = 14 + this.rand() * 12;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(186,166,240,.3)'); g.addColorStop(1, 'rgba(186,166,240,0)');
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    for (const [z, y, w] of [[-34, 2.4, 80], [-23, 1.2, 52]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.12), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
      m.position.set(0, y, z);
      this.mist.push(m);
      this.root.add(m);
    }
  }

  private dummy = new THREE.Object3D();
  update(dt: number, ball: { x: number; z: number }) {
    this.t += dt;
    const { t, dummy } = this;
    this.eyeSpots.forEach((e, i) => {
      const blink = (t + e.phase) % 4.3 < 0.13 ? 0.08 : 1;
      const gx = Math.max(-1, Math.min(1, (ball.x - e.p[0]) * 0.12)) * e.size * 0.45;
      for (const s of [0, 1]) {
        const x = e.p[0] + (s ? 1 : -1) * e.size * 1.15, y = e.p[1] + Math.sin(t * 1.4 + e.phase) * 0.05;
        dummy.position.set(x, y, e.p[2]);
        dummy.scale.set(e.size, e.size * 1.15 * blink, e.size * 0.6);
        dummy.updateMatrix();
        this.eyes.setMatrixAt(i * 2 + s, dummy.matrix);
        dummy.position.set(x + gx, y, e.p[2] + e.size * 0.5);
        dummy.scale.set(e.size * 0.42, e.size * 0.46 * blink, e.size * 0.3);
        dummy.updateMatrix();
        this.pupils.setMatrixAt(i * 2 + s, dummy.matrix);
      }
    });
    this.eyes.instanceMatrix.needsUpdate = this.pupils.instanceMatrix.needsUpdate = true;
    this.bats.forEach((b, i) => {
      const a = t * (0.16 + i * 0.02) + i * 1.7;
      b.position.set(16 + Math.sin(a) * (13 + i * 3), 13.5 + Math.sin(a * 2.3 + i) * 2.4, -46 + Math.cos(a) * 5);
      b.children.forEach((w, k) => (w.rotation.y = (k ? -1 : 1) * Math.sin(t * 11 + i) * 0.95));
    });
    this.mist.forEach((m, i) => (m.position.x = Math.sin(t * 0.07 + i * 2) * 9));
    this.lamps.forEach((l, i) => (l.material.opacity = 0.78 + Math.sin(t * 9 + i * 2) * 0.07 + Math.sin(t * 23 + i) * 0.05));
  }
}

/** Faíscas da raquetada e poeira do quique, num conjunto fixo reaproveitado. */
export class Sparks {
  readonly mesh: THREE.InstancedMesh;
  private bits = Array.from({ length: 40 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, size: 0 }));
  private next = 0;
  private dummy = new THREE.Object3D();
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.bits.length);
    this.mesh.frustumCulled = false;
    const c = new THREE.Color(0xffffff);
    this.bits.forEach((_, i) => this.mesh.setColorAt(i, c));
  }
  burst(at: { x: number; y: number; z: number }, n: number, hot: boolean) {
    const c = new THREE.Color(hot ? BALL_GREEN : 0xb9a8f0);
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.next];
      const a = Math.random() * 6.3, s = hot ? 2.5 + Math.random() * 3 : 0.8 + Math.random() * 1.2;
      b.p.set(at.x, Math.max(0.05, at.y), at.z);
      b.v.set(Math.cos(a) * s, hot ? Math.sin(a) * s + 1 : 1 + Math.random(), hot ? (Math.random() - 0.5) * 2 : Math.sin(a) * s);
      b.life = 1;
      b.size = hot ? 0.075 : 0.055;
      this.mesh.setColorAt(this.next, c);
      this.next = (this.next + 1) % this.bits.length;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number) {
    this.bits.forEach((b, i) => {
      b.life = Math.max(0, b.life - dt * 2.8);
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
