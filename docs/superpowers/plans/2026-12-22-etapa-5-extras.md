# Etapa 5: extras – plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** calibração de 10 s, treino com máquina de bolas, saque por cima, lob, smash e efeitos.

**Architecture:** o detector (`swing.ts`) passa a devolver também `overhead` e `lob`, e a inclinação do golpe (`lift`). A bola ganha `spin` (`physics.ts`), lido por `stepBall` e `predictContact`. `Match` resolve os golpes novos; `Training` (`training.ts`) herda de `Match` e troca a IA pela máquina. `calibrate.ts` é puro; `mode-calibrate.ts` é a tela.

**Spec:** `docs/superpowers/specs/2026-12-22-jogo-tenis-design.md`

## Global Constraints
- Nada na tela julga o tempo do golpe nem avisa o lado durante a partida (pedido do usuário). O treino só anuncia cada bloco da aula.
- O usuário confere o visual no jogo: não enviar imagens na conversa.
- Render ainda melhor fica para a Etapa 6 (pedido do usuário em 22/12).
- Tudo no aparelho; nada é enviado.

## Review Focus
- Levantar o braço para sacar ou fazer smash não pode virar lob nem travar o golpe por cima.
- Baixar o braço depois de um golpe não pode virar smash nem saque.
- Calibração sem golpes ou fora do quadro: não salva valores ruins.
- Equilíbrio dos níveis não muda para quem só usa golpes simples.

- [x] Task 1: detector com `overhead`, `lob` e `lift`
- [x] Task 2: efeito na física; smash, lob e saque em `Match`
- [x] Task 3: `Training` e a máquina
- [x] Task 4: calibração
- [x] Task 5: telas, animação, sons, conferência e publicação
