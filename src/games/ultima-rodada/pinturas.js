import { rng } from '../../shared/util.js';

// Pinturas próprias do jogo, desenhadas aqui mesmo. W × H cobre a arma inteira vista de lado.
export const W = 2048, H = 1024;
const TAU = Math.PI * 2;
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

export const ART = {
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

// ── Segunda coleção ──
const poli = (x, P, c, w = 0, s = '#000') => { x.beginPath(); P.forEach((p) => x.lineTo(p[0], p[1])); x.closePath(); if (c) { x.fillStyle = c; x.fill(); } if (w) { x.lineWidth = w; x.strokeStyle = s; x.stroke(); } };
const traco = (x, P, c, w) => { x.beginPath(); P.forEach((p) => x.lineTo(p[0], p[1])); x.lineWidth = w; x.strokeStyle = c; x.stroke(); };
const poeira = (x, r, n, cols, s = 3) => { for (let i = 0; i < n; i++) { x.fillStyle = cols[i % cols.length]; x.fillRect(r() * W, r() * H, 1 + r() * s, 1 + r() * s); } };
// Curva suave por uma lista de pontos, devolvida em passos iguais: serve de espinha para dragão, galho e fita
const espinha = (P, n) => { const o = []; for (let k = 0; k < P.length - 1; k++) { const a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(P.length - 1, k + 2)]; for (let i = 0; i < n; i++) { const t = i / n, h = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); o.push([h(0), h(1)]); } } o.push(P[P.length - 1]); return o; };
const dir = (S, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
// Mancha de camuflagem: contorno ondulado e deitado, como estampa de tecido
const mancha = (x, r, a, b, s, c) => { x.beginPath(); const n = 22, f = [r() * 6, r() * 6, r() * 6]; for (let i = 0; i <= n; i++) { const q = (i / n) * TAU, k = s * (1 + 0.32 * Math.sin(q * 2 + f[0]) + 0.24 * Math.sin(q * 3 + f[1]) + 0.13 * Math.sin(q * 7 + f[2])); x.lineTo(a + Math.cos(q) * k * 1.7, b + Math.sin(q) * k * 0.62 + Math.cos(q) * k * 0.25); } x.closePath(); x.fillStyle = c; x.fill(); };

Object.assign(ART, {
  // Branco de laboratório, laranja e painéis escuros com recortes técnicos
  prototipo(x) {
    fill(x, '#e9e8e4'); const r = rng(31), N = '#17191d', O = '#f2600f';
    for (const [a, w, k] of [[-60, 210, 260], [470, 90, 260], [1010, 330, 260], [1690, 120, 260]]) poli(x, [[a + k, 0], [a + w + k, 0], [a + w - k * 0.2, 470], [a + w + 60 - k * 0.2, 560], [a + w - k, H], [a - k, H], [a - k * 0.2 + 60, 560], [a - k * 0.2, 470]], N);
    for (const [a, w, k] of [[330, 70, 260], [640, 34, 260], [1430, 150, 260], [1880, 44, 260]]) poli(x, [[a + k, 0], [a + w + k, 0], [a + w - k * 0.2, 470], [a + w - k * 0.2 + 60, 560], [a + w - k, H], [a - k, H], [a - k * 0.2 + 60, 560], [a - k * 0.2, 470]], O);
    x.lineJoin = 'miter'; for (let i = 0; i < 34; i++) { const a = r() * W, b = r() * H, w = 70 + r() * 220, h = 24 + r() * 60, c = i % 5 === 0 ? O : i % 3 ? '#c9c8c3' : N; poli(x, [[a, b], [a + w, b], [a + w + h * 0.5, b + h * 0.5], [a + w, b + h], [a - h * 0.4, b + h]], i % 4 ? null : c, 4, i % 3 ? '#8d8d89' : N); }
    for (let i = 0; i < 26; i++) { const a = r() * W, b = r() * H, n = 4 + ((r() * 7) | 0); x.fillStyle = i % 3 ? '#4a4c50' : O; for (let k = 0; k < n; k++) x.fillRect(a + k * 13, b, 7, 24); }
    for (const [t, a, b, s, q, c] of [['GG-07', 830, 470, 118, 0, N], ['TESTE', 1580, 600, 74, 0, N], ['03', 1220, 520, 190, 0, '#e9e8e4'], ['CUIDADO', 380, 640, 48, 0, N], ['X', 150, 500, 210, 0, O]]) { if (c === N) { x.fillStyle = '#e9e8e4'; x.fillRect(a - s * t.length * 0.36, b - s * 0.55, s * t.length * 0.72, s * 1.1); x.fillStyle = O; x.fillRect(a - s * t.length * 0.36, b + s * 0.55, s * t.length * 0.72, 7); } word(x, t, a, b, s, q, c, [], 0); }
    poeira(x, r, 5000, ['rgba(0,0,0,.10)', 'rgba(255,255,255,.14)', 'rgba(80,60,40,.10)']); for (let i = 0; i < 40; i++) { const a = r() * W, b = r() * H; traco(x, [[a, b], [a + 30 + r() * 120, b + r() * 30 - 15]], 'rgba(60,60,60,.35)', 1 + r() * 2); }
  },
  // O corpo atravessa a arma inteira: escamas, crista, garras e nuvens
  dragao(x) {
    fill(x, lin(x, [0, 0, W, H], ['#4d0710', '#8e0f18', '#3a0510'])); smoke(x, 41, ['rgba(255,90,20,.20)', 'rgba(20,0,10,.5)'], 60, 300); const r = rng(41), G = ['#fff0b0', '#f1bd3f', '#b8761a', '#5c2a08'];
    for (let k = 0; k < 46; k++) { const a = r() * W, b = r() * H, s = 26 + r() * 46; for (let i = 0; i < 4; i++) { curl(x, a + i * s * 0.9, b + (i % 2) * 14, s * (1 - i * 0.14), i % 2 ? 1 : -1, 'rgba(255,150,60,.34)', 7); } }
    x.lineJoin = x.lineCap = 'round'; const S = espinha([[-120, 760], [90, 380], [330, 330], [500, 610], [740, 720], [930, 440], [1120, 290], [1330, 480], [1480, 660], [1640, 560], [1740, 450]], 26), L = (i) => 104 * Math.min(1, 0.3 + (i / S.length) * 1.5) * (i > S.length - 30 ? 0.84 : 1);
    for (let i = 4; i < S.length - 8; i += 5) { const [a, b] = S[i], d = dir(S, i), l = L(i); poli(x, [[a - d[0] * 24 + d[1] * l * 0.86, b - d[1] * 24 - d[0] * l * 0.86], [a - d[0] * 64 + d[1] * l * 1.62, b - d[1] * 64 - d[0] * l * 1.62], [a + d[0] * 26 + d[1] * l * 0.86, b + d[1] * 26 - d[0] * l * 0.86]], '#ff6a1c', 6, '#3a0a06'); }
    for (const k of [40, 120, 190]) { const [a, b] = S[k], d = dir(S, k), l = L(k); for (const g of [-0.5, 0, 0.5]) { const c = Math.cos(g), s = Math.sin(g), u = -d[1] * c - d[0] * s, v = d[0] * c - d[1] * s; traco(x, [[a - d[1] * l * 0.7, b + d[0] * l * 0.7], [a - d[1] * l * 1.3 + u * 40, b + d[0] * l * 1.3 + v * 40]], G[3], 44); traco(x, [[a - d[1] * l * 0.7, b + d[0] * l * 0.7], [a - d[1] * l * 1.3 + u * 40, b + d[0] * l * 1.3 + v * 40]], G[1], 30); poli(x, [[a - d[1] * l * 1.35 + u * 40 + v * 13, b + d[0] * l * 1.35 + v * 40 - u * 13], [a - d[1] * l * 1.35 + u * 120, b + d[0] * l * 1.35 + v * 120], [a - d[1] * l * 1.35 + u * 40 - v * 13, b + d[0] * l * 1.35 + v * 40 + u * 13]], '#fff6da', 5, G[3]); } }
    for (let i = 0; i < S.length; i++) { const [a, b] = S[i]; x.fillStyle = G[3]; x.beginPath(); x.arc(a, b, L(i) + 7, 0, 7); x.fill(); }
    for (let i = 0; i < S.length; i++) { const [a, b] = S[i], d = dir(S, i), l = L(i), n = 7; for (let k = 0; k < n; k++) { const q = ((k + (i % 2) * 0.5) / n - 0.5) * 1.9, f = Math.abs(q + 0.35); if (Math.abs(q) > 0.98) continue; const u = a + d[1] * -q * l, v = b - d[0] * -q * l; x.beginPath(); x.arc(u, v, l * 0.2, 0, 7); x.fillStyle = q > 0.5 ? '#ffe9a8' : f < 0.25 ? G[0] : f < 0.6 ? G[1] : G[2]; x.fill(); x.lineWidth = 3.5; x.strokeStyle = 'rgba(92,36,6,.8)'; x.stroke(); } }
    { const [a, b] = S[S.length - 1]; x.save(); x.translate(a - 20, b + 10); x.rotate(-0.24); x.scale(1.12, 1.12); // cabeça, virada para o cano
      for (let i = 0; i < 9; i++) { const q = 2.1 + i * 0.27; poli(x, [[Math.cos(q - 0.13) * 88, Math.sin(q - 0.13) * 88], [Math.cos(q) * (210 + (i % 2) * 46), Math.sin(q) * (190 + (i % 2) * 40)], [Math.cos(q + 0.13) * 88, Math.sin(q + 0.13) * 88]], i % 2 ? '#ff8a24' : '#ff5a14', 6, '#3a0a06'); }
      x.beginPath(); x.moveTo(-104, -20); x.bezierCurveTo(-80, -130, 60, -134, 104, -72); x.bezierCurveTo(150, -74, 216, -66, 236, -26); x.bezierCurveTo(244, 4, 206, 14, 170, 14); x.lineTo(60, 26); x.lineTo(150, 62); x.bezierCurveTo(120, 102, 10, 118, -52, 92); x.bezierCurveTo(-96, 72, -112, 30, -104, -20); x.fillStyle = lin(x, [0, -130, 0, 110], [G[0], G[1], G[2]]); x.fill(); x.lineWidth = 9; x.strokeStyle = G[3]; x.stroke();
      poli(x, [[62, 24], [172, 14], [152, 60]], '#7c0d12', 5, G[3]); for (const [u, v, w] of [[84, 24, 26], [116, 20, 22], [150, 15, 20]]) poli(x, [[u, v], [u + 13, v + w], [u + 24, v - 2]], '#fffbe8', 3, G[3]);
      x.beginPath(); x.ellipse(38, -56, 26, 17, 0.2, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 8; x.strokeStyle = G[3]; x.stroke(); x.beginPath(); x.ellipse(44, -55, 7, 15, 0, 0, 7); x.fillStyle = '#c01010'; x.fill(); traco(x, [[4, -86], [44, -88], [84, -62]], G[3], 14); x.beginPath(); x.arc(212, -34, 9, 0, 7); x.fillStyle = G[3]; x.fill();
      for (const s of [0, 1]) { const C = espinha([[-20, -100], [-70, -190 - s * 24], [-160, -230 - s * 10], [-220, -200 - s * 60]], 12); traco(x, C, G[3], 30 - s * 8); traco(x, C, G[0], 17 - s * 6); } for (const s of [-1, 1]) traco(x, espinha([[214, -8], [270, 10 + s * 40], [330, s * 90], [410, 30 + s * 70]], 14), '#ffd77a', 9); x.restore(); }
    for (let i = 0; i < 130; i++) { x.fillStyle = i % 3 ? '#ffb13a' : '#ffe9a8'; x.beginPath(); x.arc(r() * W, r() * H, 1.5 + r() * 5, 0, 7); x.fill(); }
  },
  // Penas de arara em camadas, do vermelho ao azul
  arara(x) {
    fill(x, '#8e0f12'); const r = rng(52), F = ['#c3121a', '#e3271c', '#f2571d', '#ffb31c', '#ffd84a', '#58b536', '#0d8f7d', '#0b7fd0', '#0a55c0', '#083a92'];
    const pena = (a, b, s, q, c, e) => { x.save(); x.translate(a, b); x.rotate(q); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(s * 0.34, s * 0.2, s * 0.3, s * 0.86, 0, s); x.bezierCurveTo(-s * 0.3, s * 0.86, -s * 0.34, s * 0.2, 0, 0); x.fillStyle = lin(x, [0, 0, 0, s], [e, c, c]); x.fill(); x.lineWidth = Math.max(2, s * 0.018); x.strokeStyle = 'rgba(10,5,20,.55)'; x.stroke(); for (let i = 1; i < 9; i++) for (const k of [-1, 1]) { x.beginPath(); x.moveTo(0, s * i * 0.095); x.quadraticCurveTo(k * s * 0.13, s * (i * 0.095 + 0.05), k * s * 0.2, s * (i * 0.09 + 0.14)); x.lineWidth = Math.max(1.4, s * 0.01); x.strokeStyle = i % 2 ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.22)'; x.stroke(); } x.beginPath(); x.moveTo(0, s * 0.04); x.lineTo(0, s * 0.95); x.lineWidth = Math.max(2, s * 0.022); x.strokeStyle = 'rgba(255,240,220,.6)'; x.stroke(); x.restore(); };
    for (let c = 34; c >= -4; c--) for (let l = -1; l < 9; l++) { const a = c * 62 + r() * 26, b = l * 132 + (c % 2) * 66 + r() * 24, t = Math.max(0, Math.min(9, (a / W) * 9.4 + (r() - 0.5) * 1.6)), i = t | 0; pena(a, b, 150 + (a / W) * 190 + r() * 40, -1.42 + (r() - 0.5) * 0.36, F[i], F[Math.max(0, i - 1)]); }
  },
  // Rocha negra partida com lava por baixo (o que é vermelho acende)
  vulcao(x) {
    fill(x, '#ffcf4a'); smoke(x, 61, ['rgba(255,70,0,.75)', 'rgba(255,190,40,.6)', 'rgba(210,20,0,.6)'], 200, 170); const r = rng(61), P = []; for (let j = 0; j < 13; j++) for (let i = 0; i < 24; i++) P.push([i * 90 + (j % 2) * 45 + r() * 62 - 40, j * 86 + r() * 58 - 40]);
    for (const [a, b] of P) { const n = 7, q0 = r() * 6, s = 55 + r() * 13, Q = Array.from({ length: n }, (_, i) => { const q = q0 + (i / n) * TAU, k = s * (0.84 + r() * 0.3); return [a + Math.cos(q) * k, b + Math.sin(q) * k]; }), t = r(); poli(x, Q, '#5a0d02'); poli(x, Q.map(([u, v]) => [a + (u - a) * 0.88, b + (v - b) * 0.88]), t < 0.33 ? '#16110f' : t < 0.66 ? '#1f1815' : '#0f0c0c'); poli(x, Q.slice(0, 4).map(([u, v]) => [a + (u - a) * 0.66 - 5, b + (v - b) * 0.66 - 6]), 'rgba(120,100,90,.13)'); }
    for (let i = 0; i < 300; i++) { x.fillStyle = i % 3 ? '#ff7a12' : '#ffe08a'; x.beginPath(); x.arc(r() * W, r() * H, 1 + r() * 3.4, 0, 7); x.fill(); }
  },
  // Avenida à noite: prédios, letreiros e a pista molhada
  neon(x) {
    fill(x, lin(x, [0, 0, 0, H], ['#070312', '#190a35', '#3a0d52', '#0b0620'])); const r = rng(71), C = ['#ff2f9e', '#22e4ff', '#ffe14a', '#8d5bff'];
    x.fillStyle = lin(x, [0, 210, 0, 560], ['#ffdf5a', '#ff5a8a', '#b41fae']); x.beginPath(); x.arc(1250, 420, 210, 0, 7); x.fill(); x.fillStyle = '#1b0a35'; for (let i = 0; i < 7; i++) x.fillRect(1000, 420 + i * 32, 500, 5 + i * 3);
    for (const [cor, base, n] of [['#1c1040', 330, 42], ['#0e0824', 440, 34]]) for (let i = 0; i < n; i++) { const w = 40 + r() * 70, a = (i / n) * W, h = 90 + r() * 260; x.fillStyle = cor; x.fillRect(a, 640 - h, w, h); for (let v = 640 - h + 12; v < 620; v += 17) for (let u = a + 8; u < a + w - 9; u += 14) if (r() < 0.36) { x.fillStyle = r() < 0.7 ? '#ffcf7a' : C[(r() * 4) | 0]; x.globalAlpha = 0.45 + r() * 0.5; x.fillRect(u, v, 6, 8); } x.globalAlpha = 1; if (base) continue; }
    x.lineCap = 'round'; for (let i = 0; i < 16; i++) { const a = -200 + i * 170; traco(x, [[1024 + (a - 1024) * 0.55, 650], [1024 + (a - 1024) * 2.4, H]], 'rgba(34,228,255,.5)', 4); } for (let i = 0; i < 9; i++) traco(x, [[0, 650 + i * i * 5], [W, 650 + i * i * 5]], 'rgba(255,47,158,.55)', 3 + i * 0.4);
    const tubo = (t, a, b, s, c, q = 0) => { x.save(); x.translate(a, b); x.rotate(q); x.font = `900 ${s}px Archivo Variable, Arial Black, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; for (const [w, o, k] of [[34, 0.16, c], [18, 0.4, c], [9, 1, c], [3, 1, '#ffffff']]) { x.globalAlpha = o; x.lineWidth = w; x.strokeStyle = k; x.strokeText(t, 0, 0); } x.globalAlpha = 1; x.restore(); };
    tubo('ABERTO 24H', 420, 470, 104, C[0], -0.04); tubo('GG', 900, 520, 230, C[1]); tubo('BAR', 1640, 470, 150, C[2], 0.05); tubo('RODADA', 1500, 700, 110, C[3]); tubo('PASTEL', 260, 680, 96, C[2], 0.03);
    for (let i = 0; i < 80; i++) { const a = r() * W, b = 660 + r() * 340; traco(x, [[a, b], [a + 40 + r() * 170, b]], C[i % 4] + '88', 3 + r() * 5); } poeira(x, r, 500, ['#ffffff', '#ff9ad8', '#9af2ff'], 3);
  },
  // Listras de tigre com pelo desenhado
  tigre(x) {
    fill(x, lin(x, [0, 0, 0, H], ['#c8520a', '#f58a17', '#ffb24a', '#f7e3c2'])); const r = rng(81); for (let i = 0; i < 9000; i++) { const a = r() * W, b = r() * H; traco(x, [[a, b], [a + 14 + r() * 26, b + r() * 9 - 3]], i % 3 ? 'rgba(120,45,0,.24)' : 'rgba(255,225,160,.30)', 1 + r() * 2); }
    for (let i = 0; i < 27; i++) for (const lado of [0, 1]) { const a = i * 80 + r() * 34 + lado * 36, l = 420 + r() * 250, y0 = lado ? H : 0, s = lado ? -1 : 1, S = espinha([[a, y0 - s * 30], [a + 34 + r() * 40, y0 + s * l * 0.35], [a - 10 + r() * 30, y0 + s * l * 0.7], [a + 60 + r() * 30, y0 + s * l]], 12), A = [], B = []; S.forEach((p, k) => { const d = dir(S, k), w = 29 * Math.sin(Math.min(1, 0.25 + k / S.length) * Math.PI) ** 0.8 + 2 + r() * 4; A.push([p[0] - d[1] * w, p[1] + d[0] * w]); B.unshift([p[0] + d[1] * w, p[1] - d[0] * w]); }); poli(x, [...A, ...B], '#140b08'); }
    for (let i = 0; i < 2600; i++) { const a = r() * W, b = r() * H; traco(x, [[a, b], [a + 12 + r() * 20, b + r() * 6 - 2]], i % 2 ? 'rgba(255,170,70,.20)' : 'rgba(0,0,0,.18)', 1.5); }
  },
  // Galhos floridos sobre azul-noite, com a lua ao fundo
  cerejeira(x) {
    fill(x, lin(x, [0, 0, W, H], ['#101a3a', '#1d2c5e', '#3a2a63'])); smoke(x, 91, ['rgba(255,170,205,.14)', 'rgba(5,10,35,.5)'], 60, 320); const r = rng(91); x.fillStyle = '#fbe9d2'; x.beginPath(); x.arc(1480, 430, 190, 0, 7); x.fill(); x.globalAlpha = 0.14; for (let i = 0; i < 14; i++) { x.fillStyle = '#b58a6a'; x.beginPath(); x.arc(1370 + r() * 220, 320 + r() * 220, 14 + r() * 38, 0, 7); x.fill(); } x.globalAlpha = 1;
    for (let i = 0; i < 12; i++) { const a = r() * W, b = 240 + r() * 560; x.fillStyle = 'rgba(214,190,230,.13)'; for (let k = 0; k < 5; k++) { x.beginPath(); x.ellipse(a + k * 60, b + (k % 2) * 13, 80, 17, 0, 0, 7); x.fill(); } }
    x.lineCap = x.lineJoin = 'round'; const pontas = [], galho = (a, b, q, l, w) => { const P = [[a, b]]; for (let i = 0; i < 6; i++) { q += (r() - 0.5) * 0.62; a += Math.cos(q) * l / 6; b += Math.sin(q) * l / 6; P.push([a, b]); if (w > 11 && r() < 0.5) galho(a, b, q + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), l * 0.5, w * 0.5); } const S = espinha(P, 8); S.forEach((p, i) => { const k = w * (1 - (i / S.length) * 0.7); x.fillStyle = '#24110f'; x.beginPath(); x.arc(p[0], p[1], k * 0.5 + 2, 0, 7); x.fill(); }); S.forEach((p, i) => { x.fillStyle = 'rgba(190,120,100,.5)'; x.beginPath(); x.arc(p[0], p[1] - w * 0.14, w * 0.13 * (1 - i / S.length), 0, 7); x.fill(); }); pontas.push(P[6], P[4 + ((r() * 2) | 0)]); };
    galho(-40, 760, -0.25, 1050, 44); galho(700, -40, 0.75, 900, 34); galho(2080, 820, 3.5, 900, 36); galho(300, 1050, -0.8, 700, 26); galho(2080, 120, 2.8, 620, 24);
    const flor = (a, b, s, q) => { x.save(); x.translate(a, b); x.rotate(q); for (let i = 0; i < 5; i++) { x.rotate(TAU / 5); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(s * 0.6, -s * 0.25, s * 0.52, -s * 0.95, s * 0.1, -s); x.lineTo(0, -s * 0.84); x.lineTo(-s * 0.1, -s); x.bezierCurveTo(-s * 0.52, -s * 0.95, -s * 0.6, -s * 0.25, 0, 0); x.fillStyle = lin(x, [0, 0, 0, -s], ['#ff6fa6', '#ffb7d2', '#fff0f5']); x.fill(); x.lineWidth = Math.max(1.5, s * 0.03); x.strokeStyle = 'rgba(170,40,90,.55)'; x.stroke(); } for (let i = 0; i < 7; i++) { x.rotate(TAU / 7); traco(x, [[0, 0], [0, -s * 0.38]], '#d42a64', Math.max(1.4, s * 0.028)); x.fillStyle = '#ffd34a'; x.beginPath(); x.arc(0, -s * 0.4, s * 0.05, 0, 7); x.fill(); } x.restore(); };
    for (const [a, b] of pontas) for (let i = 0; i < 3; i++) flor(a + (r() - 0.5) * 130, b + (r() - 0.5) * 110, 26 + r() * 44, r() * 6); for (let i = 0; i < 90; i++) { x.save(); x.translate(r() * W, r() * H); x.rotate(r() * 6); x.beginPath(); x.ellipse(0, 0, 13, 7, 0, 0, 7); x.fillStyle = i % 2 ? '#ffc0d8' : '#ff94bb'; x.fill(); x.restore(); }
  },
  // Caveiras enfeitadas de festa, cada uma de um jeito
  caveiras(x) {
    fill(x, '#141021'); const r = rng(101), C = ['#ff3f86', '#ffc531', '#23c9c0', '#ff7a2b', '#8f5bff', '#6ed44a']; for (let i = 0; i < 70; i++) flower(x, r() * W, r() * H, 34 + r() * 40, C[i % 6], C[(i + 2) % 6], r());
    const cav = (a, b, s, q, k) => { const c = C[k % 6], d = C[(k + 2) % 6], e = C[(k + 4) % 6], arc = (u, v, t, f) => { x.beginPath(); x.arc(u, v, t, 0, 7); x.fillStyle = f; x.fill(); }; x.save(); x.translate(a, b); x.rotate(q); x.scale(s, s);
      x.beginPath(); x.moveTo(-88, 10); x.bezierCurveTo(-120, -130, 120, -130, 88, 10); x.bezierCurveTo(88, 46, 62, 52, 58, 72); x.lineTo(52, 118); x.quadraticCurveTo(0, 140, -52, 118); x.lineTo(-58, 72); x.bezierCurveTo(-62, 52, -88, 46, -88, 10); x.fillStyle = '#fdf6e8'; x.fill(); x.lineWidth = 9; x.strokeStyle = '#141021'; x.stroke();
      for (const g of [-1, 1]) { for (let i = 0; i < 9; i++) { const t = (i / 9) * TAU; arc(g * 40 + Math.cos(t) * 30, 6 + Math.sin(t) * 30, 11, c); } arc(g * 40, 6, 27, '#141021'); arc(g * 40, 6, 11, d); arc(g * 40, 6, 4.5, '#fff'); for (let i = 0; i < 4; i++) arc(g * (66 - i * 5), 48 + i * 11, 4.4 - i * 0.6, e); }
      poli(x, [[0, 30], [14, 56], [0, 50], [-14, 56]], '#141021'); for (let i = -3; i <= 3; i++) traco(x, [[i * 13, 84], [i * 13, 112]], '#141021', 4); traco(x, [[-46, 98], [46, 98]], '#141021', 5);
      x.save(); x.translate(0, -56); for (let i = 0; i < 8; i++) { x.rotate(TAU / 8); x.beginPath(); x.ellipse(0, -17, 6.5, 14, 0, 0, 7); x.fillStyle = i % 2 ? d : c; x.fill(); } x.restore(); arc(0, -56, 8, '#ffc531'); for (const g of [-1, 1]) { curl(x, g * 52, -48, 17, g, e, 5); arc(g * 24, -86, 4.4, c); arc(g * 74, -20, 4.4, d); } x.restore(); };
    let k = 0; for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) cav(i * 240 + (j % 2) * 120 + r() * 20, j * 222 + 66, 0.86 + r() * 0.1, (r() - 0.5) * 0.4, k++);
  },
  // Linhas do aço dobrado: curvas de nível de um campo ondulado
  damasco(x) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const q2 = c.getContext('2d'), im = q2.createImageData(W, H), D = im.data, r = rng(111), F = Array.from({ length: 9 }, () => [(r() - 0.5) * 0.022, (r() - 0.5) * 0.03, r() * 6.3, 0.5 + r()]);
    // O campo é suave: sai de 4 em 4 pixels e o resto é ligado em linha reta. A cor de cada altura vem de uma tabela
    const P = 4, nx = W / P + 1, ny = H / P + 1, S = new Float32Array(nx * ny); let lo = 1e9, hi = -1e9;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let a = i * P, b = j * P; for (let k = 0; k < 4; k++) { const f = F[k]; a += Math.sin(b * 0.011 * (k + 1) + f[2]) * 34 / (k + 1); b += Math.sin(a * 0.009 * (k + 1) + f[2] * 2) * 40 / (k + 1); } let s = b * 0.075; for (let k = 4; k < 9; k++) s += Math.sin(a * F[k][0] + b * F[k][1] + F[k][2]) * F[k][3]; S[j * nx + i] = s; lo = Math.min(lo, s); hi = Math.max(hi, s); }
    const N = 256, cor = new Float32Array(Math.ceil((hi - lo) * N) + 2); for (let k = 0; k < cor.length; k++) { const s = lo + k / N; cor[k] = 92 + 104 * (0.5 + 0.34 * Math.tanh(Math.sin(s * 3.1) * 1.8) + 0.16 * Math.sin(s * 11.3)); }
    for (let j = 0; j < H; j++) { const v = (j % P) / P, l = ((j / P) | 0) * nx; for (let i = 0; i < W; i++) { const u = (i % P) / P, m = l + ((i / P) | 0), a = S[m] + (S[m + 1] - S[m]) * u, b = S[m + nx] + (S[m + nx + 1] - S[m + nx]) * u, q = (j * W + i) * 4, g = cor[((a + (b - a) * v - lo) * N + 0.5) | 0] + (((i * 7919 + j * 104729) % 97) / 97) * 12; D[q] = g; D[q + 1] = g * 1.005; D[q + 2] = g * 1.03; D[q + 3] = 255; } }
    q2.putImageData(im, 0, 0); x.drawImage(c, 0, 0);
  },
  // Ouro com arabescos cavados
  ouro(x) {
    fill(x, lin(x, [0, 0, W, H], ['#d99a22', '#ffd466', '#b8790f', '#f3bd45'])); const r = rng(121); x.lineCap = 'round'; smoke(x, 121, ['rgba(255,240,180,.2)', 'rgba(110,60,0,.22)'], 70, 240);
    const folha = (a, b, s, q) => { x.save(); x.translate(a, b); x.rotate(q); for (const [dx, c] of [[3, '#ffe9a0'], [0, '#6b3d04']]) { x.beginPath(); x.moveTo(dx, dx); x.bezierCurveTo(s * 0.5 + dx, -s * 0.32 + dx, s * 0.9 + dx, -s * 0.2 + dx, s + dx, dx); x.bezierCurveTo(s * 0.7 + dx, s * 0.16 + dx, s * 0.3 + dx, s * 0.2 + dx, dx, dx); x.lineWidth = 4; x.strokeStyle = c; x.stroke(); if (!dx) { x.fillStyle = 'rgba(110,62,6,.5)'; x.fill(); traco(x, [[0, 0], [s * 0.86, 0]], '#ffe08a', 2.5); } } x.restore(); };
    for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) { const a = i * 184 + (j % 2) * 92, b = j * 164 + 20, d = (i + j) % 2 ? 1 : -1; curl(x, a + 3, b + 3, 78, d, '#ffeeb0', 9); curl(x, a, b, 78, d, '#6b3d04', 9); curl(x, a, b, 78, d, '#a8690c', 3); for (let k = 0; k < 6; k++) { const t = 0.05 + k * 0.1, q = d * t * 8.5, s = 78 * (1 - t * 0.92); folha(a + Math.cos(q) * s, b + Math.sin(q) * s, 40 - k * 4, q + d * 0.5); } x.fillStyle = '#6b3d04'; x.beginPath(); x.arc(a, b, 9, 0, 7); x.fill(); x.fillStyle = '#fff0b8'; x.beginPath(); x.arc(a - 2, b - 2, 5, 0, 7); x.fill(); }
    for (let i = 0; i < 2400; i++) { const a = r() * W, b = r() * H; x.fillStyle = i % 2 ? 'rgba(90,50,0,.34)' : 'rgba(255,245,200,.34)'; x.beginPath(); x.arc(a, b, 1.6, 0, 7); x.fill(); }
  },
  // Trama de carbono com faixa vermelha de corrida
  carbono(x) {
    const T = 26; for (let j = 0; j * T < H; j++) for (let i = 0; i * T < W; i++) { const v = ((i + j) % 4) < 2, a = i * T, b = j * T; x.fillStyle = v ? lin(x, [a, b, a + T, b], ['#101114', '#3b3e45', '#15161a']) : lin(x, [a, b, a, b + T], ['#0c0d0f', '#25272c', '#0e0f12']); x.fillRect(a, b, T, T); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(a, b, v ? T : 1.5, v ? 1.5 : T); }
    x.fillStyle = '#d5101c'; x.fillRect(0, 430, W, 74); x.fillStyle = '#f4f4f4'; x.fillRect(0, 516, W, 12); x.fillStyle = '#d5101c'; x.fillRect(0, 540, W, 9); poli(x, [[980, 430], [1240, 430], [1170, 549], [910, 549]], '#f4f4f4'); word(x, '24', 1076, 489, 112, 0, '#d5101c', [], 0); for (let i = 0; i < 5; i++) poli(x, [[1290 + i * 44, 430], [1312 + i * 44, 430], [1268 + i * 44, 504], [1246 + i * 44, 504]], '#f4f4f4');
  },
  // Placa de circuito: trilhas, ilhas e chips, com as trilhas acesas
  circuito(x) {
    fill(x, '#06231d'); smoke(x, 141, ['rgba(0,70,55,.4)', 'rgba(0,10,12,.5)'], 50, 300); const r = rng(141), G = 32, D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]; x.lineJoin = x.lineCap = 'round';
    for (let i = 0; i < 230; i++) { let a = ((r() * W) / G | 0) * G, b = ((r() * H) / G | 0) * G, d = ((r() * 4) | 0) * 2; const P = [[a, b]], c = i % 9 === 0 ? '#ffb02e' : i % 4 ? '#0fbf84' : '#2bf5b0'; for (let k = 0; k < 7; k++) { const n = 1 + ((r() * 5) | 0); a += D[d][0] * n * G; b += D[d][1] * n * G; P.push([a, b]); d = (d + (r() < 0.5 ? 1 : 7)) % 8; } traco(x, P, 'rgba(0,0,0,.5)', 13); traco(x, P, c, i % 4 ? 5 : 7); for (const p of [P[0], P[7]]) { x.fillStyle = '#e8c25a'; x.beginPath(); x.arc(p[0], p[1], 11, 0, 7); x.fill(); x.fillStyle = '#04120f'; x.beginPath(); x.arc(p[0], p[1], 4.6, 0, 7); x.fill(); } }
    for (let i = 0; i < 17; i++) { const n = 4 + ((r() * 6) | 0), a = r() * W, b = r() * H, w = n * 22 + 10, h = 74 + r() * 50; for (let k = 0; k < n; k++) { x.fillStyle = '#9aa3a6'; x.fillRect(a + 10 + k * 22, b - 14, 10, h + 28); } x.fillStyle = '#0c0d10'; x.fillRect(a, b, w, h); x.lineWidth = 3; x.strokeStyle = '#2a2d33'; x.strokeRect(a + 3, b + 3, w - 6, h - 6); x.font = '700 21px monospace'; x.fillStyle = '#8b9298'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('GG' + (10 + i * 7), a + 12, b + h / 2); }
  },
  duna(x) { fill(x, '#c2a77c'); const r = rng(151); for (const [c, n, s] of [['#a1845a', 46, 96], ['#dcc79e', 34, 74], ['#7c6243', 30, 66], ['#5a4732', 17, 42]]) for (let i = 0; i < n; i++) mancha(x, r, r() * W, r() * H, s * (0.6 + r() * 0.8), c); poeira(x, r, 26000, ['rgba(255,240,210,.12)', 'rgba(60,40,20,.13)'], 3); for (let j = 0; j < H; j += 5) { x.fillStyle = 'rgba(50,34,16,.05)'; x.fillRect(0, j, W, 2); } },
  digital(x) {
    const T = 16, r = rng(161), n = (a, b, e) => { const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7 + e * 74.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v); return (h(i, j) * (1 - su) + h(i + 1, j) * su) * (1 - sv) + (h(i, j + 1) * (1 - su) + h(i + 1, j + 1) * su) * sv; }, C = ['#20261a', '#3d472b', '#66703f', '#98946a'];
    for (let j = 0; j * T < H; j++) for (let i = 0; i * T < W; i++) { const v = n(i / 13, j / 6, 1) * 0.6 + n(i / 5, j / 3, 2) * 0.3 + r() * 0.12; x.fillStyle = C[v < 0.36 ? 0 : v < 0.52 ? 1 : v < 0.68 ? 2 : 3]; x.fillRect(i * T, j * T, T, T); } poeira(x, r, 18000, ['rgba(255,255,230,.07)', 'rgba(0,0,0,.12)'], 3);
  },
});
