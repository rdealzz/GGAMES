// Mão e antebraço em primeira pessoa, a partir do corpo CC0 do MakeHuman ("ara3d-data" no npm):
//   npm pack ara3d-data && tar xzf ara3d-data-*.tgz && npm run mao -- package/assets
// Sai src/assets/malhas/mao.bin (pele lisa, com ossos), src/assets/gente/mao.webp (cor da pele) e ossosMao.js.
// As luvas não são malhas à parte: o jogo engrossa esta pele na hora (src/games/ultima-rodada/luvas.js).
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MeshoptEncoder as ME, MeshoptSimplifier as MS } from 'meshoptimizer';
await ME.ready; await MS.ready;
const DIR = process.argv[2] || 'package/assets', TIPO = { Float32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array };
function pack(f) { const b = gunzipSync(readFileSync(`${DIR}/${f}.pack`)), n = b.readUInt32LE(4), h = JSON.parse(b.subarray(8, 8 + n).toString()), a = new Uint8Array(b.subarray(8 + n)).buffer, o = { meta: h.meta }; for (const e of h.arrays) o[e.name] = new TIPO[e.type](a, e.offset, e.length); return o; }
const base = pack('base'), alvos = pack('targets'), NT = base.meta.vertexCount, s16 = (a, b) => ((a | (b << 8)) << 16) >> 16;
const V = { sub: (a, b) => a.map((v, i) => v - b[i]), add: (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cruz: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], uni: (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); } }, { sub, add, dot, cruz, uni } = V;
const passo = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- corpo de homem adulto, com braço de quem treina
const P0 = new Float32Array(base.positions);
for (const [nome, w] of [['macrodetails/caucasian-male-young', 0.6], ['macrodetails/african-male-young', 0.4], ['macrodetails/universal-male-young-maxmuscle-averageweight', 0.55], ['armslegs/r-lowerarm-muscle-incr', 0.6]]) {
  const t = alvos.meta.targets[nome]; let i = 0, x = 0, y = 0, z = 0;
  for (let k = t[0]; k < t[0] + t[1]; k++) { i += alvos.idx[k]; x = ((x + s16(alvos.xlo[k], alvos.xhi[k])) << 16) >> 16; y = ((y + s16(alvos.ylo[k], alvos.yhi[k])) << 16) >> 16; z = ((z + s16(alvos.zlo[k], alvos.zhi[k])) << 16) >> 16; P0[i * 3] += x * t[2] * w; P0[i * 3 + 1] += y * t[2] * w; P0[i * 3 + 2] += z * t[2] * w; }
}
const junta = (n) => { const o = [0, 0, 0], I = base.meta.joints[n]; for (const i of I) for (let k = 0; k < 3; k++) o[k] += P0[i * 3 + k] / I.length; return o; };
const NOMES = ['braco', 'palma', 'ind1', 'ind2', 'ind3', 'med1', 'med2', 'med3', 'ane1', 'ane2', 'ane3', 'min1', 'min2', 'min3', 'pol1', 'pol2', 'pol3'];
const osso = (n) => { if (!n.endsWith('.R')) return -1; if (/^lowerarm|^upperarm02/.test(n)) return 0; if (/^(wrist|metacarpal)/.test(n)) return 1; const m = n.match(/^finger(\d)-(\d)/); return m ? 2 + (m[1] === '1' ? 4 : +m[1] - 2) * 3 + (+m[2] - 1) : -1; };

// ---- eixos da mão: pulso na origem, dedos para -Z, palma para -Y, polegar para -X
const ESC = 0.103, O = junta('wrist.R____head'), kn = [2, 3, 4, 5].map((d) => junta(`finger${d}-1.R____head`)), ez = uni(sub(O, add(kn[1], kn[2]).map((v) => v / 2))); let ex = sub(kn[3], kn[0]), ey = uni(cruz(ez, ex)); ex = uni(cruz(ey, ez));
O.splice(0, 3, ...add(O, ez, -0.18)); // a dobra do pulso fica um pouco à frente da junta do MakeHuman
const muda = (p) => { const q = sub(p, O); return [dot(q, ex) * ESC, dot(q, ey) * ESC, dot(q, ez) * ESC]; };
const CAD = [2, 3, 4, 5, 1].map((d) => [1, 2, 3].map((k) => muda(junta(`finger${d}-${k}.R____head`))).concat([muda(junta(`finger${d}-3.R____tail`))]));
const cotovelo = muda(junta('lowerarm01.R____head'));

// ---- recorte com quadriláteros
const BM = base.meta.bones.map((b) => osso(b.name)), peso = (v) => { const w = new Float32Array(17); let t = 0; for (let k = base.wOff[v]; k < base.wOff[v + 1]; k++) { const b = BM[base.wBone[k]]; if (b >= 0) { w[b] += base.wVal[k]; t += base.wVal[k]; } } return [w, t]; };
let vs = [], F = [], UVF = []; const id = new Map();
for (let f = 0; f < base.meta.faceCount; f++) { const q = [0, 1, 2, 3].map((k) => base.faceVerts[f * 4 + k]); if (!q.every((v) => peso(v)[1] > 0.4)) continue; const p = q.map((v) => muda([P0[v * 3], P0[v * 3 + 1], P0[v * 3 + 2]])); if (p.some((c) => c[2] > 0.34)) continue;
  F.push(q.map((v, k) => { let r = id.get(v); if (r === undefined) { r = vs.length; id.set(v, r); const [w, t] = peso(v); vs.push({ p: p[k], w: w.map((x) => x / t) }); } return r; })); UVF.push([0, 1, 2, 3].map((k) => { const u = base.faceUVs[f * 4 + k]; return [base.uvs[u * 2], base.uvs[u * 2 + 1]]; })); }

// Catmull-Clark: a cada volta, cada face vira quatro e a forma fica redonda
function suaviza() {
  const E = new Map(), k = (a, b) => (a < b ? a * 1e5 + b : b * 1e5 + a), soma = (l, W) => { const p = [0, 0, 0], w = new Float32Array(17); l.forEach((v, i) => { for (let c = 0; c < 3; c++) p[c] += v.p[c] * W[i]; for (let c = 0; c < 17; c++) w[c] += v.w[c] * W[i]; }); return { p, w }; };
  const fp = F.map((f) => soma(f.map((v) => vs[v]), [0.25, 0.25, 0.25, 0.25])), nv = vs.map(() => ({ f: [], e: [], b: [] }));
  F.forEach((f, i) => f.forEach((a, j) => { const b = f[(j + 1) % 4], q = k(a, b); let e = E.get(q); if (!e) E.set(q, (e = { a, b, f: [] })); e.f.push(i); nv[a].f.push(i); }));
  const N = [...vs], fi = fp.map((v) => N.push(v) - 1);
  for (const e of E.values()) { const A = vs[e.a], B = vs[e.b]; e.i = N.push(e.f.length === 2 ? soma([A, B, fp[e.f[0]], fp[e.f[1]]], [0.25, 0.25, 0.25, 0.25]) : soma([A, B], [0.5, 0.5])) - 1; for (const x of [e.a, e.b]) { nv[x].e.push(soma([A, B], [0.5, 0.5])); if (e.f.length === 1) nv[x].b.push(soma([A, B], [0.5, 0.5])); } }
  vs.forEach((v, i) => { const q = nv[i], n = q.f.length; N[i] = q.b.length >= 2 ? soma([v, q.b[0], q.b[1]], [0.5, 0.25, 0.25]) : soma([v, ...q.f.map((x) => fp[x]), ...q.e], [(n - 3) / n, ...q.f.map(() => 1 / (n * n)), ...q.e.map(() => 2 / (n * q.e.length))]); });
  const NF = [], NU = [], me = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  F.forEach((f, i) => { const u = UVF[i], c = [0, 1].map((x) => (u[0][x] + u[1][x] + u[2][x] + u[3][x]) / 4), e = f.map((a, j) => E.get(k(a, f[(j + 1) % 4])).i); for (let j = 0; j < 4; j++) { const p = (j + 3) % 4; NF.push([f[j], e[j], fi[i], e[p]]); NU.push([u[j], me(u[j], u[(j + 1) % 4]), c, me(u[p], u[j])]); } });
  vs = N; F = NF; UVF = NU;
}
suaviza(); suaviza();

// ---- antebraço reto: a malha original vem com o pulso dobrado
{ const d = uni(cotovelo), eixo = uni(cruz(d, [0, 0, 1])), ang = Math.acos(Math.min(1, d[2])); for (const v of vs) { const a = ang * passo(-0.012, 0.045, v.p[2]), c = Math.cos(a), s = Math.sin(a), k = dot(eixo, v.p), q = cruz(eixo, v.p); v.p = v.p.map((x, i) => x * c + q[i] * s + eixo[i] * k * (1 - c)); } }
const COT = Math.hypot(...cotovelo);

// ---- eixo de dobra de cada dedo e os ângulos em que ele nasce
const G = Math.PI / 180, dedos = CAD.map((pts, d) => {
  const s = [1, 2, 3].map((k) => uni(sub(pts[k], pts[k - 1]))), tot = uni(sub(pts[3], pts[0]));
  // Os quatro dedos dobram na direção da base do polegar; o polegar, para dentro da palma
  let n = d === 4 ? [0.80, -0.58, 0.05] : [[-0.10, -1, 0], [-0.02, -1, 0], [-0.10, -1, 0], [-0.20, -1, 0]][d]; n = uni(add(n, tot, -dot(n, tot)));
  const eixo = uni(cruz(tot, n)), ang = (a, b) => { const p = (v) => uni(add(v, eixo, -dot(v, eixo))); const A = p(a), B = p(b); return Math.atan2(dot(cruz(A, B), eixo), dot(A, B)); };
  return { pts, eixo, rep: d === 4 ? [0, 0, 0] : [ang([0, 0, -1], s[0]), ang(s[0], s[1]), ang(s[1], s[2])], L: [1, 2, 3].map((k) => Math.hypot(...sub(pts[k], pts[k - 1]))) };
});
console.log(dedos.map((d, i) => `${['ind', 'med', 'ane', 'min', 'pol'][i]} L ${d.L.map((x) => (x * 1000).toFixed(1))} rep ${d.rep.map((x) => (x / G).toFixed(0))} eixo ${d.eixo.map((x) => x.toFixed(2))} base ${d.pts[0].map((x) => (x * 1000).toFixed(0))}`).join('\n'), '\ncotovelo', cotovelo.map((x) => +x.toFixed(3)), COT);

// ---- lugar de cada ponto no dedo: qual, quanto andou, ângulo em volta (0 = costas), raio
const linhas = dedos.map((d) => { const s = [0]; d.L.forEach((l, k) => s.push(s[k] + l)); return { ...d, s }; });
function lugar(p, w) {
  let di = -1, mw = 0.02; for (let d = 0; d < 5; d++) { const t = w[2 + d * 3] + w[3 + d * 3] + w[4 + d * 3]; if (t > mw) { mw = t; di = d; } } if (di < 0) return null;
  const D = linhas[di]; let b = null; for (let k = 0; k < 3; k++) { const a = D.pts[k], v = sub(D.pts[k + 1], a), l2 = dot(v, v), t = Math.min(k === 2 ? 1.6 : 1, Math.max(k ? 0 : -1.2, dot(sub(p, a), v) / l2)), r = sub(p, add(a, v, t)), h = Math.hypot(...r); if (!b || h < b.h) b = { h, s: D.s[k] + t * D.L[k], k, r, v: uni(v) }; }
  const cima = uni(cruz(b.v, D.eixo)), lado = D.eixo.map((x) => -x); return { d: di, w: mw, s: b.s, k: b.k, raio: b.h, ang: Math.atan2(dot(b.r, lado), dot(b.r, cima)) };
}

// ---- malha final
let T = []; F.forEach((f) => { T.push(f[0], f[1], f[2], f[0], f[2], f[3]); });
const n = vs.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); vs.forEach((v, i) => pos.set(v.p, i * 3));
for (let i = 0; i < T.length; i += 3) { const [a, b, c] = [T[i], T[i + 1], T[i + 2]].map((k) => vs[k].p), m = cruz(sub(b, a), sub(c, a)); for (const k of [T[i], T[i + 1], T[i + 2]]) for (let j = 0; j < 3; j++) nor[k * 3 + j] += m[j]; }
for (let i = 0; i < n; i++) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; for (let j = 0; j < 3; j++) nor[i * 3 + j] /= l; }
const viz = Array.from({ length: n }, () => new Set()); for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) { viz[T[i + k]].add(T[i + ((k + 1) % 3)]); viz[T[i + k]].add(T[i + ((k + 2) % 3)]); }
let area = 0, med = 0, nm = 0; for (let i = 0; i < T.length; i += 3) area += Math.hypot(...cruz(sub(vs[T[i + 1]].p, vs[T[i]].p), sub(vs[T[i + 2]].p, vs[T[i]].p))) / 2; for (let i = 0; i < n; i++) for (const j of viz[i]) { med += Math.hypot(...sub(vs[i].p, vs[j].p)); nm++; }
console.log('vértices', n, 'triângulos', T.length / 3, 'aresta média mm', (med / nm) * 1000);

// ---- pesos: macios, e com osso de meia dobra em cada junta (dobra a 45° em vez de 90°: o nó não murcha)
const MEIOS = []; for (let d = 0; d < 5; d++) for (let k = 0; k < 3; k++) MEIOS.push(2 + d * 3 + k);
let W = vs.map((v) => Float32Array.from(v.w));
for (let it = 0; it < 4; it++) W = W.map((w, i) => { const o = new Float32Array(17), l = [...viz[i]]; for (let c = 0; c < 17; c++) { let t = 0; for (const j of l) t += W[j][c]; o[c] = w[c] * 0.5 + (t / l.length) * 0.5; } return o; });
const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
W.forEach((w, i) => { const o = new Float32Array(17 + 15); o.set(w); MEIOS.forEach((b, m) => { const a = (b - 2) % 3 ? b - 1 : 1, k = Math.min(o[a], o[b]); o[a] -= k; o[b] -= k; o[17 + m] += 2 * k; }); const l = [...o].map((x, k) => [x, k]).sort((a, b) => b[0] - a[0]).slice(0, 4), t = l.reduce((a, q) => a + q[0], 0); let r = 255; l.forEach(([x, k], j) => { const q = j < 3 ? Math.min(r, Math.round((x / t) * 255)) : r; r -= q; sw[i * 4 + j] = q; si[i * 4 + j] = q ? k : 0; }); if (r) sw[i * 4] += r; });

// ---- plano da luva, em metros: costas e palma vistas de cima, com a lateral dos dedos desenrolada
const topo = new Map(), fundo = new Map(), faixaZ = (z) => Math.round(z / 0.004); vs.forEach((v, i) => { const z = faixaZ(v.p[2]); topo.set(z, Math.max(topo.get(z) ?? -9, v.p[1])); fundo.set(z, Math.min(fundo.get(z) ?? 9, v.p[1])); });
const plano = new Float32Array(n * 4), lado = new Float32Array(n), ded = new Float32Array(n * 4), PI = Math.PI;
vs.forEach((v, i) => {
  const [x, y, z] = v.p, ny = nor[i * 3 + 1], nx = nor[i * 3], q = lugar(v.p, W[i]), T0 = topo.get(faixaZ(z)), F0 = fundo.get(faixaZ(z)), abre = passo(0.9, 0.2, Math.abs(ny)) * Math.sign(nx) * 0.55;
  let D = [x + (ny > 0 ? 1 : 0.6) * abre * Math.min(0.02, T0 - y), z], P = [x + (ny < 0 ? 1 : 0.6) * abre * Math.min(0.02, y - F0), z], L = ny;
  if (q) {
    const C = linhas[q.d], k = q.d === 4 ? passo(-0.004, 0.024, q.s) : passo(-0.006, 0.014, q.s), a = C.pts[q.k], vz = uni(sub(C.pts[q.k + 1], a)), m = add(a, vz, q.s - C.s[q.k]), lat = C.eixo.map((e) => -e), hl = Math.hypot(lat[0], lat[2]), l2 = q.d === 4 ? uni([vz[2], 0, -vz[0]]).map((e) => -e) : [lat[0] / hl, 0, lat[2] / hl], r = Math.min(0.0125, q.raio), cl = (e) => Math.max(-2.1, Math.min(2.1, e)), ap = q.ang > 0 ? PI - q.ang : -PI - q.ang;
    const sinal = q.d === 4 ? Math.sign(dot(l2, lat)) || 1 : 1, dD = sinal * cl(q.ang) * r, dP = sinal * cl(ap) * r; D = [D[0] + (m[0] + l2[0] * dD - D[0]) * k, D[1] + (m[2] + l2[2] * dD - D[1]) * k]; P = [P[0] + (m[0] + l2[0] * dP - P[0]) * k, P[1] + (m[2] + l2[2] * dP - P[1]) * k]; L = L + (Math.cos(q.ang) - L) * k;
    ded.set([q.d + 1, q.s, q.ang, q.w], i * 4);
  }
  plano.set([...D, ...P], i * 4); lado[i] = L;
});
// ---- cavidade: quanto o ponto está num fundo (dobras, vão entre dedos) ou numa quina
const cav = new Float32Array(n); for (let i = 0; i < n; i++) { const a2 = new Set(viz[i]); for (const j of viz[i]) for (const k of viz[j]) a2.add(k); a2.delete(i); let c = 0; for (const j of a2) { const d = sub(vs[j].p, vs[i].p), l = Math.hypot(...d); c += (nor[i * 3] * d[0] + nor[i * 3 + 1] * d[1] + nor[i * 3 + 2] * d[2]) / l; } cav[i] = c / a2.size; }

// ---- menos triângulos onde a pele é lisa
const alvo = +(process.argv[3] || 0.5), at = new Float32Array(n * 4); for (let i = 0; i < n; i++) at.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], cav[i] * 2], i * 4);
const [IX] = MS.simplifyWithAttributes(Uint32Array.from(T), pos, 3, at, 4, [0.4, 0.4, 0.4, 0.3], null, Math.floor((T.length * alvo) / 3) * 3, 0.004, []);
const rem = new Int32Array(n).fill(-1); let N = 0; for (const i of IX) if (rem[i] < 0) rem[i] = N++; const de = new Uint32Array(N); rem.forEach((r, i) => { if (r >= 0) de[r] = i; });

// ---- pele: a foto do corpo assada nesse mesmo plano, costas à esquerda e palma à direita
export const QUADRO = { x0: -0.105, z0: -0.215, w: 0.205, h: 0.515 };
{
  const lw = 640, H = Math.round((lw * QUADRO.h) / QUADRO.w), buf = new Float32Array(lw * 2 * H * 2).fill(-1), prof = new Float32Array(lw * 2 * H).fill(-9);
  for (let f = 0; f < F.length; f++) for (const t of [[0, 1, 2], [0, 2, 3]]) for (const m of [0, 1]) {
    const v = t.map((k) => F[f][k]), u = t.map((k) => UVF[f][k]), l = v.reduce((s, i) => s + lado[i], 0) / 3 * (m ? -1 : 1); if (l < -0.75) continue;
    const X = v.map((i) => ((plano[i * 4 + m * 2] - QUADRO.x0) / QUADRO.w) * lw), Y = v.map((i) => ((plano[i * 4 + m * 2 + 1] - QUADRO.z0) / QUADRO.h) * H), A = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(A) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(...Y))); y <= Math.min(H - 1, Math.ceil(Math.max(...Y))); y++) for (let x = Math.max(0, Math.floor(Math.min(...X))); x <= Math.min(lw - 1, Math.ceil(Math.max(...X))); x++) { const b = ((x - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y - Y[0])) / A, c = ((X[1] - X[0]) * (y - Y[0]) - (x - X[0]) * (Y[1] - Y[0])) / A; if (b < -0.02 || c < -0.02 || b + c > 1.02) continue; const o = y * lw * 2 + x + m * lw; if (l < prof[o]) continue; prof[o] = l; buf[o * 2] = u[0][0] * (1 - b - c) + u[1][0] * b + u[2][0] * c; buf[o * 2 + 1] = u[0][1] * (1 - b - c) + u[1][1] * b + u[2][1] * c; }
  }
  writeFileSync(new URL('mao_uv.bin', import.meta.url), Buffer.from(buf.buffer)); writeFileSync(new URL('mao_uv.json', import.meta.url), JSON.stringify({ w: lw * 2, h: H, quadro: QUADRO, dedos: dedos.map((d) => ({ pts: d.pts, L: d.L, eixo: d.eixo })) }));
}

// ---- grava
{
  const head = { n: N, tri: IX.length, R: 0.36, quadro: QUADRO }, parts = []; let off = 0;
  const add4 = (u) => { const o = off, p = (4 - (u.length % 4)) % 4; parts.push(Buffer.from(u), Buffer.alloc(p)); off += u.length + p; return [o, u.length]; };
  const ord = Uint32Array.from(IX, (i) => rem[i]), [remap, M] = ME.reorderMesh(ord, true, true), fonte = new Uint32Array(M); remap.forEach((t, i) => { if (t !== 0xffffffff) fonte[t] = de[i]; });
  const V8 = (A, s) => add4(ME.encodeVertexBuffer(new Uint8Array(A.buffer, A.byteOffset, A.byteLength), M, s)), i16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 32767))), u8 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const A = new Int16Array(M * 4), B = new Int16Array(M * 4), Pl = new Int16Array(M * 4), De = new Uint8Array(M * 4), Si = new Uint8Array(M * 4), Sw = new Uint8Array(M * 4), Ld = new Uint8Array(M * 4);
  fonte.forEach((o, i) => { for (let k = 0; k < 3; k++) { A[i * 4 + k] = i16(pos[o * 3 + k] / head.R); B[i * 4 + k] = Math.round(nor[o * 3 + k] * 2047) * 16; } for (let k = 0; k < 4; k++) { Pl[i * 4 + k] = i16(plano[o * 4 + k] / head.R); Si[i * 4 + k] = si[o * 4 + k]; Sw[i * 4 + k] = sw[o * 4 + k]; } De.set([ded[o * 4] * 50, u8((ded[o * 4 + 1] + 0.06) * 1500), u8(128 + ded[o * 4 + 2] * 40), u8(ded[o * 4 + 3] * 255)], i * 4); Ld.set([u8(128 + lado[o] * 127), u8(128 + cav[o] * 260), 0, 0], i * 4); });
  Object.assign(head, { n: M, a: V8(A, 8), b: V8(B, 8), p: V8(Pl, 8), d: V8(De, 4), c: V8(Si, 4), w: V8(Sw, 4), l: V8(Ld, 4), i: add4(ME.encodeIndexBuffer(new Uint8Array(ord.buffer), ord.length, 4)) });
  let j = Buffer.from(JSON.stringify(head)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]); const h = Buffer.alloc(4); h.writeUInt32LE(j.length); const bin = gzipSync(Buffer.concat([h, j, ...parts]), { level: 9 });
  writeFileSync(new URL('../src/assets/malhas/mao.bin', import.meta.url), bin); console.log('mão:', M, 'vértices', ord.length / 3, 'triângulos', (bin.length / 1024) | 0, 'KB');
}
const f4 = (v) => (Array.isArray(v) ? v.map(f4) : +v.toFixed(5));
writeFileSync(new URL('../src/games/ultima-rodada/ossosMao.js', import.meta.url), `// Feito por \`npm run mao\` (tools/mao.mjs). Mão direita, em metros: pulso na origem, dedos para -Z, palma para -Y, polegar para -X.
// A mão esquerda é o espelho. Ordem dos dedos: indicador, médio, anelar, mínimo, polegar.
export const OSSOS = ${JSON.stringify(NOMES)};
/** Juntas de cada dedo, eixo em que ele dobra (ângulo positivo fecha), dobra com que a malha nasce, comprimentos e raio */
export const CADEIAS = [
${dedos.map((d, i) => `  { pts: ${JSON.stringify(f4(d.pts))}, eixo: ${JSON.stringify(f4(d.eixo))}, rep: ${JSON.stringify(f4(d.rep))}, L: ${JSON.stringify(f4(d.L))} },`).join('\n')}
];
export const DOBRA = CADEIAS.map((c) => c.rep), COTOVELO = [0, 0, ${f4(COT)}];
`);
