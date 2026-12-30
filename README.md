# GGames

Biblioteca de jogos 3D para o navegador. Sem banco de dados: recordes e preferências ficam salvos no próprio navegador.

## Rodar

```bash
npm install
npm run dev
```

`npm run build` gera a versão para a internet em `dist/`, em arquivos separados: precisa de um servidor (`npm run preview`).

`npm run arquivo` gera um único `dist-arquivo/index.html` com tudo dentro, para abrir com dois cliques, sem internet.

`npm test` confere a física.

## Jogos

### Maré Alta: corrida em mundo aberto na praia
Cidade de praia com orla de prédios, bairro de casas com quintal, escola, hospital, supermercado, complexo esportivo, parques, morro, serra e BR de reta longa com distrito industrial, posto, fazenda e usina solar. São seis provas, com a largada marcada na rua e no minimapa. Sete carros, três picapes e seis motos próprios, com primeira pessoa em tudo (cabine com painel, volante e retrovisores que refletem a rua, guidão da moto e olhos do personagem a pé), e uma oficina de verdade no mapa (também dá para abrir pelo menu): cor e acabamento, kit de carroceria, aerofólio, rodas, suspensão e desempenho. Nas picapes, o aerofólio dá lugar às peças de caçamba (santo-antônio e capota marítima).

| Tecla | Ação |
| --- | --- |
| W A S D ou setas | dirigir |
| Mouse | girar a câmera (volta sozinha andando) |
| X | segurar para câmera lenta |
| V | olhar para trás |
| Espaço | freio de mão (drift) |
| F | descer e entrar no veículo, inclusive nos seus que estiverem estacionados |
| Shift | empinar a moto |
| T | celular: mapa, imóveis, garagem, veículos, corridas, personagem, banco e ajustes |
| C / R / H | câmera (perseguição, longe, primeira pessoa) / voltar à pista / buzina |
| E ou Enter | largar, dentro de um marcador de corrida; entrar na oficina ou em casa; estacionar na garagem, dirigindo |
| + | R$ 10.000.000 na hora |

Também aceita controle (gamepad) e botões na tela do celular.

### Última Rodada: FPS tático contra bots
Rodadas 4 contra 4 ou mata-mata, em três mapas (Porto, Vila e Estação), e um modo zumbis em mapa próprio, com inventário de skins, facas e luvas. São treze armas de fogo na loja (Glock-18, Desert Eagle, USP-S, MP7, UMP-45, Nova, M4A4, AK-47, M4A1-S, AUG, SSG 08, M249 e AWP) e mais duas só nos zumbis (AA-12 e Vaga-lume). O lobby é uma cena 3D: operador, maquete do mapa e armas são os modelos do jogo, e as teclas aceitam mouse, toque e setas do teclado.

| Tecla | Ação |
| --- | --- |
| W A S D, Shift, C, Espaço | andar, silencioso, agachar, pular (Ctrl também agacha em tela cheia) |
| Mouse | olhar e atirar; segure o botão direito para mirar pela arma |
| R / 1 2 3 / Q / F | recarregar / trocar de arma / última arma / inspecionar (de novo, no meio: conferir o carregador) |
| 4 ou G / 5 | sacar granada / fumaça: segurar o botão esquerdo puxa o pino, soltar arremessa; o direito joga perto; a mesma tecla guarda |
| B e dois números | compra rápida: o primeiro escolhe a coluna da loja, o segundo o item |
| B / E / Tab | loja / invadir ou desligar terminal / placar |
| E / V (nos zumbis) | comprar, abrir, pegar e, segurando, consertar janela / facada rápida |

O tiro segue a escola do Counter-Strike: cada arma automática tem um desenho de recuo fixo, que dá para aprender e compensar. Parado ou agachado a bala sai certa; correndo ou no ar, não. Madeira, chapa e muretas finas não seguram fuzil, e bala de raspão no metal ou no concreto ricocheteia. Sangue e marca de acerto podem ser desligados em Ajustes.

#### Movimento
No modelo do Counter-Strike: arrancar leva um instante, soltar a tecla ainda desliza, apertar a direção contrária freia na hora e a arma na mão decide a velocidade. Andar já é correr, e correr faz barulho; Shift anda em silêncio. Não há tecla de corrida: correndo de frente por um instante a arma baixa sozinha, só na imagem, e o primeiro tiro sai na hora.

- **No ar** a tecla quase não empurra; A ou D junto com o mouse para o mesmo lado curva o pulo.
- **Bunny hop**: um toque no Espaço por pulo, na hora de pousar. Ganha no máximo 22% sobre a corrida da arma. Segurar a tecla não emenda.
- **Pouso**: cansa as pernas por um quarto de segundo, e a mira abre junto.
- Em Ajustes, "Balanço da câmera" diminui ou desliga o movimento da cabeça. Ele não desvia a mira. "Suavizar o mouse" vem desligado, porque atrasa um pouco a resposta.
- Em Ajustes, "Arma na tela" muda o campo de visão, a posição e o giro da arma. Na pausa, a mudança aparece na hora. Com a mira no olho os ajustes não valem.

#### Física
A mesma física vale para você, os bots, os zumbis, as granadas e os objetos, em metros, quilos e segundos (gravidade de 9,81 m/s²).

- **Andar**: o chão conta (madeira, metal e chapa seguram menos do que concreto). Sobe degraus de até 42 cm e escadas sem pular, acompanha rampas nos dois sentidos e escorrega em chapa íngreme.
- **Pular**: 66 cm. Contra uma beirada um pouco mais alta, as mãos ajudam a subir; agachar no ar encolhe as pernas. Cair de mais de 3 m machuca, conforme a velocidade da batida.
- **Empurrar**: caixas, papelão, pneus e tambores andam conforme o peso, com o corpo, com tiro ou com explosão. Portas de vaivém abrem com o corpo e voltam sozinhas. Tudo isso também tapa a vista dos bots.
- **Granada**: quica e rola conforme o material. A explosão empurra pessoas, objetos, armas e corpos com o quadrado da distância, e parede no caminho abafa.
- **Queda dos corpos**: ragdoll que parte da pose em que a pessoa estava, com o empurrão do tiro ou da explosão, e a arma cai da mão. No celular caem menos corpos ao mesmo tempo; os demais usam a queda animada.

#### Modo zumbis
Sobrevivência sozinho contra uma horda que não acaba, no mapa Quarentena. Escolha em Partida, no lobby.

- **Rodadas**: cada uma traz mais zumbis, com mais vida e mais rápidos. Eles arrancam as tábuas das janelas para entrar. A partir da rodada 6 vêm corredores, da 7 zumbis de colete (mire na cabeça), da 8 brutamontes. A cada cinco rodadas a névoa sobe e só vêm corredores.
- **Dinheiro**: 10 por acerto, 60 por morte, 100 na cabeça, 130 na faca, 50 por explosão, 10 por tábua consertada.
- **Portões** (750 a 1500) abrem o resto do mapa: armas na parede, gerador, máquinas e forja.
- **Gerador** liga a forja e as máquinas de bebida, que dão vantagens até o fim da partida: Guaraná de Ferro (mais vida), Mate Ligeiro (recarga), Café Duplo (cadência e dano), Caldo de Cana (velocidade) e Água de Coco (levanta você uma vez; não precisa do gerador).
- **Caixa Surpresa** (950) sorteia uma arma. Se sair o patinho, o dinheiro volta e ela muda de lugar; o feixe azul no céu mostra onde está.
- **Forja** (5000, 10000 e 15000) evolui a arma da mão em três níveis, com nome e pintura próprios.
- **Itens** que os zumbis deixam cair: munição máxima, morte súbita, pontos em dobro, bomba e carpinteiro.

### Caça Livre: combate aéreo a jato
Seis missões: decolagem do porta-aviões ao pôr do sol, duelo de treino só no canhão com piso de altitude, voo rasante contra o relógio num cânion, defesa do navio na tempestade, duelo com um ás de jato furtivo na lua cheia e a Caça Livre, em ondas que não acabam. Quatro caças (Carcará, Harpia, Gavião e Sombra), oito pinturas liberadas por abates, três dificuldades e três câmeras (atrás, cabine e nariz), com cabine e telas que funcionam. As nuvens têm volume e servem para se esconder; curva forte demais escurece a vista.

| Tecla | Ação |
| --- | --- |
| Mouse | apontar o avião; botão esquerdo atira de canhão, direito (ou Espaço) lança míssil |
| W S ou roda do mouse / Shift / X | força do motor / pós-combustor / freio aerodinâmico (com a curva puxada, vira mais fechado) |
| A D / Q E | rolar / leme |
| 1 2 ou G / R ou Tab | míssil curto e longo / trocar de alvo |
| F | iscas contra míssil |
| C / T / V | câmera / olhar para o alvo / olhar para trás |
| P ou Esc | pausa |

Também aceita controle e botões na tela do celular.

## Imagem e desempenho

A cena é desenhada em HDR, com sombra de contato, raios de sol, desfoque de movimento, brilho, adaptação de luz, curva de filme e nitidez (`src/shared/post.js`). A névoa e a sombra em dois alcances ficam em `src/shared/atmosfera.js`.

A imagem tem pelo menos 1080 linhas; em janelas menores que isso ela é desenhada maior e reduzida. A exceção é a qualidade automática numa placa fraca: depois de tirar os efeitos, ela desenha só o que a tela mostra e, se ainda faltar, encolhe a imagem aos poucos, até 540 linhas. A Baixa faz o mesmo, sem nunca subir os efeitos. A qualidade sobe e desce sozinha mirando o que o monitor mostra por segundo (60, 75, 144, 180...) e para de insistir num nível que a máquina não segura (`src/shared/shell.js`). O que muda são os efeitos, as sombras e o capim, além da resolução que passa de 1080p. Em placas de vídeo muito simples pode não chegar a 60. Quando o navegador permite, o tempo da placa de vídeo é medido, e é ele que diz se baixar a qualidade vai ajudar. Ajustes mostra em uma linha o que está segurando os quadros. Em Ajustes, "Fluidez" muda a meta (60, 75, 100, 120, 144 ou a máxima do monitor, que é o padrão). Acima de 75 o jogo troca os materiais pelos leves antes de perder quadros, e só encolhe a imagem se ficar abaixo de 100. Também dá para fixar a qualidade:

| Qualidade | Resolução | Efeitos |
| --- | --- | --- |
| Automática | de 1080p até a da tela (em 4K, até cerca de 1800p); em placa fraca, até 540p | conforme a máquina |
| Baixa | 1080p, encolhendo até 540p se a placa não segurar | sem sombra de contato, raios e capim; materiais leves no Última Rodada |
| Média | 1080p ou um pouco mais | quase todos |
| Alta | a da tela, até cerca de 1440p | todos |
| Ultra | maior que a tela, reduzida depois | todos, no máximo |

Nos dois degraus de baixo, o Última Rodada troca os materiais por uma versão leve (`src/shared/leve.js`): luz de uma conta só, menos leituras de textura, arma e mãos com um quinto dos triângulos (`magra.js`), passada final curta e imagem com metade da memória por ponto. São programas à parte, preparados aos poucos quando a qualidade muda no meio da partida. Shader novo que pese deve ter o seu caminho `#ifdef LEVE`.

## Modelos 3D

Carros, jatos, soldados e mãos são esculpidos por código e gravados em `src/assets/malhas`. Só é preciso gerar de novo quando a forma muda:

```bash
npm run carros
npm run motos
npm run jatos
npm run esculpir
```

As letras em 3D saem dos contornos da fonte com `tools/letras.py`.

## Créditos

- Pessoas: malhas e texturas do [MakeHuman](http://www.makehumancommunity.org) (CC0), de Data Collection AB, Joel Palmius, Jonas Hauquier e da comunidade (Margaret Toigo, Elvaerwyn, culturalibre, RehmanPolanski e outros), obtidas pelo pacote npm `ara3d-data`
- Fontes: Archivo e Inter (SIL Open Font License)
- Motor 3D: three.js (MIT)

## Onde mexer

- `src/main.js` e `src/abertura.js`: abertura, tela inicial e lista de jogos
- `src/shared/`: loop, imagem, teclado e mouse, som, gravação local
- `src/games/mare-alta/formas.js`, `pintura.js` e `letreiro.js`: forma, detalhes e letras em relevo de cada carro e picape
- `tools/motos_formas.mjs`, `src/games/mare-alta/motos.js` e `motoPintura.js`: forma, medidas e grafismos de cada moto
- `src/games/mare-alta/interior.js` e `espelhos.js`: cabine em primeira pessoa e retrovisores
- `src/games/mare-alta/cars.js`: nomes, cores e números dos veículos
- `src/games/mare-alta/physics.js`: dirigibilidade. `PNEU` no começo do arquivo diz quanto os carros seguram na curva e na freada
- `src/games/mare-alta/oficina.js`: peças e efeitos da oficina
- `src/games/mare-alta/mapa.js`, `cidade.js`, `bairros.js`, `natureza.js` e `relva.js`: ruas e relevo, construções, escola/hospital/indústria e afins, vegetação, capim
- `src/games/mare-alta/race.js`: provas e rivais
- `src/games/mare-alta/ape.js`, `gente.js` e `transito.js`: andar a pé, pessoas na rua e trânsito
- `src/games/mare-alta/garagem.js`: seus veículos estacionados nas vagas de casa e pela cidade
- `src/games/mare-alta/celular.js`, `personagem.js` e `save.js`: celular, editor do personagem e progresso salvo
- `src/games/ultima-rodada/lobby.js` e `equipa.js`: lobby em 3D e roupa do operador
- `src/shared/boneco.js`: pessoas (corpo, pele, roupa com caimento e poses)
- `src/games/ultima-rodada/maps.js`: mapas desenhados em texto; a legenda das letras (escada, rampa, porta, objetos soltos) fica no começo do arquivo
- `src/games/ultima-rodada/weapons.js`, `skins.js` e `pinturas.js`: números das armas (dano, recuo, precisão, peso), skins e o desenho de cada pintura
- `src/games/ultima-rodada/coice.js`: desenho do recuo, recuperação e precisão. O peso da arma na mão e o tranco da câmera estão em `vista/`
- `src/games/ultima-rodada/materiais.js` e `balistica.js`: do que as coisas são feitas (quanto seguram a bala, como quebram, que som fazem); travessia de parede e ricochete
- `src/games/ultima-rodada/efeitos.js`, `clarao.js` e `som.js`: poeira, lascas, faíscas, sangue, furos, cápsulas e riscos; fogo da boca do cano; som de tiro e batida, eco e ressonância do lugar
- `src/games/ultima-rodada/fisica/`: física, sem nada de tela. `materiais.js` tem gravidade, atrito e quique; `convexo.js` e `colisao.js`, as formas e o encontro com o mapa; `andar.js`, quem anda; `corpos.js`, caixas e portas; `ragdoll.js`, corpos caídos; `arremesso.js`, granadas; `planta.js`, medidas de escadas, rampas e portas; `mundo.js` junta tudo e guarda peso e tamanho dos objetos. Roda em passos fixos (1/128 s para pessoas, 1/64 s para objetos) e a imagem mostra o ponto entre dois passos
- `src/games/ultima-rodada/soltos.js`: modelos do que se move (caixas, portas, granadas)
- `testes/`: conferem a física e os mapas sem navegador (`npm test`)
- `src/games/ultima-rodada/silhueta.js`: silhuetas pretas das armas (loja, placar de abates e tela), tiradas do próprio modelo
- `tools/armas/*.mjs`: forma de cada arma, esculpida em milímetros (`npm run armas`); `tools/pegada.mjs`: encaixa as mãos nela (`npm run pegada`)
- `src/games/ultima-rodada/movimento.js`: física de andar e pular, com todos os números em `MOV`; `olhos.js`: câmera (passo, respiração, inércia, pouso, tremor e campo de visão)
- `src/games/ultima-rodada/visao.js`: cena da arma em primeira pessoa. O movimento fica em `vista/`, um arquivo por assunto:
  - `sinais.js`: o que se sabe de quem joga (velocidade, giro, passo, fôlego). Só ele lê o combatente
  - `perfil.js`: posição, coice e atraso de cada arma, a partir do peso em `weapons.js`, e os ajustes de quem joga
  - `animacao.js` e `arvore.js`: ciclos, posturas e gestos, e como se misturam; os gestos em si estão em `gestos.js`
  - `procedural.js` e `molas.js`: atraso, inércia, passo e coice; `tranco.js`: o soco do tiro na câmera
  - `arma.js`, `bracos.js` e `manga.js`: peças que se mexem, dedos, punhos, cotovelos e manga
- `src/games/ultima-rodada/bot.js` e `game.js`: bots e regras
- `src/shared/tapado.js`: não desenha o que está atrás de prédio (Maré Alta e Última Rodada). Em Última Rodada, `tapa` em `map.js` diz quais prédios tapam e o que pode ser escondido
- `src/games/ultima-rodada/zumbis.js`: regras do modo zumbis; preços, pontos, vida e ritmo da horda ficam no começo do arquivo
- `src/games/ultima-rodada/corpo-zumbi.js`, `palco.js` e `painel.js`: corpo dos zumbis, portões e máquinas, e informações na tela
- `src/games/caca-livre/missoes.js`: missões, falas do rádio, prazos e ondas
- `src/games/caca-livre/partida.js` e `bando.js`: armas, travas, dano e dificuldade (`DIF`), e como os inimigos pensam
- `src/games/caca-livre/voo.js` e `jatos.js`: como o avião voa e os números de cada caça (`JATOS`)
- `src/games/caca-livre/ceu.js`, `terra.js` e `mar.js`: horas do dia e nuvens com volume, relevo dos três mapas, ondas
- `src/games/caca-livre/pintura.js`: pinturas dos caças; `porta.js` e `cabine.js`: porta-aviões e cabine; `efeitos.js`: fogo, fumaça e explosões
- `tools/jatos.mjs`: forma de cada jato, em metros
