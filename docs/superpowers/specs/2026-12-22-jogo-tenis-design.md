# Jogo de tênis com câmera: documento de design

## Como começar (instruções para o Claude Code)
Leia este documento inteiro. Use `superpowers:writing-plans` (se disponível) para planejar e comece **somente pela Etapa 1**. Ao fim de cada etapa, publique, me passe o link para testar no celular e espere meu ok. Itens marcados como "(proposta)" podem mudar.

## Intenção
Um jogo de tênis com a sensação do Wii Sports Tennis, sem controle: a câmera lê o movimento do jogador, que enfrenta uma IA em diferentes dificuldades. Visual cartoon 3D de clima gótico, inspirado em Tim Burton.

## Objetivos
- Funcionar primeiro no celular e também no computador, pelo navegador.
- Swing do braço = raquetada, com resposta imediata (som e impacto).
- O personagem **corre sozinho** até a bola.
- Ser divertido sem ficar fácil demais.

## Fora do escopo por enquanto
- Controlar a corrida com as pernas (ideia futura: passo lateral como joystick).
- Multiplayer online (fase posterior).

## O que faria o jogo falhar
- Atraso perceptível entre o swing e a raquetada.
- Exigir muito espaço ou muito esforço.
- Bola difícil de ver na tela do celular.
- Copiar personagens, cenários ou músicas de Tim Burton ou da Nintendo: tudo deve ser original.

## Abordagens consideradas
| Abordagem | Prós | Contras |
|---|---|---|
| **Web: TypeScript + Three.js + MediaPipe Pose (escolhida, proposta)** | Um só código para celular e computador, abre por link | Desempenho limitado em celulares fracos |
| Unity com exportação web ou app | Ferramentas de animação melhores | Mais pesado; integrar a detecção de pose dá mais trabalho |
| App nativo | Melhor desempenho | Um código por plataforma |

## Regras do jogo
- Partida: um tie-break até 7, com 2 pontos de vantagem.
- Golpes: saque, forehand e backhand; depois lob e smash.
- Como no Wii, o **momento** do swing define a direção da bola. A direção do braço define o efeito (topspin ou slice).
- Destro ou canhoto, escolhido no início.
- A IA também corre sozinha e pode errar.

## Dificuldade (proposta)
| Nível | Velocidade | Colocação da IA | Erros da IA | Janela de acerto |
|---|---|---|---|---|
| Fácil | baixa | no meio | frequentes | larga |
| Médio | média | varia os lados | ocasionais | média |
| Difícil | alta | nos cantos | raros | curta |

Adversários originais com personalidade: paredão, agressivo e sacador (por exemplo, um espantalho e um conde vampiro).

## Visual
- Noite, lua grande, árvores secas, quadra levemente torta.
- Personagens compridos e magros, olhos enormes, contornos marcados.
- Paleta escura (roxos e azuis) com **bola verde brilhante**.
- A quadra deve continuar legível: a distorção é do cenário, não da física.

## Câmera e movimento
- Câmera frontal, celular deitado e apoiado a cerca de 2 m; enquadrar da cabeça ao quadril.
- Detectar o swing pela velocidade e direção do pulso em relação ao ombro, ignorando pequenos tremores.
- Todo o processamento no aparelho; nenhuma imagem é gravada ou enviada.
- Pequena prévia da câmera na tela e aviso quando o corpo sair do quadro.
- Se a permissão for negada ou não houver câmera, explicar o que fazer.
- Teclado ou toque como modo de teste, sem câmera.

## Restrições técnicas
- A câmera exige HTTPS: publicar no GitHub Pages ou similar (proposta).
- Meta: 30 quadros por segundo ou mais no celular, testando Safari ou Chrome.

## Etapas
1. **Teste da câmera:** tela simples que mostra o vídeo, reconhece forehand e backhand e exibe a latência. *Pronto quando:* pelo menos 9 de 10 swings forem reconhecidos no meu celular, sem disparos falsos parado.
2. **Quadra sem enfeite:** física da bola, rebatida, corrida automática, placar e uma IA.
3. **Níveis e adversários.**
4. **Visual 3D gótico,** animações e sons originais.
5. **Extras:** calibração de 10 segundos, treino com máquina de bolas, saque, lob, smash e efeitos.
6. **Acabamento:** recordes (salvos no aparelho), replay do melhor ponto, desempenho e ajuste para computador; render ainda melhor (pedido em 22/12).
7. **Depois:** dois jogadores online.

## A cargo de quem constrói
Organização do código, bibliotecas auxiliares, modelos 3D (começar com formas simples), limiares de detecção e valores de balanceamento.

## A confirmar durante os testes
Modelo do celular e distância que fica confortável.
