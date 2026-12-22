import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const INK = 0x0b0616;
export const BALL_GREEN = 0xb6ff3c;

let steps: THREE.DataTexture | null = null;
/** Três tons chapados de luz: o jeito de desenho animado. */
function gradient() {
  if (!steps) {
    steps = new THREE.DataTexture(new Uint8Array([95, 175, 255]), 3, 1, THREE.RedFormat);
    steps.needsUpdate = true;
  }
  return steps;
}
export const toon = () => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient(), side: THREE.DoubleSide });

/** Casca virada do avesso e um pouco maior: vira o contorno preto. */
function outline(thickness: number) {
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${thickness.toFixed(4)};`);
  };
  m.customProgramCacheKey = () => `outline${thickness}`;
  return m;
}

type V3 = [number, number, number];
/** Peça pintada e posicionada, pronta para juntar com outras. */
export function part(g: THREE.BufferGeometry, color: number, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1]) {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  out.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  const c = new THREE.Color(color);
  const n = out.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return out;
}

/** Junta as peças numa malha só, com contorno. */
export function solid(parts: THREE.BufferGeometry[], line = 0.018): THREE.Mesh {
  const g = mergeGeometries(parts);
  const m = new THREE.Mesh(g, toon());
  if (line) m.add(new THREE.Mesh(g, outline(line)));
  return m;
}

/** Tubo que afina ao longo de uma curva: galhos, pernas, braços, cachecol. */
export function taper(points: V3[], r0: number, r1: number, seg = 8, around = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, seg, 1, around);
  const pos = g.attributes.position;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    const r = r0 + (r1 - r0) * (i / seg);
    for (let j = 0; j <= around; j++) {
      const k = i * (around + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Mancha de luz redonda e suave. */
export function glow(color: string, size: number, opacity = 1) {
  const map = canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size);
  return s;
}

/** Libera tudo o que a cena usava. */
export function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const { geometry, material } = o as THREE.Mesh;
    geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
}
