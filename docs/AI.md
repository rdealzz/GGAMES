# Inteligência dos bots

Código: `src/ai/bot.js` (decisão) e `src/ai/navegacao.js` (caminhos). Um bot usa as mesmas funções do jogador, `move` e `fire`: não vê através de parede nem corre mais. Uma diferença: o coice não desvia a mira dele, porque o erro vem da dificuldade.

## O que existe
- Visão com cone, linha de visada e fumaça; reação, erro de mira e giro por dificuldade (Fácil, Normal, Difícil).
- Lembra a última posição por 1,2 s e avisa colegas às vezes.
- Escolhe terminal, segura posição, invade e desliga, atira em rajadas, anda de lado.

## O que falta (módulo 4)
| Item | Como |
| --- | --- |
| Audição | passos, tiros e recargas viram eventos com alcance; parede reduz |
| Cobertura | pontos calculados do mapa ao carregar, com a direção que protegem |
| Flanco e avanço junto | papéis por time: quem segura, quem contorna, quem entra |
| Recuo | com pouca vida ou sem munição |
| Busca pela última posição | visita os cantos próximos em vez de esquecer |
| Granada e fumaça | para tirar da cobertura e para atravessar aberto |
| Mira gradual | curva de aproximação em vez de giro direto |

**Risco:** bot melhor pode ser pior de enfrentar. Cada item entra com número por dificuldade e com partidas simuladas antes e depois.

Testes: `tests/partida.test.js` joga partidas inteiras sem tela.
