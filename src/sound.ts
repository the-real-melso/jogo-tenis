let ctx: AudioContext | null = null;
let hiss: AudioBuffer | null = null;
export const audio = () => ctx;

/** Precisa ser chamado dentro de um toque, senão o celular bloqueia o som. */
export function unlockSound() {
  ctx ??= new AudioContext({ latencyHint: 'interactive' });
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  void ctx.resume();
}

/** Nota que desliza de uma frequência a outra e some. */
function tone(from: number, to: number, seconds: number, gain: number, type: OscillatorType, wait = 0) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + wait;
  const osc = new OscillatorNode(ctx, { type, frequency: from });
  const amp = new GainNode(ctx, { gain: 0 });
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + seconds);
}
/** Sopro ou estalo: ruído filtrado que desliza de uma frequência a outra. */
function noise(from: number, to: number, seconds: number, gain: number, q = 1) {
  if (!ctx || !hiss || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  const src = new AudioBufferSourceNode(ctx, { buffer: hiss });
  const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: from, Q: q });
  const amp = new GainNode(ctx, { gain });
  band.frequency.exponentialRampToValueAtTime(to, t + seconds);
  amp.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  src.connect(band).connect(amp).connect(ctx.destination);
  src.start(t, Math.random() * 0.2, seconds);
}
const vary = () => 0.94 + Math.random() * 0.12;

/** Raquetada: estalo das cordas, corpo grave e um "poing" fantasmagórico. */
export function hitSound(forehand: boolean, power = 0.5) {
  const k = vary() * (forehand ? 1 : 0.8);
  noise(2600 * k, 700, 0.05, 0.9 + power * 0.5);
  tone(300 * k, 80, 0.13, 0.75, 'triangle');
  tone(760 * k, 540 * k, 0.24, 0.13, 'sine');
}
export function cpuHitSound() {
  const k = vary();
  noise(1700 * k, 600, 0.05, 0.4);
  tone(230 * k, 75, 0.12, 0.35, 'triangle');
}
export function bounceSound() {
  noise(900, 300, 0.035, 0.45);
  tone(190 * vary(), 70, 0.1, 0.55, 'sine');
}
export function netSound() { noise(500, 160, 0.22, 0.8, 2); tone(110, 55, 0.22, 0.3, 'triangle'); }
export const whiffSound = () => noise(500, 2100, 0.17, 0.4, 2.5);
export const promptSound = () => tone(880, 880, 0.14, 0.25, 'sine');
export function pointSound(mine: boolean) {
  (mine ? [440, 523, 659, 880] : [330, 311, 262, 208]).forEach((f, i) => {
    tone(f, f, 0.4, 0.2, 'sine', i * 0.1);
    tone(f * 4, f * 4, 0.16, 0.04, 'sine', i * 0.1);
  });
}
/** Bola no alvo do treino. */
export const targetSound = () => [988, 1319].forEach((f, i) => tone(f, f, 0.35, 0.18, 'sine', i * 0.08));
/** Fim de partida: sinos se venceu, uivo de vento se perdeu. */
export function endSound(won: boolean) {
  if (won) [440, 554, 659, 880, 1109].forEach((f, i) => tone(f, f, 0.9, 0.18, 'sine', i * 0.14));
  else { tone(330, 150, 1.3, 0.2, 'triangle'); noise(700, 250, 0.5, 0.3, 5); }
}
