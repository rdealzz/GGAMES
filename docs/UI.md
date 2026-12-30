# Interface

Código: `src/ui/`. HTML e CSS por cima do 3D; o lobby é uma cena 3D (`lobby.js`).

## O que existe
Lobby 3D com operador e maquete, loja, placar, radar, mira que abre com a imprecisão real, dano por direção, inventário de skins, toque no celular, medidor de desempenho em F3.

## Regras
- Texto só muda na tela quando o valor muda. O que roda por quadro não procura elemento nem formata número repetido.
- Animação usa `transform` e `opacity`.
- Tudo tem que funcionar por teclado e por toque.

## O que falta (módulo 9)
- Sistema único de tamanho, espaço e movimento para lobby, loja e partida.
- Mira configurável, com cor e formato.
- Transições curtas entre telas, que respeitem `prefers-reduced-motion`.
- Remapear teclas.
