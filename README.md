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
Seis carros próprios, com oficina: cor e acabamento, kit de carroceria, aerofólio, rodas, suspensão e desempenho.

| Tecla | Ação |
| --- | --- |
| W A S D ou setas | dirigir |
| Espaço | freio de mão (drift) |
| C / R / H | câmera / voltar à pista / buzina |
| Enter | largar, dentro de um marcador de corrida |

Também aceita controle (gamepad) e botões na tela do celular.

### Última Rodada: FPS tático contra bots
Rodadas 4 contra 4 ou mata-mata, em três mapas (Porto, Vila e Estação), com inventário de skins, facas e luvas.

| Tecla | Ação |
| --- | --- |
| W A S D, Shift, Ctrl, Espaço | andar, silencioso, agachar, pular |
| Mouse | mirar e atirar; botão direito usa a luneta |
| R / 1 2 3 / Q / F | recarregar / trocar de arma / última arma / inspecionar |
| 4 / 5 | granada / fumaça |
| B / E / Tab | loja / invadir ou desligar terminal / placar |

## Imagem e desempenho

A cena é desenhada em HDR, com desfoque de movimento, brilho, adaptação de luz e curva de filme (`src/shared/post.js`). A qualidade sobe e desce sozinha mirando 60 quadros por segundo (`src/shared/shell.js`); em placas de vídeo muito simples pode não chegar lá.

## Modelos 3D

Carros, soldados e mãos são esculpidos por código e gravados em `src/assets/malhas`. Só é preciso gerar de novo quando a forma muda:

```bash
npm run carros
npm run esculpir
```

## Onde mexer

- `src/main.js` e `src/abertura.js`: abertura, tela inicial e lista de jogos
- `src/shared/`: loop, imagem, teclado e mouse, som, gravação local
- `src/games/mare-alta/formas.js` e `pintura.js`: forma e detalhes de cada carro
- `src/games/mare-alta/cars.js`: nomes, cores e números dos carros
- `src/games/mare-alta/oficina.js`: peças e efeitos da oficina
- `src/games/mare-alta/world.js` e `race.js`: cenário e corridas
- `src/games/ultima-rodada/maps.js`: mapas desenhados em texto
- `src/games/ultima-rodada/weapons.js` e `skins.js`: armas, recuo e skins
- `src/games/ultima-rodada/bot.js` e `game.js`: bots e regras
