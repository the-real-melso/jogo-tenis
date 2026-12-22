import * as THREE from 'three';
import type { Stroke } from '../swing';
import { canvasTexture, merged, NOISE, part, surface, taper, type Quality, type V3 } from './art';
import { Cloth } from './cloth';
import { Feet } from './feet';
import type { Runner } from './match';
import type { RivalId } from './rivals';
import { rng } from './rng';
import { addSkin, sculpt, type Blob } from './sculpt';

export type Kind = 'hero' | RivalId;
export type Mood = 'play' | 'cheer' | 'sad';

/** Ossos em repouso, com o boneco olhando para +z. s = -1 é a mão direita dele. */
const limb = (s: number): [V3, V3][] => [
  [[s * 0.17, 1.46, 0], [s * 0.42, 1.24, 0]], [[s * 0.42, 1.24, 0], [s * 0.66, 1.02, 0]], [[s * 0.66, 1.02, 0], [s * 0.74, 0.945, 0]],
  [[s * 0.085, 1, 0], [s * 0.1, 0.54, 0.015]], [[s * 0.1, 0.54, 0.015], [s * 0.1, 0.09, 0]], [[s * 0.1, 0.09, 0], [s * 0.1, 0.04, 0.17]],
];
const SEG: [V3, V3][] = [[[0, 0.96, 0], [0, 1.12, 0]], [[0, 1.12, 0], [0, 1.5, 0]], [[0, 1.6, 0], [0, 1.95, 0]], ...limb(-1), ...limb(1)];
const PELVIS = 0, CHEST = 1, HEAD = 2;
const bone = (s: number, i: number) => (s < 0 ? 3 : 9) + i;
const ARMS = [-1, 1].flatMap((s) => [bone(s, 0), bone(s, 1)]);
const LEGS = [-1, 1].flatMap((s) => [bone(s, 3), bone(s, 4)]);
const both = (f: (s: number) => Blob[]) => [-1, 1].flatMap(f);
const len = (i: number) => Math.hypot(...[0, 1, 2].map((k) => SEG[i][0][k] - SEG[i][1][k]));
const [UPPER, FORE, THIGH, SHIN] = [len(3), len(4), len(6), len(7)];

const WEAVE = 'sin(p.x * 700.0) * sin(p.y * 700.0) * 0.00012 + fbm(p * 26.0) * 0.008';
/** Tecidos fotografados; `tint` da peça continua valendo por cima do tom da trama. */
type Photo = NonNullable<Parameters<typeof surface>[0]['photo']>;
const fabric = (name: Photo['name'], tint: string, gain = 1, size?: number): Photo => ({ name, how: 'tri', size, strength: 2.2, bump: 'fbm(p * 24.0) * 0.010 + fbm(p * 9.0) * 0.012', tint: `c *= pow(max(dot(tone, vec3(0.3333)), 0.02), ${gain.toFixed(1)}); ${tint}` });
const DIRT = 'float d = fbm(p * 9.0); c *= 0.62 + d * 0.75;';

interface Look {
  scale: number;
  skin: { color: number; tint: string; bump: string };
  cloth: { color: number; tint: string; bump: string };
  trousers: number;
  shoe: number;
  racket: number;
  eye: { r: number; x: number; y: number; z: number; iris: string; white: string; lid: number };
}
const PORES = 'fbm(p * 60.0) * 0.0022 + fbm(p * 14.0) * 0.004';
const hollow = (y: number, x: number, tone: string) => `float o = length((vec2(abs(p.x), p.y) - vec2(${x}, ${y})) * vec2(1.0, 0.9)); if (p.z > 0.0) c = mix(${tone}, c, smoothstep(0.055, 0.115, o)); c *= 0.82 + fbm(p * 20.0) * 0.36;`;
const LOOK: Record<Kind, Look> = {
  hero: {
    scale: 0.98,
    skin: { color: 0xd8c4b4, tint: hollow(1.835, 0.078, 'vec3(0.20, 0.11, 0.17)'), bump: PORES },
    cloth: { color: 0x9a8f86, bump: 'abs(sin(p.x * 260.0)) * 0.0022 + sin(p.y * 420.0) * 0.0008 + fbm(p * 16.0) * 0.008', tint: 'float k = abs(p.x) > 0.2 ? (abs(p.x) - p.y) * 0.72 : p.y; c = mix(c, vec3(0.055, 0.075, 0.17), step(0.5, fract(k * 11.0))); c *= 0.7 + fbm(p * 12.0) * 0.6;' },
    trousers: 0x23222b, shoe: 0x2e1c14, racket: 0xb9a27c,
    eye: { r: 0.068, x: 0.078, y: 1.835, z: 0.13, iris: '#4f7a4a', white: '#efe9dc', lid: 0.2 },
  },
  scarecrow: {
    scale: 1.16,
    skin: { color: 0xa9824f, tint: hollow(1.83, 0.085, 'vec3(0.035, 0.018, 0.012)'), bump: 'sin(p.x * 420.0) * sin(p.y * 420.0) * 0.0005 + fbm(p * 18.0) * 0.012' },
    cloth: { color: 0x7a4326, bump: WEAVE, tint: `${DIRT} vec2 q = floor(p.xy * 7.0); if (hash31(vec3(q, step(0.0, p.z))) > 0.8) c = mix(c, vec3(0.13, 0.10, 0.20), 0.85); c = mix(c, vec3(0.05), smoothstep(0.93, 0.98, max(abs(fract(p.x * 7.0) * 2.0 - 1.0), abs(fract(p.y * 7.0) * 2.0 - 1.0))) * 0.5);` },
    trousers: 0x3a3550, shoe: 0x2a1a10, racket: 0xc9a864,
    eye: { r: 0.072, x: 0.085, y: 1.83, z: 0.12, iris: '#e09a2c', white: '#e8cf95', lid: 0.05 },
  },
  count: {
    scale: 1.18,
    skin: { color: 0xb9bccb, tint: hollow(1.86, 0.075, 'vec3(0.16, 0.05, 0.11)'), bump: PORES },
    cloth: { color: 0x18141c, bump: WEAVE, tint: 'float w = smoothstep(0.075, 0.068, abs(p.x) + (1.5 - p.y) * 0.12) * step(0.02, p.z) * step(1.12, p.y); c = mix(c * (0.7 + fbm(p * 14.0) * 0.8), vec3(0.62, 0.58, 0.55), w); float v = smoothstep(0.125, 0.12, abs(p.x)) * step(0.02, p.z) * (1.0 - w) * step(1.02, p.y); c = mix(c, vec3(0.20, 0.018, 0.035), v); r -= v * 0.35;' },
    trousers: 0x141118, shoe: 0x0d0a0c, racket: 0x7c1f2c,
    eye: { r: 0.06, x: 0.075, y: 1.86, z: 0.125, iris: '#b3202c', white: '#e9e2dc', lid: 0.55 },
  },
  digger: {
    scale: 1.2,
    skin: { color: 0x8fa195, tint: hollow(1.83, 0.082, 'vec3(0.07, 0.07, 0.08)'), bump: 'fbm(p * 40.0) * 0.004 + fbm(p * 11.0) * 0.011' },
    cloth: { color: 0x33454a, bump: WEAVE, tint: `${DIRT} c = mix(c, vec3(0.13, 0.09, 0.06), smoothstep(1.0, 0.5, p.y) * (0.3 + d * 0.8));` },
    trousers: 0x2a2826, shoe: 0x17120f, racket: 0x8f9a94,
    eye: { r: 0.063, x: 0.082, y: 1.83, z: 0.13, iris: '#6f93a0', white: '#d9d6c0', lid: 0.4 },
  },
  bride: {
    scale: 1.14,
    skin: { color: 0xcfc6b4, tint: `${hollow(1.835, 0.076, 'vec3(0.13, 0.055, 0.06)')} vec2 m = p.xy - vec2(0.0, 1.702); if (p.z > 0.08) c = mix(c, vec3(0.16, 0.015, 0.035), smoothstep(1.0, 0.7, length(m * vec2(26.0, 58.0)))); vec2 k = vec2(abs(p.x) - 0.115, p.y - 1.765); if (p.z > 0.0) c = mix(c, vec3(0.42, 0.20, 0.17), smoothstep(0.045, 0.0, length(k)) * 0.45);`, bump: PORES },
    // Vestido encardido: renda no peito, barra suja e faixa cor de vinho.
    cloth: { color: 0xb5ab96, bump: WEAVE, tint: `${DIRT} float lace = sin(p.x * 95.0) * sin(p.y * 95.0); if (p.y > 1.3) c *= 0.72 + 0.4 * smoothstep(-0.2, 0.3, lace); c = mix(c, vec3(0.085, 0.080, 0.070), smoothstep(0.75, 0.15, p.y + d * 0.35) * 0.85); float sash = smoothstep(0.035, 0.028, abs(p.y - 1.085)); c = mix(c, vec3(0.125, 0.018, 0.030), sash);` },
    trousers: 0xb5ab96, shoe: 0x3a1418, racket: 0xb9b2a6,
    eye: { r: 0.074, x: 0.08, y: 1.835, z: 0.122, iris: '#c98a2e', white: '#f1ecdc', lid: 0.35 },
  },
  clown: {
    scale: 1.17,
    skin: { color: 0xd6cfc2, tint: `c *= 0.80 + fbm(p * 22.0) * 0.36; vec2 e = vec2(abs(p.x) - 0.082, p.y - 1.835);
      if (p.z > 0.03) { c = mix(c, vec3(0.035, 0.050, 0.115), smoothstep(1.0, 0.86, abs(e.x) * 13.0 + abs(e.y) * 7.2)); float run = smoothstep(0.010, 0.004, abs(e.x + sin(p.y * 60.0) * 0.004)) * step(p.y, 1.80) * smoothstep(1.66, 1.70, p.y); c = mix(c, vec3(0.03, 0.04, 0.09), run * 0.8);
        c = mix(c, vec3(0.30, 0.018, 0.018), smoothstep(1.0, 0.88, length((p.xy - vec2(0.0, 1.672 - p.x * p.x * 3.2)) * vec2(8.6, 30.0)))); }
      c = mix(c, vec3(0.44, 0.030, 0.020), smoothstep(0.060, 0.050, length(p - vec3(0.0, 1.772, 0.205)))); r = mix(r, 0.22, smoothstep(0.060, 0.050, length(p - vec3(0.0, 1.772, 0.205))));`, bump: PORES },
    // Losangos desbotados de arlequim.
    cloth: { color: 0x8c7c5c, bump: WEAVE, tint: `float a = atan(p.x, p.z + 0.0001); vec2 q = abs(p.x) > 0.24 ? vec2(p.z * 9.0, abs(p.x) * 7.0) : vec2(a * 1.6, p.y * 5.6); vec2 k = vec2(q.x + q.y, q.x - q.y); float odd = mod(floor(k.x) + floor(k.y), 2.0); vec3 other = mod(floor(k.x), 2.0) < 0.5 ? vec3(0.21, 0.032, 0.040) : vec3(0.035, 0.080, 0.090); c = mix(c, other, odd); ${DIRT}` },
    trousers: 0x4a1a22, shoe: 0x5a1512, racket: 0xa88a3c,
    eye: { r: 0.066, x: 0.082, y: 1.835, z: 0.124, iris: '#7a9a4c', white: '#efe6cf', lid: 0.42 },
  },
  witch: {
    scale: 1.15,
    // Pele cor de cogumelo, com musgo nas dobras e a ponta do nariz avermelhada.
    skin: { color: 0xa39a86, tint: `${hollow(1.84, 0.08, 'vec3(0.085, 0.045, 0.085)')} float moss = smoothstep(0.52, 0.68, fbm(p * 13.0 + 3.0)); c = mix(c, vec3(0.060, 0.085, 0.035), moss * 0.55 * smoothstep(1.86, 1.70, p.y)); c = mix(c, vec3(0.30, 0.09, 0.07), smoothstep(0.055, 0.015, length(p - vec3(0.012, 1.742, 0.272))) * 0.7); c *= 1.0 - 0.3 * smoothstep(0.35, 1.0, abs(sin(p.y * 130.0 + abs(p.x) * 40.0))) * smoothstep(1.90, 1.93, p.y);`, bump: PORES },
    // Vestido de retalhos roxos e verde-garrafa, com a barra comida.
    cloth: { color: 0x5e4376, bump: WEAVE, tint: `${DIRT} vec2 q = floor(vec2(atan(p.x, p.z + 0.0001) * 2.2, p.y * 6.0)); float h = hash31(vec3(q, 3.0)); if (p.y < 1.08) { c = mix(c, h > 0.66 ? vec3(0.040, 0.105, 0.075) : h > 0.4 ? vec3(0.150, 0.050, 0.075) : c, 0.9); vec2 f = abs(fract(vec2(atan(p.x, p.z + 0.0001) * 2.2, p.y * 6.0)) * 2.0 - 1.0); c = mix(c, vec3(0.20, 0.17, 0.11), smoothstep(0.86, 0.90, max(f.x, f.y)) * step(0.5, fract((p.x + p.y + p.z) * 34.0)) * 0.7); } c = mix(c, vec3(0.13, 0.075, 0.030), smoothstep(0.030, 0.024, abs(p.y - 1.085))); c = mix(c, vec3(0.05, 0.045, 0.035), smoothstep(0.62, 0.3, p.y + d * 0.3) * 0.7);` },
    trousers: 0x5a5140, shoe: 0x1d1512, racket: 0x5f4a30,
    eye: { r: 0.07, x: 0.08, y: 1.84, z: 0.126, iris: '#a8b83a', white: '#e6dfb8', lid: 0.3 },
  },
};

const HAND = (s: number): Blob[] => [
  { a: [s * 0.655, 1.025, 0], b: [s * 0.715, 0.968, 0.004], r: 0.022, r2: 0.034 },
  ...[-0.024, -0.008, 0.009, 0.025].map((z): Blob => ({ a: [s * 0.725, 0.958, z], b: [s * 0.79, 0.885 + Math.abs(z) * 0.5, z * 1.7], r: 0.0125, r2: 0.009, k: 0.012 })),
  { a: [s * 0.7, 0.985, 0.025], b: [s * 0.728, 0.945, 0.066], r: 0.013, r2: 0.01, k: 0.015 },
];
const face = (e: Look['eye'], socket: number): Blob[] => both((s) => [{ a: [s * e.x, e.y, e.z + 0.075], r: socket, k: 0.055, cut: true }]);
const mouth = (y: number, z: number, w: number, curve: number): Blob[] => both((s) => [{ a: [0, y, z], b: [s * w, y + curve, z - w * 0.45], r: 0.007, k: 0.014, cut: true }]);

function headBlobs(kind: Kind): Blob[] {
  const { eye } = LOOK[kind];
  switch (kind) {
    case 'hero': return [
      { a: [0, 1.86, -0.015], r: 0.185, s: [1, 1.02, 1] }, { a: [0, 1.7, 0.045], r: 0.088, k: 0.14 },
      ...both((s) => [{ a: [s * 0.095, 1.755, 0.09], r: 0.042, k: 0.07 }, { a: [s * 0.185, 1.8, -0.01], r: 0.045, s: [0.45, 1, 0.75], k: 0.02 }]),
      ...face(eye, 0.066), { a: [0, 1.81, 0.165], b: [0, 1.772, 0.2], r: 0.017, r2: 0.021, k: 0.03 }, ...mouth(1.698, 0.138, 0.05, 0.004),
      { a: [0, 1.46, -0.01], b: [0, 1.68, 0], r: 0.042, r2: 0.05, k: 0.05 },
    ];
    case 'scarecrow': return [
      { a: [0, 1.84, 0], r: 0.19, s: [1.02, 1.05, 0.95] }, { a: [0, 1.68, 0.02], r: 0.12, k: 0.1 }, { a: [0.05, 2, -0.02], r: 0.09, k: 0.12 },
      ...face(eye, 0.07), { a: [0, 1.79, 0.16], b: [0.01, 1.75, 0.235], r: 0.03, r2: 0.016, k: 0.03 }, ...mouth(1.665, 0.14, 0.105, 0.045),
      { a: [0, 1.5, 0], b: [0, 1.6, 0], r: 0.085, r2: 0.06, k: 0.04 },
    ];
    case 'count': return [
      { a: [0, 1.88, -0.02], r: 0.17, s: [0.98, 1.05, 1.02] }, { a: [0, 1.74, 0.03], b: [0, 1.615, 0.075], r: 0.088, r2: 0.022, k: 0.1 },
      ...both((s) => [{ a: [s * 0.1, 1.79, 0.085], b: [s * 0.13, 1.81, 0.02], r: 0.03, k: 0.05 }, { a: [s * 0.16, 1.82, -0.01], b: [s * 0.235, 1.93, -0.05], r: 0.032, r2: 0.007, k: 0.03 }, { a: [s * 0.03, 1.905, 0.165], b: [s * 0.13, 1.945, 0.115], r: 0.016, k: 0.03 }]),
      ...face(eye, 0.06), { a: [0, 1.86, 0.155], b: [0, 1.79, 0.215], r: 0.016, r2: 0.017, k: 0.03 }, ...mouth(1.705, 0.125, 0.05, 0.012),
      { a: [0, 1.46, -0.01], b: [0, 1.68, 0], r: 0.04, r2: 0.046, k: 0.05 },
    ];
    case 'bride': return [
      { a: [0, 1.87, -0.02], r: 0.172, s: [1, 1.05, 1] }, { a: [0, 1.725, 0.045], b: [0, 1.665, 0.065], r: 0.075, r2: 0.034, k: 0.11 },
      ...both((s) => [{ a: [s * 0.1, 1.78, 0.085], r: 0.036, k: 0.06 }]),
      ...face(eye, 0.07), { a: [0, 1.81, 0.16], b: [0, 1.772, 0.182], r: 0.011, r2: 0.014, k: 0.025 }, { a: [-0.018, 1.703, 0.118], b: [0.018, 1.703, 0.118], r: 0.013, k: 0.02 }, ...mouth(1.7, 0.136, 0.03, -0.006),
      { a: [0, 1.46, -0.01], b: [0, 1.68, 0], r: 0.033, r2: 0.04, k: 0.05 },
    ];
    case 'witch': return [
      { a: [0, 1.87, -0.02], r: 0.172, s: [1, 1.02, 1] }, { a: [0, 1.72, 0.04], b: [0, 1.655, 0.075], r: 0.09, r2: 0.05, k: 0.1 },
      // Queixo pontudo que quase encontra o nariz comprido
      { a: [0, 1.65, 0.09], b: [0.004, 1.635, 0.165], r: 0.036, r2: 0.02, k: 0.04 },
      { a: [0, 1.835, 0.155], b: [0.006, 1.79, 0.235], r: 0.022, r2: 0.027, k: 0.04 }, { a: [0.006, 1.79, 0.235], b: [0.014, 1.74, 0.272], r: 0.027, r2: 0.016, k: 0.02 }, { a: [0.026, 1.803, 0.228], r: 0.011, k: 0.006 },
      ...both((s) => [{ a: [s * 0.112, 1.765, 0.1], r: 0.046, k: 0.05 }, { a: [s * 0.19, 1.83, -0.01], r: 0.05, s: [0.45, 1.2, 0.8], k: 0.02 }, { a: [s * 0.03, 1.915, 0.155], b: [s * 0.13, 1.94, 0.125], r: 0.02, k: 0.03 }]),
      ...face(eye, 0.066), ...mouth(1.688, 0.152, 0.082, 0.022),
      { a: [0, 1.46, -0.01], b: [0, 1.68, 0.01], r: 0.042, r2: 0.05, k: 0.05 },
    ];
    case 'clown': return [
      { a: [0, 1.86, -0.01], r: 0.18, s: [1.02, 1.02, 1] }, { a: [0, 1.7, 0.035], r: 0.125, s: [1.12, 0.9, 1], k: 0.1 },
      ...both((s) => [{ a: [s * 0.115, 1.735, 0.09], r: 0.055, k: 0.05 }, { a: [s * 0.195, 1.81, 0], r: 0.052, s: [0.45, 1.1, 0.8], k: 0.02 }, { a: [s * 0.045, 1.925, 0.15], b: [s * 0.12, 1.895, 0.13], r: 0.018, k: 0.03 }]),
      ...face(eye, 0.063), { a: [0, 1.772, 0.205], r: 0.05, k: 0.01 }, ...mouth(1.678, 0.158, 0.085, -0.034),
      { a: [0, 1.46, -0.01], b: [0, 1.68, 0], r: 0.055, r2: 0.06, k: 0.05 },
    ];
    case 'digger': return [
      { a: [0, 1.85, -0.01], r: 0.18, s: [1.02, 0.98, 1] }, { a: [0, 1.69, 0.05], r: 0.115, s: [1.15, 0.85, 1], k: 0.09 },
      ...both((s) => [{ a: [s * 0.1, 1.755, 0.1], r: 0.05, k: 0.05 }, { a: [s * 0.195, 1.8, 0], r: 0.055, s: [0.45, 1.1, 0.8], k: 0.02 }, { a: [s * 0.03, 1.895, 0.165], b: [s * 0.13, 1.885, 0.13], r: 0.026, k: 0.03 }]),
      ...face(eye, 0.06), { a: [0, 1.82, 0.165], b: [0, 1.765, 0.225], r: 0.024, r2: 0.045, k: 0.03 },
      { a: [0, 1.46, -0.01], b: [0, 1.68, 0], r: 0.062, r2: 0.07, k: 0.05 },
    ];
  }
}
/** Roupa de cima; `skirt` diz até onde a barra desce. */
function clothBlobs(kind: Kind): Blob[] {
  const thin = kind === 'hero' ? 1 : kind === 'bride' ? 0.86 : kind === 'clown' ? 1.45 : kind === 'witch' ? 1.05 : kind === 'digger' ? 1.35 : kind === 'scarecrow' ? 1.2 : 1;
  const sleeve = (s: number): Blob[] => [
    { a: [s * 0.15, 1.45, 0], b: [s * 0.42, 1.24, 0], r: 0.05 * thin, r2: 0.036 * thin, k: 0.07 },
    { a: [s * 0.42, 1.24, 0], b: [s * 0.635, 1.043, 0], r: 0.036 * thin, r2: (kind === 'count' ? 0.032 : kind === 'bride' ? 0.026 : 0.046) * thin, k: 0.025 },
  ];
  const trunk: Blob[] = [
    { a: [0, 1.4, 0], r: 0.13, s: [1.15, 0.95, 0.82] }, { a: [0, 1.36, 0], b: [0, 1.02, 0], r: 0.105 * thin, r2: 0.09 * thin, k: 0.08 },
    { a: [-0.13, 1.455, 0], b: [0.13, 1.455, 0], r: 0.05, k: 0.05 },
  ];
  if (kind === 'hero') trunk.push({ a: [0, 1.02, 0], b: [0, 0.965, 0], r: 0.118, k: 0.03 }, { a: [0, 0.76, 0], r: 0.18, k: 0.02, cut: true });
  if (kind === 'scarecrow') trunk.push({ a: [0, 1.1, 0], b: [0, 0.8, 0], r: 0.13, r2: 0.2, k: 0.05 }, { a: [0, 0.52, 0], r: 0.3, k: 0.02, cut: true });
  if (kind === 'count') trunk.push({ a: [0, 1.1, 0], b: [0, 0.98, 0], r: 0.1, k: 0.05 }, { a: [0, 1.05, -0.08], b: [0, 0.62, -0.13], r: 0.07, r2: 0.035, k: 0.05 });
  // Vestido até o chão, em sino; por dentro é oco para as pernas andarem.
  if (kind === 'bride') trunk.push({ a: [0, 1.06, 0], b: [0, 0.8, 0], r: 0.1, r2: 0.19, k: 0.05 }, { a: [0, 0.8, 0], b: [0, 0.3, -0.03], r: 0.19, r2: 0.34, k: 0.08 }, { a: [0, -0.18, -0.03], r: 0.42, s: [1.3, 0.75, 1.3], k: 0.02, cut: true }, ...both((s) => [{ a: [s * 0.155, 1.45, 0], r: 0.066, s: [1, 0.95, 0.95], k: 0.03 } as Blob]));
  if (kind === 'witch') trunk.push({ a: [0, 1.06, 0], b: [0, 0.82, 0], r: 0.125, r2: 0.2, k: 0.05 }, { a: [0, 0.82, 0], b: [0, 0.5, -0.02], r: 0.2, r2: 0.27, k: 0.08 }, { a: [0, 0.12, -0.02], r: 0.36, s: [1.3, 0.85, 1.3], k: 0.02, cut: true });
  if (kind === 'clown') trunk.push({ a: [0, 1.12, 0.015], r: 0.185, s: [1.05, 1.1, 1], k: 0.08 }, { a: [0, 0.98, 0], b: [0, 0.84, 0], r: 0.15, r2: 0.17, k: 0.05 }, { a: [0, 0.62, 0], r: 0.19, k: 0.02, cut: true });
  if (kind === 'digger') trunk.push({ a: [0, 1.1, 0], b: [0, 0.56, 0], r: 0.15, r2: 0.235, k: 0.06 }, { a: [0, 0.24, 0], r: 0.33, k: 0.02, cut: true }, { a: [0, 1.46, -0.08], r: 0.16, s: [1.1, 0.75, 0.9], k: 0.09 });
  return [...trunk, ...both(sleeve)];
}

const kept = new Map<string, THREE.BufferGeometry>();
/** Esculpir custa tempo; o resultado fica guardado para a próxima partida. */
function shape(key: string, make: () => THREE.BufferGeometry) {
  if (!kept.has(key)) kept.set(key, make());
  return kept.get(key)!.clone();
}

const CANDLES = [-1.5, -0.95, -0.4, 0.15, 0.7, 1.3].map((a, i) => [Math.sin(a) * 0.176, Math.cos(a) * 0.17 - 0.03, [0.07, 0.105, 0.085, 0.12, 0.075, 0.095][i]]);
const SHROOMS = [[-0.25, 1.985, 0.12, 1.25], [-0.2, 1.985, 0.19, 0.85], [-0.3, 1.98, 0.05, 0.75], [0.24, 1.975, 0.14, 1], [0.19, 1.98, -0.24, 1.2]];
const coin = (r: () => number) => (r() < 0.5 ? -1 : 1);
function headgear(kind: Kind, q: Quality): THREE.Mesh[] {
  const r = rng(77), R = (a: number, b: number) => a + r() * (b - a);
  const strands = (n: number, one: (i: number) => [V3[], number, number]) => Array.from({ length: n }, (_, i) => { const [p, a, b] = one(i); return part(taper(p, a, b, 5, 5)); });
  const hair = (color: number) => surface({ color, rough: 0.8, tint: 'c *= 0.55 + fbm(vec3(p.x * 90.0, p.y * 14.0, p.z * 90.0)) * 1.1;' }, q);
  const felt = (color: number) => surface({ color, rough: 0.95, bump: 'fbm(p * 70.0) * 0.004 + fbm(p * 12.0) * 0.012', tint: 'c *= 0.6 + fbm(p * 10.0) * 0.85;', photo: fabric('wool', 'c *= 0.6 + fbm(p * 10.0) * 0.85;', 1.6, 0.26) }, q);
  const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(q === 'high' ? new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal').getPoints(pts.length * 5).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y)) : pts.map(([x, y]) => new THREE.Vector2(x, y)), 48);
  switch (kind) {
    case 'hero': return [merged([
      part(new THREE.SphereGeometry(0.202, 24, 16, 0, 6.3, 0, 1.92), [0, 1.872, -0.03], [-0.55, 0, 0]),
      ...strands(q === 'high' ? 420 : 150, () => {
        const a = R(0, 6.28), e = q === 'high' ? R(0.02, 1.12) : R(0.02, 1), f = Math.cos(a) > 0.3 ? 0.62 : 1.25;
        const th = e * f * 1.35, d = new THREE.Vector3(Math.sin(th) * Math.sin(a), Math.cos(th), Math.sin(th) * Math.cos(a) - 0.1).normalize();
        const root = d.clone().multiplyScalar(0.17).add(new THREE.Vector3(0, 1.875, -0.025)), L = R(0.09, 0.19);
        const bend = new THREE.Vector3(R(-0.6, 0.6), R(-0.5, 0.5), R(-0.6, 0.6));
        const p1 = root.clone().addScaledVector(d, L * 0.5).addScaledVector(bend, L * 0.18), p2 = root.clone().addScaledVector(d, L * 0.8).addScaledVector(bend, L * 0.75);
        return [[root.toArray(), p1.toArray(), p2.toArray()], q === 'high' ? R(0.008, 0.017) : R(0.014, 0.024), 0.001];
      }),
    ], hair(0x2a1a14))];
    case 'scarecrow': return [
      merged([
        part(lathe([[0.4, 0], [0.41, 0.012], [0.3, 0.03], [0.19, 0.045], [0.175, 0.12], [0.13, 0.25], [0.075, 0.36], [0.03, 0.42], [0, 0.43]]), [0, 1.965, -0.01], [-0.1, 0, 0.1]),
        part(lathe([[0.4, 0], [0.3, 0.012], [0, 0.03]]), [0, 1.96, -0.01], [-0.1, 0, 0.1]),
        part(taper([[-0.035, 2.34, -0.05], [-0.09, 2.43, -0.09], [-0.18, 2.41, -0.13]], 0.05, 0.012, 6, 8)),
      ], felt(0x4a3018)),
      merged([
        ...strands(46, (i) => { const a = i * 2.4, k = i % 2; const y = k ? 1.95 : 1.55, rr = k ? 0.17 : 0.09, L = R(0.1, 0.2); return [[[Math.sin(a) * rr, y, Math.cos(a) * rr * (k ? 0.75 : 1) - (k ? 0.05 : 0)], [Math.sin(a) * (rr + L * 0.6), y - 0.01, Math.cos(a) * (rr + L * 0.6) - 0.02], [Math.sin(a) * (rr + L), y - L * 0.55, Math.cos(a) * (rr + L)]], 0.006, 0.003]; }),
      ], surface({ color: 0xc9a14a, rough: 0.8 }, q)),
      merged([-0.09, -0.055, -0.02, 0.02, 0.055, 0.09].map((x) => part(taper([[x, 1.64 + Math.abs(x) * 0.45, 0.18 - Math.abs(x) * 0.5], [x * 1.05, 1.668 + Math.abs(x) * 0.45, 0.19 - Math.abs(x) * 0.5], [x * 1.1, 1.7 + Math.abs(x) * 0.45, 0.188 - Math.abs(x) * 0.5]], 0.0045, 0.0045, 4, 5))), surface({ color: 0x1a0f0a }, q)),
    ];
    case 'count': return [
      merged([
        part(new THREE.SphereGeometry(0.178, 24, 16, 0, 6.3, 0, 1.6), [0, 1.9, -0.035], [-0.5, 0, 0], [0.99, 1.04, 1.03]),
        ...strands(60, (i) => { const x = -0.13 + (i / 59) * 0.26, z = Math.sqrt(Math.max(0, 1 - (x / 0.17) ** 2)); return [[[x * 0.75, 2.0 + R(0, 0.012) - Math.abs(x) * 0.2 - (Math.abs(x) < 0.025 ? 0.035 : 0), 0.13 * z], [x * 1.05, 2.085 - Math.abs(x) * 0.35, -0.04], [x * 0.9, 1.9, -0.215 * z], [x * 0.7, 1.72, -0.17 + R(-0.02, 0.02)]], 0.012, 0.004]; }),
      ], surface({ color: 0x0c0a10, rough: 0.28, tint: 'r += (fbm(vec3(p.x * 140.0, p.y * 9.0, p.z * 9.0)) - 0.5) * 0.4;' }, q)),
      merged([-1, 1].map((s) => part(new THREE.ConeGeometry(0.008, 0.034, 8), [s * 0.026, 1.69, 0.132], [Math.PI, 0, 0])), surface({ color: 0xe8e0cc, rough: 0.3 }, q)),
      merged([part(new THREE.CylinderGeometry(0.25, 0.115, 0.34, 28, 4, true, Math.PI * 0.27, Math.PI * 1.46), [0, 1.62, -0.03])], surface({ color: 0x3a0a14, rough: 0.6, double: true, bump: WEAVE }, q)),
    ];
    case 'bride': return [
      // Cabelo prateado comprido, partido ao meio
      merged([
        part(new THREE.SphereGeometry(0.184, 24, 16, 0, 6.3, 0, 1.75), [0, 1.892, -0.035], [-0.5, 0, 0], [1, 1.05, 1.02]),
        ...strands(q === 'high' ? 150 : 70, () => { const s = coin(r), a = R(0.35, 2.75), x = Math.sin(a) * s, z = Math.cos(a) * 0.75 - 0.18, L = R(0.42, 0.72); return [[[x * 0.1, 2.05, z * 0.09 - 0.02], [x * 0.185, 1.9, z * 0.17], [x * (0.19 + R(0, 0.03)), 1.72, z * 0.17 - 0.03], [x * (0.15 + R(0, 0.07)), 1.98 - L, z * 0.15 - 0.075 + R(-0.03, 0.02)]], R(0.012, 0.02), 0.002]; }),
      ], hair(0x9a9a96)),
      // Coroa de velas acesas, com a cera escorrida
      merged([
        part(new THREE.TorusGeometry(0.176, 0.011, 6, 40), [0, 2.0, -0.03], [Math.PI / 2 - 0.06, 0, 0]),
        ...CANDLES.flatMap(([x, z, h]) => [part(lathe([[0.03, -0.012], [0.032, 0.004], [0.021, 0.016], [0.0185, h - 0.006], [0.014, h], [0, h - 0.004]]), [x, 2.0, z]), ...[0, 1, 2].map(() => { const a = R(0, 6.28), k = R(0.02, h * 0.7); return part(new THREE.SphereGeometry(0.0075, 6, 6), [x + Math.sin(a) * 0.0185, 2.0 + h - k, z + Math.cos(a) * 0.0185], [0, 0, 0], [1, 2.6, 1]); })]),
      ], surface({ color: 0xd9cba6, rough: 0.45, tint: 'c *= 0.7 + fbm(p * 30.0) * 0.5;' }, q)),
      merged(CANDLES.map(([x, z, h]) => part(lathe([[0, 0], [0.011, 0.012], [0.009, 0.026], [0, 0.056]]), [x, 2.004 + h, z])), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.1, 0.7) })),
      // Cílios
      merged([-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => part(taper([[s * (0.095 + i * 0.016), 1.9 - i * 0.012, 0.182 - i * 0.012], [s * (0.107 + i * 0.022), 1.918 - i * 0.012, 0.2 - i * 0.014]], 0.0035, 0.0008, 2, 4)))), surface({ color: 0x08080c }, q)),
    ];
    case 'witch': return [
      // Cabelo de musgo e raiz, com duas tranças
      merged([
        part(new THREE.SphereGeometry(0.182, 24, 16, 0, 6.3, 0, 1.7), [0, 1.89, -0.035], [-0.5, 0, 0]),
        ...strands(q === 'high' ? 130 : 60, () => { const s = coin(r), a = R(0.75, 2.8), x = Math.sin(a) * s, z = Math.cos(a) * 0.75 - 0.15, L = R(0.24, 0.42); return [[[x * 0.12, 2.04, z * 0.1 - 0.02], [x * 0.185, 1.92, z * 0.18], [x * (0.21 + R(0, 0.05)), 1.78, z * 0.19 - 0.02], [x * (0.2 + R(-0.03, 0.09)), 2.0 - L, z * 0.2 + R(-0.03, 0.03)]], R(0.009, 0.017), 0.002]; }),
        ...[-1, 1].flatMap((s) => Array.from({ length: 9 }, (_, i) => part(new THREE.SphereGeometry(0.034 - i * 0.0015, 8, 6), [s * (0.175 + Math.sin(i * 0.5) * 0.015), 1.75 - i * 0.043, 0.085 + (i % 2 ? 0.008 : -0.008)], [0, 0, i % 2 ? 0.6 : -0.6], [1, 0.95, 0.85]))),
      ], hair(0x59603c)),
      // Chapéu altíssimo, dobrado em três lugares
      merged([
        part(lathe([[0.37, -0.012], [0.38, 0], [0.28, 0.022], [0.19, 0.03], [0.172, 0.1], [0.15, 0.16]]), [0, 1.955, -0.015], [-0.12, 0, -0.05]), part(lathe([[0.37, -0.012], [0.26, 0.004], [0, 0.02]]), [0, 1.952, -0.015], [-0.12, 0, -0.05]),
        part(taper([[0.005, 2.06, -0.035], [0.03, 2.22, -0.06], [-0.05, 2.36, -0.09], [0.045, 2.5, -0.1], [0.0, 2.62, -0.12], [0.11, 2.665, -0.1]], 0.165, 0.012, 26, 16)),
      ], felt(0x43365c)),
      merged([part(new THREE.CylinderGeometry(0.168, 0.178, 0.045, 28, 1, true), [0.004, 2.035, -0.028], [-0.12, 0, -0.05]), part(new THREE.TorusGeometry(0.034, 0.008, 6, 4), [0.004, 2.03, 0.148], [-0.12, 0, Math.PI / 4])], surface({ color: 0x8a5a22, rough: 0.6, double: true, tint: 'c *= 0.5 + fbm(p * 40.0);' }, q)),
      // Cogumelos que nasceram na aba, acesos por dentro
      merged(SHROOMS.map(([x, y, z, k]) => part(lathe([[0.012, 0], [0.009, 0.03], [0.011, 0.06], [0, 0.062]]), [x, y, z], [0, 0, x * 0.8], [k, k, k])), surface({ color: 0xc9bd9c, rough: 0.7 }, q)),
      merged(SHROOMS.map(([x, y, z, k]) => part(lathe([[0, 0.05], [0.036, 0.048], [0.042, 0.056], [0.03, 0.08], [0, 0.09]]), [x, y, z], [0, 0, x * 0.8], [k, k, k])), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.08, 0.78, 0.5) })),
    ];
    case 'clown': return [
      // Tufos ralos dos lados
      merged(strands(q === 'high' ? 240 : 110, () => { const s = coin(r), a = R(0, 6.28), L = R(0.07, 0.16), cx = s * 0.17, cy = 1.89 + Math.sin(a) * 0.05, cz = -0.03 + Math.cos(a) * 0.075; return [[[cx, cy, cz], [cx + s * L * 0.6, cy + Math.sin(a) * L * 0.45 + 0.02, cz + Math.cos(a) * L * 0.5], [cx + s * L * R(0.7, 1), cy + Math.sin(a + 1) * L * 0.8, cz + Math.cos(a + 1) * L * 0.7]], R(0.007, 0.013), 0.002]; }), hair(0xb0501c)),
      // Cone de feltro torto com pompons
      merged([part(lathe([[0.1, 0], [0.095, 0.02], [0.062, 0.14], [0.028, 0.26], [0, 0.31]]), [0.055, 2.025, -0.02], [-0.1, 0, -0.3])], felt(0x2c4a52)),
      merged([[0.085, 2.12, 0.062, 0.026], [0.118, 2.2, 0.04, 0.021], [0.155, 2.325, -0.052, 0.036]].map(([x, y, z, k]) => part(new THREE.IcosahedronGeometry(k, 2), [x, y, z])), surface({ color: 0xc9b890, rough: 1, bump: 'fbm(p * 60.0) * 0.012', tint: 'c *= 0.6 + fbm(p * 45.0) * 0.8;' }, q)),
    ];
    case 'digger': return [
      merged([
        part(lathe([[0, 0], [0.32, 0.006], [0.33, 0.018], [0.31, 0.03], [0.19, 0.035], [0.178, 0.1], [0.185, 0.36], [0.215, 0.46], [0.2, 0.47], [0, 0.462]]), [0, 1.965, -0.02], [-0.06, 0, -0.1]),
      ], felt(0x17181c)),
      merged([part(new THREE.CylinderGeometry(0.183, 0.187, 0.06, 32, 1, true), [0.008, 2.035, -0.02], [-0.06, 0, -0.1])], surface({ color: 0x5a3420, rough: 0.5 }, q)),
      merged(strands(150, () => { const a = R(-1.35, 1.35), y = R(1.6, 1.74), L = R(0.12, 0.3) * (1 - Math.abs(a) * 0.35), x = Math.sin(a) * 0.125, z = 0.045 + Math.cos(a) * 0.105; return [[[x, y, z], [x * 1.25, y - L * 0.4, z + 0.035], [x * (1.1 + R(-0.4, 0.2)), y - L, z + R(-0.01, 0.05)]], R(0.007, 0.013), 0.001]; }), hair(0x9a9688)),
    ];
  }
}

const up = new THREE.Vector3(0, 1, 0);
const Q = () => new THREE.Quaternion(), V = (p: V3 = [0, 0, 0]) => new THREE.Vector3(...p);

export class Figure {
  readonly root = new THREE.Group();
  private bones = SEG.map(() => new THREE.Bone());
  private rest = SEG.map(([a, b]) => V(b).sub(V(a)).normalize());
  private racket = new THREE.Group();
  private eyes: { ball: THREE.Object3D; lid: THREE.Object3D }[] = [];
  private lidRest: number;
  private cloths: Cloth[] = [];
  private shadow: THREE.Mesh;
  private rs: number;
  private scale: number;
  private last = V();

  private t = Math.random() * 9;
  private swingT = 1;
  private overhead = false;
  private side: number;
  private sideNow: number;
  private feet = new Feet();
  /** Qual perna está à frente, de -1 a 1: braços e tronco acompanham. */
  private gait = 0;
  private back = 0;
  private raise = 0;
  private lift = 0;
  private slump = 0;
  private vel = V();
  private hitY = 1;
  mood: Mood = 'play';

  /** `facing` = -1 olha para o fundo (jogador), 1 olha para nós; `hand` = 1 destro. */
  constructor(kind: Kind, private facing: number, hand: number, q: Quality) {
    const look = LOOK[kind], { root, bones } = this;
    this.scale = look.scale;
    this.rs = -hand;
    this.side = this.sideNow = this.rs;
    root.scale.setScalar(look.scale);
    root.rotation.y = facing > 0 ? 0 : Math.PI;
    bones.forEach((b, i) => { b.position.set(...SEG[i][0]); root.add(b); });
    const skeleton = new THREE.Skeleton(bones, SEG.map(([a]) => new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2])));
    const cell = q === 'high' ? 1 : 1.5;
    const add = (key: string, blobs: () => Blob[], size: number, on: number[], m: THREE.Material, wrinkle?: (x: number, y: number, z: number) => number) => {
      const mesh = new THREE.SkinnedMesh(shape(`${kind}-${key}-${q}`, () => addSkin(sculpt(blobs(), size * cell, wrinkle), SEG, on)), m);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      root.add(mesh);
    };
    const rigid = (o: THREE.Object3D, b: number) => {
      const g = new THREE.Group();
      g.position.set(-SEG[b][0][0], -SEG[b][0][1], -SEG[b][0][2]);
      g.add(o);
      bones[b].add(g);
    };

    const skin = surface({ ...look.skin, rough: kind === 'scarecrow' ? 0.95 : 0.52, skin: kind !== 'scarecrow', photo: kind === 'scarecrow' ? fabric('burlap', look.skin.tint, 1.2, 0.3) : undefined }, q);
    add('head', () => headBlobs(kind), 0.0115, [HEAD, CHEST], skin);
    add('hands', () => both(HAND), 0.0085, [-1, 1].flatMap((s) => [bone(s, 1), bone(s, 2)]), skin);
    // Pregas: mais fundas perto da barra e nas dobras dos cotovelos.
    add('cloth', () => clothBlobs(kind), 0.0165, [PELVIS, CHEST, ...ARMS, ...(kind === 'hero' ? [] : [bone(-1, 3), bone(1, 3)])], surface({ ...look.cloth, rough: 0.92, sheen: kind === 'count' ? 0.12 : 0.2, photo: kind === 'hero' ? fabric('knit', look.cloth.tint, 2.5, 0.34) : kind === 'scarecrow' ? fabric('burlap', look.cloth.tint, 0.8, 0.22) : fabric('wool', look.cloth.tint, 1.6, 0.3) }, q), (x, y, z) => {
      const low = Math.max(0, 1.15 - y);
      return Math.sin(Math.atan2(x, z) * 9 + y * 5) * low * 0.028 + Math.sin(y * 62 + x * 22) * 0.0022;
    });
    add('legs', () => [{ a: [0, 0.985, 0], r: 0.088, s: [1.25, 1, 0.95], k: 0.06 } as Blob, ...both((s) => [
      { a: [s * 0.075, 1, 0], b: [s * 0.1, 0.54, 0.015], r: 0.072, r2: 0.045 }, { a: [s * 0.1, 0.54, 0.015], b: [s * 0.1, 0.12, 0], r: 0.045, r2: 0.04 }])], 0.0165, [PELVIS, ...LEGS],
      surface({ color: look.trousers, rough: 0.95, bump: WEAVE, tint: DIRT, photo: fabric('wool', DIRT, 1.2, 0.18) }, q), (x, y) => Math.sin(y * 70 + x * 30) * 0.003);
    add('shoes', () => both((s) => [
      { a: [s * 0.1, 0.13, -0.005], b: [s * 0.1, 0.07, 0], r: 0.047, r2: 0.05 }, { a: [s * 0.1, 0.05, -0.03], b: [s * 0.105, 0.042, 0.16], r: 0.045, r2: kind === 'count' || kind === 'bride' || kind === 'witch' ? 0.022 : kind === 'clown' ? 0.07 : 0.052, k: 0.04 }, ...(kind === 'clown' ? [{ a: [s * 0.115, 0.066, 0.2], r: 0.078, s: [1, 0.85, 1.15], k: 0.05 } as Blob] : [])]), 0.0125, [bone(-1, 4), bone(-1, 5), bone(1, 4), bone(1, 5)],
      surface({ color: look.shoe, rough: 0.42, bump: 'fbm(p * 45.0) * 0.004', tint: 'c *= 0.6 + fbm(p * 22.0) * 0.8; r += fbm(p * 15.0) * 0.4 - 0.2;' }, q));
    for (const m of headgear(kind, q)) rigid(m, HEAD);

    // Olhos: globo úmido com íris, e pálpebra que pesa e pisca.
    const { eye } = look;
    this.lidRest = eye.lid;
    const fine = q === 'high' ? 4 : 1, er = rng(5);
    const map = canvasTexture(256 * fine, 128 * fine, (c) => {
      c.scale(fine, fine);
      c.fillStyle = eye.white;
      c.fillRect(0, 0, 256, 128);
      const g = c.createRadialGradient(64, 64, 8, 64, 64, 60);
      g.addColorStop(0.4, 'rgba(120,40,30,0)');
      g.addColorStop(1, 'rgba(120,40,30,.55)');
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 128);
      // Veias finas que vêm do canto e param antes da íris
      c.lineWidth = 0.35;
      for (let i = 0; i < 34; i++) {
        let a = er() * 6.283, r = 58;
        c.strokeStyle = `rgba(150,30,25,${0.15 + er() * 0.3})`;
        c.beginPath(); c.moveTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
        for (const end = 24 + er() * 20; r > end; r -= 3) { a += (er() - 0.5) * 0.12; c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
        c.stroke();
      }
      const disc = (r: number, f: string | CanvasGradient) => { c.fillStyle = f; c.beginPath(); c.arc(64, 64, r, 0, 7); c.fill(); };
      const ring = c.createRadialGradient(64, 64, 13, 64, 64, 17.5);
      ring.addColorStop(0, '#120b0a'); ring.addColorStop(0.5, 'rgba(18,11,10,.85)'); ring.addColorStop(1, 'rgba(18,11,10,0)');
      disc(17.5, ring);
      disc(14.2, eye.iris);
      for (let i = 0; i < 150; i++) {
        const a = er() * 6.283, light = er() > 0.45, r0 = 6 + er() * 2, r1 = 9 + er() * 5;
        c.strokeStyle = light ? `rgba(255,240,200,${er() * 0.4})` : `rgba(10,5,5,${er() * 0.45})`;
        c.lineWidth = 0.3 + er() * 0.35;
        c.beginPath(); c.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0); c.lineTo(64 + Math.cos(a + 0.05) * r1, 64 + Math.sin(a + 0.05) * r1); c.stroke();
      }
      disc(6.5, '#050304');
    });
    const glossy = { map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.15 };
    const wet = q === 'high' ? new THREE.MeshPhysicalMaterial({ ...glossy, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03 }) : new THREE.MeshStandardMaterial({ ...glossy, roughness: 0.08 });
    const lidSkin = surface({ color: new THREE.Color(look.skin.color).multiplyScalar(0.42).getHex(), rough: 0.7 }, q);
    for (const s of [-1, 1]) {
      const size = kind === 'digger' && s > 0 ? eye.r * 0.82 : eye.r;
      const ball = new THREE.Group(), lid = new THREE.Mesh(new THREE.SphereGeometry(size * 1.07, 20, 10, 0, 6.3, 0, Math.PI / 2), lidSkin);
      ball.add(new THREE.Mesh(new THREE.SphereGeometry(size, 28, 20), wet));
      for (const o of [ball, lid]) { o.position.set(s * eye.x, eye.y, eye.z); rigid(o, HEAD); }
      this.eyes.push({ ball, lid });
    }

    // Raquete antiga de madeira: x = cabo, z = face.
    const strings: THREE.BufferGeometry[] = [];
    for (let i = -6; i <= 6; i++) {
      const k = i / 7, h = Math.sqrt(1 - k * k);
      strings.push(part(new THREE.CylinderGeometry(0.0016, 0.0016, 0.29 * h, 4), [0.46 + k * 0.175, 0, 0]));
      strings.push(part(new THREE.CylinderGeometry(0.0016, 0.0016, 0.35 * h, 4), [0.46, k * 0.145, 0], [0, 0, Math.PI / 2]));
    }
    const frame = merged([
      part(new THREE.TorusGeometry(0.16, 0.0135, 8, 40), [0.46, 0, 0], [0, 0, 0], [1.13, 0.95, 1]),
      part(taper([[0.12, 0, 0], [0.2, 0, 0], [0.31, 0.075, 0]], 0.012, 0.01, 8, 6)), part(taper([[0.12, 0, 0], [0.2, 0, 0], [0.31, -0.075, 0]], 0.012, 0.01, 8, 6)),
    ], surface({ color: look.racket, rough: 0.35, tint: 'c *= 0.6 + fbm(vec3(p.x * 8.0, p.y * 60.0, p.z * 60.0)) * 0.85;', photo: { name: 'wood', how: 'tri', size: 0.5, strength: 0.4, tint: 'c *= 0.35 + tone.g * 0.75; r = 0.32;' } }, q));
    const grip = merged([part(new THREE.CylinderGeometry(0.0155, 0.018, 0.23, 10), [0.03, 0, 0], [0, 0, Math.PI / 2])], surface({ color: 0x24140d, rough: 0.8, bump: 'sin(p.x * 260.0 + p.y * 60.0) * 0.0015' }, q));
    const net = merged(strings, new THREE.MeshStandardMaterial({ color: 0xe6dcc0, roughness: 0.4 }), false);
    this.racket.add(frame, grip, net);
    root.add(this.racket);

    if (kind === 'hero') {
      const scarf = { color: 0xa8401c, rough: 0.95, sheen: 0.2, photo: fabric('knit', 'c *= 0.5 + fbm(p * 16.0) * 0.8;', 2.5, 0.3) };
      const wool = surface({ ...scarf, double: true, bump: 'sin(p.x * 300.0) * 0.002 + sin(p.y * 240.0) * 0.0014', tint: 'c *= 0.6 + fbm(p * 16.0) * 0.8;' }, q);
      rigid(merged([0, 1].map((i) => part(new THREE.TorusGeometry(0.083 + i * 0.012, 0.036, 9, 26), [0, 1.535 + i * 0.045, -0.004], [Math.PI / 2 + 0.16 - i * 0.3, 0, 0])), wool), CHEST);
      for (const [x, L] of [[-0.05, 0.62], [0.045, 0.48]]) this.cloths.push(new Cloth(4, 10, (u, v) => [x + (u - 0.5) * 0.1, 1.56 - v * L, -0.115 - v * 0.05], surface({ ...scarf, double: true, cloth: true }, q), 0.125));
    }
    // Gola franzida
    if (kind === 'clown') {
      const g = new THREE.CylinderGeometry(0.075, 0.225, 0.05, 96, 3, true), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), k = Math.max(0, Math.hypot(p.getX(i), p.getZ(i)) - 0.075) / 0.15; p.setY(i, p.getY(i) * 0.6 + Math.sin(a * 15) * 0.034 * k); }
      g.computeVertexNormals();
      const lace = surface({ color: 0xbdb4a0, rough: 0.95, double: true, bump: WEAVE, tint: DIRT }, q);
      rigid(merged([part(g.clone(), [0, 1.515, 0]), part(g, [0, 1.55, 0], [0, 0.2, 0], [0.8, 1, 0.8])], lace), CHEST);
      rigid(merged([1.36, 1.22, 1.08].map((y) => part(new THREE.IcosahedronGeometry(0.036, 2), [0, y, y > 1.3 ? 0.125 : 0.185])), surface({ color: 0xc9b890, rough: 1, bump: 'fbm(p * 60.0) * 0.012', tint: 'c *= 0.6 + fbm(p * 45.0) * 0.8;' }, q)), CHEST);
    }
    if (kind === 'bride') this.cloths.push(new Cloth(13, 15, (u, v) => {
      const a = Math.PI * (0.6 + u * 0.8), r = 0.17 + v * 0.24;
      return [Math.sin(a) * r * 1.1, 2.03 - v * 1.75, Math.cos(a) * r - 0.03];
    }, this.veil(), 0.15));
    // Xale puído
    if (kind === 'witch') this.cloths.push(new Cloth(15, 8, (u, v) => {
      const a = Math.PI * (0.36 + u * 1.28), r = 0.12 + v * 0.2;
      return [Math.sin(a) * r * 1.35, 1.52 - v * (0.36 + 0.24 * Math.sin(u * Math.PI)), Math.cos(a) * r];
    }, surface({ color: 0x31503f, rough: 0.9, double: true, cloth: true, sheen: 0.2, photo: fabric('wool', 'c *= 0.6 + fbm(p * 9.0) * 0.8;', 0.9, 0.2), bump: 'sin(p.x * 260.0) * sin(p.y * 260.0) * 0.001', tint: 'c *= 0.6 + fbm(p * 9.0) * 0.8;' }, q), 0.16));
    if (kind === 'count') this.cloths.push(new Cloth(15, 14, (u, v) => {
      const a = Math.PI * (0.62 + u * 0.76), r = 0.15 + v * 0.3;
      return [Math.sin(a) * r * 1.2, 1.5 - v * 1.32, Math.cos(a) * r];
    }, surface({ color: 0x4a0d1a, rough: 0.75, double: true, cloth: true, sheen: 0.3, photo: fabric('wool', 'c *= gl_FrontFacing ? 1.0 : 0.35; c *= 0.7 + fbm(p * 7.0) * 0.6;', 0.9, 0.2), bump: 'fbm(p * 40.0) * 0.003', tint: 'c *= gl_FrontFacing ? 1.0 : 0.35; c *= 0.7 + fbm(p * 7.0) * 0.6;' }, q), 0.17));
    this.cloths.forEach((c) => root.add(c.mesh));

    const blob = canvasTexture(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(0,0,0,.75)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
    this.shadow.position.y = 0.02;
    root.add(this.shadow);
  }

  /** Véu de tule: quase transparente, com a trama aparecendo e furos de traça. */
  private veil() {
    const m = new THREE.MeshStandardMaterial({ color: 0xcfe0e6, roughness: 0.9, side: THREE.DoubleSide, transparent: true, depthWrite: false });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float hole = smoothstep(0.66, 0.70, fbm(vec3(vRest.xy * 9.0, 2.0))), hem = smoothstep(0.42, 0.34, vRest.y);
          float net = max(abs(sin(vRest.x * 210.0 + vRest.y * 210.0)), abs(sin(vRest.x * 210.0 - vRest.y * 210.0)));
          diffuseColor.a = (0.26 + 0.16 * smoothstep(0.9, 1.0, net) + hem * 0.3) * (1.0 - hole);`);
    };
    return m;
  }

  /** Lado da tela em que o golpe acontece: 1 = direita. */
  prepare(side: number) { this.side = side * this.facing; }
  swing(stroke: Stroke, overhead = false) {
    this.side = this.sideNow = overhead || stroke === 'forehand' ? this.rs : -this.rs;
    this.overhead = overhead;
    this.swingT = 0;
  }

  /** Gira o osso do repouso até apontar de `a` para `b`, por cima da rotação `base` do tronco. */
  private aim(i: number, a: THREE.Vector3, b: THREE.Vector3, base: THREE.Quaternion) {
    const from = this.rest[i].clone().applyQuaternion(base);
    this.bones[i].position.copy(a);
    this.bones[i].quaternion.setFromUnitVectors(from, b.clone().sub(a).normalize()).multiply(base);
  }
  /** Dois ossos até o alvo, com a dobra virada para `pole`. Devolve onde a ponta chegou. */
  private reach(i: number, from: THREE.Vector3, to: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, base: THREE.Quaternion) {
    const d = to.clone().sub(from);
    const L = Math.max(Math.abs(l1 - l2) + 0.02, Math.min(l1 + l2 - 0.004, d.length()));
    d.normalize();
    const along = (l1 * l1 - l2 * l2 + L * L) / (2 * L), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const bend = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const mid = from.clone().addScaledVector(d, along).addScaledVector(bend, out), end = from.clone().addScaledVector(d, L);
    this.aim(i, from, mid, base);
    this.aim(i + 1, mid, end, base);
    return end;
  }

  /** `ready`: a bola vem para cá; `toss`: vai sacar; `ballX`/`ballY`: para onde olhar e bater. */
  update(r: Runner, dt: number, o: { ready: boolean; toss: boolean; ballX: number; ballY: number }) {
    this.t += dt;
    const { rs, facing, scale } = this;
    const ease = (from: number, to: number, rate: number) => from + (to - from) * Math.min(1, dt * rate);
    const speed = Math.hypot(r.vx, r.vz), run = Math.min(1, speed / 3.2);
    if (this.swingT === 0) this.hitY = Math.max(0.45, Math.min(1.65, o.ballY / scale));
    this.swingT = Math.min(1, this.swingT + dt / 0.62);
    const active = this.swingT < 1;
    this.back = active ? 0 : ease(this.back, o.ready ? 1 : 0, 6);
    this.raise = active ? 0 : ease(this.raise, o.toss ? 1 : 0, 7);
    this.lift = ease(this.lift, this.mood === 'cheer' ? 1 : 0, 7);
    this.slump = ease(this.slump, this.mood === 'sad' ? 1 : 0, 4);
    this.vel.lerp(V([r.vx * facing / scale, 0, r.vz * facing / scale]), Math.min(1, dt * 10));
    this.sideNow = ease(this.sideNow, this.side, 9);
    const S = this.sideNow, fore = S * rs, T = this.swingT;

    // Golpe: 0 = na bola, 1 = terminado; depois volta à guarda.
    const go = 1 - (1 - Math.min(1, T / 0.5)) ** 3, home = active ? THREE.MathUtils.smoothstep(T, 0.55, 1) : 1;
    const breathe = Math.sin(this.t * 2.1) * 0.006;
    const hop = this.lift * Math.abs(Math.sin(this.t * 6.5)) * 0.24;
    const stepUp = Math.max(this.feet.feet[0].up, this.feet.feet[1].up) * 0.25 / scale;

    // Afasta o boneco da bola o bastante para ela bater na raquete, e não no braço.
    const away = (1.06 * scale - 0.75) * Math.max(this.back, active && !this.overhead ? 1 - home : 0);
    const x = r.x - S * facing * away;
    const dx = ((x - this.last.x) * facing) / scale, dz = ((r.z - this.last.z) * facing) / scale;
    this.last.set(x, 0, r.z);
    this.root.position.set(x, 0, r.z);

    const wide = 0.1 + this.back * 0.08 + this.slump * 0.02 + this.lift * 0.03;
    const local = (s: number) => ({ x: s * wide, z: (s === rs ? -0.05 : 0.05) * (this.back + 0.4) });
    const rest = [-1, 1].map((s) => { const f = local(s); return { x: x + f.x * facing * scale, z: r.z + f.z * facing * scale }; });
    this.feet.update(dt, [rest[0], rest[1]], r.vx, r.vz);
    const planted = this.feet.feet.map((f) => V([((f.x - x) * facing) / scale, 0.09 + f.up / scale, ((f.z - r.z) * facing) / scale]));
    this.gait = ease(this.gait, Math.max(-1, Math.min(1, (planted[0].z - planted[1].z) * 2.2)), 14);

    const swingYaw = active && !this.overhead ? THREE.MathUtils.lerp(0.25, -0.75, go) * (1 - home) : 0;
    const yaw = S * (this.back * (0.55 + (1 - fore) * 0.25) + swingYaw) + (active && this.overhead ? -rs * 0.6 * go * (1 - home) : rs * 0.5 * this.raise);
    const pitch = 0.12 + run * 0.12 + this.back * 0.12 + this.slump * 0.42 - this.lift * 0.22 - this.raise * 0.28 + (active && this.overhead ? 0.5 * go * (1 - home) : 0);
    const hips = Q().setFromEuler(new THREE.Euler(this.vel.z * 0.03, yaw * 0.45, -this.vel.x * 0.035));
    const chest = Q().setFromEuler(new THREE.Euler(pitch, yaw, -this.vel.x * 0.055 + this.gait * 0.04 * run, 'YXZ'));
    const pelvis = V([0, 0.965 - this.back * 0.07 - this.slump * 0.05 - run * 0.03 + hop + stepUp, -0.02]);
    const at = (p: V3, q: THREE.Quaternion, origin: THREE.Vector3, o: V3) => V(p).sub(V(o)).applyQuaternion(q).add(origin);
    const waist = at([0, 1.12, 0], hips, pelvis, SEG[PELVIS][0]);
    this.bones[PELVIS].position.copy(pelvis);
    this.bones[PELVIS].quaternion.copy(hips);
    this.bones[CHEST].position.copy(waist);
    this.bones[CHEST].quaternion.copy(chest);
    this.bones[CHEST].scale.set(1, 1 + breathe, 1 + breathe * 2);

    // Cabeça: segue a bola, com um atraso de boneco.
    const lookX = Math.max(-1, Math.min(1, (o.ballX - r.x) * facing * 0.11)), lookY = Math.max(-0.3, Math.min(0.5, (o.ballY - 1.8) * 0.08));
    const head = Q().setFromEuler(new THREE.Euler(0.06 + this.slump * 0.75 - this.raise * 0.55 - lookY * 0.6, lookX * 0.75, Math.sin(this.t * 1.1) * 0.05 + lookX * 0.08 - this.lift * Math.sin(this.t * 6.5) * 0.16, 'YXZ'));
    this.bones[HEAD].position.copy(at(SEG[HEAD][0], chest, waist, SEG[CHEST][0]));
    this.bones[HEAD].quaternion.copy(head);
    const blink = this.t % 3.9 < 0.13 ? 1 : 0;
    for (const e of this.eyes) {
      e.ball.rotation.set(-lookY * 0.4 + this.slump * 0.4, lookX * 0.35, 0);
      e.lid.rotation.x = -0.75 + (blink ? 1.75 : this.lidRest * 0.85 + this.slump * 0.4 - this.lift * 0.2);
    }

    // Pernas: o pé de apoio fica preso no chão enquanto o corpo passa.
    for (const s of [-1, 1]) {
      const ankle = planted[s < 0 ? 0 : 1], hip = at(SEG[bone(s, 3)][0], hips, pelvis, SEG[PELVIS][0]);
      // Perna esticada demais: o calcanhar sobe, em vez de o pé ser arrastado.
      const leg = THIGH + SHIN - 0.005, wide = Math.min(leg, Math.hypot(ankle.x - hip.x, ankle.z - hip.z));
      ankle.y = Math.max(ankle.y, hip.y - hop - Math.sqrt(leg * leg - wide * wide));
      const lifted = Math.min(0.25, ankle.y - 0.09);
      ankle.y += hop;
      const end = this.reach(bone(s, 3), hip, ankle, THIGH, SHIN, V([s * 0.25, 0, 1]), hips);
      const toe = V([s * 0.05 + this.vel.x * 0.012, -0.05 - lifted * 0.6 - hop * 0.3, 0.17]);
      this.aim(bone(s, 5), end, end.clone().add(toe), Q());
    }

    // Raquete: mão, direção do cabo e face, entre poses-chave.
    const y = this.hitY;
    const pose = (hand: V3, dir: V3, normal: V3) => ({ hand: V(hand), dir: V(dir).normalize(), normal: V(normal) });
    const mix = (a: ReturnType<typeof pose>, b: ReturnType<typeof pose>, k: number) => ({ hand: a.hand.clone().lerp(b.hand, k), dir: a.dir.clone().lerp(b.dir, k).normalize(), normal: a.normal.clone().lerp(b.normal, k) });
    const sway = this.gait * 0.05 * run;
    let p = pose([rs * 0.17, 1.12 + breathe * 2, 0.4 + sway], [-rs * 0.35, 0.75, 0.35], [rs * 0.4, 0, 1]);
    p = mix(p, pose([S * 0.55, 1.18, -0.12 + (1 - fore) * 0.12], [S * 0.55, 0.65, -0.55], [S * 0.6, 0, 1]), this.back);
    p = mix(p, pose([rs * 0.36, 1.72, -0.2], [rs * 0.15, -0.5, -0.6], [0, 0, 1]), this.raise);
    p = mix(p, pose([rs * 0.38, 2.02 + Math.sin(this.t * 6.5) * 0.06, 0.05], [rs * 0.25, 1, 0], [0, 0, 1]), this.lift);
    p = mix(p, pose([rs * 0.3, 0.78, 0.12], [rs * 0.1, -0.85, 0.3], [1, 0, 0.2]), this.slump);
    if (active) {
      const hit = this.overhead ? pose([rs * 0.24, 2.04, 0.18], [rs * 0.05, 1, 0.15], [0, 0, 1]) : pose([S * 0.58, y + 0.02, 0.36], [S, 0.04, 0.12], [0, 0, 1]);
      const mid = this.overhead ? pose([rs * 0.02, 1.6, 0.6], [-rs * 0.2, 0.1, 1], [0, 1, 0.2]) : pose([S * 0.12, 1.3, 0.62], [S * 0.25, 0.45, 0.9], [-S, 0, 0.6]);
      const end = this.overhead ? pose([-rs * 0.34, 1, 0.34], [-rs * 0.6, -0.7, 0.1], [0, 1, 0]) : pose([-S * 0.3, 1.58, 0.3], [-S * 0.55, 0.5, -0.65], [-S, 0, -0.4]);
      p = mix(go < 0.55 ? mix(hit, mid, go / 0.55) : mix(mid, end, (go - 0.55) / 0.45), p, home);
    }
    for (const s of [-1, 1]) {
      const shoulder = at(SEG[bone(s, 0)][0], chest, waist, SEG[CHEST][0]);
      let to: THREE.Vector3;
      if (s === rs) to = p.hand;
      else {
        to = V([s * (0.2 + run * 0.12), 1.08 - sway, 0.3 + sway]);
        to.lerp(V([S * 0.25 + s * 0.1, 1.3, 0.48]), this.back);
        if (active) to.lerp(V([s * 0.42, 1.18, -0.05]), 1 - home);
        to.lerp(V([s * 0.12, 2.12, 0.28]), this.raise);
        to.lerp(V([s * 0.4, 2, 0.05]), this.lift);
        to.lerp(V([s * 0.17, 0.82, 0.14]), this.slump);
      }
      const end = this.reach(bone(s, 0), shoulder, to, UPPER, FORE, V([s * 0.55, -0.8, -0.45]), chest);
      const along = s === rs ? p.dir.clone().multiplyScalar(0.4).add(to.clone().sub(shoulder).normalize()) : to.clone().sub(shoulder).add(V([0, 0.02, 0.05]));
      this.aim(bone(s, 2), end, end.clone().add(along), chest);
      if (s === rs) {
        this.racket.position.copy(V(SEG[bone(s, 2)][1]).sub(V(SEG[bone(s, 2)][0])).applyQuaternion(this.bones[bone(s, 2)].quaternion).add(end));
        const zAxis = p.normal.clone().addScaledVector(p.dir, -p.normal.dot(p.dir)).normalize();
        if (!zAxis.lengthSq()) zAxis.copy(up);
        this.racket.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(p.dir, zAxis.clone().cross(p.dir), zAxis));
      }
    }

    const pin = new THREE.Matrix4().compose(waist, chest, V([1, 1, 1])).multiply(new THREE.Matrix4().makeTranslation(0, -1.12, 0));
    for (const c of this.cloths) c.update(dt, pin, dx, dz);
    this.shadow.scale.setScalar(1 - hop);
  }
}
