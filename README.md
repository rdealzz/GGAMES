# GGames

Biblioteca de jogos 3D para o navegador. Sem banco de dados: recordes e preferências ficam salvos no próprio navegador.

## Rodar

```bash
npm install
npm run dev
```

`npm run build` gera um único arquivo `dist/index.html` com tudo dentro.

## Jogos

### Maré Alta: corrida em mundo aberto na praia
| Tecla | Ação |
| --- | --- |
| W A S D ou setas | dirigir |
| Espaço | freio de mão (drift) |
| C / R / H | câmera / voltar à pista / buzina |
| Enter | largar, dentro de um marcador de corrida |

Também aceita controle (gamepad) e botões na tela do celular.

### Última Rodada: FPS tático 4 contra 4 com bots
| Tecla | Ação |
| --- | --- |
| W A S D, Shift, Ctrl, Espaço | andar, silencioso, agachar, pular |
| Mouse | mirar e atirar; botão direito usa a luneta |
| R / 1 2 3 / Q | recarregar / trocar de arma / última arma |
| 4 / 5 | granada / fumaça |
| B / E / Tab | loja / invadir ou desligar terminal / placar |

## Onde mexer

- `src/main.js`: lista de jogos da biblioteca
- `src/shared/`: loop, teclado e mouse, som, gravação local
- `src/games/mare-alta/cars.js`: carros (forma, tamanho e desempenho)
- `src/games/mare-alta/world.js`: ilha, estradas e cenário
- `src/games/mare-alta/race.js`: corridas e rivais
- `src/games/ultima-rodada/map.js`: mapa desenhado em texto
- `src/games/ultima-rodada/weapons.js`: armas, preços e recuo
- `src/games/ultima-rodada/bot.js`: inteligência e dificuldade dos bots
- `src/games/ultima-rodada/game.js`: regras da rodada e economia
