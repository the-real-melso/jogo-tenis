import * as THREE from 'three';
import type { Hand } from '../body';
import type { Stroke } from '../swing';
import type { Match, Runner } from './match';
import { COURT } from './physics';
import type { RivalId } from './rivals';

const BALL_GREEN = 0xb6ff3c;
/** A bola é desenhada maior que a real para ser vista a 2 m da tela. */
const BALL_SIZE = 0.15;
const TRAIL = 14;

class Figure {
  readonly root = new THREE.Group();
  private arm = new THREE.Group();
  private legs: THREE.Mesh[] = [];
  private swingT = 1;
  private side = 1;
  private stride = 0;
  private back = 0;

  /** `facing` = -1 olha para o fundo (jogador), 1 olha para nós. */
  constructor(color: number, private facing: number, private hand: number) {
    const mat = new THREE.MeshLambertMaterial({ color });
    const skin = new THREE.MeshLambertMaterial({ color: 0xe8d8ff });
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, 0);
      this.root.add(o);
      return o;
    };
    mesh(new THREE.CapsuleGeometry(0.21, 0.5, 4, 10), mat, 0, 1.12);
    mesh(new THREE.SphereGeometry(0.17, 14, 10), skin, 0, 1.72);
    const leg = new THREE.CylinderGeometry(0.07, 0.06, 0.75, 8).translate(0, -0.37, 0);
    this.legs = [-0.12, 0.12].map((x) => mesh(leg, skin, x, 0.76));
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    this.root.add(shadow);

    // Braço e raquete giram juntos em torno do ombro.
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 8).rotateZ(Math.PI / 2).translate(0.25, 0, 0), skin);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6).rotateZ(Math.PI / 2).translate(0.62, 0, 0), mat);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 6, 22).scale(1.2, 1, 1).translate(0.95, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.arm.add(limb, grip, rim);
    this.arm.position.y = 1.3;
    this.root.add(this.arm);
  }

  /** Lado da tela em que o golpe acontece: 1 = direita. */
  prepare(side: number) { this.side = side; }
  swing(stroke: Stroke) {
    this.side = -this.facing * this.hand * (stroke === 'forehand' ? 1 : -1);
    this.swingT = 0;
  }

  /** `ready`: a bola vem para cá, então arma a raquete para trás. */
  update(r: Runner, dt: number, ready: boolean) {
    this.root.position.set(r.x, 0, r.z);
    this.root.rotation.z = -r.vx * 0.03;
    const speed = Math.hypot(r.vx, r.vz);
    this.stride += speed * dt * 3.2;
    this.legs.forEach((l, i) => (l.rotation.x = Math.sin(this.stride + i * Math.PI) * Math.min(0.8, speed * 0.2)));
    this.swingT = Math.min(1, this.swingT + dt / 0.32);
    this.back += ((ready ? 1 : 0) - this.back) * Math.min(1, dt * 7);
    // Lá de trás → cruza pela frente do corpo.
    const e = 1 - (1 - this.swingT) ** 3;
    const active = this.swingT < 1;
    const sweep = (active ? e * 2.9 - 0.9 : this.back * -0.9) * this.side;
    this.arm.rotation.y = -this.facing * sweep + (this.side > 0 ? 0 : Math.PI);
    this.arm.rotation.z = active ? 0 : 0.35 * (1 - this.back);
  }
}

const RIVAL_COLOR: Record<RivalId, number> = { scarecrow: 0xe0a040, count: 0xc4304a, digger: 0x4fa3a0 };

/** Silhueta provisória de cada adversário; o visual definitivo é da Etapa 4. */
function dress(root: THREE.Group, rival: RivalId) {
  const add = (g: THREE.BufferGeometry, color: number, y: number, z = 0) => {
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    m.position.set(0, y, z);
    root.add(m);
    return m;
  };
  if (rival === 'scarecrow') {
    add(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 18), 0xc98b2e, 1.85); // chapéu de palha
    add(new THREE.ConeGeometry(0.2, 0.34, 14), 0xc98b2e, 2.02);
    add(new THREE.CylinderGeometry(0.2, 0.34, 0.3, 9), 0xb5702a, 0.8); // barra desfiada
  } else if (rival === 'count') {
    add(new THREE.ConeGeometry(0.52, 1.35, 16, 1, true), 0x6b1530, 0.86, -0.1); // capa
    for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.1, 0.42, 6), 0x6b1530, 1.68, -0.1).position.x = s * 0.24; // gola
  } else {
    root.scale.set(1.12, 1.15, 1.12);
    add(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 16), 0x23364a, 1.84); // cartola
    add(new THREE.CylinderGeometry(0.17, 0.19, 0.36, 16), 0x23364a, 2.02);
  }
}

export class View {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 2, 0.1, 120);
  private ball: THREE.Mesh;
  private shadow: THREE.Mesh;
  private trail: THREE.Mesh[] = [];
  private me: Figure;
  private cpu: Figure;
  private shake = 0;
  private flash = 0;

  constructor(canvas: HTMLCanvasElement, hand: Hand, rival: RivalId) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.scene.background = new THREE.Color(0x15102a);
    this.scene.add(new THREE.HemisphereLight(0xd9ccff, 0x3a2a66, 2.2));
    const moon = new THREE.DirectionalLight(0xffffff, 1.4);
    moon.position.set(-6, 14, 8);
    this.scene.add(moon);
    this.buildCourt();

    const basic = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_SIZE, 18, 12), basic(BALL_GREEN));
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(BALL_SIZE * 1.2, 18), basic(0, 0.5));
    this.shadow.rotation.x = -Math.PI / 2;
    for (let i = 0; i < TRAIL; i++) this.trail.push(new THREE.Mesh(this.ball.geometry, basic(BALL_GREEN, 0.4 * (1 - i / TRAIL))));
    this.scene.add(this.ball, this.shadow, ...this.trail);

    this.me = new Figure(0x7a5cff, -1, hand === 'right' ? 1 : -1);
    this.cpu = new Figure(RIVAL_COLOR[rival], 1, 1);
    dress(this.cpu.root, rival);
    this.scene.add(this.me.root, this.cpu.root);
  }

  private buildCourt() {
    const plane = (w: number, l: number, color: number, y: number, x = 0, z = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ color }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      this.scene.add(m);
    };
    const { halfWidth: W, halfLength: L, service: S } = COURT;
    plane(60, 70, 0x1d1638, -0.02);
    plane(W * 2 + 6, L * 2 + 9, 0x2a2052, -0.01);
    plane(W * 2, L * 2, 0x3d3180, 0);
    const line = (w: number, l: number, x: number, z: number) => plane(w, l, 0xf1ecff, 0.01, x, z);
    for (const s of [-1, 1]) {
      line(0.09, L * 2, s * W, 0);
      line(W * 2, 0.12, 0, s * L);
      line(W * 2, 0.09, 0, s * S);
    }
    line(0.09, S * 2, 0, 0);

    const net = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 + 1.8, COURT.net), new THREE.MeshBasicMaterial({ color: 0xb9addd, transparent: true, opacity: 0.3, side: THREE.DoubleSide }));
    net.position.y = COURT.net / 2;
    const tape = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 1.8, 0.07, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    tape.position.y = COURT.net;
    this.scene.add(net, tape);
  }

  hit(by: 'me' | 'cpu', stroke: Stroke, power: number) {
    this[by].swing(stroke);
    if (by === 'me') { this.shake = 0.06 + 0.1 * power; this.flash = 1; }
  }
  whiff(stroke: Stroke) { this.me.swing(stroke); }

  render(m: Match, dt: number) {
    this.resize();
    if (m.side) this.me.prepare(m.stance);
    const coming = (who: 'me' | 'cpu') => m.phase === 'rally' && m.receiver === who && Math.sign(m.ball.p.z) === (who === 'me' ? 1 : -1);
    if (coming('cpu') && m.contact) this.cpu.prepare(m.contact.x > m.cpu.x ? 1 : -1);
    this.me.update(m.me, dt, coming('me'));
    this.cpu.update(m.cpu, dt, coming('cpu'));

    const { p } = m.ball;
    if (this.ball.position.distanceTo(p as THREE.Vector3) > 3) this.trail.forEach((t) => t.position.copy(p as THREE.Vector3));
    for (let i = TRAIL - 1; i > 0; i--) this.trail[i].position.lerp(this.trail[i - 1].position, Math.min(1, dt * 60));
    this.trail[0].position.copy(this.ball.position);
    this.trail.forEach((t, i) => t.scale.setScalar(0.85 * (1 - i / TRAIL)));
    this.ball.position.set(p.x, Math.max(p.y, BALL_SIZE), p.z);
    this.flash = Math.max(0, this.flash - dt * 5);
    this.ball.scale.setScalar(1 + this.flash * 0.8);
    this.shadow.position.set(p.x, 0.02, p.z);
    this.shadow.scale.setScalar(1 + p.y * 0.25);

    this.shake = Math.max(0, this.shake - dt * 0.6);
    const jolt = () => (Math.random() - 0.5) * this.shake;
    this.camera.position.set(m.me.x * 0.35 + jolt(), 6.4 + jolt(), 23.5);
    this.camera.lookAt(m.me.x * 0.2, 0.9, 2);
    this.renderer.render(this.scene, this.camera);
  }

  private resize() {
    const el = this.renderer.domElement;
    const w = el.clientWidth, h = el.clientHeight;
    const ratio = Math.min(devicePixelRatio, 1.75);
    const size = this.renderer.getSize(new THREE.Vector2());
    if (!w || !h || (size.x === w && size.y === h && this.renderer.getPixelRatio() === ratio)) return;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Em pé, abre o ângulo para a quadra caber na largura.
    this.camera.fov = w / h > 1.3 ? 40 : Math.min(80, 40 * (1.3 / (w / h)));
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
    this.renderer.dispose();
  }
}
