// Encaixa as mãos em cada arma: encosta a palma, fecha dedo por dedo até tocar a peça, sem atravessar.
// `npm run pegada` refaz src/games/ultima-rodada/pegadas.js. Rode quando mudar a forma de uma arma.
import { existsSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as THREE from 'three';
import { createServer } from 'vite';
import { CADEIAS, DOBRA } from '../src/games/ultima-rodada/ossosMao.js';

const SO = process.env.SO?.split(','), PEGADAS = existsSync(new URL('../src/games/ultima-rodada/pegadas.js', import.meta.url)) ? (await import('../src/games/ultima-rodada/pegadas.js')).PEGADAS : {}; // SO=apoio,pente refaz só essas poses
const G = Math.PI / 180, v3 = (a) => new THREE.Vector3(...a), H = 0.002, FACAS = ['tatica', 'baioneta', 'cacadora', 'garra', 'asa'];
// ── Receitas: C = ponto da arma sob a palma, F = para onde os dedos apontam, N = para onde a palma olha, teia = onde encosta a pele entre o polegar e o indicador, pol = ponta do polegar ──
const punho = (y, gat, teia, larg = 0.016, pol = [-larg - 0.0095, teia[1] + 0.008, -0.006], gira = 0.55) => ({ C: [larg * (1.25 - gira), y, teia[2] - 0.022 + gira * 0.018], F: [Math.sin(gira), -0.2, -Math.cos(gira)], N: [-Math.cos(gira), 0, -Math.sin(gira)], solto: 1.2, gat, teia, pol, fpol: 0.5 });
/** Mão que apoia: palma por baixo, dedos sobem pelo outro lado, polegar sobe por este e deita na quina de cima */
const apoio = (z, base, topo, larg, vira = 0.67) => ({ esq: 1, cheio: 1, C: [-0.004, base, z], F: [Math.sin(vira), 0.02, -Math.cos(vira)], N: [0.3, 0.93, 0.2], solto: 1.6, teia: [-larg - 0.001, base + (topo - base) * 0.4, z - 0.002], pol: [-larg + 0.006, topo, z - 0.034], fpol: 1.6, zona: [1.2, 1, 0.9] });
const duas = (x, y, teia, pol) => ({ esq: 1, sobre: 1, C: [x, y, 0.014], F: [0.22, -0.16, -0.96], N: [0.97, 0.05, 0.2], solto: 1.4, teia, fteia: 0.4, pol });
const lata = (y, z, x = -0.013) => ({ esq: 1, C: [x, y, z], F: [0.12, 0.42, -0.9], N: [0.98, -0.02, 0.12], solto: 1 });
/** Punho dianteiro em pé: a esquerda fecha nele como a direita fecha no dela */
const cabo = (y, z, topo, larg = 0.0145, gira = 0.5) => ({ esq: 1, cheio: 1, C: [-larg * (1.25 - gira), y, z - 0.022 + gira * 0.018], F: [-Math.sin(gira), -0.12, -Math.cos(gira)], N: [Math.cos(gira), 0, -Math.sin(gira)], solto: 1.4, teia: [-0.002, topo, z + 0.002], pol: [larg + 0.0085, topo - 0.004, z - 0.03], fpol: 0.5 });
const porCima = (z, y, f = [0.82, -0.05, -0.55]) => ({ esq: 1, C: [0, y, z], F: f, N: [0.1, -0.98, 0.05], solto: 1 }), fundo = (y, z) => ({ esq: 1, C: [-0.004, y, z], F: [0.42, 0.2, -0.88], N: [0.2, 0.97, 0.1], solto: 1 });
const R = {
  vento: { punho: punho(-0.045, [0, 0.003, -0.047], [0, 0.003, 0.048], 0.015, undefined, 0.8), apoio: duas(-0.034, -0.048, [-0.028, 0.0, 0.034], [-0.0265, 0.022, -0.052]), pente: fundo(-0.114, 0.036), ferrolho: porCima(0.012, 0.079) },
  trovao: { punho: punho(-0.045, [0, 0.004, -0.05], [0, 0.001, 0.0435], 0.019, undefined, 0.8), apoio: duas(-0.038, -0.048, [-0.032, -0.002, 0.03], [-0.0285, 0.024, -0.058]), pente: fundo(-0.114, 0.036), ferrolho: porCima(0.012, 0.086) },
  brisa: { punho: punho(-0.045, [0, -0.004, -0.0485], [0.002, -0.012, 0.037]), apoio: apoio(-0.222, 0.013, 0.07, 0.021, 0.38), pente: lata(-0.12, -0.1), ferrolho: porCima(-0.165, 0.1) },
  falcao: { punho: punho(-0.045, [0, -0.004, -0.0505], [0.002, -0.012, 0.036]), apoio: apoio(-0.275, 0.027, 0.0935, 0.022), pente: lata(-0.1, -0.13), ferrolho: porCima(0.1, 0.09) },
  marreta: { punho: punho(-0.045, [0, -0.006, -0.0505], [0.002, -0.012, 0.035]), apoio: apoio(-0.295, 0.013, 0.088, 0.025), pente: lata(-0.105, -0.13), ferrolho: porCima(-0.13, 0.093) },
  arpao: { punho: punho(-0.048, [0, -0.008, -0.0505], [0.006, -0.008, 0.054], 0.022, [0.032, 0.018, 0.006]), apoio: apoio(-0.26, -0.009, 0.06, 0.024), pente: lata(-0.06, -0.12, -0.016), ferrolho: { pinca: [0.06, 0.044, 0.075], C: [0.09, 0.03, 0.14], F: [-0.35, 0.3, -0.88], N: [-0.8, -0.58, 0.1], solto: 1.4 } },
  cochicho: { punho: punho(-0.045, [0, 0.003, -0.047], [0, 0.003, 0.0475], 0.015, undefined, 0.8), apoio: duas(-0.034, -0.048, [-0.028, 0.0, 0.034], [-0.0265, 0.022, -0.052]), pente: fundo(-0.118, 0.036), ferrolho: porCima(0.012, 0.079) },
  marimbondo: { punho: punho(-0.045, [0, 0, -0.048], [0.002, -0.01, 0.039]), apoio: apoio(-0.168, 0.02, 0.0745, 0.0195, 0.45), pente: lata(-0.155, 0.032), ferrolho: porCima(-0.135, 0.09) },
  sombra: { punho: punho(-0.045, [0, -0.004, -0.0505], [0.002, -0.012, 0.036]), apoio: apoio(-0.245, 0.026, 0.09, 0.0212), pente: lata(-0.08, -0.13), ferrolho: porCima(0.1, 0.09) },
  lince: { punho: punho(-0.045, [0, -0.002, -0.0485], [0.002, -0.01, 0.036]), apoio: cabo(-0.022, -0.206, 0.012), pente: lata(-0.09, 0.122), ferrolho: porCima(-0.105, 0.088) },
  agulha: { punho: punho(-0.045, [0, -0.007, -0.0505], [0.002, -0.013, 0.036]), apoio: apoio(-0.27, 0.014, 0.053, 0.021), pente: lata(-0.03, -0.114, -0.014), ferrolho: { pinca: [0.059, 0.044, 0.075], C: [0.089, 0.03, 0.14], F: [-0.35, 0.3, -0.88], N: [-0.8, -0.58, 0.1], solto: 1.4 } },
  tranco: { punho: punho(-0.047, [0, -0.003, -0.0485], [0.002, -0.014, 0.036]), apoio: apoio(-0.32, 0.015, 0.05, 0.0235), pente: { esq: 1, peca: 'mag', pinca: [0, 0.036, -0.068], C: [0.004, -0.012, -0.02], F: [0.12, 0.6, -0.75], N: [-0.9, 0.36, 0.25], solto: 1.4 } },
  boca: { punho: punho(-0.045, [0, -0.004, -0.0485], [0.002, -0.012, 0.037]), apoio: apoio(-0.31, 0.005, 0.052, 0.0245), pente: fundo(-0.132, -0.118), ferrolho: porCima(-0.15, 0.086) },
  raio: { punho: punho(-0.045, [0, 0.006, -0.047], [0, 0.003, 0.0475], 0.015, undefined, 0.8), apoio: duas(-0.034, -0.048, [-0.028, 0.0, 0.034], [-0.0265, 0.022, -0.052]), pente: fundo(-0.12, 0.036), ferrolho: porCima(0.058, 0.1) },
  muralha: { punho: punho(-0.045, [0, -0.004, -0.0485], [0.002, -0.012, 0.037]), apoio: apoio(-0.32, 0.017, 0.07, 0.0238), pente: fundo(-0.111, -0.12), ferrolho: porCima(-0.03, 0.108) },
  granada: { punho: { C: [0.031, -0.004, 0.012], F: [0.42, -0.06, -0.9], N: [-0.9, 0, -0.43], solto: 1.6, cheio: 1, pol: [-0.021, 0.006, 0.03], fpol: 0.5 }, pente: { esq: 1, sobre: 1, pinca: [-0.0165, 0.034, 0.004], C: [-0.062, -0.016, -0.008], F: [0.62, 0.75, 0.21], N: [-0.355, 0, 0.92], solto: 1.4 } },
  fumaca: { punho: { C: [0.026, -0.008, 0.012], F: [0.42, -0.06, -0.9], N: [-0.9, 0, -0.43], solto: 1.6, cheio: 1, pol: [-0.018, 0.008, 0.025], fpol: 0.5 }, pente: { esq: 1, sobre: 1, pinca: [-0.0165, 0.0455, 0.004], C: [-0.062, -0.005, -0.008], F: [0.62, 0.75, 0.21], N: [-0.355, 0, 0.92], solto: 1.4 } },
  faca: Object.fromEntries(FACAS.map((k) => [k, { C: [0.0125, -0.046, 0.018], F: [0.42, -0.3, -0.86], N: [-0.9, 0, -0.43], solto: 1.2, cheio: 1, teia: [0.001, -0.004, 0.017], fteia: 0.6, pol: [-0.02, -0.004, -0.02], fpol: 0.6 }])),
};

// ── Campo de distância com sinal, numa grade em volta da arma ──
function campo(tris, lo, hi) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / H) + 1), [nx, ny, nz] = n, g = new Float32Array(nx * ny * nz).fill(1), B = 0.009;
  const T = new THREE.Triangle(), p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let t = 0; t < tris.length; t += 9) {
    T.a.fromArray(tris, t); T.b.fromArray(tris, t + 3); T.c.fromArray(tris, t + 6); if (T.getArea() < 1e-10) continue;
    const a = [0, 1, 2].map((k) => Math.max(0, Math.floor((Math.min(tris[t + k], tris[t + 3 + k], tris[t + 6 + k]) - B - lo[k]) / H))), b = [0, 1, 2].map((k) => Math.min(n[k] - 1, Math.ceil((Math.max(tris[t + k], tris[t + 3 + k], tris[t + 6 + k]) + B - lo[k]) / H)));
    const nn = T.getNormal(new THREE.Vector3()), w = nn.dot(T.a);
    for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) {
      p.set(lo[0] + i * H, lo[1] + j * H, lo[2] + k * H); const id = i + nx * (j + ny * k), pl = Math.abs(nn.dot(p) - w); if (pl >= g[id] || pl > B) continue;
      T.closestPointToPoint(p, q); const d = q.distanceTo(p); if (d < g[id]) g[id] = d;
    }
  }
  // De fora para dentro: o que a enchente não alcança é miolo
  const fora = new Uint8Array(g.length), pilha = [0]; fora[0] = 1; const S = [1, -1, nx, -nx, nx * ny, -nx * ny];
  while (pilha.length) { const c = pilha.pop(), i = c % nx, j = ((c / nx) | 0) % ny, k = (c / (nx * ny)) | 0; [i < nx - 1, i > 0, j < ny - 1, j > 0, k < nz - 1, k > 0].forEach((ok, s) => { const m = c + S[s]; if (ok && !fora[m] && g[m] > H * 0.8) { fora[m] = 1; pilha.push(m); } }); }
  // Longe da peça a distância é propagada de vizinho em vizinho
  const passa = (i0, d) => { for (let c = i0; c >= 0 && c < g.length; c += d) for (const s of S) { const m = c + s; if (m >= 0 && m < g.length && g[m] + H < g[c]) g[c] = g[m] + H; } };
  passa(0, 1); passa(g.length - 1, -1);
  for (let c = 0; c < g.length; c++) if (!fora[c] && g[c] > H * 0.8) g[c] = -g[c];
  return (x, y, z) => {
    let i = (x - lo[0]) / H, j = (y - lo[1]) / H, k = (z - lo[2]) / H, extra = 0;
    const cl = (v, m) => { const c = Math.min(m - 1.001, Math.max(0, v)); extra += Math.abs(c - v) * H; return c; }; i = cl(i, nx); j = cl(j, ny); k = cl(k, nz);
    const a = i | 0, b = j | 0, c = k | 0, u = i - a, v = j - b, w = k - c, o = a + nx * (b + ny * c), L = (s) => (g[o + s] * (1 - u) + g[o + s + 1] * u) * (1 - v) + (g[o + s + nx] * (1 - u) + g[o + s + nx + 1] * u) * v;
    return L(0) * (1 - w) + L(nx * ny) * w + extra;
  };
}

// ── A mão de verdade: pontos da pele (mais a espessura da luva), presos aos ossos ──
const LUVA = 0.0013, REST = CADEIAS.map((c) => c.pts.map(v3)), SEG = REST.map((p) => [1, 2, 3].map((k) => p[k].clone().sub(p[k - 1]))), EIXO = CADEIAS.map((c) => v3(c.eixo).normalize()), Y = new THREE.Vector3(0, 1, 0), CUM = CADEIAS.map((c) => [0, c.L[0], c.L[0] + c.L[1], c.L[0] + c.L[1] + c.L[2]]);
let MESH = null, DED = [], PAL = [], RAIO = [], PAD = null, TEIA = null;
function prepara(m) { // escolhe os pontos: espalhados pela mão, com os da palma marcados
  MESH = m; const longe = (ids, n) => { const o = [ids[0]], d = new Float64Array(ids.length).fill(9); while (o.length < Math.min(n, ids.length)) { let b = 0; const q = o[o.length - 1] * 3; ids.forEach((i, k) => { d[k] = Math.min(d[k], Math.hypot(m.pos[i * 3] - m.pos[q], m.pos[i * 3 + 1] - m.pos[q + 1], m.pos[i * 3 + 2] - m.pos[q + 2])); if (d[k] > d[b]) b = k; }); o.push(ids[b]); } return o; };
  const dono = (i) => { const w = [0, 0, 0, 0, 0, 0]; for (let j = 0; j < 4; j++) { const b = m.si[i * 4 + j], f = b < 2 ? 5 : ((b - 2) % 15 / 3) | 0; w[f] += m.sw[i * 4 + j]; } return w; }, grupos = [[], [], [], [], []], palma = [];
  for (let i = 0; i < m.n; i++) { const w = dono(i), d = w.indexOf(Math.max(...w)); if (d < 5) grupos[d].push(i); else if (m.pos[i * 3 + 2] < 0.13) palma.push(i); }
  const ponto = (i, d) => { const p = [0, 1, 2].map((k) => m.pos[i * 3 + k] + m.nor[i * 3 + k] * LUVA), w = new Float64Array(7); for (let j = 0; j < 4; j++) { const b = m.si[i * 4 + j], q = b < 2 || d === 5 ? 6 : ((b - 2) % 15 / 3 | 0) === d ? (b >= 17 ? 3 : 0) + (b - 2) % 3 : 6; w[q] += m.sw[i * 4 + j]; } const s = m.ded[i * 4 + 1]; return { i, p, w, s, k: d < 5 ? (s < CUM[d][1] ? 0 : s < CUM[d][2] ? 1 : 2) : 0, pal: Math.max(0, -m.extra[i * 2]), nor: [0, 1, 2].map((k) => m.nor[i * 3 + k]) }; };
  DED = grupos.map((g, d) => [...longe(g, 58), ...longe(g.filter((i) => m.extra[i * 2] < -0.45), 46)].map((i) => ponto(i, d))); PAL = [...longe(palma, 110), ...longe(palma.filter((i) => m.extra[i * 2] < -0.3 && m.pos[i * 3 + 2] < 0.004), 90)].map((i) => ponto(i, 5));
  for (const q of PAL) q.zona = q.p[2] > -0.004 || q.pal < 0.3 ? -1 : q.p[2] < -0.072 ? 0 : q.p[0] < -0.008 ? 1 : 2; // 0 cabeças dos metacarpos, 1 base do polegar, 2 base do mínimo
  RAIO = grupos.map((g, d) => [0, 1, 2].map((k) => { const a = REST[d][k], b = SEG[d][k], L = b.length(), l = []; for (const i of g) { const p = new THREE.Vector3().fromArray(m.pos, i * 3).sub(a), t = p.dot(b) / (L * L); if (t > 0.2 && t < 0.8) l.push(p.addScaledVector(b, -t).length()); } l.sort((x, y) => x - y); return l[(l.length * 0.45) | 0] + LUVA * 0.7; }));
  { let b = 9; for (let i = 0; i < m.n; i++) { const d = Math.hypot(m.pos[i * 3] + 0.049, m.pos[i * 3 + 1] + 0.017, m.pos[i * 3 + 2] + 0.065); if (d < b) { b = d; TEIA = new THREE.Vector3().fromArray(m.pos, i * 3); } } }
  PAD = DED[0].filter((q) => q.k === 2 && q.pal > 0.75 && Math.abs(q.s - CUM[0][2] - 0.42 * CADEIAS[0].L[2]) < 0.005);
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qh = new THREE.Quaternion(), tv = new THREE.Vector3(), M6 = Array.from({ length: 7 }, () => new Float64Array(12)); M6[6].set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
const poe = (M, q, p, r) => { const { x, y, z, w } = q, a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w), d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - x * w), g = 2 * (x * z - y * w), h = 2 * (y * z + x * w), i = 1 - 2 * (x * x + y * y); M[0] = a; M[1] = b; M[2] = c; M[3] = p.x - (a * r.x + b * r.y + c * r.z); M[4] = d; M[5] = e; M[6] = f; M[7] = p.y - (d * r.x + e * r.y + f * r.z); M[8] = g; M[9] = h; M[10] = i; M[11] = p.z - (g * r.x + h * r.y + i * r.z); };
/** Dobra o dedo d e devolve os pontos dele no espaço da mão (x, y, z seguidos) e as juntas */
function dedo(d, P, out, J) {
  const i = 7 + d * 4, r = DOBRA[d], p = tv.copy(REST[d][0]); qa.identity(); J[0].copy(p);
  for (let k = 0; k < 3; k++) { const v = qb.setFromAxisAngle(EIXO[d], P[i + 1 + k] - r[k]); if (!k) v.premultiply(qh.setFromAxisAngle(Y, P[i])); const pai = qa.clone(), meio = pai.clone().multiply(v.clone().slerp(new THREE.Quaternion(), 0.5)); qa.multiply(v); poe(M6[k], qa, p, REST[d][k]); poe(M6[3 + k], meio, p, REST[d][k]); p.add(SEG[d][k].clone().applyQuaternion(qa)); J[k + 1].copy(p); }
  const Q = DED[d]; for (let j = 0; j < Q.length; j++) { const { p: a, w } = Q[j]; let x = 0, y = 0, z = 0; for (let b = 0; b < 7; b++) { const f = w[b]; if (!f) continue; const M = M6[b]; x += f * (M[0] * a[0] + M[1] * a[1] + M[2] * a[2] + M[3]); y += f * (M[4] * a[0] + M[5] * a[1] + M[6] * a[2] + M[7]); z += f * (M[8] * a[0] + M[9] * a[1] + M[10] * a[2] + M[11]); } out[j * 3] = x; out[j * 3 + 1] = y; out[j * 3 + 2] = z; }
}
/** Malha inteira na pose P, em triângulos (para a outra mão se apoiar nela) */
function vestida(P) {
  const m = MESH, B = Array.from({ length: 32 }, () => new Float64Array(12)); for (const k of [0, 1]) B[k].set(M6[6]); const J = Array.from({ length: 4 }, () => new THREE.Vector3()), lixo = new Float64Array(9999); for (let d = 0; d < 5; d++) { dedo(d, P, lixo, J); for (let k = 0; k < 3; k++) { B[2 + d * 3 + k].set(M6[k]); B[17 + d * 3 + k].set(M6[3 + k]); } }
  const q = new THREE.Quaternion().fromArray(P, 3), V = new Float32Array(m.n * 3), v = new THREE.Vector3(); for (let i = 0; i < m.n; i++) { const a = [0, 1, 2].map((k) => m.pos[i * 3 + k] + m.nor[i * 3 + k] * LUVA); let x = 0, y = 0, z = 0; for (let j = 0; j < 4; j++) { const f = m.sw[i * 4 + j], M = B[m.si[i * 4 + j]]; if (!f) continue; x += f * (M[0] * a[0] + M[1] * a[1] + M[2] * a[2] + M[3]); y += f * (M[4] * a[0] + M[5] * a[1] + M[6] * a[2] + M[7]); z += f * (M[8] * a[0] + M[9] * a[1] + M[10] * a[2] + M[11]); } v.set(x, y, z).applyQuaternion(q); V[i * 3] = v.x + P[0]; V[i * 3 + 1] = v.y + P[1]; V[i * 3 + 2] = v.z + P[2]; }
  const t = []; for (const i of m.idx) t.push(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]); return t;
}
// Menor distância entre dois segmentos
const seg = (a, b, c, d) => { const u = b.clone().sub(a), v = d.clone().sub(c), w = a.clone().sub(c), A = u.dot(u), B = u.dot(v), C = v.dot(v), D = u.dot(w), E = v.dot(w), q = A * C - B * B; let s = q > 1e-12 ? Math.min(1, Math.max(0, (B * E - C * D) / q)) : 0, t = (B * s + E) / C; if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -D / A)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (B - D) / A)); } return w.addScaledVector(u, s).addScaledVector(v, -t).length(); };
const LIM = [[-12, 12], [-10, 92], [4, 112], [0, 76]], LIMP = [[-42, 40], [-40, 60], [-14, 68], [-14, 84]], sq = (x) => x * x;
const INICIO = { fecha: [[3, 40, 62, 38], [0, 48, 66, 40], [-2, 52, 66, 40], [-5, 54, 64, 38], [0, 8, 18, 14]], concha: [[3, 48, 44, 26], [0, 52, 48, 28], [-2, 52, 48, 28], [-5, 50, 46, 26], [0, 0, 8, 6]] };

function resolve(rec, F, semente, P0) {
  // A mão esquerda é resolvida como direita num mundo espelhado
  const e = rec.esq ? -1 : 1, D = (x, y, z) => F(x * e, y, z), m = (a) => new THREE.Vector3(a[0] * e, a[1], a[2]), f = m(rec.F).normalize(), nn = m(rec.N); nn.addScaledVector(f, -nn.dot(f)).normalize();
  const Yh = nn.clone().negate(), Zh = f.clone().negate(), Xh = Yh.clone().cross(Zh), q0 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xh, Yh, Zh)), p0 = m(rec.C).addScaledVector(nn, -0.021).addScaledVector(f, -0.066);
  const P = new Float64Array(33), BASE = INICIO[rec.jeito || 'fecha'].map((d) => d.map((x) => x * G)); BASE.forEach((d, i) => d.forEach((x, k) => { P[7 + i * 4 + k] = x; })); // 27..32: ajuste do pulso
  if (P0) P.set(P0);
  let s = semente * 7919 + 1; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; }, gau = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.283 * rnd()); for (let i = 0; i < 9; i++) rnd();
  if (semente > 1 && !P0) { const ab = gau() * 0.3; for (let d = 0; d < 5; d++) { P[8 + d * 4] += ab + gau() * 0.12; P[9 + d * 4] += -ab * 0.6 + gau() * 0.12; } for (let k = 0; k < 3; k++) { P[27 + k] += gau() * 0.006; P[30 + k] += gau() * 0.12; } }
  const teia = rec.teia && m(rec.teia), gat = rec.gat && m(rec.gat), pol = rec.pol && m(rec.pol), pin = rec.pinca && m(rec.pinca), q = new THREE.Quaternion(), eu = new THREE.Euler(), pos = new THREE.Vector3(), H6 = new Float64Array(12), O = new THREE.Vector3();
  const pulso = () => { q.copy(q0).multiply(qa.setFromEuler(eu.set(P[30], P[31], P[32]))); pos.set(P[27], P[28], P[29]).add(p0); poe(H6, q, pos, O); };
  const X = DED.map((d) => new Float64Array(d.length * 3)), JJ = DED.map(() => Array.from({ length: 4 }, () => new THREE.Vector3())), GAP = DED.map((d) => new Float64Array(d.length)), GP = new Float64Array(PAL.length);
  const gap = (x, y, z) => D(H6[0] * x + H6[1] * y + H6[2] * z + H6[3], H6[4] * x + H6[5] * y + H6[6] * z + H6[7], H6[8] * x + H6[9] * y + H6[10] * z + H6[11]);
  const fura = (g) => (g < -0.0007 ? sq((g + 0.0007) / 0.001) * 0.22 : 0), mundo = (v, o) => o.set(H6[0] * v.x + H6[1] * v.y + H6[2] * v.z + H6[3], H6[4] * v.x + H6[5] * v.y + H6[6] * v.z + H6[7], H6[8] * v.x + H6[9] * v.y + H6[10] * v.z + H6[11]), W = new THREE.Vector3(), tt = new THREE.Vector3();
  const custoDedo = (d) => {
    dedo(d, P, X[d], JJ[d]); const Q = DED[d], x = X[d], i = 7 + d * 4, L = d === 4 ? LIMP : LIM, livre = (d === 0 && gat) || (pin && d > 1), mn = [1, 1, 1], so = [0, 0, 0], sw = [0, 0, 0]; let c = 0;
    for (let j = 0; j < Q.length; j++) { const g = (GAP[d][j] = gap(x[j * 3], x[j * 3 + 1], x[j * 3 + 2])); c += fura(g); const { pal, k } = Q[j]; if (pal > 0.35) { if (g < mn[k]) mn[k] = g; const w = pal * pal; so[k] += w * Math.min(Math.max(g, 0), 0.02); sw[k] += w; } }
    if (!livre) for (let k = 0; k < 3; k++) { const w = (d === 4 ? [0.5, 1, 1.4] : [0.9, 1.3, 1.7])[k] * (rec.cheio ? 1.4 : 1); c += w * Math.min(14, sq(Math.max(0, mn[k]) / 0.0016)) * 0.8 + (w * so[k]) / sw[k] / 0.0045; } // cada falange encosta e assenta
    for (let k = 0; k < 4; k++) { const y = P[i + k] / G; if (y < L[k][0]) c += sq((y - L[k][0]) / 2.5); if (y > L[k][1]) c += sq((y - L[k][1]) / 2.5); }
    c += d === 4 ? sq((P[i] - 0) / 0.5) * 0.3 + (rec.cheio ? sq((P[i + 3] - 0.55) / 0.3) * 0.8 : 0) + sq((P[i + 3] - P[i + 2] * 0.7) / 0.35) * 0.4 : sq((P[i] - BASE[d][0]) / 0.09) * 0.8 + sq((P[i + 3] - P[i + 2] * 0.62) / 0.22) * 0.8;
    if (d === 0 && gat) { let a = 0, b = 0, z = 0; for (const u of PAD) { const j = Q.indexOf(u); a += x[j * 3]; b += x[j * 3 + 1]; z += x[j * 3 + 2]; } mundo(tt.set(a, b, z).divideScalar(PAD.length), W); c += (sq((W.y - gat.y) / 0.0035) + sq((W.z - gat.z) / 0.002) + sq((W.x - gat.x) / 0.004)) * 2.5; }
    if (d === 4 && pol) { mundo(JJ[4][3], W); c += (sq((W.x - pol.x) / 0.008) + sq((W.y - pol.y) / 0.01) + sq((W.z - pol.z) / 0.014)) * (rec.fpol ?? 1); }
    if (pin && (d < 2 || d === 4)) { let u = 1; const lado = d === 4 ? 1 : -1; for (let j = 0; j < Q.length; j++) if (Q[j].k === 2 && Q[j].pal > 0.6) { mundo(tt.set(x[j * 3], x[j * 3 + 1], x[j * 3 + 2]), W); u = Math.min(u, W.distanceTo(pin)); } void lado; c += sq(Math.max(0, u - 0.011) / 0.003) * 1.5; }
    return c;
  };
  const vizinho = (a, b) => { let c = 0; const ad = Math.abs(a - b) === 1 && a < 4 && b < 4; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { if (ad && !i && !j) continue; const g = seg(JJ[a][i], JJ[a][i + 1], JJ[b][j], JJ[b][j + 1]) - RAIO[a][i] - RAIO[b][j]; if (g < 0) c += sq(g / 0.0012); else if (ad && i === j && !(a === 0 && gat)) c += sq(Math.max(0, g - 0.0015) / 0.006) * 0.6; } // vizinhos andam juntos, sem entrar um no outro
    if (ad && !(a === 0 && gat)) for (let k = 1; k < 4; k++) c += sq((P[7 + a * 4 + k] - P[7 + b * 4 + k]) / 0.3) * 0.5; return c; };
  const PARES = [[0, 1], [1, 2], [2, 3], [0, 4], [1, 4], [2, 4]], cv = new Array(6);
  const custoPulso = () => { let c = (sq(P[27] / 0.014) + sq(P[28] / 0.014) + sq(P[29] / 0.014) + sq(P[30] / 0.22) + sq(P[31] / 0.22) + sq(P[32] / 0.22)) * (0.8 / rec.solto); const mn = [1, 1, 1], so = [0, 0, 0], sw = [0, 0, 0]; for (let j = 0; j < PAL.length; j++) { const { p, zona, pal } = PAL[j], g = (GP[j] = gap(p[0], p[1], p[2])); c += fura(g); if (zona >= 0) { if (g < mn[zona]) mn[zona] = g; so[zona] += pal * Math.min(Math.max(g, 0), 0.025); sw[zona] += pal; } } if (teia) { mundo(TEIA, W); c += (sq((W.x - teia.x) / 0.005) + sq((W.y - teia.y) / 0.006) + sq((W.z - teia.z) / 0.005)) * (rec.fteia ?? 1) * 1.6; } if (!pin) for (let k = 0; k < 3; k++) c += (rec.zona ?? [1, 1.2, 1])[k] * (Math.min(10, sq(Math.max(0, mn[k]) / 0.002)) * 0.8 + so[k] / sw[k] / 0.003); return c; };
  let cd = [], cp = 0; const total = () => { pulso(); cp = custoPulso(); cd = [0, 1, 2, 3, 4].map(custoDedo); PARES.forEach(([a, b], i) => { cv[i] = vizinho(a, b); }); return cp + cd.reduce((a, b) => a + b) + cv.reduce((a, b) => a + b); };
  let atual = total(), melhor = atual; const velho = new Float64Array(33), top = P.slice(), so1 = rec.so, N = 26000;
  for (let it = 0; it < N; it++) { // recozimento: sorteia um dedo ou o pulso
    velho.set(P); const fr = it / N, T = 3 * (1 - fr) ** 3 + 1e-4, esc = Math.max(0.03, 1 - fr * 1.1) * (rnd() < 0.3 ? 2 : rnd() < 0.5 ? 0.25 : 0.8), quem = so1 !== undefined ? so1 : (rnd() * 7) | 0, aceita = (d) => d < 0 || rnd() < Math.exp(-d / T);
    if (quem < 5) { const i = 7 + quem * 4; for (let k = 0; k < 4; k++) if (rnd() < 0.7) P[i + k] += gau() * 0.12 * esc * (k ? 1 : 0.5); if (rnd() < 0.35) { const u = gau() * 0.15 * esc; P[i + 1] += u; P[i + 2] -= u; } const a = cd[quem], n = custoDedo(quem); let dif = n - a; const nv = []; PARES.forEach(([x, y], j) => { if (x === quem || y === quem) { nv[j] = vizinho(x, y); dif += nv[j] - cv[j]; } }); if (aceita(dif)) { cd[quem] = n; nv.forEach((z, j) => { cv[j] = z; }); atual += dif; } else { P.set(velho); dedo(quem, P, X[quem], JJ[quem]); } }
    else { for (let k = 27; k < 33; k++) if (rnd() < 0.6) P[k] += gau() * (k < 30 ? 0.003 : 0.06) * esc; const g = [cp, cd, [...cv]], n = total(); if (aceita(n - atual)) atual = n; else { P.set(velho); pulso(); [cp, cd] = g; g[2].forEach((z, j) => { cv[j] = z; }); for (let d = 0; d < 5; d++) dedo(d, P, X[d], JJ[d]); } }
    if (atual < melhor - 1e-6) { melhor = atual; top.set(P); }
  }
  P.set(top); melhor = total(); let fundo = 0, toca = 0, tot = 0; GAP.forEach((g, d) => { g.forEach((x) => { fundo = Math.min(fundo, x); }); if (d === 0 && gat) return; for (let k = 0; k < 3; k++) { tot++; if (DED[d].some((u, j) => u.k === k && u.pal > 0.35 && g[j] < 0.0015)) toca++; } }); GP.forEach((x) => { fundo = Math.min(fundo, x); });
  return { custo: melhor, fundo, toca: toca / tot, bruto: P.slice(), P: [pos.x * e, pos.y, pos.z, q.x, q.y * e, q.z * e, q.w, ...P.slice(7, 27)] };
}

// Indicador fora do gatilho, encostado na lateral da arma: só ele se mexe, o resto fica no punho
function indicador(P0, F, alvo) {
  const P = Float64Array.from(P0), q = new THREE.Quaternion().fromArray(P0, 3), pos = v3(P0.slice(0, 3)), W = new THREE.Vector3(), X = new Float64Array(DED[0].length * 3), J = Array.from({ length: 4 }, () => new THREE.Vector3()), base = [0.05, 0.2, 0.28, 0.16]; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const custo = () => { dedo(0, P, X, J); let c = 0, mn = 1; for (let j = 0; j < DED[0].length; j++) { W.set(X[j * 3], X[j * 3 + 1], X[j * 3 + 2]).applyQuaternion(q).add(pos); const g = F(W.x, W.y, W.z); if (g < -0.0004) c += sq((g + 0.0004) / 0.0008) * 0.4; if (DED[0][j].k === 2) mn = Math.min(mn, g); } c += Math.min(12, sq(Math.max(0, mn) / 0.0015)); W.copy(J[3]).applyQuaternion(q).add(pos); c += sq((W.y - alvo[1]) / 0.007) + sq((W.z - alvo[2]) / 0.02) * 0.4 + (W.x < 0.006 ? 60 : 0); base.forEach((b, i) => { c += sq((P[7 + i] - b) / (i ? 0.35 : 0.16)) * 0.5; }); for (const i of [8, 9, 10]) if (P[i] < 0) c += sq(P[i] / 0.05); return c; };
  base.forEach((b, i) => { P[7 + i] = b; }); let m = custo(); for (let it = 0; it < 9000; it++) { const v = P.slice(7, 11), e = Math.max(0.04, 1 - it / 7000) * 0.3; for (let i = 0; i < 4; i++) P[7 + i] += r() * e * (i ? 1 : 0.5); const n = custo(); if (n < m) m = n; else P.set(v, 7); }
  return [...P];
}

async function trabalha(id) {
  globalThis.document ??= { createElement: () => ({ style: {}, getContext: () => new Proxy({}, { get: (t, k) => t[k] ?? (() => new Proxy(() => {}, { get: () => () => {}, apply: () => ({}) })), set: (t, k, v) => ((t[k] = v), true) }) }) }; globalThis.localStorage ??= { getItem: () => null, setItem: () => {} };
  const s = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }), { buildGun, loadArmas } = (globalThis.fetch = async (u) => new Response(await readFile(new URL('..' + String(u).split('?')[0], import.meta.url))), await s.ssrLoadModule('/src/games/ultima-rodada/models.js')), out = {}, log = [];
  const triangulos = (g) => { const t = []; g.updateMatrixWorld(true); g.traverse((o) => { if (!o.isMesh || ['gravura', 'lente'].includes(o.userData.tipo)) return; const p = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : p.count, v = new THREE.Vector3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, I ? I.getX(i) : i); t.push(v.x, v.y, v.z); } }); return t; };
  await loadArmas(); const [arma, faca] = id.split(':'), g = buildGun(arma, false, { knife: faca }), box = g.userData.box, LIMITES = [[Math.min(-0.09, box.min.x), -0.24, Math.max(-0.46, box.min.z - 0.02)], [Math.max(0.09, box.max.x), 0.2, Math.min(0.22, box.max.z + 0.05)]], F = campo(triangulos(g), ...LIMITES);
  if (process.env.CORTE) { // medidas do cabo e do guarda-mão, para escrever as receitas
    const t = triangulos(g), o = [], fatia = (eixo, v, f, l) => { const r = [[1, -1], [1, -1], [1, -1]]; for (let i = 0; i < t.length; i += 3) if (Math.abs(t[i + eixo] - v) < l && f(t[i], t[i + 1], t[i + 2])) for (let k = 0; k < 3; k++) { r[k][0] = Math.min(r[k][0], t[i + k]); r[k][1] = Math.max(r[k][1], t[i + k]); } return r.map((q, k) => 'xyz'[k] + ' ' + q.map((n) => (n * 1000).toFixed(0)).join('..')).filter((_, k) => k !== eixo).join(' '); };
    if (process.env.CORTE !== 'cabo') for (let z = -0.42; z < 0.06; z += 0.03) o.push(`z ${(z * 1000).toFixed(0)}: ` + fatia(2, z, (x, y) => y < 0.1, 0.012)); for (let y = -0.1; y < 0.03; y += 0.015) o.push(`y ${(y * 1000).toFixed(0)}: ` + fatia(1, y, (x, _, z) => z > -0.034 && z < 0.085, 0.006)); await s.close(); return { id, out: PEGADAS[id], log: [id, ...o] };
  }
  const { lerMao } = await s.ssrLoadModule('/src/games/ultima-rodada/malhaMao.js'); prepara(await lerMao('/src/assets/malhas/mao.bin')); let direita = null;
  for (const [nome, rec] of Object.entries(faca ? { punho: R.faca[faca] } : R[arma]).filter(([k]) => k !== 'reto')) {
    if (SO && !SO.includes(nome) && PEGADAS[id]?.[nome]) { out[nome] = PEGADAS[id][nome]; if (nome === 'punho') { direita = { P: out.punho }; if (PEGADAS[id].reto) out.reto = PEGADAS[id].reto; } continue; }
    const campoDe = rec.sobre ? campo([...triangulos(g), ...vestida(direita.P)], ...LIMITES) : rec.peca ? campo(triangulos(g.userData[rec.peca]), ...LIMITES) : F; // a segunda mão se apoia na arma e na primeira
    const r = [1, 2, 3, 4, 5, 6].map((k) => resolve(rec, campoDe, k)).sort((a, b) => a.custo - b.custo)[0]; if (nome === 'punho') { direita = r; if (rec.gat) out.reto = indicador(r.P, F, R[arma].reto ?? [0, 0.022, -0.078]).map((x) => +x.toFixed(4)); }
    out[nome] = r.P.map((x) => +x.toFixed(4)); log.push(`${id} ${nome}: custo ${r.custo.toFixed(1)}, atravessa ${(r.fundo * 1000).toFixed(1)} mm, encosta ${(r.toca * 100).toFixed(0)}%`);
  }
  await s.close(); return { id, out, log };
}
if (!isMainThread) { const r = await trabalha(workerData); parentPort.postMessage(r); process.exit(0); }
else {
  const so = process.argv.slice(2), fila = [...Object.keys(R).filter((k) => k !== 'faca'), ...FACAS.map((k) => 'faca:' + k)].filter((k) => !so.length || so.includes(k)), arq = new URL('../src/games/ultima-rodada/pegadas.js', import.meta.url), res = so.length ? { ...(await import(arq)).PEGADAS } : {};
  const um = async () => { while (fila.length) { const id = fila.shift(); const r = await new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: id }).on('message', ok).on('error', no)); console.log(r.log.join('\n')); res[id] = r.out; } };
  await Promise.all([um(), um(), um(), um()]); if (process.env.CORTE) process.exit(0);
  writeFileSync(arq, `// Feito por \`npm run pegada\` (tools/pegada.mjs): pulso [x, y, z], giro [x, y, z, w] e 4 ângulos por dedo\nexport const PEGADAS = {\n${Object.keys(res).sort().map((k) => `  '${k}': {\n${Object.entries(res[k]).map(([n, p]) => `    ${n}: [${p.join(', ')}],`).join('\n')}\n  },`).join('\n')}\n};\n`);
  process.exit(0);
}
