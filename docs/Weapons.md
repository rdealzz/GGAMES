# Armas

Código: `src/weapons/` (números, balística e modelos), `Game.fire` (tiro), `src/animation/visao.js` (arma na mão), `src/rendering/efeitos.js`. As formas são esculpidas em `tools/armas/*.mjs`.

## O que existe
- 15 armas de fogo e faca, cada uma com dano, cadência, dispersão, coice, peso ao andar e perda por distância (`weapons.js`).
- **Assinatura por arma** (tabela `COICE`): desenho do recuo, pressa para a mira voltar, tranco na mão (para trás, para cima, giro e guinada), tempo de saque, tamanho do clarão.
- Dispersão por movimento, ar, agachar, mira e rajada.
- **Recarga em etapas**: pente sai, pente entra, ferrolho. A arma lembra onde parou e termina sozinha quando volta à mão.
- **Penetração e ricochete** (`balistica.js`).
- Clarão, cápsula, traçante, fumaça, faísca, poeira e furo conforme o material, também na saída da bala.
- Cadência exata e clique adiantado de 0,09 s.

## Coice: duas metades
| Metade | Campos | Efeito |
| --- | --- | --- |
| Regra | `mira`, `lado`, `volta` | para onde a bala vai; igual toda vez, dá para aprender |
| Mão | `tras`, `sobe`, `gira`, `guina`, `hz`, `freio` | só imagem, em metros, radianos e balanços por segundo |

A subida total de um pente das automáticas ficou a até 15% da anterior, e há teste para isso. Mirando, a arma gira em volta da mira, então o ponto não sai do centro. Sem mirar, a tela acompanha 55% do recuo e a mira na tela sobe o resto: ela marca sempre onde a bala vai.

## Recarga
| Momento | Fração do tempo | Se trocar de arma depois |
| --- | --- | --- |
| Pente sai | 0,19 | volta sem pente, continua de 0,355 |
| Pente entra | 0,602 | já está cheia; se estava vazia, falta só o ferrolho |
| Ferrolho solta | 0,815 | pronta |

O tempo total é o de antes. As balas do pente tirado voltam à reserva na hora: nenhuma se perde nem se ganha. As espingardas de bomba seguem cartucho a cartucho.

## Balística
Cada arma tem `atravessa`. Cada parede cobra `casca` + `metro` × espessura (tabela `PAREDE`); o que sobra multiplica o dano.

| Obstáculo | Pistola | Fuzil | AWP |
| --- | --- | --- | --- |
| Caixote (1,4 m, oco) | para (Desert Eagle: 38%) | passa com cerca de 60% | passa com 79% |
| Contêiner (2 a 4 m, oco) | para | passa com 22% a 39% | passa com cerca de 60% |
| Mureta de concreto (0,8 m) | para | para | passa com 35% (SSG 08: 15%) |
| Muro e prédio | para | para | para |

Submetralhadora e espingarda param em tudo da tabela.

Ricochete (tabela `RASPA`): chapa até 11,5°, concreto e chão em ângulos bem menores, uma vez por bala. Não há sorteio: o mesmo tiro no mesmo lugar faz sempre a mesma coisa.

## O que falta
| Item | Por quê |
| --- | --- |
| Som próprio por arma, em camadas | módulo 6 (áudio) |
| Recarga desenhada para cada arma | hoje há uma por tipo (fuzil, pistola, bomba), com amplitude própria |

## Regra
Número de arma só em `weapons.js` e `balistica.js`. Medida de encaixe só em `medidas.js`, que é tabela pura e pode ser usada sem tela.
