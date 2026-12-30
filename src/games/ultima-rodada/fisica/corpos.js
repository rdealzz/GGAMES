import { CONTATO, Posto, encontra } from './convexo.js';
import { planosDe } from './colisao.js';
import { G, PASSO_CORPOS, materia } from './materiais.js';

// Corpos rígidos: caixas, tambores, pneus, portas e armas largadas. Impulsos em sequência, contato que se lembra do passo anterior e sono para o que parou.
const VOLTAS = 7, ALIVIO = 3, FOLGA = 0.004, VMAX = 15, WMAX = 22;
let ID = 1e6;

export class Rigido {
  /** massa em quilos, inercia nos três eixos da forma (kg·m²). `dono` é livre para quem cria */
  constructor(forma, { feito = 'madeira', massa = 10, inercia, x = 0, y = 0, z = 0, giro = 0, tipo = '' }) {
    Object.assign(this, { id: ++ID, forma, feito, massa, tipo, corpo: this, vaza: false, reto: false, vez: 0, levou: 0, raio: forma.raio, dorme: true, quieto: 0, porta: null, some: false, planos: null, velho: true });
    this.im = 1 / massa; this.ii = inercia.map((i) => 1 / i); this.c = { x, y, z }; this.q = [0, Math.sin(giro / 2), 0, Math.cos(giro / 2)]; this.v = { x: 0, y: 0, z: 0 }; this.w = { x: 0, y: 0, z: 0 };
    this.R = new Float64Array(9); this.I = new Float64Array(6); this.p = new Posto(forma); this.min = this.p.min; this.max = this.p.max; this.ac = { x, y, z }; this.aq = [...this.q]; this.casa = { x, y, z, q: [...this.q] }; this.viz = []; this.vb = new Float64Array(6); this.coloca();
  }
  volta() { const h = this.casa; this.c.x = h.x; this.c.y = h.y; this.c.z = h.z; for (let i = 0; i < 4; i++) this.q[i] = h.q[i]; this.v.x = this.v.y = this.v.z = this.w.x = this.w.y = this.w.z = 0; this.dorme = true; this.quieto = 0; if (this.porta) this.porta.a = 0; this.guarda(); this.coloca(); this.mexeu = true; }
  guarda() { const { c, ac, q, aq } = this; ac.x = c.x; ac.y = c.y; ac.z = c.z; aq[0] = q[0]; aq[1] = q[1]; aq[2] = q[2]; aq[3] = q[3]; }
  /** Matriz, inércia no mundo e vértices, a partir de c e q */
  coloca() {
    const [x, y, z, w] = this.q, R = this.R, I = this.I, [a, b, c] = this.ii;
    R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y); R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x); R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y);
    if (this.porta) { I.fill(0); I[3] = b; } else { I[0] = R[0] * R[0] * a + R[1] * R[1] * b + R[2] * R[2] * c; I[1] = R[0] * R[3] * a + R[1] * R[4] * b + R[2] * R[5] * c; I[2] = R[0] * R[6] * a + R[1] * R[7] * b + R[2] * R[8] * c; I[3] = R[3] * R[3] * a + R[4] * R[4] * b + R[5] * R[5] * c; I[4] = R[3] * R[6] * a + R[4] * R[7] * b + R[5] * R[8] * c; I[5] = R[6] * R[6] * a + R[7] * R[7] * b + R[8] * R[8] * c; }
    this.p.poe(this.c, R); this.velho = true;
  }
  /** Planos para gente e bala: só se refazem quando alguém pergunta */
  atualiza() { if (this.velho) { this.planos = planosDe(this.p, false); this.velho = false; } }
  acorda() { if (!this.dorme) return; this.dorme = false; this.quieto = 0; for (const b of this.viz) b.acorda(); }
  vx(x, y, z) { return this.dorme ? 0 : this.v.x + this.w.y * (z - this.c.z) - this.w.z * (y - this.c.y); }
  vy(x, y, z) { return this.dorme ? 0 : this.v.y + this.w.z * (x - this.c.x) - this.w.x * (z - this.c.z); }
  vz(x, y, z) { return this.dorme ? 0 : this.v.z + this.w.x * (y - this.c.y) - this.w.y * (x - this.c.x); }
  /** Quanto um ponto cede a um empurrão na direção n (o inverso da massa que se sente ali) */
  inerte(x, y, z, nx, ny, nz) { const a = x - this.c.x, b = y - this.c.y, c = z - this.c.z, u = b * nz - c * ny, v = c * nx - a * nz, w = a * ny - b * nx, I = this.I; return (this.porta ? 0 : this.im) + u * (I[0] * u + I[1] * v + I[2] * w) + v * (I[1] * u + I[3] * v + I[4] * w) + w * (I[2] * u + I[4] * v + I[5] * w); }
  /** Impulso em N·s aplicado no ponto (x, y, z) */
  impulso(jx, jy, jz, x = this.c.x, y = this.c.y, z = this.c.z) {
    this.acorda(); this.quieto = 0; bate(this, jx, jy, jz, x - this.c.x, y - this.c.y, z - this.c.z, 1); this.limita();
  }
  limita() { const { v, w } = this, a = Math.hypot(v.x, v.y, v.z), b = Math.hypot(w.x, w.y, w.z); if (a > VMAX) { const k = VMAX / a; v.x *= k; v.y *= k; v.z *= k; } if (b > WMAX) { const k = WMAX / b; w.x *= k; w.y *= k; w.z *= k; } }
}
function bate(b, x, y, z, rx, ry, rz, s) {
  if (!b.porta) { const m = b.im * s; b.v.x += x * m; b.v.y += y * m; b.v.z += z * m; } const u = (ry * z - rz * y) * s, v = (rz * x - rx * z) * s, w = (rx * y - ry * x) * s, I = b.I; b.w.x += I[0] * u + I[1] * v + I[2] * w; b.w.y += I[1] * u + I[3] * v + I[4] * w; b.w.z += I[2] * u + I[4] * v + I[5] * w;
}

// Um par que se toca, com os impulsos do passo anterior: a pilha já começa quase resolvida
class Par {
  constructor() { this.a = this.b = null; this.n = 0; this.vez = 0; this.nx = this.ny = this.nz = 0; this.p = new Float64Array(32); this.j = new Float64Array(24); this.m = new Float64Array(24); this.alvo = new Float64Array(8); this.fim = new Float64Array(8); this.t = new Float64Array(6); this.mi = 0; }
  toma(C, dt, b) { // b: corpo do outro lado, ou null se é parede ou alguém dormindo
    const { p, j, m, t, alvo } = this, a = this.a, velho = VP, vj = VJ, vn = this.n; velho.set(p); vj.set(j); this.n = C.n; const nx = (this.nx = C.x), ny = (this.ny = C.y), nz = (this.nz = C.z); p.set(C.p);
    // Dois eixos no plano do contato, para o atrito
    if (Math.abs(nx) > 0.7) { const l = Math.hypot(nx, ny); t[0] = -ny / l; t[1] = nx / l; t[2] = 0; } else { const l = Math.hypot(ny, nz); t[0] = 0; t[1] = -nz / l; t[2] = ny / l; } t[3] = ny * t[2] - nz * t[1]; t[4] = nz * t[0] - nx * t[2]; t[5] = nx * t[1] - ny * t[0];
    for (let i = 0; i < C.n; i++) {
      const x = p[i * 4], y = p[i * 4 + 1], z = p[i * 4 + 2], f = p[i * 4 + 3]; let k = -1, d = 0.0025; for (let o = 0; o < vn; o++) { const q = (velho[o * 4] - x) ** 2 + (velho[o * 4 + 1] - y) ** 2 + (velho[o * 4 + 2] - z) ** 2; if (q < d) { d = q; k = o; } }
      for (let e = 0; e < 3; e++) { const X = e ? t[e * 3 - 3] : nx, Y = e ? t[e * 3 - 2] : ny, Z = e ? t[e * 3 - 1] : nz; j[i * 3 + e] = k < 0 ? 0 : vj[k * 3 + e] * 0.9; m[i * 3 + e] = 1 / (a.inerte(x, y, z, X, Y, Z) + (b ? b.inerte(x, y, z, X, Y, Z) : 0) + 1e-9); }
      const u = -this.rel(b, x, y, z, nx, ny, nz); this.fim[i] = u > 1 ? u * this.quique : Math.min(0, f / dt); alvo[i] = Math.max(this.fim[i], f < 0 ? f / dt : Math.min(1.6, (0.2 / dt) * Math.max(0, f - FOLGA)));
    }
  }
  // Separado de `toma`: a batida se mede com a velocidade de chegada, antes de qualquer impulso
  aquece() { for (let i = 0, j = this.j; i < this.n; i++) this.da(this.solto, i, j[i * 3], j[i * 3 + 1], j[i * 3 + 2]); }
  rel(b, x, y, z, nx, ny, nz) { const a = this.a; return ((b ? b.vx(x, y, z) : 0) - a.vx(x, y, z)) * nx + ((b ? b.vy(x, y, z) : 0) - a.vy(x, y, z)) * ny + ((b ? b.vz(x, y, z) : 0) - a.vz(x, y, z)) * nz; }
  da(b, i, n, u, v) { const { a, p, t } = this, x = this.nx * n + t[0] * u + t[3] * v, y = this.ny * n + t[1] * u + t[4] * v, z = this.nz * n + t[2] * u + t[5] * v, X = p[i * 4], Y = p[i * 4 + 1], Z = p[i * 4 + 2]; bate(a, x, y, z, X - a.c.x, Y - a.c.y, Z - a.c.z, -1); if (b) bate(b, x, y, z, X - b.c.x, Y - b.c.y, Z - b.c.z, 1); }
  resolve(alvo) {
    const b = this.solto, { p, j, m, t } = this;
    for (let i = 0; i < this.n; i++) {
      const x = p[i * 4], y = p[i * 4 + 1], z = p[i * 4 + 2], k = i * 3;
      let u = j[k + 1] - this.rel(b, x, y, z, t[0], t[1], t[2]) * m[k + 1], v = j[k + 2] - this.rel(b, x, y, z, t[3], t[4], t[5]) * m[k + 2]; const lim = this.mi * j[k], l = Math.hypot(u, v); if (l > lim) { const f = l > 0 ? lim / l : 0; u *= f; v *= f; }
      this.da(b, i, 0, u - j[k + 1], v - j[k + 2]); j[k + 1] = u; j[k + 2] = v;
      const n = Math.max(0, j[k] - (this.rel(b, x, y, z, this.nx, this.ny, this.nz) - alvo[i]) * m[k]); this.da(b, i, n - j[k], 0, 0); j[k] = n;
    }
  }
}
const VP = new Float64Array(32), VJ = new Float64Array(24);

export class Corpos {
  constructor(C) { this.C = C; this.lista = C.moveis; this.pares = new Map(); this.livres = []; this.ativos = []; this.vez = 0; this.perto = []; this.batida = null; }
  poe(b) { this.lista.push(b); return b; }
  tira(b) { const i = this.lista.indexOf(b); if (i >= 0) this.lista.splice(i, 1); for (const v of b.viz) { const k = v.viz.indexOf(b); if (k >= 0) v.viz.splice(k, 1); v.acorda(); } }
  par(a, b, chave) {
    const n = encontra(a.p, b.p); if (!n) return; let P = this.pares.get(chave); if (!P) { P = this.livres.pop() || new Par(); P.n = 0; this.pares.set(chave, P); } P.a = a; P.b = b.corpo; P.vez = this.vez;
    const x = materia(a.feito), y = materia(b.feito); P.mi = Math.sqrt(x.atrito * y.atrito) * (b.corpo ? 0.85 : 0.75); P.quique = Math.sqrt(x.quique * y.quique) * 0.7; P.solto = P.b && !P.b.dorme ? P.b : null;
    const nx = CONTATO.x, ny = CONTATO.y, nz = CONTATO.z, X = CONTATO.p[0], Y = CONTATO.p[1], Z = CONTATO.p[2], forte = -(((P.solto?.vx(X, Y, Z) || 0) - a.vx(X, Y, Z)) * nx + ((P.solto?.vy(X, Y, Z) || 0) - a.vy(X, Y, Z)) * ny + ((P.solto?.vz(X, Y, Z) || 0) - a.vz(X, Y, Z)) * nz);
    if (P.b && !P.solto && forte * a.massa > 0.25 * P.b.massa) { P.b.acorda(); P.solto = P.b; this.novos = true; }
    if (forte > 1.2 && P.n === 0) this.batida?.(a, forte, X, Y, Z, b.feito);
    P.toma(CONTATO, PASSO_CORPOS, P.solto);
  }
  /** Um passo fixo de PASSO_CORPOS */
  passo() {
    const dt = PASSO_CORPOS, L = this.lista, A = this.ativos; this.vez++; A.length = 0; for (const b of L) if (!b.dorme) A.push(b); if (!A.length) { if (this.pares.size) { for (const P of this.pares.values()) this.livres.push(P); this.pares.clear(); } return; }
    for (const b of A) {
      b.guarda(); b.mexeu = true; const { v, w } = b;
      if (b.porta) { const P = b.porta; w.x = w.z = 0; w.y += (-P.mola * P.a - P.freio * w.y) * dt; continue; } // dobradiça de vaivém: a mola traz de volta
      v.y -= G * dt; const k = 1 - 0.05 * dt, r = 1 - 0.35 * dt; v.x *= k; v.y *= k; v.z *= k; w.x *= r; w.y *= r; w.z *= r;
    }
    // Quem encosta em quem. Durante a busca um corpo pode acordar outro, que entra na conta no mesmo passo
    for (let i = 0; i < A.length; i++) {
      const a = A[i], m = a.min, M = a.max, f = 0.02;
      if (!a.porta) for (const s of this.C.perto(m.x - f, m.y - f, m.z - f, M.x + f, M.y + f, M.z + f, this.perto, false)) this.par(a, s, a.id * 4e6 + s.id);
      for (const b of L) if (b !== a && (b.dorme || b.id > a.id) && !(a.porta && b.porta)) this.par(a, b, a.id * 4e6 + b.id);
      if (this.novos) { this.novos = false; for (const b of L) if (!b.dorme && !A.includes(b)) { b.guarda(); b.mexeu = true; A.push(b); } }
    }
    for (const [k, P] of this.pares) if (P.vez !== this.vez) { this.pares.delete(k); this.livres.push(P); } else P.aquece();
    for (let i = 0; i < VOLTAS; i++) for (const P of this.pares.values()) P.resolve(P.alvo);
    // A velocidade que desafunda serve só para andar neste passo. Depois ela é retirada: sem isso a pilha ganha energia do nada e treme
    for (const b of A) { const { v, w, vb } = b; vb[0] = v.x; vb[1] = v.y; vb[2] = v.z; vb[3] = w.x; vb[4] = w.y; vb[5] = w.z; } for (let i = 0; i < ALIVIO; i++) for (const P of this.pares.values()) P.resolve(P.fim);
    for (const b of A) b.viz.length = 0; for (const P of this.pares.values()) if (P.b) { if (!P.a.viz.includes(P.b)) P.a.viz.push(P.b); if (!P.b.viz.includes(P.a)) P.b.viz.push(P.a); }
    for (const b of A) {
      b.limita(); const { c, v, w, q } = b;
      if (b.porta) { const P = b.porta; P.a += w.y * dt; if (Math.abs(P.a) > P.max) { P.a = Math.sign(P.a) * P.max; w.y *= -0.25; } const g = P.zero + P.a; q[0] = q[2] = 0; q[1] = Math.sin(g / 2); q[3] = Math.cos(g / 2); if (Math.abs(P.a) < 0.012 && Math.abs(w.y) < 0.05) { P.a = 0; q[1] = Math.sin(P.zero / 2); q[3] = Math.cos(P.zero / 2); w.y = 0; b.quieto = 9; } b.coloca(); if (b.quieto > 8) { b.guarda(); b.dorme = true; } continue; }
      c.x += b.vb[0] * dt; c.y += b.vb[1] * dt; c.z += b.vb[2] * dt; const [x, y, z, o] = q, h = dt / 2, wx = b.vb[3], wy = b.vb[4], wz = b.vb[5]; q[0] += h * (wx * o + wy * z - wz * y); q[1] += h * (wy * o + wz * x - wx * z); q[2] += h * (wz * o + wx * y - wy * x); q[3] -= h * (wx * x + wy * y + wz * z); const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l;
      b.coloca(); if (c.y < -2.5) { b.volta(); continue; }
      const e = v.x * v.x + v.y * v.y + v.z * v.z + (w.x * w.x + w.y * w.y + w.z * w.z) * b.raio * b.raio; if (e < 0.012) b.quieto += dt; else b.quieto = Math.max(0, b.quieto - dt * 3);
      if (b.quieto > 0.45 && b.viz.length === 0 && this.apoiado(b)) this.deita(b); else if (b.quieto > 0.45 && b.viz.every((o) => o.dorme || o.quieto > 0.45)) this.deita(b);
    }
  }
  apoiado(b) { for (const P of this.pares.values()) if (P.a === b || P.b === b) return true; return false; }
  deita(b) { b.dorme = true; b.v.x = b.v.y = b.v.z = b.w.x = b.w.y = b.w.z = 0; b.guarda(); }
}

/** Fábrica: inércia de caixa e de cilindro em pé */
export const inerciaCaixa = (m, w, h, d) => [(m / 12) * (h * h + d * d), (m / 12) * (w * w + d * d), (m / 12) * (w * w + h * h)];
export const inerciaTambor = (m, r, h) => [(m / 12) * (3 * r * r + h * h), (m / 2) * r * r, (m / 12) * (3 * r * r + h * h)];
