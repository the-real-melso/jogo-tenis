import { audio } from './sound';

/** Valsa original em lá menor, de 16 compassos, tocada por uma caixinha de música e um baixo dedilhado. */
const BEAT = 60 / 138;
// Semitons a partir do lá 220 Hz. Por compasso: baixo, duas notas do acorde e a melodia [batida, nota].
const BARS: { bass: number; chord: [number, number]; tune: [number, number][] }[] = [
  { bass: -12, chord: [3, 7], tune: [[0, 12], [1.5, 15], [2, 14]] },
  { bass: -13, chord: [2, 7], tune: [[0, 11], [2, 7]] },
  { bass: -12, chord: [3, 7], tune: [[0, 12], [1, 14], [2, 15]] },
  { bass: -7, chord: [0, 8], tune: [[0, 17], [2, 20]] },
  { bass: -7, chord: [0, 8], tune: [[0, 19], [1, 17], [2, 15]] },
  { bass: -12, chord: [3, 7], tune: [[0, 15], [1.5, 12], [2, 7]] },
  { bass: -10, chord: [5, 8], tune: [[0, 14], [1, 11], [2, 8]] },
  { bass: -17, chord: [2, 11], tune: [[0, 7]] },
  { bass: -4, chord: [3, 12], tune: [[0, 15], [1.5, 20], [2, 19]] },
  { bass: -2, chord: [2, 10], tune: [[0, 17], [2, 14]] },
  { bass: -9, chord: [7, 10], tune: [[0, 15], [1, 19], [2, 22]] },
  { bass: -5, chord: [2, 11], tune: [[0, 23], [2, 19]] },
  { bass: -12, chord: [3, 7], tune: [[0, 24], [1, 19], [2, 15]] },
  { bass: -11, chord: [5, 8], tune: [[0, 20], [1, 17], [2, 13]] },
  { bass: -5, chord: [2, 11], tune: [[0, 14], [1.5, 13], [2, 11]] },
  { bass: -12, chord: [3, 7], tune: [[0, 12]] },
];

let timer: ReturnType<typeof setInterval> | null = null;
let out: GainNode | null = null;

function note(ctx: AudioContext, at: number, semi: number, long: number, loud: number, type: OscillatorType) {
  const f = 220 * 2 ** (semi / 12);
  for (const [k, g] of type === 'sine' ? [[1, 1], [4, 0.22]] : [[1, 1]]) {
    const osc = new OscillatorNode(ctx, { type, frequency: f * k });
    const amp = new GainNode(ctx, { gain: 0 });
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(loud * g, at + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0008, at + long);
    osc.connect(amp).connect(out!);
    osc.start(at);
    osc.stop(at + long);
  }
}

export function startMusic() {
  const ctx = audio();
  if (!ctx || timer) return;
  // Bem abaixo dos sons do jogo: o quique é a pista de quando bater.
  out = new GainNode(ctx, { gain: 0.16 });
  out.connect(ctx.destination);
  let bar = 0, at = ctx.currentTime + 0.1;
  timer = setInterval(() => {
    if (ctx.state !== 'running') return;
    if (at < ctx.currentTime) at = ctx.currentTime + 0.1; // voltou de segundo plano
    while (at < ctx.currentTime + 0.6) {
      const b = BARS[bar % BARS.length];
      note(ctx, at, b.bass, 0.9, 0.5, 'triangle');
      for (const beat of [1, 2]) for (const n of b.chord) note(ctx, at + beat * BEAT, n - 12, 0.3, 0.13, 'triangle');
      for (const [beat, n] of b.tune) note(ctx, at + beat * BEAT, n + 12, 1.1, 0.3, 'sine');
      at += BEAT * 3;
      bar++;
    }
  }, 200);
}
export function stopMusic() {
  if (timer) clearInterval(timer);
  timer = null;
  const old = out;
  out = null;
  if (!old) return;
  old.gain.setTargetAtTime(0, old.context.currentTime, 0.08);
  setTimeout(() => old.disconnect(), 500);
}
