import * as THREE from 'three';
import { rng } from '../../shared/util.js';
import { store } from '../../shared/store.js';

// Pinturas próprias do jogo, desenhadas aqui mesmo. W × H cobre a arma inteira vista de lado.
const W = 2048, H = 1024, TAU = Math.PI * 2;
const fill = (x, c) => { x.fillStyle = c; x.fillRect(0, 0, W, H); };
const lin = (x, a, stops) => { const g = x.createLinearGradient(...a); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const star = (x, a, b, r, n = 5, k = 0.45, rot = -1.57) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const q = rot + (i * Math.PI) / n, s = i % 2 ? r * k : r; x.lineTo(a + Math.cos(q) * s, b + Math.sin(q) * s); } x.closePath(); };
const smoke = (x, seed, cols, n = 90, big = 260) => { const r = rng(seed); for (let i = 0; i < n; i++) { const a = r() * W, b = r() * H, s = 60 + r() * big, g = x.createRadialGradient(a, b, 0, a, b, s); g.addColorStop(0, cols[i % cols.length]); g.addColorStop(1, cols[i % cols.length].replace(/[\d.]+\)$/, '0)')); x.fillStyle = g; x.fillRect(a - s, b - s, s * 2, s * 2); } };
function flower(x, a, b, s, c, c2, r) {
  x.save(); x.translate(a, b); x.rotate(r * 6);
  for (const [k, col, n] of [[1, c, 7], [0.62, c2, 7]]) for (let i = 0; i < n; i++) { x.rotate(TAU / n); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(s * 0.45 * k, -s * 0.3 * k, s * 0.32 * k, -s * 0.95 * k, 0, -s * k); x.bezierCurveTo(-s * 0.32 * k, -s * 0.95 * k, -s * 0.45 * k, -s * 0.3 * k, 0, 0); x.fillStyle = col; x.fill(); x.lineWidth = Math.max(2, s * 0.03); x.strokeStyle = 'rgba(40,8,30,.7)'; x.stroke(); }
  x.beginPath(); x.arc(0, 0, s * 0.16, 0, 7); x.fillStyle = '#ffd35a'; x.fill(); x.stroke(); x.restore();
}
function wave(x, y, amp, len, ph, col, edge, w) { // crista estilizada com cachos
  x.beginPath(); x.moveTo(0, H);
  for (let a = 0; a <= W; a += 8) x.lineTo(a, y + Math.sin(a / len + ph) * amp + Math.sin(a / len * 2.3 + ph * 2) * amp * 0.35);
  x.lineTo(W, H); x.closePath(); x.fillStyle = col; x.fill(); x.lineWidth = w; x.strokeStyle = edge; x.stroke();
}
const curl = (x, a, b, s, d, col, w) => { x.beginPath(); for (let i = 0; i < 44; i++) { const t = i / 43, q = d * t * 8.5, r = s * (1 - t * 0.92); x.lineTo(a + Math.cos(q) * r, b + Math.sin(q) * r); } x.lineWidth = w; x.strokeStyle = col; x.lineCap = 'round'; x.stroke(); };
const word = (x, t, a, b, s, rot, fillc, edge, w) => { x.save(); x.translate(a, b); x.rotate(rot); x.font = `900 ${s}px Archivo Variable, Arial Black, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; for (const [c, l] of edge) { x.lineWidth = l * w; x.strokeStyle = c; x.strokeText(t, 0, 0); } x.fillStyle = fillc; x.fillText(t, 0, 0); x.restore(); };

const ART = {
  jardim(x) {
    fill(x, lin(x, [0, 0, W, H], ['#0f5f45', '#1c8a62', '#0d5340'])); smoke(x, 3, ['rgba(6,50,40,.5)', 'rgba(60,170,120,.35)'], 60);
    const r = rng(8);
    for (let k = 0; k < 5; k++) { let a = r() * W * 0.3, b = r() * H; x.beginPath(); x.moveTo(a, b); for (let i = 0; i < 7; i++) x.bezierCurveTo(a + 90, b + r() * 300 - 150, a + 190, b + r() * 300 - 150, (a += 280), (b = Math.min(H, Math.max(0, b + r() * 260 - 130)))); x.lineWidth = k ? 12 : 70; x.strokeStyle = k ? '#0a3f30' : '#e2bd8c'; x.stroke(); }
    for (let i = 0; i < 90; i++) { const a = r() * W, b = r() * H, s = 30 + r() * 60; x.save(); x.translate(a, b); x.rotate(r() * 6.3); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(s * 0.5, -s * 0.5, 0, -s * 1.5); x.quadraticCurveTo(-s * 0.5, -s * 0.5, 0, 0); x.fillStyle = ['#7f9b3a', '#4f8a3c', '#a8a03f', '#2f7a4a'][i % 4]; x.fill(); x.lineWidth = 4; x.strokeStyle = '#0a3a2c'; x.stroke(); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -s * 1.3); x.stroke(); x.restore(); }
    for (let i = 0; i < 44; i++) { const c = [['#e8431f', '#ff9a3a'], ['#c91d7a', '#ff6fb0'], ['#8e2aa0', '#e07ae8'], ['#f0702a', '#ffd04a']][i % 4]; flower(x, r() * W, H * 0.12 + r() * H * 0.76, i < 7 ? 120 : 45 + r() * 50, c[0], c[1], r()); }
  },
  arcade(x) {
    fill(x, '#f6f1f4'); const r = rng(5);
    for (const [a, w, c] of [[120, 260, '#31b4ec'], [820, 180, '#ff4fa8'], [1240, 320, '#31b4ec'], [1820, 160, '#ff4fa8']]) { x.fillStyle = c; x.beginPath(); x.moveTo(a, 0); x.lineTo(a + w, 0); x.lineTo(a + w - 330, H); x.lineTo(a - 330, H); x.fill(); }
    for (let j = 0; j < 40; j++) for (let i = 0; i < 80; i++) { const s = 9 * (1 - Math.abs(i - 40) / 46) * (j % 2 ? 1 : 0.7); if (s > 1) { x.fillStyle = 'rgba(40,20,80,.16)'; x.beginPath(); x.arc(i * 26 + (j % 2) * 13, j * 26, s, 0, 7); x.fill(); } }
    x.lineWidth = 5; for (let i = 0; i < 60; i++) { x.strokeStyle = ['#ff2f95', '#1c2450', '#ffffff', '#ffd23d'][i % 4]; const a = r() * W, b = r() * H; x.beginPath(); x.moveTo(a, b); x.lineTo(a - 70, b + 220); x.stroke(); }
    for (let i = 0; i < 46; i++) { star(x, r() * W, r() * H, 22 + r() * 60, 5, 0.48, r() * 6); x.fillStyle = ['#ffd23d', '#ff2f95', '#1c2450', '#7be3ff'][i % 4]; x.fill(); x.lineWidth = 7; x.strokeStyle = '#1c2450'; x.stroke(); }
    const px = ['01100110', '11111111', '11111111', '11111111', '01111110', '00111100', '00011000']; for (let k = 0; k < 9; k++) { const a = r() * W, b = r() * H, s = 12 + r() * 12; px.forEach((l, j) => [...l].forEach((c, i) => { if (+c) { x.fillStyle = j < 2 ? '#ff8ec6' : '#ff2f95'; x.fillRect(a + i * s, b + j * s, s, s); } })); }
    word(x, 'GG', 640, 520, 460, -0.1, '#fff', [['#1c2450', 1], ['#ff2f95', 0.55]], 80); word(x, '1UP', 1540, 560, 300, 0.08, '#ffd23d', [['#1c2450', 1]], 56);
  },
  baralho(x) {
    fill(x, '#14100f'); const r = rng(4), G = '#e0b04a', R = '#9d1b22';
    x.fillStyle = R; x.beginPath(); x.moveTo(300, 0); x.lineTo(980, 0); x.lineTo(700, H); x.lineTo(120, H); x.fill();
    x.save(); x.translate(1080, 500); for (let i = 0; i < 48; i++) { x.rotate(TAU / 48); x.beginPath(); x.moveTo(-9, -190); x.lineTo(9, -190); x.lineTo(0, i % 2 ? -430 : -640); x.fillStyle = i % 2 ? G : R; x.fill(); } x.beginPath(); x.arc(0, 0, 178, 0, 7); x.fillStyle = G; x.fill(); x.lineWidth = 10; x.strokeStyle = '#14100f'; x.beginPath(); x.arc(0, 0, 150, 0, 7); x.stroke(); x.beginPath(); x.arc(60, -20, 140, 0, 7); x.fillStyle = '#14100f'; x.fill(); star(x, 78, -20, 70, 8, 0.4); x.fillStyle = G; x.fill(); x.restore();
    for (let j = 0; j < 8; j++) for (let i = 0; i < 7; i++) if ((i + j) % 2) { x.fillStyle = G; x.fillRect(150 + i * 38, 90 + j * 38, 38, 38); x.fillRect(560 + i * 38, 640 + j * 38, 38, 38); }
    for (let i = 0; i < 90; i++) { star(x, r() * W, r() * H, 8 + r() * 26, 4, 0.28, 0.785 * (i % 2)); x.fillStyle = i % 3 ? '#f2e6c8' : G; x.fill(); }
    x.strokeStyle = G; x.lineWidth = 9; for (const y of [30, H - 30]) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); } for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(1500 + i * 60, 0); x.bezierCurveTo(1400 + i * 60, 400, 1800 + i * 40, 600, 1600 + i * 60, H); x.lineWidth = i % 3 ? 4 : 12; x.stroke(); }
    for (let i = 0; i < 5; i++) { const a = 1500 + i * 110, b = 760; x.beginPath(); x.moveTo(a, b); x.lineTo(a + 80, b); x.lineTo(a + 80, b + 60); x.quadraticCurveTo(a + 70, b + 110, a + 40, b + 130); x.quadraticCurveTo(a + 10, b + 110, a, b + 60); x.closePath(); x.fillStyle = i % 2 ? R : '#f2e6c8'; x.fill(); x.stroke(); }
  },
  grafite(x) {
    fill(x, lin(x, [0, 0, W, H], ['#c01787', '#5a1aa0', '#e0217c', '#3b1690'])); smoke(x, 9, ['rgba(255,60,160,.5)', 'rgba(60,20,150,.55)', 'rgba(20,10,30,.5)'], 70); const r = rng(2);
    for (let i = 0; i < 130; i++) { x.fillStyle = ['#111', '#ff4fb4', '#7a2bff', '#25e0c0'][i % 4]; const a = r() * W, b = r() * H, s = 4 + r() * 22; x.beginPath(); x.arc(a, b, s, 0, 7); x.fill(); if (r() < 0.4) x.fillRect(a - s * 0.22, b, s * 0.44, 60 + r() * 200); }
    const chrome = lin(x, [0, 250, 0, 780], ['#fafafa', '#aeb4bd', '#5d6470', '#d9dde2', '#ffffff']);
    for (const [t, a, b, s, q] of [['MARÉ', 430, 330, 420, -0.12], ['GG', 1130, 560, 640, 0.1], ['BRASA', 1690, 360, 340, -0.08], ['ONDA', 520, 820, 330, 0.06], ['SOL', 1700, 830, 330, 0.12]]) { word(x, t, a - 16, b, s, q, 'rgba(0,255,220,.5)', [], 1); word(x, t, a + 16, b, s, q, 'rgba(255,40,60,.6)', [], 1); word(x, t, a, b, s, q, chrome, [['#0e0a14', 1], ['#ffffff', 0.28]], 62); }
  },
  geada(x) {
    fill(x, lin(x, [0, 0, W, H], ['#0d5f9c', '#38b6e8', '#0f7cc0'])); const r = rng(6);
    for (let i = 0; i < 420; i++) { const a = r() * W, b = r() * H, s = 30 + r() * 170, t = r() * 6.3; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * s, b + Math.sin(t) * s); x.lineTo(a + Math.cos(t + 0.5 + r()) * s * 0.7, b + Math.sin(t + 0.5 + r()) * s * 0.7); x.closePath(); x.fillStyle = ['rgba(230,250,255,.32)', 'rgba(120,215,250,.35)', 'rgba(6,60,120,.3)', 'rgba(255,255,255,.5)'][i % 4]; x.fill(); x.lineWidth = 2; x.strokeStyle = 'rgba(240,252,255,.5)'; x.stroke(); }
  },
  degrade(x) { fill(x, lin(x, [0, 0, W, H * 0.5], ['#2f3fd8', '#8a2be0', '#ff2f86', '#ff6a3a', '#ffc23a'])); smoke(x, 12, ['rgba(255,255,255,.12)', 'rgba(20,0,60,.16)'], 40, 380); },
  esmeralda(x) { fill(x, '#0aa84e'); smoke(x, 7, ['rgba(0,40,20,.75)', 'rgba(30,255,130,.55)', 'rgba(0,90,45,.6)', 'rgba(160,255,190,.3)'], 260, 170); },
  marmore(x) { fill(x, lin(x, [0, 0, W, 0], ['#e8b21c', '#e33a1c', '#1a39c8', '#0d0f2c', '#e8b21c'])); smoke(x, 21, ['rgba(240,180,20,.55)', 'rgba(230,40,20,.55)', 'rgba(20,50,220,.6)', 'rgba(5,5,25,.6)'], 120, 220); const r = rng(3); for (let i = 0; i < 60; i++) curl(x, r() * W, r() * H, 40 + r() * 120, r() < 0.5 ? 1 : -1, 'rgba(255,255,255,.1)', 6 + r() * 10); },
  constelacao(x) {
    fill(x, lin(x, [0, 0, W, 0], ['#0a3a5c', '#1a1c40', '#4a1260'])); const r = rng(10), P = Array.from({ length: 110 }, () => [r() * W, r() * H]);
    for (const [a, b] of P) for (const [c, d] of P) { const l = Math.hypot(a - c, b - d); if (l < 330 && l > 1 && a < c) { x.lineWidth = 15 * (1 - l / 380); x.strokeStyle = `hsl(${195 + (a / W) * 125} 100% 58% / ${1.2 - l / 340})`; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); if (r() < 0.08) { const e = P[Math.floor(r() * 110)]; if (Math.hypot(e[0] - a, e[1] - b) < 300) { x.fillStyle = `hsl(${195 + (a / W) * 125} 90% 45% / .4)`; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.lineTo(...e); x.fill(); } } } }
    for (const [a, b] of P) { x.fillStyle = '#eaffff'; x.beginPath(); x.arc(a, b, 8 + r() * 10, 0, 7); x.fill(); }
  },
  onda(x) {
    fill(x, lin(x, [0, 0, 0, H], ['#120a2e', '#24104e', '#0d0a28'])); const r = rng(13);
    for (let k = 0; k < 6; k++) wave(x, 120 + k * 160, 60 + r() * 40, 130 + r() * 60, r() * 6, ['#2b1a8c', '#7a1f9c', '#c92f9a', '#3324b0', '#e04aa8', '#4a1580'][k], ['#ff7ad0', '#ffb04a', '#7a5cff'][k % 3], 9);
    for (let i = 0; i < 70; i++) curl(x, r() * W, r() * H, 36 + r() * 80, r() < 0.5 ? 1 : -1, ['#ff8ad8', '#c93ab0', '#ffb653', '#5a54ff'][i % 4], 10 + r() * 14);
  },
  serpente(x) {
    fill(x, '#e9dfc6'); const r = rng(15);
    for (let j = 0; j < 26; j++) for (let i = 0; i < 54; i++) { const a = i * 40 + (j % 2) * 20, b = j * 40, m = Math.sin(a / 260 + 1) * 180 + H * 0.52, d = Math.abs(b - m); if (d < 190) { x.beginPath(); x.moveTo(a, b - 26); x.lineTo(a + 21, b); x.lineTo(a, b + 26); x.lineTo(a - 21, b); x.closePath(); x.fillStyle = d < 60 ? '#2a7fc4' : d < 130 ? '#16407e' : '#0e2347'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#9fd4f2'; x.stroke(); } }
    for (let i = 0; i < 80; i++) curl(x, r() * W, r() < 0.5 ? r() * H * 0.28 : H - r() * H * 0.28, 24 + r() * 66, r() < 0.5 ? 1 : -1, i % 3 ? '#0e2347' : '#a98a4c', 6 + r() * 7);
  },
};
// Pinturas da Forja, no modo zumbis: metal escuro com veios acesos, cada nível de uma cor
const forja = (base, meio, vivo, seed) => (x) => {
  fill(x, lin(x, [0, 0, W, H], [base, '#0b0a0d', base])); const r = rng(seed); smoke(x, seed, ['rgba(0,0,0,.5)', 'rgba(255,255,255,.05)'], 80, 200);
  const veio = (a, b, t, l, w) => { x.beginPath(); x.moveTo(a, b); for (let i = 0; i < l; i++) { t += (r() - 0.5) * 1.5; a += Math.cos(t) * 46; b += Math.sin(t) * 30; x.lineTo(a, b); if (r() < 0.16 && w > 3) { const p = [a, b, t + (r() < 0.5 ? 1 : -1)]; fila.push([...p, l * 0.5, w * 0.55]); } } for (const [c, k] of [[meio, 5], [vivo, 1.7], ['#ffffff', 0.45]]) { x.lineWidth = w * k; x.strokeStyle = c; x.globalAlpha = k > 4 ? 0.28 : 1; x.stroke(); } x.globalAlpha = 1; };
  x.lineCap = x.lineJoin = 'round'; const fila = Array.from({ length: 26 }, () => [r() * W, r() * H, r() * 6.3, 16 + r() * 16, 6 + r() * 6]); for (let i = 0; i < fila.length && i < 260; i++) veio(...fila[i]);
  for (let i = 0; i < 260; i++) { x.fillStyle = i % 3 ? vivo : '#fff'; x.beginPath(); x.arc(r() * W, r() * H, 1 + r() * 4, 0, 7); x.fill(); }
};
Object.assign(ART, { forja1: forja('#122430', '#1f8bd6', '#59d0ff', 31), forja2: forja('#241432', '#8a2be0', '#d77bff', 47), forja3: forja('#33140a', '#ff4d12', '#ffb13a', 59) });
// brilho: [rugosidade, metal]
export const SKINS = {
  original: { name: 'Original' }, jardim: { name: 'Jardim Tropical', f: [0.42, 0.1] }, arcade: { name: 'Fliperama', f: [0.36, 0.05] }, baralho: { name: 'Carta do Sol', f: [0.36, 0.35] },
  grafite: { name: 'Muro da Orla', f: [0.36, 0.2] }, geada: { name: 'Geada', f: [0.24, 0.45] }, degrade: { name: 'Pôr do Sol', f: [0.2, 0.8] }, esmeralda: { name: 'Esmeralda', f: [0.18, 0.75] },
  marmore: { name: 'Mármore Quente', f: [0.2, 0.75] }, constelacao: { name: 'Constelação', f: [0.32, 0.3], glow: 0.9 }, onda: { name: 'Ressaca Noturna', f: [0.32, 0.25] }, serpente: { name: 'Serpente do Mar', f: [0.42, 0.1] },
};
/** Só saem da Forja: não aparecem no inventário nem nos bots */
export const FORJADAS = { forja1: { name: 'Forja I', f: [0.3, 0.6], glow: 1.1 }, forja2: { name: 'Forja II', f: [0.26, 0.7], glow: 1.5 }, forja3: { name: 'Forja III', f: [0.22, 0.8], glow: 2 } };
export const KNIVES = { tatica: { name: 'Tática' }, garra: { name: 'Garra' }, asa: { name: 'Asa' }, baioneta: { name: 'Baioneta' }, cacadora: { name: 'Caçadora' } };
export const GLOVES = { padrao: { name: 'Padrão', c: ['#46413c', '#2e2a27'] }, pitanga: { name: 'Pitanga', c: ['#c4207f', '#1f7fc0'] }, oceano: { name: 'Oceano', c: ['#1f6fb0', '#0d1d38'] }, osso: { name: 'Osso', c: ['#cfc6b2', '#4a4238'] }, mata: { name: 'Mata', c: ['#1f7a4c', '#15261c'] }, brasa: { name: 'Brasa', c: ['#c4481c', '#201715'] }, violeta: { name: 'Violeta', c: ['#6a2bb0', '#1b1030'] } };

const cv = {}, tx = {};
export function art(id) {
  if (cv[id]) return cv[id];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  ART[id](c.getContext('2d'));
  return (cv[id] = c);
}
export function skinTexture(id) {
  if (tx[id]) return tx[id];
  const t = new THREE.CanvasTexture(art(id));
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8;
  return (tx[id] = t);
}
// O que o jogador escolheu fica salvo no navegador
export const inv = {
  get all() { return store.get('rodada.inventario', { faca: 'original', vento: 'original', trovao: 'original', brisa: 'original', falcao: 'original', marreta: 'original', arpao: 'original', knife: 'tatica', glove: 'padrao' }); },
  skin(id) { const s = this.all[id]; return SKINS[s] ? s : 'original'; },
  get knife() { return KNIVES[this.all.knife] ? this.all.knife : 'tatica'; },
  get glove() { return GLOVES[this.all.glove] ? this.all.glove : 'padrao'; },
  get vitrine() { const v = this.all.vitrine; return ['vento', 'trovao', 'brisa', 'falcao', 'marreta', 'arpao', 'faca'].includes(v) ? v : 'falcao'; },
  set(k, v) { store.set('rodada.inventario', { ...this.all, [k]: v }); },
};
