// Joga no Chromium. Uso: npm run build && node e2e/game.mjs [pasta-das-imagens] [treino | dedo | alta | estadio | circo | computador | camera.mjpeg [calibrar | offline]]. Com vídeo testa a câmera; sem, o teclado.
// O vídeo deve ter golpes nos primeiros ~20 s e depois a cena vazia, para testar a pausa.
import { createRequire } from 'node:module';
import { preview } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const [shots = '.', camera] = process.argv.slice(2);
const server = await preview({ preview: { port: 4198 } });
const url = server.resolvedUrls.local[0] + '?debug&cpu';
let failed = false;
const check = (label, ok, info = '') => { if (!ok) failed = true; console.log(ok ? 'OK   ' : 'FALHA', label, info); };
const phone = { viewport: { width: 844, height: 390 }, hasTouch: true };

async function open(args = [], device = phone) {
  const browser = await chromium.launch({ args });
  const page = await (await browser.newContext(device)).newPage();
  page.on('pageerror', (e) => check('sem erro na página', false, e.message + ' ' + (e.stack ?? '').split('\n').slice(1, 3).join(' ')));
  await page.goto(url);
  return { browser, page };
}

async function keyboard() {
  const { browser, page } = await open();
  await page.screenshot({ path: `${shots}/g-inicio.png`, fullPage: false });
  await page.click('text=Conde');
  await page.click('text=Difícil');
  await page.click('text=Leve'); // sem placa de vídeo, o modo Alta não roda em tempo real
  await page.click('#nocam');
  await page.waitForSelector('#game:not([hidden])');
  check('rival escolhido aparece no placar', (await page.textContent('#rivalName')) === 'Conde');
  await page.waitForFunction(() => match.canServe);
  await page.screenshot({ path: `${shots}/g-saque.png` });
  await page.keyboard.press('f');
  // Rebate a primeira bola pelo teclado, em tempo real.
  await page.waitForFunction(() => match.receiver === 'me' && match.phase === 'rally', null, { timeout: 15000 });
  const fire = () => page.evaluate(() => new Promise((done) => {
    const f = () => {
      if (match.canServe) dispatchEvent(new KeyboardEvent('keydown', { key: 'f' })); // o ponto pode ter acabado: espera a próxima bola
      if (match.receiver !== 'me' || !match.contact || match.time < match.contact.time - 0.02) return requestAnimationFrame(f);
      const cue = document.getElementById('cue').textContent;
      dispatchEvent(new KeyboardEvent('keydown', { key: match.side[0] }));
      done([match.receiver, cue]);
    };
    f();
  }));
  const [receiver, cue] = await fire();
  check('nenhum aviso de lado', cue === '', cue);
  check('tecla rebate a bola', receiver === 'cpu');
  const load = await page.evaluate(() => { view.renderer.info.autoReset = true; const r = view.renderer.info; return { draws: r.render.calls, tris: r.render.triangles, geos: r.memory.geometries, tex: r.memory.textures }; });
  check('até 120 chamadas de desenho', load.draws <= 120, JSON.stringify(load));
  await page.waitForTimeout(120);
  await page.screenshot({ path: `${shots}/g-batida.png` });
  // Acelera o resto da partida.
  await page.evaluate(() => {
    const m = match;
    let plan = null, at = 0;
    for (let i = 0; i < 120 * 1200 && m.phase !== 'over'; i++) {
      m.step(1 / 120);
      recorder.frame(m);
      if (m.canServe) m.swing('forehand', 0.5, 0);
      if (m.phase !== 'rally' || m.receiver !== 'me' || !m.contact) continue;
      if (plan !== m.contact) { plan = m.contact; at = m.contact.time + Math.sin(i) * 0.17; }
      if (at && m.time >= at) { at = 0; m.swing(m.side, 0.5, 0); }
    }
  });
  await page.waitForSelector('#over[open]');
  check('partida termina com vencedor', /venceu/.test(await page.textContent('#overTitle')), await page.textContent('#overScore'));
  console.log(await page.textContent('#overReport'));
  await page.screenshot({ path: `${shots}/g-fim.png` });
  check('fim de jogo oferece o melhor ponto', await page.isVisible('#replay'));
  await page.click('#replay');
  check('replay esconde o placar', await page.isHidden('#score') && await page.isVisible('#replaySkip'));
  await page.waitForFunction(() => playing()?.cuts > 0 || !playing(), null, { timeout: 40000 });
  await page.screenshot({ path: `${shots}/g-replay.png` });
  await page.click('#replaySkip');
  check('pular volta ao resultado', await page.isVisible('#over[open]') && await page.evaluate(() => !playing()));
  await page.click('#again');
  check('jogar de novo zera o placar', (await page.textContent('#scoreMe')) === '0');
  await page.click('#exit');
  check('sair volta ao início', await page.isVisible('#start'));
  await page.click('#openRecords');
  const table = await page.textContent('#recordsBody');
  check('recordes guardam a partida', /Sem câmera/.test(table) && /[01] de 1/.test(table), table.slice(0, 90));
  await page.screenshot({ path: `${shots}/g-recordes.png` });
  await page.click('#recordsClose');
  await page.reload();
  check('escolhas ficam lembradas', await page.isChecked('[value=count]') && await page.isChecked('[value=hard]'));
  await page.click('#nocam');
  await page.waitForSelector('#game:not([hidden])');
  const memory = () => page.evaluate(() => JSON.stringify(view.renderer.info.memory));
  await page.waitForFunction(() => match.canServe);
  const first = await memory();
  for (let i = 0; i < 3; i++) { await page.click('#exit'); await page.click('#nocam'); await page.waitForSelector('#game:not([hidden])'); await page.waitForFunction(() => match.canServe); }
  check('entrar e sair não acumula memória', (await memory()) === first, first);
  await page.setViewportSize({ width: 390, height: 780 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}/g-retrato.png` });
  await browser.close();
}

async function training() {
  const { browser, page } = await open();
  await page.click('text=Leve');
  await page.click('#face-machine');
  await page.evaluate(() => { window.cues = []; new MutationObserver(() => cues.push(document.getElementById('cue').textContent)).observe(document.getElementById('cue'), { childList: true }); });
  await page.click('#nocam');
  await page.waitForSelector('#game:not([hidden])');
  await page.waitForFunction(() => cues.includes('Forehand'));
  check('treino anuncia o bloco', true);
  check('treino mostra alvos e bolas', /Alvos.*Bolas/s.test(await page.textContent('#score')));
  await page.waitForFunction(() => match.phase === 'rally', null, { timeout: 20000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/g-treino.png` });
  await page.evaluate(() => {
    let done = null;
    for (let i = 0; i < 120 * 400 && match.phase !== 'over'; i++) {
      match.step(1 / 120);
      if (match.phase !== 'rally' || match.receiver !== 'me' || !match.contact || match.contact === done || match.time < match.contact.time) continue;
      done = match.contact;
      const key = match.high ? ' ' : match.lesson === 'lob' ? 'l' : match.side[0];
      if (i % 2) dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      dispatchEvent(new KeyboardEvent('keydown', { key }));
      dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp' }));
    }
  });
  await page.waitForSelector('#over[open]');
  const report = await page.textContent('#overReport');
  check('treino termina e conta os golpes novos', /Treino completo/.test(await page.textContent('#overTitle')) && /smash/.test(report) && /lob/.test(report) && /topspin/.test(report), report.split('\n').slice(1, 3).join(' | '));
  await browser.close();
}

async function withCamera() {
  const { browser, page } = await open(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${camera}`]);
  await page.click('text=Leve'); await page.click('#play');
  await page.waitForSelector('#test.calibrating:not([hidden])', { timeout: 60000 });
  await page.click('#calibSkip');
  await page.setViewportSize({ width: 400, height: 190 }); // tela pequena: sem placa de vídeo, o 3D atrasaria a câmera
  await page.waitForSelector('#game:not([hidden])', { timeout: 60000 });
  await page.waitForFunction(() => match.phase !== 'serve', null, { timeout: 30000 });
  check('golpe na câmera saca', true);
  await page.screenshot({ path: `${shots}/g-camera.png` });
  await page.waitForFunction(() => document.getElementById('cue').textContent === 'Pausado', null, { timeout: 40000 });
  const t0 = await page.evaluate(() => match.time);
  await page.waitForTimeout(1500);
  check('fora do quadro pausa a partida', (await page.evaluate(() => match.time)) === t0);
  await page.screenshot({ path: `${shots}/g-pausa.png` });
  await page.waitForFunction((t) => match.time > t, t0, { timeout: 30000 });
  check('voltar ao quadro retoma', true);
  await browser.close();
}
/** Vídeo com golpes o tempo todo: a calibração termina sozinha, é lembrada e não volta na partida seguinte. */
async function calibration() {
  const { browser, page } = await open(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${camera}`]);
  await page.click('text=Leve');
  await page.click('#calibrate');
  await page.waitForSelector('#test.calibrating:not([hidden])', { timeout: 60000 });
  await page.waitForTimeout(5500);
  await page.screenshot({ path: `${shots}/g-calibra.png` });
  await page.waitForSelector('#start:not([hidden])', { timeout: 45000 });
  const saved = await page.evaluate(() => localStorage.getItem('calib-right'));
  check('calibração termina e fica salva', !!saved, saved);
  await page.click('#play');
  await page.waitForSelector('#game:not([hidden])', { timeout: 30000 });
  check('partida seguinte não pede calibração', !(await page.isVisible('#test')));
  await browser.close();
}
/** Arrasto de verdade pela tela, com o dedo. */
async function finger() {
  const { browser, page } = await open();
  await page.click('text=Leve');
  await page.click('#nocam');
  await page.waitForSelector('#game:not([hidden])');
  await page.evaluate(() => { window.swings = []; const f = match.swing.bind(match); match.swing = (...a) => { swings.push(a); f(...a); }; });
  const touch = await page.context().newCDPSession(page);
  const drag = async (...pts) => {
    // 40 ms entre os pontos, como num dedo real, por mais lento que o teste esteja.
    const t0 = Date.now() / 1000, send = (type, i, touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: t0 + i * 0.04 });
    await Promise.all([...pts.map(([x, y], i) => send(i ? 'touchMove' : 'touchStart', i, [{ x, y }])), send('touchEnd', pts.length - 0.9, [])]);
  };
  const last = () => page.evaluate(() => swings.at(-1));
  await page.waitForFunction(() => match.canServe && document.getElementById('cue').textContent === 'Arraste para sacar', null, { timeout: 20000 });
  let served = false;
  for (let i = 0; i < 8 && !served; i++) { // entre duas subidas da bola o arrasto não conta
    await drag([400, 300], [400, 240], [400, 150]);
    served = await page.evaluate(() => match.phase === 'rally');
    if (!served) await page.waitForTimeout(250);
  }
  check('arrastar saca', served, JSON.stringify(await last()));
  await drag([400, 300], [340, 240], [280, 180]);
  const left = await last();
  check('diagonal para a esquerda mira a esquerda', left[4] < -0.8, JSON.stringify(left));
  await drag([400, 150], [400, 200], [400, 260], [440, 200], [480, 140]);
  const lob = await last();
  check('descer e subir pede lob para a direita', lob[0] === 'lob' && lob[4] > 0.3, JSON.stringify(lob));
  await browser.close();
}

/** Abre com internet uma vez, desliga o servidor e joga de novo. */
async function noInternet() {
  const { browser, page } = await open(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${camera}`]);
  await page.waitForFunction(() => /com o dedo/.test(document.getElementById('offline').textContent), null, { timeout: 15000 });
  check('jogo com o dedo fica guardado sozinho', true);
  await page.click('text=Leve');
  await page.click('#play');
  await page.click('#calibSkip', { timeout: 60000 });
  await page.waitForSelector('#game:not([hidden])', { timeout: 30000 });
  await page.click('#exit');
  await page.waitForFunction(() => /com ou sem câmera/.test(document.getElementById('offline').textContent), null, { timeout: 10000 });
  check('câmera fica guardada depois do primeiro uso', true);
  await page.goto('about:blank');
  server.httpServer.closeAllConnections();
  await server.close();
  check('servidor desligado', await fetch(url).then(() => false, () => true));
  const again = await page.context().newPage();
  await again.goto(url);
  await again.click('#nocam');
  await again.waitForSelector('#game:not([hidden])', { timeout: 30000 });
  check('sem internet: joga sem câmera', true);
  await again.click('#exit');
  await again.click('#play');
  await again.click('#calibSkip', { timeout: 60000 });
  await again.waitForSelector('#game:not([hidden])', { timeout: 30000 });
  check('sem internet: joga com câmera', await again.isVisible('#preview'));
  await browser.close();
}
/** Modo Alta: baixa os materiais, não acumula memória entre partidas e abre mesmo se eles falharem. */
async function highQuality() {
  const { browser, page } = await open();
  await page.setViewportSize({ width: 400, height: 200 });
  const enter = async () => { await page.click('#nocam'); await page.waitForSelector('#game:not([hidden])', { timeout: 60000 }); await page.waitForFunction(() => match.canServe && view.renderer.info.render.frame > 3, null, { timeout: 60000 }); };
  const memory = () => page.evaluate(() => JSON.stringify(view.renderer.info.memory));
  await enter();
  const first = await memory();
  await page.click('#exit'); await enter();
  await page.click('#exit'); await enter();
  check('Alta: entrar e sair não acumula memória', (await memory()) === first, first + ' ' + (await memory()));
  await page.context().route('**/photos/**', (r) => r.abort());
  await page.context().addInitScript(() => { delete Navigator.prototype.serviceWorker; });
  const other = await page.context().newPage();
  await other.goto(url);
  await other.setViewportSize({ width: 400, height: 200 });
  await other.click('#nocam');
  await other.waitForSelector('#game:not([hidden])', { timeout: 60000 });
  check('Alta: abre mesmo sem os materiais', true);
  await browser.close();
}
/** Estádio e circo: torcida reage, placar acompanha, a escolha fica guardada e trocar de quadra não acumula memória. */
async function arena(name, id) {
  const { browser, page } = await open();
  await page.click('text=Leve');
  await page.click('text=Noiva');
  const enter = async (place) => { await page.click(`text=${place}`); await page.click('#nocam'); await page.waitForSelector('#game:not([hidden])'); await page.waitForFunction(() => match.canServe && view.renderer.info.render.frame > 3, null, { timeout: 30000 }); };
  const memory = () => page.evaluate(() => JSON.stringify(view.renderer.info.memory));
  await enter(name);
  const first = await memory();
  check('placar do cenário começa em 0', (await page.evaluate(() => view.world.board.shown)) === '0|0');
  await page.waitForFunction(() => /sacar/.test(document.getElementById('cue').textContent)); // a bola do saque já subiu
  await page.keyboard.press('f');
  await page.waitForFunction(() => view.world.joy.value > 0.2, null, { timeout: 40000 }); // ninguém rebate: o ponto acaba
  check('torcida vibra quando o ponto acaba', true);
  await page.waitForFunction(() => view.world.board.shown === `${match.score.me}|${match.score.cpu}` && view.world.board.shown !== '0|0', null, { timeout: 8000 });
  check('placar do cenário acompanha', true, await page.evaluate(() => view.world.board.shown));
  let most = 0;
  for (let i = 0; i < 12; i++) { most = Math.max(most, await page.evaluate(() => view.renderer.info.render.calls)); await page.waitForTimeout(150); }
  check('até 120 chamadas de desenho', most > 0 && most <= 120, String(most));
  await page.screenshot({ path: `${shots}/g-${id}.png` });
  await page.click('#exit'); await enter('Cemitério');
  await page.click('#exit'); await enter(name);
  check('trocar de quadra não acumula memória', (await memory()) === first, first + ' ' + (await memory()));
  await page.reload();
  check('quadra e rival ficam guardados', await page.evaluate((id) => document.querySelector(`input[value=${id}]`).checked && document.querySelector('input[value=bride]').checked, id));
  await browser.close();
}
/** Computador: teclado com mira, pausa, janela sem foco e botões. */
async function desktop() {
  const { browser, page } = await open([], { viewport: { width: 1280, height: 720 } });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/g-pc-inicio.png` });
  await page.click('text=Leve');
  await page.click('#nocam');
  await page.waitForSelector('#game:not([hidden])');
  await page.waitForFunction(() => match.canServe && /Espaço/.test(document.getElementById('cue').textContent), null, { timeout: 20000 });
  check('pede Espaço para sacar', true);
  await page.evaluate(() => { window.calls = []; const old = match.swing.bind(match); match.swing = (...a) => { calls.push(a); old(...a); }; });
  await page.keyboard.press('Space');
  check('Espaço saca reto', await page.evaluate(() => calls[0][0] === 'overhead' && calls[0][4] === 0), await page.evaluate(() => JSON.stringify(calls[0])));
  await page.keyboard.down('ArrowLeft'); await page.keyboard.down('ArrowUp'); await page.keyboard.down('Shift');
  await page.keyboard.press('Space');
  for (const k of ['ArrowLeft', 'ArrowUp', 'Shift']) await page.keyboard.up(k);
  const c = await page.evaluate(() => calls.at(-1));
  check('setas miram, dão efeito e Shift bate forte', c[4] === -0.9 && c[3] === 0.8 && c[1] === 0.9, JSON.stringify(c));
  await page.waitForTimeout(500);
  await page.keyboard.press('b');
  check('soltar a seta volta ao normal', await page.evaluate(() => calls.at(-1)[4] === undefined && calls.at(-1)[3] === 0));
  await page.keyboard.press('p');
  const still = async () => { const t = await page.evaluate(() => match.time); await page.waitForTimeout(600); return t === await page.evaluate(() => match.time); };
  check('P pausa e mostra as teclas', await page.isVisible('#help') && await still());
  await page.screenshot({ path: `${shots}/g-pc-pausa.png` });
  await page.keyboard.press('p');
  await page.waitForTimeout(1600);
  check('P continua', await page.isHidden('#help') && !(await still()));
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  check('janela sem foco pausa', await still());
  await page.keyboard.press('Space');
  check('Espaço também continua', await page.isHidden('#help'));
  await page.click('#music');
  const n = await page.evaluate(() => calls.length), music = await page.textContent('#music');
  await page.waitForTimeout(1300);
  await page.keyboard.press('Space');
  check('depois de clicar num botão, Espaço ainda bate', await page.evaluate(() => calls.length) === n + 1 && await page.textContent('#music') === music);
  check('tem tela cheia', await page.isVisible('#full'));
  await page.click('#full');
  await page.waitForFunction(() => /Sair da tela/.test(document.getElementById('full').textContent), null, { timeout: 5000 });
  check('tela cheia liga', true);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/g-pc-jogo.png` });
  await browser.close();
}
await (camera === 'computador' ? desktop() : camera === 'alta' ? highQuality() : camera === 'estadio' ? arena('Estádio', 'stadium') : camera === 'circo' ? arena('Circo', 'circus') : camera === 'dedo' ? finger() : process.argv[4] === 'offline' ? noInternet() : process.argv[4] === 'calibrar' ? calibration() : camera === 'treino' ? training() : camera ? withCamera() : keyboard()); // um de cada vez, para um não roubar processador do outro
await server.close();
process.exitCode = failed ? 1 : 0;
