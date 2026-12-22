import './style.css';
import type { Hand } from './body';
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

document.querySelector<HTMLInputElement>(`input[value=${load('hand') === 'left' ? 'left' : 'right'}]`)!.checked = true;

async function keepAwake() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* opcional */ }
}
function showError(text: string | null) {
  $('error').hidden = !text;
  $('error').textContent = text ?? '';
}

async function enter(name: 'game' | 'test', camera: boolean, button: HTMLButtonElement) {
  unlockSound();
  const hand = document.querySelector<HTMLInputElement>('input[name=hand]:checked')!.value as Hand;
  save('hand', hand);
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
    mode = name === 'game' ? gameMode(vision, hand, leave) : testMode(vision, hand === 'right' ? 'direita' : 'esquerda');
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
