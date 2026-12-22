import { BodyTracker, framing, type ArmSample, type Hand, type Point } from './body';
import { cameraErrorMessage, eachFrame, openCamera } from './camera';
import { PoseEngine } from './pose';
import { parseCalib, type Calib } from './calibrate';
import { load, median, save } from './util';
import { SWING, SwingDetector, type Swing } from './swing';

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];
const DEFAULT_SENS = 4.5;

/** Câmera → corpo → golpe. Serve ao jogo e ao teste da câmera. */
export class Vision {
  readonly engine = new PoseEngine();
  /** `delay` = segundos entre a captura do quadro e a detecção. */
  onSwing: (s: Swing, delay: number) => void = () => {};
  onMotion: (speed: number) => void = () => {};
  onSample: (s: ArmSample) => void = () => {};
  onWarning: (text: string | null) => void = () => {};
  running = false;
  sens = Number(load('sens')) || DEFAULT_SENS;

  private detector = new SwingDetector(this.minSpeed);
  private body = new BodyTracker('right');
  private hand: Hand = 'right';
  private track: MediaStreamTrack | null = null;
  private delays: number[] = [];
  private works: number[] = [];
  private gaps: number[] = [];
  private hasCapture = false;
  private lastFrame = 0;
  private badSince = 0;

  constructor(readonly video: HTMLVideoElement, private overlay: HTMLCanvasElement) {}

  /** O controle cresce com a sensibilidade; o limiar de velocidade é o inverso. */
  get minSpeed() { return 8 - this.sens; }
  setSens(v: number) { this.sens = v; this.detector.minSpeed = this.minSpeed; save('sens', String(v)); }
  setHand(hand: Hand) { this.hand = hand; this.body = new BodyTracker(hand); this.apply(parseCalib(load(`calib-${hand}`))); }

  calib: Calib | null = null;
  /** Guarda a calibração da mão atual; null só a desliga, sem apagar a salva. */
  setCalib(c: Calib | null) {
    this.apply(c);
    if (!c) return;
    save(`calib-${this.hand}`, JSON.stringify(c));
    this.setSens(8 - c.minSpeed);
  }
  private apply(c: Calib | null) {
    this.calib = c;
    this.detector.forehandStart = c?.forehandStart ?? SWING.forehandStart;
    this.detector.backhandStart = c?.backhandStart ?? SWING.backhandStart;
  }
  /** Força do golpe de 0 a 1, na escala de quem calibrou. */
  power(speed: number) {
    const top = this.calib ? Math.max(this.calib.full, this.minSpeed + 2) : this.minSpeed + 9;
    return Math.min(1, Math.max(0, (speed - this.minSpeed) / (top - this.minSpeed)));
  }

  /** Abre a câmera e carrega o modelo. Rejeita com uma mensagem pronta para mostrar. */
  async start(progress: (text: string) => void) {
    if (this.running) return;
    try {
      progress('Abrindo a câmera…');
      this.track = await openCamera(this.video);
    } catch (e) {
      throw new Error(cameraErrorMessage((e as Error).name));
    }
    try {
      progress('Carregando (cerca de 20 MB na primeira vez)…');
      await this.engine.load();
    } catch (e) {
      console.error(e);
      this.track.stop();
      throw new Error('A análise de movimento não carregou. Confira a internet e tente de novo.');
    }
    this.track.onended = () => this.stopped();
    this.running = true;
    eachFrame(this.video, (now, captured) => this.frame(now, captured));
  }

  resume() {
    if (this.track?.readyState === 'live') this.video.play().catch(() => this.stopped());
  }
  private stopped() { this.onWarning('A câmera parou. Recarregue a página para continuar.'); }

  get delayText() {
    const d = median(this.delays);
    return d === null ? '–' : `${this.hasCapture ? '' : '≥ '}${Math.round(d)} ms`;
  }
  get workText() { const w = median(this.works); return w === null ? '–' : `${Math.round(w)} ms`; }
  get fpsText() { const g = median(this.gaps); return g ? String(Math.round(1000 / g)) : '–'; }
  get summary() {
    return `Câmera: atraso ${this.delayText}, análise ${this.workText}, ${this.fpsText} quadros/s, ${this.engine.delegate}, ${this.video.videoWidth}x${this.video.videoHeight}, velocidade mínima ${this.minSpeed.toFixed(1)}, ${this.calib ? `calibrada (força ${this.calib.full.toFixed(1)}, lados ${this.calib.forehandStart.toFixed(2)} e ${this.calib.backhandStart.toFixed(2)})` : 'sem calibração'}`;
  }

  private frame(now: number, captured: number | null) {
    const began = performance.now();
    const points = this.engine.detect(this.video, began, (e) => {
      console.error(e);
      this.onWarning('A análise parou de funcionar neste aparelho. Recarregue a página.');
    });
    if (points === undefined) return;
    const seenAt = captured ?? now;
    const sample = points && this.body.sample(points, this.video.videoWidth / this.video.videoHeight, seenAt);
    const swing = sample && this.detector.push(sample);
    const done = performance.now();
    // Sem a hora da captura, conta a partir da chegada do quadro (mostrado com "≥").
    if (swing) this.onSwing(swing, (done - seenAt) / 1000);
    if (sample) { this.onSample(sample); this.onMotion(this.detector.speed); }

    keep(this.works, done - began);
    keep(this.delays, done - seenAt);
    if (this.lastFrame) keep(this.gaps, now - this.lastFrame);
    this.lastFrame = now;
    this.hasCapture = captured !== null;

    this.draw(points);
    const problem = framing(points);
    if (!problem) this.badSince = 0;
    else this.badSince ||= done;
    this.onWarning(problem && done - this.badSince > 500 ? problem : null);
  }

  private draw(points: Point[] | null) {
    const { overlay } = this;
    const w = this.video.videoWidth, h = this.video.videoHeight;
    if (overlay.width !== w || overlay.height !== h) { overlay.width = w; overlay.height = h; }
    const c = overlay.getContext('2d')!;
    c.clearRect(0, 0, w, h);
    if (!points) return;
    c.lineWidth = w / 130;
    c.lineCap = 'round';
    c.strokeStyle = '#cbb8ff';
    c.beginPath();
    for (const [a, b] of BONES) {
      c.moveTo(points[a].x * w, points[a].y * h);
      c.lineTo(points[b].x * w, points[b].y * h);
    }
    c.stroke();
    const wrist = points[this.hand === 'right' ? 16 : 15];
    c.fillStyle = '#b6ff3c';
    c.beginPath();
    c.arc(wrist.x * w, wrist.y * h, w / 40, 0, 7);
    c.fill();
  }
}

/** Guarda só as últimas medidas. */
function keep(a: number[], v: number, max = 60) { a.push(v); if (a.length > max) a.shift(); }
