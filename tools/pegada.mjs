// Encaixa as mãos em cada arma: encosta a palma, fecha dedo por dedo até tocar a peça, sem atravessar.
// `npm run pegada` refaz src/games/ultima-rodada/pegadas.js. Rode quando mudar a forma de uma arma.
import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as THREE from 'three';
import { createServer } from 'vite';
import { CADEIAS, DOBRA, RAIOS } from '../src/games/ultima-rodada/ossosMao.js';

const G = Math.PI / 180, v3 = (a) => new THREE.Vector3(...a), H = 0.002, FACAS = ['tatica', 'baioneta', 'cacadora', 'garra', 'asa'];
// ── Receitas: C = ponto da arma sob a palma, F = para onde os dedos apontam, N = para onde a palma olha ──
const punho = (y = -0.045, gat = [0.0, -0.004, -0.0485], larg = 0.017, z = 0) => ({ C: [larg, y, 0.034 + z], F: [0.3, -0.16, -0.94], N: [-0.95, 0, -0.3], solto: 0.5, gat, pol: [-larg - 0.0115, -0.004, -0.004 + z] });
const apoio = (z, y, x, topo) => ({ esq: 1, C: [x, y, z], F: [0.66, -0.3, -0.7], N: [0.66, 0.72, 0.18], solto: 0.9, pol: [x - 0.0145, topo, z - 0.075], cheio: 1 });
const lata = (y, z, x = -0.013) => ({ esq: 1, C: [x, y, z], F: [0.12, 0.42, -0.9], N: [0.98, -0.02, 0.12], solto: 1 });
const porCima = (z, y, f = [0.82, -0.05, -0.55]) => ({ esq: 1, C: [0, y, z], F: f, N: [0.1, -0.98, 0.05], solto: 1 });
const R = {
  vento: { punho: punho(-0.05, [0, 0.003, -0.047], 0.0145, 0.012), apoio: { esq: 1, sobre: 1, C: [-0.036, -0.052, 0.012], F: [0.22, -0.12, -0.96], N: [0.97, 0.05, 0.2], solto: 1, pol: [-0.027, 0.03, -0.055] }, pente: { esq: 1, C: [-0.004, -0.114, 0.036], F: [0.42, 0.2, -0.88], N: [0.2, 0.97, 0.1], solto: 1 }, ferrolho: porCima(0.012, 0.079) },
  trovao: { punho: punho(-0.05, [0, 0.004, -0.05], 0.018, 0.01), apoio: { esq: 1, sobre: 1, C: [-0.04, -0.052, 0.01], F: [0.22, -0.12, -0.96], N: [0.97, 0.05, 0.2], solto: 1, pol: [-0.028, 0.032, -0.06] }, pente: { esq: 1, C: [-0.004, -0.114, 0.036], F: [0.42, 0.2, -0.88], N: [0.2, 0.97, 0.1], solto: 1 }, ferrolho: porCima(0.012, 0.086) },
  brisa: { punho: punho(), apoio: apoio(-0.165, 0.018, -0.016, 0.045), pente: lata(-0.12, -0.1), ferrolho: porCima(-0.165, 0.1) },
  falcao: { punho: punho(-0.045, [0, -0.004, -0.0505], 0.017, 0.004), apoio: apoio(-0.265, 0.031, -0.0195, 0.06), pente: lata(-0.1, -0.13), ferrolho: porCima(0.1, 0.09) },
  marreta: { punho: punho(-0.045, [0, -0.006, -0.0505], 0.017, 0.004), apoio: apoio(-0.27, 0.012, -0.018, 0.045), pente: lata(-0.105, -0.13), ferrolho: porCima(-0.13, 0.093) },
  arpao: { punho: punho(-0.045, [0, -0.008, -0.0505], 0.018, 0.004), apoio: apoio(-0.25, 0.0, -0.018, 0.036), pente: lata(-0.06, -0.12, -0.016), ferrolho: { pinca: [0.06, 0.044, 0.075], C: [0.09, 0.03, 0.14], F: [-0.35, 0.3, -0.88], N: [-0.8, -0.58, 0.1], solto: 1.4 } },
  faca: Object.fromEntries(FACAS.map((k) => [k, { C: [0.0125, -0.042, 0.02], F: [0.25, -0.36, -0.9], N: [-0.96, 0, -0.26], solto: 0.6, pol: [-0.021, -0.012, -0.012] }])),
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

// ── A mão como bolinhas ──
const PALMA = [[-0.012, -0.0045, -0.062, 0.0132, 1], [0.005, -0.0045, -0.062, 0.0135, 1], [0.021, -0.0065, -0.057, 0.0125, 1], [0.0255, -0.0105, -0.034, 0.0125, 1], [-0.017, -0.011, -0.03, 0.014, 0.6], [0, -0.002, -0.004, 0.0195, 0], [0, -0.0015, 0.03, 0.022, 0], [-0.0265, 0.0005, -0.086, 0.0118, 0.7], [-0.0055, 0.0032, -0.09, 0.012, 0.7], [0.0165, 0.0008, -0.084, 0.0116, 0.7], [0.0345, -0.0045, -0.075, 0.0108, 0.7]];
const REST = CADEIAS.map((c) => c.pts.map(v3)), SEG = REST.map((p) => [1, 2, 3].map((k) => p[k].clone().sub(p[k - 1]))), EIXO = CADEIAS.map((c) => v3(c.eixo).normalize()), Y = new THREE.Vector3(0, 1, 0);
const TS = [[0.3, 0.62, 0.95], [0.35, 0.65, 0.98], [0.35, 0.7]], qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), tv = new THREE.Vector3();
function dedo(d, P, out) { // bolinhas [x,y,z,raio] do dedo d no espaço da mão
  const i = 7 + d * 4, r = d === 4 ? [0, 0, 0] : DOBRA, p = tv.copy(REST[d][0]); let n = 0;
  qa.setFromAxisAngle(Y, P[i]);
  for (let k = 0; k < 3; k++) { qa.multiply(qb.setFromAxisAngle(EIXO[d], P[i + 1 + k] - r[k])); const s = SEG[d][k].clone().applyQuaternion(qa), R0 = RAIOS[d] * (1.02 - k * 0.07); for (const t of TS[k]) { const o = (out[n++] ??= [0, 0, 0, 0]); o[0] = p.x + s.x * t; o[1] = p.y + s.y * t; o[2] = p.z + s.z * t; o[3] = R0 * (k === 2 ? 0.93 : 1); } p.add(s); }
  return out;
}
const PESO = [0.25, 0.3, 0.4, 0.6, 0.8, 0.8, 1, 1.2], RETO = [[4, 24, 30, 18], [0, 30, 36, 22], [-3, 34, 38, 24], [-6, 38, 40, 24], [0, 4, 14, 12]].map((d) => d.map((x) => x * G));
const LIM = [[-14, 14], [-12, 92], [2, 108], [0, 78]], LIMP = [[-38, 34], [-32, 52], [-12, 62], [-10, 78]];

function resolve(rec, F, semente) {
  // A mão esquerda é resolvida como direita num mundo espelhado
  const e = rec.esq ? -1 : 1, D = (p) => { let d = F(p.x * e, p.y, p.z); if (rec.obst) for (const o of rec.obst) { const q = Math.hypot(p.x - o[0], p.y - o[1], p.z - o[2]) - o[3]; if (q < d) d = q; } return d; };
  const m = (a) => new THREE.Vector3(a[0] * e, a[1], a[2]), f = m(rec.F).normalize(), nn = m(rec.N); nn.addScaledVector(f, -nn.dot(f)).normalize();
  const Yh = nn.clone().negate(), Zh = f.clone().negate(), Xh = Yh.clone().cross(Zh), q0 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xh, Yh, Zh)), p0 = m(rec.C).addScaledVector(nn, -0.0185).addScaledVector(f, -0.055);
  const P = new Float64Array(33); RETO.forEach((d, i) => d.forEach((x, k) => { P[7 + i * 4 + k] = x; })); // 27..32: ajuste do pulso
  const gat = rec.gat && m(rec.gat), pol = rec.pol && m(rec.pol), pin = rec.pinca && m(rec.pinca), q = new THREE.Quaternion(), eu = new THREE.Euler(), W = new THREE.Vector3(), pos = new THREE.Vector3(), B = [[], [], [], [], []], wB = [[], [], [], [], []];
  const pulso = () => { q.copy(q0).multiply(qa.setFromEuler(eu.set(P[30], P[31], P[32]))); pos.set(P[27], P[28], P[29]).add(p0); };
  { let r = semente * 131 + 7; const u = () => ((r = (r * 16807) % 2147483647) / 2147483647) * 2 - 1, ab = u(); if (semente > 1) for (let d = 0; d < 5; d++) { P[8 + d * 4] += (ab * 0.4 + u() * 0.25) * (d === 4 ? 0.6 : 1); P[9 + d * 4] += -ab * 0.3 + u() * 0.3; P[10 + d * 4] += u() * 0.2; } }
  const mundo = (o) => W.set(o[0], o[1], o[2]).applyQuaternion(q).add(pos), sq = (x) => x * x;
  const custoDedo = (d) => {
    dedo(d, P, B[d]); let c = 0; const i = 7 + d * 4, L = d === 4 ? LIMP : LIM, livre = (d === 0 && gat) || (pin && d > 1);
    B[d].forEach((o, k) => { const g = D(mundo(o)) - o[3], w = (wB[d][k] ??= new THREE.Vector4()); w.set(W.x, W.y, W.z, o[3]); if (g < -0.0009) c += sq((g + 0.0009) / 0.0009) * 1.2; else if (!livre && !(d === 4 && (pol || pin))) c += PESO[k] * Math.min(d === 4 ? 6 : 14, sq(g / 0.007)) * (rec.cheio ? 0.9 : 0.5); });
    for (let k = 0; k < 4; k++) { const x = P[i + k] / G; if (x < L[k][0]) c += sq((x - L[k][0]) / 3); if (x > L[k][1]) c += sq((x - L[k][1]) / 3); }
    c += sq((P[i] - RETO[d][0]) / (d === 4 ? 0.4 : 0.1)) * 0.5 + (d === 4 ? sq((P[i + 3] - P[i + 2] * 0.6 - 0.1) / 0.5) * 0.3 : sq((P[i + 3] - P[i + 2] * 0.55) / 0.3) * 0.5 + sq((P[i + 1] - 0.7) / 0.9) * 0.15);
    const w = wB[d][7];
    if (d === 0 && gat) c += (sq((w.y - gat.y) / 0.004) + sq((w.z - (gat.z - w.w)) / 0.003) + sq((w.x - gat.x + 0.004) / 0.006)) * 2;
    if (d === 4 && pol) c += (sq((w.x - pol.x) / 0.006) + sq((w.y - pol.y) / 0.012) + sq((w.z - pol.z) / 0.014)) * 0.8;
    if (pin && d < 2) c += sq((Math.hypot(w.x - pin.x - 0.012, w.y - pin.y - 0.01, w.z - pin.z + 0.008 - d * 0.004) - 0.012) / 0.004) * 2;
    if (pin && d === 4) c += sq((Math.hypot(w.x - pin.x, w.y - pin.y + 0.004, w.z - pin.z - 0.006) - 0.022) / 0.004) * 2;
    return c;
  };
  const vizinho = (a, b) => { let c = 0; for (const u of wB[a]) for (const v of wB[b]) { const g = Math.hypot(u.x - v.x, u.y - v.y, u.z - v.z) - (u.w + v.w) * 0.97; if (g < 0) c += sq(g / 0.0014); } return c; };
  const PARES = [[0, 1], [1, 2], [2, 3], [0, 4], [1, 4], [2, 4]], cv = new Array(6);
  const custoPulso = () => { let c = (sq(P[27] / 0.014) + sq(P[28] / 0.014) + sq(P[29] / 0.014) + sq(P[30] / 0.3) + sq(P[31] / 0.3) + sq(P[32] / 0.3)) * (0.7 / rec.solto); for (const o of PALMA) { const g = D(mundo(o)) - o[3]; if (g < -0.0012) c += sq((g + 0.0012) / 0.0009) * 1.4; else if (!pin) c += o[4] * Math.min(8, sq(g / 0.007)) * 0.55; } return c; };
  let cd = [], cp = 0; const total = () => { pulso(); cp = custoPulso(); cd = [0, 1, 2, 3, 4].map(custoDedo); PARES.forEach(([a, b], i) => { cv[i] = vizinho(a, b); }); return cp + cd.reduce((a, b) => a + b) + cv.reduce((a, b) => a + b); };
  let s = semente * 7919 + 1; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; }, gau = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.283 * rnd());
  let melhor = total(), passo = 1; const velho = new Float64Array(33);
  for (let it = 0; it < 16000; it++) { // sorteia um dedo ou o pulso, guarda se melhorou
    velho.set(P); passo = Math.max(0.03, 1 - it / 13000); const esc = passo * (rnd() < 0.3 ? 2 : rnd() < 0.5 ? 0.25 : 0.8), quem = (rnd() * 7) | 0;
    if (quem < 5) { const i = 7 + quem * 4; for (let k = 0; k < 4; k++) if (rnd() < 0.7) P[i + k] += gau() * 0.13 * esc * (k ? 1 : 0.5); const a = cd[quem], n = custoDedo(quem); let dif = n - a; const nv = []; PARES.forEach(([x, y], j) => { if (x === quem || y === quem) { nv[j] = vizinho(x, y); dif += nv[j] - cv[j]; } }); if (dif < 0) { cd[quem] = n; nv.forEach((z, j) => { cv[j] = z; }); melhor += dif; } else { P.set(velho); custoDedo(quem); } }
    else { for (let k = 27; k < 33; k++) if (rnd() < 0.6) P[k] += gau() * (k < 30 ? 0.0035 : 0.07) * esc; const g = [cp, cd, [...cv]], n = total(); if (n < melhor) melhor = n; else { P.set(velho); pulso(); [cp, cd] = g; g[2].forEach((z, j) => { cv[j] = z; }); for (let d = 0; d < 5; d++) custoDedo(d); } }
  }
  melhor = total(); let fundo = 0, toca = 0, tot = 0; for (const [d, l] of wB.entries()) for (const w of l) { const g = D(W.set(w.x, w.y, w.z)) - w.w; fundo = Math.min(fundo, g); if (!(d === 0 && gat)) { tot++; if (g < 0.0025) toca++; } }
  const bolas = [...PALMA.map((o) => { mundo(o); return [W.x, W.y, W.z, o[3]]; }), ...wB.flat().map((w) => [w.x, w.y, w.z, w.w])];
  return { custo: melhor, fundo, toca: toca / tot, P: [pos.x * e, pos.y, pos.z, q.x, q.y * e, q.z * e, q.w, ...P.slice(7, 27)], bolas };
}

// Indicador fora do gatilho, encostado na lateral da arma: só ele se mexe, o resto fica no punho
function indicador(P0, F, alvo) {
  const P = Float64Array.from(P0), q = new THREE.Quaternion().fromArray(P0, 3), pos = v3(P0.slice(0, 3)), W = new THREE.Vector3(), B = [], base = [0, 0.3, 0.25, 0.15], rnd = Math.random; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1; void rnd;
  const custo = () => { dedo(0, P, B); let c = 0; B.forEach((o, k) => { W.set(o[0], o[1], o[2]).applyQuaternion(q).add(pos); const g = F(W.x, W.y, W.z) - o[3]; c += g < -0.0006 ? ((g + 0.0006) / 0.0008) ** 2 * 1.5 : k > 4 ? Math.min(6, (g / 0.006) ** 2) * 0.6 : 0; if (k === 7) c += ((W.y - alvo[1]) / 0.007) ** 2 + ((W.z - alvo[2]) / 0.02) ** 2 * 0.5 + (W.x < 0.008 ? 60 : 0); }); base.forEach((b, i) => { c += ((P[7 + i] - b) / (i ? 0.45 : 0.16)) ** 2 * 0.3; }); for (const i of [8, 9, 10]) if (P[i] < -0.05) c += ((P[i] + 0.05) / 0.05) ** 2; return c; };
  base.forEach((b, i) => { P[7 + i] = b; }); let m = custo(); for (let it = 0; it < 9000; it++) { const v = P.slice(7, 11), e = Math.max(0.04, 1 - it / 7000) * 0.3; for (let i = 0; i < 4; i++) P[7 + i] += r() * e * (i ? 1 : 0.5); const n = custo(); if (n < m) m = n; else P.set(v, 7); }
  return [...P];
}

async function trabalha(id) {
  globalThis.document ??= { createElement: () => ({ style: {}, getContext: () => new Proxy({}, { get: (t, k) => t[k] ?? (() => new Proxy(() => {}, { get: () => () => {}, apply: () => ({}) })), set: (t, k, v) => ((t[k] = v), true) }) }) }; globalThis.localStorage ??= { getItem: () => null, setItem: () => {} };
  const s = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }), { buildGun, loadArmas } = (globalThis.fetch = async (u) => new Response(await readFile(new URL('..' + String(u).split('?')[0], import.meta.url))), await s.ssrLoadModule('/src/games/ultima-rodada/models.js')), out = {}, log = [];
  const triangulos = (g) => { const t = []; g.updateMatrixWorld(true); g.traverse((o) => { if (!o.isMesh || ['gravura', 'lente'].includes(o.userData.tipo)) return; const p = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : p.count, v = new THREE.Vector3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, I ? I.getX(i) : i); t.push(v.x, v.y, v.z); } }); return t; };
  await loadArmas(); const [arma, faca] = id.split(':'), g = buildGun(arma, false, { knife: faca }), box = g.userData.box, F = campo(triangulos(g), [Math.min(-0.09, box.min.x), -0.24, Math.max(-0.46, box.min.z - 0.02)], [Math.max(0.09, box.max.x), 0.2, Math.min(0.22, box.max.z + 0.05)]);
  let direita = null;
  for (const [nome, rec] of Object.entries(faca ? { punho: R.faca[faca] } : R[arma])) {
    if (rec.sobre) rec.obst = direita.bolas.map((b) => [-b[0], b[1], b[2], b[3]]);
    const r = [1, 2, 3, 4, 5, 6, 7].map((k) => resolve(rec, F, k)).sort((a, b) => a.custo - b.custo)[0]; if (nome === 'punho') { direita = r; if (!faca) out.reto = indicador(r.P, F, R[arma].reto ?? [0, 0.022, -0.078]).map((x) => +x.toFixed(4)); }
    out[nome] = r.P.map((x) => +x.toFixed(4)); log.push(`${id} ${nome}: custo ${r.custo.toFixed(1)}, atravessa ${(r.fundo * 1000).toFixed(1)} mm, encosta ${(r.toca * 100).toFixed(0)}%`);
  }
  await s.close(); return { id, out, log };
}
if (!isMainThread) { const r = await trabalha(workerData); parentPort.postMessage(r); process.exit(0); }
else {
  const so = process.argv.slice(2), fila = [...Object.keys(R).filter((k) => k !== 'faca'), ...FACAS.map((k) => 'faca:' + k)].filter((k) => !so.length || so.includes(k)), arq = new URL('../src/games/ultima-rodada/pegadas.js', import.meta.url), res = so.length ? { ...(await import(arq)).PEGADAS } : {};
  const um = async () => { while (fila.length) { const id = fila.shift(); const r = await new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: id }).on('message', ok).on('error', no)); console.log(r.log.join('\n')); res[id] = r.out; } };
  await Promise.all([um(), um(), um()]);
  writeFileSync(arq, `// Feito por \`npm run pegada\` (tools/pegada.mjs): pulso [x, y, z], giro [x, y, z, w] e 4 ângulos por dedo\nexport const PEGADAS = {\n${Object.keys(res).sort().map((k) => `  '${k}': {\n${Object.entries(res[k]).map(([n, p]) => `    ${n}: [${p.join(', ')}],`).join('\n')}\n  },`).join('\n')}\n};\n`);
  process.exit(0);
}
