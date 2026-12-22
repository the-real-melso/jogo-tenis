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
