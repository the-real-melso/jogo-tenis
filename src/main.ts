import '@fontsource/mystery-quest/latin-400.css';
import './style.css';
import type { Hand } from './body';
import { portraits } from './game/portraits';
import { LEVEL_IDS, pick, RIVAL_IDS } from './game/rivals';
import { gameMode } from './mode-game';
import { testMode } from './mode-test';
import { unlockSound } from './sound';
import { $, load, save } from './util';
import { Vision } from './vision';

type Mode = { key(k: string): void; stop(): void };

const vision = new Vision($<HTMLVideoElement>('video'), $<HTMLCanvasElement>('overlay'));
let mode: Mode | null = null;
const buttons = ['play', 'open', 'nocam'].map((id) => $<HTMLButtonElement>(id));
const labels = buttons.map((b) => b.textContent!);

/** Opções da tela inicial, lembradas neste aparelho. */
const radio = (name: string, value: string) => document.querySelector<HTMLInputElement>(`input[name=${name}][value=${value}]`)!;
const chosen = (name: string) => document.querySelector<HTMLInputElement>(`input[name=${name}]:checked`)!.value;
radio('hand', pick(['right', 'left'], load('hand'), 'right')).checked = true;
radio('level', pick(LEVEL_IDS, load('level'), 'medium')).checked = true;
radio('rival', pick(RIVAL_IDS, load('rival'), 'scarecrow')).checked = true;

async function keepAwake() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* opcional */ }
}
function showError(text: string | null) {
  $('error').hidden = !text;
  $('error').textContent = text ?? '';
}

async function enter(name: 'game' | 'test', camera: boolean, button: HTMLButtonElement) {
  unlockSound();
  for (const n of ['hand', 'level', 'rival']) save(n, chosen(n));
  const hand = chosen('hand') as Hand;
  const level = pick(LEVEL_IDS, chosen('level'), 'medium'), rival = pick(RIVAL_IDS, chosen('rival'), 'scarecrow');
  vision.setHand(hand);
  showError(null);
  buttons.forEach((b) => (b.disabled = true));
  try {
    if (camera) await vision.start((text) => (button.textContent = text));
    $('start').hidden = true;
    $(name).hidden = false;
    // A mesma câmera aparece grande no teste e pequena no jogo.
    $(name === 'game' ? 'preview' : 'cam').append($('video'), $('overlay'));
    $('preview').hidden = !vision.running;
    if (vision.running) vision.resume();
    void keepAwake();
    mode = name === 'game' ? gameMode(vision, hand, level, rival, leave) : testMode(vision, hand === 'right' ? 'direita' : 'esquerda');
  } catch (e) {
    console.error(e);
    $('start').hidden = false;
    $(name).hidden = true;
    showError(/WebGL/i.test((e as Error).message) ? 'Este navegador não conseguiu abrir os gráficos 3D. Atualize-o ou tente outro.' : (e as Error).message);
  }
  buttons.forEach((b, i) => { b.disabled = false; b.textContent = labels[i]; });
}

function leave() {
  mode?.stop();
  mode = null;
  vision.onSwing = vision.onMotion = vision.onWarning = () => {};
  $('game').hidden = $('test').hidden = true;
  $('start').hidden = false;
}

const [play, open, nocam] = buttons;
play.onclick = () => enter('game', true, play);
open.onclick = () => enter('test', true, open);
nocam.onclick = () => enter('game', false, nocam);
$('testExit').onclick = leave;

addEventListener('keydown', (e) => { if (!e.repeat) mode?.key(e.key.toLowerCase()); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !mode) return;
  void keepAwake();
  unlockSound();
  vision.resume();
});

// Os retratos são desenhados na hora; sem 3D, os cartões ficam só com o texto.
try {
  for (const [id, src] of Object.entries(portraits())) {
    $<HTMLImageElement>(`face-${id}`).src = src;
    $(`face-${id}`).hidden = false;
  }
} catch (e) { console.warn('Sem retratos', e); }
