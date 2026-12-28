// Desenha os detalhes dos carros (vidros, faróis, grades, frisos) em cima da lataria lisa.
// Quatro vistas, em metros: lado (z,y), teto (z,x), frente (x,y) e traseira (x,y).
import * as THREE from 'three';
import { FORMAS, arred } from './formas.js';

export const ATLAS = { w: 7.2, h: 3 }; // lado: 0..5.1 × 0..1.5; teto: 0..5.1 × 1.5..2.55; frente: 5.1..7.2 × 0..1.5; traseira: abaixo
const VIEW = { l: (g) => g.transform(1, 0, 0, -1, 2.55, 1.5), t: (g) => g.transform(1, 0, 0, 1, 2.55, 1.5), f: (g) => g.transform(1, 0, 0, -1, 6.15, 1.5), r: (g) => g.transform(-1, 0, 0, -1, 6.15, 3), p: (g) => g.transform(1, 0, 0, 1, 0.1, 2.7) };
const BOX = { l: [0, 0, 5.1, 1.5], t: [0, 1.5, 5.1, 1.05], f: [5.1, 0, 2.1, 1.5], r: [5.1, 1.5, 2.1, 1.5], p: [0.1, 2.7, 0.6, 0.18] };

export function round(g, p, r = 0.02) { g.beginPath(); for (const q of arred(p, r)) g.lineTo(...q); g.closePath(); }

class Pincel {
  constructor(px) {
    const mk = (s) => { const c = document.createElement('canvas'); c.width = Math.round(ATLAS.w * s); c.height = Math.round(ATLAS.h * s); const g = c.getContext('2d'); g.scale(s, s); g.lineJoin = g.lineCap = 'round'; return g; };
    this.a = mk(px); this.b = mk(px > 450 ? px : px / 2); /* de perto os faróis pedem a resolução toda */ this.px = px;
  }
  // Roda `fn` nas duas camadas, já na vista pedida; frente e traseira são espelhadas.
  on(v, fn, twin = v === 'f' || v === 'r') {
    for (const g of [this.a, this.b]) for (const s of twin ? [1, -1] : [1]) {
      g.save(); g.beginPath(); g.rect(...BOX[v]); g.clip(); VIEW[v](g); g.scale(s, 1); fn(g, g === this.b); g.restore();
    }
  }
  // Preenche uma forma. m = { c: cor, q: aspereza, e: luz da frente, b: luz de trás, a: opacidade }
  fill(v, p, m, r, twin) { this.on(v, (g, props) => { round(g, p, r); this.ink(g, props, m); g.fill(); }, twin); }
  line(v, p, w, m, twin, closed) { this.on(v, (g, props) => { if (closed) round(g, p, closed); else { g.beginPath(); p.forEach((q, i) => (i ? (q.length === 4 ? g.quadraticCurveTo(...q) : g.lineTo(...q)) : g.moveTo(...q))); } this.ink(g, props, m); g.lineWidth = w; g.stroke(); }, twin); }
  disc(v, x, y, rx, m, ry = rx, twin) { this.on(v, (g, props) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); this.ink(g, props, m); g.fill(); }, twin); }
  ring(v, x, y, r, w, m, twin, a0 = 0, a1 = 7) { this.on(v, (g, props) => { g.beginPath(); g.arc(x, y, r, a0, a1); this.ink(g, props, m); g.lineWidth = w; g.stroke(); }, twin); }
  ink(g, props, m) {
    g.globalAlpha = m.a ?? 1;
    const s = props ? `rgb(${(m.q ?? 0.4) * 255},${(m.e ?? 0) * 255},${(m.b ?? 0) * 255})` : m.c;
    g.fillStyle = g.strokeStyle = s;
  }
  within(v, p, r, fn, twin) { this.on(v, (g, props) => { round(g, p, r); g.clip(); fn(g, props); }, twin); }

  // ── Peças prontas ──
  glass(v, p, r = 0.05, twin) {
    this.fill(v, p, { c: '#050607', q: 0.12 }, r, twin);
    this.within(v, p, r, (g, props) => {
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), k = g.createLinearGradient(0, y0, 0, y1);
      if (props) { g.fillStyle = 'rgb(8,255,0)'; round(g, p, r); g.fill(); g.lineWidth = 0.028; g.strokeStyle = 'rgb(20,0,0)'; g.stroke(); return; } // verde aqui = vidro transparente
      k.addColorStop(0, '#040505'); k.addColorStop(1, '#040505');
      g.fillStyle = k; g.fillRect(Math.min(...xs), y0, Math.max(...xs) - Math.min(...xs), y1 - y0);
      round(g, p, r); g.lineWidth = 0.028; g.strokeStyle = '#050607'; g.stroke();
    }, twin);
  }
  // Fresta entre portas, capô e para-choques
  gap(v, p, twin, w = 0.0045) { this.line(v, p, w * 2.2, { c: '#000', q: 0.6, a: 0.16 }, twin); this.line(v, p, w, { c: '#000', q: 0.8, a: 0.72 }, twin); }
  // Grade com trama; kind: 'barras' | 'colmeia' | 'lisa'
  grille(v, p, r = 0.02, kind = 'colmeia', twin, edge = '#0b0c0d') {
    this.fill(v, p, { c: '#040405', q: 0.7 }, r, twin);
    this.within(v, p, r, (g, props) => {
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      g.strokeStyle = props ? 'rgb(90,0,0)' : '#2a2d30'; g.lineWidth = 0.006;
      if (kind === 'barras') for (let x = x0; x < x1; x += 0.03) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.lineWidth = 0.011; g.strokeStyle = props ? 'rgb(60,0,0)' : '#1f2225'; g.stroke(); }
      if (kind === 'laminas') for (let y = y0; y < y1; y += 0.034) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.lineWidth = 0.013; g.strokeStyle = props ? 'rgb(60,0,0)' : '#222528'; g.stroke(); }
      if (kind === 'colmeia') { const s = 0.021; for (let j = 0, y = y0; y < y1 + s; y += s * 0.86, j++) for (let x = x0 + (j % 2) * s * 0.5; x < x1 + s; x += s) { g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + Math.sin((i * Math.PI) / 3) * s * 0.52, y + Math.cos((i * Math.PI) / 3) * s * 0.52); g.closePath(); g.lineWidth = 0.0045; g.stroke(); } }
      if (!props) { const k = g.createLinearGradient(0, y0, 0, y1); k.addColorStop(0, '#0000'); k.addColorStop(0.7, '#0002'); k.addColorStop(1, '#000c'); g.fillStyle = k; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
    }, twin);
    if (edge) this.line(v, p, 0.016, { c: edge, q: 0.15 }, twin, r);
  }
  // Farol: vidro escuro, projetores e assinatura de luz
  lamp(v, p, r, fn, twin) {
    this.fill(v, p, { c: '#0a0c0e', q: 0.05 }, r, twin);
    this.within(v, p, r, (g, props) => { if (!props) { const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), k = g.createLinearGradient(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)); k.addColorStop(0, '#15181b'); k.addColorStop(0.5, '#2b3034'); k.addColorStop(1, '#0c0e10'); g.fillStyle = k; g.fillRect(-3, -3, 6, 6); } }, twin);
    fn?.();
    this.line(v, p, 0.009, { c: '#020202', q: 0.2 }, twin, r);
  }
  projector(v, x, y, r, ring, twin) {
    this.disc(v, x, y, r * 1.22, { c: '#050607', q: 0.1 }, r * 1.22, twin);
    this.disc(v, x, y, r * 0.86, { c: '#8f9aa2', q: 0.08 }, r * 0.86, twin);
    this.disc(v, x, y, r * 0.66, { c: '#e9f2f8', q: 0.05, e: 0.35 }, r * 0.66, twin);
    this.disc(v, x - r * 0.18, y + r * 0.2, r * 0.22, { c: '#fff', q: 0.05, e: 0.6 }, r * 0.22, twin);
    if (ring) this.ring(v, x, y, r * 1.12, r * 0.26, { c: '#fff', q: 0.2, e: 1 }, twin, ...(ring === true ? [] : ring));
  }
  led(v, p, w = 0.016, twin) { this.line(v, p, w, { c: '#ffffff', q: 0.2, e: 1 }, twin); }
  tail(v, p, r, fn, twin) {
    this.fill(v, p, { c: '#2a0304', q: 0.06, b: 0.05 }, r, twin);
    fn?.();
    this.line(v, p, 0.008, { c: '#060102', q: 0.2 }, twin, r);
  }
  red(v, p, w = 0.02, twin) { this.line(v, p, w * 1.7, { c: '#7d0606', q: 0.1, b: 0.25 }, twin); this.line(v, p, w, { c: '#ff2a1a', q: 0.1, b: 1 }, twin); }
  // Emblema próprio do jogo: duas ondas dentro de um círculo
  badge(v, x, y, r) {
    this.disc(v, x, y, r, { c: '#c9ced3', q: 0.15 }, r, false); this.disc(v, x, y, r * 0.84, { c: '#0f3a42', q: 0.15 }, r * 0.84, false);
    this.on(v, (g, props) => { g.beginPath(); g.arc(x, y, r * 0.84, 0, 7); g.clip(); g.lineWidth = r * 0.24; g.strokeStyle = props ? 'rgb(40,0,0)' : '#ffc21a'; for (const k of [-0.22, 0.32]) { g.beginPath(); for (let i = 0; i <= 20; i++) g.lineTo(x - r + (i / 10) * r, y + r * (k + 0.16 * Math.sin((i / 20) * Math.PI * 4))); g.stroke(); } }, false);
  }
  // Placa da frente: desenhada num canto livre do atlas e usada só na peça 3D
  placaF(text) { this.on('p', (g, props) => { g.fillStyle = props ? 'rgb(120,0,0)' : '#e9e7df'; g.fillRect(0, 0, 0.6, 0.18); if (props) return; g.fillStyle = '#1c4f8f'; g.fillRect(0, 0, 0.6, 0.034); g.fillStyle = '#15181b'; g.font = "800 0.125px 'Archivo Variable', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0.3, 0.112, 0.54); }); }
  plate(v, y, text, w = 0.4) {
    const h = w * 0.29; this.fill(v, [[-w / 2, y - h / 2], [w / 2, y - h / 2], [w / 2, y + h / 2], [-w / 2, y + h / 2]], { c: '#e9e7df', q: 0.45 }, 0.012, false);
    this.on(v, (g, props) => { if (props) return; g.scale(v === 'r' ? -1 : 1, -1); g.fillStyle = '#15181b'; g.font = `800 ${h * 0.78}px 'Archivo Variable', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, -y + h * 0.04, w * 0.9); }, false);
  }
  handle(z, y) { this.fill('l', [[z - 0.1, y - 0.016], [z + 0.1, y - 0.016], [z + 0.1, y + 0.016], [z - 0.1, y + 0.016]], { c: '#000', q: 0.5, a: 0.5 }, 0.016); this.line('l', [[z - 0.08, y + 0.004], [z + 0.08, y + 0.004]], 0.012, { c: '#fff', q: 0.2, a: 0.16 }); }
  carbon(v, p, r, twin) {
    this.fill(v, p, { c: '#15171a', q: 0.28 }, r, twin);
    this.within(v, p, r, (g, props) => { if (props) return; const s = 0.012; g.fillStyle = '#1f2226'; for (let i = -220; i < 220; i++) for (let j = 0; j < 90; j++) if ((i + j) % 2) g.fillRect(i * s, j * s - 0.05, s, s); }, twin);
  }
}

const preto = { c: '#050506', q: 0.1 }, saias = { c: '#070708', q: 0.2 };
const P = {
  concha(d, c) {
    const [ar, meio, , saida] = c.cortes;
    d.glass('t', [[0.93, -0.2], [0.88, 0.4], [0.7, 0.69], [0.2, 0.58], [0.27, 0.3], [0.3, -0.2]], 0.06);
    d.glass('t', [[-0.82, -0.2], [-0.8, 0.42], [-1.3, 0.47], [-1.56, 0.36], [-1.6, -0.2]], 0.08);
    d.fill('t', [[0.22, -0.01], [0.17, 0.46], [-0.45, 0.46], [-0.5, -0.01]], { c: '#0a0b0c', q: 0.06 }, 0.06);
    for (let i = 0; i < 7; i++) d.fill('t', [[-1.72 - i * 0.032, -0.01], [-1.72 - i * 0.032, 0.36 - i * 0.008], [-1.735 - i * 0.032, 0.36 - i * 0.008], [-1.735 - i * 0.032, -0.01]], { c: '#060607', q: 0.4 }, 0.004);
    d.glass('l', [[0.76, 0.925, 0.02], [0.27, 1.178, 0.12], [-0.05, 1.232, 0.4], [-0.45, 1.215, 0.4], [-0.95, 1.105, 0.3], [-1.28, 0.985, 0.03], [-1.15, 0.945, 0.05], [-0.3, 0.925, 0.2]], 0.05);
    d.line('l', [[-0.36, 0.92], [-0.42, 1.24]], 0.04, preto); d.line('l', [[0.46, 0.92], [0.44, 1.1]], 0.02, preto);
    d.gap('l', [[0.78, 0.91], [0.8, 0.66], [0.74, 0.3], [0.68, 0.22]]); d.gap('l', [[-0.42, 0.91], [-0.46, 0.65], [-0.6, 0.4], [-0.72, 0.22]]); d.gap('l', [[0.68, 0.22], [-0.72, 0.22]]);
    d.gap('t', [[0.98, 0], [0.95, 0.42], [0.92, 0.5], [1.4, 0.44], [1.8, 0.36], [1.96, 0.2], [1.99, 0]]); d.gap('t', [[-1.66, 0], [-1.6, 0.42], [-1.95, 0.52], [-2.14, 0.48], [-2.18, 0]]);
    d.gap('l', [[1.62, 0.62], [1.72, 0.5], [1.7, 0.4]]); d.handle(...c.puxador);
    d.fill('l', [[-1.0, 0.205], [1.0, 0.205], [1.0, 0.05], [-1.0, 0.05]], saias, 0.01);
    // Faróis ovais: nossa assinatura são dois arcos em volta do projetor
    const F = [0.665, 0.705]; d.disc('f', F[0], F[1], 0.108, { c: '#020303', q: 0.3 }, 0.123, true); d.disc('f', F[0], F[1], 0.101, { c: '#14181b', q: 0.03 }, 0.116, true);
    d.disc('f', F[0], F[1], 0.085, { c: '#3a4248', q: 0.05 }, 0.1, true); d.disc('f', F[0], F[1], 0.07, { c: '#0d1012', q: 0.05 }, 0.084, true); d.projector('f', F[0], F[1], 0.031, false, true); d.ring('f', F[0], F[1], 0.047, 0.004, { c: '#79838a', q: 0.1 }, true);
    for (const a of [0.5, 0.5 + Math.PI]) d.ring('f', F[0], F[1], 0.071, 0.0085, { c: '#fff', q: 0.2, e: 1 }, true, a, a + 1.9); d.ring('f', F[0], F[1], 0.092, 0.004, { c: '#4b545b', q: 0.1 }, true);
    d.grille('f', ar.p, ar.r, 'lisa', true); d.grille('f', meio.p, meio.r, 'colmeia', false);
    d.fill('f', [[0.44, 0.452], [0.8, 0.47], [0.8, 0.448], [0.44, 0.432]], { c: '#0a0b0c', q: 0.1 }, 0.008, true); d.led('f', [[0.48, 0.443], [0.77, 0.458]], 0.007, true);
    d.fill('f', [[-0.95, 0.165], [0.95, 0.165], [0.95, 0.05], [-0.95, 0.05]], preto, 0.01, false); d.badge('t', 1.93, 0, 0.034);
    // Traseira: barra de luz de ponta a ponta
    d.tail('r', [[-0.9, 0.715], [0.9, 0.715], [0.93, 0.66], [0.8, 0.632], [-0.8, 0.632], [-0.93, 0.66]], 0.03, () => { d.red('r', [[-0.86, 0.676], [0.86, 0.676]], 0.014, false); d.red('r', [[0.5, 0.697], [0.86, 0.697]], 0.008, true); d.red('r', [[0.5, 0.655], [0.84, 0.655]], 0.008, true); }, false);
    d.tail('l', [[-2.4, 0.72], [-2.13, 0.712], [-2.02, 0.675, 0.01], [-2.13, 0.64], [-2.4, 0.632]], 0.02, () => d.red('l', [[-2.4, 0.677], [-2.1, 0.676]], 0.012));
    d.fill('r', [[-0.72, 0.375], [0.72, 0.375], [0.8, 0.2], [0.7, 0.08], [-0.7, 0.08], [-0.8, 0.2]], { c: '#070708', q: 0.25 }, 0.05, false); d.fill('r', saida.p, preto, saida.r, true);
    d.gap('r', [[0.95, 0.6], [0.5, 0.585], [0, 0.585]], true); d.plate('r', 0.48, 'CONCHA', 0.4); d.placaF('GG 11');
    d.on('r', (g, props) => { g.scale(-1, -1); g.fillStyle = props ? 'rgb(30,0,0)' : '#b9bec3'; g.font = "750 0.05px 'Archivo Variable', sans-serif"; g.textAlign = 'center'; g.fillText('c o n c h a', 0, -0.596); }, false);
  },
  siri(d, c) {
    const [nariz, meio, ar, saida, vento] = c.cortes;
    d.carbon('t', [[0.34, -0.01], [0.3, 0.55], [0.08, 0.62], [-0.95, 0.6], [-1.03, -0.01]], 0.05);
    d.glass('t', [[0.9, -0.2], [0.84, 0.4], [0.68, 0.71], [0.18, 0.59], [0.27, 0.3], [0.3, -0.2]], 0.05);
    d.glass('t', [[-0.97, -0.2], [-0.93, 0.5], [-1.4, 0.58], [-1.66, 0.46], [-1.7, -0.2]], 0.06);
    d.glass('l', [[0.72, 1.005, 0.02], [0.24, 1.275, 0.12], [-0.1, 1.332, 0.4], [-0.5, 1.33, 0.4], [-0.9, 1.255, 0.25], [-1.28, 1.095, 0.03], [-1.18, 1.045, 0.05], [-0.4, 1.015, 0.2]], 0.05);
    d.line('l', [[-0.34, 1.0], [-0.4, 1.35]], 0.045, preto); d.line('l', [[0.44, 1.0], [0.42, 1.19]], 0.022, preto);
    d.gap('l', [[0.74, 0.995], [0.77, 0.7], [0.7, 0.36], [0.64, 0.24]]); d.gap('l', [[-0.4, 0.995], [-0.47, 0.7], [-0.6, 0.44], [-0.7, 0.24]]); d.gap('l', [[0.64, 0.24], [-0.7, 0.24]]);
    d.gap('t', [[0.98, 0], [0.94, 0.5], [0.83, 0.735], [1.25, 0.79], [1.6, 0.77], [1.84, 0.6], [1.965, 0.36], [1.99, 0]]); d.gap('t', [[-1.8, 0], [-1.7, 0.58], [-1.98, 0.68], [-2.25, 0.66]]);
    d.gap('l', [[1.74, 0.7], [1.74, 0.55]]); d.gap('l', [[-1.75, 0.44], [-1.86, 0.62], [-1.9, 0.8]]); d.handle(...c.puxador);
    d.fill('l', vento.p, preto, vento.r); d.fill('l', [[-1.05, 0.21], [1.05, 0.21], [1.05, 0.05], [-1.05, 0.05]], saias, 0.01);
    d.grille('f', nariz.p, nariz.r, 'lisa', true, '#0b0c0d'); d.grille('f', meio.p, meio.r, 'colmeia', false); d.grille('f', ar.p, ar.r, 'lisa', true);
    d.fill('f', [[-0.95, 0.16], [0.95, 0.16], [0.95, 0.05], [-0.95, 0.05]], preto, 0.01, false); d.fill('f', [[0.5, 0.2], [0.86, 0.24], [0.95, 0.24], [0.95, 0.1], [0.5, 0.1]], preto, 0.02, true);
    d.lamp('f', [[0.3, 0.655, 0.012], [0.36, 0.742], [0.62, 0.79], [0.84, 0.8], [0.9, 0.765, 0.015], [0.82, 0.69], [0.62, 0.652], [0.4, 0.632]], 0.04, () => {
      d.led('f', [[0.38, 0.745], [0.62, 0.776], [0.82, 0.785]], 0.008, true);
      for (const [x, y] of [[0.475, 0.698], [0.665, 0.724]]) { d.projector('f', x, y, 0.036, false, true); d.ring('f', x, y, 0.045, 0.01, { c: '#fff', q: 0.2, e: 1 }, true, 0.5, 5.2); }
    }, true);
    d.badge('f', 0, 0.8, 0.036); d.placaF('GG 02');
    d.tail('r', [[0.4, 0.87, 0.012], [0.44, 0.93], [0.7, 0.955], [0.89, 0.945], [0.95, 0.88], [0.92, 0.77], [0.76, 0.76], [0.7, 0.83], [0.43, 0.835]], 0.03, () => { d.fill('r', [[0.44, 0.9], [0.88, 0.92], [0.88, 0.8], [0.79, 0.79], [0.74, 0.86]], { c: '#5a0607', q: 0.05, b: 0.1 }, 0.02, true); d.red('r', [[0.46, 0.888], [0.72, 0.905], [0.79, 0.885], [0.81, 0.8]], 0.018, true); d.red('r', [[0.6, 0.928], [0.85, 0.92], [0.875, 0.81]], 0.012, true); }, true);
    d.tail('l', [[-2.5, 0.955], [-2.2, 0.94], [-2.03, 0.88, 0.015], [-2.13, 0.8], [-2.5, 0.765]], 0.03, () => d.red('l', [[-2.4, 0.915], [-2.18, 0.905], [-2.13, 0.875], [-2.2, 0.82], [-2.4, 0.8]], 0.012));
    d.fill('r', c.cortes[6].p, { c: '#070708', q: 0.25 }, c.cortes[6].r, false); d.fill('r', saida.p, preto, saida.r, true); d.line('r', [[0.785, 0.505], [0.79, 0.4]], 0.012, { c: '#b01010', q: 0.1, b: 0.12 }, true);
    d.gap('r', [[0, 0.645], [0.34, 0.645], [0.385, 0.7], [0.4, 0.84]], true); d.gap('r', [[0.98, 0.7], [0.8, 0.68], [0.385, 0.69]], true);
    d.badge('r', 0, 0.92, 0.034); d.plate('r', 0.742, 'SIRI', 0.4);
  },
  vendaval(d, c) {
    const [nariz, meio, ar, guelra, v1, v2] = c.cortes;
    d.carbon('t', [[0.93, -0.01], [0.9, 0.66], [1.35, 0.7], [1.8, 0.69], [2.12, 0.6], [2.15, -0.01]], 0.05);
    for (const v of [v1, v2]) { d.fill('t', v.p.map(([x, z]) => [z, Math.max(-0.01, x)]).filter((_, i) => i !== -1), { c: '#020202', q: 0.6 }, 0.012); }
    for (let i = 0; i < 6; i++) d.line('t', [[1.64 - i * 0.055, -0.01], [1.64 - i * 0.055, 0.37]], 0.008, { c: '#2b2e32', q: 0.2 });
    d.glass('t', [[0.86, -0.2], [0.81, 0.42], [0.67, 0.7], [0.12, 0.6], [0.2, 0.3], [0.22, -0.2]], 0.05);
    d.glass('t', [[-0.99, -0.2], [-0.96, 0.52], [-1.34, 0.6], [-1.54, 0.5], [-1.57, -0.2]], 0.05);
    d.glass('l', [[0.68, 0.972, 0.02], [0.18, 1.245, 0.08], [-0.1, 1.29, 0.3], [-0.55, 1.29, 0.3], [-0.92, 1.225, 0.14], [-1.24, 1.055, 0.03], [-1.18, 0.99, 0.04], [-0.4, 0.975, 0.2]], 0.045);
    d.line('l', [[-0.38, 0.97], [-0.43, 1.31]], 0.05, preto); d.line('l', [[0.46, 0.97], [0.44, 1.14]], 0.022, preto);
    d.gap('l', [[0.72, 0.965], [0.76, 0.7], [0.74, 0.34], [0.72, 0.24]]); d.gap('l', [[-0.44, 0.965], [-0.5, 0.7], [-0.62, 0.42], [-0.68, 0.24]]); d.gap('l', [[0.72, 0.24], [-0.68, 0.24]]);
    d.gap('t', [[0.93, 0], [0.9, 0.68], [1.35, 0.72], [1.8, 0.71], [2.13, 0.62], [2.17, 0]]); d.gap('t', [[-1.68, 0], [-1.62, 0.64], [-2.0, 0.74], [-2.26, 0.72]]);
    d.gap('l', [[1.78, 0.74], [1.8, 0.6]]); d.gap('l', [[-1.74, 0.42], [-1.84, 0.62], [-1.86, 0.78]]); d.gap('l', [[-1.18, 0.78], [-1.34, 0.78], [-1.34, 0.9], [-1.18, 0.9], [-1.18, 0.78]]); d.handle(...c.puxador);
    d.fill('l', guelra.p, preto, guelra.r); d.disc('l', 1.06, 0.72, 0.022, { c: '#e08a1a', q: 0.2 }, 0.013);
    d.fill('l', [[-1.0, 0.165], [1.0, 0.165], [1.0, 0.05], [-1.0, 0.05]], saias, 0.01);
    d.grille('f', nariz.p, nariz.r, 'colmeia', false); d.badge('f', 0, 0.66, 0.036);
    d.grille('f', meio.p, meio.r, 'lisa', false); d.within('f', [[-0.36, 0.42], [0.36, 0.42], [0.34, 0.26], [-0.34, 0.26]], 0.02, (g, props) => { g.fillStyle = props ? 'rgb(90,0,0)' : '#5e6469'; g.fillRect(-1, 0, 2, 1); g.fillStyle = props ? 'rgb(150,0,0)' : '#2a2d30'; for (let y = 0.26; y < 0.43; y += 0.014) g.fillRect(-1, y, 2, 0.005); for (let x = -0.4; x < 0.4; x += 0.02) g.fillRect(x, 0.2, 0.003, 0.3); }, false);
    d.grille('f', ar.p, ar.r, 'colmeia', true); d.fill('f', [[-0.95, 0.145], [0.95, 0.145], [0.95, 0.04], [-0.95, 0.04]], preto, 0.01, false);
    d.fill('f', [[0.56, 0.455], [0.7, 0.465], [0.7, 0.4], [0.56, 0.39]], { c: '#c9ced2', q: 0.1, e: 0.04 }, 0.015, true); d.line('f', [[0.56, 0.455], [0.7, 0.465], [0.7, 0.4], [0.56, 0.39], [0.56, 0.455]], 0.01, preto, true);
    d.lamp('f', [[0.38, 0.6, 0.02], [0.385, 0.71], [0.6, 0.735], [0.86, 0.765], [0.885, 0.72, 0.03], [0.84, 0.635], [0.62, 0.6]], 0.03, () => {
      d.fill('f', [[0.4, 0.615], [0.405, 0.7], [0.6, 0.722], [0.84, 0.75], [0.86, 0.71], [0.82, 0.645], [0.62, 0.615]], { c: '#aeb6bc', q: 0.12 }, 0.025, true);
      d.projector('f', 0.49, 0.658, 0.044, false, true); d.projector('f', 0.635, 0.672, 0.044, false, true); d.led('f', [[0.42, 0.705], [0.6, 0.724], [0.83, 0.748]], 0.009, true); d.fill('f', [[0.74, 0.65], [0.84, 0.672], [0.85, 0.72], [0.74, 0.71]], { c: '#c9731a', q: 0.1 }, 0.015, true);
    }, true);
    // Traseira: quatro lanternas redondas, com um corte que é só nosso
    for (const [x, r] of [[0.7, 0.085], [0.48, 0.07]]) { d.disc('r', x, 0.79, r * 1.12, { c: '#0a0a0b', q: 0.15 }, r * 1.12, true); d.disc('r', x, 0.79, r, { c: '#3c0405', q: 0.06, b: 0.06 }, r, true); d.ring('r', x, 0.79, r * 0.76, r * 0.26, { c: '#ff2a1a', q: 0.1, b: 1 }, true, 0.45, 5.83); d.disc('r', x, 0.79, r * 0.32, { c: '#8a0c0a', q: 0.1, b: 0.25 }, r * 0.32, true); }
    d.gap('r', [[0, 0.645], [0.6, 0.645], [0.84, 0.66], [0.84, 0.92]], true); d.gap('r', [[0.99, 0.62], [0.84, 0.615], [0, 0.615]], true); d.fill('r', [[-0.6, 0.3], [0.6, 0.3], [0.7, 0.08], [-0.7, 0.08]], { c: '#070708', q: 0.25 }, 0.04, false);
    d.fill('r', [[0.6, 0.36], [0.82, 0.37], [0.82, 0.32], [0.6, 0.31]], { c: '#7d0a08', q: 0.1, b: 0.1 }, 0.01, true);
    d.plate('r', 0.475, 'VENDAVAL', 0.4); d.badge('r', 0, 0.86, 0.034); d.placaF('GG 34');
  },
  tufao(d, c) {
    const [nariz, meio, guelra, duto] = c.cortes;
    d.fill('t', [[0.24, -0.01], [0.2, 0.56], [-0.95, 0.56], [-1.03, -0.01]], { c: '#08090a', q: 0.08 }, 0.06);
    d.glass('t', [[0.97, -0.2], [0.91, 0.42], [0.73, 0.72], [0.14, 0.6], [0.21, 0.3], [0.24, -0.2]], 0.05);
    d.glass('t', [[-1.0, -0.2], [-0.96, 0.52], [-1.45, 0.58], [-1.7, 0.46], [-1.74, -0.2]], 0.06);
    d.glass('l', [[0.77, 0.995, 0.02], [0.2, 1.262, 0.1], [-0.15, 1.305, 0.4], [-0.6, 1.295, 0.35], [-0.95, 1.235, 0.12], [-1.12, 1.15, 0.03], [-1.42, 1.075, 0.02], [-1.3, 1.02, 0.05], [-0.4, 1.0, 0.2]], 0.04);
    d.line('l', [[-0.42, 0.99], [-0.47, 1.33]], 0.05, preto); d.line('l', [[0.5, 0.99], [0.48, 1.17]], 0.022, preto);
    d.gap('l', [[0.76, 0.985], [0.79, 0.7], [0.76, 0.36], [0.72, 0.24]]); d.gap('l', [[-0.5, 0.985], [-0.56, 0.7], [-0.68, 0.44], [-0.76, 0.24]]); d.gap('l', [[0.72, 0.24], [-0.76, 0.24]]);
    d.gap('t', [[1.04, 0], [1.0, 0.5], [0.88, 0.74], [1.35, 0.76], [1.8, 0.66], [2.1, 0.45], [2.16, 0]]); d.gap('t', [[-1.84, 0], [-1.76, 0.6], [-2.05, 0.72], [-2.28, 0.7]]); d.gap('l', [[-1.8, 0.42], [-1.9, 0.6], [-1.92, 0.78]]); d.handle(...c.puxador);
    d.fill('l', guelra.p, preto, guelra.r); d.line('l', [[0.8, 0.68], [0.72, 0.34]], 0.014, { c: '#000', q: 0.4, a: 0.5 });
    d.fill('t', duto.p.map(([x, z]) => [z, x]), { c: '#020202', q: 0.4 }, duto.r); d.fill('l', [[-1.05, 0.205], [1.05, 0.205], [1.05, 0.05], [-1.05, 0.05]], saias, 0.01);
    d.fill('f', [[-0.41, 0.655], [0.41, 0.655], [0.5, 0.42], [0.52, 0.22], [0.46, 0.17], [-0.46, 0.17], [-0.52, 0.22], [-0.5, 0.42]], { c: '#0a0b0c', q: 0.2 }, 0.03, false);
    d.grille('f', nariz.p, nariz.r, 'colmeia', false); d.grille('f', meio.p, meio.r, 'colmeia', false); d.badge('f', 0, 0.572, 0.04); d.line('f', [[-0.36, 0.54], [-0.06, 0.52]], 0.012, { c: '#aeb4b9', q: 0.15 }, true);
    d.fill('f', [[-0.98, 0.15], [0.98, 0.15], [0.98, 0.04], [-0.98, 0.04]], preto, 0.01, false);
    d.fill('f', [[0.6, 0.355], [0.84, 0.375], [0.84, 0.335], [0.61, 0.315]], { c: '#0a0b0c', q: 0.1 }, 0.012, true); for (let i = 0; i < 6; i++) d.disc('f', 0.64 + i * 0.034, 0.338 + i * 0.0028, 0.011, { c: '#fff', q: 0.2, e: 0.9 }, 0.011, true);
    d.lamp('f', [[0.46, 0.585, 0.015], [0.52, 0.64], [0.66, 0.72], [0.82, 0.835], [0.9, 0.845, 0.015], [0.885, 0.76], [0.8, 0.655], [0.68, 0.585]], 0.035, () => {
      d.projector('f', 0.6, 0.625, 0.03, false, true); d.projector('f', 0.7, 0.67, 0.03, false, true); d.projector('f', 0.79, 0.735, 0.026, false, true); d.led('f', [[0.5, 0.6], [0.68, 0.6], [0.79, 0.665], [0.865, 0.76], [0.875, 0.82]], 0.013, true);
    }, true);
    for (const [x, r] of [[0.74, 0.088], [0.51, 0.072]]) { d.disc('r', x, 0.83, r * 1.1, { c: '#0a0a0b', q: 0.15 }, r * 1.1, true); d.disc('r', x, 0.83, r, { c: '#320304', q: 0.05, b: 0.05 }, r, true); d.ring('r', x, 0.83, r * 0.8, r * 0.2, { c: '#ff2a1a', q: 0.1, b: 1 }, true, -1.1, 4.25); d.ring('r', x, 0.83, r * 0.44, r * 0.12, { c: '#c01610', q: 0.1, b: 0.5 }, true); }
    d.fill('r', c.cortes[5].p, { c: '#070708', q: 0.25 }, c.cortes[5].r, false); d.gap('r', [[0, 0.7], [0.36, 0.7], [0.4, 0.74], [0.42, 0.98]], true); d.gap('r', [[0.99, 0.665], [0.8, 0.65], [0, 0.65]], true);
    d.fill('r', [[0.72, 0.5], [0.8, 0.51], [0.8, 0.42], [0.72, 0.41]], { c: '#7d0a08', q: 0.1, b: 0.1 }, 0.01, true); d.badge('r', 0, 0.86, 0.036); d.plate('r', 0.55, 'TUFÃO', 0.4); d.placaF('GG 35');
  },
  tubarao(d, c) {
    const [boca, baixo, toma, luz] = c.cortes;
    d.glass('t', [[0.85, -0.2], [0.8, 0.42], [0.64, 0.73], [0.12, 0.62], [0.2, 0.3], [0.23, -0.2]], 0.05);
    d.glass('t', [[-1.06, -0.2], [-1.03, 0.54], [-1.48, 0.6], [-1.72, 0.5], [-1.76, -0.2]], 0.06);
    d.glass('l', [[0.66, 1.045, 0.02], [0.18, 1.325, 0.1], [-0.12, 1.375, 0.35], [-0.6, 1.37, 0.35], [-1.0, 1.29, 0.2], [-1.36, 1.14, 0.03], [-1.26, 1.07, 0.05], [-0.4, 1.05, 0.2]], 0.045);
    d.line('l', [[-0.44, 1.04], [-0.5, 1.4]], 0.055, preto); d.line('l', [[0.42, 1.04], [0.4, 1.23]], 0.022, preto);
    d.gap('l', [[0.72, 1.035], [0.74, 0.7], [0.72, 0.36], [0.68, 0.25]]); d.gap('l', [[-0.52, 1.035], [-0.58, 0.7], [-0.7, 0.42], [-0.76, 0.25]]); d.gap('l', [[0.68, 0.25], [-0.76, 0.25]]);
    d.gap('t', [[0.95, 0], [0.92, 0.6], [0.86, 0.79], [1.5, 0.81], [2.1, 0.79], [2.27, 0.74], [2.29, 0]]); d.gap('t', [[-1.86, 0], [-1.78, 0.66], [-2.1, 0.76], [-2.46, 0.74]]); d.gap('l', [[-1.95, 0.44], [-2.05, 0.66], [-2.08, 0.84]]); d.handle(...c.puxador);
    d.fill('t', toma.p.map(([x, z]) => [z, Math.max(-0.01, x)]), { c: '#020202', q: 0.4 }, 0.02); for (const x of [0.36]) d.fill('t', [[1.36, x], [1.7, x + 0.02], [1.68, x + 0.07], [1.4, x + 0.05]], { c: '#050506', q: 0.35 }, 0.02);
    d.fill('l', [[2.05, 0.5], [2.23, 0.49], [2.23, 0.455], [2.06, 0.465]], { c: '#d9801c', q: 0.1 }, 0.01); d.fill('l', [[-1.1, 0.23], [1.1, 0.23], [1.1, 0.05], [-1.1, 0.05]], saias, 0.01);
    d.fill('f', boca.p, { c: '#060607', q: 0.35 }, boca.r, false); d.grille('f', [[-0.4, 0.82], [0.4, 0.82], [0.4, 0.69], [-0.4, 0.69]], 0.02, 'colmeia', false, '#121315'); d.line('f', boca.p, 0.012, { c: '#0d0e10', q: 0.1 }, false, boca.r);
    for (const [x, on] of [[0.69, 1], [0.505, 1]]) { d.disc('f', x, 0.755, 0.082, { c: '#0b0c0e', q: 0.1 }, 0.082, true); d.disc('f', x, 0.755, 0.066, { c: '#8a939a', q: 0.08 }, 0.066, true); d.disc('f', x, 0.755, 0.052, { c: '#cfd6db', q: 0.05, e: 0.12 }, 0.052, true); d.projector('f', x, 0.755, 0.026, false, true); d.ring('f', x, 0.755, 0.071, 0.013, { c: '#fff', q: 0.2, e: on }, true, -0.5, 3.64); }
    d.grille('f', baixo.p, baixo.r, 'colmeia', false); d.fill('f', [[-0.98, 0.18], [0.98, 0.18], [0.98, 0.05], [-0.98, 0.05]], preto, 0.01, false);
    d.badge('f', 0, 0.755, 0.042); d.placaF('GG 70'); d.gap('f', [[0.95, 0.6], [0.7, 0.62], [0, 0.62]], true);
    d.fill('r', luz.p, { c: '#060607', q: 0.15 }, luz.r, false); d.fill('r', [[0.18, 0.905], [0.8, 0.905], [0.81, 0.82], [0.78, 0.805], [0.18, 0.805]], { c: '#3a0405', q: 0.05, b: 0.08 }, 0.03, true);
    d.line('r', [[0.2, 0.89], [0.78, 0.89], [0.79, 0.82], [0.2, 0.82], [0.2, 0.89]], 0.016, { c: '#ff2a1a', q: 0.1, b: 1 }, true); d.line('r', [[0.26, 0.855], [0.72, 0.855]], 0.008, { c: '#a01512', q: 0.1, b: 0.3 }, true); d.badge('r', 0, 0.855, 0.036);
    d.fill('r', [[-0.72, 0.4], [0.72, 0.4], [0.82, 0.18], [0.7, 0.1], [-0.7, 0.1], [-0.82, 0.18]], { c: '#070708', q: 0.25 }, 0.05, false); d.gap('r', [[0, 0.725], [0.6, 0.725], [0.86, 0.74]], true); d.plate('r', 0.605, 'TUBARÃO', 0.4);
  },
  ressaca(d, c) {
    const [nariz, lateral, fenda, saida, vento] = c.cortes;
    // Teto de carbono e vidros
    d.carbon('t', [[0.36, -0.01], [0.32, 0.55], [0.1, 0.63], [-1.0, 0.6], [-1.1, -0.01]], 0.05);
    d.glass('t', [[1.0, -0.2], [0.94, 0.4], [0.76, 0.715], [0.2, 0.585], [0.3, 0.3], [0.33, -0.2]], 0.05);
    d.glass('t', [[-1.02, -0.2], [-0.98, 0.5], [-1.5, 0.575], [-1.78, 0.46], [-1.83, -0.2]], 0.06);
    d.glass('l', [[0.8, 0.992, 0.02], [0.27, 1.262, 0.12], [-0.12, 1.316, 0.4], [-0.55, 1.314, 0.4], [-1.0, 1.225, 0.3], [-1.42, 1.075, 0.025], [-1.28, 1.03, 0.05], [-0.4, 1.0, 0.2]], 0.05);
    d.line('l', [[-0.38, 0.99], [-0.45, 1.33]], 0.045, preto); d.line('l', [[0.5, 0.99], [0.47, 1.18]], 0.022, preto);
    // Frestas
    d.gap('l', [[0.8, 0.985], [0.845, 0.72], [0.8, 0.42], [0.72, 0.24]]); d.gap('l', [[-0.42, 0.985], [-0.52, 0.7], [-0.64, 0.45], [-0.74, 0.24]]); d.gap('l', [[0.72, 0.24], [-0.74, 0.24]]);
    d.gap('t', [[1.06, 0], [1.02, 0.5], [0.9, 0.735], [1.35, 0.8], [1.75, 0.79], [2.02, 0.62], [2.17, 0.36], [2.205, 0]]);
    d.gap('t', [[-1.9, 0], [-1.8, 0.58], [-2.1, 0.7], [-2.38, 0.68]]); d.gap('l', [[1.87, 0.745], [1.86, 0.6], [1.82, 0.52]]); d.gap('l', [[-1.86, 0.44], [-1.98, 0.62], [-2.02, 0.8]]);
    d.gap('l', [[-1.28, 0.8], [-1.42, 0.8], [-1.42, 0.92], [-1.28, 0.92], [-1.28, 0.8]], false, 0.004);
    d.handle(...c.puxador);
    d.fill('l', vento.p, preto, vento.r); d.fill('l', [[-1.1, 0.215], [1.1, 0.215], [1.1, 0.05], [-1.1, 0.05]], { c: '#070708', q: 0.2 }, 0.01);
    // Frente
    d.grille('f', nariz.p, nariz.r, 'laminas', true, null); d.line('f', nariz.p, 0.016, { c: '#08090a', q: 0.1 }, true, nariz.r);
    d.grille('f', lateral.p, lateral.r, 'colmeia', true); d.fill('f', fenda.p, preto, fenda.r, true);
    d.fill('f', [[-0.95, 0.165], [0.95, 0.165], [0.95, 0.05], [-0.95, 0.05]], preto, 0.01, false);
    d.fill('f', [[0.62, 0.19], [0.86, 0.235], [0.95, 0.24], [0.95, 0.1], [0.62, 0.1]], preto, 0.02, true);
    d.lamp('f', [[0.415, 0.655, 0.015], [0.5, 0.728], [0.7, 0.79], [0.86, 0.826], [0.925, 0.8, 0.015], [0.87, 0.725], [0.7, 0.665], [0.48, 0.63]], 0.04, () => {
      for (const [x, y] of [[0.55, 0.66], [0.735, 0.71]]) { d.fill('f', [[x, y - 0.012], [x + 0.022, y - 0.006], [x + 0.052, y + 0.056], [x + 0.115, y + 0.07], [x + 0.115, y + 0.084], [x + 0.022, y + 0.064]], { c: '#fff', q: 0.2, e: 1 }, 0.006, true); d.projector('f', x + 0.088, y + 0.026, 0.02, false, true); }
      d.line('f', [[0.45, 0.665], [0.52, 0.71], [0.7, 0.768], [0.86, 0.806]], 0.006, { c: '#5a6268', q: 0.1 }, true);
    }, true);
    d.badge('f', 0, 0.822, 0.04); d.gap('f', [[0.93, 0.6], [0.8, 0.585], [0.55, 0.6], [0.4, 0.62]], true, 0.0045);
    // Traseira: lanternas finas em L, tampa com nicho da placa, difusor
    d.tail('r', [[0.4, 0.88, 0.012], [0.46, 0.928], [0.72, 0.957], [0.93, 0.95], [0.97, 0.9], [0.94, 0.805], [0.8, 0.792], [0.62, 0.842], [0.43, 0.858]], 0.03, () => {
      d.fill('r', [[0.45, 0.9], [0.72, 0.93], [0.93, 0.92], [0.93, 0.83], [0.8, 0.815], [0.62, 0.862]], { c: '#5a0607', q: 0.05, b: 0.1 }, 0.02, true);
      d.red('r', [[0.47, 0.897], [0.72, 0.926], [0.885, 0.918], [0.9, 0.845], [0.8, 0.832], [0.7, 0.848]], 0.017, true); d.line('r', [[0.5, 0.878], [0.7, 0.89], [0.84, 0.88]], 0.007, { c: '#a01512', q: 0.1, b: 0.3 }, true);
    }, true);
    d.tail('l', [[-2.6, 0.955], [-2.3, 0.945], [-2.1, 0.885, 0.015], [-2.24, 0.82], [-2.6, 0.795]], 0.03, () => { d.red('l', [[-2.5, 0.92], [-2.3, 0.912], [-2.21, 0.88], [-2.32, 0.845], [-2.5, 0.835]], 0.013); });
    d.fill('r', c.cortes[6].p, { c: '#070708', q: 0.25 }, c.cortes[6].r, false); d.line('r', [[-0.58, 0.41], [0.58, 0.41]], 0.006, { c: '#33363a', q: 0.2 }, false);
    d.fill('r', saida.p, preto, saida.r, true); d.line('r', [[0.818, 0.6], [0.822, 0.46]], 0.016, { c: '#b01010', q: 0.1, b: 0.12 }, true);
    d.gap('r', [[0, 0.645], [0.34, 0.645], [0.385, 0.7], [0.4, 0.86]], true); d.gap('r', [[0.42, 0.93], [0.44, 1.0]], true); d.gap('r', [[0.99, 0.74], [0.8, 0.715], [0.39, 0.715]], true);
    d.disc('r', 0.55, 0.55, 0.011, { c: '#1a1c1f', q: 0.3 }, 0.011, true);
    d.badge('r', 0, 0.925, 0.036); d.plate('r', 0.742, 'RESSACA', 0.42); d.placaF('GG 04');
  },
};

const cache = new Map();
export function pintar(id, px = 284) {
  const key = id + px;
  if (cache.has(key)) return cache.get(key);
  const d = new Pincel(px);
  P[id]?.(d, FORMAS[id]);
  const tex = (g, srgb) => { const t = new THREE.CanvasTexture(g.canvas); t.flipY = false; t.premultiplyAlpha = true; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const r = { map: tex(d.a, true), props: tex(d.b, false) };
  cache.set(key, r);
  return r;
}
export function limparPintura() { for (const r of cache.values()) { r.map.dispose(); r.props.dispose(); } cache.clear(); }
