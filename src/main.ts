import '@fontsource/mystery-quest/latin-400.css';
import './style.css';
import type { Hand } from './body';
import type { Quality } from './game/art';
import { PLACE_IDS } from './game/places';
import { FOE_IDS, LEVEL_IDS, pick } from './game/rivals';
import { calibrateMode } from './mode-calibrate';
import { loadPhotos } from './game/photos';
import { gameMode } from './mode-game';
import { showRecords } from './mode-records';
import { testMode } from './mode-test';
import { offline } from './offline';
import { unlockSound } from './sound';
import { $, DESKTOP, load, save } from './util';
import { Vision } from './vision';

type Mode = { key(k: string, e: KeyboardEvent): void; stop(): void };

const vision = new Vision($<HTMLVideoElement>('video'), $<HTMLCanvasElement>('overlay'));
if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { vision });
let mode: Mode | null = null;
if (DESKTOP) {
  $('nocam').textContent = 'Teclado ou mouse';
  $('introPlace').textContent = 'Com a câmera, fique a 2 metros do computador. Ela precisa ver da cabeça ao quadril.';
  $('introHit').textContent = 'Bata quando a bola chegar à raquete: um pouco antes cruza, um pouco depois vai na paralela. Sem câmera, use o teclado (Espaço bate, setas miram) ou arraste com o mouse para onde a bola deve ir.';
}
const buttons = ['play', 'open', 'nocam', 'calibrate'].map((id) => $<HTMLButtonElement>(id));
const labels = buttons.map((b) => b.textContent!);

/** Opções da tela inicial, lembradas neste aparelho. */
const radio = (name: string, value: string) => document.querySelector<HTMLInputElement>(`input[name=${name}][value=${value}]`)!;
const chosen = (name: string) => document.querySelector<HTMLInputElement>(`input[name=${name}]:checked`)!.value;
radio('hand', pick(['right', 'left'], load('hand'), 'right')).checked = true;
radio('level', pick(LEVEL_IDS, load('level'), 'medium')).checked = true;
radio('rival', pick(FOE_IDS, load('rival'), 'scarecrow')).checked = true;
radio('place', pick(PLACE_IDS, load('place'), 'graveyard')).checked = true;
radio('quality', pick(['high', 'low'], load('quality'), 'high')).checked = true;

async function keepAwake() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* opcional */ }
}
function showError(text: string | null) {
  $('error').hidden = !text;
  $('error').textContent = text ?? '';
}

/** Mostra uma tela; a mesma câmera aparece grande no teste e pequena no jogo. */
function show(id: 'game' | 'test', camera: 'preview' | 'cam') {
  $('game').hidden = id !== 'game';
  $('test').hidden = id !== 'test';
  $(camera).append($('video'), $('overlay'));
  $('preview').hidden = !vision.running;
}
function failed(e: Error) {
  console.error(e);
  leave();
  showError(/WebGL/i.test(e.message) ? 'Este navegador não conseguiu abrir os gráficos 3D. Atualize-o ou tente outro.' : e.message);
}
function guard(f: () => void) { try { f(); } catch (e) { failed(e as Error); } }
/** Quem pula a calibração não é perguntado de novo até recarregar a página. */
let skipped = false;

async function enter(name: 'game' | 'test' | 'calib', camera: boolean, button: HTMLButtonElement) {
  unlockSound();
  for (const n of ['hand', 'level', 'rival', 'quality', 'place']) save(n, chosen(n));
  const hand = chosen('hand') as Hand;
  const level = pick(LEVEL_IDS, chosen('level'), 'medium'), rival = pick(FOE_IDS, chosen('rival'), 'scarecrow');
  vision.setHand(hand);
  showError(null);
  buttons.forEach((b) => (b.disabled = true));
  try {
    if (camera) await vision.start((text) => (button.textContent = text));
    if (chosen('quality') === 'high' && name === 'game') await loadPhotos((text) => (button.textContent = text));
    button.textContent = 'Montando a quadra…';
    await new Promise((done) => setTimeout(done, 40)); // deixa o texto aparecer antes do trabalho pesado
    if (vision.running) vision.resume();
    void keepAwake();
    $('start').hidden = true;
    const play = () => {
      show('game', 'preview');
      mode = gameMode(vision, hand, level, rival, chosen('quality') as Quality, pick(PLACE_IDS, chosen('place'), 'graveyard'), leave);
    };
    // Na primeira partida com a câmera, mede o jeito de bater de cada um.
    const calibrate = (next: () => void) => {
      const old = vision.calib;
      show('test', 'cam');
      mode = calibrateMode(vision, (c) => { mode?.stop(); mode = null; vision.setCalib(c ?? old); guard(next); });
    };
    if (name === 'calib') calibrate(leave);
    else if (name === 'test') { show('test', 'cam'); mode = testMode(vision, hand === 'right' ? 'direita' : 'esquerda'); }
    else if (camera && !vision.calib && !skipped) { calibrate(play); skipped = true; }
    else play();
  } catch (e) {
    failed(e as Error);
  }
  buttons.forEach((b, i) => { b.disabled = false; b.textContent = labels[i]; });
}

function leave() {
  mode?.stop();
  mode = null;
  vision.onSwing = vision.onMotion = vision.onWarning = () => {};
  void showOffline();
  $('game').hidden = $('test').hidden = true;
  $('start').hidden = false;
}

/** Diz o que já funciona sem internet neste aparelho. */
async function showOffline() {
  const ready = await offline.ready();
  $('offline').hidden = !ready;
  $('offline').textContent = ready === 'all' ? 'Pronto para jogar sem internet, com ou sem câmera.'
    : ready ? `Pronto para jogar sem internet com ${DESKTOP ? 'mouse e teclado' : 'o dedo'}. Para a câmera, abra-a uma vez com internet.` : '';
}
offline.start(showOffline);

const [play, open, nocam, calibrate] = buttons;
play.onclick = () => enter('game', true, play);
open.onclick = () => enter('test', true, open);
calibrate.onclick = () => enter('calib', true, calibrate);
nocam.onclick = () => enter('game', false, nocam);
$('openRecords').onclick = showRecords;
$('recordsClose').onclick = () => $<HTMLDialogElement>('records').close();
$('testExit').onclick = leave;

addEventListener('keydown', (e) => { if (!e.repeat) mode?.key(e.key.toLowerCase(), e); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !mode) return;
  void keepAwake();
  unlockSound();
  vision.resume();
});

