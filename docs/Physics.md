# Física

Código: `src/physics/`, `src/engine/passos.js`, `src/engine/suave.js`.

## Passo fixo
As regras rodam sempre em passos de 1/128 s (`TICK`); a tela desenha quando pode. `Suave` guarda a posição antes e depois do passo, mostra um ponto entre as duas e devolve o valor real antes do passo seguinte: as regras nunca veem o valor desenhado. Custo: até 8 ms de atraso na posição. O olhar do mouse não passa por isso, entra no próprio quadro.

**Por quê:** o passo antigo mudava com o FPS, e a cadência ia junto. O AK-47, de 590 tiros por minuto, dava 450 a 30 FPS, 514 a 60 e 588 a 500. Agora dá 590 em qualquer máquina. **Isso mexe no equilíbrio:** a 60 FPS as automáticas ficaram perto de 15% mais rápidas que antes, para o jogador e para os bots.

Depois de um engasgo, no máximo 8 passos por quadro: o jogo atrasa em vez de travar.

## Mundo sólido
`Mundo` guarda caixas alinhadas aos eixos numa grade de 2 m. Raio, visão e colisão só olham as casas por onde passam. Não cria objetos por consulta. Material (`feito`) decide furo, som e partícula.

A física não era gargalo (cerca de 20 µs por passo com 45 caixas). A grade existe para mapas maiores e porque o raio antigo criava lixo.

## Situação
| Item do guia | Situação |
| --- | --- |
| Granada com ricochete | feito |
| Materiais diferentes | feito para furo, faísca e partícula |
| Explosão que empurra | pendente |
| Objetos interativos (barril, caixa, garrafa) | pendente |
| Rampas | pendente, com os mapas |
| Penetração em parede | pendente, com as armas |

Testes: `tests/fisica.test.js` compara a grade com a busca caixa a caixa em 16 mil raios; `tests/passo-fixo.test.js` cobre passo, interpolação e cadência.
