# Mapas

Código: `src/gameplay/maps.js` (planta em texto), `arena.js` (colisão e rotas, sem tela), `src/rendering/cenario/` (o que se vê).

Cada letra da planta vale 2 m. A mesma planta gera colisão, rotas e cenário, então o que se vê e o que segura bala não se separam.

| Mapa | Uso | Caixas sólidas |
| --- | --- | --- |
| Porto | rodadas e mata-mata | 45 |
| Vila | rodadas e mata-mata | 47 |
| Estação | rodadas e mata-mata | 51 |
| Quarentena | zumbis | 164 |

## O que falta (módulo 7)
- Altura: escada, plataforma, rampa, segundo andar. Pede navegação em mais de um piso.
- Ambiente vivo: pano, folha, placa, poeira e bicho que se mexem; objetos que reagem a tiro.
- Interior com luz própria.

**Risco:** navegação e planta são de um piso só. Altura mexe em navegação, bots, radar e testes; por isso não entrou junto com o movimento.
