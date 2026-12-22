/** Onde se joga. `mood` muda a cor do céu, da névoa e das luzes. */
export const PLACE_IDS = ['graveyard', 'stadium', 'circus'] as const;
export type PlaceId = (typeof PLACE_IDS)[number];
export interface Mood {
  /** GLSL: recebe `c` (cor do céu) e a altera. */
  sky: string;
  /** Cor da lua e da névoa acesa por ela, em luz linear. */
  moon: [number, number, number];
  haze: [number, number, number];
  fog: number; density: number;
  key: number; keyPower: number; front: number; frontPower: number; ambient: number;
}
export const MOODS: Record<PlaceId, Mood> = {
  graveyard: { sky: '', moon: [1, 0.8, 0.55], haze: [0.42, 0.235, 0.17], fog: 0x141325, density: 0.0125, key: 0xffc08a, keyPower: 2.5, front: 0xa9b4e6, frontPower: 1.05, ambient: 1.9 },
  stadium: {
    sky: 'float l = dot(c, vec3(0.35, 0.45, 0.2)); c = mix(vec3(0.004, 0.016, 0.026), vec3(0.34, 0.72, 0.66), smoothstep(0.0, 0.75, l)) * 0.85;',
    moon: [0.78, 1, 0.9], haze: [0.1, 0.24, 0.21], fog: 0x0a1a22, density: 0.0105, key: 0xc4f4e2, keyPower: 1.9, front: 0xb9a4ee, frontPower: 1.25, ambient: 2.1,
  },
  circus: {
    sky: 'float l = dot(c, vec3(0.35, 0.45, 0.2)); c = mix(vec3(0.012, 0.008, 0.036), vec3(0.62, 0.34, 0.56), smoothstep(0.0, 0.8, l)) * 0.85;',
    moon: [1, 0.86, 0.82], haze: [0.2, 0.09, 0.19], fog: 0x1a1030, density: 0.0105, key: 0xffd2c4, keyPower: 2.1, front: 0xa9a0f0, frontPower: 1.15, ambient: 2,
  },
};
