let ctx: AudioContext | null = null;

/** Precisa ser chamado dentro de um toque, senão o celular bloqueia o som. */
export function unlockSound() {
  ctx ??= new AudioContext({ latencyHint: 'interactive' });
  void ctx.resume();
}

function tone(from: number, to: number, seconds: number, gain: number, type: OscillatorType) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  const osc = new OscillatorNode(ctx, { type, frequency: from });
  const amp = new GainNode(ctx, { gain });
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  amp.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + seconds);
}

export const hitSound = (forehand: boolean) => tone(forehand ? 520 : 340, 90, 0.16, 0.7, 'triangle');
export const promptSound = () => tone(880, 880, 0.14, 0.25, 'sine');
export const bounceSound = () => tone(210, 120, 0.07, 0.25, 'sine');
export const netSound = () => tone(130, 60, 0.2, 0.4, 'sawtooth');
export const whiffSound = () => tone(900, 250, 0.12, 0.12, 'sine');
export const cpuHitSound = () => tone(400, 110, 0.12, 0.35, 'triangle');
export const pointSound = (mine: boolean) => {
  tone(mine ? 520 : 300, mine ? 520 : 300, 0.16, 0.25, 'triangle');
  setTimeout(() => tone(mine ? 780 : 200, mine ? 780 : 200, 0.3, 0.25, 'triangle'), 150);
};
