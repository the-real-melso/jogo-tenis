import * as THREE from 'three';
import type { Hand } from '../body';
import type { Stroke } from '../swing';
import { BALL_GREEN, disposeScene, glow, type Quality } from './art';
import { Figure } from './characters';
import { Machine } from './machine';
import type { Kind } from './match';
import type { Scene } from './replay';
import type { FoeId } from './rivals';
import { DESKTOP } from '../util';
import type { Vec } from './physics';
import type { Target } from './training';
import { releasePhotos } from './photos';
import { Post } from './post';
import { makeSky } from './sky';
import { Sparks, World } from './world';

/** A bola é desenhada maior que a real para ser vista a 2 m da tela. */
const BALL_SIZE = 0.16;
const TRAIL = 14;
const FOV = 44;
/** O que este aparelho aguentou na última partida: a próxima já começa daí, sem engasgar de novo. */
const learned = { quality: 0, plain: false, capped: false };

export class View {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 2, 0.3, 400);
  private world: World;
  private sky: ReturnType<typeof makeSky>;
  private post: Post | null = null;
  private moon = new THREE.DirectionalLight(0xffc08a, 2.5);
  private sparks = new Sparks();
  private ball: THREE.Mesh;
  private halo = glow('rgba(182,255,60,.55)', 1.25);
  private shadow: THREE.Mesh;
  private trail: THREE.Mesh[] = [];
  private me: Figure;
  private cpu: Figure | Machine;
  private ring = new THREE.Group();
  private shake = 0;
  private flash = 0;
  private camX = 0;
  private fov = FOV;
  /** Resolução do desenho; cai sozinha se o aparelho não der conta. */
  private quality = learned.quality || (DESKTOP ? Math.min(devicePixelRatio, 2, Math.sqrt(6e6 / (innerWidth * innerHeight))) : Math.min(devicePixelRatio, 1.75));
  /** Abaixo desta resolução compensa mais tirar os efeitos. Num monitor comum a escala já começa em 1. */
  private readonly floor = Math.min(1, devicePixelRatio * 0.7);
  private slow = 0;
  private steady = 0; // s seguidos travado em 30 quadros/s
  private before = 0; // resolução antes da primeira queda, se ela foi por isso
  private effects = false;

  constructor(canvas: HTMLCanvasElement, hand: Hand, foe: FoeId, q: Quality) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const { renderer: r, scene, moon } = this;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.3;
    this.sky = makeSky(r, q === 'high');
    scene.environment = this.sky.env;
    scene.environmentIntensity = 1.9;
    scene.fog = new THREE.FogExp2(0x141325, 0.0125);
    this.world = new World(q);
    // A luz vem do lado da lua, só que mais alta que ela, para as sombras caberem na quadra.
    moon.position.set(11, 14, -26);
    const front = new THREE.DirectionalLight(q === 'high' ? 0xa9b4e6 : 0x93a9ff, q === 'high' ? 1.05 : 0.95);
    front.position.set(-9, 12, 20);
    scene.add(this.sky.dome, moon, front);
    if (q === 'high') {
      r.shadowMap.enabled = moon.castShadow = true;
      r.shadowMap.type = THREE.PCFShadowMap;
      moon.shadow.mapSize.setScalar(DESKTOP ? 4096 : 2048);
      moon.shadow.bias = -0.0006;
      moon.shadow.normalBias = 0.035;
      moon.shadow.radius = 3;
      Object.assign(moon.shadow.camera, { left: -17, right: 17, top: 17, bottom: -15, near: 5, far: 62 });
      this.effects = true;
      if (learned.plain) moon.castShadow = false;
      else this.post = new Post();
    }

    const basic = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, fog: false });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_SIZE, 18, 12), basic(BALL_GREEN));
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(BALL_SIZE * 1.3, 18), basic(0x05020c, 0.6));
    this.shadow.rotation.x = -Math.PI / 2;
    for (let i = 0; i < TRAIL; i++) this.trail.push(new THREE.Mesh(this.ball.geometry, basic(BALL_GREEN, 0.4 * (1 - i / TRAIL))));
    if (q === 'high') (this.ball.material as THREE.MeshBasicMaterial).color.setRGB(0.26, 1.1, 0.02); // o tratamento de filme puxa para o amarelo
    else for (const b of [this.ball, ...this.trail]) (b.material as THREE.MeshBasicMaterial).toneMapped = false;
    this.me = new Figure('hero', -1, hand === 'right' ? 1 : -1, q);
    this.cpu = foe === 'machine' ? new Machine(q) : new Figure(foe, 1, 1, q);
    // Alvo do treino: âmbar, para o verde continuar sendo só da bola.
    for (const [r0, r1, o] of [[0.9, 1, 0.95], [0.42, 0.5, 0.7], [0, 1, 0.16]]) this.ring.add(new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48).rotateX(-Math.PI / 2), basic(0xffa63a, o)));
    this.ring.position.y = 0.035;
    this.ring.visible = false;
    this.scene.add(this.world.root, this.sparks.mesh, this.ball, this.halo, this.shadow, ...this.trail, this.me.root, this.cpu.root, this.ring);
  }

  hit(by: 'me' | 'cpu', stroke: Stroke, power: number, kind: Kind, spin: number, at: { x: number; y: number; z: number }) {
    const smash = kind === 'smash';
    this[by].swing(stroke, smash || kind === 'serve');
    this.sparks.burst(at, smash ? 24 : by === 'me' ? 12 : 6, true);
    this.flash = 1;
    if (by === 'me') this.shake = smash ? 0.26 : 0.05 + 0.1 * power;
    // O rastro conta o efeito: quente = topspin, frio = slice.
    for (const t of this.trail) (t.material as THREE.MeshBasicMaterial).color.setHex(spin > 0.1 ? 0xffb03a : spin < -0.1 ? 0x58c8ff : BALL_GREEN);
  }
  target(t: Target | null) {
    this.ring.visible = !!t;
    if (t) { this.ring.position.x = t.x; this.ring.position.z = t.z; this.ring.scale.set(t.r, 1, t.r); }
  }
  whiff(stroke: Stroke) { this.me.swing(stroke); }
  bounce(at: { x: number; y: number; z: number }) { this.sparks.burst(at, 7, false); }
  mood(winner: 'me' | 'cpu' | null) {
    this.me.mood = !winner ? 'play' : winner === 'me' ? 'cheer' : 'sad';
    this.cpu.mood = !winner ? 'play' : winner === 'cpu' ? 'cheer' : 'sad';
  }

  /** Para o relatório: resolução em uso e se os efeitos caíram. */
  get state() { return ` (${this.quality.toFixed(2)}x${this.moon.castShadow || !this.effects ? '' : ', sem efeitos'})`; }

  /** `shot` = câmera do replay; sem ela, a câmera do jogo. */
  render(m: Scene, dt: number, shot?: { from: Vec; to: Vec; fov: number }) {
    if (!shot) this.adapt(dt);
    this.resize();
    const { p } = m.ball, size = shot ? 0.6 : 1; // de perto, a bola do jogo pareceria um balão
    if (m.phase === 'serve') this.mood(null);
    if (m.side) this.me.prepare(m.stance);
    const coming = (who: 'me' | 'cpu') => m.phase === 'rally' && m.receiver === who && Math.sign(p.z) === (who === 'me' ? 1 : -1);
    if (coming('cpu') && m.contact) this.cpu.prepare(m.contact.x > m.cpu.x ? 1 : -1);
    const pose = (who: 'me' | 'cpu') => ({ ready: coming(who) && !m.high, toss: (m.phase === 'serve' && m.score.server === who && p.y > 1.5) || (coming(who) && m.high), ballX: p.x, ballY: p.y });
    this.me.update(m.me, dt, pose('me'));
    this.cpu.update(m.cpu, dt, pose('cpu'));
    this.world.update(dt, p);
    this.sparks.update(dt);

    if (this.ball.position.distanceTo(p as THREE.Vector3) > 3) this.trail.forEach((t) => t.position.copy(p as THREE.Vector3));
    for (let i = TRAIL - 1; i > 0; i--) this.trail[i].position.lerp(this.trail[i - 1].position, Math.min(1, dt * 60));
    this.trail[0].position.copy(this.ball.position);
    this.trail.forEach((t, i) => t.scale.setScalar(size * 0.85 * (1 - i / TRAIL)));
    this.ball.position.set(p.x, Math.max(p.y, BALL_SIZE), p.z);
    this.halo.position.copy(this.ball.position);
    this.flash = Math.max(0, this.flash - dt * 5);
    // Do outro lado da quadra a bola cresce um pouco, para não sumir na tela pequena.
    this.ball.scale.setScalar(size * (1 + this.flash * 0.7 + Math.max(0, -p.z) * 0.03));
    this.shadow.position.set(p.x, 0.03, p.z);
    this.shadow.scale.setScalar(1 + p.y * 0.25);

    this.shake = Math.max(0, this.shake - dt * 0.6);
    const jolt = () => (Math.random() - 0.5) * this.shake;
    this.camX += (m.me.x * 0.35 - this.camX) * Math.min(1, dt * 5);
    this.camera.position.set(this.camX + jolt(), 5.2 + jolt(), 23.4);
    this.camera.lookAt(this.camX * 0.55, 0.95, 2);
    if (shot) {
      this.camera.position.set(shot.from.x + jolt(), shot.from.y + jolt(), shot.from.z);
      this.camera.lookAt(shot.to.x, shot.to.y, shot.to.z);
    }
    // Em pé, o replay abre o mesmo tanto que a câmera do jogo.
    const fov = shot ? Math.min(80, (shot.fov * this.fov) / FOV) : this.fov;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    if (this.post) this.post.render(this.renderer, this.scene, this.camera, dt);
    else this.renderer.render(this.scene, this.camera);
  }

  /** Uns 2 s seguidos abaixo de ~36 quadros/s reduzem a resolução um degrau. */
  private adapt(dt: number) {
    if (!dt) return;
    const at30 = dt > 0.031 && dt < 0.036;
    this.steady = at30 ? this.steady + dt : 0;
    if (learned.capped && at30) return;
    this.slow = Math.max(0, this.slow + (dt > 0.028 ? dt : -dt * 2));
    if (this.slow < 2) return;
    this.slow = 0;
    // O modo de pouca energia do iPhone prende o jogo em 30: se baixar a resolução não muda nada, devolve a qualidade.
    if (this.steady > 1.5 && !this.before) this.before = this.quality;
    else if (this.steady > 1.5 && this.before > 0) { learned.capped = true; this.quality = learned.quality = this.before; return; }
    else this.before = -1;
    if (this.post && this.quality <= this.floor) {
      // Primeiro a resolução, depois as sombras e o tratamento de filme.
      this.post.dispose();
      this.post = null;
      this.moon.castShadow = false;
      learned.plain = true;
    } else this.quality = learned.quality = Math.max(0.75, this.quality * 0.8);
  }

  private resize() {
    const el = this.renderer.domElement;
    const w = el.clientWidth, h = el.clientHeight;
    const ratio = this.quality;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (!w || !h || (size.x === w && size.y === h && this.renderer.getPixelRatio() === ratio)) return;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    const px = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.post?.resize(px.x, px.y);
    this.camera.aspect = w / h;
    // Em pé, abre o ângulo para a quadra caber na largura.
    this.fov = this.camera.fov = w / h > 1.3 ? FOV : Math.min(80, FOV * (1.3 / (w / h)));
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    disposeScene(this.scene);
    this.post?.dispose();
    this.sky.dispose();
    releasePhotos();
    this.renderer.dispose();
  }
}
