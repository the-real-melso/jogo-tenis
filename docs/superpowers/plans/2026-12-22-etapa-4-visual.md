# Etapa 4: visual gótico, animações e sons – plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** trocar as formas simples por um mundo gótico cartoon original, com personagens animados, música e sons próprios.

**Architecture:** `art.ts` tem material cartoon, contorno e ajudantes de malha; `characters.ts` monta e anima os quatro personagens; `world.ts` monta o cenário; `view.ts` junta tudo; `portraits.ts` fotografa os rivais para a tela inicial; `music.ts` toca a valsa. As regras do jogo não mudam.

**Spec:** `docs/superpowers/specs/2026-12-22-jogo-tenis-design.md`

## Global Constraints
- Noite, lua grande, árvores secas, quadra levemente torta. Personagens compridos e magros, olhos enormes, contornos marcados.
- Roxos e azuis; o verde brilhante é só da bola (e do que é do jogador na interface). Linhas da quadra retas e legíveis.
- Tudo original: nada de personagens, cenários ou músicas de Tim Burton ou da Nintendo (sem colina em espiral).
- 30 quadros/s ou mais com a câmera ligada: até 120 chamadas de desenho, sem sombras dinâmicas nem pós-processamento.
- Sem aviso de lado, anel ou julgamento de tempo (pedido do usuário).

## Review Focus
1. Bola perdida contra o cenário → comparar em imagem no fundo, na rede e perto.
2. Música cobrindo o quique, que é a pista de tempo → música bem mais baixa e com botão de desligar.
3. Celular em pé → céu cobre a tela toda.
4. Sair e entrar várias vezes → memória liberada; contagem de geometrias volta ao mesmo valor.

- [x] Task 1: arte e personagens
- [x] Task 2: cenário, bola, partículas, retratos e telas
- [x] Task 3: sons e música
- [x] Task 4: conferir em imagem, medir chamadas de desenho, publicar
