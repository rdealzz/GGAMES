# Movimento

Código: `src/physics/movimento.js`. Jogador e bots usam a mesma função, `mover`. Todos os números ficam na tabela `CORPO`.

| Item | Valor | Efeito |
| --- | --- | --- |
| Corrida | 5,4 m/s | vezes a arma, a mira e o fôlego |
| Arranque | 95% em cerca de 0,25 s | cada passo ganha menos que o anterior |
| Parada | 0,25 a 0,4 s, menos de 85 cm | abaixo de 2,2 m/s o freio é fixo, para não escorregar |
| Inverter o lado | menos de 0,12 s até zerar | permite passo lateral e tiro parado |
| Pulo | 1,18 m | os caixotes têm 1,10 m |
| Controle no ar | soma até 0,75 m/s no rumo pedido | corrige, não voa |
| Velocidade no ar | até 1,1 vez a corrida | teto do pulo encadeado |
| Pulo repetido | perde até 16% de impulso e 30% de velocidade | descansa em 0,3 s no chão |
| Degrau | até 36 cm | sobe e desce colado no chão; a câmera suaviza |
| Agachar | 0,14 s para baixo, 0,18 s para cima | não levanta debaixo de teto baixo |

O pulo vale se apertado até 0,13 s antes de pousar ou 0,09 s depois de sair da beirada.

## Por que mudou
- O pulo encadeado não tinha limite: pular sem parar escapava do atrito e a curva no ar somava velocidade.
- A altura do pulo variava com o FPS (1,160 a 1,175 m). Agora a gravidade é aplicada metade antes e metade depois do passo.
- Não havia degrau: qualquer borda era parede.
- Agachar trocava a velocidade de uma vez e podia levantar dentro do teto.

## O que falta
- **Rampas.** O mundo sólido só tem caixas retas, e nenhum mapa tem inclinação. Entram junto com o primeiro mapa que usar, para poder ser jogadas e testadas.
- **Escadas nos mapas.** O movimento já sobe; os mapas atuais são planos.

Testes: `tests/movimento.test.js`.
