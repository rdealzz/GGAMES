import * as THREE from 'three';
import { deUmaVez } from './tempo.js';

// Junta peças simples numa malha só por material. Toda caixa pode ter a quina chanfrada: é na quina que a luz desenha o objeto.
const COR = new Map(), cor = (c) => { if (c.isColor) return [c.r, c.g, c.b]; let v = COR.get(c); if (!v) { const k = new THREE.Color(c); COR.set(c, (v = [k.r, k.g, k.b])); } return v; };
const EIXO = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export class Pecas {
  constructor() { this.m = {}; this.aux = [0, 0, 0, 0.6]; this.fino = 0; this.perto = 0; } // fino = não projeta sombra; perto = detalhe que some de longe
  soPerto(f) { this.fino++; this.perto++; f(); this.fino--; this.perto--; }
  semSombra(f) { this.fino++; f(); this.fino--; }
  /** Altura do topo da parede, semente das manchas e desgaste de tudo que vier depois */
  em(topo, sem = 0, des = 0.6) { this.aux = [topo, sem, 0, des]; return this; }
  lista(m) { return (this.m[m + (this.perto ? '|~' : this.fino ? '|' : '')] ??= { p: [], n: [], c: [], a: [], u: null }); }
  // Triângulo com normal por canto; vira sozinho para o lado das normais
  tri(L, a, na, b, nb, c, nc, k, x) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx;
    if (X * (na[0] + nb[0] + nc[0]) + Y * (na[1] + nb[1] + nc[1]) + Z * (na[2] + nb[2] + nc[2]) < 0) { let t = b; b = c; c = t; t = nb; nb = nc; nc = t; }
    L.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); L.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    for (let i = 0; i < 3; i++) { L.c.push(k[0], k[1], k[2]); L.a.push(x[0], x[1], x[2], x[3]); }
  }
  quad(m, a, b, c, d, n, co, deita = 0) { const L = this.lista(m), k = cor(co), x = [this.aux[0], this.aux[1], deita, this.aux[3]]; this.tri(L, a, n, b, n, c, n, k, x); this.tri(L, a, n, c, n, d, n, k, x); }
  /** ch = chanfro em metros; deita = 1 deita o desenho do material; des e fundo trocam o desgaste e a altura do topo */
  caixa(m, x0, y0, z0, x1, y1, z1, co, { ch = 0, deita = 0, aux, cola = null } = {}) {
    if (x1 < x0) [x0, x1] = [x1, x0]; if (z1 < z0) [z0, z1] = [z1, z0]; if (y1 < y0) [y0, y1] = [y1, y0];
    const L = this.lista(m), k = cor(co), x = aux || [this.aux[0], this.aux[1], deita, this.aux[3]], c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]; ch = ch < 0.0095 ? 0 : Math.min(ch, h[0] * 0.9, h[1] * 0.9, h[2] * 0.9); // quina miúda não aparece: fica reta
    const V = (s, f) => [0, 1, 2].map((i) => c[i] + s[i] * (i === f ? h[i] : h[i] - ch)), N = (s, f) => EIXO[f].map((v) => v * s[f]);
    for (let f = 0; f < 3; f++) for (const s of [-1, 1]) {
      if (f === 1 && s < 0 && y0 <= 0.001) continue; // embaixo, no chão, ninguém vê
      if (cola && cola[f] === -s) continue; // face encostada na parede
      const g = (f + 1) % 3, q = (f + 2) % 3, S = (u, v) => { const r = [0, 0, 0]; r[f] = s; r[g] = u; r[q] = v; return r; }, A = [S(-1, -1), S(1, -1), S(1, 1), S(-1, 1)].map((r) => V(r, f)), n = N(S(1, 1), f); this.tri(L, A[0], n, A[1], n, A[2], n, k, x); this.tri(L, A[0], n, A[2], n, A[3], n, k, x);
    }
    if (ch <= 0) return;
    for (let q = 0; q < 3; q++) { const f = (q + 1) % 3, g = (q + 2) % 3; for (const s of [-1, 1]) for (const t of [-1, 1]) { const S = (u) => { const r = [0, 0, 0]; r[f] = s; r[g] = t; r[q] = u; return r; }, a = V(S(-1), f), b = V(S(1), f), d = V(S(-1), g), e = V(S(1), g), n = N(S(1), f), o = N(S(1), g); this.tri(L, a, n, b, n, e, o, k, x); this.tri(L, a, n, e, o, d, o, k, x); } }
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) { const s = [a, b, d]; this.tri(L, V(s, 0), N(s, 0), V(s, 1), N(s, 1), V(s, 2), N(s, 2), k, x); }
  }
  /** Cano por uma lista de pontos */
  cano(m, pts, r, co, seg = 7) {
    const L = this.lista(m), k = cor(co), x = [this.aux[0], this.aux[1], 0, this.aux[3]], n = pts.length, V = pts.map((p) => new THREE.Vector3(...p)); let U = null, ant = null;
    for (let i = 0; i < n; i++) {
      const t = new THREE.Vector3().subVectors(V[Math.min(n - 1, i + 1)], V[Math.max(0, i - 1)]).normalize(); if (!U) U = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); U.addScaledVector(t, -U.dot(t)).normalize(); const W = new THREE.Vector3().crossVectors(t, U), anel = [];
      for (let j = 0; j <= seg; j++) { const a = (j / seg) * 6.28319, c = Math.cos(a), s = Math.sin(a), q = [U.x * c + W.x * s, U.y * c + W.y * s, U.z * c + W.z * s]; anel.push([[V[i].x + q[0] * r, V[i].y + q[1] * r, V[i].z + q[2] * r], q]); }
      if (ant) for (let j = 0; j < seg; j++) { const [a, b, c, d] = [ant[j], ant[j + 1], anel[j + 1], anel[j]]; this.tri(L, a[0], a[1], b[0], b[1], c[0], c[1], k, x); this.tri(L, a[0], a[1], c[0], c[1], d[0], d[1], k, x); }
      ant = anel;
    }
  }
  /** Peça torneada em volta de um eixo vertical: perfil = [[raio, altura], …] de baixo para cima */
  torno(m, x, y, z, perfil, co, seg = 20) {
    const L = this.lista(m), k = cor(co), X = [this.aux[0], this.aux[1], 0, this.aux[3]];
    for (let i = 0; i + 1 < perfil.length; i++) {
      const [r0, y0] = perfil[i], [r1, y1] = perfil[i + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l;
      for (let j = 0; j < seg; j++) { const P = [0, 1].map((q) => { const a = ((j + q) / seg) * 6.28319, s = Math.sin(a), c = Math.cos(a), n = [s * nr, ny, c * nr]; return [[x + s * r0, y + y0, z + c * r0], [x + s * r1, y + y1, z + c * r1], n]; }), [a, b] = P; if (r0 > 1e-4) this.tri(L, a[0], a[2], b[0], b[2], b[1], b[2], k, X); if (r1 > 1e-4) this.tri(L, a[0], a[2], b[1], b[2], a[1], a[2], k, X); }
    }
  }
  /** Geometria pronta do three.js, já no lugar */
  geo(m, g, co, { deita = 0 } = {}) {
    if (g.index) g = g.toNonIndexed(); const L = this.lista(m), k = cor(co), p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { L.p.push(p.getX(i), p.getY(i), p.getZ(i)); L.n.push(n.getX(i), n.getY(i), n.getZ(i)); L.c.push(k[0], k[1], k[2]); L.a.push(this.aux[0], this.aux[1], deita, this.aux[3]); }
  }
  /** Adesivo: pedaço do atlas de letreiros (u0, v0, u1, v1) */
  adesivo(a, b, c, d, n, uv, co = '#ffffff') { const L = this.lista('letra'); L.u ??= []; const k = cor(co), [u0, v0, u1, v1] = uv, P = [[a, u0, v0], [b, u1, v0], [c, u1, v1], [a, u0, v0], [c, u1, v1], [d, u0, v1]]; for (const [p, u, v] of P) { L.p.push(...p); L.n.push(...n); L.c.push(...k); L.a.push(...this.aux); L.u.push(u, v); } }
  // Folhagem: folhinhas soltas em volta de um centro
  folhas(R, x, y, z, rx, ry, rz, n, cores, tam = 0.1) {
    const L = this.lista('folha'); for (let i = 0; i < n; i++) {
      const a = R() * 6.283, b = Math.acos(2 * R() - 1), q = Math.cbrt(0.25 + 0.75 * R()), sx = Math.sin(b) * Math.cos(a), sy = Math.cos(b), sz = Math.sin(b) * Math.sin(a), c = [x + sx * rx * q, y + sy * ry * q, z + sz * rz * q], t = tam * (0.6 + 0.8 * R()), g = R() * 6.283, u = [Math.cos(g), (R() - 0.5) * 1.2, Math.sin(g)], w = [-u[2] * 0.55, 0.35 * (R() - 0.5), u[0] * 0.55];
      let n0 = [sx + (R() - 0.5) * 0.5, sy + 0.5, sz + (R() - 0.5) * 0.5]; const l = Math.hypot(...n0) || 1; n0 = n0.map((v) => v / l); const V = (p, s) => [c[0] + (u[0] * p + w[0] * s) * t, c[1] + (u[1] * p + w[1] * s) * t - p * p * t * 0.25, c[2] + (u[2] * p + w[2] * s) * t], k = cor(cores[Math.floor(R() * cores.length)]), f = (0.45 + 0.75 * q) * (0.8 + 0.4 * R()), K = k.map((v) => v * f);
      this.tri(L, V(-1, 0), n0, V(0, 1), n0, V(1, 0), n0, K, this.aux); this.tri(L, V(-1, 0), n0, V(1, 0), n0, V(0, -1), n0, K, this.aux);
    }
  }
  /** Uma malha por material, partida em pedaços de `lado` metros. Serve para peça solta e para o fundo; o cenário inteiro passa por vista.js */
  malhas(material, lado = 30) {
    const out = []; for (const [nome, L] of Object.entries(this.m)) {
      const m = nome.split('|')[0], some = nome.endsWith('~'), n = L.p.length / 9, G = new Map(), junto = n < 5000 && !some; for (let t = 0; t < n; t++) { const o = t * 9, k = junto ? 0 : Math.floor((L.p[o] + L.p[o + 3] + L.p[o + 6]) / 3 / lado + 0.5) * 1000 + Math.floor((L.p[o + 2] + L.p[o + 5] + L.p[o + 8]) / 3 / lado + 0.5); let g = G.get(k); if (!g) G.set(k, (g = [])); g.push(t); }
      for (const T of G.values()) { const o = new THREE.Mesh(deUmaVez(geometria(L, T, m === 'luz')), material(m)); o.castShadow = fazSombra(nome); o.receiveShadow = m !== 'luz'; o.name = m; out.push(o); }
    } return out;
  }
}
const SEM_SOMBRA = ['luz', 'vidro', 'letra', 'pintura', 'agua', 'jato', 'mato'];
export const fazSombra = (nome) => { const m = nome.split('|')[0]; return !nome.includes('|') && !SEM_SOMBRA.includes(m) && !m.startsWith('piso_'); };

// O que já está na placa de vídeo não precisa de cópia na memória do jogo
export const solta = (a) => a.onUpload(function () { this.array = null; });
const F16 = typeof Float16Array === 'undefined' ? null : Float16Array;
/** Junta os triângulos `T` da lista `L`, nessa ordem, numa geometria com índice: canto igual em tudo (lugar, normal, cor e desgaste) entra uma vez só */
export function* geometria(L, T, claro = false) {
  const N = T.length * 3, larg = 8 + (claro ? 2 : 0) + (L.u ? 2 : 0), buf = new ArrayBuffer(N * larg * 4), K = new Uint32Array(buf), F = new Float32Array(buf), I8 = new Int8Array(buf), U16 = new Uint16Array(buf), H16 = F16 && new F16(buf), idx = new Uint32Array(N), tab = new Int32Array(1 << Math.ceil(Math.log2(N * 1.6 + 2))).fill(-1), masc = tab.length - 1;
  let n = 0, k = 0, vez = 0; // cada canto vira uma linha de números em K; a tabela `tab` diz se já existe uma igual
  for (const t of T) { if (!(++vez & 4095)) yield; for (let v = t * 3; v < t * 3 + 3; v++) {
    const o = n * larg; K.fill(0, o, o + larg); for (let q = 0; q < 3; q++) { F[o + q] = L.p[v * 3 + q] || 0; I8[(o + 3) * 4 + q] = Math.round(L.n[v * 3 + q] * 127); }
    let e = o + 4; if (claro) for (let q = 0; q < 3; q++) F[e + q] = L.c[v * 3 + q]; else { for (let q = 0; q < 3; q++) U16[e * 2 + q] = Math.round(Math.min(1, L.c[v * 3 + q]) * 65535); U16[e * 2 + 3] = 65535; } e += claro ? 4 : 2;
    if (H16) for (let q = 0; q < 4; q++) H16[e * 2 + q] = L.a[v * 4 + q]; else for (let q = 0; q < 2; q++) { U16[e * 2 + q * 2] = THREE.DataUtils.toHalfFloat(L.a[v * 4 + q * 2]); U16[e * 2 + q * 2 + 1] = THREE.DataUtils.toHalfFloat(L.a[v * 4 + q * 2 + 1]); } e += 2;
    if (L.u) { F[e] = L.u[v * 2]; F[e + 1] = L.u[v * 2 + 1]; }
    let h = 2166136261; for (let q = 0; q < larg; q++) h = Math.imul(h ^ K[o + q], 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h = (h ^ (h >>> 13)) & masc;
    for (;;) { const j = tab[h]; if (j < 0) { tab[h] = n; idx[k++] = n++; break; } let q = 0; while (q < larg && K[j * larg + q] === K[o + q]) q++; if (q === larg) { idx[k++] = j; break; } h = (h + 1) & masc; }
  } }
  const p = new Float32Array(n * 3), no = new Int8Array(n * 4), c = claro ? new Float32Array(n * 3) : new Uint16Array(n * 4), a = F16 ? new F16(n * 4) : new Float32Array(n * 4), u = L.u && new Float32Array(n * 2), de = 4 + (claro ? 4 : 2);
  for (let i = 0; i < n; i++) { const o = i * larg; for (let q = 0; q < 3; q++) p[i * 3 + q] = F[o + q]; for (let q = 0; q < 3; q++) no[i * 4 + q] = I8[(o + 3) * 4 + q]; if (claro) for (let q = 0; q < 3; q++) c[i * 3 + q] = F[o + 4 + q]; else for (let q = 0; q < 4; q++) c[i * 4 + q] = U16[(o + 4) * 2 + q]; for (let q = 0; q < 4; q++) a[i * 4 + q] = F16 ? H16[(o + de) * 2 + q] : THREE.DataUtils.fromHalfFloat(U16[(o + de) * 2 + q]); if (u) { u[i * 2] = F[o + de + 2]; u[i * 2 + 1] = F[o + de + 3]; } }
  const g = new THREE.BufferGeometry(), hf = new THREE.BufferAttribute(a, 4); hf.isFloat16BufferAttribute = !!F16; g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(c, claro ? 3 : 4, !claro)); g.setAttribute('aux', hf); if (u) g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? idx : Uint16Array.from(idx), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); Object.values(g.attributes).forEach(solta); solta(g.index); return g;
}
/** Régua de uma fachada: a = ao longo da parede, y = altura, t = para fora */
export const regua = (fx, fz, base, ini) => { const P = (a, y, t) => (fx ? [base + fx * t, y, ini + a] : [ini + a, y, base + fz * t]); return { P, n: [fx, 0, fz], lado: [fx ? 0 : 1, 0, fx ? 1 : 0] }; };
