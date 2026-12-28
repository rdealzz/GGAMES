import * as THREE from 'three';
import { arred } from './formas.js';

// Grafismo das motos: desenho de lado, em metros (z, y). O texto não sai espelhado do outro lado.
export const FOLHA = { z0: -1.15, w: 2.3, h: 1.4 };
const cache = new Map();
function pena(g, lado) {
  const k = {
    g, lado, forma(p, c, r = 0.004) { g.fillStyle = c; g.beginPath(); for (const q of arred(p, r)) g.lineTo(...q); g.closePath(); g.fill(); },
    linha(p, w, c) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.stroke(); },
    junta(p) { k.linha(p, 0.0032, 'rgba(0,0,0,.75)'); }, parafuso(z, y) { g.fillStyle = 'rgba(0,0,0,.8)'; g.beginPath(); g.arc(z, y, 0.0075, 0, 7); g.fill(); g.fillStyle = '#6a6d72'; g.beginPath(); g.arc(z, y, 0.005, 0, 7); g.fill(); },
    texto(t, z, y, tam, c, { peso = 850, inc = -0.18, giro = 0, borda, largo = 'expanded', meio = true } = {}) { g.save(); g.translate(z, y); g.scale(lado > 0 ? -1 : 1, -1); g.rotate(lado > 0 ? giro : -giro); g.transform(1, 0, inc, 1, 0, 0); g.font = `${peso} ${tam * 100}px 'Archivo Variable'`; g.fontStretch = largo; g.scale(0.01, 0.01); g.textAlign = meio ? 'center' : 'left'; g.textBaseline = 'middle'; if (borda) { g.strokeStyle = borda; g.lineWidth = tam * 14; g.lineJoin = 'round'; g.strokeText(t, 0, 0); } g.fillStyle = c; g.fillText(t, 0, 0); g.restore(); },
    // Emblema da casa: duas ondas num círculo
    emblema(z, y, r, c = '#ffffff', f = '#17323a') { g.save(); g.translate(z, y); g.scale(lado > 0 ? -r : r, -r); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.strokeStyle = c; g.lineWidth = 0.13; g.beginPath(); g.arc(0, 0, 0.9, 0, 7); g.stroke(); g.lineWidth = 0.2; g.lineCap = 'round'; for (const h of [-0.24, 0.24]) { g.beginPath(); g.moveTo(-0.55, h + 0.08); g.bezierCurveTo(-0.28, h - 0.36, -0.12, h + 0.36, 0.1, h); g.bezierCurveTo(0.25, h - 0.25, 0.4, h - 0.1, 0.55, h - 0.02); g.stroke(); } g.restore(); },
  };
  return k;
}
const claro = (c) => { const k = new THREE.Color(c); return k.r * 0.3 + k.g * 0.6 + k.b * 0.1; };

// Cada moto: `k` é a pena e `cor` a cor escolhida, para o desenho combinar com ela
const ARTE = {
  arraia(k, cor) {
    const L = claro(cor), [a, b, c] = L > 0.5 ? ['#1f7fd6', '#141f5c', '#e2231a'] : L < 0.05 ? ['#2a2c30', '#1b1c1f', '#3a0d0d'] : ['#ffffff', '#101114', '#ffffff'];
    k.forma([[0.8, 0.73], [0.68, 0.705], [0.55, 0.585], [0.615, 0.565], [0.72, 0.66]], a); k.forma([[0.86, 0.722], [0.44, 0.725], [0.5, 0.64], [0.6, 0.64], [0.665, 0.7], [0.82, 0.705]], b); k.forma([[0.45, 0.722], [0.24, 0.684], [0.19, 0.622], [0.29, 0.635], [0.525, 0.638]], c);
    k.forma([[-0.6, 0.945], [-0.69, 0.965], [-0.69, 0.94], [-0.62, 0.915]], a); k.forma([[-0.655, 0.956], [-0.7, 0.967], [-0.7, 0.94], [-0.66, 0.93]], c);
    k.emblema(0.565, 0.683, 0.031); k.texto('ARRAIA', 0.06, 0.733, 0.034, L > 0.5 ? '#15171a' : '#d8dade');
    k.junta([[0.43, 0.728], [0.36, 0.6], [0.375, 0.47]]); k.junta([[0.74, 0.87], [0.66, 0.775], [0.56, 0.775]]);
    for (const [z, y] of [[0.4, 0.69], [0.4, 0.5], [0.12, 0.655], [0.02, 0.76], [0.2, 0.765], [0.7, 0.79]]) k.parafuso(z, y);
  },
  ferrao(k, cor) {
    const L = claro(cor), cinza = cor === '#3f4246', esc = cinza ? '#17181b' : '#121316', ac = cinza ? '#24262a' : L > 0.6 ? '#e2231a' : cor;
    // Meio preto, barriga na cor com o risco vermelho
    k.forma([[0.62, 0.735], [0.44, 0.79], [0.3, 0.8], [0.1, 0.73], [0.12, 0.66], [0.2, 0.62], [0.25, 0.52], [0.2, 0.48], [0.33, 0.36], [0.42, 0.33], [0.46, 0.46], [0.56, 0.6], [0.66, 0.68]], esc); k.forma([[0.52, 0.765], [0.42, 0.735], [0.3, 0.58], [0.37, 0.58], [0.47, 0.7], [0.6, 0.735]], ac); k.forma([[0.4, 0.725], [0.32, 0.715], [0.24, 0.6], [0.29, 0.6]], cinza ? '#34373c' : '#e9ecee');
    if (!cinza) { k.forma([[0.36, 0.285], [0.12, 0.33], [-0.03, 0.3], [-0.1, 0.262], [0.05, 0.292], [0.34, 0.255]], '#d8231c'); k.forma([[0.37, 0.355], [0.24, 0.42], [0.14, 0.41], [0.1, 0.37], [0.2, 0.375], [0.36, 0.33]], '#e9ecee'); }
    k.texto('FERRÃO', 0.18, 0.225, 0.048, cinza ? '#7d8187' : '#101113', { giro: -0.03 }); k.texto('R4', 0.36, 0.655, 0.075, cinza ? '#8b9097' : '#ffffff', { borda: cinza ? '#17181b' : '#d8231c' });
    k.forma([[-0.45, 0.835], [-0.7, 0.955], [-0.72, 0.93], [-0.55, 0.81]], esc); k.forma([[0.36, 0.86], [0.15, 0.92], [0.0, 0.88], [-0.13, 0.79], [-0.13, 0.74], [0.3, 0.74]], esc); k.emblema(0.12, 0.945, 0.025);
    k.junta([[0.74, 0.88], [0.62, 0.83], [0.5, 0.86]]); for (const [z, y] of [[0.66, 0.7], [0.37, 0.4], [0.02, 0.36], [0.2, 0.7], [-0.02, 0.24]]) k.parafuso(z, y);
  },
  lagosta(k, cor) {
    const L = claro(cor), t = L > 0.55 ? '#c60c14' : '#ffffff', e = L < 0.05 ? '#2a2c30' : '#0d0e10';
    k.forma([[0.62, 0.735], [0.5, 0.735], [0.4, 0.69], [0.34, 0.6], [0.46, 0.66], [0.6, 0.69]], e); k.forma([[0.11, 0.59], [0.055, 0.52], [0.02, 0.42], [0.07, 0.44], [0.13, 0.52]], e); k.forma([[0.41, 0.3], [0.12, 0.215], [0.14, 0.17], [0.4, 0.158]], e);
    k.texto('LAGOSTA', 0.2, 0.365, 0.052, t, { giro: -0.08 }); k.texto('V4', 0.02, 0.665, 0.034, t); k.texto('V4', -0.6, 0.97, 0.03, t); k.emblema(0.13, 0.955, 0.026);
    k.junta([[0.43, 0.6], [0.3, 0.5], [0.1, 0.47]]); k.junta([[0.78, 0.88], [0.66, 0.82], [0.5, 0.84]]); for (const [z, y] of [[0.4, 0.55], [0.39, 0.25], [0.05, 0.27], [0.0, 0.68], [0.3, 0.8], [0.72, 0.77]]) k.parafuso(z, y);
  },
  moreia(k, cor) {
    const L = claro(cor), pr = L < 0.05, a = pr ? '#2b2d31' : L > 0.55 ? '#c61d1a' : '#0f1012', t = pr ? '#6f747a' : '#ffffff';
    k.forma([[0.78, 0.71], [0.6, 0.74], [0.32, 0.715], [0.24, 0.66], [0.24, 0.6], [0.36, 0.66], [0.6, 0.69]], a); k.forma([[0.41, 0.42], [0.3, 0.38], [0.24, 0.3], [0.3, 0.2], [0.33, 0.29], [0.41, 0.34]], a);
    k.texto('MOREIA', 0.46, 0.7, 0.036, t, { giro: 0.03 }); k.texto('M1', -0.52, 0.915, 0.034, t); k.emblema(0.12, 0.93, 0.028, pr ? '#8b9097' : '#fff', '#101114');
    k.junta([[0.44, 0.58], [0.34, 0.5], [0.2, 0.52]]); k.junta([[0.72, 0.87], [0.6, 0.82], [0.47, 0.86]]); for (const [z, y] of [[0.4, 0.5], [0.39, 0.22], [0.2, 0.4], [0.06, 0.74], [0.66, 0.72]]) k.parafuso(z, y);
  },
  costeira(k, cor) {
    const tr = cor === '#1746a8', L = claro(cor), t = L > 0.5 ? '#17181b' : '#ffffff';
    if (tr) { k.forma([[0.58, 0.995], [0.44, 0.98], [0.36, 0.93], [0.5, 0.905], [0.62, 0.93]], '#d8231c'); k.forma([[0.62, 0.925], [0.36, 0.925], [0.3, 0.9], [0.5, 0.885], [0.7, 0.88]], '#ffffff'); k.forma([[0.87, 0.77], [0.7, 0.885], [0.62, 0.9], [0.72, 0.83]], '#3f8ee0'); k.forma([[0.12, 1.04], [0.02, 0.96], [-0.18, 0.84], [-0.02, 0.86], [0.13, 0.95]], '#0f2f78'); k.texto('C13', 0.22, 0.965, 0.085, '#ffffff', { borda: '#d8231c' }); }
    else { k.forma([[0.33, 0.985], [0.2, 0.985], [0.16, 0.945], [0.2, 0.9], [0.3, 0.9], [0.31, 0.93], [0.235, 0.93], [0.225, 0.955], [0.32, 0.96]], L > 0.5 ? '#2a8fd0' : '#d8dade'); k.forma([[0.12, 0.985], [0.03, 0.945], [0.07, 0.9], [0.17, 0.895], [0.13, 0.94]], L > 0.5 ? '#2a8fd0' : '#d8dade'); }
    k.emblema(0.42, 0.95, 0.026); k.texto('COSTEIRA', 0.455, 0.815, 0.021, tr ? '#ffffff' : t, { giro: -0.12 }); for (const [z, y] of [[0.43, 0.66], [0.44, 0.78], [0.6, 0.86], [0.02, 0.9]]) k.parafuso(z, y);
  },
  farinha(k, cor) {
    k.forma([[0.2, 0.935], [0.02, 0.93], [-0.2, 0.915], [-0.2, 0.895], [0.03, 0.88], [0.19, 0.89]], '#f2f3f4'); k.forma([[0.17, 0.87], [0.07, 0.86], [0.09, 0.77], [0.15, 0.77]], '#f2f3f4'); k.forma([[0.17, 0.765], [0.085, 0.755], [0.09, 0.72], [0.165, 0.73]], '#0d0e10');
    k.texto('MF 450', 0.06, 0.965, 0.046, '#ffffff', { giro: -0.14, borda: '#0d0e10' }); k.texto('ONDA', 0.125, 0.825, 0.026, cor, {}); k.emblema(0.135, 1.0, 0.022); k.texto('450', -0.82, 0.955, 0.03, '#ffffff', { giro: 0 });
    for (const [z, y] of [[0.12, 0.66], [0.17, 0.96], [-0.16, 0.915]]) k.parafuso(z, y);
  },
};
export function pintarMoto(id, cor, px = 1400) {
  const key = id + cor + px; if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'), s = px / FOLHA.w, H = Math.round(FOLHA.h * s); c.width = px; c.height = H * 2; const g = c.getContext('2d');
  for (const [i, lado] of [[0, 1], [1, -1]]) { g.save(); g.beginPath(); g.rect(0, i * H, px, H); g.clip(); g.translate(0, i * H + H); g.scale(s, -s); g.translate(-FOLHA.z0, 0); ARTE[id]?.(pena(g, lado), cor); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.premultiplyAlpha = true; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; cache.set(key, t); return t;
}
export function limparMotos() { for (const t of cache.values()) t.dispose(); cache.clear(); }
