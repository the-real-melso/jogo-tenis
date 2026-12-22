import type { Quality } from './game/art';
import type { Hand } from './body';
import { Match, type GameEvent } from './game/match';
import { levelFor, RIVALS, type FoeId, type LevelId } from './game/rivals';
import { PLAN, Training, type Lesson } from './game/training';
import { View } from './game/view';
import { startMusic, stopMusic } from './music';
import { bounceSound, cpuHitSound, endSound, hitSound, netSound, pointSound, promptSound, targetSound, whiffSound } from './sound';
import { spinOf, type Shot, type Stroke } from './swing';
import { $, copyFrom, load, median, save, setText, showWarning } from './util';
import type { Vision } from './vision';

const STEP = 1 / 120;
const PAUSE_AFTER = 1500; // ms fora do quadro até pausar

/** O treino anuncia só o começo de cada bloco. */
const LESSON: Record<Lesson, string> = {
  forehand: 'Forehand', backhand: 'Backhand', smash: 'Smash: bata de cima para baixo', lob: 'Lob: bata de baixo para cima', mix: 'Tudo misturado',
};

/** Partida contra a IA, ou treino com a máquina. Nada na tela julga o tempo do golpe: quem joga se guia pela bola. `vision` ligada = joga com o corpo; senão, teclas ou toque. */
export function gameMode(vision: Vision, hand: Hand, levelId: LevelId, foe: FoeId, quality: Quality, onExit: () => void) {
  const training = foe === 'machine';
  const rival = training ? 'Máquina' : RIVALS[foe].name;
  const REASON = {
    me: { out: 'Sua bola foi fora', net: 'Sua bola parou na rede', missed: `Ponto do ${rival}` },
    cpu: { out: `${rival} mandou fora`, net: `${rival} parou na rede`, missed: `${rival} não alcançou` },
  };
  const canvas = $<HTMLCanvasElement>('court');
  const over = $<HTMLDialogElement>('over');
  const view = new View(canvas, hand, foe, quality);
  const withCamera = vision.running;
  let match: Match;
  let live = true;
  let message = '', messageUntil = 0;
  let resumeAt = 0, badSince = 0, warned = false;
  let tossed = false; // só convida a sacar quando a bola já subiu
  let nextSpin = 0; // seta apertada antes do golpe, no teclado
  let lesson: Lesson | null = null;
  let lastStroke: Stroke = 'forehand';
  let stats: { offsets: number[]; hits: number; wrong: number; whiffs: number; shots: Record<string, number>; reasons: string[]; frames: number[] };

  const say = (text: string, ms: number) => { message = text; messageUntil = performance.now() + ms; };

  function onEvent(e: GameEvent) {
    switch (e.type) {
      case 'hit':
        tossed = false;
        view.hit(e.by, e.stroke, e.power, e.kind, e.spin, match.ball.p);
        if (e.by === 'cpu') return cpuHitSound();
        hitSound(e.stroke === 'forehand' || e.kind === 'smash', e.power);
        if (e.kind === 'serve') return;
        count(e.kind !== 'drive' ? e.kind : e.spin > 0 ? 'topspin' : e.spin < 0 ? 'slice' : 'reto');
        stats.hits++;
        if (e.wrongSide) stats.wrong++;
        if (e.offset !== null) stats.offsets.push(e.offset * 1000);
        return;
      case 'whiff':
        stats.whiffs++;
        view.whiff(lastStroke);
        return whiffSound();
      case 'bounce': view.bounce(e.at); return bounceSound();
      case 'net': return netSound();
      case 'toss': tossed = true; return;
      case 'point':
        stats.reasons.push(`${e.loser === 'me' ? 'perdi' : 'ganhei'}: ${e.reason}`);
        view.mood(e.to);
        pointSound(e.to === 'me');
        showScore();
        return say(REASON[e.loser][e.reason], 1900);
      case 'ball':
        if (e.result === 'target') targetSound();
        return showScore();
      case 'over': return finish(e.winner === 'me');
    }
  }

  const count = (what: string) => { stats.shots[what] = (stats.shots[what] ?? 0) + 1; };
  function showScore() {
    if (match instanceof Training) {
      setText('scoreMe', String(match.onTarget));
      setText('scoreCpu', String(PLAN.length - match.count));
      return;
    }
    setText('scoreMe', String(match.score.me));
    setText('scoreCpu', String(match.score.cpu));
  }

  function start() {
    stats = { offsets: [], hits: 0, wrong: 0, whiffs: 0, shots: {}, reasons: [], frames: [] };
    match = new (training ? Training : Match)({ hand, seed: (Math.random() * 2 ** 32) >>> 0, level: levelFor(levelId, training ? 'scarecrow' : foe), onEvent });
    lesson = null;
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { match, view });
    message = '';
    resumeAt = performance.now() + (withCamera ? 4000 : 0); // tempo de voltar ao lugar
    showScore();
  }

  function finish(won: boolean) {
    view.mood(won ? 'me' : 'cpu');
    endSound(won);
    $<HTMLImageElement>('overFace').src = $<HTMLImageElement>(`face-${foe}`).src;
    if (match instanceof Training) {
      setText('overTitle', 'Treino completo');
      setText('overScore', `${match.onTarget} no alvo e ${match.inside} dentro da quadra, de ${PLAN.length} bolas.`);
    } else {
      setText('overTitle', won ? `Você venceu o ${rival}!` : `O ${rival} venceu`);
      setText('overScore', `${match.score.me} a ${match.score.cpu}`);
    }
    const tally: Record<string, number> = {};
    for (const r of stats.reasons) tally[r] = (tally[r] ?? 0) + 1;
    const off = median(stats.offsets), frame = median(stats.frames);
    setText('overReport', [
      `Placar ${match.score.me} a ${match.score.cpu}, ${levelId}, ${foe}, ${withCamera ? 'câmera' : 'sem câmera'}, mão ${hand === 'right' ? 'direita' : 'esquerda'}`,
      `Golpes ${stats.hits}, furados ${stats.whiffs}, lado trocado ${stats.wrong}`,
      `Tipos: ${Object.entries(stats.shots).map(([k, n]) => `${k} ${n}`).join(', ') || '–'}`,
      `Tempo do golpe (mediana): ${off === null ? '–' : `${Math.abs(Math.round(off))} ms ${off < 0 ? 'cedo' : 'tarde'}`}`,
      `Pontos: ${Object.entries(tally).map(([k, n]) => `${k} ${n}`).join(', ')}`,
      `Visual ${quality === 'high' ? 'alta' : 'leve'}${view.state}; jogo: ${frame ? Math.round(1000 / frame) : '–'} quadros/s`,
      ...(withCamera ? [vision.summary] : []),
      navigator.userAgent,
    ].join('\n'));
    setText('overCopy', 'Copiar relatório');
    over.showModal();
  }

  function swing(shot: Shot, power: number, delay: number, spin = 0) {
    if (over.open || paused()) return;
    lastStroke = shot === 'forehand' || shot === 'backhand' ? shot : match.side ?? 'forehand';
    match.swing(shot, power, delay, spin);
  }
  const paused = () => performance.now() < resumeAt;

  vision.onMotion = () => {};
  vision.onSwing = (s, delay) => swing(s.shot, vision.power(s.speed), delay, spinOf(s.lift));
  vision.onWarning = (text) => {
    showWarning('gameWarning', text);
    warned = !!text;
    if (!warned) badSince = 0;
    else badSince ||= performance.now();
  };

  let last = performance.now(), acc = 0;
  function frame(now: number) {
    if (!live) return;
    requestAnimationFrame(frame);
    const elapsed = Math.max(0, now - last);
    last = now;
    // Volta de segundo plano ou engasgo longo não faz a partida saltar.
    const dt = Math.min(0.1, elapsed / 1000);
    if (warned && now - badSince > PAUSE_AFTER) resumeAt = now + 3000;
    if (!over.open && !paused()) {
      stats.frames.push(elapsed);
      if (stats.frames.length > 600) stats.frames.shift();
      acc += dt;
      while (acc >= STEP) { match.step(STEP); acc -= STEP; }
    }
    if (match instanceof Training) view.target(match.target);
    view.render(match, paused() ? 0 : dt);
    // Depois de desenhar: o primeiro quadro demora e comeria o tempo do aviso.
    if (match instanceof Training && match.lesson !== lesson && !paused()) { lesson = match.lesson; showScore(); say(LESSON[lesson], 2600); }
    hud(now);
  }

  let lastCount = 0;
  function hud(now: number) {
    if (paused()) {
      const n = Math.ceil((resumeAt - now) / 1000);
      if (n !== lastCount && !warned) promptSound();
      lastCount = n;
      setText('cue', warned ? 'Pausado' : `Posição! ${n}`, '');
      return;
    }
    lastCount = 0;
    if (now < messageUntil) setText('cue', message, '');
    else setText('cue', match.canServe && tossed ? 'Bata para sacar' : '', '');
  }

  canvas.onpointerdown = (e) => {
    if (withCamera) return;
    const right = e.clientX > innerWidth / 2;
    // No terço de cima da tela o toque é por cima: saque forte ou smash.
    const up = e.clientY < innerHeight / 3 && (match.phase === 'serve' || match.high);
    swing(up ? 'overhead' : right === (hand === 'right') ? 'forehand' : 'backhand', 0.5, 0);
  };
  $('again').onclick = () => { over.close(); start(); };
  $('overExit').onclick = $('exit').onclick = () => onExit();
  $('overCopy').onclick = () => copyFrom($('overCopy'), $('overReport'));
  over.oncancel = (e) => e.preventDefault();
  $('howto').textContent = withCamera ? '' : 'F forehand, B backhand, S por cima, L lob, setas ↑↓ efeito. No toque: lado da bola, ou no alto para bater por cima';

  let music = load('music') !== 'off';
  const showMusic = () => { setText('music', music ? 'Música: sim' : 'Música: não'); (music ? startMusic : stopMusic)(); };
  $('music').onclick = () => { music = !music; save('music', music ? 'on' : 'off'); showMusic(); };
  showMusic();
  setText('meName', training ? 'Alvos' : 'Você');
  setText('rivalName', training ? 'Bolas' : rival);
  start();
  requestAnimationFrame(frame);

  return {
    key(k: string) {
      if (k === 'arrowup' || k === 'arrowdown') { nextSpin = k === 'arrowup' ? 0.8 : -0.8; return; }
      const shot = ({ f: 'forehand', b: 'backhand', s: 'overhead', l: 'lob' } as Record<string, Shot>)[k];
      if (!shot) return;
      swing(shot, 0.5, 0, nextSpin);
      nextSpin = 0;
    },
    stop() { live = false; stopMusic(); if (over.open) over.close(); view.dispose(); },
  };
}
