// ─────────────────────────────────────────────────────────────
//  GARAGEM: números de cada carro. A forma fica em formas.js e os detalhes em pintura.js.
//  stats: top = velocidade máxima (m/s), accel = arrancada, grip = curva, offroad = areia (0 a 1)
//  roda: n = raios, par = abertura de cada par, w = largura do raio, cor, aro, pinca = cor do freio
// ─────────────────────────────────────────────────────────────
export const CARS = [
  {
    id: 'ressaca', name: 'Ressaca', preco: 210000, note: 'Cupê musculoso, forte em tudo',
    color: '#e6e8ea', metal: 0.02, colors: ['#e6e8ea', '#4a0e1c', '#0c0d10', '#1f4fa3', '#e3a51c', '#5b6066'],
    stats: { top: 74, accel: 18.5, grip: 1.5, offroad: 0.45 },
    roda: { n: 5, par: 0.235, w: 0.0135, cor: '#0c0d0e', aro: '#1b1c1f', pinca: '#1d4fae', fundo: 0.3, junto: 0.1, extra: { n: 5, meio: 0.5, par: 0.13, junto: 0.75, w: 0.009 } },
  },
  {
    id: 'concha', name: 'Concha', preco: 330000, note: 'Motor atrás, a mais colada nas curvas',
    color: '#c4c6c9', metal: 0.7, colors: ['#c4c6c9', '#c8102e', '#101113', '#f2c230', '#2f6f62', '#e6e8ea'],
    stats: { top: 72, accel: 18.8, grip: 1.6, offroad: 0.5 },
    roda: { n: 5, par: 0.16, w: 0.0115, cor: '#5b5e62', aro: '#8d9196', pinca: '#e0b020', fundo: 0.3, junto: 0.55, extra: { n: 5, meio: 0.5, par: 0.16, junto: 0.55 } },
  },
  {
    id: 'siri', name: 'Siri', preco: 85000, note: 'Pequeno, arisco e bom de drift',
    color: '#1486de', metal: 0.45, colors: ['#1486de', '#0c0d10', '#e6e8ea', '#d8541c', '#7a7f85', '#5a1f8a'],
    stats: { top: 69, accel: 18.2, grip: 1.48, offroad: 0.55 },
    roda: { n: 10, par: 0.1, w: 0.0105, cor: '#a8834a', aro: '#b8935a', pinca: '#c81f1a', fundo: 0.3, junto: 0.2 },
  },
  {
    id: 'vendaval', name: 'Vendaval', preco: 120000, note: 'Clássico de rua, tração firme até na areia',
    color: '#7d8a58', metal: 0.6, colors: ['#7d8a58', '#0c3fb0', '#e6e8ea', '#54585d', '#5b2a86', '#c81f2a'],
    stats: { top: 70, accel: 17.8, grip: 1.5, offroad: 0.7 }, asa: 'alta',
    roda: { n: 6, w: 0.026, abre: 0.35, cor: '#1d1f22', aro: '#2b2e32', pinca: '#c9a227', fundo: 0.22 },
  },
  {
    id: 'tufao', name: 'Tufão', preco: 360000, note: 'Tração total: a maior arrancada do litoral',
    color: '#e9e7e2', metal: 0.05, colors: ['#e9e7e2', '#8c9096', '#b0121f', '#16181b', '#e8761f', '#20458c'],
    stats: { top: 76, accel: 19.5, grip: 1.52, offroad: 0.55 }, asa: 'baixa',
    roda: { n: 6, w: 0.021, abre: 0.5, cor: '#26282c', aro: '#33363a', pinca: '#d8792a', fundo: 0.25 },
  },
  {
    id: 'tubarao', name: 'Tubarão', preco: 185000, note: 'Muscle largo: muito motor, curva com cuidado',
    color: '#c1121f', metal: 0.25, colors: ['#c1121f', '#0b0b0d', '#e07a12', '#5b2a86', '#e6e8ea', '#2f5d3a'],
    stats: { top: 78, accel: 18.6, grip: 1.34, offroad: 0.5 },
    roda: { n: 5, par: 0.2, w: 0.02, cor: '#101113', aro: '#1d1f22', pinca: '#c81f1a', fundo: 0.35, junto: 0.5 },
  },
  // Motos: tamanho e posição de pilotagem ficam em motos.js. `pecas` troca a cor de uma peça (índices de M em tools/motos.mjs)
  {
    id: 'arraia', moto: true, name: 'Arraia', preco: 125000, note: 'Superesportiva: reta de sobra e freio forte',
    color: '#ededee', metal: 0, colors: ['#ededee', '#0b0c0e', '#b3121c', '#1d4d9c', '#6c7177'],
    stats: { top: 84, accel: 24, grip: 1.5, offroad: 0.3 }, som: 1.35,
    roda: { n: 7, w: 0.008, cor: '#141517', friso: ['#1f7fd6', '#e2231a'] }, porCor: { '#0b0c0e': { roda: { friso: '#b3121c' } } },
  },
  {
    id: 'ferrao', moto: true, name: 'Ferrão', preco: 58000, note: 'Quatro cilindros pequenos que gritam alto',
    color: '#4fd81e', metal: 0.15, colors: ['#4fd81e', '#3f4246', '#e6e8ea', '#e2571a', '#1f4fa3'],
    stats: { top: 74, accel: 21, grip: 1.54, offroad: 0.32 }, som: 1.6,
    roda: { n: 5, w: 0.011, cor: '#111214', friso: '#4fd81e' }, porCor: { '#3f4246': { roda: { friso: '' } }, '#e6e8ea': { roda: { friso: '#e2231a' } }, '#e2571a': { roda: { friso: '#e2571a' } }, '#1f4fa3': { roda: { friso: '#2f7fe0' } } },
  },
  {
    id: 'lagosta', moto: true, name: 'Lagosta', preco: 168000, note: 'Quatro cilindros em V: a mais rápida da ilha',
    color: '#c60c14', metal: 0.05, colors: ['#c60c14', '#101114', '#e9e9ea', '#e3a51c', '#5b6066'],
    stats: { top: 86, accel: 24.5, grip: 1.48, offroad: 0.28 }, som: 1.05,
    roda: { n: 5, par: 0.14, junto: 0.35, w: 0.0085, cor: '#0f1012' },
  },
  {
    id: 'moreia', moto: true, name: 'Moreia', preco: 118000, note: 'Preta de pista, firme em curva rápida',
    color: '#131416', metal: 0.35, asp: 0.46, verniz: 0.35, colors: ['#131416', '#173a9c', '#d9dadc', '#7a0f18', '#4c5157'],
    stats: { top: 83, accel: 23.5, grip: 1.56, offroad: 0.3 }, som: 1.15,
    roda: { n: 5, w: 0.0115, cor: '#0f1012' }, porCor: { '#173a9c': { roda: { cor: '#1d49c4' } } },
  },
  {
    id: 'costeira', moto: true, name: 'Costeira', preco: 132000, note: 'Alta e confortável, encara asfalto e areia',
    color: '#ebecee', metal: 0, colors: ['#ebecee', '#1746a8', '#17181b', '#a3121b', '#56603f'], pecas: { 13: '#aeb2b7' },
    stats: { top: 72, accel: 20.5, grip: 1.42, offroad: 0.8 }, som: 0.72,
    roda: { n: 5, par: 0.15, junto: 0.55, w: 0.009, cor: '#131416', tras: { cardan: true } },
    porCor: { '#1746a8': { 13: '#e4e6e8', roda: { tipo: 'arame', aro: '#17181a', cravo: 0.007 } }, '#56603f': { roda: { tipo: 'arame', aro: '#b0893f', cravo: 0.007 } } },
  },
  {
    id: 'farinha', moto: true, name: 'Maria-farinha', preco: 46000, note: 'Leve e alta, feita para voar na areia',
    color: '#0f3fc4', metal: 0, colors: ['#0f3fc4', '#d81f1a', '#e8651a', '#1d1f22', '#2f8f3a'], pecas: { 5: '#8c6a43' },
    stats: { top: 62, accel: 21.5, grip: 1.36, offroad: 0.95 }, som: 0.85,
    roda: { tipo: 'arame', aro: '#0f3fc4', cravo: 0.013, onda: 0.006, simples: true }, porCor: { '#d81f1a': { roda: { aro: '#1a1b1d' } }, '#e8651a': { roda: { aro: '#1a1b1d' } }, '#1d1f22': { roda: { aro: '#b0893f' } }, '#2f8f3a': { roda: { aro: '#2f8f3a' } } },
  },
];
for (const c of CARS) c.wheelbase = 2.8;
