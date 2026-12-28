// Monta src/assets/malhas/gente.bin a partir dos dados do MakeHuman (CC0), empacotados no npm como "ara3d-data".
//   npm pack ara3d-data && tar xzf ara3d-data-*.tgz && node tools/gente.mjs package/assets
// O jogo recebe o corpo neutro, as formas (rosto, idade, músculo…), roupas e cabelos presos ao corpo, e veste cada pessoa na hora.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MeshoptSimplifier as MS } from 'meshoptimizer';
await MS.ready;
const DIR = process.argv[2] || 'package/assets', TIPO = { Float32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array };
function pack(f) {
  const b = gunzipSync(readFileSync(`${DIR}/${f}.pack`)), n = b.readUInt32LE(4), h = JSON.parse(b.subarray(8, 8 + n).toString()), a = new Uint8Array(b.subarray(8 + n)).buffer, o = { meta: h.meta };
  for (const e of h.arrays) o[e.name] = new TIPO[e.type](a, e.offset, e.length);
  return o;
}
const base = pack('base'), alvos = pack('targets'), NB = 13380, NT = base.meta.vertexCount;
const s16 = (a, b) => ((a | (b << 8)) << 16) >> 16;
function alvo(nome) {
  const t = alvos.meta.targets[nome]; if (!t) throw Error('sem ' + nome);
  const D = new Float32Array(NT * 3); let i = 0, x = 0, y = 0, z = 0;
  for (let k = t[0]; k < t[0] + t[1]; k++) { i += alvos.idx[k]; x = ((x + s16(alvos.xlo[k], alvos.xhi[k])) << 16) >> 16; y = ((y + s16(alvos.ylo[k], alvos.yhi[k])) << 16) >> 16; z = ((z + s16(alvos.zlo[k], alvos.zhi[k])) << 16) >> 16; D[i * 3] = x * t[2]; D[i * 3 + 1] = y * t[2]; D[i * 3 + 2] = z * t[2]; }
  return D;
}
const soma = (P, D, w = 1) => { for (let i = 0; i < P.length; i++) P[i] += D[i] * w; return P; };
const junta = (...L) => { const D = new Float32Array(NT * 3); for (const [n, w] of L) soma(D, alvo(n), w); return D; };
const MAC = 'macrodetails/', RA = { m: {}, f: {} };
for (const s of ['m', 'f']) for (const r of ['caucasian', 'african', 'asian']) RA[s][r] = alvo(`${MAC}${r}-${s === 'm' ? 'male' : 'female'}-young`);
const P0 = new Float32Array(base.positions), nulo = (P) => { for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) P[i] = 0; return P; };
const NEU = {}; for (const s of ['m', 'f']) NEU[s] = soma(soma(new Float32Array(P0), RA[s].caucasian, 0.6), RA[s].african, 0.4);

// ---- formas que o jogo pode misturar
const FORMAS = {};
const forma = (n, D, corte = 0.004) => { FORMAS[n] = { D, corte }; };
for (const s of ['m', 'f']) {
  const g = s === 'm' ? 'male' : 'female', d = (k) => { const D = new Float32Array(RA[s][k]); return soma(D, soma(new Float32Array(NEU[s]), P0, -1), -1); };
  forma(s + '_eu', d('caucasian'), 0.006); forma(s + '_af', d('african'), 0.006); forma(s + '_as', d('asian'), 0.006);
  forma(s + '_forte', alvo(`${MAC}universal-${g}-young-maxmuscle-averageweight`), 0.008); forma(s + '_fraco', alvo(`${MAC}universal-${g}-young-minmuscle-averageweight`), 0.008);
  forma(s + '_gordo', alvo(`${MAC}universal-${g}-young-averagemuscle-maxweight`), 0.008); forma(s + '_magro', alvo(`${MAC}universal-${g}-young-averagemuscle-minweight`), 0.008);
}
forma('f_busto', alvo('breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness'), 0.006); forma('f_busto-', alvo('breast/female-young-averagemuscle-averageweight-mincup-averagefirmness'), 0.006);
forma('idade', alvo('head/head-age-incr')); forma('barriga', alvo('stomach/stomach-pregnant-incr'), 0.008); forma('peitoral', alvo('torso/torso-muscle-pectoral-incr'), 0.006);
const par = (n, mais, menos) => { const F = (l) => junta(...l.map((x) => (Array.isArray(x) ? x : [x, 1]))); forma(n, F(mais), 0.002); if (menos) forma(n + '-', F(menos), 0.002); };
const lr = (g, n) => [`${g}/l-${n}`, `${g}/r-${n}`];
par('nariz_largo', ['nose/nose-scale-horiz-incr', ['nose/nose-flaring-incr', 0.5]], ['nose/nose-scale-horiz-decr', ['nose/nose-width2-decr', 0.5]]);
par('nariz_comprido', ['nose/nose-scale-vert-incr'], ['nose/nose-scale-vert-decr']); par('nariz_ponta', ['nose/nose-point-up'], ['nose/nose-point-down']); par('nariz_adunco', ['nose/nose-hump-incr'], ['nose/nose-curve-concave']); par('nariz_grande', ['nose/nose-volume-incr', ['nose/nose-scale-depth-incr', 0.6]], ['nose/nose-volume-decr', ['nose/nose-scale-depth-decr', 0.6]]);
par('queixo_largo', ['chin/chin-width-incr'], ['chin/chin-width-decr']); par('queixo_projetado', ['chin/chin-prominent-incr'], ['chin/chin-prominent-decr']); par('queixo_alto', ['chin/chin-height-incr'], ['chin/chin-height-decr']); par('mandibula', ['chin/chin-bones-incr'], ['chin/chin-bones-decr']);
par('bochecha', lr('cheek', 'cheek-volume-incr'), lr('cheek', 'cheek-volume-decr')); par('maca', lr('cheek', 'cheek-bones-incr'), lr('cheek', 'cheek-bones-decr'));
par('olho_grande', lr('eyes', 'eye-scale-incr'), lr('eyes', 'eye-scale-decr')); par('olho_aberto', lr('eyes', 'eye-height2-incr'), lr('eyes', 'eye-height2-decr')); par('olho_puxado', lr('eyes', 'eye-corner2-up'), lr('eyes', 'eye-corner2-down')); par('olho_afastado', lr('eyes', 'eye-trans-out'), lr('eyes', 'eye-trans-in')); par('olho_bolsa', lr('eyes', 'eye-bag-incr'));
par('boca_larga', ['mouth/mouth-scale-horiz-incr'], ['mouth/mouth-scale-horiz-decr']); par('labio', ['mouth/mouth-upperlip-volume-incr', 'mouth/mouth-lowerlip-volume-incr', ['mouth/mouth-lowerlip-height-incr', 0.5], ['mouth/mouth-upperlip-height-incr', 0.5]], ['mouth/mouth-upperlip-volume-decr', 'mouth/mouth-lowerlip-volume-decr']);
par('rosto_quadrado', ['head/head-square']); par('rosto_redondo', ['head/head-round']); par('rosto_oval', ['head/head-oval']); par('rosto_longo', ['head/head-rectangular']); par('rosto_triangular', ['head/head-invertedtriangular']); par('rosto_diamante', ['head/head-diamond']); par('rosto_gordo', ['head/head-fat-incr'], ['head/head-fat-decr']);
par('testa', ['forehead/forehead-scale-vert-incr'], ['forehead/forehead-scale-vert-decr']); par('sobrancelha', ['eyebrows/eyebrows-angle-up'], ['eyebrows/eyebrows-angle-down']); par('sobrancelha_alta', ['eyebrows/eyebrows-trans-up'], ['eyebrows/eyebrows-trans-down']); par('orelha', [...lr('ears', 'ear-wing-incr')], lr('ears', 'ear-wing-decr')); par('pescoco', ['neck/neck-scale-horiz-incr', 'neck/neck-scale-depth-incr'], ['neck/neck-scale-horiz-decr', 'neck/neck-scale-depth-decr']);
const EX = 'expression/units/caucasian/'; par('sorriso', [EX + 'mouth-corner-puller', [EX + 'eye-left-slit', 0.25], [EX + 'eye-right-slit', 0.25]]); par('serio', [[EX + 'eyebrows-left-down', 1], [EX + 'eyebrows-right-down', 1]]);
const FECHA = junta([EX + 'eye-left-closure', 1], [EX + 'eye-right-closure', 1]);

// ---- ossos: os 163 do MakeHuman viram os do jogo
export const OSSOS = ['hips', 'spine', 'chest', 'neck', 'head', 'upperL', 'foreL', 'handL', 'thighL', 'shinL', 'footL', 'upperR', 'foreR', 'handR', 'thighR', 'shinR', 'footR', 'dedosL', 'pontasL', 'polegarL', 'dedosR', 'pontasR', 'polegarR', 'olhoL', 'olhoR', 'palpebra', 'queixo'];
const OI = Object.fromEntries(OSSOS.map((n, i) => [n, i]));
const mapa = (n) => {
  const [b, l] = n.split('.'), S = l || '';
  if (/^(root|pelvis|spine05)/.test(b)) return 'hips'; if (/^spine0[43]/.test(b)) return 'spine'; if (/^(spine0[21]|clavicle|shoulder01|breast)/.test(b)) return 'chest';
  if (/^neck/.test(b)) return 'neck'; if (/^upperarm/.test(b)) return 'upper' + S; if (/^lowerarm/.test(b)) return 'fore' + S; if (/^(wrist|metacarpal)/.test(b)) return 'hand' + S;
  if (/^finger1/.test(b)) return 'polegar' + S; if (/^finger[2-5]-1/.test(b)) return 'dedos' + S; if (/^finger/.test(b)) return 'pontas' + S;
  if (/^upperleg/.test(b)) return 'thigh' + S; if (/^lowerleg/.test(b)) return 'shin' + S; if (/^(foot|toe)/.test(b)) return 'foot' + S;
  if (/^eye/.test(b)) return 'olho' + S; if (/^(jaw|tongue|oris0[67]|special0[13])/.test(b)) return b.startsWith('special') ? 'head' : 'queixo'; return 'head';
};
const BM = base.meta.bones.map((b) => OI[mapa(b.name)]), W = [];
for (let v = 0; v < NT; v++) { const w = new Map(); for (let k = base.wOff[v]; k < base.wOff[v + 1]; k++) { const b = BM[base.wBone[k]]; w.set(b, (w.get(b) || 0) + base.wVal[k]); } W.push(w); }
const J = base.meta.joints, centro = (P, ids) => { const c = [0, 0, 0]; for (const i of ids) for (let k = 0; k < 3; k++) c[k] += P[i * 3 + k] / ids.length; return c; };
{ // pálpebra: peso proporcional ao quanto o ponto desce quando o olho fecha
  const c = centro(NEU.m, J['eye.L____head']); let mx = 0; for (let v = 0; v < NB; v++) mx = Math.max(mx, Math.hypot(FECHA[v * 3 + 1], FECHA[v * 3 + 2]));
  for (let v = 0; v < NB; v++) { const d = Math.hypot(FECHA[v * 3], FECHA[v * 3 + 1], FECHA[v * 3 + 2]), y = NEU.m[v * 3 + 1] - c[1]; if (d < 0.004 || FECHA[v * 3 + 1] > 0) continue; const p = Math.min(1, (d / mx) * 1.02); const w = new Map(); for (const [b, q] of W[v]) w.set(b, q * (1 - p)); w.set(OI.palpebra, p); W[v] = w; void y; }
}
const JUNTAS = { hips: 'root____head', spine: 'spine04____head', chest: 'spine02____head', neck: 'neck01____head', head: 'head____head', queixo: 'jaw____head' };
for (const S of ['L', 'R']) Object.assign(JUNTAS, { ['upper' + S]: `upperarm01.${S}____head`, ['fore' + S]: `lowerarm01.${S}____head`, ['hand' + S]: `wrist.${S}____head`, ['thigh' + S]: `upperleg01.${S}____head`, ['shin' + S]: `lowerleg01.${S}____head`, ['foot' + S]: `foot.${S}____head`, ['dedos' + S]: `finger3-1.${S}____head`, ['pontas' + S]: `finger3-2.${S}____head`, ['polegar' + S]: `finger1-1.${S}____head`, ['olho' + S]: `eye.${S}____head`, ['pe' + S]: `toe2-1.${S}____head`, ['mindinho' + S]: `finger5-1.${S}____head`, ['indicador' + S]: `finger2-1.${S}____head`, ['ponta' + S]: `finger3-3.${S}____tail` });

// ---- geometria
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a) || 1e-9;
function normais(P, T) { const N = new Float32Array(P.length); for (let i = 0; i < T.length; i += 3) { const [a, b, c] = [T[i] * 3, T[i + 1] * 3, T[i + 2] * 3], n = cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]); for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q + k] += n[k]; } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; for (let k = 0; k < 3; k++) N[i + k] /= l; } return N; }
// faces (quads) → vértices de desenho únicos por (posição, uv)
function abre(fv, fu, uvs, fs, usa = () => true) {
  const v = [], uv = [], T = [], TP = [], m = new Map(), id = (a, b) => { const k = a * 100000 + b; let r = m.get(k); if (r === undefined) { r = v.length; m.set(k, r); v.push(a); uv.push(uvs[b * 2], uvs[b * 2 + 1]); } return r; };
  for (let f = 0; f < fv.length / 4; f++) { const q = [0, 1, 2, 3].map((k) => fv[f * 4 + k]); if (!usa(q)) continue; const r = q.map((a, k) => id(a, fu[f * 4 + k])); T.push(r[0], r[1], r[2]); TP.push(q[0], q[1], q[2]); if (!fs || fs[f] > 3) { T.push(r[0], r[2], r[3]); TP.push(q[0], q[2], q[3]); } }
  return { v, uv, T, TP };
}
// Oclusão: quanto de céu cada ponto enxerga, medido de 72 direções
function oclusao(P, N, ocl, dirs = 72, R = 320) {
  const n = P.length / 3, soma = new Float32Array(n), tot = new Float32Array(n), B = new Float32Array(R * R), E = 9.2, k = R / (2 * E);
  for (let d = 0; d < dirs; d++) {
    const y = 1 - (2 * (d + 0.5)) / dirs, r = Math.sqrt(1 - y * y), a = d * 2.39996, D = [Math.cos(a) * r, y, Math.sin(a) * r], U = cross(Math.abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0], D), lu = len(U); for (let i = 0; i < 3; i++) U[i] /= lu; const V = cross(D, U);
    B.fill(-1e9);
    for (const [Q, T] of ocl) {
      const m = Q.length / 3, sx = new Float32Array(m), sy = new Float32Array(m), sz = new Float32Array(m);
      for (let i = 0; i < m; i++) { const x = Q[i * 3], yy = Q[i * 3 + 1], z = Q[i * 3 + 2]; sx[i] = (x * U[0] + yy * U[1] + z * U[2] + E) * k; sy[i] = (x * V[0] + yy * V[1] + z * V[2] + E) * k; sz[i] = x * D[0] + yy * D[1] + z * D[2]; }
      for (let t = 0; t < T.length; t += 3) { const a = T[t], b = T[t + 1], c = T[t + 2], x0 = Math.max(0, Math.ceil(Math.min(sx[a], sx[b], sx[c]) - 0.5)), x1 = Math.min(R - 1, Math.floor(Math.max(sx[a], sx[b], sx[c]) + 0.5)), y0 = Math.max(0, Math.ceil(Math.min(sy[a], sy[b], sy[c]) - 0.5)), y1 = Math.min(R - 1, Math.floor(Math.max(sy[a], sy[b], sy[c]) + 0.5)), ar = (sx[b] - sx[a]) * (sy[c] - sy[a]) - (sx[c] - sx[a]) * (sy[b] - sy[a]); if (Math.abs(ar) < 1e-6) continue;
        for (let yy = y0; yy <= y1; yy++) for (let x = x0; x <= x1; x++) { const w1 = ((x - sx[a]) * (sy[c] - sy[a]) - (sx[c] - sx[a]) * (yy - sy[a])) / ar, w2 = ((sx[b] - sx[a]) * (yy - sy[a]) - (x - sx[a]) * (sy[b] - sy[a])) / ar; if (w1 < -0.01 || w2 < -0.01 || w1 + w2 > 1.01) continue; const z = sz[a] + (sz[b] - sz[a]) * w1 + (sz[c] - sz[a]) * w2, o = yy * R + x; if (z > B[o]) B[o] = z; } }
    }
    for (let i = 0; i < n; i++) { const c = N[i * 3] * D[0] + N[i * 3 + 1] * D[1] + N[i * 3 + 2] * D[2]; if (c <= 0.05) continue; const x = P[i * 3] + N[i * 3] * 0.05, yy = P[i * 3 + 1] + N[i * 3 + 1] * 0.05, z = P[i * 3 + 2] + N[i * 3 + 2] * 0.05, X = Math.round((x * U[0] + yy * U[1] + z * U[2] + E) * k), Y = Math.round((x * V[0] + yy * V[1] + z * V[2] + E) * k), q = x * D[0] + yy * D[1] + z * D[2]; tot[i] += c; if (X < 0 || Y < 0 || X >= R || Y >= R || B[Y * R + X] < q + 0.05) soma[i] += c; }
  }
  return soma.map((s, i) => (tot[i] ? s / tot[i] : 1));
}
const corpo = abre(base.faceVerts, base.faceUVs, base.uvs, null), NN = { m: normais(NEU.m.subarray(0, NB * 3), corpo.TP), f: normais(NEU.f.subarray(0, NB * 3), corpo.TP) };
const cAO = oclusao(NEU.m.subarray(0, NB * 3), NN.m, [[NEU.m, corpo.TP]]);

// ---- peças presas ao corpo: cada ponto = 3 pontos do corpo + deslocamento
const PECAS = {};
const escalaDe = (P, s) => s.map(([a, b, d], k) => Math.abs(P[a * 3 + k] - P[b * 3 + k]) / d);
const ajusta = (P, q) => { const n = q.refs.length / 3, o = new Float32Array(n * 3), s = escalaDe(P, q.escala); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { let v = q.off[i * 3 + k] * s[k]; for (let j = 0; j < 3; j++) v += P[q.refs[i * 3 + j] * 3 + k] * q.w[i * 3 + j]; o[i * 3 + k] = v; } return nulo(o); };
const medida = (s, a = [[5399, 11998], [791, 881], [962, 5320]]) => a.map(([i, j], k) => [i, j, Math.abs(NEU[s][i * 3 + k] - NEU[s][j * 3 + k])]);
// Prende pontos quaisquer ao vértice mais próximo do corpo (com dois vizinhos)
const viz = Array.from({ length: NB }, () => new Set()); for (let i = 0; i < corpo.TP.length; i += 3) for (let k = 0; k < 3; k++) { viz[corpo.TP[i + k]].add(corpo.TP[i + ((k + 1) % 3)]); viz[corpo.TP[i + k]].add(corpo.TP[i + ((k + 2) % 3)]); }
function prende(s, P, filtro = () => true, raio = 1) {
  const B = NEU[s], refs = [], w = [], off = [], cand = []; for (let i = 0; i < NB; i++) if (filtro(B[i * 3], B[i * 3 + 1], B[i * 3 + 2])) cand.push(i);
  for (let p = 0; p < P.length; p += 3) { const L = [[1e9, 0], [1e9, 0], [1e9, 0]]; for (const i of cand) { const d = (B[i * 3] - P[p]) ** 2 + (B[i * 3 + 1] - P[p + 1]) ** 2 + (B[i * 3 + 2] - P[p + 2]) ** 2; if (d < L[2][0]) { L[2] = [d, i]; L.sort((a, b) => a[0] - b[0]); } } const q = L.map(([d]) => 1 / (d + 0.01 * raio)), t = q[0] + q[1] + q[2]; const c = [P[p], P[p + 1], P[p + 2]]; L.forEach(([, i], k) => { refs.push(i); w.push(q[k] / t); for (let j = 0; j < 3; j++) c[j] -= (B[i * 3 + j] * q[k]) / t; }); off.push(...c); }
  return { refs, w, off, escala: medida(s) };
}
// Corta a malha onde campo(x,y,z) > 0
function corta(s, q, campo) {
  const P = ajusta(NEU[s], q), n0 = q.v.length, f = q.v.map((a) => campo(P[a * 3], P[a * 3 + 1], P[a * 3 + 2])), o = { ...q, refs: [...q.refs], w: [...q.w], off: [...q.off], v: [...q.v], uv: [...q.uv], T: [], TP: [] }, m = new Map(), mp = new Map(); void n0;
  const meio = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; let r = m.get(k); if (r !== undefined) return r; const t = f[a] / (f[a] - f[b]), pa = q.v[a], pb = q.v[b], kp = pa < pb ? pa + '_' + pb : pb + '_' + pa; let p = mp.get(kp);
    if (p === undefined) { p = o.refs.length / 3; mp.set(kp, p); const c = [0, 1, 2].map((j) => P[pa * 3 + j] * (1 - t) + P[pb * 3 + j] * t), M = new Map(); for (const [v, z] of [[pa, 1 - t], [pb, t]]) for (let j = 0; j < 3; j++) M.set(q.refs[v * 3 + j], (M.get(q.refs[v * 3 + j]) || 0) + q.w[v * 3 + j] * z); let L = [...M].sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 3); while (L.length < 3) L.push([L[0][0], 0]); const e = escalaDe(NEU[s], q.escala); for (const [i, z] of L) { o.refs.push(i); o.w.push(z); for (let j = 0; j < 3; j++) c[j] -= NEU[s][i * 3 + j] * z; } o.off.push(c[0] / e[0], c[1] / e[1], c[2] / e[2]); }
    r = o.v.length; m.set(k, r); o.v.push(p); o.uv.push(q.uv[a * 2] * (1 - t) + q.uv[b * 2] * t, q.uv[a * 2 + 1] * (1 - t) + q.uv[b * 2 + 1] * t); return r; };
  for (let i = 0; i < q.T.length; i += 3) { const t = [q.T[i], q.T[i + 1], q.T[i + 2]], d = t.map((a) => f[a] <= 0), nd = d.filter(Boolean).length; if (nd === 3) o.T.push(...t); else if (nd) { const k = nd === 1 ? d.indexOf(true) : d.indexOf(false), [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]]; if (nd === 1) o.T.push(a, meio(a, b), meio(a, c)); else { const x = meio(a, b), y = meio(a, c); o.T.push(x, b, c, x, c, y); } } }
  return limpa(o);
}
function limpa(q) { const m = new Map(), p = new Map(), o = { ...q, refs: [], w: [], off: [], v: [], uv: [], T: [], grupo: q.grupo ? [] : undefined }; for (const a of q.T) { let r = m.get(a); if (r === undefined) { r = o.v.length; m.set(a, r); const b = q.v[a]; let z = p.get(b); if (z === undefined) { z = o.refs.length / 3; p.set(b, z); for (let k = 0; k < 3; k++) { o.refs.push(q.refs[b * 3 + k]); o.w.push(q.w[b * 3 + k]); o.off.push(q.off[b * 3 + k]); } } o.v.push(z); o.uv.push(q.uv[a * 2], q.uv[a * 2 + 1]); if (q.grupo) o.grupo.push(q.grupo[a]); } o.T.push(r); } o.TP = o.T.map((a) => o.v[a]); return o; }
// Empurra os pontos para fora (dm)
const empurra = (s, q, f) => { const P = ajusta(NEU[s], q), N = normais(P, q.TP), e = escalaDe(NEU[s], q.escala); q.off = Float32Array.from(q.off, (v, i) => { const p = Math.floor(i / 3) * 3, d = f(P[p], P[p + 1], P[p + 2]); return v + ((Array.isArray(d) ? d[i - p] : N[i] * d) / e[i - p]); }); return q; };
function doPack(s, f, usa, grupo) {
  const p = pack('proxies/' + f), n = p.meta.vertexCount, pai = Array.from({ length: n }, (_, i) => i), acha = (x) => { while (pai[x] !== x) x = pai[x] = pai[pai[x]]; return x; };
  for (let i = 0; i < p.faceVerts.length; i += 4) for (let k = 1; k < 4; k++) { const a = acha(p.faceVerts[i]), b = acha(p.faceVerts[i + k]); if (a !== b) pai[a] = b; }
  const q = { refs: p.refs, w: nulo(new Float32Array(p.weights)), off: nulo(new Float32Array(p.offsets)), escala: p.meta.scale || medida(s) }, P = ajusta(NEU[s], q), cx = {}; for (let i = 0; i < n; i++) { const c = (cx[acha(i)] ??= { n: 0, y0: 1e9, y1: -1e9, z1: -1e9, id: 0 }); c.n++; c.y0 = Math.min(c.y0, P[i * 3 + 1]); c.y1 = Math.max(c.y1, P[i * 3 + 1]); c.z1 = Math.max(c.z1, P[i * 3 + 2]); }
  Object.assign(q, abre(p.faceVerts, p.faceUVs, p.uvs, p.faceSizes, (f) => !usa || usa(cx[acha(f[0])]))); if (grupo) q.grupo = q.v.map((a) => grupo(cx[acha(a)])); return limpa(q);
}
// Quais pontos do corpo somem debaixo da peça
function cobre(s, q, dist = 0.75) {
  const P = ajusta(NEU[s], q), B = NEU[s], N = NN[s], G = new Map(), C = 0.5, T = q.TP, ch = (x, y, z) => ((x + 40) * 100 + (y + 40)) * 100 + z + 40;
  for (let t = 0; t < T.length; t += 3) { const lo = [0, 1, 2].map((k) => Math.floor(Math.min(P[T[t] * 3 + k], P[T[t + 1] * 3 + k], P[T[t + 2] * 3 + k]) / C)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(P[T[t] * 3 + k], P[T[t + 1] * 3 + k], P[T[t + 2] * 3 + k]) / C)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = ch(x, y, z); (G.get(k) || G.set(k, []).get(k)).push(t); } }
  const h = new Uint8Array(NB);
  for (let i = 0; i < NB; i++) { const o = [0, 1, 2].map((k) => B[i * 3 + k] - N[i * 3 + k] * 0.12), d = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], ja = new Set(); let bate = false; for (let s2 = 0; s2 <= dist + 0.12 && !bate; s2 += 0.12) { const L = G.get(ch(...[0, 1, 2].map((k) => Math.floor((o[k] + d[k] * s2) / C)))); if (!L) continue; for (const t of L) { if (ja.has(t)) continue; ja.add(t); const a = [0, 1, 2].map((k) => P[T[t] * 3 + k]), e1 = [0, 1, 2].map((k) => P[T[t + 1] * 3 + k] - a[k]), e2 = [0, 1, 2].map((k) => P[T[t + 2] * 3 + k] - a[k]), p = cross(d, e2), det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(det) < 1e-9) continue; const tv = o.map((v, k) => v - a[k]), u = (tv[0] * p[0] + tv[1] * p[1] + tv[2] * p[2]) / det; if (u < -0.02 || u > 1.02) continue; const qv = cross(tv, e1), v = (d[0] * qv[0] + d[1] * qv[1] + d[2] * qv[2]) / det; if (v < -0.02 || u + v > 1.02) continue; const w = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det; if (w > 0 && w < dist + 0.12) { bate = true; break; } } } h[i] = bate ? 1 : 0; }
  let r = h; const solto = h.slice(); for (let k = 0; k < 2; k++) { const z = new Uint8Array(NB); for (let i = 0; i < NB; i++) { z[i] = r[i]; if (r[i]) for (const j of viz[i]) if (!r[j]) { z[i] = 0; break; } } r = z; }
  return [r, solto];
}
const MAIS = 1.6; // detalhe da versão de longe
const TIPOS = { pele: 0, olho: 2, cabelo: 3, pano: 4, pelo: 5, solado: 6, couro: 7, metal: 8, vidro: 9, casco: 10 };
// op: { s, tipo, camada, longe, esconde, grupo(uv/pos) }
const ENC = {}; for (const s of ['m', 'f']) { const E2 = (ENC[s] = new Float32Array(NEU[s])); for (let i = 0; i < NB * 3; i++) E2[i] -= NN[s][i] * 0.22; } // corpo encolhido: não fura a roupa ao medir a sombra
const suaviza = (a, T) => { for (let r = 0; r < 3; r++) { const s = new Float32Array(a.length), n = new Float32Array(a.length); for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) { s[T[i + k]] += a[T[i + ((k + 1) % 3)]] + a[T[i + ((k + 2) % 3)]]; n[T[i + k]] += 2; } a = a.map((v, i) => (n[i] ? v * 0.4 + (s[i] / n[i]) * 0.6 : v)); } return a.map((v) => 0.3 + 0.7 * v); };
function peca(nome, q, op) {
  if (op.perto && q.T.length / 3 > op.perto) q = reduz(op.s, q, op.perto);
  const P = ajusta(NEU[op.s], q), N = normais(P, q.TP), ao = op.semAO ? null : suaviza(oclusao(P, N, [[ENC[op.s], corpo.TP], [P, q.TP]], 48), q.TP);
  PECAS[nome] = { ...q, ...op, ao, cob: op.esconde ? cobre(op.s, q, op.esconde === true ? 0.75 : op.esconde) : null };
}
const FL = new Float32Array(0);
function ind(P, uv, T, alvo, erro = 0.05) { const n = uv.length / 2, X = new Float32Array(n * 3), U = new Float32Array(uv); for (let i = 0; i < n * 3; i++) X[i] = P[i]; const [r] = MS.simplifyWithAttributes(Uint32Array.from(T), X, 3, U, 2, [1.2, 1.2], null, Math.floor(alvo) * 3, erro, []); void FL; return r; }
const expande = (P, v) => { const o = new Float32Array(v.length * 3); v.forEach((a, i) => { for (let k = 0; k < 3; k++) o[i * 3 + k] = P[a * 3 + k]; }); return o; };
function reduz(s, q, alvo) { const r = ind(expande(ajusta(NEU[s], q), q.v), q.uv, q.T, alvo, 0.02); return limpa({ ...q, T: [...r] }); }

// ---- roupas
const M = 'outfit_male_', F = 'outfit_female_', X = Math.abs, mx = Math.max, mn = Math.min;
const jeansM = doPack('m', M + 'casualsuit04', (c) => c.y0 < -5), jeansF = doPack('f', F + 'casualsuit01', (c) => c.y0 < -5);
const camM = doPack('m', M + 'casualsuit06', (c) => c.y0 > -1.5 && c.y1 > 4), camF = doPack('f', F + 'casualsuit01', (c) => c.y0 > -1.5 && c.y1 > 4);
peca('m_camiseta', camM, { s: 'm', tipo: 'pano', camada: 0, longe: 520, perto: 4200, esconde: true });
peca('m_regata', corta('m', camM, (x, y, z) => mx((X(x) - 1.26 - mx(0, 5.75 - y) ** 1.4 * 0.52) * 0.8, y > 5 ? y - 6.6 + 0.7 * mx(0, mn(1, (z - 0.2) / 0.8)) - X(x) ** 2 * 1.05 : -1)), { s: 'm', tipo: 'pano', camada: 0, longe: 420, perto: 3400, esconde: true });
peca('m_listrada', doPack('m', M + 'casualsuit03', (c) => c.y0 > -1.5 && c.y1 > 4), { s: 'm', tipo: 'pano', camada: 1, longe: 620, esconde: true });
const soc = doPack('m', M + 'casualsuit01');
peca('m_social', corta('m', soc, (x, y) => 1.55 - y), { s: 'm', tipo: 'pano', camada: 2, longe: 650, perto: 6000, esconde: true });
peca('m_calca', corta('m', soc, (x, y) => y - 2.12), { s: 'm', tipo: 'pano', camada: 2, longe: 520, perto: 3800, esconde: true });
peca('m_jaqueta', doPack('m', M + 'casualsuit05', (c) => c.y0 > -1.5 && c.y1 > 4, (c) => (c.y0 < 2 && c.n < 1000 ? 1 : 0)), { s: 'm', tipo: 'pano', camada: 3, longe: 800, esconde: true });
peca('m_terno', doPack('m', M + 'elegantsuit01', (c) => c.y0 > -1.5 && c.y1 > 4), { s: 'm', tipo: 'pano', camada: 4, longe: 800, perto: 7000, esconde: true });
peca('m_calcaSocial', doPack('m', M + 'elegantsuit01', (c) => c.y1 < 4), { s: 'm', tipo: 'pano', camada: 4, longe: 420, esconde: true });
peca('m_jeans', jeansM, { s: 'm', tipo: 'pano', camada: 5, longe: 460, esconde: true });
const solta = (q, s, joelho, abre) => empurra(s, corta(s, q, (x, y, z) => joelho + 0.05 * Math.sin(z * 2) - y), (x, y, z) => { const t = mx(0, mn(1, (0.4 - y) / (0.4 - joelho))), cx = Math.sign(x) * 1.33, a = Math.atan2(z, x - cx); return [Math.cos(a) * abre * t, 0, Math.sin(a) * abre * t]; });
peca('m_bermuda', solta(jeansM, 'm', -2.55, 0.26), { s: 'm', tipo: 'pano', camada: 5, longe: 300, esconde: 1.1, lisa: 1 });
peca('f_camiseta', camF, { s: 'f', tipo: 'pano', camada: 6, longe: 420, esconde: true });
peca('f_regata', corta('f', camF, (x, y, z) => mx((X(x) - 1.05 - mx(0, 4.55 - y) ** 1.4 * 0.5) * 0.8, y > 3.6 ? y - 5.15 + 0.7 * mx(0, mn(1, (z - 0.2) / 0.8)) - X(x) ** 2 * 1.5 : -1)), { s: 'f', tipo: 'pano', camada: 6, longe: 360, esconde: true });
peca('f_cropped', doPack('f', F + 'sportsuit01', (c) => c.y0 > -1.5 && c.y1 > 4), { s: 'f', tipo: 'pano', camada: 7, longe: 360, esconde: true });
peca('f_listrada', doPack('f', F + 'elegantsuit01', (c) => c.y0 > -1.5 && c.y1 > 4), { s: 'f', tipo: 'pano', camada: 8, longe: 520, esconde: true });
peca('f_saia', doPack('f', F + 'elegantsuit01', (c) => c.y1 < 4), { s: 'f', tipo: 'pano', camada: 8, longe: 360, esconde: 0.9 });
peca('f_jeans', jeansF, { s: 'f', tipo: 'pano', camada: 6, longe: 460, esconde: true });
peca('f_short', doPack('f', F + 'casualsuit02', (c) => c.y1 < 2), { s: 'f', tipo: 'pano', camada: 9, longe: 380, esconde: true });
peca('f_legging', doPack('f', F + 'sportsuit01', (c) => c.y0 < -5), { s: 'f', tipo: 'pano', camada: 7, longe: 420, esconde: true });
peca('f_vestido', doPack('f', 'outfit_toigo_halter_dress_midi'), { s: 'f', tipo: 'pano', camada: 10, longe: 620, esconde: 0.9 });
peca('f_vestidoCurto', doPack('f', 'outfit_toigo_cut_out_dress'), { s: 'f', tipo: 'pano', camada: 11, longe: 620, esconde: true });
peca('f_vestidoFesta', doPack('f', 'outfit_toigo_strapless_ruffle_top_dress'), { s: 'f', tipo: 'pano', camada: 12, longe: 800, perto: 6500, esconde: 0.9 });
// roupa de banho: casca fina em cima do corpo
const casca = (s, campo, e) => { const n = NB, q = { refs: [], w: [], off: [], escala: medida(s), v: corpo.v, uv: corpo.uv, T: corpo.T, TP: corpo.TP }; for (let i = 0; i < n; i++) { q.refs.push(i, i, i); q.w.push(1, 0, 0); for (let k = 0; k < 3; k++) q.off.push(NN[s][i * 3 + k] * e); } return corta(s, q, campo); };
// Tecido não copia cada detalhe da pele: alisa e garante uma folga mínima
function alisa(s, q, voltas, folga) {
  const P = ajusta(NEU[s], q), n = P.length / 3, O = new Float32Array(P), N = normais(P, q.TP), V = Array.from({ length: n }, () => new Set()), ar = new Map(); for (let i = 0; i < q.TP.length; i += 3) for (let k = 0; k < 3; k++) { const a = q.TP[i + k], b = q.TP[i + ((k + 1) % 3)]; V[a].add(b); V[b].add(a); const e = a < b ? a + '_' + b : b + '_' + a; ar.set(e, (ar.get(e) || 0) + 1); }
  const borda = new Uint8Array(n); for (const [e, c] of ar) if (c === 1) for (const x of e.split('_')) borda[+x] = 1;
  for (let r = 0; r < voltas; r++) { const Z = new Float32Array(P); for (let i = 0; i < n; i++) { const L = [...V[i]].filter((j) => !borda[i] || borda[j]); if (L.length < 2) continue; for (let k = 0; k < 3; k++) { let m = 0; for (const j of L) m += Z[j * 3 + k]; P[i * 3 + k] = Z[i * 3 + k] * 0.4 + (m / L.length) * 0.6; } } for (let i = 0; i < n; i++) { const d = (P[i * 3] - O[i * 3]) * N[i * 3] + (P[i * 3 + 1] - O[i * 3 + 1]) * N[i * 3 + 1] + (P[i * 3 + 2] - O[i * 3 + 2]) * N[i * 3 + 2]; if (d < folga - 0.045) for (let k = 0; k < 3; k++) P[i * 3 + k] += N[i * 3 + k] * (folga - 0.045 - d); } }
  const e = escalaDe(NEU[s], q.escala); q.off = Float32Array.from(q.off, (v, i) => v + (P[i] - O[i]) / e[i % 3]); return q;
}
const bico = (s) => { let b = 0, z = -9; for (let i = 0; i < NB; i++) { const x = NEU[s][i * 3], y = NEU[s][i * 3 + 1]; if (x > 0.3 && x < 1.3 && y > 2.6 && y < 4.4 && NEU[s][i * 3 + 2] > z) { z = NEU[s][i * 3 + 2]; b = i; } } return [NEU[s][b * 3], NEU[s][b * 3 + 1], z]; }, BF = bico('f');
const entre = (s) => { let y = 9; for (let i = 0; i < NB; i++) if (X(NEU[s][i * 3]) < 0.04 && NEU[s][i * 3 + 1] > -3 && NEU[s][i * 3 + 1] < y) y = NEU[s][i * 3 + 1]; return y; }, VM = entre('m'), VF = entre('f');
console.log('bico', BF, 'virilha', VM, VF);
peca('m_sunga', casca('m', (x, y, z) => mx(y - (VM + 1.95 + z * 0.08), VM + 0.18 + mx(0, X(x) - 0.35) * 0.32 - y, X(x) - 2.6), 0.055), { s: 'm', tipo: 'pano', camada: -1, longe: 260, perto: 2600 });
peca('f_biquini', casca('f', (x, y, z) => mx(y - (VF + 1.62 + X(x) * 0.12 + z * 0.05), VF - 0.02 + mx(0, X(x) - 0.22) * (z > 0.2 ? 0.95 : 0.78) - y, X(x) - 2.6), 0.045), { s: 'f', tipo: 'pano', camada: -1, longe: 240, perto: 2200 });
peca('f_top', alisa('f', casca('f', (x, y, z) => { const a = X(x), dx = a - BF[0], dy = y - BF[1], copa = z > 0.05 ? mx(-0.56 - dy, dy - 0.5 + 0.34 * Math.exp(-((a / 0.34) ** 2)) + mx(0, a - BF[0] - 0.2) * 0.75, a - 1.5) : 9, faixa = X(y - (BF[1] - 0.5) + mx(0, -z) * -0.05) - 0.075, alca = z > -1.2 && y > BF[1] ? X(a - BF[0] + 0.16 + (y - BF[1] - 0.4) * 0.14) - 0.045 : 9; return mn(copa, faixa, y < 5.6 && z > -0.3 ? alca : 9) + (X(x) > 2 ? 9 : 0); }, 0.06), 40, 0.05), { s: 'f', tipo: 'pano', camada: -1, longe: 260, perto: 2400 });

// ---- calçados
for (const [n, f, c] of [['bota', 'shoes01', 13], ['trilha', 'shoes02', 14], ['tenis', 'shoes05', 15]]) peca('s_' + n, doPack('m', 'shoes_' + f, null, (q) => (q.n < 200 && q.y1 > -6.8 ? 1 : 0)), { s: 'm', tipo: 'pano', camada: c, longe: 260, esconde: true });
{ // chinelo: sola no contorno do pé e tiras em Y
  const s = 'm', B = NEU[s]; let y0 = 9; for (let i = 0; i < NB; i++) y0 = mn(y0, B[i * 3 + 1]); const P = [], uv = [], T = [], tipo = [], cima = { 1: [], '-1': [] }; for (let i = 0; i < NB; i++) if (B[i * 3 + 1] < y0 + 1.3) cima[Math.sign(B[i * 3]) || 1].push([B[i * 3], B[i * 3 + 1], B[i * 3 + 2]]);
  for (const sg of [1, -1]) {
    const pe = []; for (let i = 0; i < NB; i++) if (B[i * 3 + 1] < y0 + 0.55 && B[i * 3] * sg > 0) pe.push([B[i * 3], B[i * 3 + 1], B[i * 3 + 2], i]);
    const c = [0, 0]; for (const p of pe) { c[0] += p[0] / pe.length; c[1] += p[2] / pe.length; } const N = 40, o = P.length / 3, anel = []; let zmin = 9, zmax = -9; for (const p of pe) { zmin = mn(zmin, p[2]); zmax = mx(zmax, p[2]); }
    for (let k = 0; k < N; k++) { const t = k / N, up = t < 0.5, z = zmin + (zmax - zmin) * (0.5 - 0.5 * Math.cos(t * 2 * Math.PI)), viz2 = pe.filter((p) => X(p[2] - z) < 0.22); let e = up ? -9 : 9; for (const p of viz2) e = up ? mx(e, p[0]) : mn(e, p[0]); anel.push([e, z]); }
    for (let r = 0; r < 3; r++) for (let k = 0; k < N; k++) anel[k][0] = (anel[(k + N - 1) % N][0] + anel[k][0] * 2 + anel[(k + 1) % N][0]) / 4;
    for (const [e, y] of [[0.0, y0 + 0.02], [0.09, y0 + 0.0], [0.11, y0 - 0.1], [0.08, y0 - 0.2]]) for (const [x, z] of anel) { const dx = x - c[0], dz = z - c[1], l = Math.hypot(dx, dz); P.push(x + (dx / l) * (e + 0.02), y, z + (dz / l) * (e + 0.02)); uv.push(0, 0); tipo.push(0); }
    for (let r = 0; r < 3; r++) for (let k = 0; k < N; k++) { const a = o + r * N + k, b = o + r * N + ((k + 1) % N); T.push(a, a + N, b, b, a + N, b + N); } for (const [r, d] of [[0, 1], [3, -1]]) for (let k = 1; k < N - 1; k++) { const a = o + r * N; if (d > 0) T.push(a, a + k, a + k + 1); else T.push(a, a + k + 1, a + k); }
    const topo = (x, z) => { let y = y0; for (const p of cima[sg]) if (X(p[0] - x) < 0.16 && X(p[2] - z) < 0.16) y = mx(y, p[1]); return y; };
    const dedo = [c[0] - sg * 0.18, zmax - 0.42], tubo = (A, Bq, C) => { const n = 9, b0 = P.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, x = (1 - t) ** 2 * A[0] + 2 * t * (1 - t) * Bq[0] + t * t * C[0], z = (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * Bq[1] + t * t * C[1], y = i === 0 ? y0 + 0.02 : i === n ? y0 + 0.05 : topo(x, z) + 0.05; const lw = 0.05 + 0.075 * Math.sin(t * Math.PI), dx = -(C[1] - A[1]), dz = C[0] - A[0], l = Math.hypot(dx, dz); for (const [u, h] of [[-1, 0], [0, 0.05], [1, 0], [0, -0.03]]) { P.push(x + (dx / l) * lw * u, y + h, z + (dz / l) * lw * u); uv.push(0.5, 0.5); tipo.push(1); } if (i) for (let q = 0; q < 4; q++) { const a = b0 + (i - 1) * 4 + q, bb = b0 + (i - 1) * 4 + ((q + 1) % 4); T.push(a, bb, a + 4, bb, bb + 4, a + 4); } } };
    tubo(dedo, [c[0] + sg * 0.35, zmax - 0.95], [c[0] + sg * 0.42, c[1] - 0.05]); tubo(dedo, [c[0] - sg * 0.32, zmax - 0.95], [c[0] - sg * 0.36, c[1] - 0.05]);
  }
  const q = { ...prende(s, P, (x, y) => y < y0 + 1.4), v: P.map((_, i) => i).slice(0, P.length / 3), uv, T, TP: T, grupo: tipo }; peca('s_chinelo', q, { s, tipo: 'solado', camada: -1, longe: 200, semAO: true });
}

// ---- acessórios
const tubos = () => { const P = [], uv = [], T = [], g = []; return { P, uv, T, g, tubo(L, r, tp = 0, lados = 6, fecha = false) { const b0 = P.length / 3, n = L.length; for (let i = 0; i < n; i++) { const a = L[fecha ? (i + n - 1) % n : mx(0, i - 1)], c = L[fecha ? (i + 1) % n : mn(n - 1, i + 1)], d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = len(d); let u = cross(X(d[1] / l) > 0.9 ? [1, 0, 0] : [0, 1, 0], d); const lu = len(u); u = u.map((v) => v / lu); const w = cross(d, u).map((v) => v / l); for (let k = 0; k < lados; k++) { const t = (k / lados) * Math.PI * 2, R = Array.isArray(r) ? r : [r, r]; P.push(...[0, 1, 2].map((j) => L[i][j] + u[j] * Math.cos(t) * R[0] + w[j] * Math.sin(t) * R[1])); uv.push(i / n, k / lados); g.push(tp); } } for (let i = 0; i < (fecha ? n : n - 1); i++) for (let k = 0; k < lados; k++) { const a = b0 + i * lados + k, b = b0 + i * lados + ((k + 1) % lados), c = b0 + ((i + 1) % n) * lados + k, d = b0 + ((i + 1) % n) * lados + ((k + 1) % lados); T.push(a, b, c, b, d, c); } }, grade(nu, nv, f, tp = 0, volta = false) { const b0 = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...f(i / nu, j / nv)); uv.push(i / nu, j / nv); g.push(tp); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (volta) T.push(a, c, b, b, c, d); else T.push(a, b, c, b, d, c); } } }; };
const presa = (s, t, filtro) => ({ ...prende(s, t.P, filtro), v: Array.from({ length: t.P.length / 3 }, (_, i) => i), uv: t.uv, T: t.T, TP: t.T, grupo: t.g });
const cab = (x, y) => y > 7.3, HM = NEU.m, OL = centro(HM, J['eye.L____head']); let TOPO = -9; for (let i = 0; i < NB; i++) TOPO = mx(TOPO, HM[i * 3 + 1]);
console.log('olho', OL, 'topo', TOPO);
const YB = OL[1] + 0.4; // altura da aba do boné na testa
const cascaCab = () => { const q = casca('m', (x, y, z) => YB - 0.24 + z * 0.17 - y, 0.1); return empurra('m', q, (x, y, z) => { const h = mx(0, mn(1, (y - YB) / 0.7)); return [x * 0.03, 0.07 * h + 0.1 * h * mx(0, mn(1, (z + 0.2) / 1)), 0.02 + 0.1 * mn(1, h * 1.6) * mx(0, z)]; }); };
for (const [n, dir] of [['bone', 1], ['boneTras', -1]]) {
  const q = cascaCab(), t = tubos(), P = ajusta(HM, q); let zf = -9, zt = 9; for (let i = 0; i < P.length; i += 3) if (P[i + 1] < YB + 0.25) { zf = mx(zf, P[i + 2]); zt = mn(zt, P[i + 2]); }
  const zc = (zf + zt) / 2, rz = (zf - zt) / 2, y0 = (z) => YB - 0.22 + z * 0.17, f = (lado) => (u, v) => { const a = (u - 0.5) * 2.35, ex = v * 0.78 * Math.cos(a) ** 0.55, x = Math.sin(a) * (0.74 + 0.12 * v), z = zc + dir * (Math.cos(a) * (rz - 0.03) + ex); return [x, y0(dir > 0 ? zf : zt) + 0.02 - 0.16 * Math.sin(a) ** 2 - v * 0.16 + (lado ? 0 : -0.035), z]; };
  t.grade(18, 5, f(1), 0, dir > 0); t.grade(18, 5, f(0), 2, dir < 0); t.grade(18, 1, (u, v) => { const a = f(1)(u, 1), b = f(0)(u, 1); return a.map((k, i) => k + (b[i] - k) * v); }, 0, dir < 0);
  t.tubo(Array.from({ length: 6 }, (_, k) => [Math.cos(k * 1.05) * 0.04, TOPO + 0.27, zc + Math.sin(k * 1.05) * 0.04]), 0.035, 0, 5, true);
  const a = presa('m', t, cab), k = q.refs.length / 3, m = q.v.length; q.refs = [...q.refs, ...a.refs]; q.w = [...q.w, ...a.w]; const e = escalaDe(HM, q.escala); q.off = [...q.off, ...a.off.map((v, i) => v / e[i % 3])]; q.grupo = [...q.v.map(() => 1), ...a.grupo]; q.v = [...q.v, ...a.v.map((v) => v + k)]; q.uv = [...q.uv, ...a.uv]; q.T = [...q.T, ...a.T.map((v) => v + m)]; q.TP = q.T.map((v) => q.v[v]);
  peca('a_' + n, q, { s: 'm', tipo: 'pano', camada: -1, longe: 260, perto: 2600, boné: 1 });
}
peca('a_chapeu', doPack('m', 'hat_fedora01'), { s: 'm', tipo: 'pano', camada: -1, longe: 300, perto: 2600 });
{ const t = tubos(), zo = OL[2] + 0.27, W2 = 0.31, H2 = 0.235, cx = 0.335, cy = OL[1] - 0.03, zz = (x) => zo - x * x * 0.42, sup = (a, s) => { const c = Math.cos(a), q = Math.sin(a), k = (Math.abs(c) ** 2.7 + Math.abs(q) ** 2.7) ** (-1 / 2.7); return [cx + c * k * W2 * s, cy + q * k * H2 * s * (q < 0 ? 1.06 : 0.92) + c * 0.012]; };
  for (const sg of [1, -1]) { t.grade(20, 4, (u, v) => { const [x, y] = sup(u * Math.PI * 2, v); return [sg * x, y, zz(x) + 0.012 * (1 - v * v)]; }, 1, sg < 0); t.tubo(Array.from({ length: 28 }, (_, k) => { const [x, y] = sup((k / 28) * Math.PI * 2, 1.02); return [sg * x, y, zz(x)]; }), [0.026, 0.03], 0, 6, true); t.tubo([[sg * (cx + W2 + 0.01), cy + 0.12, zz(cx + W2)], [sg * 0.745, cy + 0.12, zo - 0.4], [sg * 0.775, cy + 0.1, 0.8], [sg * 0.8, cy + 0.07, 0.45], [sg * 0.79, cy - 0.1, 0.2]], [0.018, 0.035], 0, 5); }
  t.tubo([[-0.09, cy + 0.08, zz(0.09)], [0, cy + 0.11, zo + 0.02], [0.09, cy + 0.08, zz(0.09)]], 0.022, 0, 6); peca('a_oculos', presa('m', t, (x, y, z) => y > OL[1] - 0.45 && y < OL[1] + 0.4 && z > 0.2), { s: 'm', tipo: 'casco', camada: -1, longe: 200, semAO: true }); }
{ // corrente rente ao pescoço
  const t = tubos(), n = 72, B = HM, N = NN.m, cand = []; for (let i = 0; i < NB; i++) if (B[i * 3 + 1] > 5.2 && B[i * 3 + 1] < 7.5 && X(B[i * 3]) < 1.4) cand.push(i);
  let L = Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2, f = (1 - Math.cos(a)) / 2; const d = [Math.sin(a), 0, -Math.cos(a)], y = 7.0 - 1.15 * f ** 1.4; let b = -9, p = null; for (const i of cand) { if (X(B[i * 3 + 1] - y) > 0.16) continue; const l = Math.hypot(B[i * 3], B[i * 3 + 2] - 0.3); if (l > 1.6) continue; const c = (B[i * 3] * d[0] + (B[i * 3 + 2] - 0.3) * d[2]) / l; if (c > b) { b = c; p = i; } } return [0, 1, 2].map((j) => B[p * 3 + j] + N[p * 3 + j] * 0.035); });
  for (let r = 0; r < 4; r++) L = L.map((p, i) => p.map((v, j) => (L[(i + n - 1) % n][j] + v * 2 + L[(i + 1) % n][j]) / 4)); t.tubo(L, [0.026, 0.02], 0, 6, true); peca('a_corrente', presa('m', t, (x, y) => y > 5 && y < 7.6), { s: 'm', tipo: 'metal', camada: -1, longe: 140, semAO: true }); }
{ // capacete fechado
  const t = tubos(), C = [0, OL[1] + 0.18, 0.5], R = (a, b) => { const ca = Math.cos(a), f = mx(0, ca), y = Math.sin(b), low = mx(0, -y); return [1.16 + 0.05 * f, 1.36 + 0.04 * y, 1.42 + 0.1 * f + 0.3 * low * f ** 3 + 0.07 * mx(0, -ca) * mx(0, y)]; };
  const pt = (a, b, e = 0) => { const [rx, ry, rz] = R(a, b), y = Math.sin(b), c = Math.cos(b) ** 0.86; return [C[0] + Math.sin(a) * c * (rx + e), C[1] + y * (ry + e), C[2] + Math.cos(a) * c * (rz + e)]; };
  t.grade(56, 30, (u, v) => pt(-Math.PI + u * Math.PI * 2, -0.98 + v * (Math.PI / 2 + 0.98)), 0);
  t.grade(30, 8, (u, v) => { const a = (u - 0.5) * 2.7, b = -0.16 + v * 0.62, bd = mn(1, mn(u, 1 - u) * 14, v * 6, (1 - v) * 6); return pt(a, b * (1 - 0.12 * X(a)), 0.0 + 0.045 * bd); }, 1);
  t.tubo(Array.from({ length: 57 }, (_, k) => pt((k / 56) * Math.PI * 2, -0.98)), 0.06, 2, 6); t.tubo([pt(-0.28, -0.52, 0.02), pt(-0.1, -0.5, 0.05), pt(0.1, -0.5, 0.05), pt(0.28, -0.52, 0.02)], [0.05, 0.03], 2, 6); for (const a of [-0.55, 0.55]) t.tubo([pt(a, 0.75, 0.0), pt(a * 0.9, 0.95, 0.04), pt(a * 0.85, 1.15, 0.0)], [0.07, 0.03], 2, 6);
  peca('a_capacete', presa('m', t, cab), { s: 'm', tipo: 'casco', camada: -1, longe: 420, semAO: true }); }

// ---- cabelos, sobrancelhas, cílios e olhos
[['curto', 'short01', 'm'], ['franja', 'short02', 'm'], ['penteado', 'short04', 'm'], ['ondulado', 'culturalibre_hair_02', 'm'], ['black', 'afro01', 'm'], ['liso', 'culturalibre_hair_01', 'f'], ['longo', 'long01', 'f'], ['rabo', 'ponytail01', 'f'], ['coque', 'rehmanpolanski_hair_bun_brown', 'f'], ['chanel', 'toigo_curled_under_bob', 'f'], ['franjinha', 'toigo_blunt_bob_with_bangs', 'f'], ['tranca', 'braid01', 'f']].forEach(([n, f, s], i) => peca('c_' + n, n === 'black' ? empurra(s, doPack(s, 'hair_' + f), (x, y, z) => { const c = [0, OL[1] + 0.35, 0.45], d = [x - c[0], y - c[1], z - c[2]], l = len(d), h = mx(0, mn(1, (y - OL[1] + 0.5) / 0.9)); return d.map((v) => (v / l) * 0.34 * h); }) : doPack(s, 'hair_' + f), { s, tipo: 'cabelo', camada: i, longe: 900 }));
const azulejo = (q, i) => { const c = i % 2, l = Math.floor(i / 2); q.uv = q.uv.map((v, k) => (k % 2 ? 1 - (l + (1 - v)) / 4 : (c + v) / 2)); return q; };
['01', '02'].forEach((n, i) => peca('l_' + i, azulejo(doPack(i ? 'f' : 'm', 'eyelashes_eyelashes' + n), 6 + i), { s: i ? 'f' : 'm', tipo: 'pelo', camada: 12, longe: 0, semAO: true }));
{ const q = doPack('m', 'eyes_low-poly'), P = ajusta(HM, q); q.uv = q.v.flatMap((a) => { const s = P[a * 3] > 0 ? 'L' : 'R', c = centro(HM, J[`eye.${s}____head`]); let r = 0; for (let i = 0; i < P.length; i += 3) if (P[i] > 0 === (s === 'L')) r = mx(r, Math.hypot(P[i] - c[0], P[i + 1] - c[1], P[i + 2] - c[2])); return [((P[a * 3] - c[0]) / r) * 0.5 + 0.5, ((P[a * 3 + 1] - c[1]) / r) * 0.5 + 0.5]; }); peca('olhos', q, { s: 'm', tipo: 'olho', camada: -1, longe: 60, semAO: true }); }

// ---- máscaras do corpo (couro cabeludo, barba, lábio) vêm de tools/gente_texturas.py
const masc = JSON.parse(readFileSync(new URL('./gente_mascaras.json', import.meta.url))), amostra = (m, u, v) => { const x = mx(0, mn(255, Math.round(u * 255))), y = mx(0, mn(255, Math.round((1 - v) * 255))); return masc[m][y].charCodeAt(x) - 40; };
const CORPO_M = { couro: corpo.v.map((_, i) => amostra('couro', corpo.uv[i * 2], corpo.uv[i * 2 + 1]) * 3.18), labio: corpo.v.map((_, i) => amostra('labio', corpo.uv[i * 2], corpo.uv[i * 2 + 1]) * 3.18) };
{ // volume da barba, desenhada em tools/gente_pelos.py
  const B = JSON.parse(readFileSync(new URL('./gente_barba.json', import.meta.url))), [u0, v0, lu, lv] = B.janela, n = B.n;
  CORPO_M.barba = corpo.v.map((_, i) => { const x = ((corpo.uv[i * 2] - u0) / lu) * n - 0.5, y = ((1 - corpo.uv[i * 2 + 1] - v0) / lv) * n - 0.5; if (x < 0 || y < 0 || x > n - 1.01 || y > n - 1.01) return 0; const a = Math.floor(x), b = Math.floor(y), p = x - a, q = y - b, g = (i2, j2) => B.v[(b + j2) * n + a + i2]; return 255 * mn(1, (g(0, 0) * (1 - p) + g(1, 0) * p) * (1 - q) + (g(0, 1) * (1 - p) + g(1, 1) * p) * q); }); }

// ---- grava
const usados = new Set(); for (let i = 0; i < NB; i++) usados.add(i); for (const q of Object.values(PECAS)) { for (const r of q.refs) usados.add(r); for (const [a, b] of q.escala) { usados.add(a); usados.add(b); } } for (const n of Object.values(JUNTAS)) for (const i of J[n]) usados.add(i);
const lista = [...usados].sort((a, b) => a - b), RM = new Map(lista.map((v, i) => [v, i])), NV = lista.length, blocos = [], cab2 = [];
const grava = (arr, tipo, passo = 1) => { const n = arr.length, i16 = tipo !== 'u8', a = new Int32Array(n); for (let i = 0; i < n; i++) a[i] = Math.round(arr[i]); const d = new Int32Array(n); if (passo) for (let i = 0; i < n; i++) d[i] = a[i] - (i >= passo ? a[i - passo] : 0); else d.set(a); if (i16) for (let i = 0; i < n; i++) d[i] = (d[i] << 16) >> 16; const o = new Uint8Array(n * (i16 ? 2 : 1)); for (let i = 0; i < n; i++) { const k = i16 ? ((d[i] << 1) ^ (d[i] >> 31)) & 0xffff : d[i] & 255; const j = passo > 1 ? (i % passo) * Math.ceil(n / passo) + Math.floor(i / passo) : i; o[j] = k & 255; if (i16) o[n + j] = k >> 8; } blocos.push(o); cab2.push([tipo, n, passo]); return cab2.length - 1; };
const pega = (P) => { const o = new Float32Array(NV * 3); lista.forEach((v, i) => { for (let k = 0; k < 3; k++) o[i * 3 + k] = P[v * 3 + k]; }); return o; };
const pesos = (M) => { let L = [...M].filter(([, w]) => w > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4); const t = L.reduce((s, [, w]) => s + w, 0) || 1; while (L.length < 4) L.push([0, 0]); const w = L.map(([, q]) => Math.round((q / t) * 255)); w[0] += 255 - w[0] - w[1] - w[2] - w[3]; return [L.map(([b]) => b), w]; };
const Q = 2000, out = { ossos: OSSOS, nv: NV, nb: NB, base: {}, juntas: {}, formas: {}, pecas: {} };
for (const s of ['m', 'f']) out.base[s] = grava(pega(NEU[s]).map((v) => v * Q), 'i16', 3);
for (const [n, k] of Object.entries(JUNTAS)) out.juntas[n] = J[k].map((v) => RM.get(v));
let bf = 0; for (const [n, { D, corte }] of Object.entries(FORMAS)) { const ix = [], v = []; lista.forEach((a, i) => { const x = D[a * 3], y = D[a * 3 + 1], z = D[a * 3 + 2]; if (Math.hypot(x, y, z) > corte) { ix.push(i); v.push(x, y, z); } }); let m = 0; for (const x of v) m = mx(m, X(x)); const q = corte > 0.003 ? 0.003 : 0.001; out.formas[n] = [grava(ix, 'u16'), grava(v.map((x) => x / q), 'i16', 3), q]; bf += ix.length; }
{ const si = [], sw = []; for (let i = 0; i < NB; i++) { const [a, b] = pesos(W[i]); si.push(...a); sw.push(...b); }
  const lg = ind(expande(NEU.m, corpo.v), corpo.uv, corpo.T, 4300, 0.05);
  out.corpo = { v: grava(corpo.v, 'u16'), uv: grava(corpo.uv.map((x) => x * 32000), 'u16', 2), T: grava(corpo.T, 'u16'), L: grava(lg, 'u16'), si: grava(si, 'u8', 0), sw: grava(sw, 'u8', 0), ao: grava(cAO.map((x) => x * 255), 'u8'), couro: grava(CORPO_M.couro, 'u8'), labio: grava(CORPO_M.labio, 'u8'), barba: grava(CORPO_M.barba, 'u8') }; console.log('corpo', corpo.T.length / 3, 'longe', lg.length / 3); }
for (const [n, q] of Object.entries(PECAS)) {
  const np = q.refs.length / 3, si = [], sw = []; for (let i = 0; i < np; i++) { const M2 = new Map(); for (let j = 0; j < 3; j++) { const w = mx(0, q.w[i * 3 + j]); if (w > 0) for (const [b, z] of W[q.refs[i * 3 + j]]) M2.set(b, (M2.get(b) || 0) + z * w); } if (q.tipo === 'cabelo' || n.startsWith('a_') && n !== 'a_corrente') { M2.delete(OI.queixo); M2.delete(OI.palpebra); if (!M2.size || q.tipo !== 'cabelo') { M2.clear(); M2.set(OI.head, 1); } } const [a, b] = pesos(M2); si.push(...a); sw.push(...b); }
  if (q.longe) q.longe = Math.round(q.longe * (q.tipo === 'cabelo' ? 1.4 : MAIS));
  const P = expande(ajusta(NEU[q.s], q), q.v), lg = q.longe ? (q.tipo === 'cabelo' ? (q.T.length / 3 > q.longe ? MS.simplifySloppy ? ind(P, q.uv, q.T, q.longe, 1) : q.T : q.T) : q.T.length / 3 > q.longe ? ind(P, q.uv, q.T, q.longe, 0.2) : q.T) : [];
  let fora = 0; for (const w of q.w) if (X(w) > 7.9) fora++; if (fora) console.log('peso grande', n, fora);
  out.pecas[n] = { s: q.s, t: TIPOS[q.tipo], c: q.camada, e: q.escala.map(([a, b, d]) => [RM.get(a), RM.get(b), +d.toFixed(5)]), r: grava(q.refs.map ? Array.from(q.refs, (r) => RM.get(r)) : [], 'u16', 3), w: grava(Array.from(q.w, (w) => w * 4096), 'i16', 3), o: grava(Array.from(q.off, (o) => o * Q), 'i16', 3), v: grava(q.v, 'u16'), uv: grava(q.uv.map((x) => mx(0, mn(2, x)) * 32000), 'u16', 2), T: grava(q.T, 'u16'), L: grava(lg, 'u16'), si: grava(si, 'u8', 0), sw: grava(sw, 'u8', 0), ao: q.ao ? grava(q.ao.map((x) => x * 255), 'u8') : -1, g: q.grupo ? grava(q.grupo, 'u8') : -1, lisa: q.lisa };
  if (q.cob) ['h', 'H'].forEach((k, j) => { const c = [], M = q.cob[j]; let u = 0; for (let i = 0; i < NB; i++) if (!!M[i] !== !!(c.length & 1)) { c.push(i - u); u = i; } out.pecas[n][k] = grava(c, 'u16', 0); });
  console.log(n.padEnd(16), 'v', q.v.length, 'tri', q.T.length / 3, 'longe', lg.length / 3, 'cobre', q.cob ? q.cob.map((m) => m.reduce((a, b) => a + b, 0)).join('/') : 0);
}
out.blocos = cab2; const h = Buffer.from(JSON.stringify(out)), nh = Buffer.alloc(4); nh.writeUInt32LE(h.length); const tudo = gzipSync(Buffer.concat([nh, h, ...blocos.map((b) => Buffer.from(b.buffer))]), { level: 9 });
writeFileSync(new URL('../src/assets/malhas/gente.bin', import.meta.url), tudo); console.log('formas', bf, 'pontos', NV, 'KB', Math.round(tudo.length / 1024));
