# Direção de arte e luz

Código: `src/rendering/`.

## Regras
- **Paleta:** luz quente, sombra fria, material gasto. Time Maré `#35b7ae`, time Brasa `#f0763a`; o cenário evita essas cores saturadas perto de onde se briga.
- **Leitura primeiro:** gente tem de se destacar do fundo de longe. Efeito nenhum esconde o alvo, exceto fumaça de propósito.
- **Escala real:** medidas de objeto real; contêiner de 2,6 m, arma em milímetros.

## O que existe
HDR com adaptação, sombra do sol em dois alcances, sombra de contato, raios de sol, luz rebatida, reflexo por sonda, desfoque de movimento, brilho, curva de filme, fumaça volumétrica, furos e marcas por material.

## O que falta (módulo 8)
- Poeira no ar visível na luz e partícula macia no encontro com a parede.
- Luz de lâmpada com sombra em interior.
- Contraste conferido entre operador e fundo em cada mapa.

Todo efeito novo precisa de um degrau de qualidade em que ele desliga (`LEVELS`, em `engine/shell.js`).
