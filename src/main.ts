import './style.css';
import { BodyTracker, framing, type Hand, type Point } from './body';
import { cameraErrorMessage, eachFrame, openCamera } from './camera';
import { PoseEngine } from './pose';
import { hitSound, promptSound, unlockSound } from './sound';
import { SwingDetector, type Stroke } from './swing';
import { makePrompts, Trial } from './trial';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const overlay = $<HTMLCanvasElement>('overlay');
const sens = $<HTMLInputElement>('sens');
const NAME: Record<Stroke, string> = { forehand: 'FOREHAND', backhand: 'BACKHAND' };
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];

function load(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function save(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* modo privado */ } }
function median(a: number[]) { return a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null; }
/** Guarda só as últimas medidas. */
function keep(a: number[], v: number, max = 60) { a.push(v); if (a.length > max) a.shift(); }

let hand: Hand = load('hand') === 'left' ? 'left' : 'right';
document.querySelector<HTMLInputElement>(`input[value=${hand}]`)!.checked = true;
// O controle cresce com a sensibilidade; o limiar de velocidade é o inverso.
const minSpeed = () => 8 - Number(sens.value);
sens.value = load('sens') ?? '4.5';

const engine = new PoseEngine();
const detector = new SwingDetector(minSpeed());
let body = new BodyTracker(hand);
let track: MediaStreamTrack | null = null;
let trial: Trial | null = null;
const counts = { forehand: 0, backhand: 0 };
const delays: number[] = [], works: number[] = [], gaps: number[] = [];

/** Só mexe na página quando o texto muda. */
function big(text: string, className = '') {
  const el = $('big');
  if (el.textContent !== text) el.textContent = text;
  if (el.className !== className) el.className = className;
}

// ---------- resposta ao golpe ----------
let hitUntil = 0;
function onSwing(stroke: Stroke, speed: number | null) {
  const now = performance.now();
  hitSound(stroke === 'forehand');
  counts[stroke]++;
  trial?.swing(stroke, now);
  hitUntil = now + 700;
  $('nF').textContent = String(counts.forehand);
  $('nB').textContent = String(counts.backhand);
  $('speed').textContent = speed ? speed.toFixed(1) : '–';
  big(NAME[stroke], 'hit');
  $('stage').className = 'hit';
}

// ---------- quadros da câmera ----------
let lastFrame = 0, badSince = 0;
function onFrame(now: number, captured: number | null) {
  const began = performance.now();
  const points = engine.detect(video, began, (e) => {
    console.error(e);
    warn('A análise parou de funcionar neste aparelho. Recarregue a página.');
  });
  if (points === undefined) return;
  const aspect = video.videoWidth / video.videoHeight;
  const sample = points && body.sample(points, aspect, captured ?? now);
  const swing = sample && detector.push(sample);
  if (swing) onSwing(swing.stroke, swing.speed);
  const done = performance.now();
  if (sample) trial?.motion(detector.speed, done);

  keep(works, done - began);
  // Sem a hora da captura, conta a partir da chegada do quadro (mostrado com "≥").
  keep(delays, done - (captured ?? now));
  if (lastFrame) keep(gaps, now - lastFrame);
  lastFrame = now;
  hasCapture = captured !== null;

  draw(points);
  const problem = framing(points);
  if (!problem) badSince = 0;
  else badSince ||= done;
  warn(problem && done - badSince > 500 ? problem : null);
}
let hasCapture = false;

function warn(text: string | null) {
  $('warning').hidden = !text;
  if (text && $('warning').textContent !== text) $('warning').textContent = text;
}

function draw(points: Point[] | null) {
  const w = video.videoWidth, h = video.videoHeight;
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
  const wrist = points[hand === 'right' ? 16 : 15];
  c.fillStyle = '#b6ff3c';
  c.beginPath();
  c.arc(wrist.x * w, wrist.y * h, w / 40, 0, 7);
  c.fill();
}

// ---------- painel e teste guiado ----------
const delayText = () => {
  const d = median(delays);
  return d === null ? '–' : `${hasCapture ? '' : '≥ '}${Math.round(d)} ms`;
};
const fpsText = () => { const g = median(gaps); return g ? String(Math.round(1000 / g)) : '–'; };

setInterval(() => {
  $('latency').textContent = delayText();
  const w = median(works);
  $('work').textContent = w === null ? '–' : `${Math.round(w)} ms`;
  $('fps').textContent = fpsText();
}, 500);

let lastStep = '';
let prompts: Stroke[] = [];
function tick() {
  requestAnimationFrame(tick);
  const now = performance.now();
  const showingHit = now < hitUntil;
  if (!showingHit && $('stage').className) $('stage').className = '';
  if (!trial) {
    if (!showingHit) big('');
    return;
  }
  const v = trial.view(now);
  if (v.phase === 'done') return finish(trial);
  const step = v.phase + v.index;
  if (step !== lastStep) {
    lastStep = step;
    if (v.phase === 'prompt' || v.phase === 'still') promptSound();
  }
  if (showingHit) return;
  const s = Math.ceil(v.left / 1000);
  big(
    v.phase === 'countdown' ? `Posição! ${s}`
    : v.phase === 'prompt' ? `${v.index + 1}. ${NAME[prompts[v.index]]}`
    : v.phase === 'rest' ? '…'
    : `Fique parado ${s}`,
  );
}
requestAnimationFrame(tick);

function startTrial() {
  prompts = makePrompts();
  lastStep = '';
  trial = new Trial(performance.now(), prompts);
  $('guided').textContent = 'Cancelar';
}
function stopTrial() {
  trial = null;
  $('guided').textContent = 'Teste guiado';
}

function finish(t: Trial) {
  stopTrial();
  const r = t.report();
  $('verdict').textContent = r.passed ? 'Aprovado' : 'Ainda não';
  $('summary').textContent = `${r.correct} de 10 golpes certos e ${r.falseStill} disparos com você parado.`;
  $('report').textContent = [
    `Acertos ${r.correct}/10, trocados ${r.wrong}, perdidos ${r.missed}, extras ${r.extra}, parado ${r.falseStill}`,
    `Atraso ${delayText()}, análise ${$('work').textContent}, ${fpsText()} quadros/s, ${engine.delegate}`,
    `Mão ${hand === 'right' ? 'direita' : 'esquerda'}, velocidade mínima ${minSpeed()}, vídeo ${video.videoWidth}x${video.videoHeight}`,
    ...r.rows.map((x, i) => `${i + 1}. ${x.want} > ${x.got ?? 'nada'} (pico ${x.peak.toFixed(1)})`),
    navigator.userAgent,
  ].join('\n');
  $('copy').textContent = 'Copiar relatório';
  $<HTMLDialogElement>('result').showModal();
}

// ---------- início ----------
async function keepAwake() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* opcional */ }
}

function enterApp() {
  $('start').hidden = true;
  $('app').hidden = false;
  void keepAwake();
}

function setHand() {
  hand = document.querySelector<HTMLInputElement>('input[name=hand]:checked')!.value as Hand;
  save('hand', hand);
  body = new BodyTracker(hand);
}

$('open').onclick = async () => {
  const button = $<HTMLButtonElement>('open');
  unlockSound();
  setHand();
  $('error').hidden = true;
  button.disabled = true;
  try {
    button.textContent = 'Abrindo a câmera…';
    track = await openCamera(video);
  } catch (e) {
    return fail(cameraErrorMessage((e as Error).name));
  }
  try {
    button.textContent = 'Carregando (cerca de 20 MB na primeira vez)…';
    await engine.load();
  } catch (e) {
    console.error(e);
    track.stop();
    return fail('A análise de movimento não carregou. Confira a internet e tente de novo.');
  }
  track.onended = () => warn('A câmera parou. Recarregue a página para continuar.');
  enterApp();
  eachFrame(video, onFrame);

  function fail(message: string) {
    $('error').textContent = message;
    $('error').hidden = false;
    button.disabled = false;
    button.textContent = 'Ligar a câmera';
  }
};
$('nocam').onclick = () => { unlockSound(); setHand(); enterApp(); };

document.addEventListener('visibilitychange', () => {
  if (document.hidden || $('app').hidden) return;
  void keepAwake();
  unlockSound();
  if (track?.readyState === 'live') video.play().catch(() => warn('A câmera parou. Recarregue a página para continuar.'));
});

$('guided').onclick = () => (trial ? stopTrial() : startTrial());
$('reset').onclick = () => {
  counts.forehand = counts.backhand = 0;
  $('nF').textContent = $('nB').textContent = '0';
};
$('simF').onclick = () => onSwing('forehand', null);
$('simB').onclick = () => onSwing('backhand', null);
sens.oninput = () => { detector.minSpeed = minSpeed(); save('sens', sens.value); };
addEventListener('keydown', (e) => {
  if ($('app').hidden || e.repeat || $<HTMLDialogElement>('result').open) return;
  if (e.key.toLowerCase() === 'f') onSwing('forehand', null);
  if (e.key.toLowerCase() === 'b') onSwing('backhand', null);
});
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('report').textContent!);
    $('copy').textContent = 'Copiado';
  } catch {
    getSelection()!.selectAllChildren($('report'));
    $('copy').textContent = 'Selecionado: copie o texto';
  }
};
$('close').onclick = () => $<HTMLDialogElement>('result').close();
