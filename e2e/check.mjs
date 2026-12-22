// Verificação no Chromium com um vídeo no lugar da câmera.
// Uso: npm run build && node e2e/check.mjs destro.mjpeg canhoto.mjpeg [segundos] [pasta-das-imagens]
import { createRequire } from 'node:module';
import { preview } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const [fileRight, fileLeft, seconds = '30', shots = '.'] = process.argv.slice(2);
const server = await preview({ preview: { port: 4199 } });
const url = server.resolvedUrls.local[0];
const phone = { viewport: { width: 844, height: 390 }, hasTouch: true };

let failed = false;
const check = (label, ok) => { if (!ok) failed = true; console.log(ok ? 'OK   ' : 'FALHA', label); };

async function run(name, args, body, opts = {}) {
  const browser = await chromium.launch({ args });
  const page = await (await browser.newContext({ ...phone, ...opts })).newPage();
  const external = [];
  page.on('response', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(url)) external.push(r.url()); });
  page.on('console', (m) => { if (/Security Policy/i.test(m.text())) console.log(`[${name}] CSP:`, m.text().slice(0, 160)); });
  page.on('pageerror', (e) => console.log(`[${name}] ERRO`, e.message));
  await page.goto(url + '?cpu');
  await body(page);
  check(`${name}: nenhuma resposta de fora do site`, external.length === 0);
  await browser.close();
}

await run('sem-permissao', [], async (page) => {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError'));
  });
  await page.screenshot({ path: `${shots}/inicio.png` });
  await page.click('#play');
  await page.waitForSelector('#error:not([hidden])');
  check('sem-permissao: mensagem explica o que fazer', /permita a câmera/.test(await page.textContent('#error')));
});

const fake = (file) => ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${file}`];
for (const hand of ['right', 'left'])
  await run(hand, fake(hand === 'left' ? fileLeft : fileRight), async (page) => {
    if (hand === 'left') await page.click('text=Canhoto');
    await page.evaluate(() => {
      window.log = [];
      new MutationObserver(() => {
        const t = document.getElementById('big').textContent;
        if (/^(FORE|BACK)HAND$/.test(t)) window.log.push(`${(performance.now() / 1000).toFixed(1)}s ${t}`);
      }).observe(document.getElementById('big'), { childList: true });
    });
    await page.click('#open');
    await page.waitForSelector('#test:not([hidden])', { timeout: 60000 });
    if (hand === 'left') await page.click('#guided');
    for (let i = 0; i < Number(seconds); i++) {
      await page.waitForTimeout(1000);
      if (i === 6) await page.screenshot({ path: `${shots}/app-${hand}.png` });
    }
    if (await page.isVisible('#result')) {
      await page.screenshot({ path: `${shots}/resultado.png` });
      console.log(await page.textContent('#report'));
    }
    const strokes = await page.evaluate(() => window.log.map((l) => l.split(' ')[1][0]).join(''));
    // O vídeo repete F, B, F, B a cada volta.
    check(`${hand}: golpes na ordem do vídeo (${strokes})`, strokes.length >= 4 && 'FBFBFBFBFBFB'.startsWith(strokes));
    console.log(`[${hand}]`, await page.evaluate(() => ({
      log: window.log, atraso: latency.textContent, analise: work.textContent, fps: fps.textContent,
      aviso: warning.hidden ? null : warning.textContent,
    })));
  });
await server.close();
process.exitCode = failed ? 1 : 0;
