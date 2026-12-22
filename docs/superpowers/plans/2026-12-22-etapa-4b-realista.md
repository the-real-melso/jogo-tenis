# Etapa 4b: render realista – plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** trocar o desenho cartoon por um render de cinema, na linha da referência do usuário (luz baixa por trás, chão que reflete, névoa, mato, tratamento de filme), com bonecos góticos originais.

**Architecture:** `art.ts` = materiais físicos com relevo calculado e névoa; `sky.ts` = céu e luz ambiente; `sculpt.ts` = escultura por distância (surface nets) com pele de esqueleto; `characters.ts` = quatro bonecos e animação por cinemática inversa; `world.ts` = quadra e cenário; `post.ts` = brilho, raios e cor; `view.ts` junta. Regras e modos não mudam.

**Spec:** `docs/superpowers/specs/2026-12-22-jogo-tenis-design.md`. **Mudança pedida pelo usuário em 22/12:** "Visual realista" deixa de estar fora do escopo.

## Global Constraints
- Personagens originais; nada copiado de Tim Burton (o usuário pediu "personagens do Tim Burton": fazemos o clima, não os personagens).
- Bola verde como o ponto mais visível da tela. Linhas da quadra legíveis.
- Dois modos, Alta e Leve; Alta desce sozinha se o aparelho não acompanhar.
- Sem arquivos externos: tudo calculado, nada baixado de fora (CSP).

- [x] Task 1: materiais, céu, pós-processamento
- [x] Task 2: escultura, esqueleto, animação
- [x] Task 3: cenário e quadra
- [x] Task 4: modos Alta e Leve, retratos, conferir em imagem, publicar
