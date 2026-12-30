import * as THREE from 'three';
import { regua } from './pecas.js';
import { ADESIVO } from './letreiros.js';

// Fachadas: a parede é aberta de verdade nos vãos; porta, janela e portão ficam recuados, com batente, folha e ferragem.
const LUZ = (r, g, b) => new THREE.Color(r, g, b);
export class Fachada {
  constructor(p, R, fx, fz, base, ini, len, livre) { Object.assign(this, { p, R, len, livre, vaos: [], ...regua(fx, fz, base, ini) }); }
  cx(m, a0, a1, y0, y1, t0, t1, c, o) { this.salta(m, a0, a1, y0, y1, t1); const a = this.P(a0, y0, t0), b = this.P(a1, y1, t1), f = t1 < 0.095 ? 1 : 0; this.p.fino += f; this.p.caixa(m, ...a, ...b, c, { ...o, cola: this.n }); this.p.fino -= f; } // o que mal sai da parede não faz sombra que se note
  plano(m, a0, a1, y0, y1, t, c, deita, aux) { if (t) this.salta(m, a0, a1, y0, y1, t); const x = this.p.aux; if (aux) this.p.aux = aux; this.p.quad(m, this.P(a0, y0, t), this.P(a1, y0, t), this.P(a1, y1, t), this.P(a0, y1, t), this.n, c, deita); this.p.aux = x; }
  cano(pts, r, c, m = 'metal', seg) { const f = r < 0.02 && !this.grossa ? 1 : 0; this.p.fino += f; this.p.cano(m, pts.map((q) => this.P(...q)), r, c, seg); this.p.fino -= f; }
  cola(nome, a, y, w, h, t = 0.012, c) { const s = this.n[0] > 0 || this.n[2] < 0 ? -1 : 1; this.p.adesivo(this.P(a - (s * w) / 2, y, t), this.P(a + (s * w) / 2, y, t), this.P(a + (s * w) / 2, y + h, t), this.P(a - (s * w) / 2, y + h, t), this.n, ADESIVO[nome], c); }
  /** Guarda o que sai da parede ou afunda nela (coluna, batente, porta), para o furo de bala cair na superfície que se vê */
  salta(m, a0, a1, y0, y1, t) { if (t > -0.13 && t < 0.26) (this.relevos ??= []).push([Math.min(a0, a1), Math.max(a0, a1), y0, y1, t, m]); }
  // Fecha a parede em volta dos vãos e faz a espessura de cada um
  parede(m, c, y1, y0 = 0, fundo = 0.13) {
    (this.p.paredes ??= []).push({ f: this, m, y0, y1 }); // map.js pergunta aqui do que é feita a parede que a bala pegou
    const A = [...new Set([0, this.len, ...this.vaos.flatMap((v) => [v[0], v[1]])])].sort((a, b) => a - b), Y = [...new Set([y0, y1, ...this.vaos.flatMap((v) => [v[2], v[3]])])].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b);
    for (let i = 0; i + 1 < A.length; i++) for (let j = 0; j + 1 < Y.length; j++) { const a = (A[i] + A[i + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2; if (!this.vaos.some((v) => a > v[0] && a < v[1] && y > v[2] && y < v[3])) this.plano(m, A[i], A[i + 1], Y[j], Y[j + 1], 0, c); }
    const L = this.lado, M = L.map((v) => -v); for (const v of this.vaos) { const [a0, a1] = v, b0 = Math.max(v[2], y0), b1 = Math.min(v[3], y1); if (b1 <= b0) continue; const q = (a, b, d, e, n) => this.p.quad(m, a, b, d, e, n, c); q(this.P(a0, b0, 0), this.P(a0, b1, 0), this.P(a0, b1, -fundo), this.P(a0, b0, -fundo), L); q(this.P(a1, b0, 0), this.P(a1, b1, 0), this.P(a1, b1, -fundo), this.P(a1, b0, -fundo), M); if (b1 === v[3]) q(this.P(a0, b1, 0), this.P(a1, b1, 0), this.P(a1, b1, -fundo), this.P(a0, b1, -fundo), [0, -1, 0]); if (b0 > 0.01 && b0 === v[2]) q(this.P(a0, b0, 0), this.P(a1, b0, 0), this.P(a1, b0, -fundo), this.P(a0, b0, -fundo), [0, 1, 0]); }
  }
  moldura(a, w, y0, y1, l, t, m, c, ch = 0.012, pe = false) { for (const s of [-1, 1]) this.cx(m, a + s * w, a + s * (w + l), y0, y1, -0.02, t, c, { ch }); this.cx(m, a - w - l * 1.25, a + w + l * 1.25, y1, y1 + l * 1.15, -0.02, t * 1.35, c, { ch }); if (!pe) this.cx(m, a - w - l * 1.35, a + w + l * 1.35, y0 - l * 0.7, y0, -0.12, t * 2.1, c, { ch }); }
  vidraca(a, w, y0, y1, nx, ny, c, { m = 'metal', e = 0.045, luz = 0, persiana = 0, t = -0.1 } = {}) {
    this.plano('vidro', a - w, a + w, y0, y1, t, '#ffffff', 0, [persiana, this.R() * 50, 0, luz]);
    this.p.soPerto(() => { for (const s of [-1, 1]) this.cx(m, a + s * w, a + s * (w - e), y0, y1, t - 0.01, t + 0.045, c, { ch: 0.006 }); this.cx(m, a - w, a + w, y0, y0 + e, t - 0.01, t + 0.045, c, { ch: 0.006 }); this.cx(m, a - w, a + w, y1 - e, y1, t - 0.01, t + 0.045, c, { ch: 0.006 });
    for (let i = 1; i < nx; i++) { const x = a - w + (2 * w * i) / nx; this.cx(m, x - e * 0.32, x + e * 0.32, y0, y1, t, t + 0.032, c); } for (let j = 1; j < ny; j++) { const y = y0 + ((y1 - y0) * j) / ny; this.cx(m, a - w, a + w, y - e * 0.32, y + e * 0.32, t, t + 0.032, c); } });
  }
  grade(a, w, y0, y1, c = '#2a2c2e') { const n = Math.round((w * 2) / 0.13); for (let i = 0; i <= n; i++) this.cano([[a - w + (2 * w * i) / n, y0, 0.05], [a - w + (2 * w * i) / n, y1, 0.05]], 0.008, c, 'metal', 5); for (const y of [y0 + 0.12, (y0 + y1) / 2, y1 - 0.12]) this.cx('metal', a - w - 0.05, a + w + 0.05, y - 0.014, y + 0.014, 0.036, 0.046, c); }
  luminaria(a, y, acesa = false) { this.cano([[a, y, 0], [a, y + 0.16, 0.1], [a, y + 0.16, 0.34], [a, y + 0.02, 0.44]], 0.016, '#2b2f31'); const q = this.P(a, y - 0.1, 0.44); this.p.torno('metal', ...q, [[0.17, 0], [0.15, 0.04], [0.06, 0.12], [0.03, 0.15], [0, 0.16]], '#39413f', 14); this.p.geo('luz', new THREE.SphereGeometry(0.055, 10, 6).translate(q[0], q[1] + 0.03, q[2]), acesa ? LUZ(9, 6, 2.8) : LUZ(0.35, 0.32, 0.26)); }
  ar(a, y) {
    this.cx('metal', a - 0.42, a + 0.42, y, y + 0.58, 0.07, 0.36, '#c9cbc6', { ch: 0.02 }); for (const s of [-1, 1]) this.cx('metal', a + s * 0.3 - 0.02, a + s * 0.3 + 0.02, y - 0.05, y, 0, 0.36, '#4a4d4f');
    const q = this.P(a - 0.1, y + 0.29, 0.362), g = (r, d, c) => this.p.geo('metal', new THREE.TorusGeometry(r, d, 5, 20).applyMatrix4(new THREE.Matrix4().makeRotationY(this.n[0] ? Math.PI / 2 : 0)).translate(...q), c); this.plano('metal', a - 0.34, a + 0.14, y + 0.05, y + 0.53, 0.3605, '#22262a'); for (const r of [0.07, 0.12, 0.17, 0.22]) g(r, 0.006, '#b9bbb7'); g(0.03, 0.03, '#8d908d');
    this.cano([[a + 0.44, y + 0.12, 0.12], [a + 0.56, y + 0.12, 0.06], [a + 0.56, y - 0.9, 0.04]], 0.017, '#dad7cd');
  }
  desce(a, y1, c = '#6f716c') { this.cano([[a, y1, 0.03], [a, y1 - 0.18, 0.1], [a, 0.28, 0.1], [a, 0.1, 0.2]], 0.05, c, 'metal', 9); for (let y = 0.9; y < y1 - 0.4; y += 1.5) this.cx('metal', a - 0.075, a + 0.075, y, y + 0.05, 0, 0.155, '#4b4d4b', { ch: 0.008 }); }
  quadro(a, y) { this.cx('metal', a - 0.22, a + 0.22, y, y + 0.62, 0, 0.16, '#8d948f', { ch: 0.014 }); this.cx('metal', a - 0.19, a + 0.19, y + 0.03, y + 0.59, 0.16, 0.168, '#99a09b', { ch: 0.004 }); this.cx('metal', a + 0.13, a + 0.16, y + 0.27, y + 0.36, 0.168, 0.185, '#2b2d2e'); this.cola('raio', a - 0.03, y + 0.3, 0.17, 0.17, 0.171); this.cano([[a - 0.1, y + 0.62, 0.07], [a - 0.1, y + 1.7, 0.04]], 0.014, '#7b7f7c'); this.cano([[a + 0.08, y, 0.07], [a + 0.08, 0.5, 0.04]], 0.014, '#7b7f7c'); }

  // ── Porto ──
  portao(a, w, h, c, num) {
    this.vaos.push([a - w, a + w, 0, h, 'metal']); this.plano('chapa', a - w, a + w, 0, h, -0.1, c, 1); this.cx('metal', a - w, a + w, 0.0, 0.1, -0.1, -0.04, '#3a3d3e', { ch: 0.01 });
    for (const s of [-1, 1]) { this.cx('metal', a + s * w, a + s * (w - 0.07), 0, h, -0.12, 0.02, '#5d6365', { ch: 0.008 }); this.cx('metal', a + s * (w + 0.02), a + s * (w + 0.13), 0, 1.15, -0.01, 0.1, '#c99a22', { ch: 0.02 }); }
    this.cx('chapa', a - w - 0.12, a + w + 0.12, h, h + 0.42, -0.05, 0.3, c, { ch: 0.03 }); this.cola('num' + (1 + (num % 8)), a, h - 1.55, 0.95, 0.95, -0.062, '#e9e4d6'); this.luminaria(a, h + 0.85);
  }
  portaAco(a, h, c, placa) {
    const w = 0.48; this.vaos.push([a - w, a + w, 0, h, 'metal']); this.moldura(a, w, 0, h, 0.07, 0.03, 'metal', '#50575a', 0.008, true); this.cx('metal', a - w, a + w, 0.02, h, -0.12, -0.07, c, { ch: 0.006 });
    for (const [y0, y1] of [[0.32, 0.98], [1.2, h - 0.2]]) this.cx('metal', a - w + 0.12, a + w - 0.12, y0, y1, -0.07, -0.058, c, { ch: 0.01 }); this.cx('metal', a - w + 0.03, a + w - 0.03, 0.04, 0.24, -0.07, -0.064, '#7e8485'); this.cano([[a + 0.36, 1.05, -0.07], [a + 0.36, 1.05, -0.01], [a + 0.24, 1.05, -0.01]], 0.011, '#c7c9c6'); this.cx('concreto', a - w - 0.2, a + w + 0.2, 0, 0.07, -0.02, 0.32, '#e8e2d6', { ch: 0.02 });
    if (placa) this.cola(placa, a, h + 0.22, 0.95, 0.3); this.luminaria(a, h + 0.75, this.noite);
  }
  janelaPorto(a, luz) { const w = 0.78, y0 = 1.25, y1 = 2.4; this.vaos.push([a - w, a + w, y0, y1, 'vidro']); this.vidraca(a, w, y0, y1, 3, 2, '#8d9596', { luz, persiana: this.R() < 0.4 ? 1 : 0 }); this.cx('concreto', a - w - 0.12, a + w + 0.12, y0 - 0.1, y0, -0.12, 0.09, '#efe9dc', { ch: 0.02 }); this.cx('concreto', a - w - 0.16, a + w + 0.16, y1, y1 + 0.16, -0.02, 0.05, '#efe9dc', { ch: 0.02 }); if (this.R() < 0.75) this.grade(a, w, y0, y1); }
  basculante(a, w, y0, y1, luz) { this.vaos.push([a - w, a + w, y0, y1, 'vidro']); this.vidraca(a, w, y0, y1, Math.round(w * 3.2), 2, '#4d5557', { luz, e: 0.04 }); this.cx('concreto', a - w - 0.08, a + w + 0.08, y0 - 0.08, y0, -0.12, 0.07, '#efe9dc', { ch: 0.016 }); }

  // ── Vila ──
  portaVila(a, c, h = 2.15) {
    const w = 0.56, H = h + 0.42; this.vaos.push([a - w, a + w, 0, H, 'madeira']); this.moldura(a, w, 0, H, 0.17, 0.055, 'cantaria', '#f2ead8', 0.02, true); this.cx('cantaria', a - 0.11, a + 0.11, H - 0.02, H + 0.3, 0, 0.12, '#fbf3e2', { ch: 0.025 });
    this.vidraca(a, w, h + 0.05, H, 4, 1, c, { m: 'madeira', luz: this.R() < 0.4 ? 0.7 : 0 }); this.cx('madeira', a - w, a + w, h, h + 0.06, -0.12, -0.03, c, { ch: 0.01, deita: 1 });
    for (const s of [-1, 1]) { const m = a + (s * w) / 2, f = w / 2 - 0.006; this.cx('madeira', m - f, m + f, 0.03, h, -0.12, -0.075, c, { ch: 0.006 }); for (const [y0, y1] of [[0.18, 0.72], [0.84, 1.3], [1.42, h - 0.12]]) this.cx('madeira', m - f + 0.07, m + f - 0.07, y0, y1, -0.075, -0.05, c, { ch: 0.022 }); }
    this.cx('metal', a + 0.03, a + 0.06, 0.95, 1.14, -0.075, -0.045, '#b08a3e', { ch: 0.006 }); this.p.geo('metal', new THREE.TorusGeometry(0.035, 0.008, 6, 14).applyMatrix4(new THREE.Matrix4().makeRotationY(this.n[0] ? Math.PI / 2 : 0)).translate(...this.P(a + 0.045, 1.05, -0.035)), '#c79a45'); this.cx('cantaria', a - w - 0.3, a + w + 0.3, 0, 0.14, -0.1, 0.34, '#d9d0be', { ch: 0.03 });
  }
  veneziana(a, w, y0, y1, c) { for (const s of [-1, 1]) { const i = a + s * (w + 0.19), o = a + s * (w + 0.19 + w * 0.92), e = 0.05; this.cx('madeira', i, i + s * e, y0, y1, 0.02, 0.055, c, { ch: 0.005 }); this.cx('madeira', o, o - s * e, y0, y1, 0.02, 0.055, c, { ch: 0.005 }); for (const y of [y0, (y0 + y1) / 2 - 0.03, y1 - 0.06]) this.cx('madeira', i, o, y, y + 0.06, 0.02, 0.055, c, { ch: 0.005, deita: 1 }); this.plano('madeira', Math.min(i, o), Math.max(i, o), y0, y1, 0.018, new THREE.Color(c).multiplyScalar(0.45)); this.p.soPerto(() => { for (let y = y0 + 0.09; y < y1 - 0.09; y += 0.085) { const P = (q, d, t) => this.P(q, y + d, t); this.p.quad('madeira', P(i, 0, 0.05), P(o, 0, 0.05), P(o, 0.076, 0.026), P(i, 0.076, 0.026), [this.n[0] * 0.92, 0.4, this.n[2] * 0.92], c, 1); } }); } }
  janelaVila(a, y0, y1, c, cv, luz) {
    const w = 0.46; this.vaos.push([a - w, a + w, y0, y1, 'madeira']); this.moldura(a, w, y0, y1, 0.14, 0.045, 'cantaria', '#f2ead8', 0.018); this.vidraca(a, w, y0, y1, 2, 3, c, { m: 'madeira', e: 0.055, luz }); this.veneziana(a, w, y0, y1, cv);
    if (this.R() < 0.38) { const q = this.P(a, y0 + 0.02, 0.2); this.cx('madeira', a - w, a + w, y0 + 0.0, y0 + 0.17, 0.1, 0.29, '#b9734a', { ch: 0.012, deita: 1 }); const X = Math.abs(this.lado[0]) * w + 0.12, Z = Math.abs(this.lado[2]) * w + 0.12; this.p.folhas(this.R, q[0], q[1] + 0.26, q[2], X, 0.17, Z, 110, ['#3f6b33', '#527f3b', '#365c2c'], 0.07); this.p.folhas(this.R, q[0], q[1] + 0.32, q[2], X, 0.17, Z, 60, [['#c92f4a', '#e2577c'], ['#d9622a', '#e8a13a'], ['#ece6da', '#d85a8a']][Math.floor(this.R() * 3)], 0.05); }
  }
  sacada(a, c, cv, luz) {
    const w = 0.5, y0 = 3.32, y1 = 5.05, S = w + 0.42; this.vaos.push([a - w, a + w, y0, y1, 'madeira']); this.moldura(a, w, y0, y1, 0.14, 0.045, 'cantaria', '#f2ead8', 0.018, true); this.vidraca(a, w, y0, y1, 2, 4, c, { m: 'madeira', e: 0.06, luz }); this.veneziana(a, w, y0, y1, cv);
    this.cx('cantaria', a - S, a + S, y0 - 0.15, y0 - 0.02, 0, 0.62, '#e9e0cd', { ch: 0.03 }); for (const s of [-1, 1]) this.cx('cantaria', a + s * (S - 0.2) - 0.07, a + s * (S - 0.2) + 0.07, y0 - 0.42, y0 - 0.15, 0, 0.36, '#dfd5c0', { ch: 0.05 });
    this.grossa = true; const T = 0.56, h = y0 + 0.93, B = S - 0.05, bar = (x, t) => this.cano([[x, y0 - 0.02, t], [x, y0 + 0.42, t + 0.045 * (t > 0.5)], [x, h, t]], 0.009, '#1d1f20', 'metal', 4); for (let x = -B; x <= B + 0.01; x += (2 * B) / 13) bar(a + x, T); for (const s of [-1, 1]) for (let t = 0.12; t < T; t += 0.14) bar(a + s * B, t); this.cano([[a - B, h, 0], [a - B, h, T], [a + B, h, T], [a + B, h, 0]], 0.018, '#1d1f20', 'metal', 6); this.grossa = false;
  }
  loja(a, c, nome, k) {
    const w = 1.05, h = 2.35; this.vaos.push([a - w, a + w, 0, h, 'vidro']); this.moldura(a, w, 0, h, 0.15, 0.05, 'cantaria', '#efe6d3', 0.018, true); this.cx('madeira', a - w, a + 0.1, 0, 0.62, -0.12, -0.05, c, { ch: 0.012 }); this.vidraca(a - w / 2 + 0.05, w / 2 + 0.05, 0.62, h, 2, 1, c, { m: 'madeira', e: 0.07, luz: 0.8 }); this.vidraca(a + w / 2 + 0.05, w / 2 - 0.05, 0.03, h, 1, 2, c, { m: 'madeira', e: 0.1, luz: 0.8 });
    // Toldo listrado
    const L = [['#b8412c', '#efe5d2'], ['#2f6d62', '#efe5d2'], ['#c98a28', '#f1e8d6']][k % 3], N = 9, W = w + 0.3, Y = h + 0.55, F = 0.95; for (let i = 0; i < N; i++) { const x0 = a - W + (2 * W * i) / N, x1 = x0 + (2 * W) / N, co = L[i % 2], q = (A, B, C, D, n) => { this.p.quad('pano', A, B, C, D, n, co); }; q(this.P(x0, Y, 0.02), this.P(x1, Y, 0.02), this.P(x1, Y - 0.42, F), this.P(x0, Y - 0.42, F), [this.n[0] * 0.4, 0.92, this.n[2] * 0.4]); q(this.P(x0, Y - 0.42, F), this.P(x1, Y - 0.42, F), this.P(x1, Y - 0.62, F + 0.01), this.P(x0, Y - 0.62, F + 0.01), this.n); }
    for (const s of [-1, 1]) this.cano([[a + s * W, Y - 0.42, F], [a + s * W, Y - 0.62, 0.02]], 0.012, '#3a3530'); this.cola(nome, a, h + 0.68, 1.9, 0.44, 0.03);
  }
  lanterna(a, y) { this.cano([[a, y, 0], [a, y + 0.12, 0.05], [a, y + 0.16, 0.3], [a, y + 0.06, 0.36]], 0.013, '#1d1b1a'); const q = this.P(a, y - 0.3, 0.36); this.p.torno('metal', ...q, [[0.05, 0], [0.075, 0.03]], '#1d1b1a', 6); this.p.torno('luz', ...q, [[0.06, 0.03], [0.095, 0.26]], LUZ(5.5, 3.1, 1.15), 6); this.p.torno('metal', ...q, [[0.125, 0.26], [0.05, 0.36], [0.015, 0.4]], '#1d1b1a', 6); }

  // ── Estação ──
  janelao(a, luz) { const w = 0.95, y0 = 1.35, y1 = 3.35; this.vaos.push([a - w, a + w, y0, y1, 'vidro']); this.vidraca(a, w, y0, y1, 4, 5, '#2c3331', { luz, e: 0.05 }); this.cx('concreto', a - w - 0.14, a + w + 0.14, y0 - 0.13, y0, -0.12, 0.1, '#d8d2c6', { ch: 0.022 }); for (let i = 0; i < 17; i++) { const x = a - w - 0.17 + i * ((2 * w + 0.34) / 17); this.cx('tijoloLiso', x + 0.004, x + (2 * w + 0.34) / 17 - 0.004, y1, y1 + 0.24, -0.02, 0.028, ['#8c4a35', '#7a3f30', '#9b5740'][i % 3], { ch: 0.006 }); } }
  portaDupla(a, c) { const w = 0.78, h = 2.3; this.vaos.push([a - w, a + w, 0, h, 'metal']); this.moldura(a, w, 0, h, 0.08, 0.035, 'metal', '#3d4646', 0.01, true); for (const s of [-1, 1]) { const m = a + (s * w) / 2, f = w / 2 - 0.006; this.cx('metal', m - f, m + f, 0.02, h, -0.12, -0.075, c, { ch: 0.006 }); this.cx('metal', m - f + 0.08, m + f - 0.08, 0.2, 1.0, -0.075, -0.06, c, { ch: 0.014 }); this.plano('vidro', m - f + 0.1, m + f - 0.1, 1.25, 2.05, -0.073, '#ffffff', 0, [0, a, 0, 0.5]); this.cano([[a + s * 0.07, 0.95, -0.075], [a + s * 0.07, 0.95, -0.02], [a + s * 0.07, 1.25, -0.02], [a + s * 0.07, 1.25, -0.075]], 0.012, '#c7c9c6'); } this.cx('concreto', a - w - 0.2, a + w + 0.2, 0, 0.08, -0.1, 0.34, '#d8d2c6', { ch: 0.02 }); this.luminaria(a, h + 0.8, true); }
}
