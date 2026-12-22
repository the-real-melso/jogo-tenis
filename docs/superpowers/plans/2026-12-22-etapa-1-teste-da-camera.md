# Etapa 1: teste da câmera – plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** página que mostra a câmera, reconhece forehand e backhand, exibe a latência e mede o critério "9 de 10, sem disparos falsos parado".

**Architecture:** a lógica (corpo, swing, enquadramento, teste guiado) fica em módulos puros, testados sem câmera. `main.ts` liga câmera → MediaPipe → lógica → tela. Tudo é servido pelo próprio site.

**Tech Stack:** TypeScript, Vite, Vitest, @mediapipe/tasks-vision (Pose Landmarker lite), GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-22-jogo-tenis-design.md`

## Global Constraints
- Somente a Etapa 1; Three.js, quadra e IA ficam para depois.
- Interface em português; destro ou canhoto escolhido no início.
- Celular deitado a cerca de 2 m, enquadrando da cabeça ao quadril.
- Meta: 30 quadros por segundo ou mais. A câmera exige HTTPS.
- Nenhuma imagem gravada ou enviada. O MediaPipe envia métricas ao Google por padrão: a CSP `connect-src 'self'` bloqueia.

## Review Focus
1. Preparação ou volta do golpe contada como golpe oposto → teste em `swing.test.ts`.
2. Marcador do pulso "pulando" por um quadro → não dispara; `swing.test.ts`.
3. Celular lento (15 quadros/s) → ainda reconhece; `swing.test.ts`.
4. Canhoto e imagem espelhada → lados corretos; `body.test.ts` e teste no navegador.
5. Câmera negada, ausente, ocupada ou navegador interno de app → mensagem com o que fazer; `camera.test.ts`.

### Task 1: lógica pura
**Files:** `src/body.ts`, `src/swing.ts`, `src/trial.ts`, `src/camera.ts` e `tests/*.test.ts` de mesmo nome.

**Interfaces (Produces):**
- `BodyTracker(hand).sample(landmarks, aspect, t): ArmSample | null`, `ArmSample = {t, u, v}`: pulso em relação ao centro dos ombros, em troncos; `u > 0` = lado da mão dominante.
- `framing(landmarks | null): string | null`: aviso de enquadramento ou `null` se ok.
- `SwingDetector(minSpeed).push(ArmSample): Swing | null`, `Swing = {stroke, t, speed}`.
- `Trial(startT, prompts)`: `.view(t)`, `.swing(stroke, t)`, `.motion(speed, t)`, `.report()`.
- `cameraErrorMessage(name): string`.

**Regra do swing:** forehand começa fora do ombro dominante e cruza para dentro; backhand começa do lado oposto e cruza para o dominante. Isso separa o golpe da preparação, que tem a mesma direção do golpe oposto. Exige velocidade mínima em dois intervalos seguidos; depois, pausa de 500 ms e braço desacelerado para rearmar.

- [x] Escrever os testes; `npx vitest run` deve falhar por módulos ausentes
- [x] Implementar; `npx vitest run` deve passar
- [x] Commit

### Task 2: tela e câmera
**Files:** `index.html`, `src/style.css`, `src/pose.ts`, `src/sound.ts`, `src/main.ts`, `vite.config.ts`, `scripts/copy-wasm.mjs`, `public/models/pose_landmarker_lite.task`.

- [x] Vídeo espelhado com esqueleto, aviso de enquadramento, golpe em letras grandes com som, contadores, latência, quadros/s, sensibilidade, teste guiado (10 golpes + 15 s parado) e relatório copiável
- [x] Teclas F/B e botões como modo sem câmera
- [x] GPU com queda para CPU; aviso se a câmera parar
- [x] `npm run build` sem erros; commit

### Task 3: verificação no navegador e publicação
**Files:** `e2e/check.mjs`, `.github/workflows/pages.yml`, `README.md`.

- [x] No Chromium, com vídeo como câmera falsa: esqueleto detectado, golpes com o lado certo, nenhum golpe parado, nenhuma requisição externa concluída, erro de permissão explicado
- [ ] Publicar no GitHub Pages e abrir o link publicado
