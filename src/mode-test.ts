import { hitSound, promptSound } from './sound';
import type { Shot, Stroke } from './swing';
import { makePrompts, Trial } from './trial';
import { $, copyFrom, NAME, setText, showWarning } from './util';
import type { Vision } from './vision';

/** Etapa 1: mostra a câmera, conta golpes e roda o teste guiado. */
export function testMode(vision: Vision, handName: string) {
  let trial: Trial | null = null;
  let prompts: Stroke[] = [];
  let lastStep = '';
  let hitUntil = 0;
  let live = true;
  const counts = { forehand: 0, backhand: 0 };
  const result = $<HTMLDialogElement>('result');
  const sens = $<HTMLInputElement>('sens');
  sens.value = String(vision.sens);

  const showCounts = () => { setText('nF', String(counts.forehand)); setText('nB', String(counts.backhand)); };
  function hit(shot: Shot, speed: number | null) {
    const now = performance.now();
    hitSound(shot !== 'backhand');
    // Os contadores e o teste guiado são só de forehand e backhand.
    if (shot === 'forehand' || shot === 'backhand') { counts[shot]++; trial?.swing(shot, now); }
    hitUntil = now + 700;
    showCounts();
    setText('speed', speed ? speed.toFixed(1) : '–');
    setText('big', NAME[shot], 'hit');
    $('stage').className = 'hit';
  }
  function stopTrial() { trial = null; setText('guided', 'Teste guiado'); }

  function finish(t: Trial) {
    stopTrial();
    const r = t.report();
    setText('verdict', r.passed ? 'Aprovado' : 'Ainda não');
    setText('summary', `${r.correct} de 10 golpes certos e ${r.falseStill} disparos com você parado.`);
    setText('report', [
      `Acertos ${r.correct}/10, trocados ${r.wrong}, perdidos ${r.missed}, extras ${r.extra}, parado ${r.falseStill}`,
      vision.summary, `Mão ${handName}`,
      ...r.rows.map((x, i) => `${i + 1}. ${x.want} > ${x.got ?? 'nada'} (pico ${x.peak.toFixed(1)})`),
      navigator.userAgent,
    ].join('\n'));
    setText('copy', 'Copiar relatório');
    result.showModal();
  }

  function tick() {
    if (!live) return;
    requestAnimationFrame(tick);
    const now = performance.now();
    const showingHit = now < hitUntil;
    if (!showingHit && $('stage').className) $('stage').className = '';
    if (!trial) { if (!showingHit) setText('big', '', ''); return; }
    const v = trial.view(now);
    if (v.phase === 'done') return finish(trial);
    const step = v.phase + v.index;
    if (step !== lastStep) {
      lastStep = step;
      if (v.phase === 'prompt' || v.phase === 'still') promptSound();
    }
    if (showingHit) return;
    const s = Math.ceil(v.left / 1000);
    setText('big',
      v.phase === 'countdown' ? `Posição! ${s}`
      : v.phase === 'prompt' ? `${v.index + 1}. ${NAME[prompts[v.index]]}`
      : v.phase === 'rest' ? '…'
      : `Fique parado ${s}`, '');
  }

  vision.onSwing = (s) => hit(s.shot, s.speed);
  vision.onMotion = (speed) => trial?.motion(speed, performance.now());
  vision.onWarning = (t) => showWarning('warning', t);
  const timer = setInterval(() => {
    setText('latency', vision.delayText);
    setText('work', vision.workText);
    setText('fps', vision.fpsText);
  }, 500);
  $('guided').onclick = () => {
    if (trial) return stopTrial();
    prompts = makePrompts();
    lastStep = '';
    trial = new Trial(performance.now(), prompts);
    setText('guided', 'Cancelar');
  };
  $('reset').onclick = () => { counts.forehand = counts.backhand = 0; showCounts(); };
  sens.oninput = () => vision.setSens(Number(sens.value));
  $('copy').onclick = () => copyFrom($('copy'), $('report'));
  $('close').onclick = () => result.close();
  showCounts();
  requestAnimationFrame(tick);

  return {
    key(k: string) { if (!result.open && k === 'f') hit('forehand', null); if (!result.open && k === 'b') hit('backhand', null); },
    stop() { live = false; clearInterval(timer); stopTrial(); if (result.open) result.close(); },
  };
}
