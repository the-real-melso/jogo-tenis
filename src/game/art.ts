import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { photoInfo, photos, type Photo } from './photos';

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
/** Cor da névoa acesa pela lua. Vale para os materiais compilados depois: chamar antes de montar a cena. */
export function setHaze(c: [number, number, number]) {
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogD = length(vFogRay);
  float fogF = 1.0 - exp(-fogDensity * fogDensity * fogD * fogD);
  float fogM = 0.85 * pow(max(dot(vFogRay / fogD, ${glslVec(MOON)}), 0.0), 9.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, vec3(${c.map((v) => v.toFixed(4)).join(', ')}), fogM), fogF);
#endif`;
}
setHaze([0.42, 0.235, 0.17]);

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
  /** Pano que se mexe: o desenho vem do atributo `rest`, não da posição. */
  cloth?: boolean;
  /** Pele: a luz atravessa um pouco na borda da sombra. */
  skin?: boolean;
  /** Brilho aveludado de tecido visto de lado. */
  sheen?: number;
  /** Material fotografado, quando baixado. `top` = projetado de cima; `tri` = dos três lados. `tint` substitui o de cima e recebe
   *  também `ph` (cor da foto) e `tone` (a foto dividida pela sua média, para tingir). */
  photo?: { name: Photo; how: 'top' | 'tri'; size?: number; strength?: number; tint: string; bump?: string };
  vertexColors?: boolean;
}

/** Material físico cujo relevo e desgaste são calculados na superfície, sem imagens. */
export function surface(s: Surface, q: Quality): THREE.MeshStandardMaterial {
  const o = { color: s.color, roughness: s.rough ?? 0.85, metalness: s.metal ?? 0, side: s.double ? THREE.DoubleSide : THREE.FrontSide, vertexColors: !!s.vertexColors };
  const m = q === 'high' && s.sheen ? new THREE.MeshPhysicalMaterial({ ...o, sheen: s.sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(s.color).lerp(new THREE.Color(0xffffff), 0.35) }) : new THREE.MeshStandardMaterial(o);
  const kit = q === 'high' ? photos() : null, ph = kit && s.photo ? s.photo : null;
  const bump = q === 'high' ? (ph ? ph.bump : s.bump) : undefined; // com foto, só as dobras grandes
  const tint = ph ? ph.tint : s.tint;
  const shot = ph ? photoCode(ph) : '';
  // Inclinação da foto somada à do relevo calculado; as duas viram a mesma perturbação da normal.
  const slope = (d: string) => [bump && `${d}(h)`, ph && `dot(phG, ${d}(vRest))`].filter(Boolean).join(' + ');
  m.onBeforeCompile = (sh) => {
    if (ph) { sh.uniforms.phMap = { value: kit!.tex[ph.name].map }; sh.uniforms.phRelief = { value: kit!.tex[ph.name].relief }; }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest, vRestN;${s.cloth ? 'attribute vec3 rest;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = ${s.cloth ? 'rest' : 'position'}; vRestN = ${s.cloth ? 'vec3(0.0, 0.0, 1.0)' : 'normal'};`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest, vRestN;\n${NOISE}\n${shot}\n${bump ? `float heightAt(vec3 p){ return ${bump}; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${tint ? `{ vec3 p = vRest; vec3 c = diffuseColor.rgb; float r = roughnessFactor; ${ph ? 'takePhoto(p); vec3 ph = phC, tone = phC / phMean; r = phR;' : ''} ${tint} diffuseColor.rgb = c; roughnessFactor = clamp(r, 0.05, 1.0); }` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${bump || ph ? `{
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
        ${bump ? 'float h = heightAt(vRest);' : ''}
        // Longe demais o relevo vira chuvisco: some aos poucos.
        float keep = ${ph && !bump ? '1.0' : '1.0 - smoothstep(0.012, 0.05, length(fwidth(vRest)))'};
        vec3 r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1) * faceDirection;
        normal = normalize(abs(det) * normal - sign(det) * keep * ((${slope('dFdx')}) * r1 + (${slope('dFdy')}) * r2));
      }` : ''}`);
    if (s.skin && q === 'high') sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float w = dot(normal, directionalLights[0].direction);
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(0.60, 0.20, 0.13) * smoothstep(-0.55, 0.05, w) * smoothstep(0.55, 0.0, w) * 0.16; }`);
  };
  m.customProgramCacheKey = () => `${bump ?? ''}|${tint ?? ''}|${shot}|${!!s.cloth}|${!!s.skin}`;
  return m;
}

/** Lê a foto em `p`: enche `phC` (cor), `phR` (aspereza) e `phG` (inclinação do relevo). */
function photoCode({ name, how, size, strength = 1 }: NonNullable<Surface['photo']>) {
  const i = photoInfo(name), k = (1 / (size ?? i.size)).toFixed(4);
  return `uniform sampler2D phMap, phRelief;
  const vec3 phMean = vec3(${i.mean.join(', ')});
  vec3 phC, phG; float phR;
  void shot(vec2 uv, float w, vec3 U, vec3 V){
    phC += texture2D(phMap, uv).rgb * w;
    vec3 n = texture2D(phRelief, uv).rgb;
    vec2 g = n.xy * 2.0 - 1.0; g /= -max(sqrt(max(1.0 - dot(g, g), 0.0)), 0.35);
    phG += (U * g.x + V * g.y) * w * ${strength.toFixed(2)}; phR += n.z * w;
  }
  void takePhoto(vec3 p){
    phC = phG = vec3(0.0); phR = 0.0;
    ${how === 'top' ? `// Duas leituras em tamanhos e ângulos diferentes escondem a repetição.
    float m = smoothstep(0.42, 0.58, fbm(p * 0.35 + 5.0));
    vec2 a = p.xz * ${k} * vec2(1.0, -1.0), b = mat2(0.819, 0.574, -0.574, 0.819) * a * 0.83 + 0.37;
    shot(a, 1.0 - m, vec3(1,0,0), vec3(0,0,-1)); shot(b, m, vec3(0.819,0,0.574).xyz, vec3(0.574,0,-0.819));` : `
    vec3 w = pow(abs(normalize(vRestN)), vec3(4.0)); w /= w.x + w.y + w.z;
    vec3 q = p * ${k};
    shot(q.zy, w.x, vec3(0,0,1), vec3(0,1,0)); shot(q.xz, w.y, vec3(1,0,0), vec3(0,0,1)); shot(q.xy, w.z, vec3(1,0,0), vec3(0,1,0));`}
  }`;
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
