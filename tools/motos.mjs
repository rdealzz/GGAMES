// Esculpe as motos: cada peça é um contorno lateral (z, y) com largura, vincos e quinas arredondadas.
// Uso: npm run motos [id...]   Eixos: frente = +z, cima = +y, esquerda do piloto = +x. Chão em y = 0.
import { writeFileSync } from 'node:fs';
import { box, cone, ell, polygonize } from './sdf.mjs';
import { empacota, simplifica } from './compacta.mjs';
import { MOTOS } from './motos_formas.mjs';

const { max, min, abs, sqrt, hypot, floor } = Math;
export const M = { tinta: 0, brilho: 1, fosco: 2, aluminio: 3, titanio: 4, dourado: 5, motor: 6, banco: 7, carbono: 8, farol: 9, lanterna: 10, pisca: 11, tinta2: 12, prata: 13, branco: 14, radiador: 15, borracha: 16, vermelho: 17, vidro: 18, painel: 19 };
const cl = (v, a, b) => (v < a ? a : v > b ? b : v), sst = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const smax = (a, b, k) => { if (k <= 0) return max(a, b); const h = max(k - abs(a - b), 0) / k; return max(a, b) + (h * h * k) / 4; };
const smin = (a, b, k) => -smax(-a, -b, k);

// Curva suave por pontos [t, v]
export function curva(p) {
  p = [...p].sort((a, b) => a[0] - b[0]); const n = p.length; if (n === 1) return () => p[0][1];
  const d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]);
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (t) => { if (t <= p[0][0]) return p[0][1]; if (t >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (t > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], s = (t - p[i][0]) / h, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * p[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * p[i + 1][1] + (s3 - s2) * h * m[i + 1]; };
}
// Largura em tabela: linhas por altura, colunas por z. { y0: [[z, w], ...], y1: ... }
export function largura(T) {
  if (typeof T === 'number') return () => T; if (typeof T === 'function') return T;
  const ys = Object.keys(T).map(Number).sort((a, b) => a - b), cs = ys.map((y) => curva(T[y]));
  if (ys.length === 1) return (z) => cs[0](z);
  return (z, y) => { const v = cs.map((c, i) => [ys[i], c(z)]); if (y <= ys[0]) return v[0][1]; if (y >= ys.at(-1)) return v.at(-1)[1]; return curva(v)(y); };
}
// Distância com sinal a um polígono (negativo dentro)
export function poli(p) {
  const n = p.length, x0 = p.map((q) => q[0]), y0 = p.map((q) => q[1]);
  return (x, y) => { let d = 1e9, s = 1; for (let i = 0, j = n - 1; i < n; j = i++) { const ex = x0[j] - x0[i], ey = y0[j] - y0[i], wx = x - x0[i], wy = y - y0[i], t = cl((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), bx = wx - ex * t, by = wy - ey * t; d = min(d, bx * bx + by * by); const c1 = y >= y0[i], c2 = y < y0[j], c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; } return s * sqrt(d); };
}
// Contorno com cantos suaves (Catmull-Rom fechado). Ponto com 3º valor 1 = canto vivo
export function suave(p, k = 5) {
  const o = [], n = p.length; for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n], t1 = b[2] ? [0, 0] : [(c[0] - a[0]) / 2, (c[1] - a[1]) / 2], t2 = c[2] ? [0, 0] : [(d[0] - b[0]) / 2, (d[1] - b[1]) / 2], L = hypot(c[0] - b[0], c[1] - b[1]);
    const lim = (t) => { const l = hypot(t[0], t[1]); return l > L ? [(t[0] * L) / l, (t[1] * L) / l] : t; }, A = lim(t1), B = lim(t2);
    for (let q = 0; q < k; q++) { const s = q / k, s2 = s * s, s3 = s2 * s, h1 = 2 * s3 - 3 * s2 + 1, h2 = s3 - 2 * s2 + s, h3 = -2 * s3 + 3 * s2, h4 = s3 - s2; o.push([h1 * b[0] + h2 * A[0] + h3 * c[0] + h4 * B[0], h1 * b[1] + h2 * A[1] + h3 * c[1] + h4 * B[1]]); }
  }
  return o;
}
// Vinco: a superfície sobe `h` do lado esquerdo da linha (no sentido dos pontos)
const vinco = ({ l, h, s = 0.012 }) => (z, y) => { let d = 1e9, g = 1; for (let i = 0; i < l.length - 1; i++) { const [ax, ay] = l[i], ex = l[i + 1][0] - ax, ey = l[i + 1][1] - ay, wx = z - ax, wy = y - ay, t = cl((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), q = hypot(wx - ex * t, wy - ey * t); if (q < d) { d = q; g = ex * wy - ey * wx > 0 ? 1 : -1; } } return h * sst(-s, s, d * g); };
const caixa2 = (p, m) => { const z = p.map((q) => q[0]), y = p.map((q) => q[1]); return [min(...z) - m, max(...z) + m, min(...y) - m, max(...y) + m]; };

// ── Peças. Cada uma devolve { mat, cell, lo, hi, prims, k } para o escultor ──
export const P = {
  // Volume cheio, dos dois lados. `oco` = espessura da casca; `abre(x,y,z)` negativo = parte removida
  solido({ p, w, r = 0.02, vincos = [], oco, abre, mat = M.tinta, cell = 0.006, liso = true, inteiro }) {
    const q = liso ? suave(p) : p, d2 = poli(q), W = largura(w), vs = vincos.map(vinco), [z0, z1, y0, y1] = caixa2(q, 0.03), f0 = (x, y, z) => { let l = W(z, y); for (const v of vs) l += v(z, y); return smax(d2(z, y), (abs(x) - l) * 0.86, r); };
    const f = oco || abre ? (x, y, z) => { let d = f0(x, y, z); if (oco) d = max(d, -(d + oco)); if (abre) d = smax(d, -abre(x, y, z), 0.004); return d; } : f0;
    let mw = 0; for (const a of q) mw = max(mw, W(a[0], a[1])); for (let z = z0; z < z1; z += 0.03) for (let y = y0; y < y1; y += 0.03) mw = max(mw, W(z, y)); mw += vincos.reduce((s, v) => s + abs(v.h), 0) + 0.03;
    return { mat, cell, lo: [inteiro ? -mw : 0, y0, z0], hi: [mw, y1, z1], prims: [{ f }], f0 };
  },
  // Chapa ou carenagem lateral: segue a superfície x(z, y) com meia espessura e
  chapa({ p, x, e = 0.006, r = 0.004, vincos = [], mat = M.tinta, cell = 0.005, liso = true, lado = 0, furos = [] }) {
    const q = liso ? suave(p) : p, d2 = poli(q), X = largura(x), vs = vincos.map(vinco), fs = furos.map((h) => poli(suave(h))), [z0, z1, y0, y1] = caixa2(q, 0.02), s0 = lado || 1;
    const f = (x_, y, z) => { let l = X(z, y); for (const v of vs) l += v(z, y); let d = d2(z, y); for (const h of fs) d = smax(d, -h(z, y), 0.006); return smax(d, (abs(x_ * s0 - l) - e) * 0.86, r); };
    let a = 9, b = 0; for (let z = z0; z < z1; z += 0.02) for (let y = y0; y < y1; y += 0.02) if (d2(z, y) < 0.02) { const v = X(z, y); a = min(a, v); b = max(b, v); } const vh = vincos.reduce((s, v) => s + abs(v.h), 0); a = a - e - 0.02; b = b + e + vh + 0.02; if (!lado) a = max(0, a);
    return { mat, cell, lo: [lado < 0 ? -b : a, y0, z0], hi: [lado < 0 ? -a : b, y1, z1], prims: [{ f }], solto: a > 0 || lado };
  },
  tubo({ p, r, mat = M.fosco, cell = 0.006, k = 0.004, inteiro }) {
    const R = (i) => (Array.isArray(r) ? r[i] : r), prims = p.slice(1).map((b, i) => ({ f: cone(p[i], b, R(i), R(i + 1)) })), m = max(...[].concat(r)) + 0.02, a = (i, s) => (s > 0 ? max : min)(...p.map((q) => q[i])) + s * m;
    return { mat, cell, k, lo: [inteiro ? a(0, -1) : max(0, a(0, -1)), a(1, -1), a(2, -1)], hi: [a(0, 1), a(1, 1), a(2, 1)], prims };
  },
  // Disco com eixo em x, quinas arredondadas
  disco({ c, r, h, q = 0.006, mat = M.motor, cell = 0.005, prims = [], aneis = 0, inteiro = true }) {
    const f = (x, y, z) => { const l = hypot(y - c[1], z - c[2]), rr = aneis ? 0.0035 * sst(0.3, 0.7, abs(((l / r) * aneis) % 1 - 0.5) * 2) : 0; return smax(l - r, abs(x - c[0]) - h - rr, q); };
    return { mat, cell, lo: [c[0] - h - 0.02, c[1] - r - 0.02, c[2] - r - 0.02].map((v, i) => (i || inteiro ? v : max(0, v))), hi: [c[0] + h + 0.02, c[1] + r + 0.02, c[2] + r + 0.02], prims: [{ f }, ...prims] };
  },
  caixa({ c, h, r = 0.01, rot, mat = M.fosco, cell = 0.006, inteiro }) { const m = hypot(...h) + 0.015, R = rot ? [m, m, m] : h.map((v) => v + 0.015); return { mat, cell, lo: c.map((v, i) => (i || inteiro ? v - R[i] : max(0, v - R[i]))), hi: c.map((v, i) => v + R[i]), prims: [{ f: box(c, h, r, rot) }] }; },
  bola({ c, r, mat = M.fosco, cell = 0.006, inteiro, corta }) { const e = ell(c, r); return { mat, cell, lo: c.map((v, i) => (i || inteiro ? v - r[i] - 0.015 : max(0, v - r[i] - 0.015))), hi: c.map((v, i) => v + r[i] + 0.015), prims: [{ f: corta ? (x, y, z) => smax(e(x, y, z), corta(x, y, z), 0.004) : e }] }; },
  // Recorta um desenho sobre a superfície de outra peça, um tiquinho para fora. vista: 'z' de frente (x, y), 'x' de lado (z, y)
  sobre(peca, { p, vista = 'x', sai = 0.0032, fundo = 0.007, mat, cell = 0.004, corta }) {
    const d2 = poli(suave(p)), f = (peca.prims[0].f), F = peca.f0 || f; const [a0, a1, b0, b1] = caixa2(p, 0.01), v = vista === 'z';
    return { mat, cell, lo: v ? [max(0, a0), b0, peca.lo[2]] : [peca.lo[0], b0, a0], hi: v ? [a1, b1, peca.hi[2]] : [peca.hi[0], b1, a1], prims: [{ f: (x, y, z) => { const s = F(x, y, z) - sai, d = smax(max(s, -(s + fundo)), v ? d2(abs(x), y) : d2(z, y), 0.003); return corta ? max(d, corta(x, y, z)) : d; } }] };
  },
  mola({ a, b, r = 0.03, n = 7, mat = M.vermelho, cell = 0.0045 }) { // amortecedor com mola
    const L = hypot(b[1] - a[1], b[2] - a[2]), uy = (b[1] - a[1]) / L, uz = (b[2] - a[2]) / L;
    return { mat, cell, lo: [a[0] - r - 0.02, min(a[1], b[1]) - r - 0.02, min(a[2], b[2]) - r - 0.02].map((v, i) => (i ? v : max(0, v))), hi: [a[0] + r + 0.02, max(a[1], b[1]) + r + 0.02, max(a[2], b[2]) + r + 0.02], prims: [{ f: (x, y, z) => { const t = (y - a[1]) * uy + (z - a[2]) * uz, l = hypot(x - a[0], (y - a[1]) * uz - (z - a[2]) * uy), an = Math.atan2(x - a[0], (y - a[1]) * uz - (z - a[2]) * uy) / 6.2832, q = (t / L) * n + an, e = abs(q - floor(q) - 0.5) * (L / n); return max(min(hypot(l - r + 0.005, e) - 0.006, l - r * 0.45), -t, t - L); } }] };
  },
  // Corrente: laço em volta de dois pinhões
  corrente({ a, ra, b, rb, x = 0.09, mat = M.titanio }) { const f = cone([0, a[1], a[0]], [0, b[1], b[0]], ra, rb), len = 0.0155; return { mat, cell: 0.0045, lo: [x - 0.02, min(a[1] - ra, b[1] - rb) - 0.02, min(a[0] - ra, b[0] - rb) - 0.02], hi: [x + 0.02, max(a[1] + ra, b[1] + rb) + 0.02, max(a[0] + ra, b[0] + rb) + 0.02], prims: [{ f: (x_, y, z) => max(abs(f(0, y, z)) - 0.0075 + 0.0018 * sst(0.3, 0.5, abs((((z * 0.98 + y * 0.2) / len) % 1 + 1) % 1 - 0.5)), abs(x_ - x) - 0.008) - 0.001 }] }; },
};
export const U = { smax, smin, sst, cl, box, cone, ell, poli, suave, curva, largura, max, min, abs, hypot, sqrt };

function esculpe(layers, { fator = 1 } = {}) {
  const out = { pos: [], normal: [], idx: [], mat: [], ao: [], si: [] };
  for (const L of layers) {
    const cell = L.cell * fator; let lo = [...L.lo]; const meia = lo[0] === 0; if (meia) lo[0] = -cell / 2;
    const m = polygonize({ prims: L.prims, k: L.k }, cell, lo, L.hi);
    if (!m.pos.length) { console.warn('peça vazia', L.nome || L.mat, L.lo, L.hi); continue; }
    if (meia) for (let i = 0; i < m.pos.length; i += 3) if (abs(m.pos[i]) < cell * 0.3) { m.pos[i] = 0; m.normal[i] = 0; }
    const s = simplifica({ pos: m.pos, normal: m.normal, idx: m.idx, mat: new Array(m.pos.length / 3).fill(0) }, fator > 1 ? 0.25 : L.alvo ?? 0.07, fator > 1 ? 0.012 : L.erro ?? 0.006), base = out.pos.length / 3;
    const usa = new Map(); for (const v of s.idx) { if (!usa.has(v)) { usa.set(v, base + usa.size); for (let k = 0; k < 3; k++) { out.pos.push(m.pos[v * 3 + k]); out.normal.push(m.normal[v * 3 + k]); } out.mat.push(L.mat); } out.idx.push(usa.get(v)); }
  }
  return out;
}
// Sombra das frestas: mede o que há em volta de cada ponto
function sombra(m, layers) {
  const fs = layers.map((L) => { const f = L.prims.length === 1 ? L.prims[0].f : (x, y, z) => { let d = 1e9; for (const p of L.prims) d = min(d, p.f(x, y, z)); return d; }; return { f, lo: L.lo, hi: L.hi, meia: L.lo[0] === 0 || L.espelha }; });
  for (let i = 0; i < m.pos.length; i += 3) {
    const [x, y, z] = m.pos.slice(i, i + 3), [a, b, c] = m.normal.slice(i, i + 3); let occ = 0; const S = 0.085, per = fs.filter((q) => { const X = q.meia ? abs(x) : x; return X > q.lo[0] - S && X < q.hi[0] + S && y > q.lo[1] - S && y < q.hi[1] + S && z > q.lo[2] - S && z < q.hi[2] + S; });
    for (let s = 1; s <= 5; s++) { const h = (s / 5) * S, px = x + a * h, py = y + b * h, pz = z + c * h; let d = 1e9; for (const q of per) d = min(d, q.f(q.meia ? abs(px) : px, py, pz)); occ += max(0, h - d) / h / 5; }
    m.ao.push(max(0.12, 1 - occ * 1.05));
  }
  return m;
}

const only = process.argv.slice(2);
if (process.argv[1]?.endsWith('motos.mjs')) for (const [id, faz] of Object.entries(MOTOS)) {
  if (only.length && !only.includes(id)) continue;
  const t = Date.now(), c = faz({ P, U, M }), achata = (l) => l.flat(3).filter(Boolean), G = Object.fromEntries(['corpo', 'lados', 'frente', 'bolha'].map((k) => [k, achata(c[k] || [])])), todas = [...G.corpo.map((l) => ({ ...l, espelha: true })), ...G.lados], F = G.frente.map((l) => ({ ...l, espelha: true })), RAP = process.env.RAPIDO ? 1.5 : 1;
  const all = {}; for (const [k, l] of Object.entries(G)) { const viz = k === 'frente' ? F : todas; if (!l.length) continue; all[k] = sombra(esculpe(l, { fator: RAP }), viz); if (k !== 'bolha') all[k + 'L'] = sombra(esculpe(l.filter((q) => q.longe !== false), { fator: 2.6 }), viz); }
  const gz = empacota(all, true); writeFileSync(new URL(`../src/assets/malhas/moto-${id}.bin`, import.meta.url), gz);
  console.log(id, Object.entries(all).map(([k, m]) => `${k} ${m.idx.length / 3}`).join(', '), 'triângulos;', (gz.length / 1024) | 0, 'KB', `(${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
