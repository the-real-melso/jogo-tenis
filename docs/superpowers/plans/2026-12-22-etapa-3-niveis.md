# Etapa 3: níveis e adversários – plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** três níveis e três adversários com jeito próprio de jogar, sem medidores na tela.

**Architecture:** `src/game/rivals.ts` guarda níveis e adversários como números; `levelFor(nível, rival)` combina os dois no `Level` que `Match` já usa. `view.ts` dá a cada rival uma silhueta simples.

**Spec:** `docs/superpowers/specs/2026-12-22-jogo-tenis-design.md`

## Pedido do usuário (vale para todas as etapas)
- Sem anel e sem mensagens sobre o tempo do golpe ("no tempo", "um pouco cedo"...). O jogador se guia pela bola chegando à raquete.

## Níveis e adversários
- Fácil: bola lenta, IA joga no meio, erra bastante, janela larga. Médio: velocidade média, varia os lados. Difícil: rápida, nos cantos, erra pouco, janela curta.
- Espantalho (paredão): devolve quase tudo, sem força. Conde (agressivo): bola rápida e aberta, erra mais. Coveiro (sacador): saque muito forte, corre pouco.

## Review Focus
1. Iniciante no fácil precisa ganhar → `balance.test.ts`.
2. Nenhuma combinação pode ser impossível ou travar → todas as 9 são simuladas.
3. Saque forte não pode bater na rede nem sair → `rivals.test.ts`.
4. Escolha salva inválida ou ausente → cai em médio e espantalho.

- [x] Task 1: `rivals.ts`, saque por nível, testes e balanceamento
- [x] Task 2: escolha na tela inicial, silhuetas, raquete armada; tirar anel e mensagens
- [x] Task 3: teste no navegador, publicar, conferir no ar
