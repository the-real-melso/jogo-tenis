import * as THREE from 'three';
import type { Hand } from '../body';
import type { Stroke } from '../swing';
import { BALL_GREEN, disposeScene, glow } from './art';
import { Figure } from './characters';
import type { Match } from './match';
import type { RivalId } from './rivals';
import { Sparks, World } from './world';

/** A bola é desenhada maior que a real para ser vista a 2 m da tela. */
const BALL_SIZE = 0.16;
const TRAIL = 14;
const FOV = 44;

export function lights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0xcfc4ff, 0x5a4490, 2.1));
  const moon = new THREE.DirectionalLight(0xfff0d0, 2.2);
  moon.position.set(9, 13, 7);
  scene.add(moon);
}

export class View {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 2, 0.1, 160);
  private world = new World();
  private sparks = new Sparks();
  private ball: THREE.Mesh;
  private halo = glow('rgba(182,255,60,.55)', 1.25);
  private shadow: THREE.Mesh;
  private trail: THREE.Mesh[] = [];
  private me: Figure;
  private cpu: Figure;
  private shake = 0;
  private flash = 0;
  private camX = 0;
  /** Resolução do desenho; cai sozinha se o aparelho não der conta. */
  private quality = Math.min(devicePixelRatio, 1.75);
  private slow = 0;

  constructor(canvas: HTMLCanvasElement, hand: Hand, rival: RivalId) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.scene.background = new THREE.Color(0x120c2c);
    this.scene.fog = new THREE.Fog(0x4a3580, 34, 105);
    lights(this.scene);

    const basic = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, fog: false });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_SIZE, 18, 12), basic(BALL_GREEN));
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(BALL_SIZE * 1.3, 18), basic(0x05020c, 0.6));
    this.shadow.rotation.x = -Math.PI / 2;
    for (let i = 0; i < TRAIL; i++) this.trail.push(new THREE.Mesh(this.ball.geometry, basic(BALL_GREEN, 0.4 * (1 - i / TRAIL))));
    this.me = new Figure('hero', -1, hand === 'right' ? 1 : -1);
    this.cpu = new Figure(rival, 1, 1);
    this.scene.add(this.world.root, this.sparks.mesh, this.ball, this.halo, this.shadow, ...this.trail, this.me.root, this.cpu.root);
  }

  hit(by: 'me' | 'cpu', stroke: Stroke, power: number, serve: boolean, at: { x: number; y: number; z: number }) {
    this[by].swing(stroke, serve);
    this.sparks.burst(at, by === 'me' ? 12 : 6, true);
    this.flash = 1;
    if (by === 'me') this.shake = 0.05 + 0.1 * power;
  }
  whiff(stroke: Stroke) { this.me.swing(stroke); }
  bounce(at: { x: number; y: number; z: number }) { this.sparks.burst(at, 7, false); }
  mood(winner: 'me' | 'cpu' | null) {
    this.me.mood = !winner ? 'play' : winner === 'me' ? 'cheer' : 'sad';
    this.cpu.mood = !winner ? 'play' : winner === 'cpu' ? 'cheer' : 'sad';
  }

  render(m: Match, dt: number) {
    this.adapt(dt);
    this.resize();
    const { p } = m.ball;
    if (m.phase === 'serve') this.mood(null);
    if (m.side) this.me.prepare(m.stance);
    const coming = (who: 'me' | 'cpu') => m.phase === 'rally' && m.receiver === who && Math.sign(p.z) === (who === 'me' ? 1 : -1);
    if (coming('cpu') && m.contact) this.cpu.prepare(m.contact.x > m.cpu.x ? 1 : -1);
    const pose = (who: 'me' | 'cpu') => ({ ready: coming(who), toss: m.phase === 'serve' && m.score.server === who && p.y > 1.5, ballX: p.x, ballY: p.y });
    this.me.update(m.me, dt, pose('me'));
    this.cpu.update(m.cpu, dt, pose('cpu'));
    this.world.update(dt, p);
    this.sparks.update(dt);

    if (this.ball.position.distanceTo(p as THREE.Vector3) > 3) this.trail.forEach((t) => t.position.copy(p as THREE.Vector3));
    for (let i = TRAIL - 1; i > 0; i--) this.trail[i].position.lerp(this.trail[i - 1].position, Math.min(1, dt * 60));
    this.trail[0].position.copy(this.ball.position);
    this.trail.forEach((t, i) => t.scale.setScalar(0.85 * (1 - i / TRAIL)));
    this.ball.position.set(p.x, Math.max(p.y, BALL_SIZE), p.z);
    this.halo.position.copy(this.ball.position);
    this.flash = Math.max(0, this.flash - dt * 5);
    // Do outro lado da quadra a bola cresce um pouco, para não sumir na tela pequena.
    this.ball.scale.setScalar(1 + this.flash * 0.7 + Math.max(0, -p.z) * 0.03);
    this.shadow.position.set(p.x, 0.03, p.z);
    this.shadow.scale.setScalar(1 + p.y * 0.25);

    this.shake = Math.max(0, this.shake - dt * 0.6);
    const jolt = () => (Math.random() - 0.5) * this.shake;
    this.camX += (m.me.x * 0.35 - this.camX) * Math.min(1, dt * 5);
    this.camera.position.set(this.camX + jolt(), 5.9 + jolt(), 23.2);
    this.camera.lookAt(this.camX * 0.55, 0.9, 2);
    this.renderer.render(this.scene, this.camera);
  }

  /** Uns 2 s seguidos abaixo de ~36 quadros/s reduzem a resolução um degrau. */
  private adapt(dt: number) {
    if (!dt) return;
    this.slow = Math.max(0, this.slow + (dt > 0.028 ? dt : -dt * 2));
    if (this.slow < 2 || this.quality <= 0.75) return;
    this.quality = Math.max(0.75, this.quality * 0.8);
    this.slow = 0;
  }

  private resize() {
    const el = this.renderer.domElement;
    const w = el.clientWidth, h = el.clientHeight;
    const ratio = this.quality;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (!w || !h || (size.x === w && size.y === h && this.renderer.getPixelRatio() === ratio)) return;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Em pé, abre o ângulo para a quadra caber na largura.
    this.camera.fov = w / h > 1.3 ? FOV : Math.min(80, FOV * (1.3 / (w / h)));
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    disposeScene(this.scene);
    this.renderer.dispose();
  }
}
