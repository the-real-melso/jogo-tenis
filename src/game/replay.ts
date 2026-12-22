import type { GameEvent, Kind, Match, Runner } from './match';
import type { Vec } from './physics';
import type { Who } from './score';

/** O que a tela precisa saber da partida para desenhar um quadro; `Match` já serve. */
export interface Scene extends Pick<Match, 'phase' | 'receiver' | 'side' | 'stance' | 'high'> {
  ball: { p: Vec }; me: Runner; cpu: Runner; contact: { x: number } | null; score: { server: Who };
}
interface Shot extends Scene { t: number }
export interface Mark { t: number; e: GameEvent; at: Vec }
export interface Clip { frames: Shot[]; marks: Mark[]; hits: number; winner: Who; last: Kind }

const LONGEST = 20; // s; de um ponto mais longo ficam os segundos finais
/** Vale mais o ponto longo; ganhar, e ganhar com smash, desempata a favor. */
const worth = (c: Clip) => c.hits + (c.winner === 'me' ? 4 : 0) + (c.winner === 'me' && c.last === 'smash' ? 3 : 0);

/** Grava cada ponto e guarda o melhor da partida. */
export class Recorder {
  best: Clip | null = null;
  private frames: Shot[] = [];
  private marks: Mark[] = [];
  private hits = 0;
  private lastKind: Kind = 'serve';
  private point: { to: Who; t: number } | null = null;

  event(m: Match, e: GameEvent) {
    // Cada subida da bola recomeça a gravação: a espera do saque não interessa.
    if (e.type === 'toss') { this.frames = []; this.marks = []; this.hits = 0; this.point = null; }
    if (e.type === 'hit') { this.hits++; this.lastKind = e.kind; }
    if (e.type === 'point') this.point = { to: e.to, t: m.time };
    this.marks.push({ t: m.time, e, at: { ...m.ball.p } });
  }
  frame(m: Match) {
    const { frames } = this;
    if (m.phase === 'over' || (frames.length && (frames[frames.length - 1].t >= m.time))) return;
    frames.push({
      t: m.time, phase: m.phase, receiver: m.receiver, side: m.side, stance: m.stance, high: m.high,
      ball: { p: { ...m.ball.p } }, me: { ...m.me }, cpu: { ...m.cpu }, contact: m.contact && { x: m.contact.x }, score: { server: m.score.server },
    });
    while (m.time - frames[0].t > LONGEST) frames.shift();
    // Um segundo depois do ponto o lance está completo.
    if (!this.point || m.time - this.point.t < 1.2) return;
    const clip: Clip = { frames, marks: this.marks.filter((k) => k.t >= frames[0].t), hits: this.hits, winner: this.point.to, last: this.lastKind };
    if (this.hits > 1 && (!this.best || worth(clip) >= worth(this.best))) this.best = clip;
    this.point = null;
    this.frames = [];
    this.marks = [];
  }
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixVec = (a: Vec, b: Vec, k: number): Vec => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k) });
const mixRunner = (a: Runner, b: Runner, k: number): Runner => ({ x: mix(a.x, b.x, k), z: mix(a.z, b.z, k), vx: mix(a.vx, b.vx, k), vz: mix(a.vz, b.vz, k) });

/** Toca um lance: velocidade normal, câmera lenta do último golpe até a bola morrer. */
export class Player {
  t: number;
  private i = 0;
  private next = 0;
  private readonly end: number;
  private readonly slow: [number, number];
  /** Quantos golpes do jogador já passaram: troca a câmera. */
  cuts = 0;

  constructor(private clip: Clip) {
    this.t = clip.frames[0].t;
    this.end = clip.frames[clip.frames.length - 1].t;
    const hits = clip.marks.filter((m) => m.e.type === 'hit'), last = hits[hits.length - 1]?.t ?? this.end;
    this.slow = [last - 0.2, last + 0.9];
  }
  get done() { return this.t >= this.end; }
  get slowing() { return this.t >= this.slow[0] && this.t <= this.slow[1]; }

  /** Avança `dt` de relógio real. Devolve a cena, o tempo de jogo que passou e o que aconteceu nele. */
  step(dt: number): { scene: Scene; dt: number; marks: Mark[] } {
    const { frames, marks } = this.clip, before = this.t;
    this.t = Math.min(this.end, this.t + dt * (this.slowing ? 0.35 : 1));
    while (this.i < frames.length - 2 && frames[this.i + 1].t <= this.t) this.i++;
    const a = frames[this.i], b = frames[Math.min(this.i + 1, frames.length - 1)], k = b.t > a.t ? Math.min(1, Math.max(0, (this.t - a.t) / (b.t - a.t))) : 0;
    const out: Mark[] = [];
    while (this.next < marks.length && marks[this.next].t <= this.t) out.push(marks[this.next++]);
    for (const { e } of out) if (e.type === 'hit' && e.by === 'me' && e.kind !== 'serve') this.cuts++;
    return { scene: { ...a, ball: { p: mixVec(a.ball.p, b.ball.p, k) }, me: mixRunner(a.me, b.me, k), cpu: mixRunner(a.cpu, b.cpu, k) }, dt: this.t - before, marks: out };
  }

  /** Câmeras do replay, sempre dentro da cerca e viradas para o fundo: atrás do ombro ou no canto da quadra. `tall` = celular em pé. */
  shot(s: Scene, tall = false): { from: Vec; to: Vec; fov: number } {
    const { p } = s.ball, { me } = s, near = tall ? 0.5 : 1;
    if (this.cuts % 2 && !this.slowing) return { from: { x: 6, y: 1.8, z: 18 }, to: { x: me.x * 0.5 + p.x * 0.2 * near, y: 1 + p.y * 0.15, z: me.z - 5 * near }, fov: 40 };
    return { from: { x: Math.max(-5.5, Math.min(5.5, me.x * 0.8 + 1.9 * near)), y: 1.75, z: Math.min(20, me.z + (tall ? 6 : 5)) }, to: { x: p.x * 0.45 * near + me.x * (tall ? 0.6 : 0.15), y: 1.25 + p.y * 0.15, z: -4 }, fov: 42 };
  }
}
