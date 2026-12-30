// ─────────────────────────────────────────────────────────────
//  MAPAS desenhados em texto. Cada letra vale 2 × 2 metros.
//  # prédio   C bloco alto (2,6 m)   c obstáculo baixo (1,1 m, dá para pular em cima)
//  E tablado (1,2 m)   e escada e R rampa, que sobem sozinhas para o E ou o C ao lado   S chapa íngreme: escorrega   _ laje de 20 cm
//  P porta de vaivém (fecha a passagem entre dois prédios)   b caixas, tambores e pneus soltos
//  w mureta   p coluna   A / B terminais   T ataque   D defesa   . chão
//  Só nos mapas de zumbis (têm `horda`):
//  I onde você começa   z toca de onde eles saem   j janela com tábuas   1 a 9 portas (preço em `portas`)
//  as outras letras são máquinas e armas, explicadas em `legenda`; elas encostam sozinhas na parede ao lado
// ─────────────────────────────────────────────────────────────
export const MAPS = {
  porto: {
    name: 'Porto', note: 'Contêineres e galpões ao meio-dia',
    plan: `
####################################
#..........#..DDDDDDDD..#..........#
#..C.......#..DDDDDDDD..#.......C..#
#..C..BBBB................AAAA..C..#
#.....BBBB................AAAA.....#
#.....BBBB.#....cc......#.AAAA..c..#
#.c...BBBB.#..b.........#.AAAA.....#
#..........#####....#####..........#
#....CCee..#####....#####...SCCee.b#
#..........#####....#####..........#
####...#########....########...#####
####...#########.c..########...#####
####...###..............####...#####
#..b...###..............####......##
#.........................c....___##
#..c...###......CCee....####..c...##
#......###....eeCC.b....####......##
####...###..............####...#####
####...#########..##########...#####
####...#########PP##########...#####
#......#########..##########......##
#..cc.....#####....#####......cc..##
#.........RREEe.............b.....##
#.................................##
#.....#####..........#####........##
#.....#####..TTTTTTTT#####........##
#............TTTTTTTT.............##
####################################`,
    theme: {
      wall: 'reboco', paints: ['#d9b98a', '#c08a6a', '#b4c0bb', '#ddceaf', '#7b9da3', '#b3785f', '#ccb98a'], roof: 'laje', floor: 'concreto', tall: 'conteiner', low: 'caixote',
      sun: [38, 46, 26], sunColor: '#ffdfb0', sunPower: 5.2, sky: ['#dcc3a0', '#3f79b5'], ground: '#a08c72', cloud: 0.7, fog: ['#dcc9ae', 70, 300], ambient: 0.95,
      look: { exposure: 0.86, contrast: 1.12, saturation: 0.86, bloom: 0.045, raios: 0.22, tint: '#fffaf0', shadow: '#04070c' }, cranes: true,
    },
  },
  vila: {
    name: 'Vila', note: 'Ladeira colonial no fim da tarde',
    plan: `
##################################
#..............##.........#......#
#....RREEEe....##..c......#...b..#
#......c.......##.........c......#
#....####......................c.#
#....####......##....AAAA.......##
###..####..##..##....AAAA.......##
###..####..##..##..C.AAAA...#...##
###........##..##....AAAA...#...##
###...c....##..##...........#...##
##########P##..#######..#####...##
##########.##..#######..#####...##
#...DDDD...............c........##
#..wDDDD........pp..............##
#..wDDDD...b....pp......#######.##
#...DDDD####............#######.##
##...#######..cc..#############.##
##...#######......#############.##
##...####.....................#.##
##........BBBB..........c.....#.##
##........BBBB....###.........w.##
##...C....BBBB....###...........##
##........BBBB....###...........##
##.c..............###....#########
##........c...b..........#########
######..######..####...TTTTTTTT..#
######..######..####...TTTTTTTT..#
#......................TTTTTTTT..#
#....eEERR.......c...............#
##################################`,
    theme: {
      wall: 'casario', paints: ['#efe6d6', '#dcb873', '#efe9df', '#7fa8b8', '#f0e4d2', '#c98d72', '#e9ddc4', '#93ad84'], roof: 'telha', floor: 'pedra', tall: 'barraca', low: 'canteiro',
      sun: [-52, 23, 30], sunColor: '#ffc48a', sunPower: 6, sky: ['#efb488', '#4a6d9e'], ground: '#8f7358', cloud: 0.85, fog: ['#e6b388', 60, 280], ambient: 1.05,
      look: { exposure: 0.92, contrast: 1.1, saturation: 0.8, bloom: 0.06, raios: 0.4, tint: '#fff3e2', shadow: '#070610' }, lanterns: true,
    },
  },
  estacao: {
    name: 'Estação', note: 'Pátio de trens à noite, sob holofotes',
    plan: `
######################################
#TTTT......######............######..#
#TTTT......######..c.........######..#
#TTTT..........................c.....#
#TTTT...p....p....p....p....p....p...#
#TTTT........eeCCCCCCC......b........#
#TTTT..c.......CCCCCCC......AAAA.....#
#.....................c.....AAAA..DD.#
#..####....######...........AAAA..DD.#
#..####PPPP######...####....AAAA..DD.#
#..........######...####.......b..DD.#
#....c..............####........c.DD.#
#..CCCCCCCC...CCCC..####...CCCC...DD.#
#..CCCCCCCC...CCCC.........CCCC...DD.#
#...b...................c.........DD.#
#..........######...........####..DD.#
#..####....######...CCCCCC..####..DD.#
#..####....######...CCCCCC........DD.#
#........c..................BBBB..DD.#
#.....RREEEEEEe.............BBBB.....#
#.......CCCCCCC....c........BBBB.....#
#...p.eeCCCCCCCS.p....p.....BBBB..p..#
#...................b.......c........#
#......######.......######........c..#
#......######.......######...........#
######################################`,
    theme: {
      wall: 'tijolo', paints: ['#8a4a36', '#74443a', '#93583f', '#6b5a55'], roof: 'laje', floor: 'patio', tall: 'vagao', low: 'caixote',
      sun: [-26, 48, -34], sunColor: '#8fb2ff', sunPower: 1.5, sky: ['#33415f', '#070d1e'], ground: '#23242c', cloud: 0.35, night: true, fog: ['#1b2438', 45, 230], ambient: 0.8,
      look: { exposure: 1.22, contrast: 1.14, saturation: 0.92, bloom: 0.09, tint: '#f4f7ff', shadow: '#05070f' },
      lamps: [[-22, -10, '#ffc078'], [2, 6, '#ffc078'], [17, -13, '#d8e8ff'], [17, 15, '#d8e8ff'], [-14, 14, '#ffc078'], [30, 0, '#ffc078']],
    },
  },
  quarentena: {
    name: 'Quarentena', note: 'Porto interditado, névoa e um gerador parado',
    plan: `
######################################
####zzz#######zzz####zzz#######zzz####
####zzz#######zzz####zzz#######zzz####
#####j#########j######j#########j#####
####........##.....G....##........####
####........##..........##........####
####........33..........44........####
####........33..c....c..44...cc...####
####..CCee..##..b.......##.b......####
#zz#..CC....##F........g##...p....#zz#
#zzj........######55######........jzz#
#zz#........#zzz##55##zzz#........#zz#
####x.......##j###55###j##.......y####
####........#t..........q#........####
####.b..c...#............#........####
####........#..c......c..#..w..w..####
####........1..eeCCCC....2..w..w..####
####m.......1....CCCCee..2..w..w..####
#zz#........#............#........#zz#
#zzj...CC...#.....II.....#...cc...jzz#
#zz#...CC...#s..........r#........#zz#
####........###j######j###.......o####
####o.......##zzz####zzz##...p....####
####........##############........####
####........##k....M...v##.......n####
####u...c...66..........77........####
####........66....cc....77...cc.b.####
####........##..........##........####
#######j########j####j########j#######
######zzz######zzz##zzz######zzz######
######################################`,
    horda: {
      portas: { 1: 750, 2: 750, 3: 1000, 4: 1000, 5: 1250, 6: 1500, 7: 1500 },
      legenda: {
        G: { tipo: 'gerador' }, M: { tipo: 'forja' }, o: { tipo: 'caixa' }, x: { tipo: 'caixa' }, r: { tipo: 'granada', preco: 250 },
        t: { tipo: 'arma', id: 'trovao', preco: 500 }, s: { tipo: 'arma', id: 'brisa', preco: 1000 }, m: { tipo: 'arma', id: 'boca', preco: 1200 }, y: { tipo: 'arma', id: 'marreta', preco: 1500 }, v: { tipo: 'arma', id: 'falcao', preco: 1800 },
        q: { tipo: 'bebida', id: 'coco' }, F: { tipo: 'bebida', id: 'ferro' }, g: { tipo: 'caixa' }, k: { tipo: 'bebida', id: 'caldo' }, u: { tipo: 'bebida', id: 'mate' }, n: { tipo: 'bebida', id: 'cafe' },
      },
    },
    theme: {
      wall: 'tijolo', paints: ['#5e4a42', '#4d5350', '#66564a', '#474b52'], roof: 'laje', floor: 'patio', tall: 'conteiner', low: 'caixote',
      sun: [34, 42, -30], sunColor: '#a9c4b4', sunPower: 1.9, sky: ['#2c3b37', '#060d10'], ground: '#1c211f', cloud: 0.6, night: true, acesas: 0.1, fog: ['#1d2a27', 14, 92], ambient: 1.9, sombra: ['#8fb0a6', '#5a4a3a', 0.75],
      look: { exposure: 1.5, contrast: 1.14, saturation: 0.86, bloom: 0.12, tint: '#eef8ee', shadow: '#040806' },
      lamps: [[-22, -11, '#ffb066'], [-24, 17, '#ffb066'], [1, -14, '#ffc890'], [-9, 9, '#ffc890'], [17, 1, '#ffb066'], [23, 19, '#ffb066'], [1, 23, '#ff9a55']],
    },
  },
};
