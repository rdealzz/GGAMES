# Jogabilidade

Código: `src/gameplay/`. As regras não conhecem a tela: avisam o que houve por `emit(tipo, ...)`, e `index.js` decide som, imagem e texto.

| Modo | Classe | Resumo |
| --- | --- | --- |
| Rodadas | `Game` | 4 contra 4, compra no começo, invadir ou defender um terminal |
| Mata-mata | `Game` com `ffa` | todos contra todos, renasce |
| Zumbis | `Horda` (herda `Game`) | horda sem fim no mapa Quarentena |

## Laço
`index.js` lê a entrada uma vez por quadro e roda zero ou mais passos de 1/128 s: jogador, regras, gatilho. Depois desenha um ponto entre os dois últimos passos ([Physics](Physics.md)).

## Como a sensação é montada
| Efeito | Onde |
| --- | --- |
| passada, inércia, pouso, tremor do tiro, inclinação, FOV | `player/camera.js` |
| atraso, balanço, respiração e coice da arma | `animation/visao.js` |
| tolerância do pulo e do clique | `physics/movimento.js`, `Fighter.pedeTiro` |

**Regra:** efeito de câmera só mexe em posição, inclinação (roll) e abertura. Girar a mira faz o tiro sair fora do centro. A versão anterior fazia isso no pouso e na passada.

O ajuste "Movimento da câmera" vai de 0 a 1. Quem pede menos movimento no sistema começa em 0,2.
