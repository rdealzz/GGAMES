# Desempenho: medidas

Medidas feitas sem placa de vídeo (desenho por software), com quadro de 1/60 s e imagem minúscula, para isolar o processador. **Servem para comparar versões, não para prever o FPS de um computador.** O tempo de placa de vídeo real ainda não foi medido.

## Antes e depois (as duas versões rodando ao mesmo tempo)
| Cena | JavaScript por quadro | Memória criada por quadro |
| --- | --- | --- |
| Mata-mata, Porto | 13,8 → 12,0 ms (-13%) | 311 → 231 KB (-26%) |
| Zumbis, rodada 12 | 28,5 → 21,2 ms (-25%) | 790 → 568 KB (-28%) |

São 16 a 30 quadros por medida e a cena não é idêntica: leia como ordem de grandeza. Com uma versão só rodando, o mata-mata fica em 6,5 ms.

## Gargalos encontrados
| Gargalo | Situação |
| --- | --- |
| Materiais conferidos de novo a cada troca: 4 a 10 vezes por quadro | resolvido, 0 a 0,5 por quadro |
| Vetores criados ao posar cada corpo | resolvido com rascunhos em anel; as poses saíram idênticas |
| Raio que criava objetos | resolvido na grade |
| Painel que formatava dinheiro e procurava elementos por quadro | resolvido |
| Desenhos por quadro: 250 a 430, de 1,2 a 1,7 milhão de triângulos | pendente; é o maior custo que sobrou |
| Física e regras: cerca de 20 µs por passo | não era gargalo |

## Metas
| | Meta |
| --- | --- |
| Quadro, 95% deles | até 16,6 ms |
| Quadro, 99% deles | até 25 ms |
| Regras | até 1 ms |
| Desenhos | até 300 em partida |

## Como medir
F3 na partida mostra p50, p95, p99, o tempo de cada parte, desenhos, triângulos, texturas e memória. Média de FPS esconde engasgo: olhe o p99.
