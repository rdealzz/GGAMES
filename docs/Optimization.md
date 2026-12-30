# Otimização: técnicas

| Técnica do guia | Situação | Onde |
| --- | --- | --- |
| Reuso de objetos (pooling) | feito em efeitos, cápsulas, furos e contas de pose | `rendering/efeitos.js`, `animation/esqueleto.js` |
| Corte fora da visão | feito pelo three.js | |
| Corte atrás de parede | feito para o mapa | `optimization/tapado.js`, `GameMap.poda` |
| Níveis de detalhe | feito em pessoas e cenário | `Boneco.lod` |
| Desenho em cópias | feito em efeitos e tábuas; falta em mais peças do cenário | |
| Compressão | malhas compactadas; texturas geradas em código | `tools/` |
| Carregar aos poucos | corpos e shaders do mapa ficam prontos no lobby | `adianta`, em `gameplay/index.js` |
| Streaming | não se aplica: o jogo sai em um arquivo só, de 31 MB | |
| Física separada do desenho | feito | `engine/passos.js` |
| Grade espacial | feito | `physics/mundo.js` |
| Qualidade que se ajusta sozinha | feito | `Shell.govern` |
| Medição constante | feito | `optimization/perfil.js` |

## Regras para código que roda por quadro
1. Não criar objeto, vetor nem função. Use rascunho.
2. Não dividir material entre malha comum, malha com ossos e malha em cópias.
3. Não ler nem escrever na página se o valor não mudou.
4. Medir antes e depois, com o mesmo roteiro.

## Próximos alvos
1. Juntar peças pequenas do cenário por material, para baixar os desenhos.
2. Dividir o arquivo único em partes baixadas sob demanda. Muda a forma de publicar: decidir antes.
