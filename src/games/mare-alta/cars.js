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
];
for (const c of CARS) c.wheelbase = 2.8;
