import { rng } from '../../shared/util.js';
import { JUNTAS, QUADRO, noDedo } from './malhaMao.js';

// As luvas são cortadas e pintadas aqui, em milímetros, num molde visto de cima: metade costas, metade palma.
// Cada peça do molde tem cor, relevo fino (costura, borda), espuma (altura que engrossa a malha), brilho e grão (0 pano, 0,5 camurça, 1 couro).
const W = QUADRO.w * 1000, H = QUADRO.h * 1000, X0 = QUADRO.x0 * 1000, Z0 = QUADRO.z0 * 1000, KM = 2, TAU = Math.PI * 2;
const tela = (w, h, le) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: !!le }); };
const tinta = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = (s) => Math.max(0, Math.min(255, ((n >> s) & 255) * k)) | 0; return `rgb(${f(16)},${f(8)},${f(0)})`; };

class Molde {
  constructor(K) {
    this.K = K; const w = Math.round(W * K), h = Math.round(H * K); Object.assign(this, { w, h });
    this.cor = tela(w * 2, h); this.fino = tela(w * 2, h, 1); this.mat = tela(W * KM, H * KM, 1); this.mat.canvas.width = Math.round(W * KM) * 2; this.alt = tela(Math.round(W * KM) * 2, Math.round(H * KM), 1);
    this.fino.fillStyle = 'rgb(128,128,128)'; this.fino.fillRect(0, 0, w * 2, h); this.alt.fillStyle = '#000'; this.alt.fillRect(0, 0, 9999, 9999);
    for (const c of this.todos) c.lineJoin = c.lineCap = 'round';
  }
  get todos() { return [this.cor, this.fino, this.mat, this.alt]; }
  /** Trabalha numa face (0 costas, 1 palma): as coordenadas passam a ser milímetros a partir do pulso */
  face(p, f) {
    for (const c of this.todos) { const k = c === this.cor || c === this.fino ? this.K : KM, w = Math.round(W * k); c.save(); c.setTransform(1, 0, 0, 1, p * w, 0); c.beginPath(); c.rect(0, 0, w, 9999); c.clip(); c.transform(k, 0, 0, k, -X0 * k, -Z0 * k); }
    f(this); for (const c of this.todos) c.restore();
  }
  /** `cor`: cor ou canvas com a estampa (do tamanho do molde). `fundo`: escurece a borda. `sobe`: degrau da peça sobre a de baixo */
  peca(P, { cor, rug = 0.8, grao = 0, sobe = 0, alt, fundo = 0.35, gira = 0, dx = 0, dy = 0, tom }) {
    const { cor: c, fino: f, mat: m, alt: a } = this;
    if (sobe) { c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 2.2 * this.K; c.fillStyle = '#000'; c.fill(P); c.restore(); }
    c.save(); c.clip(P); if (typeof cor === 'string') { c.fillStyle = cor; c.fillRect(X0, Z0, W, H); } else { c.save(); if (gira) c.rotate(gira); c.drawImage(cor, X0 + dx, Z0 + dy, W, H); c.restore(); }
    if (tom) { c.fillStyle = tom; c.fillRect(X0, Z0, W, H); }
    if (fundo) for (const [l, k] of [[3.2, 0.3], [1.5, 0.6]]) { c.strokeStyle = `rgba(0,0,0,${fundo * k})`; c.lineWidth = l; c.stroke(P); } c.restore();
    f.save(); f.clip(P); f.fillStyle = `rgb(${Array(3).fill(Math.round(128 + sobe * 90))})`; f.fillRect(X0, Z0, W, H); if (sobe) { f.strokeStyle = 'rgba(128,128,128,.55)'; f.lineWidth = 1.1; f.stroke(P); } f.restore();
    m.fillStyle = `rgb(${Math.round(rug * 255)},${Math.round(grao * 255)},0)`; m.fill(P); if (alt !== undefined) { const v = Math.round(alt * 255); a.fillStyle = `rgb(${v},${v},${v})`; a.fill(P); }
  }
  costura(P, { cor = '#b9b4a8', sulco = 1, larg = 0.6, ponto = [1.9, 0.9] } = {}) {
    const { cor: c, fino: f } = this; if (sulco) { f.strokeStyle = 'rgba(40,40,40,.8)'; f.lineWidth = 1.5; f.stroke(P); c.strokeStyle = 'rgba(0,0,0,.42)'; c.lineWidth = 1.2; c.stroke(P); }
    if (!cor) return; for (const x of [c, f]) { x.save(); x.lineCap = 'butt'; x.setLineDash(ponto); x.lineWidth = larg; x.strokeStyle = x === f ? 'rgb(205,205,205)' : cor; x.stroke(P); x.restore(); }
  }
  /** Vivo: cordão redondo na emenda */
  vivo(P, cor, larg = 1.5) { const { cor: c, fino: f } = this; c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = larg + 1.1; c.stroke(P); for (const [k, t] of [[1, 0.6], [0.72, 0.9], [0.35, 1.18]]) { c.strokeStyle = tinta(cor, t); c.lineWidth = larg * k; c.stroke(P); } for (const [k, v] of [[1.5, 92], [1, 150], [0.75, 184], [0.45, 208]]) { f.strokeStyle = `rgb(${v},${v},${v})`; f.lineWidth = larg * k; f.stroke(P); } }
  /** Furinhos de ventilação dentro de uma peça */
  furos(P, passo = 2.6, r = 0.48, cor = 'rgba(8,8,8,.9)') { for (const x of [this.cor, this.fino]) { x.save(); x.clip(P); x.fillStyle = x === this.fino ? 'rgb(66,66,66)' : cor; x.beginPath(); let l = 0; for (let j = Z0; j < Z0 + H; j += passo * 0.87, l++) for (let i = X0 + (l % 2) * passo * 0.5; i < X0 + W; i += passo) { x.moveTo(i + r, j); x.arc(i, j, r, 0, TAU); } x.fill(); x.restore(); } }
  /** Ranhuras paralelas (borracha, elástico) */
  frisos(P, passo, ang, fundo = 0.6) { for (const x of [this.cor, this.fino]) { x.save(); x.clip(P); x.rotate(ang); x.strokeStyle = x === this.fino ? 'rgb(70,70,70)' : `rgba(0,0,0,${fundo})`; x.lineWidth = passo * 0.36; x.beginPath(); for (let i = -320; i < 320; i += passo) { x.moveTo(i, -320); x.lineTo(i, 320); } x.stroke(); x.restore(); } }
}

// ── Formas do molde ──
const poli = (...p) => { const P = new Path2D(); p.forEach(([x, y], i) => (i ? P.lineTo(x, y) : P.moveTo(x, y))); P.closePath(); return P; };
/** Contorno macio que passa pelos pontos (Catmull-Rom) */
const macio = (p, fecha = true) => { const n = p.length, P = new Path2D(), g = (i) => (fecha ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]); P.moveTo(...p[0]); for (let i = 0; i < (fecha ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); P.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } if (fecha) P.closePath(); return P; };
const linha = (...p) => macio(p, false), oval = (x, y, a, b, g = 0) => { const P = new Path2D(); P.ellipse(x, y, a, b, g, 0, TAU); return P; }, tudo = () => { const P = new Path2D(); P.rect(X0, Z0, W, H); return P; };
const noD = (d, s, l) => noDedo(d, s / 1000, l / 1000).map((v) => v * 1000);
/** Pedaço de dedo: de s0 a s1 (mm desde a base), meia largura l0 e l1, cantos redondos */
const gomo = (d, s0, s1, l0, l1 = l0, r = 2.5) => {
  r = Math.min(r, l0, l1, (s1 - s0) / 2); const q = [], L = (s) => l0 + ((l1 - l0) * (s - s0)) / (s1 - s0), canto = (s, lado, t0) => { for (let i = 0; i <= 4; i++) { const t = t0 + (i / 4) * (Math.PI / 2); q.push(noD(d, s + Math.cos(t) * r, lado * (L(s) - r) + Math.sin(t) * r)); } }, reta = (a, b, lado) => { for (let i = 1; i < 6; i++) { const s = a + ((b - a) * i) / 6; q.push(noD(d, s, lado * L(s))); } };
  canto(s0 + r, -1, Math.PI); reta(s0 + r, s1 - r, -1); canto(s1 - r, -1, Math.PI * 1.5); canto(s1 - r, 1, 0); reta(s1 - r, s0 + r, 1); canto(s0 + r, 1, Math.PI / 2); return poli(...q);
};
const eixo = (d, s0, s1, l) => { const p = []; for (let i = 0; i <= 14; i++) p.push(noD(d, s0 + ((s1 - s0) * i) / 14, l)); return linha(...p); }, atraves = (d, s, l) => linha(...[-l, -l / 2, 0, l / 2, l].map((x) => noD(d, s + (Math.abs(x) / l) ** 2 * 1.2, x)));
const J = JUNTAS.map((c) => c.map((x) => x * 1000)), DEDOS = [0, 1, 2, 3, 4], BASE = [0, 1, 2, 3].map((d) => noD(d, 0, 0)), LARG = [8.6, 8.8, 8.3, 7.4, 9.6];

// ── Estampas: desenhadas em milímetros no molde inteiro ──
const flui = (x, r, n, cores, a, b, f) => { for (let i = 0; i < n; i++) { x.fillStyle = cores[(r() * cores.length) | 0]; f(X0 + r() * W, Z0 + r() * H, a + r() * (b - a)); } };
const limpa = (x, cor) => { x.fillStyle = cor; x.fillRect(X0, Z0, W, H); };
const grad = (x, a, b, c) => { const g = x.createLinearGradient(...a, ...b); c.forEach((k, i) => g.addColorStop(Array.isArray(k) ? k[0] : i / (c.length - 1), Array.isArray(k) ? k[1] : k)); return g; };
const ESTAMPA = {
  setas(x, r, c) { // impressões sobrepostas, fora de registro
    limpa(x, c[0]); const seta = (a, b, s, g, cor, l) => { x.save(); x.translate(a, b); x.rotate(g); x.scale(s, s); x.beginPath(); for (const [u, v] of [[-10, 4], [0, -6], [10, 4], [10, 10], [0, 0], [-10, 10]]) x.lineTo(u, v); x.closePath(); if (l) { x.strokeStyle = cor; x.lineWidth = l / s; x.stroke(); } else { x.fillStyle = cor; x.fill(); } x.restore(); };
    for (let i = 0; i < 34; i++) { const a = X0 + r() * W, b = Z0 + r() * H, g = [0, Math.PI, 0.8, -0.8][(r() * 4) | 0]; x.fillStyle = c[1 + ((r() * 3) | 0)]; x.save(); x.translate(a, b); x.rotate(g + 0.6); x.fillRect(-22, -5 - r() * 5, 44, 8 + r() * 12); x.restore(); }
    for (let i = 0; i < 70; i++) { const a = X0 + r() * W, b = Z0 + r() * H, s = 0.7 + r() * 1.7, g = r() < 0.6 ? 0 : Math.PI, k = c[1 + ((r() * (c.length - 1)) | 0)]; seta(a + 1.2, b + 1.2, s, g, 'rgba(0,0,0,.55)'); seta(a, b, s, g, k); if (r() < 0.6) seta(a - 1.6, b - 1.2, s, g, c[4], 0.5); for (let q = 1; q < 3 && r() < 0.6; q++) seta(a, b + q * 9 * s * (g ? -1 : 1), s, g, k); }
    x.fillStyle = c[4]; for (let i = 0; i < 9; i++) { const a = X0 + r() * W, b = Z0 + r() * H; for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) { x.beginPath(); x.arc(a + u * 1.9, b + v * 1.9, 0.75 * (1 - (u + v) / 16), 0, TAU); x.fill(); } }
  },
  obra(x, r, c) { limpa(x, c[0]); x.save(); x.rotate(-0.72); x.fillStyle = c[1]; for (let i = -400; i < 400; i += 27) x.fillRect(i, -400, 13.5, 800); x.restore(); for (let i = 0; i < 420; i++) { x.fillStyle = i % 3 ? 'rgba(40,34,26,.20)' : 'rgba(235,225,200,.20)'; x.beginPath(); x.ellipse(X0 + r() * W, Z0 + r() * H, r() * 2.4, r() * 0.7, r() * 3, 0, TAU); x.fill(); } },
  liso(x, r, c) { limpa(x, c[0]); for (let i = 0; i < 90; i++) { const a = X0 + r() * W, b = Z0 + r() * H, R = 8 + r() * 26, g = x.createRadialGradient(a, b, 0, a, b, R); g.addColorStop(0, i % 2 ? c[1] : c[2]); g.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = 0.22; x.fillStyle = g; x.fillRect(a - R, b - R, R * 2, R * 2); } x.globalAlpha = 1; },
  spray(x, r, c) { // assinaturas de muro uma por cima da outra
    limpa(x, c[0]); x.lineCap = x.lineJoin = 'round'; const traco = (a, b, s, g, cor, l) => { x.save(); x.translate(a, b); x.rotate(g); x.scale(s, s); x.strokeStyle = cor; x.lineWidth = l; x.beginPath(); let u = -22, v = 4; x.moveTo(u, v); for (let k = 0; k < 7; k++) { const nu = u + 4 + r() * 5, nv = (k % 2 ? 6 : -7) + (r() - 0.5) * 7; x.bezierCurveTo(u + 5 + r() * 5, v - 8 + r() * 5, nu - 7 - r() * 5, nv + r() * 7, nu, nv); u = nu; v = nv; } x.lineTo(u + 9, v - 5); x.lineTo(u + 4, v - 6); x.moveTo(u + 9, v - 5); x.lineTo(u + 7, v); x.stroke(); x.restore(); };
    for (let i = 0; i < 46; i++) { const a = X0 + r() * W, b = Z0 + r() * H, s = 0.7 + r() * 0.95, g = (r() - 0.5) * 1.1; const q = i % 5 === 3 ? c[2] : i % 7 === 5 ? c[3] : c[1]; traco(a, b, s, g, q, 1.7 + r() * 1.5); if (r() < 0.35) for (let k = 0; k < 3; k++) { x.strokeStyle = q; x.lineWidth = 0.7; const u = a + (r() - 0.5) * 20; x.beginPath(); x.moveTo(u, b); x.lineTo(u, b + 5 + r() * 12); x.stroke(); } }
    for (let i = 0; i < 26; i++) { const a = X0 + r() * W, b = Z0 + r() * H; x.fillStyle = c[1 + ((r() * 3) | 0)]; for (let k = 0; k < 26; k++) { const t = r() * TAU, d = r() * r() * 9; x.beginPath(); x.arc(a + Math.cos(t) * d, b + Math.sin(t) * d, 0.15 + r() * 0.5, 0, TAU); x.fill(); } }
  },
  poli(x, r, c) { // camuflagem de triângulos
    const n = 15, m = 20, P = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) P.push([X0 + (i / n) * W * 1.06 - 5 + (r() - 0.5) * 11, Z0 + (j / m) * H * 1.06 - 5 + (r() - 0.5) * 11]); const S = Array.from({ length: 9 }, () => [X0 + r() * W, Z0 + r() * H, (r() * c.length) | 0]), t = (a, b, d) => { const u = (a[0] + b[0] + d[0]) / 3, v = (a[1] + b[1] + d[1]) / 3; let best = 1e9, k = 0; for (const s of S) { const q = Math.hypot(u - s[0], (v - s[1]) * 0.8) * (0.7 + r() * 0.6); if (q < best) { best = q; k = s[2]; } } if (r() < 0.18) k = (r() * c.length) | 0; x.fillStyle = x.strokeStyle = tinta(c[k], 0.82 + r() * 0.36); x.lineWidth = 0.25; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.lineTo(...d); x.closePath(); x.fill(); x.stroke(); };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = P[j * (n + 1) + i], b = P[j * (n + 1) + i + 1], d = P[(j + 1) * (n + 1) + i], e = P[(j + 1) * (n + 1) + i + 1]; if (r() < 0.5) { t(a, b, d); t(b, e, d); } else { t(a, b, e); t(a, e, d); } }
  },
  ceu(x, r, c) { x.fillStyle = grad(x, [0, Z0], [0, Z0 + H], [c[0], c[1], c[2]]); x.fillRect(X0, Z0, W, H); for (let i = 0; i < 30; i++) { const a = X0 + r() * W, b = Z0 + r() * H, s = 7 + r() * 15; for (let k = 0; k < 26; k++) { const t = r() * TAU, d = Math.sqrt(r()), u = a + Math.cos(t) * d * s * 1.5, v = b + Math.sin(t) * d * s * 0.42 - (1 - d) * s * 0.3, R = s * (0.18 + r() * 0.3), g = x.createRadialGradient(u - R * 0.3, v - R * 0.4, 0, u, v, R); g.addColorStop(0, 'rgba(255,253,248,.95)'); g.addColorStop(0.65, k % 3 ? 'rgba(238,238,244,.7)' : 'rgba(196,206,226,.6)'); g.addColorStop(1, 'rgba(210,218,234,0)'); x.fillStyle = g; x.fillRect(u - R, v - R, R * 2, R * 2); } } },
  onca(x, r, c) { limpa(x, c[0]); for (let i = 0; i < 70; i++) { x.globalAlpha = 0.25; x.fillStyle = c[1]; x.beginPath(); x.ellipse(X0 + r() * W, Z0 + r() * H, 8 + r() * 16, 5 + r() * 9, r() * 3, 0, TAU); x.fill(); } x.globalAlpha = 1; const P = []; for (let i = 0; i < 2600 && P.length < 420; i++) { const a = X0 + r() * W, b = Z0 + r() * H; if (P.every((q) => Math.hypot(q[0] - a, q[1] - b) > 9.6)) P.push([a, b]); } for (const [a, b] of P) { const s = 3.1 + r() * 1.5, g = r() * 3, n = 3 + ((r() * 3) | 0), t0 = r() * TAU; x.save(); x.translate(a, b); x.rotate(g); x.scale(1.2, 0.95); x.fillStyle = c[1]; x.beginPath(); x.arc(0, 0, s, 0, TAU); x.fill(); x.strokeStyle = c[2]; for (let k = 0; k < n; k++) { const u = t0 + (k / n) * TAU, l = (TAU / n) * (0.5 + r() * 0.22); x.lineWidth = 1.7 + r() * 1.1; x.beginPath(); for (let q = 0; q <= 5; q++) { const w = u + (l * q) / 5, R = s + (r() - 0.5) * 0.9; x.lineTo(Math.cos(w) * R, Math.sin(w) * R); } x.stroke(); } if (r() < 0.4) { x.fillStyle = c[2]; x.beginPath(); x.arc((r() - 0.5) * 2, (r() - 0.5) * 2, 0.8, 0, TAU); x.fill(); } x.restore(); } },
  chamas(x, r, c) { // línguas de fogo do punho para os dedos
    limpa(x, c[0]); const lingua = (a, b, h, l, cor) => { x.fillStyle = cor; x.beginPath(); x.moveTo(a - l, b); let y = b, u = a - l; const n = 4, P = [], s = r() < 0.5 ? -1 : 1; for (let k = 1; k <= n; k++) { const t = k / n; P.push([a + s * Math.sin(t * 4.6 + 0.4) * l * 0.75 * t, b - h * t, l * (1 - t) ** 0.8]); } for (const [px, py, w] of P) { x.bezierCurveTo(u, y - h * 0.12, px - w * 1.25, py + h * 0.13, px - w, py); u = px - w; y = py; } for (const [px, py, w] of P.reverse()) { x.quadraticCurveTo(px + w * 1.3 + 0.5, py - h * 0.05, px + w, py + h * 0.06); } x.quadraticCurveTo(a + l * 1.1, b - h * 0.1, a + l, b); x.closePath(); x.fill(); };
    [[c[1], 1, 6], [c[2], 0.76, 4.5], [c[3], 0.5, 3], [c[4], 0.28, 1.7]].forEach(([cor, k, l], q) => { const s = rng(77); for (let i = 0; i < 46; i++) { const a = X0 + ((i + s() * 0.7) / 46) * W, b = Z0 + H + 6 - s() * 30, h = 120 + s() * 130; r = rng(500 + i); lingua(a, b, h * k, (l + s() * 3) * (1 - q * 0.05), cor); } for (let i = 0; i < 34; i++) { const a = X0 + s() * W, b = Z0 + 70 + s() * 160, h = 34 + s() * 46; r = rng(900 + i); lingua(a, b, h * k, (l * 0.62 + s()), cor); } });
  },
  escamas(x, r, c) { const s = 6.2; for (let j = 0, y = Z0 + H + s; y > Z0 - s; y -= s * 0.62, j++) for (let a = X0 - s; a < X0 + W + s; a += s) { const u = a + (j % 2) * s * 0.5, t = (y - Z0) / H + (r() - 0.5) * 0.16, k = Math.max(0, Math.min(c.length - 1.001, t * (c.length - 1))), i = k | 0, g = x.createRadialGradient(u, y - s * 0.15, 0.2, u, y, s * 0.62); g.addColorStop(0, tinta(r() < k - i ? c[i + 1] : c[i], 1.25)); g.addColorStop(0.75, tinta(r() < k - i ? c[i + 1] : c[i], 0.8)); g.addColorStop(1, '#07080c'); x.fillStyle = g; x.beginPath(); x.moveTo(u - s * 0.52, y); x.quadraticCurveTo(u - s * 0.5, y - s * 0.62, u, y - s * 0.82); x.quadraticCurveTo(u + s * 0.5, y - s * 0.62, u + s * 0.52, y); x.quadraticCurveTo(u, y + s * 0.3, u - s * 0.52, y); x.fill(); } },
  pitaya(x, r, c) { x.fillStyle = c[0]; x.fillRect(X0, Z0, W, H); const S = Array.from({ length: 13 }, () => [X0 + r() * W, Z0 + r() * H, 16 + r() * 20]); for (const [e, cor] of [[3.4, c[3]], [1.6, c[1]], [0, c[2]]]) for (const [a, b, s] of S) { x.fillStyle = cor; x.beginPath(); for (let k = 0; k <= 40; k++) { const t = (k / 40) * TAU, R = s * (1 + 0.16 * Math.sin(t * 3 + a) + 0.08 * Math.sin(t * 5 + b)) + e; x.lineTo(a + Math.cos(t) * R, b + Math.sin(t) * R * 0.86); } x.fill(); } x.fillStyle = '#121014'; for (const [a, b, s] of S) for (let k = 0; k < s * 7; k++) { const t = r() * TAU, d = Math.sqrt(r()) * s * 0.9; x.beginPath(); x.ellipse(a + Math.cos(t) * d, b + Math.sin(t) * d * 0.86, 0.75, 0.5, r() * 3, 0, TAU); x.fill(); } },
  pista(x, r, c) { limpa(x, c[0]); x.fillStyle = c[1]; x.fillRect(-15, Z0, 9, H); x.fillRect(5, Z0, 9, H); x.fillStyle = c[2]; x.fillRect(-4, Z0, 7, H); x.save(); x.rotate(-0.5); x.fillStyle = c[1]; for (const [a, l] of [[-88, 10], [-73, 4], [58, 10], [74, 4]]) x.fillRect(a, Z0 * 2, l, H * 3); x.restore(); },
  crista(x, r, c) { // ondas encrespadas
    limpa(x, c[0]); for (let j = 0; j < 9; j++) { const y = Z0 + 14 + j * 34, f = r() * 40; for (const [e, cor] of [[0, c[1]], [2.4, c[2]], [5.2, c[0]], [6.6, c[1]]]) { x.fillStyle = cor; x.beginPath(); x.moveTo(X0 - 40, y + 30); for (let k = -1; k < 6; k++) { const a = X0 + k * 44 + f - 20, b = y + e; x.lineTo(a, b + 12); x.bezierCurveTo(a + 12, b + 10, a + 18, b - 13, a + 36, b - 12 + e * 0.5); x.bezierCurveTo(a + 46, b - 11 + e * 0.4, a + 47, b - 1, a + 40, b); x.bezierCurveTo(a + 43, b - 5, a + 37, b - 8, a + 32, b - 3); x.bezierCurveTo(a + 28, b + 5, a + 36, b + 11, a + 44, b + 12); } x.lineTo(X0 + W + 60, y + 21); x.lineTo(X0 - 40, y + 21); x.fill(); } } for (let i = 0; i < 260; i++) { x.fillStyle = r() < 0.6 ? c[0] : c[3]; x.beginPath(); x.arc(X0 + r() * W, Z0 + r() * H, 0.3 + r() * 0.8, 0, TAU); x.fill(); }
  },
  xadrez(x, r, c) { limpa(x, c[0]); x.fillStyle = c[1]; const s = 9; x.save(); x.rotate(0.12); for (let j = -40; j < 30; j++) for (let i = -30; i < 30; i++) if ((i + j) & 1) x.fillRect(i * s, j * s, s + 0.05, s + 0.05); x.restore(); },
  camufla(x, r, c) { limpa(x, c[0]); for (const cor of c.slice(1)) for (let i = 0; i < 34; i++) { const a = X0 + r() * W, b = Z0 + r() * H, s = 6 + r() * 12; x.fillStyle = cor; x.beginPath(); for (let k = 0; k < 14; k++) { const t = (k / 14) * TAU, R = s * (0.55 + r() * 0.75); x.lineTo(a + Math.cos(t) * R * 1.5, b + Math.sin(t) * R * 0.8); } x.fill(); } },
  topo(x, r, c) { limpa(x, c[0]); const F = Array.from({ length: 7 }, () => [r() * 6, 0.02 + r() * 0.045, 0.02 + r() * 0.045]), h = (a, b) => F.reduce((s, [p, u, v]) => s + Math.sin(a * u + p) * Math.cos(b * v + p * 2), 0) / 2.4; for (let j = 0; j < H; j += 0.45) for (let i = 0; i < W; i += 0.45) { const a = X0 + i, b = Z0 + j, v = h(a, b) * 5.2, f = v - Math.floor(v), g = Math.hypot(h(a + 0.5, b) - h(a, b), h(a, b + 0.5) - h(a, b)) * 5.2 * 2; if (Math.min(f, 1 - f) < g * 0.38) { x.fillStyle = Math.floor(v + 0.5) % 4 ? c[1] : c[2]; x.fillRect(a, b, 0.5, 0.5); } } },
};
const feitas = {};
/** Estampa inteira num canvas com `K` pontos por milímetro */
export function estampa(id, K = 5) { return (feitas[id + K] ??= (() => { const [nome, ...c] = LUVAS[id].arte, x = tela(Math.round(W * K), Math.round(H * K)); x.setTransform(K, 0, 0, K, -X0 * K, -Z0 * K); ESTAMPA[nome](x, rng(id.length * 977 + id.charCodeAt(0) * 13), c); return x.canvas; })()); }

// ── Modelos: como cada tipo de luva é cortado e costurado ──
const palmaBase = (m, cor, o = {}) => m.peca(tudo(), { cor, rug: 0.92, grao: 0.5, fundo: 0, ...o });
const MODELOS = {
  // Ataduras de pano: dedos de fora, tiras cruzadas na mão e no pulso
  faixas: {
    corte: { punho: 0.074, dedos: [0.0145, 0.016, 0.0155, 0.0125, 0.046], fino: 0.0009, alto: 0.0024, liso: 5, barra: 0.0004, vies: (d, a) => 0.0018 * Math.sin(a * 1.5 + d) },
    pinta(m, A, L) {
      const r = rng(33), T = L.trama; const tira = (x, y, g, larg, comp, i) => { const c = Math.cos(g), s = Math.sin(g), p = (u, v) => [x + u * c - v * s, y + u * s + v * c], n = 9, a = [], b = []; for (let k = 0; k <= n; k++) { const u = -comp / 2 + (comp * k) / n; a.push(p(u, -larg / 2 + Math.sin(k * 1.7 + i) * 0.35)); b.push(p(u, larg / 2 + Math.sin(k * 1.3 + i * 2) * 0.35)); }
        const P = new Path2D(); P.addPath(poli(...a, ...b.reverse())); m.peca(P, { cor: A, rug: 0.95, grao: T, sobe: 0.55, fundo: 0.25, alt: 0.25 + (i % 3) * 0.3, gira: g * 0.6, dx: ((i * 37) % 40) - 20, dy: ((i * 23) % 40) - 20, tom: i % 2 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.03)' });
        for (const v of [-1, 1]) { const l = linha(...Array.from({ length: 7 }, (_, k) => p(-comp / 2 + (comp * k) / 6, v * (larg / 2 - 1.5)))); m.costura(l, { cor: L.fio, sulco: 0, larg: 0.42, ponto: [1.1, 0.7] }); }
        for (let k = 0; k < 5; k++) { const u = (r() - 0.5) * comp * 0.8, q = linha(p(u, -larg * 0.3), p(u + 3 + r() * 5, larg * 0.02), p(u + r() * 4, larg * 0.34)); m.fino.strokeStyle = 'rgba(86,86,86,.45)'; m.fino.lineWidth = 0.9; m.fino.stroke(q); m.cor.strokeStyle = 'rgba(0,0,0,.14)'; m.cor.lineWidth = 0.8; m.cor.stroke(q); } }; // rugas do pano esticado
      for (const f of [0, 1]) m.face(f, () => { const e = f ? -1 : 1; m.peca(tudo(), { cor: A, rug: 0.95, grao: T, fundo: 0, alt: 0.2 });
        let i = f * 3; for (const y of [70, 55, 41, 27]) tira(0, y, e * ((i % 2 ? 0.16 : -0.11) + (r() - 0.5) * 0.06), 21, 190, i++);
        tira(-14, -28, e * 0.95, 21, 210, i++); tira(6, -34, e * -0.75, 21, 210, i++); if (f) { tira(4, -52, -0.12, 23, 210, i++); tira(2, -71, 0.1, 22, 210, i++); tira(2, -90, -0.05, 22, 210, i++); } else { tira(2, -48, 0.42, 21, 200, i++); tira(2, -66, -0.16, 22, 210, i++); tira(2, -88, 0.08, 23, 210, i++); }
        const a = noD(4, 4, 0), b = noD(4, 28, 0), g = Math.atan2(b[1] - a[1], b[0] - a[0]); for (const [s, d] of [[8, 0.16], [22, -0.13], [36, 0.1]]) { const q = noD(4, s, 0); tira(q[0], q[1], g + Math.PI / 2 + d, 17, 54, i++); } });
    },
  },
  // Luva grossa de operador: almofadas, pontas de outro material e tira de velcro
  especialista: {
    corte: { punho: 0.064, fino: 0.0012, alto: 0.0027, liso: 12, barra: 0.0009 },
    pinta(m, A, L) {
      const [C1, C2, C3, V] = L.cores; // tecido liso, camurça da palma, pontas dos dedos, vivo
      m.face(0, () => {
        m.peca(tudo(), { cor: C1, rug: 0.88, grao: 0.12, fundo: 0 });
        for (const d of DEDOS) { const e = J[d][3] + 6, l = LARG[d]; m.peca(gomo(d, -4, e, l, l * 0.94, 1), { cor: A, rug: 0.82, grao: 0.1, alt: 0.12 }); m.peca(gomo(d, J[d][2] + J[d][3] * 0.12, e + 8, 19, 19, 1), { cor: C3, rug: 0.7, grao: 0.75, sobe: 0.35, alt: 0.05 }); m.costura(atraves(d, J[d][2] + J[d][3] * 0.12 + 1.6, 16), { cor: V });
          if (d < 4) { m.peca(gomo(d, J[d][1] - 9, J[d][1] + 9, l * 0.74, l * 0.68, 4), { cor: A, rug: 0.72, grao: 0.3, sobe: 0.5, alt: 0.62, tom: 'rgba(0,0,0,.12)' }); m.vivo(gomo(d, J[d][1] - 9, J[d][1] + 9, l * 0.74, l * 0.68, 4), V, 1); } else m.peca(gomo(4, J[4][1] - 8, J[4][1] + 8, 7.4, 6.8, 4), { cor: C1, rug: 0.7, grao: 0.3, sobe: 0.5, alt: 0.5 }); for (const s of [-1, 1]) m.costura(eixo(d, 2, J[d][2] + 2, s * l * 0.98), { cor: V, larg: 0.45 }); }
        const costas = macio([[-47, -92], [-20, -103], [4, -101], [30, -92], [42, -80], [45, -50], [38, -14], [30, 10], [0, 16], [-28, 8], [-38, -26], [-46, -60]]); m.peca(costas, { cor: A, rug: 0.82, grao: 0.1, sobe: 0.25, alt: 0.18 });
        const no = macio([[-53, -96], [-42, -109], [-28, -107], [-12, -113], [2, -106], [14, -108], [26, -100], [38, -98], [44, -86], [40, -74], [16, -80], [-10, -84], [-34, -80], [-50, -82]]); m.peca(no, { cor: A, rug: 0.62, grao: 0.55, sobe: 0.6, alt: 1, tom: 'rgba(0,0,0,.16)' }); m.vivo(no, V, 1.6); for (const [a, b] of [[0, 1], [1, 2], [2, 3]]) { const u = [(BASE[a][0] + BASE[b][0]) / 2, (BASE[a][1] + BASE[b][1]) / 2]; m.costura(linha([u[0], u[1] - 10], [u[0] + 0.5, u[1]], [u[0] + 1, u[1] + 14]), { cor: null }); }
        for (const [a, b, c, d] of [[-24, -70, -17, 2], [2, -72, 2, 6], [25, -66, 17, 2]]) m.costura(linha([a, b], [(a + c) / 2 + 1.5, (b + d) / 2], [c, d]), { cor: V });
        punhoVelcro(m, 0, C1, C2, V, L.simbolo);
      });
      m.face(1, () => {
        palmaBase(m, C1, { grao: 0.2 }); const pad = (P, alt = 0.5, tom) => { m.peca(P, { cor: C2, rug: 0.86, grao: 0.55, sobe: 0.5, alt, tom }); m.costura(P, { cor: V, sulco: 0, larg: 0.42 }); };
        for (const d of DEDOS) { const l = LARG[d] * 0.92, c = J[d]; for (const [a, b] of [[3, c[1] - 1.5], [c[1] + 1.5, c[2] - 1.5]]) pad(gomo(d, a, b, l, l * 0.95, 3), 0.28); m.peca(gomo(d, c[2] + 1.5, c[3] + 14, 19, 19, 2), { cor: C3, rug: 0.7, grao: 0.75, sobe: 0.35, alt: 0.1 }); }
        pad(macio([[-49, -84], [-46, -99], [-28, -103], [0, -104], [26, -98], [42, -88], [45, -74], [28, -70], [0, -72], [-26, -70], [-42, -70]]), 0.55); pad(macio([[-24, -60], [-8, -48], [-7, -26], [-12, -6], [-24, 4], [-36, -8], [-42, -30], [-36, -50]]), 0.62); pad(macio([[43, -62], [46, -36], [38, -10], [24, 6], [11, 4], [8, -14], [13, -40], [24, -60]]), 0.62);
        punhoVelcro(m, 1, C1, C2, V);
      });
    },
  },
  // Luva leve de competição: estampa corrida, tela nas laterais, borracha na palma
  esportiva: {
    corte: { punho: 0.056, fino: 0.0009, alto: 0.0021, liso: 8, barra: 0.0005 },
    pinta(m, A, L) {
      const [C1, C2, C3, V] = L.cores;
      m.face(0, () => {
        m.peca(tudo(), { cor: A, rug: 0.78, grao: 0.06, fundo: 0, alt: 0.05 });
        for (const d of DEDOS) { const l = LARG[d], e = J[d][3]; for (const s of [-1, 1]) { const P = poli(...[...Array(10)].map((_, i) => noD(d, 3 + (i / 9) * (e - 4), s * l * 1.02)), ...[...Array(10)].map((_, i) => noD(d, e + 8 - (i / 9) * (e + 5), s * l * 2.6))); m.peca(P, { cor: C1, rug: 0.92, grao: 0, fundo: 0.4 }); m.furos(P, 1.7, 0.42); m.costura(eixo(d, 1, e + 4, s * l * 1.02), { cor: V, larg: 0.45 }); }
          for (const k of [0, 5, 10]) if (d < 4) { const P = gomo(d, J[d][1] - 8 + k, J[d][1] - 4.6 + k, l * 0.62, l * 0.62, 1.6); m.peca(P, { cor: C3, rug: 0.42, grao: 0.9, sobe: 0.7, alt: 0.5 }); } }
        const dorso = macio([[-36, -84], [-14, -92], [10, -90], [31, -80], [27, -40], [20, -18], [0, -10], [-20, -18], [-31, -44]]); m.costura(dorso, { cor: V }); for (let k = 0; k < 4; k++) { const y = -78 + k * 13, l = 24 - k * 3; const P = macio([[-l, y + 2], [-l * 0.4, y - 2.6], [0, y - 3.4], [l * 0.45, y - 2], [l, y + 3], [l * 0.96, y + 6.4], [l * 0.4, y + 2], [0, y + 0.8], [-l * 0.42, y + 1.6], [-l * 0.96, y + 5.4]]); m.peca(P, { cor: C3, rug: 0.4, grao: 0.95, sobe: 0.75, alt: 0.72 }); }
        punhoTira(m, 0, C1, C3, V, L.simbolo);
      });
      m.face(1, () => {
        palmaBase(m, C2, { alt: 0.1 }); for (const d of DEDOS) { const l = LARG[d]; m.peca(gomo(d, 2, J[d][3] + 12, 19, 19, 1), { cor: C2, rug: 0.9, grao: 0.5, fundo: 0.2 }); m.frisos(gomo(d, J[d][2] + 5, J[d][3] - 2, l * 0.62, l * 0.6, 4), 2.4, d === 4 ? 0.8 : 1.57 + (d - 1.5) * 0.12, 0.35); for (const k of [1, 2]) m.costura(atraves(d, J[d][k], 13), { cor: null }); }
        const P = macio([[-46, -92], [-18, -101], [14, -99], [42, -86], [44, -50], [36, -12], [18, -2], [6, -30], [-10, -8], [-26, 0], [-37, -30]]); m.costura(P, { cor: V }); const c = m.cor, f = m.fino; for (const x of [c, f]) { x.save(); x.clip(P); } for (let j = 0; j < 22; j++) for (let i = 0; i < 26; i++) { const a = -50 + i * 4.1 + (j % 2) * 2, b = -103 + j * 5; for (const [x, k, q] of [[c, 1.15, C3], [f, 1.25, 'rgb(170,170,170)'], [f, 0.8, 'rgb(200,200,200)']]) { x.fillStyle = q; x.beginPath(); for (let t = 0; t < 6; t++) x.lineTo(a + Math.cos(t * 1.047) * k, b + Math.sin(t * 1.047) * k); x.fill(); } } c.restore(); f.restore();
        punhoTira(m, 1, C1, C3, V);
      });
    },
  },
  // Luva de motorista: couro fino, furos, nós dos dedos de fora e botão no pulso
  motorista: {
    corte: { punho: 0.044, fino: 0.001, alto: 0.0016, liso: 7, barra: 0.0008, furos: true },
    pinta(m, A, L) {
      const [C1, C2, , V] = L.cores;
      m.face(0, () => {
        m.peca(tudo(), { cor: L.arteToda ? A : C1, rug: 0.46, grao: 1, fundo: 0, alt: 0.1 });
        for (const d of DEDOS) { const l = LARG[d], P = gomo(d, J[d][1] - (d === 4 ? 6 : 4), J[d][3] - 14, l * 0.56, l * 0.5, 3); m.peca(P, { cor: L.arteToda ? A : C1, rug: 0.44, grao: 1, sobe: 0.12, alt: 0.2 }); m.furos(P, 2.7, 0.52); m.costura(P, { cor: V, larg: 0.42 }); for (const s of [-1, 1]) m.costura(eixo(d, 4, J[d][3] + 6, s * l * 1.05), { cor: V, larg: 0.55, ponto: [2.3, 1.1] }); }
        const costas = macio([[-40, -74], [-14, -80], [12, -79], [35, -70], [37, -40], [30, -20], [-26, -18], [-37, -44]]); m.peca(costas, { cor: A, rug: 0.42, grao: 0.95, sobe: 0.3, alt: 0.35 }); m.costura(costas, { cor: V });
        for (const [x, z, a, b] of FUROS) m.vivo(oval(x, z, a + 1.6, b + 1.6), C2, 1.7); m.vivo(oval(...ABERTURA.slice(0, 2), ABERTURA[2] + 1.7, ABERTURA[3] + 1.7), C2, 2);
        const aba = macio([[-52, 14], [-20, 12], [14, 13], [21, 21], [14, 30], [-20, 31], [-52, 32]]); m.peca(aba, { cor: C2, rug: 0.5, grao: 1, sobe: 0.7, alt: 0.8 }); m.costura(macio([[-50, 16.4], [-20, 14.4], [13, 15.4], [18.4, 21], [13, 27.8], [-20, 28.8], [-50, 29.6]]), { cor: V, sulco: 0 }); botao(m, 11, 21.4, L.metal || '#c9ccd2');
        m.vivo(linha([-60, 42.2], [0, 42.2], [60, 42.2]), C2, 2);
      });
      m.face(1, () => {
        palmaBase(m, L.palma || C1, { rug: 0.52, grao: 0.95, alt: 0.05 }); for (const d of DEDOS) { m.peca(gomo(d, 2, J[d][3] + 12, 19, 19, 1), { cor: L.palma || C1, rug: 0.52, grao: 0.95, fundo: 0.2 }); for (const k of [1, 2]) m.costura(atraves(d, J[d][k], 11), { cor: null }); m.furos(gomo(d, 5, J[d][1] - 3, 5, 5, 2), 2.7, 0.5); }
        const P = macio([[-41, -88], [-14, -97], [14, -95], [40, -80], [41, -44], [32, -14], [16, -6], [4, -34], [-14, -54], [-34, -66]]); m.peca(P, { cor: L.palma || C1, rug: 0.52, grao: 0.95, sobe: 0.25, alt: 0.25 }); m.furos(P, 3.1, 0.55); m.costura(P, { cor: V }); const Q = macio([[-24, -52], [-10, -38], [-7, -16], [-16, -2], [-30, -4], [-40, -24], [-36, -44]]); m.peca(Q, { cor: C2, rug: 0.55, grao: 0.95, sobe: 0.35, alt: 0.45 }); m.costura(Q, { cor: V }); m.vivo(linha([-60, 42.2], [0, 42.2], [60, 42.2]), C2, 2);
      });
    },
  },
  // Meia-luva tática: dedos de fora, protetor nos nós e reforço na palma
  tatica: {
    corte: { punho: 0.06, dedos: [0.031, 0.036, 0.0325, 0.025, 0.054], fino: 0.0011, alto: 0.003, liso: 9, barra: 0.0009 },
    pinta(m, A, L) {
      const [C1, C2, C3, V] = L.cores;
      m.face(0, () => {
        m.peca(tudo(), { cor: A, rug: 0.9, grao: 0.03, fundo: 0 }); m.frisos(tudo(), 4.2, 0, 0.05); for (const d of DEDOS) { const l = LARG[d]; for (const s of [-1, 1]) m.costura(eixo(d, -2, 40, s * l * 0.98), { cor: V, larg: 0.45 }); m.peca(gomo(d, (d === 4 ? 45 : [22, 26, 23, 16][d]), 60, 19, 19, 1), { cor: C1, rug: 0.86, grao: 0.3, sobe: 0.3, alt: 0.1 }); }
        const no = macio([[-52, -95], [-44, -107], [-32, -106], [-22, -104], [-12, -111], [0, -106], [10, -103], [20, -104], [30, -96], [40, -94], [44, -84], [37, -75], [16, -80], [-8, -84], [-32, -81], [-48, -83]]); m.peca(no, { cor: C3, rug: 0.44, grao: 0.8, sobe: 0.8, alt: 1 }); for (const d of [0, 1, 2, 3]) { const [x, y] = BASE[d], P = macio([[x - 7, y + 6], [x - 6, y - 5], [x, y - 8], [x + 6, y - 5], [x + 6.6, y + 6], [x, y + 9]]); m.peca(P, { cor: tinta(C3, 1.35), rug: 0.36, grao: 0.8, sobe: 1, alt: 1, tom: 'rgba(255,255,255,.02)' }); m.frisos(P, 3.2, 1.57, 0.4); }
        const dorso = macio([[-34, -72], [-8, -76], [16, -73], [32, -66], [28, -34], [18, 2], [-16, 4], [-28, -32]]); m.peca(dorso, { cor: C1, rug: 0.84, grao: 0.35, sobe: 0.4, alt: 0.4 }); m.costura(dorso, { cor: V }); for (let k = 0; k < 3; k++) m.costura(linha([-24 + k * 3, -56 + k * 17], [0, -60 + k * 17], [25 - k * 3, -55 + k * 17]), { cor: null });
        punhoVelcro(m, 0, C1, C2, V, L.simbolo);
      });
      m.face(1, () => {
        palmaBase(m, C1, { grao: 0.25 }); for (const d of DEDOS) m.peca(gomo(d, 2, 60, 19, 19, 1), { cor: C2, rug: 0.88, grao: 0.5, fundo: 0.3 });
        for (const P of [macio([[-48, -88], [-28, -102], [2, -103], [28, -97], [44, -82], [42, -66], [20, -62], [-10, -64], [-40, -66]]), macio([[-22, -56], [-8, -44], [-7, -22], [-14, -2], [-26, 4], [-38, -10], [-42, -32], [-34, -50]]), macio([[42, -58], [45, -32], [36, -8], [22, 6], [10, 2], [8, -16], [14, -42], [26, -56]])]) { m.peca(P, { cor: C2, rug: 0.88, grao: 0.5, sobe: 0.5, alt: 0.45 }); m.costura(P, { cor: V, sulco: 0, larg: 0.45 }); }
        punhoVelcro(m, 1, C1, C2, V);
      });
    },
  },
};
const FUROS = [[-41.5, -96, 6.4, 7.2], [-11.5, -99.5, 6.6, 7.4], [11.8, -95, 6.2, 7], [33.6, -86, 5.6, 6.2]], ABERTURA = [2, -3, 15.5, 12.5];
function botao(m, x, y, cor) { const { cor: c, fino: f } = m; for (const [r, k] of [[5, 0.35], [4.4, 1], [3.5, 0.72], [2.8, 1.15]]) { c.fillStyle = r === 5 ? 'rgba(0,0,0,.5)' : tinta(cor, k); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } for (const [r, v] of [[4.5, 200], [3.4, 170], [2.7, 222]]) { f.fillStyle = `rgb(${v},${v},${v})`; f.beginPath(); f.arc(x, y, r, 0, TAU); f.fill(); } m.mat.fillStyle = 'rgb(70,255,0)'; m.mat.beginPath(); m.mat.arc(x, y, 4.6, 0, TAU); m.mat.fill(); }
// Emblemas pequenos, sem texto (a mão esquerda é o espelho da direita)
const SIMBOLO = { onda: (c) => { c.beginPath(); c.moveTo(-8, 3); c.bezierCurveTo(-4, 3, -3, -4, 2, -4); c.bezierCurveTo(6, -4, 6.4, 0.4, 3.4, 0.6); c.bezierCurveTo(4.4, -1.6, 1.8, -2.2, 1, 0); c.bezierCurveTo(0.6, 2, 4, 3, 8, 3); c.lineTo(8, 4.4); c.lineTo(-8, 4.4); c.closePath(); }, raio: (c) => { c.beginPath(); for (const p of [[-2, -5], [4, -5], [1, -1], [4.4, -1], [-3, 6], [-0.6, 0.8], [-4, 0.8]]) c.lineTo(...p); c.closePath(); }, folha: (c) => { c.beginPath(); c.moveTo(-6, 4); c.bezierCurveTo(-6, -4, 0, -6, 7, -5); c.bezierCurveTo(7, 2, 2, 6, -4, 3); c.lineTo(-6.6, 5.4); c.closePath(); } };
function emblema(m, nome, x, y, s, cor) { for (const [c, k] of [[m.cor, cor], [m.fino, 'rgb(196,196,196)']]) { c.save(); c.translate(x, y); c.scale(s, s); SIMBOLO[nome](c); c.fillStyle = k; c.fill(); c.restore(); } }
function punhoVelcro(m, p, C1, C2, V, simb) {
  const base = poli([-105, 22], [105, 22], [105, 80], [-105, 80]); m.peca(base, { cor: C1, rug: 0.92, grao: 0.02, sobe: 0.2, alt: 0.1 }); m.frisos(base, 2.4, 0, 0.3);
  const t = p ? poli([-105, 31], [105, 31], [105, 53], [-105, 53]) : macio([[-105, 30], [-40, 30], [16, 29], [23, 33], [24, 42], [23, 50], [16, 54], [-40, 54], [-105, 54]]); m.peca(t, { cor: C2, rug: 0.8, grao: 0.45, sobe: 0.8, alt: 0.75 }); for (const y of [32.4, 51.6]) m.costura(linha([-105, y], [-30, y], [p ? 105 : 17, y]), { cor: V, sulco: 0 });
  if (!p) { const g = poli([10, 32], [21, 32], [21, 52], [10, 52]); m.frisos(g, 1.8, 0, 0.45); m.costura(linha([8, 32], [8, 42], [8, 52]), { cor: V, sulco: 0 }); if (simb) emblema(m, simb, -10, 42, 1.05, V); }
  m.costura(linha([-105, 60.5], [0, 60.5], [105, 60.5]), { cor: V, sulco: 0 });
}
function punhoTira(m, p, C1, C3, V, simb) {
  const base = poli([-105, 14], [105, 14], [105, 80], [-105, 80]); m.peca(base, { cor: C1, rug: 0.9, grao: 0, sobe: 0.25, alt: 0.05 }); m.frisos(base, 1.9, 0, 0.28); const t = p ? poli([-105, 23], [105, 23], [105, 40], [-105, 40]) : macio([[-105, 22.5], [-30, 22.5], [12, 22], [19, 26], [19.5, 32], [18, 38], [12, 41], [-30, 40.5], [-105, 40.5]]); m.peca(t, { cor: C3, rug: 0.5, grao: 0.8, sobe: 0.8, alt: 0.7 }); for (const y of [24.2, 39]) m.costura(linha([-105, y], [-30, y], [p ? 105 : 13, y]), { cor: V, sulco: 0, larg: 0.45 }); if (!p && simb) emblema(m, simb, -4, 31.6, 0.95, V);
}

/** `c`: as duas cores que vão nas mãos do boneco visto de fora. `arte`: estampa e suas cores */
export const LUVAS = {
  padrao: { name: 'Meia-luva', tipo: 'tatica', arte: ['topo', '#34373a', '#4a4e52', '#5a5f64'], cores: ['#26282b', '#4d443a', '#1b1d20', '#8d8a80'], simbolo: 'onda', c: ['#34373a', '#26282b'] },
  nua: { name: 'Sem luva', tipo: null, arte: ['liso', '#c08a68', '#a56d4e', '#d9a583'], c: null },
  contraluz: { name: 'Contraluz', tipo: 'faixas', arte: ['setas', '#0c1618', '#0f5a5c', '#17a89c', '#06090a', '#b8e6dc', '#2d3b3e'], trama: 0.04, fio: 'rgba(200,230,226,.55)', c: ['#137a77', '#0c1618'] },
  obra: { name: 'Faixa de Obra', tipo: 'faixas', arte: ['obra', '#e9b21c', '#1b1a18'], trama: 0.04, fio: 'rgba(40,36,28,.7)', c: ['#d9a51a', '#1b1a18'] },
  bandagem: { name: 'Bandagem', tipo: 'faixas', arte: ['liso', '#d8cdb8', '#a58f70', '#efe8d9'], trama: 0, fio: 'rgba(120,104,82,.7)', c: ['#d8cdb8', '#b3a389'] },
  corda: { name: 'Couro Cru', tipo: 'faixas', arte: ['liso', '#6d4427', '#3c2314', '#8f6038'], trama: 0.9, fio: 'rgba(226,196,150,.75)', c: ['#6d4427', '#3c2314'] },
  spray: { name: 'Muro Pintado', tipo: 'especialista', arte: ['spray', '#e8e6e0', '#121214', '#f2c21a', '#d83a2c'], cores: ['#1c1d20', '#c9a22a', '#202124', '#e9e4d6'], simbolo: 'raio', c: ['#dedbd3', '#1c1d20'] },
  limao: { name: 'Lima-Limão', tipo: 'especialista', arte: ['poli', '#a6d62a', '#6fa51c', '#2f4a1c', '#d7ef6a', '#1a2418'], cores: ['#20261c', '#38402f', '#171b15', '#b9e23a'], simbolo: 'folha', c: ['#8cc024', '#20261c'] },
  ceu: { name: 'Céu de Março', tipo: 'especialista', arte: ['ceu', '#2a6fc4', '#6db1e8', '#f6b48c'], cores: ['#24406e', '#d8d3c6', '#e8792c', '#f4efe2'], simbolo: 'onda', c: ['#5a9fdc', '#24406e'] },
  onca: { name: 'Onça-Pintada', tipo: 'especialista', arte: ['onca', '#d9a45a', '#a9692a', '#1c1410'], cores: ['#2a1e16', '#6b4a2c', '#1d1713', '#d9a45a'], c: ['#c8914a', '#2a1e16'] },
  brasa: { name: 'Brasa Viva', tipo: 'esportiva', arte: ['chamas', '#141114', '#a3150f', '#e2421a', '#f79a1f', '#ffe27a'], cores: ['#1a1618', '#231d1f', '#d8321a', '#f7b03a'], simbolo: 'raio', c: ['#c43418', '#1a1618'] },
  violeta: { name: 'Arraia', tipo: 'esportiva', arte: ['escamas', '#1fb7c9', '#3a4fd0', '#7a2bc4', '#2a1144'], cores: ['#171228', '#1d1a30', '#8a4be0', '#b9a5ff'], simbolo: 'onda', c: ['#5b37c4', '#171228'] },
  pitanga: { name: 'Pitaya', tipo: 'esportiva', arte: ['pitaya', '#d11f77', '#f7d0e0', '#f6eff0', '#6fb52c'], cores: ['#2a1420', '#3a1a2a', '#7cc22e', '#ffe3ef'], simbolo: 'folha', c: ['#d11f77', '#2a1420'] },
  pista: { name: 'Pista', tipo: 'esportiva', arte: ['pista', '#1d3fae', '#f2f2ee', '#d92a2a'], cores: ['#101c44', '#1a2036', '#f2f2ee', '#e8e8e2'], simbolo: 'raio', c: ['#1d3fae', '#f2f2ee'] },
  oceano: { name: 'Quebra-Mar', tipo: 'motorista', arte: ['crista', '#ece8dd', '#1f5fae', '#4fa3dc', '#0f2f66'], cores: ['#e9e4d8', '#23406e', '#e9e4d8', '#3a5f96'], c: ['#e4dfd2', '#23406e'] },
  osso: { name: 'Caramelo', tipo: 'motorista', arte: ['liso', '#9c5f33', '#6a3b1c', '#bd8250'], cores: ['#96592e', '#4a2a18', '#96592e', '#e4c79a'], metal: '#c8a058', c: ['#96592e', '#4a2a18'] },
  mata: { name: 'Jararaca', tipo: 'motorista', arte: ['escamas', '#a8b04a', '#5f8a3a', '#2c5a34', '#16301f'], cores: ['#1c2a1f', '#141a15', '#1c2a1f', '#9fb458'], arteToda: true, palma: '#1f2a20', c: ['#4c7a38', '#1c2a1f'] },
  xadrez: { name: 'Bandeirada', tipo: 'motorista', arte: ['xadrez', '#efece4', '#17171a'], cores: ['#1a1a1d', '#c22720', '#1a1a1d', '#efece4'], c: ['#e8e4da', '#c22720'] },
  selva: { name: 'Mangue', tipo: 'tatica', arte: ['camufla', '#5d6b44', '#39462c', '#8b8560', '#22281b'], cores: ['#353c2a', '#6e5d42', '#252a1f', '#b3aa84'], simbolo: 'folha', c: ['#5d6b44', '#353c2a'] },
};

/** Corta e pinta a luva: { corte, altura(x, z, palma), cor: canvas, fino: Uint8 RGBA, w, h } */
export function costura(id, K = 5) {
  const L = LUVAS[id]; if (!L?.tipo) return null; const M = MODELOS[L.tipo], m = new Molde(K); M.pinta(m, estampa(id, K), L);
  const { w, h } = m, N = w * 2, F = m.fino.getImageData(0, 0, N, h).data, q = tela(N, h, 1); q.imageSmoothingEnabled = true; q.drawImage(m.mat.canvas, 0, 0, m.mat.canvas.width, Math.round(H * KM), 0, 0, N, h); const R = q.getImageData(0, 0, N, h).data, D = new Uint8Array(N * h * 4);
  // Inclinação em metros por metro: 1 nível de cinza = 0,0062 mm
  const e = (0.0062 * K) / 1.6; for (let y = 0; y < h; y++) { const a = Math.max(0, y - 1) * N, b = y * N, c = Math.min(h - 1, y + 1) * N; for (let x = 0; x < N; x++) { const l = x ? x - 1 : 0, r = x < N - 1 ? x + 1 : x, g = (i) => F[i * 4], sx = (g(a + r) + 2 * g(b + r) + g(c + r) - g(a + l) - 2 * g(b + l) - g(c + l)) / 8, sy = (g(c + l) + 2 * g(c + x) + g(c + r) - g(a + l) - 2 * g(a + x) - g(a + r)) / 8, i = (b + x) * 4; D[i] = Math.max(0, Math.min(255, 127.5 + sx * e * 127.5)); D[i + 1] = Math.max(0, Math.min(255, 127.5 + sy * e * 127.5)); D[i + 2] = R[i]; D[i + 3] = R[i + 1]; } }
  // Espuma: alisada para a borda da almofada sair redonda
  const aw = m.alt.canvas.width, ah = m.alt.canvas.height, B = m.alt.getImageData(0, 0, aw, ah).data; let Z = new Float32Array(aw * ah); for (let i = 0; i < Z.length; i++) Z[i] = B[i * 4] / 255; const mw = aw / 2;
  for (let k = 0; k < 3; k++) { const O = new Float32Array(Z.length); for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) { const f = x < mw ? 0 : mw, l = Math.max(f, x - 1), r = Math.min(f + mw - 1, x + 1), a = Math.max(0, y - 1) * aw, b = y * aw, c = Math.min(ah - 1, y + 1) * aw; O[b + x] = (Z[a + l] + Z[a + x] + Z[a + r] + Z[b + l] + Z[b + x] + Z[b + r] + Z[c + l] + Z[c + x] + Z[c + r]) / 9; } Z = O; }
  const altura = (x, z, p) => { const u = Math.max(0, Math.min(mw - 1.01, (x * 1000 - X0) * KM)), v = Math.max(0, Math.min(ah - 1.01, (z * 1000 - Z0) * KM)), i = u | 0, j = v | 0, s = u - i, t = v - j, o = j * aw + i + p * mw; return (Z[o] * (1 - s) + Z[o + 1] * s) * (1 - t) + (Z[o + aw] * (1 - s) + Z[o + aw + 1] * s) * t; };
  const corte = { ...M.corte }; if (corte.furos) corte.furos = [...FUROS, ABERTURA].map((f) => f.map((v) => v / 1000));
  return { corte, altura, cor: m.cor.canvas, fino: D, w: N, h };
}
