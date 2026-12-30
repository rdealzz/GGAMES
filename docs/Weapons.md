# Armas

Código: `src/weapons/` (números e modelos), `Game.fire` (tiro), `src/animation/visao.js` (arma na mão), `src/rendering/efeitos.js`. As formas são esculpidas em `tools/armas/*.mjs`.

## O que existe
- 15 armas de fogo e faca, cada uma com dano, cadência, dispersão, coice, desenho de recuo, peso ao andar e perda por distância (`weapons.js`).
- Dispersão por movimento, ar, agachar, mira e rajada; recuperação do recuo.
- Clarão, cápsula, traçante, fumaça, faísca, poeira e furo conforme o material.
- Recarga animada por tipo, inspeção, skins e pinturas.
- Cadência exata e clique adiantado de 0,09 s.

## O que falta (módulo 3)
| Item | Por quê |
| --- | --- |
| Coice com assinatura por arma | o desenho do recuo é uma fórmula só; muda a força e o lado |
| Recarga em etapas, que pode ser interrompida | hoje é um tempo só, fora as espingardas, que já põem um cartucho por vez |
| Penetração por material e espessura | a bala para na primeira parede |
| Ricochete de bala em metal, em ângulo raso | só a granada quica |
| Sem mirar, a tela segue 55% do recuo e o tiro 100% | rever junto com a mira na tela |

## Regra
Número de arma só em `weapons.js`. Medida de encaixe só em `medidas.js`, que é tabela pura e pode ser usada sem tela.
