# Rede

Nada de rede está implementado. Este arquivo diz o que já está preparado e o contrato do que vem.

| Peça | Situação |
| --- | --- |
| Passo fixo | feito, 128 Hz (`TICK`) |
| Regras sem tela | feito: `Arena`, `Game`, `Fighter` e `Horda` rodam em Node, e os testes usam isso |
| Interpolação | feita para o jogo local (`Suave`); em rede vira um atraso de uns 100 ms sobre fotos do servidor |
| Movimento previsível | feito: `mover` depende só do estado e do pedido |
| Sorteio com semente | pendente: o tiro usa `Math.random` |
| Previsão e correção no cliente | pendente |
| Compensação de atraso | pendente: guardar 1 s de posições e testar o tiro no passado |
| Servidor autoritativo | pendente |

## Contrato
1. O cliente manda pedidos numerados por passo: rumo, olhar, botões. Nunca manda posição nem dano.
2. O servidor roda o mesmo `Game` e devolve fotos com o número do último pedido usado.
3. O cliente volta à foto e repete os pedidos seguintes com `mover`.

## O que atrapalha hoje
- A cabeça do zumbi (`z.cabeca`) vem do corpo desenhado. Precisa sair da regra.
- `Game` cria o jogador local por conta própria; vai precisar aceitar vários.
- Um servidor custa dinheiro todo mês. O README diz "sem banco de dados": é decisão do dono do projeto.
