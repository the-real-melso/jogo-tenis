import type { Quality } from './game/art';
import type { Hand } from './body';
import { Match, type GameEvent } from './game/match';
import type { PlaceId } from './game/places';
import { levelFor, RIVALS, type FoeId, type LevelId } from './game/rivals';
import { PLAN, Training, type Lesson } from './game/training';
import { View } from './game/view';
import { startMusic, stopMusic } from './music';
import { bounceSound, cpuHitSound, endSound, hitSound, netSound, pointSound, promptSound, targetSound, whiffSound } from './sound';
import { FrameLog } from './frames';
import { Directions } from './keys';
import { Player, Recorder } from './game/replay';
import { readRecords } from './mode-records';
import { addResult } from './records';
import { spinOf, type Shot, type Stroke } from './swing';
import { readGesture, type Touch } from './swipe';
import { $, DESKTOP, copyFrom, load, median, save, setText, showWarning } from './util';
import type { Vision } from './vision';

const STEP = 1 / 120;
const PAUSE_AFTER = 1500; // ms fora do quadro até pausar

/** O treino anuncia só o começo de cada bloco. */
const LESSON: Record<Lesson, string> = {
  forehand: 'Forehand', backhand: 'Backhand', smash: 'Smash: bata de cima para baixo', lob: 'Lob: bata de baixo para cima', mix: 'Tudo misturado',
};
const LESSON_TOUCH: Record<Lesson, string> = { ...LESSON, smash: 'Smash: arraste quando a bola alta cair', lob: 'Lob: desça o dedo e suba' };
const LESSON_KEYS: Record<Lesson, string> = { ...LESSON, smash: 'Smash: Espaço quando a bola alta cair', lob: 'Lob: tecla L' };

/** Partida contra a IA, ou treino com a máquina. Nada na tela julga o tempo do golpe: quem joga se guia pela bola. `vision` ligada = joga com o corpo; senão, teclas ou toque. */
export function gameMode(vision: Vision, hand: Hand, levelId: LevelId, foe: FoeId, quality: Quality, place: PlaceId, onExit: () => void) {
  const training = foe === 'machine';
  const rival = training ? 'Máquina' : RIVALS[foe].name;
  const REASON = {
    me: { out: 'Sua bola foi fora', net: 'Sua bola parou na rede', missed: `Ponto do ${rival}` },
    cpu: { out: `${rival} mandou fora`, net: `${rival} parou na rede`, missed: `${rival} não alcançou` },
  };
  const canvas = $<HTMLCanvasElement>('court');
  const over = $<HTMLDialogElement>('over');
  const view = new View(canvas, hand, foe, quality, place);
  const withCamera = vision.running;
  let match: Match;
  let live = true;
  let message = '', messageUntil = 0;
  let resumeAt = 0, badSince = 0, warned = false;
  let tossed = false; // só convida a sacar quando a bola já subiu
  const directions = new Directions();
  let held = false; // pausa pedida por quem joga
  let lesson: Lesson | null = null;
  let lastStroke: Stroke = 'forehand';
  let stats: { offsets: number[]; hits: number; wrong: number; whiffs: number; shots: Record<string, number>; reasons: string[]; frames: FrameLog; rally: number; longest: number };
  let recorder = new Recorder();
  let replay: Player | null = null;

  const say = (text: string, ms: number) => { message = text; messageUntil = performance.now() + ms; };

  function onEvent(e: GameEvent) {
    if (match) recorder.event(match, e);
    switch (e.type) {
      case 'hit':
        tossed = false;
        stats.rally = e.kind === 'serve' ? 1 : stats.rally + 1;
        stats.longest = Math.max(stats.longest, stats.rally);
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
    const [me, cpu] = (match instanceof Training ? [match.onTarget, PLAN.length - match.count] : [match.score.me, match.score.cpu]).map(String);
    setText('scoreMe', me);
    setText('scoreCpu', cpu);
    view.score(me, cpu);
  }

  function start() {
    stats = { offsets: [], hits: 0, wrong: 0, whiffs: 0, shots: {}, reasons: [], frames: new FrameLog(), rally: 0, longest: 0 };
    recorder = new Recorder();
    match = new (training ? Training : Match)({ hand, seed: (Math.random() * 2 ** 32) >>> 0, level: levelFor(levelId, training ? 'scarecrow' : foe), onEvent });
    lesson = null;
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { match, view, recorder, playing: () => replay });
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
    const way = withCamera ? 'camera' as const : 'dedo' as const, base = { level: levelId, way, rally: stats.longest };
    const { records, news } = addResult(readRecords(), match instanceof Training ? { ...base, foe: 'machine', targets: match.onTarget }
      : { ...base, foe: foe as Exclude<FoeId, 'machine'>, me: match.score.me, cpu: match.score.cpu });
    save('records', JSON.stringify(records));
    $('overNews').hidden = !news.length;
    setText('overNews', news.length ? `Recorde: ${news.join('; ')}.` : '');
    $('replay').hidden = training || !recorder.best;
    const tally: Record<string, number> = {};
    for (const r of stats.reasons) tally[r] = (tally[r] ?? 0) + 1;
    const off = median(stats.offsets);
    setText('overReport', [
      `Placar ${match.score.me} a ${match.score.cpu}, ${levelId}, ${foe}, ${withCamera ? 'câmera' : 'sem câmera'}, mão ${hand === 'right' ? 'direita' : 'esquerda'}`,
      `Golpes ${stats.hits}, furados ${stats.whiffs}, lado trocado ${stats.wrong}`,
      `Tipos: ${Object.entries(stats.shots).map(([k, n]) => `${k} ${n}`).join(', ') || '–'}`,
      `Tempo do golpe (mediana): ${off === null ? '–' : `${Math.abs(Math.round(off))} ms ${off < 0 ? 'cedo' : 'tarde'}`}`,
      `Pontos: ${Object.entries(tally).map(([k, n]) => `${k} ${n}`).join(', ')}`,
      `Visual ${quality === 'high' ? 'alta' : 'leve'}${view.state}; jogo: ${stats.frames.summary}`,
      `Troca mais longa: ${stats.longest} golpes`,
      ...(withCamera ? [vision.summary] : []),
      navigator.userAgent,
    ].join('\n'));
    setText('overCopy', 'Copiar relatório');
    over.showModal();
  }

  function swing(shot: Shot, power: number, delay: number, spin = 0, aim?: number) {
    if (over.open || replay || paused()) return;
    lastStroke = shot === 'forehand' || shot === 'backhand' ? shot : match.side ?? 'forehand';
    match.swing(shot, power, delay, spin, aim);
  }
  const paused = () => held || performance.now() < resumeAt;
  function setHeld(on: boolean) {
    if (on === held || over.open || replay) return;
    held = on;
    if (!on) resumeAt = performance.now() + (withCamera ? 3000 : 1000);
    setText('pause', on ? 'Continuar' : 'Pausar');
    $('help').hidden = !on;
  }

  vision.onMotion = () => {};
  vision.onSwing = (s, delay) => swing(s.shot, vision.power(s.speed), delay, spinOf(s.lift));
  vision.onWarning = (text) => {
    if (!replay) showWarning('gameWarning', text);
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
    if (replay) return playReplay(dt);
    if (!over.open && !paused()) {
      stats.frames.add(elapsed, `placar ${match.score.me} a ${match.score.cpu}, ${match.phase === 'rally' ? `troca com ${stats.rally} golpes` : match.phase === 'serve' ? 'saque' : 'fim do ponto'}`);
      acc += dt;
      while (acc >= STEP) { match.step(STEP); acc -= STEP; }
      recorder.frame(match);
    }
    if (match instanceof Training) view.target(match.target);
    view.render(match, paused() ? 0 : dt);
    // Depois de desenhar: o primeiro quadro demora e comeria o tempo do aviso.
    if (match instanceof Training && match.lesson !== lesson && !paused()) { lesson = match.lesson; showScore(); say((withCamera ? LESSON : DESKTOP ? LESSON_KEYS : LESSON_TOUCH)[lesson], 2600); }
    hud(now);
  }

  function startReplay() {
    if (!recorder.best) return;
    over.close();
    replay = new Player(recorder.best);
    view.mood(null);
    $('game').classList.add('replaying');
    showWarning('gameWarning', null);
    setText('cue', '', '');
    setText('replayLabel', `Melhor ponto: ${recorder.best.hits} golpes`);
  }
  function endReplay() {
    if (!replay) return;
    replay = null;
    $('game').classList.remove('replaying');
    over.showModal();
  }
  function playReplay(dt: number) {
    const p = replay!, { scene, dt: passed, marks } = p.step(dt);
    for (const { e, at } of marks) {
      if (e.type === 'hit') { view.hit(e.by, e.stroke, e.power, e.kind, e.spin, at); if (e.by === 'me') hitSound(e.stroke === 'forehand', e.power); else cpuHitSound(); }
      if (e.type === 'bounce') { view.bounce(at); bounceSound(); }
      if (e.type === 'net') netSound();
      if (e.type === 'point') view.mood(e.to);
    }
    view.render(scene, passed, p.shot(scene, innerHeight > innerWidth));
    if (p.done) endReplay();
  }
  $('replay').onclick = startReplay;
  $('replaySkip').onclick = endReplay;

  let lastCount = 0;
  function hud(now: number) {
    if (paused()) {
      const n = Math.ceil((resumeAt - now) / 1000);
      if (n !== lastCount && !warned && !held) promptSound();
      lastCount = n;
      setText('cue', warned || held ? 'Pausado' : `Posição! ${n}`, '');
      return;
    }
    lastCount = 0;
    if (now < messageUntil) setText('cue', message, '');
    else setText('cue', match.canServe && tossed ? (withCamera ? 'Bata para sacar' : DESKTOP ? 'Espaço para sacar' : 'Arraste para sacar') : '', '');
  }

  // Um dedo por vez; o golpe sai quando ele solta a tela.
  let finger: number | null = null, path: Touch[] = [];
  const point = (e: PointerEvent): Touch => ({ t: e.timeStamp, x: e.clientX, y: e.clientY });
  canvas.onpointerdown = (e) => {
    if (withCamera || replay || finger !== null || e.button) return;
    finger = e.pointerId;
    path = [point(e)];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (e.pointerId !== finger) return;
    // Com o jogo lento, o navegador junta vários pontos num evento só; sem eles a curva do lob some.
    const all = e.getCoalescedEvents?.() ?? [];
    path.push(...(all.length ? all : [e]).map(point));
  };
  canvas.onpointercancel = (e) => { if (e.pointerId === finger) finger = null; };
  canvas.onpointerup = (e) => {
    if (e.pointerId !== finger) return;
    finger = null;
    path.push(point(e));
    // O mouse anda poucos centímetros: num monitor grande não faz sentido pedir meia tela.
    const screen = Math.min(innerWidth, innerHeight);
    const g = readGesture(path, e.pointerType === 'mouse' ? Math.min(screen, 450) : screen);
    const above = match.phase === 'serve' || match.high;
    if (g.kind !== 'tap') {
      // O lado do corpo é escolhido sozinho: o dedo só cuida da direção, da força e do tipo.
      const shot: Shot = above ? 'overhead' : g.kind === 'lob' ? 'lob' : match.side ?? 'forehand';
      return swing(shot, g.power, g.delay, g.kind === 'slice' && !above ? -0.8 : 0, g.aim);
    }
    const right = e.clientX > innerWidth / 2;
    // No terço de cima da tela o toque é por cima: saque forte ou smash.
    swing(above && e.clientY < innerHeight / 3 ? 'overhead' : right === (hand === 'right') ? 'forehand' : 'backhand', 0.5, g.delay);
  };
  $('again').onclick = () => { over.close(); start(); };
  $('overExit').onclick = $('exit').onclick = () => onExit();
  $('overCopy').onclick = () => copyFrom($('overCopy'), $('overReport'));
  over.oncancel = (e) => e.preventDefault();
  $('howto').textContent = withCamera ? '' : DESKTOP ? 'Espaço bate, setas miram, L lob, P pausa e mostra tudo. Ou arraste com o mouse.'
    : 'Arraste na direção em que a bola deve ir. Para baixo: slice. Desça e suba: lob';
  $('pause').hidden = !DESKTOP;
  $('full').hidden = !DESKTOP || !document.fullscreenEnabled;
  $('help').hidden = true;
  $('pause').onclick = () => setHeld(!held);
  $('full').onclick = () => void toggleFull();
  // Depois de um clique, o Espaço volta a ser golpe; quem chegou ao botão pelo Tab continua nele.
  $('corner').onpointerup = () => setTimeout(() => (document.activeElement as HTMLElement | null)?.blur());
  const showFull = () => setText('full', document.fullscreenElement ? 'Sair da tela cheia' : 'Tela cheia');
  async function toggleFull() {
    try { await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); } catch { /* o navegador recusou */ }
  }
  showFull();
  const released = (e: KeyboardEvent) => directions.up(e.key.toLowerCase(), performance.now());
  // Outra janela na frente: a partida espera, em vez de perder o ponto sozinha.
  const unfocused = () => { directions.clear(); if (DESKTOP && !withCamera) setHeld(true); };
  addEventListener('keyup', released);
  addEventListener('blur', unfocused);
  document.addEventListener('fullscreenchange', showFull);

  let music = load('music') !== 'off';
  const showMusic = () => { setText('music', music ? 'Música: sim' : 'Música: não'); (music ? startMusic : stopMusic)(); };
  $('music').onclick = () => { music = !music; save('music', music ? 'on' : 'off'); showMusic(); };
  showMusic();
  setText('meName', training ? 'Alvos' : 'Você');
  setText('rivalName', training ? 'Bolas' : rival);
  start();
  requestAnimationFrame(frame);

  return {
    key(k: string, e: KeyboardEvent) {
      const onButton = e.target instanceof HTMLButtonElement && (k === ' ' || k === 'enter');
      if (onButton || e.ctrlKey || e.metaKey || e.altKey) return;
      if (replay) { if (k === 'escape' || k === ' ') endReplay(); return; }
      if (over.open) return;
      if (k === 'p' || k === 'escape') return setHeld(!held);
      if (k === 'm') return $('music').click();
      if (held) { if (k === ' ') setHeld(false); return; }
      const now = performance.now();
      if (directions.down(k, now)) return e.preventDefault();
      const above = match.phase === 'serve' || match.high;
      const shot: Shot | undefined = k === ' ' ? (above ? 'overhead' : match.side ?? 'forehand') : ({ f: 'forehand', b: 'backhand', l: 'lob' } as Record<string, Shot>)[k];
      if (!shot) return;
      e.preventDefault();
      const { x, y } = directions.read(now);
      // Com Espaço, sem seta a bola vai reta; F e B sem seta deixam o tempo decidir, como na câmera.
      swing(shot, e.shiftKey ? 0.9 : 0.5, 0, y * 0.8, x ? x * 0.9 : k === ' ' ? 0 : undefined);
    },
    stop() { removeEventListener('keyup', released); removeEventListener('blur', unfocused); document.removeEventListener('fullscreenchange', showFull); live = false; stopMusic(); replay = null; $('game').classList.remove('replaying'); if (over.open) over.close(); view.dispose(); },
  };
}
