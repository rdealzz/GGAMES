// Sólidos convexos e o encontro entre dois deles: eixo separador, recorte de faces e até oito pontos de contato.
// Números soltos em listas fixas: roda dezenas de vezes por passo e não pode deixar lixo na memória.

/** Forma convexa: pontos e faces. Normais, planos e direções de aresta saem sozinhos */
export class Forma {
  constructor(pontos, faces) {
    this.nv = pontos.length; this.V = new Float64Array(pontos.flat()); this.F = faces; this.nf = faces.length;
    this.N = new Float64Array(faces.length * 3); const c = [0, 1, 2].map((k) => pontos.reduce((s, p) => s + p[k], 0) / pontos.length), E = [];
    faces.forEach((f, i) => {
      const [a, b, d] = [pontos[f[0]], pontos[f[1]], pontos[f[2]]], u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => d[k] - a[k]);
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n); n = n.map((x) => x / l);
      if (n.reduce((s, x, k) => s + x * (a[k] - c[k]), 0) < 0) { n = n.map((x) => -x); f.reverse(); }
      this.N.set(n, i * 3);
      f.forEach((p, j) => { const q = pontos[f[(j + 1) % f.length]], e = [0, 1, 2].map((k) => q[k] - pontos[p][k]), m = Math.hypot(...e), w = e.map((x) => x / m); if (!E.some((o) => Math.abs(o[0] * w[0] + o[1] * w[1] + o[2] * w[2]) > 0.9999)) E.push(w); });
    });
    this.E = new Float64Array(E.flat()); this.ne = E.length; this.raio = Math.max(...pontos.map((p) => Math.hypot(...p)));
  }
}
export function caixa(x0, y0, z0, x1, y1, z1) {
  return new Forma([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]);
}
/** Tambor ou pneu: prisma de n lados em pé, com o centro no meio */
export function prisma(r, h, n = 12) {
  const P = [], a = [], b = [], F = [a, b]; for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * Math.PI * 2, x = Math.cos(t) * r, z = Math.sin(t) * r; P.push([x, -h / 2, z], [x, h / 2, z]); a.push(i * 2); b.push(i * 2 + 1); F.push([i * 2, ((i + 1) % n) * 2, ((i + 1) % n) * 2 + 1, i * 2 + 1]); }
  return new Forma(P, F);
}
/** Cunha: sobe de 0 até `alt` na direção (dx, dz) */
export function cunha(x0, z0, x1, z1, alt, dx, dz) {
  const P = [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], alto = (p) => (dx ? (dx > 0 ? p[0] === x1 : p[0] === x0) : dz > 0 ? p[2] === z1 : p[2] === z0), i = P.findIndex((p, k) => alto(p) && alto(P[(k + 1) % 4])), a = i, b = (i + 1) % 4, c = (i + 2) % 4, d = (i + 3) % 4;
  P.push([P[a][0], alt, P[a][2]], [P[b][0], alt, P[b][2]]); return new Forma(P, [[0, 1, 2, 3], [a, b, 5, 4], [4, 5, c, d], [b, c, 5], [d, a, 4]]);
}

/** Forma colocada no mundo. `R` é a matriz 3 × 3 por linhas; sem ela a forma já está no lugar */
export class Posto {
  constructor(forma) { this.forma = forma; this.W = Float64Array.from(forma.V); this.WN = Float64Array.from(forma.N); this.WE = Float64Array.from(forma.E); this.WD = new Float64Array(forma.nf); this.min = { x: 0, y: 0, z: 0 }; this.max = { x: 0, y: 0, z: 0 }; this.mede(); }
  poe(p, R) {
    const { V, N, E } = this.forma, gira = (S, D, x, y, z) => { for (let i = 0; i < S.length; i += 3) { const a = S[i], b = S[i + 1], c = S[i + 2]; D[i] = R[0] * a + R[1] * b + R[2] * c + x; D[i + 1] = R[3] * a + R[4] * b + R[5] * c + y; D[i + 2] = R[6] * a + R[7] * b + R[8] * c + z; } };
    gira(V, this.W, p.x, p.y, p.z); gira(N, this.WN, 0, 0, 0); gira(E, this.WE, 0, 0, 0); this.mede();
  }
  mede() {
    const { W, WN, WD, forma, min, max } = this; min.x = min.y = min.z = 1e9; max.x = max.y = max.z = -1e9;
    for (let i = 0; i < W.length; i += 3) { const x = W[i], y = W[i + 1], z = W[i + 2]; if (x < min.x) min.x = x; if (x > max.x) max.x = x; if (y < min.y) min.y = y; if (y > max.y) max.y = y; if (z < min.z) min.z = z; if (z > max.z) max.z = z; }
    for (let f = 0; f < forma.nf; f++) { const v = forma.F[f][0] * 3, n = f * 3; WD[f] = WN[n] * W[v] + WN[n + 1] * W[v + 1] + WN[n + 2] * W[v + 2]; }
  }
}

// ── Contato ──
const FOLGA = 0.012; // conta o contato um pouco antes de encostar: a pilha não treme
let P = new Float64Array(192), Q = new Float64Array(192); const ap = [0, 0, 0, 0, 0, 0], bp = [0, 0, 0, 0, 0, 0];
/** Resultado de `encontra`: normal de A para B e pontos [x, y, z, afundado] */
export const CONTATO = { n: 0, x: 0, y: 0, z: 0, p: new Float64Array(32) };
const apoio = (B, x, y, z) => { let m = 1e9; const W = B.W; for (let i = 0; i < W.length; i += 3) { const d = W[i] * x + W[i + 1] * y + W[i + 2] * z; if (d < m) m = d; } return m; };
const beira = (A, x, y, z, out) => { // as duas pontas da aresta mais adiante nesta direção
  let m = -1e9, k = 0; const W = A.W; for (let i = 0; i < W.length; i += 3) { const d = W[i] * x + W[i + 1] * y + W[i + 2] * z; if (d > m) m = d; }
  for (let i = 0; i < W.length && k < 2; i += 3) if (W[i] * x + W[i + 1] * y + W[i + 2] * z > m - 1e-4) { out[k * 3] = W[i]; out[k * 3 + 1] = W[i + 1]; out[k * 3 + 2] = W[i + 2]; k++; } return k;
};
export function encontra(A, B) {
  const C = CONTATO; C.n = 0;
  if (A.max.x < B.min.x - FOLGA || B.max.x < A.min.x - FOLGA || A.max.y < B.min.y - FOLGA || B.max.y < A.min.y - FOLGA || A.max.z < B.min.z - FOLGA || B.max.z < A.min.z - FOLGA) return 0;
  let sA = -1e9, fA = 0, sB = -1e9, fB = 0;
  for (let f = 0; f < A.forma.nf; f++) { const n = f * 3, s = apoio(B, A.WN[n], A.WN[n + 1], A.WN[n + 2]) - A.WD[f]; if (s > FOLGA) return 0; if (s > sA) { sA = s; fA = f; } }
  for (let f = 0; f < B.forma.nf; f++) { const n = f * 3, s = apoio(A, B.WN[n], B.WN[n + 1], B.WN[n + 2]) - B.WD[f]; if (s > FOLGA) return 0; if (s > sB) { sB = s; fB = f; } }
  let sE = -1e9, ex = 0, ey = 0, ez = 0;
  for (let i = 0; i < A.WE.length; i += 3) for (let j = 0; j < B.WE.length; j += 3) {
    const a = A.WE, b = B.WE; let x = a[i + 1] * b[j + 2] - a[i + 2] * b[j + 1], y = a[i + 2] * b[j] - a[i] * b[j + 2], z = a[i] * b[j + 1] - a[i + 1] * b[j]; const l = Math.hypot(x, y, z); if (l < 0.05) continue; x /= l; y /= l; z /= l;
    const aMin = apoio(A, x, y, z), aMax = -apoio(A, -x, -y, -z), bMin = apoio(B, x, y, z), bMax = -apoio(B, -x, -y, -z), s1 = bMin - aMax, s2 = aMin - bMax, s = Math.max(s1, s2);
    if (s > FOLGA) return 0; if (s > sE) { sE = s; const k = s1 >= s2 ? 1 : -1; ex = x * k; ey = y * k; ez = z * k; }
  }
  if (sE > Math.max(sA, sB) + 0.006 && beira(A, ex, ey, ez, ap) === 2 && beira(B, -ex, -ey, -ez, bp) === 2) { // aresta contra aresta
    const ux = ap[3] - ap[0], uy = ap[4] - ap[1], uz = ap[5] - ap[2], vx = bp[3] - bp[0], vy = bp[4] - bp[1], vz = bp[5] - bp[2], wx = ap[0] - bp[0], wy = ap[1] - bp[1], wz = ap[2] - bp[2], a = ux * ux + uy * uy + uz * uz, b = ux * vx + uy * vy + uz * vz, c = vx * vx + vy * vy + vz * vz, d = ux * wx + uy * wy + uz * wz, e = vx * wx + vy * wy + vz * wz, D = a * c - b * b;
    const s = D > 1e-9 ? Math.min(1, Math.max(0, (b * e - c * d) / D)) : 0.5, t = Math.min(1, Math.max(0, (b * s + e) / c));
    C.n = 1; C.x = ex; C.y = ey; C.z = ez; C.p[0] = (ap[0] + ux * s + bp[0] + vx * t) / 2; C.p[1] = (ap[1] + uy * s + bp[1] + vy * t) / 2; C.p[2] = (ap[2] + uz * s + bp[2] + vz * t) / 2; C.p[3] = -sE; return 1;
  }
  // Face de referência de um lado; a face do outro que mais olha para ela é recortada pelas laterais
  const deA = sA >= sB - 0.002, S = deA ? A : B, O = deA ? B : A, fr = deA ? fA : fB, nx = S.WN[fr * 3], ny = S.WN[fr * 3 + 1], nz = S.WN[fr * 3 + 2], dr = S.WD[fr]; let fi = 0, m = 1e9;
  for (let f = 0; f < O.forma.nf; f++) { const d = O.WN[f * 3] * nx + O.WN[f * 3 + 1] * ny + O.WN[f * 3 + 2] * nz; if (d < m) { m = d; fi = f; } }
  let k = 0; for (const v of O.forma.F[fi]) { P[k * 3] = O.W[v * 3]; P[k * 3 + 1] = O.W[v * 3 + 1]; P[k * 3 + 2] = O.W[v * 3 + 2]; k++; }
  const F = S.forma.F[fr], W = S.W;
  for (let i = 0; i < F.length && k; i++) {
    const a = F[i] * 3, b = F[(i + 1) % F.length] * 3, x = W[b] - W[a], y = W[b + 1] - W[a + 1], z = W[b + 2] - W[a + 2], px = y * nz - z * ny, py = z * nx - x * nz, pz = x * ny - y * nx, pd = px * W[a] + py * W[a + 1] + pz * W[a + 2]; let q = 0; // lado de fora positivo
    for (let j = 0; j < k; j++) {
      const u = j * 3, v = ((j + 1) % k) * 3, du = P[u] * px + P[u + 1] * py + P[u + 2] * pz - pd, dv = P[v] * px + P[v + 1] * py + P[v + 2] * pz - pd;
      if (du <= 0) { Q[q++] = P[u]; Q[q++] = P[u + 1]; Q[q++] = P[u + 2]; }
      if (du < 0 !== dv < 0 && du !== dv) { const t = du / (du - dv); if (t > 0 && t < 1) { Q[q++] = P[u] + (P[v] - P[u]) * t; Q[q++] = P[u + 1] + (P[v + 1] - P[u + 1]) * t; Q[q++] = P[u + 2] + (P[v + 2] - P[u + 2]) * t; } }
    }
    k = q / 3; const T = P; P = Q; Q = T;
  }
  let q = 0; for (let j = 0; j < k; j++) { const s = P[j * 3] * nx + P[j * 3 + 1] * ny + P[j * 3 + 2] * nz - dr; if (s <= FOLGA) { Q[q * 4] = P[j * 3]; Q[q * 4 + 1] = P[j * 3 + 1]; Q[q * 4 + 2] = P[j * 3 + 2]; Q[q * 4 + 3] = -s; q++; } }
  const g = deA ? 1 : -1; C.x = nx * g; C.y = ny * g; C.z = nz * g; if (!q) return 0;
  // Dois quadriláteros dão no máximo oito pontos. Tampa de tambor dá mais: fica um a cada tanto, em volta
  const m8 = Math.min(8, q); for (let i = 0; i < m8; i++) { const k = Math.floor((i * q) / m8) * 4; for (let c = 0; c < 4; c++) C.p[i * 4 + c] = Q[k + c]; } return (C.n = m8);
}
