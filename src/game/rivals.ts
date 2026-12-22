import type { Level } from './match';

export const LEVEL_IDS = ['easy', 'medium', 'hard'] as const;
export const RIVAL_IDS = ['scarecrow', 'count', 'digger', 'bride', 'clown', 'witch'] as const;
/** Contra quem se joga: um adversário ou a máquina de bolas do treino. */
export const FOE_IDS = [...RIVAL_IDS, 'machine'] as const;
export type FoeId = (typeof FOE_IDS)[number];
export type LevelId = (typeof LEVEL_IDS)[number];
export type RivalId = (typeof RIVAL_IDS)[number];

const LEVELS: Record<LevelId, Level> = {
  easy: { window: 0.38, cpuSpeed: 3, cpuReaction: 0.45, cpuReach: 0.9, cpuFlight: 1.6, cpuAim: 1.4, error: 0.16, serveFlight: 1.25, squeeze: 0.4, cpuLob: 0.08, cpuSpin: 1 },
  medium: { window: 0.3, cpuSpeed: 3.7, cpuReaction: 0.35, cpuReach: 1, cpuFlight: 1.35, cpuAim: 2.8, error: 0.08, serveFlight: 1.05, squeeze: 1, cpuLob: 0.09, cpuSpin: 1 },
  hard: { window: 0.23, cpuSpeed: 4.4, cpuReaction: 0.28, cpuReach: 1.1, cpuFlight: 1.15, cpuAim: 3.5, error: 0.045, serveFlight: 0.92, squeeze: 1, cpuLob: 0.1, cpuSpin: 1 },
};

/** O jeito de jogar: multiplica os números do nível. */
export const RIVALS: Record<RivalId, { name: string; style: string; tweak: Partial<Omit<Level, 'cpuMixed'>>; mixed?: true }> = {
  scarecrow: { name: 'Espantalho', style: 'Devolve quase tudo, mas bate sem força', tweak: { error: 0.85, cpuSpeed: 1.05, cpuFlight: 1.1, cpuAim: 0.75, cpuLob: 1.6, cpuSpin: -0.8 } },
  count: { name: 'Conde', style: 'Ataca forte e aberto, e erra mais', tweak: { error: 1.6, cpuFlight: 0.86, cpuAim: 1.12, cpuLob: 0.5, cpuSpin: 0.8 } },
  digger: { name: 'Coveiro', style: 'Saque muito forte, mas corre pouco', tweak: { serveFlight: 0.76, cpuSpeed: 0.85, cpuReaction: 1.15, cpuSpin: 0 } },
  bride: { name: 'Noiva', style: 'Alcança tudo, com muito lob e slice', tweak: { cpuSpeed: 1.08, cpuReach: 1.1, cpuFlight: 1.06, cpuLob: 2.4, cpuSpin: -1, error: 1.15 } },
  clown: { name: 'Palhaço', style: 'Imprevisível: abre ângulos e muda o ritmo', tweak: { cpuAim: 1.18, cpuReaction: 0.85, cpuFlight: 0.94, cpuLob: 1.5, cpuSpin: 1, error: 1.45 } },
  witch: { name: 'Bruxa', style: 'Enfeitiça toda bola: ora foge baixa, ora pula alto', mixed: true, tweak: { cpuSpin: 1, cpuSpeed: 0.95, cpuFlight: 1.04, cpuAim: 1.05, cpuLob: 0.8, error: 1.05 } },
};

export function levelFor(level: LevelId, rival: RivalId): Level {
  const out: Level = { ...LEVELS[level], cpuMixed: !!RIVALS[rival].mixed };
  for (const [k, v] of Object.entries(RIVALS[rival].tweak) as [Exclude<keyof Level, 'cpuMixed'>, number][]) out[k] *= v;
  return out;
}

export function pick<T extends string>(ids: readonly T[], saved: string | null, fallback: T): T {
  return ids.find((id) => id === saved) ?? fallback;
}
