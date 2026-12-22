# Jogo de tênis com câmera

Tênis no navegador, sem controle: a câmera lê o movimento do braço.
Design em `docs/superpowers/specs/`, planos em `docs/superpowers/plans/`.

**Etapa atual: 6, acabamento (visual realista, recordes e replay prontos; computador ajustado; falta o desempenho).** Golpes em `src/swing.ts`, calibração em `calibrate.ts`, treino em `src/game/training.ts`. Regras em `src/game/match.ts`, níveis e adversários em `rivals.ts`. Desenho: `art.ts` (materiais), `sky.ts` (céu e luz), `sculpt.ts` (escultura), `characters.ts` (bonecos), `cloth.ts` (panos), `place.ts` (quadra, comum a todos os cenários), `graveyard.ts`, `stadium.ts` e `circus.ts` (cenários), `places.ts` (lista e cor de cada um), `post.ts` (tratamento de filme), `view.ts` (junta tudo). Modos Alta e Leve. Os retratos em `public/faces` são fotos de `e2e/lab.html?retrato=count`. Tudo é gerado por código; a fonte é Mystery Quest (licença OFL).

Decisão do projeto: nada na tela julga ou marca o tempo nem o lado do golpe; o jogador se guia pela bola.

    npm install
    npm run dev      # desenvolvimento
    npm test         # testes da lógica
    npm run build    # gera dist/

- A câmera só funciona em `https://` ou em `localhost`.
- `?cpu` no endereço desliga a GPU, para celulares em que ela falha.
- A imagem é analisada no aparelho. O MediaPipe tenta enviar métricas de uso ao Google; a política de segurança (CSP) em `index.html` bloqueia. Não a afrouxe sem necessidade.
- `node e2e/check.mjs destro.mjpeg canhoto.mjpeg` testa no Chromium com vídeos no lugar da câmera (precisa do Playwright; os vídeos devem repetir forehand e backhand alternados).
- `node e2e/game.mjs pasta camera.mjpeg` joga uma partida no Chromium e testa a pausa. `?debug` no endereço expõe `match` no console.

**Dedo:** `src/swipe.ts` lê o arrasto (direção = mira, velocidade = força, para baixo = slice, desce e sobe = lob).
**Sem internet:** `scripts/build-sw.mjs` gera `dist/sw.js` a cada build. O jogo é guardado na primeira visita; os arquivos da câmera, só depois do primeiro uso dela.

**Visual (modo Alta):** `public/photos` traz materiais e uma estátua do [Poly Haven](https://polyhaven.com) (CC0), reduzidos por `scripts/photos.py` e `scripts/statue.mjs`. `src/game/photos.ts` baixa tudo na primeira partida em Alta; se falhar, o jogo usa os materiais calculados. O modo Leve não baixa nada disso.

**Recordes e replay:** `src/records.ts` guarda resultados só no aparelho (`localStorage`). `src/game/replay.ts` grava posições, não vídeo: o melhor ponto da partida fica na memória até a próxima.

**Computador:** `DESKTOP` em `src/util.ts` detecta mouse. Teclas em `src/keys.ts` e `mode-game.ts`; pausa, ajuda e tela cheia só aparecem ali. O fundo da tela inicial (`public/photos/fundo.webp`) é uma foto do próprio jogo e só é baixado em telas grandes.
