import * as THREE from 'three';
import { canvasTexture, merged, NOISE, part, surface, taper, type Quality } from './art';
import { photos } from './photos';
import { COURT } from './physics';
import { rng } from './rng';

const { halfWidth: W, halfLength: L, service: S } = COURT;
/** Corredor de duplas: só pintura e espaço, o jogo vale como simples. */
export const DOUBLES = 5.485;
/** Chão livre em volta: meia largura, fundo e frente. */
export const FREE = { x: 9.6, back: -18.9, front: 22 };
/** Cores em luz linear, como vão para a conta do piso. */
export interface Paint { court: string; alley: string; out: string; around: 'cobble' | 'paint' | 'leaves'; aroundTint: string; plain: number; plainOut: string }

/** Caminho em ferradura em volta da quadra, da frente esquerda à frente direita: `s` de 0 a 1, `d` = metros para fora. Devolve também a direção que olha para a quadra. */
export const horseshoe = (half: number, back: number, round: number, front: number) => (s: number, d: number) => {
  const side = front - (back + round), arc = (Math.PI / 2) * round, rear = (half - round) * 2, all = side * 2 + arc * 2 + rear;
  let k = Math.min(1, Math.max(0, s)) * all;
  if (k < side) return { x: -half - d, z: front - k, face: Math.PI / 2 };
  k -= side;
  if (k < arc) { const a = k / round; return { x: -half + round - Math.cos(a) * (round + d), z: back + round - Math.sin(a) * (round + d), face: Math.PI / 2 - a }; }
  k -= arc;
  if (k < rear) return { x: -half + round + k, z: back - d, face: 0 };
  k -= rear;
  if (k < arc) { const a = k / round; return { x: half - round + Math.sin(a) * (round + d), z: back + round - Math.cos(a) * (round + d), face: -a }; }
  return { x: half + d, z: back + round + k - arc, face: -Math.PI / 2 };
};

/** O que todo cenário tem: piso, rede, névoa, morcegos e luzes que tremem. */
export abstract class Place {
  readonly root = new THREE.Group();
  protected rand = rng(1313); // sempre a mesma paisagem
  protected t = 0;
  protected wind = { value: 0 };
  protected bats: THREE.Group[] = [];
  protected lamps: { glow: THREE.Sprite; light?: THREE.PointLight }[] = [];
  protected dummy = new THREE.Object3D();
  constructor(protected q: Quality) {}

  protected r(a: number, b: number) { return a + this.rand() * (b - a); }
  /** O ponto acabou: a plateia reage. */
  cheer(_forMe: boolean) {}
  private board: { ctx: CanvasRenderingContext2D; map: THREE.CanvasTexture; shown: string } | null = null;

  protected floor(paint: Paint) {
    const lines = `
      float e = fwidth(p.x) + 0.004, f = fwidth(p.z) + 0.004;
      #define LINE(d, w, a) (1.0 - smoothstep((w) - (a) * 0.5, (w) + (a), abs(d)))
      float inX = step(abs(p.x), ${(W + 0.05).toFixed(3)}), inD = step(abs(p.x), ${(DOUBLES + 0.05).toFixed(3)}), inZ = step(abs(p.z), ${(L + 0.06).toFixed(3)});
      float ln = max(max(LINE(abs(p.x) - ${W.toFixed(3)}, 0.05, e), LINE(abs(p.x) - ${DOUBLES.toFixed(3)}, 0.05, e)) * inZ, LINE(abs(p.z) - ${L.toFixed(3)}, 0.065, f) * inD);
      ln = max(ln, LINE(abs(p.z) - ${S.toFixed(3)}, 0.05, f) * inX);
      ln = max(ln, LINE(p.x, 0.05, e) * step(abs(p.z), ${S.toFixed(3)}));
      ln = max(ln, LINE(p.x, 0.05, e) * step(${(L - 0.3).toFixed(3)}, abs(p.z)) * inZ);
      float single = inX, inside = inD * step(abs(p.z), ${L.toFixed(3)});`;
    const wide = FREE.x * 2, deep = FREE.front - FREE.back, mid = (FREE.front + FREE.back) / 2;
    if (photos()) {
      // Em volta, paralelepípedo molhado; no centro, um piso de cimento pintado, um dedo acima.
      const around = new THREE.Mesh(new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2).translate(0, 0.002, mid), surface({
        color: 0xffffff, photo: { name: paint.around, how: 'top', strength: 1.3, tint: paint.aroundTint },
      }, this.q));
      const X = DOUBLES + 0.36, Z = L + 0.42;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(X * 2, 0.05, Z * 2).translate(0, -0.008, 0), surface({
        color: 0xffffff, photo: { name: 'paint', how: 'top', strength: 1.1, tint: `float g = dot(tone, vec3(0.33)), n = fbm(p * 1.1);
          float worn = smoothstep(0.050, 0.004, ph.g - ph.r) * 0.85, side = step(0.0165, p.y);
          float wet = smoothstep(0.50, 0.62, fbm(p * 0.42 + 21.0));
          ${lines}
          vec3 bare = vec3(0.115, 0.108, 0.108) * (0.4 + g * 0.45), blue = mix(${paint.out}, mix(${paint.alley}, ${paint.court}, single), inside) * (0.45 + g * 0.6) * (0.7 + n * 0.6);
          c = mix(blue, bare, worn);
          c = mix(c, vec3(0.78, 0.76, 0.70) * (0.55 + 0.4 * min(g, 1.2)), ln * (0.96 - worn * 0.30));
          c = mix(vec3(0.05), c, side);
          r = mix(clamp(r + 0.12, 0.45, 1.0), 0.34, wet * (1.0 - worn * 0.5)); c *= 1.0 - wet * 0.18 * (1.0 - ln);` },
      }, this.q));
      around.receiveShadow = slab.receiveShadow = true;
      this.root.add(around, slab);
    } else this.root.add(this.paintedFloor(lines, paint, new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2).translate(0, 0.004, mid)));
  }
  private paintedFloor(lines: string, paint: Paint, g: THREE.BufferGeometry) {
    const m = new THREE.Mesh(g, surface({
      color: paint.plain, rough: 0.7,
      bump: 'fbm(p * 22.0) * 0.010 + smoothstep(0.03, 0.0, abs(fbm(p * 0.9 + 3.0) - 0.47)) * -0.02',
      // Pintura gasta, rachaduras, poças rasas; as linhas ficam retas e claras.
      tint: `float n = fbm(p * 0.8), g = fbm(p * 13.0), w = fbm(p * 2.6 + 9.0);
        ${lines}
        c = mix(${paint.plainOut}, c * mix(0.55, 1.0, single), inside);
        c *= 0.62 + g * 0.42 + n * 0.35;
        c = mix(c, vec3(0.085, 0.080, 0.085), smoothstep(0.60, 0.70, w) * 0.5);
        c *= 1.0 - smoothstep(0.022, 0.0, abs(fbm(p * 0.9 + 3.0) - 0.47)) * 0.6;
        float wet = smoothstep(0.50, 0.62, fbm(p * 0.42 + 21.0));
        c = mix(c, vec3(0.80, 0.77, 0.70) * (0.72 + g * 0.45), ln * (0.80 + smoothstep(0.7, 0.4, w) * 0.2));
        r = mix(r + g * 0.16, 0.50 + g * 0.14 - 0.20 * (1.0 - inside), wet); c *= 1.0 - wet * 0.22 * (1.0 - ln);`,
    }, this.q));
    m.receiveShadow = true;
    return m;
  }
  protected stone(color: number) {
    return surface({ color, rough: 0.92, bump: 'fbm(p * 8.0) * 0.05 + fbm(p * 40.0) * 0.006', tint: 'float a = fbm(p * 3.0), b = fbm(p * 14.0); c *= 0.45 + b; c = mix(c, vec3(0.055, 0.075, 0.030), smoothstep(0.50, 0.66, a) * 0.75);',
      photo: { name: 'rock', how: 'tri', strength: 1.4, tint: 'c = c * 0.9 * (0.25 + 0.75 * tone) * (0.55 + fbm(p * 2.0) * 0.9);' } }, this.q);
  }

  protected net() {
    const w = DOUBLES * 2 + 1.83;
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
  protected iron() { return surface({ color: 0x1d1a1c, rough: 0.5, metal: 0.75, bump: 'fbm(p * 30.0) * 0.006', tint: 'float a = fbm(p * 9.0); c = mix(c, vec3(0.17, 0.065, 0.028), smoothstep(0.46, 0.66, a)); r += smoothstep(0.46, 0.66, a) * 0.45;' }, this.q); }

  /** Morcegos e bancos de névoa. */
  protected air(dark = 'vec3(0.085, 0.080, 0.14)', lit = 'vec3(0.40, 0.24, 0.18)') {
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
            gl_FragColor = vec4(mix(${dark}, ${lit}, m), a * k);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      m.position.set(0, y, z);
      this.root.add(m);
    }
  }

  /** Placar de madeira no fundo, que mostra o jogo de verdade. */
  protected scoreboard(z: number, y: number) {
    const wood: THREE.BufferGeometry[] = [];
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
  /** Atualiza o placar do cenário, se houver um. */
  score(me: string, cpu: string) {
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

  update(dt: number, _ball: { x: number; z: number }) {
    this.t += dt;
    this.wind.value += dt;
    const { t } = this;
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
