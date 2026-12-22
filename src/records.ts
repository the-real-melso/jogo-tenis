import { FOE_IDS, LEVEL_IDS, type FoeId, type LevelId } from './game/rivals';

export type Way = 'camera' | 'dedo';
export interface Row { games: number; wins: number; /** melhor placar: o de maior diferença a favor */ best: [number, number] | null }
export interface Records {
  rows: Record<string, Row>;
  rally: number;               // mais golpes num ponto
  streak: number;              // maior sequência de vitórias
  now: number;                 // sequência atual
  targets: Record<string, number>; // alvos no treino, por nível
}
export type Result = { level: LevelId; way: Way; rally: number } & ({ foe: 'machine'; targets: number } | { foe: Exclude<FoeId, 'machine'>; me: number; cpu: number });

export const empty = (): Records => ({ rows: {}, rally: 0, streak: 0, now: 0, targets: {} });
export const rowKey = (foe: FoeId, level: LevelId, way: Way) => `${foe}-${level}-${way}`;
const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1e6;

/** Soma um resultado. `news` = recordes batidos agora, em frases curtas; a primeira marca de cada tipo não conta como recorde. */
export function addResult(old: Records, r: Result): { records: Records; news: string[] } {
  const records: Records = { ...old, rows: { ...old.rows }, targets: { ...old.targets } }, news: string[] = [];
  if (r.foe === 'machine') {
    const k = `${r.level}-${r.way}`, before = old.targets[k];
    if (before === undefined || r.targets > before) records.targets[k] = r.targets;
    if (before !== undefined && r.targets > before) news.push(`${r.targets} alvos no treino (antes ${before})`);
    return { records, news };
  }
  if (r.rally > old.rally) {
    records.rally = r.rally;
    if (old.rally) news.push(`troca de ${r.rally} golpes (antes ${old.rally})`);
  }
  const k = rowKey(r.foe, r.level, r.way), row = old.rows[k] ?? { games: 0, wins: 0, best: null }, won = r.me > r.cpu;
  const gain = (b: [number, number] | null) => (b ? b[0] - b[1] : -Infinity);
  const better = won && r.me - r.cpu > gain(row.best);
  records.rows[k] = { games: row.games + 1, wins: row.wins + (won ? 1 : 0), best: better ? [r.me, r.cpu] : row.best };
  if (won && !row.wins) news.push('primeira vitória contra este rival, neste nível');
  else if (better) news.push(`melhor placar: ${r.me} a ${r.cpu}`);
  records.now = won ? old.now + 1 : 0;
  if (records.now > old.streak) {
    records.streak = records.now;
    if (records.now > 1) news.push(`${records.now} vitórias seguidas`);
  }
  return { records, news };
}

/** Lê o que foi salvo; pedaços estragados são ignorados sem perder o resto. */
export function parseRecords(text: string | null): Records {
  const out = empty();
  let raw: any;
  try { raw = JSON.parse(text ?? 'null'); } catch { return out; }
  if (!raw || typeof raw !== 'object') return out;
  for (const k of ['rally', 'streak', 'now'] as const) if (whole(raw[k])) out[k] = raw[k];
  for (const level of LEVEL_IDS) for (const way of ['camera', 'dedo'] as const) {
    const t = raw.targets?.[`${level}-${way}`];
    if (whole(t)) out.targets[`${level}-${way}`] = t;
    for (const foe of FOE_IDS) {
      const k = rowKey(foe, level, way), r = raw.rows?.[k];
      if (!r || !whole(r.games) || !whole(r.wins) || r.wins > r.games) continue;
      out.rows[k] = { games: r.games, wins: r.wins, best: Array.isArray(r.best) && r.best.length === 2 && r.best.every(whole) ? r.best : null };
    }
  }
  return out;
}
