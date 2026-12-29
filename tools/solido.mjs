// Peças usinadas descritas por distância, em milímetros: perfis com cantos arredondados, furos, frisos e chanfros.
// Eixos: -Z é a frente do cano, +Y para cima, +X para a direita.
import { box as caixaM, noise } from './sdf.mjs';
export { noise };
const { sqrt, abs, max, min, cos, sin, PI, hypot } = Math;
const fora = (b, x, y, z) => max(b[0] - x, x - b[3], b[1] - y, y - b[4], b[2] - z, z - b[5]);
const caixaDe = (l) => l.reduce((a, f) => [min(a[0], f.bb[0]), min(a[1], f.bb[1]), min(a[2], f.bb[2]), max(a[3], f.bb[3]), max(a[4], f.bb[4]), max(a[5], f.bb[5])], [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
const com = (f, bb) => ((f.bb = bb), f);

// ---- desenhos em 2D
/** Polígono [u, v, raio do canto]; vira uma grade de distâncias para ser rápido */
export function pol(pts, passo = 0.5) {
  const P = [], n = pts.length;
  pts.forEach(([u, v, r = 0], i) => {
    if (!r) return P.push([u, v]);
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = hypot(a[0] - u, a[1] - v), lb = hypot(b[0] - u, b[1] - v), A = [(a[0] - u) / la, (a[1] - v) / la], B = [(b[0] - u) / lb, (b[1] - v) / lb], c = A[0] * B[0] + A[1] * B[1], h = Math.acos(max(-1, min(1, c))) / 2;
    const t = min(r / Math.tan(h), la * 0.49, lb * 0.49), R = t * Math.tan(h), m = hypot(A[0] + B[0], A[1] + B[1]) || 1, k = R / sin(h), C = [u + ((A[0] + B[0]) / m) * k, v + ((A[1] + B[1]) / m) * k], s = Math.atan2(v + A[1] * t - C[1], u + A[0] * t - C[0]); let e = Math.atan2(v + B[1] * t - C[1], u + B[0] * t - C[0]); while (e - s > PI) e -= 2 * PI; while (e - s < -PI) e += 2 * PI;
    const q = max(2, Math.ceil(abs(e - s) / 0.22)); for (let j = 0; j <= q; j++) { const w = s + ((e - s) * j) / q; P.push([C[0] + cos(w) * R, C[1] + sin(w) * R]); }
  });
  return grade(P, passo);
}
/** Curva lisa que passa pelos pontos */
export function curva(pts, q = 10, passo = 0.5) {
  const n = pts.length, P = []; for (let i = 0; i < n; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]); for (let j = 0; j < q; j++) { const t = j / q, t2 = t * t, t3 = t2 * t; P.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3))); } } return grade(P, passo);
}
function grade(P, s) {
  let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (const [u, v] of P) { u0 = min(u0, u); v0 = min(v0, v); u1 = max(u1, u); v1 = max(v1, v); }
  const m = 9, U = u0 - m, V = v0 - m, nu = Math.ceil((u1 - u0 + 2 * m) / s) + 2, nv = Math.ceil((v1 - v0 + 2 * m) / s) + 2, G = new Float32Array(nu * nv), n = P.length;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const u = U + i * s, v = V + j * s; let d = 1e18, den = false; for (let a = 0, b = n - 1; a < n; b = a++) { const A = P[a], B = P[b], ex = B[0] - A[0], ey = B[1] - A[1], wx = u - A[0], wy = v - A[1], t = max(0, min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1))), x = wx - ex * t, y = wy - ey * t; d = min(d, x * x + y * y); if (A[1] > v !== B[1] > v && u < ((B[0] - A[0]) * (v - A[1])) / (B[1] - A[1]) + A[0]) den = !den; } G[j * nu + i] = den ? -sqrt(d) : sqrt(d); }
  const f = (u, v) => { let a = (u - U) / s, b = (v - V) / s, e = 0; if (a < 0) { e += a * a; a = 0; } else if (a > nu - 1.001) { const q = a - nu + 1.001; e += q * q; a = nu - 1.001; } if (b < 0) { e += b * b; b = 0; } else if (b > nv - 1.001) { const q = b - nv + 1.001; e += q * q; b = nv - 1.001; } const i = a | 0, j = b | 0, x = a - i, y = b - j, k = j * nu + i, d = (G[k] * (1 - x) + G[k + 1] * x) * (1 - y) + (G[k + nu] * (1 - x) + G[k + nu + 1] * x) * y; return e ? d + sqrt(e) * s : d; };
  f.b2 = [u0, v0, u1, v1]; return f;
}
export const sub2 = (a, b) => { const f = (u, v) => max(a(u, v), -b(u, v)); f.b2 = a.b2; return f; };
export const mais2 = (...l) => { const f = (u, v) => { let d = 1e9; for (const g of l) d = min(d, g(u, v)); return d; }; f.b2 = [min(...l.map((g) => g.b2[0])), min(...l.map((g) => g.b2[1])), max(...l.map((g) => g.b2[2])), max(...l.map((g) => g.b2[3]))]; return f; };
/** Oblongo: fenda de pontas redondas entre dois pontos */
export const oblongo = (u0, v0, u1, v1, r) => { const ex = u1 - u0, ey = v1 - v0, l = ex * ex + ey * ey || 1, f = (u, v) => { const t = max(0, min(1, ((u - u0) * ex + (v - v0) * ey) / l)); return hypot(u - u0 - ex * t, v - v0 - ey * t) - r; }; f.b2 = [min(u0, u1) - r, min(v0, v1) - r, max(u0, u1) + r, max(v0, v1) + r]; return f; };
export const ret2 = (u, v, w, h, r = 0) => { const f = (a, b) => { const x = abs(a - u) - w / 2 + r, y = abs(b - v) - h / 2 + r; return hypot(max(x, 0), max(y, 0)) + min(max(x, y), 0) - r; }; f.b2 = [u - w / 2, v - h / 2, u + w / 2, v + h / 2]; return f; };
export const circ = (u, v, r) => oblongo(u, v, u, v, r);

// ---- do desenho para a peça
const junta = (a, b, r) => { a += r; b += r; return min(max(a, b), 0) + (a > 0 && b > 0 ? sqrt(a * a + b * b) : max(a, b, 0)) - r; };
/** Desenho visto de lado (z, y) com largura w; r arredonda as bordas */
export const lado = (s, w, r = 1, x0 = 0) => com((x, y, z) => junta(s(z, y), abs(x - x0) - w / 2, r), [x0 - w / 2, s.b2[1], s.b2[0], x0 + w / 2, s.b2[3], s.b2[2]]);
/** Desenho visto de frente (x, y), de z0 a z1 */
export const frente = (s, z0, z1, r = 1) => com((x, y, z) => junta(s(x, y), abs(z - (z0 + z1) / 2) - (z1 - z0) / 2, r), [s.b2[0], s.b2[1], z0, s.b2[2], s.b2[3], z1]);
/** Desenho visto de cima (x, z), de y0 a y1 */
export const topo = (s, y0, y1, r = 1) => com((x, y, z) => junta(s(x, z), abs(y - (y0 + y1) / 2) - (y1 - y0) / 2, r), [s.b2[0], y0, s.b2[1], s.b2[2], y1, s.b2[3]]);
/** Peça de torno: perfil [z, raio] em volta do eixo (x0, y0) */
export const torno = (pts, y0, x0 = 0, passo = 0.4) => { const z0 = min(...pts.map((p) => p[0])), z1 = max(...pts.map((p) => p[0])), R = max(...pts.map((p) => p[1])), s = pol([[pts[0][0], -6], ...pts, [pts[pts.length - 1][0], -6]], passo); return com((x, y, z) => s(z, hypot(x - x0, y - y0)), [x0 - R, y0 - R, z0, x0 + R, y0 + R, z1]); };
/** Cilindro entre dois pontos, com borda arredondada */
export const cil = (a, b, r, q = 0.8) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = hypot(...d), n = d.map((v) => v / L); return com((x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = px * n[0] + py * n[1] + pz * n[2], h = sqrt(max(0, px * px + py * py + pz * pz - t * t)); return junta(h - r, abs(t - L / 2) - L / 2, q); }, [0, 1, 2].map((i) => min(a[i], b[i]) - r).concat([0, 1, 2].map((i) => max(a[i], b[i]) + r))); };
export const bola = (c, r) => com((x, y, z) => { const a = Array.isArray(r) ? r : [r, r, r], X = x - c[0], Y = y - c[1], Z = z - c[2], k0 = hypot(X / a[0], Y / a[1], Z / a[2]), k1 = hypot(X / a[0] ** 2, Y / a[1] ** 2, Z / a[2] ** 2); return k1 < 1e-9 ? -min(...a) : (k0 * (k0 - 1)) / k1; }, (Array.isArray(r) ? r : [r, r, r]).map((v, i) => c[i] - v).concat((Array.isArray(r) ? r : [r, r, r]).map((v, i) => c[i] + v)));
/** Bloco: centro, tamanho inteiro, raio das bordas, giro */
export const bloco = (c, t, r = 1, giro) => { const q = hypot(...t) / 2, h = t.map((v) => v / 2); return com(caixaM(c, h, min(r, ...h), giro), giro ? [0, 1, 2].map((i) => c[i] - q).concat([0, 1, 2].map((i) => c[i] + q)) : [0, 1, 2].map((i) => c[i] - h[i]).concat([0, 1, 2].map((i) => c[i] + h[i]))); };

// ---- operações
/** Junta com solda de raio k */
export const U = (k, ...l) => { l = l.flat(); return com((x, y, z) => { let d = 1e9; for (const f of l) { if (fora(f.bb, x, y, z) > d + k) continue; const e = f(x, y, z); if (k > 0) { const h = max(k - abs(d - e), 0) / k; d = min(d, e) - (h * h * k) / 4; } else if (e < d) d = e; } return d; }, caixaDe(l)); };
/** Tira de `a` tudo o que vem depois */
export const S = (a, k, ...l) => { l = l.flat(); return com((x, y, z) => { let d = a(x, y, z); for (const f of l) { if (fora(f.bb, x, y, z) > k + 0.5) continue; const e = -f(x, y, z); if (k > 0) { const h = max(k - abs(d - e), 0) / k; d = max(d, e) + (h * h * k) / 4; } else if (e > d) d = e; } return d; }, a.bb); };
export const I = (a, b, k = 0.6) => com((x, y, z) => { const d = a(x, y, z), e = b(x, y, z), h = k > 0 ? max(k - abs(d - e), 0) / k : 0; return max(d, e) + (h * h * k) / 4; }, a.bb.map((v, i) => (i < 3 ? max(v, b.bb[i]) : min(v, b.bb[i]))));
/** Repete ao longo do cano: n cópias de f a cada dz */
export const rep = (f, dz, n) => { const b = f.bb.slice(); if (dz > 0) b[5] += dz * (n - 1); else b[2] += dz * (n - 1); const c = (f.bb[2] + f.bb[5]) / 2; return com((x, y, z) => { const i = max(0, min(n - 1, Math.round((z - c) / dz))); return f(x, y, z - i * dz); }, b); };
/** Mesma peça dos dois lados */
export const dois = (f) => com((x, y, z) => f(abs(x), y, z), [-f.bb[3], f.bb[1], f.bb[2], f.bb[3], f.bb[4], f.bb[5]]);
/** Gira em volta do eixo do cano (y0): n cópias */
export const roda = (f, n, y0, x0 = 0, a0 = 0) => { const R = max(...[0, 3].flatMap((i) => [1, 4].map((j) => hypot(f.bb[i] - x0, f.bb[j] - y0)))); return com((x, y, z) => { const r = hypot(x - x0, y - y0), p = (2 * PI) / n; let a = Math.atan2(y - y0, x - x0) - a0; a -= Math.round(a / p) * p; return f(x0 + cos(a) * r, y0 + sin(a) * r, z); }, [x0 - R, y0 - R, f.bb[2], x0 + R, y0 + R, f.bb[5]]); };
export const move = (f, d, giro = 0, c = [0, 0, 0]) => { // giro em volta de X
  const C = cos(giro), Q = sin(giro), b = f.bb, q = giro ? hypot(b[4] - b[1], b[5] - b[2]) : 0, m = [(b[1] + b[4]) / 2, (b[2] + b[5]) / 2], my = c[1] + (m[0] - c[1]) * C - (m[1] - c[2]) * Q, mz = c[2] + (m[0] - c[1]) * Q + (m[1] - c[2]) * C;
  return com((x, y, z) => { x -= d[0]; y -= d[1] + c[1]; z -= d[2] + c[2]; return f(x, c[1] + y * C + z * Q, c[2] - y * Q + z * C); }, giro ? [b[0] + d[0], my - q / 2 + d[1], mz - q / 2 + d[2], b[3] + d[0], my + q / 2 + d[1], mz + q / 2 + d[2]] : b.map((v, i) => v + d[i % 3]));
};
/** Estica (d > 0) ou encurta (d < 0) a peça para a frente a partir de z0, repetindo ou pulando o corte daquele ponto */
export const estica = (f, z0, d) => { const b = f.bb.slice(); if (b[2] < z0) b[2] -= d; return com((x, y, z) => f(x, y, z > z0 ? z : d > 0 ? min(z0, z + d) : z + d), b); };
export const incha = (f, r) => com((x, y, z) => f(x, y, z) - r, f.bb.map((v, i) => (i < 3 ? v - r : v + r)));
export const casca = (f, e) => com((x, y, z) => max(f(x, y, z), -f(x, y, z) - e), f.bb);
/** Relevo somado à superfície: g(x, y, z) em milímetros, positivo para fora */
export const relevo = (f, g, m = 1.5) => com((x, y, z) => { const d = f(x, y, z); return abs(d) < 4 ? d - g(x, y, z) : d; }, f.bb.map((v, i) => (i < 3 ? v - m : v + m)));

// ---- da peça para a malha: guarda também onde gasta (quina) e onde junta sujeira (canto)
export function malha(f, cel, todas, cobre = todas) {
  const M = cel * 2.2, lo = f.bb.slice(0, 3).map((v) => v - M), n = [0, 1, 2].map((i) => Math.ceil((f.bb[i + 3] + M - lo[i]) / cel) + 2), [nx, ny, nz] = n, g = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => i + nx * (j + ny * k), B = 4;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + 1.5) * cel, lo[1] + (j + 1.5) * cel, lo[2] + (k + 1.5) * cel), longe = abs(c) > cel * B * 1.15 + 1;
    for (let c2 = k; c2 < min(nz, k + B); c2++) for (let b = j; b < min(ny, j + B); b++) for (let a = i; a < min(nx, i + B); a++) g[id(a, b, c2)] = longe ? c : f(lo[0] + a * cel, lo[1] + b * cel, lo[2] + c2 * cel);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], normal = [], idx = [], mat = [], ao = [], e = cel * 0.3;
  const nr = (x, y, z) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = hypot(a, b, c) || 1; return [a / l, b / l, c / l]; }, c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = g[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m++; } if (!m || m === 8) continue;
    let sx = 0, sy = 0, sz = 0, s = 0; for (let q = 0; q < 8; q++) for (const b of [1, 2, 4]) { if (q & b) continue; const r = q | b; if (c[q] < 0 === c[r] < 0) continue; const t = c[q] / (c[q] - c[r]); sx += (q & 1) + (b === 1 ? t : 0); sy += ((q >> 1) & 1) + (b === 2 ? t : 0); sz += (q >> 2) + (b === 4 ? t : 0); s++; }
    let x = lo[0] + (i + sx / s) * cel, y = lo[1] + (j + sy / s) * cel, z = lo[2] + (k + sz / s) * cel, v; for (let it = 0; it < 2; it++) { const d = max(-cel * 0.5, min(cel * 0.5, f(x, y, z))); v = nr(x, y, z); x -= v[0] * d; y -= v[1] * d; z -= v[2] * d; }
    v = nr(x, y, z); vid[id(i, j, k)] = pos.length / 3; pos.push(x, y, z); normal.push(...v);
    // curvatura em volta: positiva na quina, negativa no canto
    const t1 = abs(v[1]) < 0.9 ? [v[2], 0, -v[0]] : [0, -v[2], v[1]], l1 = hypot(...t1) || 1, u = t1.map((q) => q / l1), w = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]]; let cur = 0; const H = 2.2;
    for (let q = 0; q < 8; q++) { const a = (q * PI) / 4, C = cos(a) * H, Q = sin(a) * H; cur += f(x + u[0] * C + w[0] * Q, y + u[1] * C + w[1] * Q, z + u[2] * C + w[2] * Q); }
    mat.push(max(0, min(1, (cur / 8 - 0.22) * 1.5)));
    let oc = 0; for (const h of [2, 4.5, 9, 16]) { const X = x + v[0] * h, Y = y + v[1] * h, Z = z + v[2] * h; let d = h; for (const q of todas) if (fora(q.bb, X, Y, Z) < d) d = min(d, q(X, Y, Z)); oc += max(0, h - max(d, 0)) / h / 4; } ao.push(max(0.08, 1 - oc * 1.12));
  }
  const quad = (a, b, d, h, vira) => { if (a < 0 || b < 0 || d < 0 || h < 0) return; vira ? idx.push(a, d, b, a, h, d) : idx.push(a, b, d, a, d, h); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = g[id(i, j, k)] < 0;
    if (a !== g[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !a);
    if (a !== g[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !a);
    if (a !== g[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !a);
  }
  const outras = cobre.filter((q) => q !== f), dentro = new Uint8Array(pos.length / 3); for (let i = 0; i < dentro.length; i++) if (ao[i] < 0.3) { const [x, y, z] = pos.slice(i * 3, i * 3 + 3); for (const q of outras) if (fora(q.bb, x, y, z) < 0 && q(x, y, z) < -0.5) { dentro[i] = 1; break; } }
  const vis = []; for (let i = 0; i < idx.length; i += 3) if (!(dentro[idx[i]] && dentro[idx[i + 1]] && dentro[idx[i + 2]])) vis.push(idx[i], idx[i + 1], idx[i + 2]);
  return { pos: pos.map((v) => v / 1000), normal, idx: vis, mat, ao, si: [] };
}
