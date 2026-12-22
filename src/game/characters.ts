import * as THREE from 'three';
import type { Stroke } from '../swing';
import { part, solid, taper } from './art';
import type { Runner } from './match';
import type { RivalId } from './rivals';

export type Kind = 'hero' | RivalId;
export type Mood = 'play' | 'cheer' | 'sad';

const { SphereGeometry: Ball, CylinderGeometry: Cyl, ConeGeometry: Cone, TorusGeometry: Ring } = THREE;
interface Look { skin: number; sleeve: number; trousers: number; shoe: number; racket: number; scale: number }
const LOOK: Record<Kind, Look> = {
  hero: { skin: 0xe9dcff, sleeve: 0x7a5cff, trousers: 0x2b2160, shoe: 0xf1ecff, racket: 0xf1ecff, scale: 1.05 },
  scarecrow: { skin: 0xd9b06a, sleeve: 0xb0582c, trousers: 0x4a3a78, shoe: 0x3a2412, racket: 0xf0d58a, scale: 1.4 },
  count: { skin: 0xdfe6ff, sleeve: 0x2a1238, trousers: 0x1c0f2c, shoe: 0x8c1f45, racket: 0xff8fa8, scale: 1.45 },
  digger: { skin: 0xa9c9c4, sleeve: 0x3b6a78, trousers: 0x26364e, shoe: 0x1a1420, racket: 0xbfe6e0, scale: 1.5 },
};
const HIP = 1, SHOULDER = 1.42, NECK = 1.55;

/** Camiseta listrada, do quadril ao pescoço. */
function stripes(a: number, b: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const w = (t: number) => 0.13 + 0.05 * Math.sin(t * Math.PI * 0.9);
    return part(new Cyl(w((i + 1) / 6), w(i / 6), 0.1, 12), i % 2 ? a : b, [0, HIP - 0.02 + i * 0.1, 0]);
  });
}
/** Casaco comprido que abre embaixo, com a barra irregular. */
function coat(color: number, top: number, bottom: number, y0: number, y1: number, jag: number) {
  const g = new Cyl(top, bottom, y1 - y0, 14, 3, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < (y0 - y1) / 2 + 0.01) p.setY(i, p.getY(i) + (i % 2 ? jag : -jag));
  g.computeVertexNormals();
  return part(g, color, [0, (y0 + y1) / 2, 0]);
}

/** Tudo é modelado olhando para +z. */
function torso(kind: Kind): THREE.BufferGeometry[] {
  switch (kind) {
    case 'hero': return [
      ...stripes(0x7a5cff, 0xf1ecff),
      part(new Ring(0.13, 0.055, 7, 14), 0xff8f5a, [0, 1.56, 0], [Math.PI / 2, 0, 0]),
    ];
    case 'scarecrow': return [
      coat(0xb0582c, 0.15, 0.27, 0.84, 1.52, 0.05),
      part(new THREE.BoxGeometry(0.13, 0.13, 0.03), 0x6a58b8, [0.1, 1.12, 0.2], [-0.1, 0.3, 0.2]),
      part(new THREE.BoxGeometry(0.1, 0.11, 0.03), 0xe0b050, [-0.08, 1.3, 0.17], [0, -0.3, -0.2]),
      ...Array.from({ length: 9 }, (_, i) => part(new Cone(0.03, 0.24, 4), 0xf0cf6a, [Math.sin(i * 0.7) * 0.17, 1.54, Math.cos(i * 0.7) * 0.17], [Math.cos(i * 0.7) * 1.3, 0, -Math.sin(i * 0.7) * 1.3])),
    ];
    case 'count': return [
      part(new Cyl(0.15, 0.1, 0.56, 12), 0x1c0f2c, [0, 1.26, 0]),
      part(new Cyl(0.075, 0.03, 0.42, 8), 0xf1ecff, [0, 1.32, 0.09]),
      part(new Ball(0.045, 8, 6), 0xff4470, [0, 1.5, 0.15]),
      // gola alta, aberta na frente
      part(new THREE.CylinderGeometry(0.34, 0.13, 0.42, 14, 1, true, Math.PI * 0.32, Math.PI * 1.36), 0x8c1f45, [0, 1.7, -0.03]),
    ];
    case 'digger': return [
      coat(0x3b6a78, 0.2, 0.3, 0.62, 1.54, 0.04),
      part(new Cyl(0.24, 0.25, 0.07, 14), 0x1a1420, [0, 1.08, 0]),
      part(new THREE.BoxGeometry(0.1, 0.09, 0.05), 0xe8c060, [0, 1.08, 0.25]),
      part(new Ball(0.22, 12, 8), 0x3b6a78, [0, 1.46, -0.08], [0, 0, 0], [1.15, 0.7, 1]), // corcunda
    ];
  }
}

function face(kind: Kind): THREE.BufferGeometry[] {
  const { skin } = LOOK[kind];
  const nose = (r: number, len: number, y: number, z: number, tilt = 0) => part(new Cone(r, len, 7), skin, [0, y, z], [Math.PI / 2 + tilt, 0, 0]);
  switch (kind) {
    case 'hero': return [
      part(new Ball(0.27, 18, 14), skin, [0, 0.26, 0], [0, 0, 0], [1, 1.05, 0.95]),
      part(new Ball(0.285, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x1b1236, [0, 0.3, -0.035], [-0.35, 0, 0]),
      ...Array.from({ length: 11 }, (_, i) => {
        const a = i * 2.4, r = 0.05 + (i / 11) * 0.2;
        return part(new Cone(0.075, 0.3, 5), 0x1b1236, [Math.sin(a) * r, 0.58 - r * 0.7, Math.cos(a) * r - 0.06], [Math.cos(a) * r * 3.4 - 0.3, 0, -Math.sin(a) * r * 3.4]);
      }),
    ];
    case 'scarecrow': return [
      part(new Ball(0.26, 14, 10), skin, [0, 0.24, 0], [0, 0, 0], [1, 1.12, 0.92]),
      part(new Cyl(0.45, 0.47, 0.03, 16), 0x8a5a1c, [0, 0.43, 0], [0.08, 0, 0.12]),
      part(new Cone(0.24, 0.3, 12), 0xa87024, [-0.02, 0.57, 0], [0, 0, 0.12]),
      part(new Cone(0.13, 0.28, 10), 0xa87024, [-0.09, 0.78, 0], [0, 0, 0.6]),
      part(new Ring(0.13, 0.012, 4, 14, Math.PI), 0x3a2412, [0, 0.14, 0.225], [0.15, 0, Math.PI]),
      ...[-0.1, -0.05, 0, 0.05, 0.1].map((x) => part(new THREE.BoxGeometry(0.012, 0.06, 0.012), 0x3a2412, [x, 0.02 + Math.abs(x) * 0.5, 0.235])),
      nose(0.035, 0.12, 0.2, 0.27),
    ];
    case 'count': return [
      part(new Ball(0.24, 16, 12), skin, [0, 0.33, 0], [0, 0, 0], [1, 1.1, 0.92]),
      part(new Cone(0.2, 0.34, 14), skin, [0, 0.12, 0.02], [Math.PI, 0, 0]), // queixo pontudo
      part(new Ball(0.255, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), 0x160a22, [0, 0.36, -0.03], [-0.25, 0, 0]),
      part(new Cone(0.07, 0.17, 4), 0x160a22, [0, 0.49, 0.19], [Math.PI + 0.35, 0, 0]),
      ...[-1, 1].map((s) => part(new Cone(0.05, 0.24, 6), skin, [s * 0.27, 0.36, -0.02], [0, 0, -s * 1.0])),
      ...[-1, 1].map((s) => part(new Cone(0.016, 0.06, 5), 0xffffff, [s * 0.045, 0.06, 0.17], [Math.PI, 0, 0])),
      nose(0.035, 0.13, 0.24, 0.27, 0.3),
    ];
    case 'digger': return [
      part(new Ball(0.25, 16, 12), skin, [0, 0.24, 0], [0, 0, 0], [1.02, 1.05, 0.95]),
      part(new Cone(0.23, 0.42, 9), 0x8b93b8, [0, 0.0, 0.08], [Math.PI - 0.25, 0, 0]), // barba
      part(new Cyl(0.36, 0.38, 0.035, 16), 0x1a2338, [0, 0.42, 0], [0.05, 0, -0.14]),
      part(new Cyl(0.24, 0.2, 0.42, 14), 0x1a2338, [0.04, 0.63, 0], [0.05, 0, -0.14]),
      part(new Cyl(0.215, 0.215, 0.07, 14), 0xc4744a, [0.02, 0.48, 0], [0.05, 0, -0.14]),
      part(new Ball(0.07, 10, 8), 0xc99aa0, [0, 0.2, 0.26]),
    ];
  }
}

export class Figure {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private arm = new THREE.Group();
  private offArm = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group }[] = [];
  private pupils: THREE.Mesh;
  private eyes: THREE.Group;
  private cloth: THREE.Object3D[] = [];
  private shadow: THREE.Mesh;

  private t = Math.random() * 9;
  private swingT = 1;
  private overhead = false;
  private side = 1;
  private sideNow = 1;
  private stride = 0;
  private back = 0;
  private raise = 0;
  private lift = 0;
  private slump = 0;
  private lean = 0;
  mood: Mood = 'play';

  /** `facing` = -1 olha para o fundo (jogador), 1 olha para nós. */
  constructor(kind: Kind, private facing: number, private hand: number) {
    const look = LOOK[kind];
    this.root.scale.setScalar(look.scale);
    const front = new THREE.Group(); // tudo que tem frente e costas
    front.rotation.y = facing > 0 ? 0 : Math.PI;
    this.body.add(front);
    this.root.add(this.body);
    front.add(solid(torso(kind)));

    this.head.position.y = NECK;
    this.head.add(solid(face(kind)));
    this.eyes = new THREE.Group();
    const eyeY = kind === 'count' ? 0.36 : 0.27, r = 0.105;
    const white = new THREE.MeshBasicMaterial({ color: kind === 'scarecrow' ? 0xffd98a : 0xffffff });
    const lids = new THREE.MeshBasicMaterial({ color: 0x0b0616 });
    this.pupils = new THREE.Mesh(new Ball(0.034, 8, 6), lids);
    const pupil2 = new THREE.Mesh(this.pupils.geometry, lids);
    for (const s of [-1, 1]) {
      const size = kind === 'digger' && s > 0 ? 0.8 : 1;
      const rim = new THREE.Mesh(new Ball(r * size + 0.016, 14, 10), lids), eye = new THREE.Mesh(new Ball(r * size, 14, 10), white);
      rim.position.set(s * 0.115, eyeY, 0.165);
      eye.position.set(s * 0.115, eyeY, 0.185);
      this.eyes.add(rim, eye);
    }
    this.pupils.position.set(-0.115, eyeY, 0.28);
    pupil2.position.set(0.23, 0, 0);
    this.pupils.add(pupil2);
    this.eyes.add(this.pupils);
    this.head.add(this.eyes);
    front.add(this.head);

    for (const s of [-1, 1]) {
      const hip = new THREE.Group(), knee = new THREE.Group();
      hip.position.set(s * 0.09, HIP, 0);
      knee.position.y = -0.48;
      hip.add(solid([part(taper([[0, 0, 0], [0.01 * s, -0.24, 0.02], [0, -0.48, 0]], 0.06, 0.042), look.trousers)], 0.014), knee);
      knee.add(solid([
        part(taper([[0, 0, 0], [0, -0.22, -0.015], [0, -0.46, 0]], 0.042, 0.032), look.trousers),
        part(new Ball(0.075, 10, 7), look.shoe, [0, -0.48, 0.07], [0, 0, 0], [0.85, 0.6, 1.9]),
      ], 0.014));
      front.add(hip);
      this.legs.push({ hip, knee });
    }

    // Braço da raquete: aponta para +x e gira em torno do ombro, junto com ela.
    const strings: THREE.BufferGeometry[] = [];
    for (const d of [-0.1, -0.035, 0.035, 0.1]) {
      strings.push(part(new THREE.BoxGeometry(0.008, 0.3, 0.006), look.racket, [0.97 + d * 1.2, 0, 0]));
      strings.push(part(new THREE.BoxGeometry(0.38, 0.008, 0.006), look.racket, [0.97, d, 0]));
    }
    this.arm.position.y = SHOULDER;
    this.arm.add(solid([
      part(taper([[0.08, 0, 0], [0.28, -0.07, 0], [0.5, 0, 0]], 0.05, 0.034), look.sleeve),
      part(new Ball(0.055, 9, 7), look.skin, [0.53, 0, 0]),
      part(new Cyl(0.02, 0.024, 0.28, 7), 0x2a1a10, [0.65, 0, 0], [0, 0, Math.PI / 2]),
      part(new Ring(0.18, 0.022, 6, 22), look.racket, [0.97, 0, 0], [0, 0, 0], [1.15, 1, 1]),
    ], 0.014), new THREE.Mesh(solid(strings, 0).geometry, new THREE.MeshBasicMaterial({ color: look.racket, transparent: true, opacity: 0.55 })));
    this.body.add(this.arm);

    this.offArm.position.y = SHOULDER;
    this.offArm.add(solid([
      part(taper([[0.1, 0, 0], [0.32, -0.05, 0], [0.56, 0.03, 0]], 0.048, 0.03), look.sleeve),
      part(new Ball(0.052, 9, 7), look.skin, [0.6, 0.03, 0]),
    ], 0.014));
    this.body.add(this.offArm);

    // Panos que balançam: ponta do cachecol, capa.
    if (kind === 'hero') {
      const tail = new THREE.Group();
      tail.position.set(0.06, 1.55, -0.12);
      tail.add(solid([part(taper([[0, 0, 0], [0.03, -0.16, -0.12], [0, -0.42, -0.16], [0.03, -0.62, -0.24]], 0.06, 0.045), 0xff8f5a, [0, 0, 0], [0, 0, 0], [1, 1, 0.7])], 0.014));
      front.add(tail);
      this.cloth.push(tail);
    }
    if (kind === 'count') {
      const cape = new THREE.Group();
      cape.position.y = 1.52;
      const g = new THREE.CylinderGeometry(0.15, 0.5, 1.32, 16, 4, true, Math.PI * 0.42, Math.PI * 1.16);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.65) p.setY(i, p.getY(i) + Math.abs(Math.sin(i * 1.571)) * 0.13);
      g.computeVertexNormals();
      cape.add(solid([part(g, 0x8c1f45, [0, -0.66, -0.02])]));
      front.add(cape);
      this.cloth.push(cape);
    }

    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), new THREE.MeshBasicMaterial({ color: 0x05020c, transparent: true, opacity: 0.45, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.025;
    this.root.add(this.shadow);
  }

  /** Lado da tela em que o golpe acontece: 1 = direita. */
  prepare(side: number) { this.side = side; }
  swing(stroke: Stroke, overhead = false) {
    this.side = -this.facing * this.hand * (stroke === 'forehand' ? 1 : -1);
    if (overhead) this.side = -this.facing * this.hand;
    this.sideNow = this.side;
    this.overhead = overhead;
    this.swingT = 0;
  }

  /** `ready`: a bola vem para cá; `toss`: vai sacar; `ballX`/`ballY`: para onde olhar e bater. */
  update(r: Runner, dt: number, o: { ready: boolean; toss: boolean; ballX: number; ballY: number }) {
    this.t += dt;
    const ease = (from: number, to: number, rate: number) => from + (to - from) * Math.min(1, dt * rate);
    const speed = Math.hypot(r.vx, r.vz);
    const run = Math.min(1, speed / 4);
    this.stride += speed * dt * 2.6;
    this.swingT = Math.min(1, this.swingT + dt / 0.36);
    this.back = ease(this.back, o.ready ? 1 : 0, 7);
    this.raise = ease(this.raise, o.toss ? 1 : 0, 6);
    this.lift = ease(this.lift, this.mood === 'cheer' ? 1 : 0, 8);
    this.slump = ease(this.slump, this.mood === 'sad' ? 1 : 0, 5);
    this.lean = ease(this.lean, r.vx, 8);
    this.sideNow = ease(this.sideNow, this.side, 9);

    const hop = this.lift * Math.abs(Math.sin(this.t * 7)) * 0.28;
    const bob = Math.abs(Math.sin(this.stride)) * 0.07 * run + Math.sin(this.t * 2.2) * 0.012;
    // Afasta o desenho da bola o bastante para ela bater na raquete, e não no braço.
    const reach = (0.97 * this.root.scale.x - 0.75) * Math.max(this.back, this.overhead ? 0 : 1 - this.swingT);
    this.root.position.set(r.x - this.sideNow * reach, 0, r.z);
    this.body.position.y = hop + bob - this.back * 0.05 - this.slump * 0.06;
    this.body.rotation.z = -this.lean * 0.035;
    this.shadow.scale.setScalar(1 - hop);

    this.legs.forEach(({ hip, knee }, i) => {
      const a = this.stride + i * Math.PI;
      const crouch = this.back * 0.22 * (1 - run) + this.slump * 0.2;
      hip.rotation.x = -Math.sin(a) * 0.75 * run - crouch;
      hip.rotation.z = (i ? 1 : -1) * (0.07 + this.back * 0.12);
      knee.rotation.x = Math.max(0, Math.cos(a)) * 1.1 * run + crouch * 2;
    });

    // Lá de trás → cruza pela frente do corpo.
    const e = 1 - (1 - this.swingT) ** 3;
    const active = this.swingT < 1;
    const fwd = -this.facing;
    const base = ((1 - this.sideNow) / 2) * Math.PI * fwd;
    const down = Math.asin(Math.max(-0.75, Math.min(0.5, (o.ballY / this.root.scale.y - SHOULDER) / 0.95)));
    if (active && this.overhead) {
      this.arm.rotation.y = base + fwd * this.side * (0.3 + e * 1.1);
      this.arm.rotation.z = 1.45 - e * 2;
    } else {
      const sweep = active ? e * 2.9 - 0.9 : this.back * -0.9;
      this.arm.rotation.y = base + fwd * sweep * this.side;
      this.arm.rotation.z = active ? down * Math.sin(Math.min(1, this.swingT * 2.2) * Math.PI * 0.5) : 0.3 * (1 - this.back) + this.raise * 1.1 + this.lift * 1.0 - this.slump * 1.35;
    }
    // O corpo gira junto com o golpe.
    this.body.rotation.y = fwd * this.side * (active ? (e - 0.35) * 0.7 * (1 - this.swingT) : -this.back * 0.3);

    this.offArm.rotation.y = Math.PI * (1 - (1 - this.sideNow) / 2) * fwd + fwd * -this.sideNow * (0.5 * this.back);
    this.offArm.rotation.z = -1.05 + Math.sin(this.stride) * 0.3 * run + this.back * 0.75 + this.raise * 1.9 + this.lift * 2.0 - this.slump * 0.3;

    const look = Math.max(-0.7, Math.min(0.7, (o.ballX - r.x) * 0.09));
    this.head.rotation.y = this.facing * look;
    this.head.rotation.x = this.slump * 0.6 - this.raise * 0.4;
    this.head.rotation.z = Math.sin(this.t * 1.3) * 0.04 - this.lift * Math.sin(this.t * 7) * 0.15;
    this.pupils.position.x = -0.115 + look * 0.05;
    this.eyes.scale.y = this.t % 3.7 < 0.11 ? 0.1 : 1;
    this.eyes.position.y = this.eyes.scale.y < 1 ? 0.25 : 0;

    for (const c of this.cloth) {
      c.rotation.x = Math.sin(this.t * 2.6) * 0.06 + run * 0.35 + (active ? 0.3 * (1 - this.swingT) : 0);
      c.rotation.z = -this.facing * this.lean * 0.07 + Math.sin(this.t * 1.9) * 0.05;
    }
  }
}
