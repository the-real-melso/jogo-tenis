# Jogo de tênis com câmera

Tênis no navegador, sem controle: a câmera lê o movimento do braço.
Design em `docs/superpowers/specs/`, planos em `docs/superpowers/plans/`.

**Etapa atual: 1, teste da câmera.**

    npm install
    npm run dev      # desenvolvimento
    npm test         # testes da lógica
    npm run build    # gera dist/

- A câmera só funciona em `https://` ou em `localhost`.
- `?cpu` no endereço desliga a GPU, para celulares em que ela falha.
- A imagem é analisada no aparelho. O MediaPipe tenta enviar métricas de uso ao Google; a política de segurança (CSP) em `index.html` bloqueia. Não a afrouxe sem necessidade.
- `node e2e/check.mjs destro.mjpeg canhoto.mjpeg` testa no Chromium com vídeos no lugar da câmera (precisa do Playwright; os vídeos devem repetir forehand e backhand alternados).
