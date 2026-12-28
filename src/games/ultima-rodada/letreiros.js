import * as THREE from 'three';
import { rng } from '../../shared/util.js';
import { comRebate } from './rebate.js';

// Placas, estêncil, cartazes e pichação, tudo inventado para o jogo e desenhado numa folha só.
const W = 2048, H = 1024;
let folha = null;
const FAIXA = [ // nome, x, y, largura, altura
  ['MARUJO', 0, 0, 640, 160], ['ATLÂNTICA', 640, 0, 640, 160], ['SUL CARGO', 1280, 0, 640, 160], ['ONDA LOG', 0, 160, 640, 160],
  ['PADARIA DO LARGO', 640, 160, 512, 118], ['EMPÓRIO SÃO BENTO', 1152, 160, 512, 118], ['BAR DA LADEIRA', 640, 278, 512, 118], ['LIVRARIA', 1152, 278, 512, 118],
  ['PLATAFORMA 1', 0, 320, 560, 112], ['PLATAFORMA 2', 0, 432, 560, 112], ['SAÍDA', 0, 544, 300, 96], ['OFICINA', 300, 544, 300, 96], ['ALMOXARIFADO', 0, 640, 300, 96], ['DOCAS 1 A 8', 300, 640, 300, 96],
];
export const ADESIVO = {};
const uv = (x, y, w, h) => [(x + 2) / W, 1 - (y + h - 2) / H, (x + w - 2) / W, 1 - (y + 2) / H];
for (const [n, ...q] of FAIXA) ADESIVO[n] = uv(...q);
for (let i = 1; i < 9; i++) ADESIVO['num' + i] = uv(600 + (i - 1) * 128, 400, 128, 128);
Object.assign(ADESIVO, { raio: uv(1664, 160, 128, 128), fragil: uv(1792, 160, 256, 128), carga: uv(1664, 288, 256, 112), cartaz1: uv(600, 540, 200, 290), cartaz2: uv(800, 540, 200, 290), cartaz3: uv(1000, 540, 200, 290), cartaz4: uv(1200, 540, 200, 290), picho1: uv(1400, 540, 648, 240), picho2: uv(1400, 780, 648, 240), mancha: uv(0, 740, 280, 280), grelha: uv(290, 740, 290, 100), tampa: uv(290, 850, 170, 170), relogio: uv(600, 850, 170, 170), QUARENTENA: uv(780, 844, 300, 150), INTERDITADO: uv(1084, 844, 310, 150) });

function desenha() {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), R = rng(77), F = (p, t, a = 'center') => { x.font = `${p} Archivo Variable, sans-serif`; x.textAlign = a; x.textBaseline = 'middle'; return t; };
  const gasta = (X, Y, w, h, n, max) => { x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { x.globalAlpha = 0.5 + R() * 0.5; x.beginPath(); x.ellipse(X + R() * w, Y + R() * h, R() ** 3 * max + 0.6, R() ** 3 * max * 0.7 + 0.6, R() * 3, 0, 7); x.fill(); } x.restore(); };
  for (const [n, X, Y, w, h] of FAIXA) {
    const conteiner = Y < 160 || n === 'ONDA LOG', loja = X >= 640 && Y >= 160 && Y < 400;
    if (!conteiner) { x.fillStyle = loja ? ['#3b2417', '#20453d', '#5a1f18', '#1f2f45'][(X > 700 ? 1 : 0) + (Y > 200 ? 2 : 0)] : n === 'SAÍDA' ? '#1d5b3a' : n.startsWith('PLAT') ? '#16304d' : '#d9d3c4'; x.fillRect(X, Y, w, h); x.strokeStyle = loja ? '#d9b56a' : '#ffffff99'; x.lineWidth = loja ? 5 : 4; x.strokeRect(X + 9, Y + 9, w - 18, h - 18); }
    x.fillStyle = conteiner ? '#ffffff' : loja ? '#e9cf94' : n === 'SAÍDA' || n.startsWith('PLAT') ? '#ffffff' : '#24282a'; F(`${conteiner ? 850 : 750} ${conteiner ? 118 : loja ? 50 : h * 0.52}px`); x.save(); x.translate(X + w / 2, Y + h / 2 + 4); x.scale(Math.min(1, (w - 44) / x.measureText(n).width), 1); x.fillText(n, 0, 0); x.restore(); if (n !== 'SAÍDA') gasta(X, Y, w, h, conteiner ? 420 : 130, conteiner ? 9 : 5);
  }
  for (let i = 1; i < 9; i++) { const X = 600 + (i - 1) * 128; x.fillStyle = '#fff'; F('850 128px'); x.fillText(i, X + 64, 468); gasta(X, 400, 128, 128, 150, 6); }
  x.fillStyle = '#e8b51e'; x.beginPath(); x.moveTo(1728, 170); x.lineTo(1786, 276); x.lineTo(1670, 276); x.fill(); x.strokeStyle = '#15171a'; x.lineWidth = 7; x.stroke(); x.fillStyle = '#15171a'; x.beginPath(); x.moveTo(1736, 196); x.lineTo(1712, 238); x.lineTo(1727, 238); x.lineTo(1719, 266); x.lineTo(1746, 226); x.lineTo(1731, 226); x.fill();
  x.strokeStyle = x.fillStyle = '#1b1712'; x.lineWidth = 7; F('850 44px'); x.fillText('FRÁGIL', 1946, 260); for (const X of [1880, 1950]) { x.beginPath(); x.moveTo(X, 232); x.lineTo(X, 180); x.moveTo(X - 16, 200); x.lineTo(X, 178); x.lineTo(X + 16, 200); x.stroke(); } x.beginPath(); x.moveTo(1990, 232); x.lineTo(2030, 232); x.moveTo(2010, 232); x.lineTo(2010, 212); x.moveTo(1992, 178); x.lineTo(2028, 178); x.lineTo(2020, 206); x.lineTo(2000, 206); x.closePath(); x.stroke(); gasta(1792, 160, 256, 128, 170, 5);
  x.fillStyle = '#e8b51e'; x.fillRect(1664, 288, 256, 112); x.fillStyle = '#16181a'; F('800 27px'); x.fillText('ATENÇÃO', 1792, 318); F('700 23px'); x.fillText('CARGA SUSPENSA', 1792, 352); x.fillRect(1674, 376, 236, 5); gasta(1664, 288, 256, 112, 90, 4);
  const cart = [['#c8472b', '#f3dca4', 'FESTA', 'DO MAR', '12 A 15 DE AGOSTO'], ['#1e4b5f', '#f2c14e', 'NOITE', 'DO FORRÓ', 'SÁBADO, 21 H'], ['#e6d3a7', '#7a2a1c', 'CIRCO', 'LUMIAR', 'ÚLTIMA SEMANA'], ['#253a2b', '#e9e2c8', 'FEIRA', 'DE SÁBADO', 'LARGO DA MATRIZ']];
  cart.forEach(([f, t, a, b, d], i) => { const X = 600 + i * 200; x.fillStyle = f; x.fillRect(X + 5, 545, 190, 280); x.fillStyle = t; x.globalAlpha = 0.9; if (i % 2) for (let k = 0; k < 12; k++) { x.beginPath(); x.moveTo(X + 100, 720); x.arc(X + 100, 720, 88, k * 0.5236, k * 0.5236 + 0.2618); x.fill(); } else for (let k = 0; k < 5; k++) { x.beginPath(); for (let u = 0; u <= 190; u += 6) x.lineTo(X + 5 + u, 680 + k * 24 + Math.sin(u * 0.07 + k) * 9); x.lineWidth = 9; x.strokeStyle = t; x.stroke(); } x.globalAlpha = 1; F('870 46px'); x.fillText(a, X + 100, 585); F('870 34px'); x.save(); x.translate(X + 100, 626); x.scale(Math.min(1, 176 / x.measureText(b).width), 1); x.fillText(b, 0, 0); x.restore(); x.fillStyle = f; x.fillRect(X + 5, 796, 190, 29); x.fillStyle = t; F('700 17px'); x.fillText(d, X + 100, 810); gasta(X, 540, 200, 290, 60, 8); });
  for (const [Y, c1, c2, s] of [[540, '#1c5f86', '#e9e4d2', 5], [780, '#a32a38', '#141416', 9]]) { const r = rng(s), pts = []; let X = 1470; for (let i = 0; i < 9; i++) pts.push([X += 24 + r() * 42, Y + 60 + r() * 130, X + 20 - r() * 70, Y + 50 + r() * 140]); for (const [c, l] of [[c2, 40], [c1, 25]]) { x.strokeStyle = c; x.lineWidth = l; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(1450, Y + 130); for (const p of pts) x.quadraticCurveTo(p[2], p[3], p[0], p[1]); x.stroke(); } for (let i = 0; i < 9; i++) { const p = pts[i]; x.fillStyle = c1; x.fillRect(p[0], p[1], 3, 14 + r() * 42); } gasta(1400, Y, 648, 240, 260, 5); }
  { const g = x.createRadialGradient(140, 880, 10, 140, 880, 138); g.addColorStop(0, 'rgba(12,11,10,1)'); g.addColorStop(0.55, 'rgba(14,13,11,.9)'); g.addColorStop(1, 'rgba(16,14,12,0)'); x.fillStyle = g; x.fillRect(0, 740, 280, 280); gasta(0, 740, 280, 280, 900, 14); }
  x.fillStyle = '#5b5e5d'; x.fillRect(290, 740, 290, 100); x.fillStyle = '#0a0b0b'; for (let i = 0; i < 13; i++) x.fillRect(303 + i * 21, 752, 11, 76);
  x.fillStyle = '#5a5751'; x.beginPath(); x.arc(375, 935, 84, 0, 7); x.fill(); x.fillStyle = '#34322e'; for (let i = -5; i < 6; i++) for (let j = -5; j < 6; j++) if (Math.hypot(i, j) < 5) x.fillRect(375 + i * 14 - 4, 935 + j * 14 - 4, 8, 8); x.strokeStyle = '#1c1b19'; x.lineWidth = 5; x.beginPath(); x.arc(375, 935, 76, 0, 7); x.stroke();
  x.fillStyle = '#efe9da'; x.beginPath(); x.arc(685, 935, 84, 0, 7); x.fill(); x.strokeStyle = '#17191a'; x.lineWidth = 9; x.stroke(); for (let i = 0; i < 12; i++) { const a = i * 0.5236; x.lineWidth = i % 3 ? 5 : 9; x.beginPath(); x.moveTo(685 + Math.cos(a) * 60, 935 + Math.sin(a) * 60); x.lineTo(685 + Math.cos(a) * 72, 935 + Math.sin(a) * 72); x.stroke(); } for (const [a, l, w] of [[-2.2, 36, 9], [0.4, 58, 6]]) { x.lineWidth = w; x.beginPath(); x.moveTo(685, 935); x.lineTo(685 + Math.cos(a) * l, 935 + Math.sin(a) * l); x.stroke(); }
  // Quarentena: placa amarela com faixa zebrada; interditado: tinta vermelha passada com molde
  x.fillStyle = '#e0ac1f'; x.fillRect(784, 848, 292, 142); x.save(); x.beginPath(); x.rect(784, 848, 292, 26); x.rect(784, 964, 292, 26); x.clip(); x.fillStyle = '#17181a'; for (let i = -2; i < 14; i++) { x.beginPath(); x.moveTo(784 + i * 26, 992); x.lineTo(784 + i * 26 + 13, 992); x.lineTo(784 + i * 26 + 157, 846); x.lineTo(784 + i * 26 + 144, 846); x.fill(); } x.restore(); x.fillStyle = '#17181a'; F('850 38px'); x.fillText('QUARENTENA', 930, 908); F('700 19px'); x.fillText('NÃO ENTRE', 930, 942); gasta(780, 844, 300, 150, 160, 6);
  x.fillStyle = x.strokeStyle = '#a82a1c'; x.lineWidth = 9; x.strokeRect(1096, 872, 286, 92); F('850 43px'); x.save(); x.translate(1239, 920); x.scale(Math.min(1, 262 / x.measureText('INTERDITADO').width), 1); x.fillText('INTERDITADO', 0, 0); x.restore(); gasta(1084, 844, 310, 150, 210, 7);
  return c;
}
export function letra() {
  const t = new THREE.CanvasTexture(folha ??= desenha()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return comRebate(new THREE.MeshStandardMaterial({ map: t, vertexColors: true, transparent: true, alphaTest: 0.04, depthWrite: false, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}
