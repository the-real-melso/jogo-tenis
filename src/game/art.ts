import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BALL_GREEN = 0xb6ff3c;
/** Direção da lua, baixa e atrás do adversário. */
export const MOON = new THREE.Vector3(0.31, 0.075, -1).normalize();
export type V3 = [number, number, number];
export type Quality = 'high' | 'low';

const glslVec = (v: THREE.Vector3) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

// Névoa que acende na direção da lua: é o que separa os planos da cena.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogRay;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor;\n varying vec3 vFogRay;\n uniform float fogDensity;\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogD = length(vFogRay);
  float fogF = 1.0 - exp(-fogDensity * fogDensity * fogD * fogD);
  float fogM = 0.85 * pow(max(dot(vFogRay / fogD, ${glslVec(MOON)}), 0.0), 9.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, vec3(0.42, 0.235, 0.17), fogM), fogF);
#endif`;

export const NOISE = `
float hash31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;

interface Surface {
  color: number;
  rough?: number;
  metal?: number;
  /** GLSL: altura em metros no ponto `p`. */
  bump?: string;
  /** GLSL: altera `c` (cor) e `r` (aspereza) a partir de `p`. */
  tint?: string;
  double?: boolean;
  vertexColors?: boolean;
}

/** Material físico cujo relevo e desgaste são calculados na superfície, sem imagens. */
export function surface(s: Surface, q: Quality): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: s.color, roughness: s.rough ?? 0.85, metalness: s.metal ?? 0, side: s.double ? THREE.DoubleSide : THREE.FrontSide, vertexColors: !!s.vertexColors });
  const bump = q === 'high' ? s.bump : undefined;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${NOISE}\n${bump ? `float heightAt(vec3 p){ return ${bump}; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${s.tint ? `{ vec3 p = vRest; vec3 c = diffuseColor.rgb; float r = roughnessFactor; ${s.tint} diffuseColor.rgb = c; roughnessFactor = clamp(r, 0.05, 1.0); }` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${bump ? `{
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
        float h = heightAt(vRest);
        // Longe demais o relevo vira chuvisco: some aos poucos.
        float keep = 1.0 - smoothstep(0.012, 0.05, length(fwidth(vRest)));
        vec3 r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1) * faceDirection;
        normal = normalize(abs(det) * normal - sign(det) * keep * (dFdx(h) * r1 + dFdy(h) * r2));
      }` : ''}`);
  };
  m.customProgramCacheKey = () => `${bump ?? ''}|${s.tint ?? ''}`;
  return m;
}

/** Peça posicionada, pronta para juntar com outras; a cor só importa em materiais com `vertexColors`. */
export function part(g: THREE.BufferGeometry, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1], color = 0xffffff) {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  out.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  const c = new THREE.Color(color), n = out.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return out;
}

export function merged(parts: THREE.BufferGeometry[], material: THREE.Material, shadow = true) {
  const m = new THREE.Mesh(mergeGeometries(parts), material);
  m.castShadow = m.receiveShadow = shadow;
  return m;
}

/** Tubo que afina ao longo de uma curva: galhos, mechas, postes. */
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
    g.addColorStop(0.3, color.replace(/[\d.]+\)$/, '.28)'));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size);
  return s;
}

/** Libera tudo o que a cena usava. */
export function disposeScene(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const { geometry, material } = o as THREE.Mesh;
    geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
    if (o instanceof THREE.DirectionalLight) o.shadow.dispose();
  });
}
