import { Calibration, type Calib } from './calibrate';
import { pointSound, promptSound } from './sound';
import { $, setText, showWarning } from './util';
import type { Vision } from './vision';

/** Tela da calibração. `onDone` recebe as medidas, ou null se a pessoa pulou. */
export function calibrateMode(vision: Vision, onDone: (c: Calib | null) => void) {
  let run = new Calibration(performance.now());
  let live = true, framed = false, retryAt = 0, lastStep = '';
  $('test').classList.add('calibrating');
  vision.setCalib(null); // mede sem os ajustes antigos
  vision.onSwing = vision.onMotion = () => {};
  vision.onSample = (s) => run.push(s);
  vision.onWarning = (t) => { framed = !t; showWarning('warning', t); };

  function tick() {
    if (!live) return;
    requestAnimationFrame(tick);
    const now = performance.now();
    if (retryAt) {
      if (now < retryAt) return;
      retryAt = 0;
      run = new Calibration(now);
    }
    run.tick(now, framed);
    const v = run.view(now), s = Math.ceil(v.left / 1000);
    if (v.phase === 'done') {
      const c = run.result();
      if (c) { pointSound(true); return onDone(c); }
      setText('big', 'Não vi golpes suficientes. Vamos de novo.', 'step');
      retryAt = now + 2500;
      return;
    }
    if (v.phase !== lastStep) { lastStep = v.phase; promptSound(); }
    setText('big',
      v.phase === 'wait' ? 'Fique de frente, da cabeça ao quadril'
      : v.phase === 'still' ? `Parado, com a mão na frente do corpo… ${s}`
      : `Bata para os dois lados, como no jogo! ${s || '…'}`, 'step');
  }
  $('calibSkip').onclick = () => onDone(null);
  requestAnimationFrame(tick);
  return {
    key() {},
    stop() { live = false; vision.onSample = () => {}; $('test').classList.remove('calibrating'); setText('big', '', ''); showWarning('warning', null); },
  };
}
