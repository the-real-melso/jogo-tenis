# Etapa 2: quadra sem enfeite – plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** uma partida completa contra uma IA: física da bola, rebatida pela câmera, corrida automática e placar.

**Architecture:** `src/game/` tem regras puras (sem tela, passo fixo, sorteio com semente); `view.ts` só desenha o estado com Three.js. A câmera fica em `vision.ts` e serve aos dois modos: jogo e teste da Etapa 1.

**Tech Stack:** o da Etapa 1 mais Three.js 0.188.

**Spec:** `docs/superpowers/specs/2026-12-22-jogo-tenis-design.md`

## Design
- **Ciclo:** o jogador bate no momento certo para tirar a bola do alcance da IA, enquanto a janela de acerto cria o risco. Acertar o canto ganha ponto; exagerar no momento manda a bola para fora.
- **Momento define a direção**, como no Wii: cedo cruza, tarde abre, no tempo vai ao meio. A força do braço define a velocidade.
- **Lado trocado** (backhand numa bola de forehand) devolve uma bola fraca, sem perder o ponto.
- **Fora desta etapa:** níveis e adversários (3), visual gótico (4), saque elaborado, lob, smash, topspin e slice (5). O saque aqui é um golpe só, que sempre entra.

## Global Constraints
- Tie-break até 7, com 2 de vantagem. O personagem corre sozinho. Destro ou canhoto.
- Bola verde brilhante, fácil de ver a 2 m. 30 quadros/s ou mais.
- Teclado ou toque como modo sem câmera. Prévia pequena da câmera e aviso de enquadramento.

## Review Focus
1. Golpe detectado com atraso → julgado pela hora da captura; `match.test.ts`.
2. Balançar o braço sem parar → não pode ser boa estratégia; `balance.test.ts`.
3. Jogador sai do quadro no meio do ponto → o jogo pausa e volta com contagem; teste no navegador.
4. Aba em segundo plano → a partida não salta; passo limitado na tela.
5. 6 a 6 e além, ordem de saque → `score.test.ts`.

### Task 1: regras
**Files:** `src/game/{rng,physics,score,match}.ts`, `tests/{physics,score,match,balance}.test.ts`

**Interfaces (Produces):**
- `launch(from, to, T): Vec`; `stepBall(ball, dt): 'bounce' | 'net' | null`; `predictContact(ball): Contact`
- `Score(first)`: `.point(who)`, `.server`, `.winner`, `.me`, `.cpu`
- `Match({hand, seed, level, onEvent})`: `.step(dt)`, `.swing(stroke, power, delay)`

- [x] Testes falhando → implementação → testes passando → commit

### Task 2: tela e integração
**Files:** `src/vision.ts`, `src/mode-test.ts`, `src/mode-game.ts`, `src/game/view.ts`, `src/main.ts`, `src/sound.ts`, `index.html`, `src/style.css`

- [x] Quadra, jogadores e bola simples; anel que fecha no momento do golpe; aviso do lado; placar; prévia; pausa fora do quadro; fim de partida com relatório copiável
- [x] Teste no navegador: partida inteira por teclado, golpe pela câmera falsa, modo de teste da Etapa 1 intacto
- [ ] Publicar e conferir no ar
