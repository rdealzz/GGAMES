import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { lerBytes } from '../../shared/util.js';
import { CADEIAS } from './ossosMao.js';

// Pele e luva em primeira pessoa. A pele vem pronta de tools/mao.mjs; a luva nasce dela na hora: alisa, engrossa, corta a barra e levanta os acolchoados.
// Cada ponto da mão tem um lugar no "plano da luva" (metros): costas (x, z) e palma (x, z), com a lateral dos dedos desenrolada.
export const QUADRO = { x0: -0.105, z0: -0.215, w: 0.205, h: 0.29, px: 1024, py: Math.round((1024 * 0.29) / 0.205) };
export const QPELE = { x0: -0.105, z0: -0.215, w: 0.205, h: 0.515 };

export async function lerMao(url) {
  let buf = (await lerBytes(url)).buffer; if (new Uint8Array(buf, 0, 2)[0] === 0x1f) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  await MeshoptDecoder.ready;
  const hl = new DataView(buf).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl, n = m.n;
  const V = ([o, l], s) => { const t = new Uint8Array(n * s); MeshoptDecoder.decodeVertexBuffer(t, n, s, new Uint8Array(buf, base + o, l)); return t; }, idx = new Uint32Array(m.tri); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), m.tri, 4, new Uint8Array(buf, base + m.i[0], m.i[1]));
  const A = new Int16Array(V(m.a, 8).buffer), B = new Int16Array(V(m.b, 8).buffer), P = new Int16Array(V(m.p, 8).buffer), D = V(m.d, 4), L = V(m.l, 4), k = m.R / 32767, o = { n, idx, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), plano: new Float32Array(n * 4), ded: new Float32Array(n * 4), extra: new Float32Array(n * 2), si: V(m.c, 4), sw: new Float32Array(n * 4) }, w = V(m.w, 4);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) { o.pos[i * 3 + c] = A[i * 4 + c] * k; o.nor[i * 3 + c] = B[i * 4 + c] / 32767; }
    const t = w[i * 4] + w[i * 4 + 1] + w[i * 4 + 2] + w[i * 4 + 3] || 1; for (let c = 0; c < 4; c++) { o.plano[i * 4 + c] = P[i * 4 + c] * k; o.sw[i * 4 + c] = w[i * 4 + c] / t; }
    o.ded.set([Math.round(D[i * 4] / 50) - 1, D[i * 4 + 1] / 1500 - 0.06, (D[i * 4 + 2] - 128) / 40, D[i * 4 + 3] / 255], i * 4); o.extra.set([(L[i * 4] - 128) / 127, (L[i * 4 + 1] - 128) / 260], i * 2);
  }
  return o;
}
const CAMPOS = { pos: 3, nor: 3, plano: 4, ded: 4, extra: 2, sw: 4 };
// Parte os triângulos onde o campo cruza `iso`, para a barra da luva sair reta e não serrilhada
function fatia(m, t, iso) {
  const nova = {}, meio = new Map(), I = []; for (const c in CAMPOS) nova[c] = Array.from(m[c]); const si = Array.from(m.si), T = Array.from(t); let n = m.n;
  const corta = (a, b) => {
    const q = a < b ? a * 1e6 + b : b * 1e6 + a; let r = meio.get(q); if (r !== undefined) return r; const u = (iso - T[a]) / (T[b] - T[a]); r = n++; meio.set(q, r);
    for (const c in CAMPOS) { const s = CAMPOS[c]; if (c === 'sw') continue; for (let j = 0; j < s; j++) nova[c][r * s + j] = c === 'ded' && !j ? nova[c][(u < 0.5 ? a : b) * s] : nova[c][a * s + j] * (1 - u) + nova[c][b * s + j] * u; }
    const w = new Map(); for (const [v, f] of [[a, 1 - u], [b, u]]) for (let j = 0; j < 4; j++) { const x = nova.sw[v * 4 + j] * f; if (x) w.set(si[v * 4 + j], (w.get(si[v * 4 + j]) || 0) + x); }
    const l = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), s = l.reduce((x, y) => x + y[1], 0) || 1; for (let j = 0; j < 4; j++) { si[r * 4 + j] = l[j]?.[0] ?? 0; nova.sw[r * 4 + j] = l[j] ? l[j][1] / s : 0; } T[r] = iso; return r;
  };
  for (let i = 0; i < m.idx.length; i += 3) {
    const v = [m.idx[i], m.idx[i + 1], m.idx[i + 2]], d = v.map((a) => T[a] >= iso), c = d.filter(Boolean).length; if (c === 0 || c === 3 || v.some((a) => Math.abs(T[a] - iso) < 1e-6)) { I.push(...v); continue; }
    const k = c === 1 ? d.indexOf(true) : d.indexOf(false), [a, b, e] = [v[k], v[(k + 1) % 3], v[(k + 2) % 3]], x = corta(a, b), y = corta(a, e); I.push(a, x, y, x, b, e, x, e, y);
  }
  const o = { n, idx: Uint32Array.from(I), si: Uint8Array.from(si) }; for (const c in CAMPOS) o[c] = Float32Array.from(nova[c]); return [o, Float32Array.from(T)];
}
const passo = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const vizinhos = (m) => { const c = new Uint32Array(m.n + 1), I = m.idx; for (const i of I) c[i + 1] += 2; for (let i = 0; i < m.n; i++) c[i + 1] += c[i]; const l = new Uint32Array(I.length * 2), p = c.slice(); for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k]; l[p[a]++] = I[i + ((k + 1) % 3)]; l[p[a]++] = I[i + ((k + 2) % 3)]; } return [c, l]; };
export function normais(pos, idx, n) { const N = new Float32Array(n * 3); for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } } for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; }

function monta(m, usa, extra2) { // só os triângulos escolhidos, com os pontos renumerados
  const r = new Int32Array(m.n).fill(-1), I = [], de = []; for (let i = 0; i < m.idx.length; i += 3) { if (!usa(m.idx[i], m.idx[i + 1], m.idx[i + 2])) continue; for (let k = 0; k < 3; k++) { const a = m.idx[i + k]; if (r[a] < 0) { r[a] = de.length; de.push(a); } I.push(r[a]); } }
  const g = new THREE.BufferGeometry(), pega = (A, s, T = Float32Array) => { const o = new T(de.length * s); de.forEach((a, i) => { for (let k = 0; k < s; k++) o[i * s + k] = A[a * s + k]; }); return o; };
  g.setAttribute('position', new THREE.BufferAttribute(pega(m.pos, 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(pega(m.nor, 3), 3)); g.setAttribute('plano', new THREE.BufferAttribute(pega(m.plano, 4), 4));
  g.setAttribute('extra', new THREE.BufferAttribute(pega(extra2, 4), 4)); g.setAttribute('skinIndex', new THREE.BufferAttribute(pega(m.si, 4, Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(pega(m.sw, 4), 4)); g.setIndex(new THREE.BufferAttribute(de.length > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1)); return g;
}

/** Veste a luva. `mod`: { punho, dedos: [corte de cada dedo, em metros desde a base] ou null, fino, alto, liso, barra }; `altura(x, z, palma)` devolve 0..1 (acolchoado) */
export function calca(pele, mod, altura) {
  let m = pele, t = new Float32Array(m.n); const { punho, dedos = null, fino = 0.0011, alto = 0.002, liso = 10, barra = 0.0008 } = mod;
  for (let i = 0; i < m.n; i++) { let v = punho - m.pos[i * 3 + 2] + (mod.boca ? mod.boca(m.pos[i * 3], m.pos[i * 3 + 1], m.extra[i * 2]) : 0); const d = m.ded[i * 4]; if (dedos && d >= 0) { const c = dedos[d] - m.ded[i * 4 + 1] - (mod.vies ? mod.vies(d, m.ded[i * 4 + 2]) : 0); if (c < v) v = c; }
    if (mod.furos && m.extra[i * 2] > -0.1) for (const [x, z, a, b] of mod.furos) { const q = (Math.hypot((m.plano[i * 4] - x) / a, (m.plano[i * 4 + 1] - z) / b) - 1) * Math.min(a, b); if (q < v) v = q; } // nós dos dedos de fora
    t[i] = v; }
  for (const iso of [0, 0.0009, 0.0022, 0.0036, 0.0052]) [m, t] = fatia(m, t, iso);
  const n = m.n, [c, l] = vizinhos(m); let S = m.pos.slice();
  // A luva não copia unha nem tendão: a forma por baixo é alisada. Só vale o que anda na direção da normal, senão a pintura entorta
  let NL = m.nor.slice(); const media = (A, k) => { const O = A.slice(); for (let i = 0; i < n; i++) { if (t[i] < 0.0022 && k < 1) continue; const a = c[i], b = c[i + 1]; if (b === a) continue; for (let q = 0; q < 3; q++) { let v = 0; for (let j = a; j < b; j++) v += A[l[j] * 3 + q]; O[i * 3 + q] = A[i * 3 + q] * 0.5 + (v / (b - a)) * 0.5; } } return O; };
  for (let it = 0; it < liso; it++) S = media(S, 0); for (let it = 0; it < 5; it++) NL = media(NL, 1); for (let i = 0; i < n * 3; i += 3) { const q = Math.hypot(NL[i], NL[i + 1], NL[i + 2]) || 1; NL[i] /= q; NL[i + 1] /= q; NL[i + 2] /= q; }
  const pos = new Float32Array(n * 3), ex = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const la = m.extra[i * 2], q = passo(-0.35, 0.35, la), hD = q > 0.01 ? altura(m.plano[i * 4], m.plano[i * 4 + 1], 0) : 0, hP = q < 0.99 ? altura(m.plano[i * 4 + 2], m.plano[i * 4 + 3], 1) : 0, h = hD * q + hP * (1 - q), T = t[i];
    // Na barra o pano dobra: sobe, faz o rolinho e entra por baixo
    const g = T < 0.0009 ? -0.0006 + (fino + barra + 0.0006) * Math.sqrt(Math.max(0, T / 0.0009)) : fino + barra * (1 - passo(0.0022, 0.0036, T)) + h * alto * passo(0.003, 0.0055, T);
    const nx = NL[i * 3], ny = NL[i * 3 + 1], nz = NL[i * 3 + 2], k = Math.max(g, g + (S[i * 3] - m.pos[i * 3]) * nx + (S[i * 3 + 1] - m.pos[i * 3 + 1]) * ny + (S[i * 3 + 2] - m.pos[i * 3 + 2]) * nz); // nunca entra na pele
    pos[i * 3] = m.pos[i * 3] + nx * k; pos[i * 3 + 1] = m.pos[i * 3 + 1] + ny * k; pos[i * 3 + 2] = m.pos[i * 3 + 2] + nz * k; ex.set([la, m.extra[i * 2 + 1], T, m.ded[i * 4 + 1]], i * 4);
  }
  const idx = [], dentro = (a, b, e) => t[a] >= -1e-6 && t[b] >= -1e-6 && t[e] >= -1e-6; for (let i = 0; i < m.idx.length; i += 3) if (dentro(m.idx[i], m.idx[i + 1], m.idx[i + 2])) idx.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
  const luva = monta({ ...m, pos, nor: normais(pos, idx, n), idx }, () => true, ex), nua = monta(m, (a, b, e) => Math.min(t[a], t[b], t[e]) < 0.0036 - 1e-6, ex); return { luva, pele: nua };
}
export const peleNua = (m) => { const ex = new Float32Array(m.n * 4); for (let i = 0; i < m.n; i++) ex.set([m.extra[i * 2], m.extra[i * 2 + 1], -1, m.ded[i * 4 + 1]], i * 4); return monta(m, () => true, ex); };

/** Lugar de um dedo no plano: `s` metros desde a base, `lat` metros para o lado (mesma conta de tools/mao.mjs). Devolve [x, z] */
const EIXOS = CADEIAS.map((c, d) => { const S = [0]; c.L.forEach((l, k) => S.push(S[k] + l)); return { ...c, S, d }; });
export function noDedo(d, s, lat = 0) {
  const C = EIXOS[d], k = s < C.S[1] ? 0 : s < C.S[2] ? 1 : 2, a = C.pts[k], b = C.pts[k + 1], u = (s - C.S[k]) / C.L[k], x = a[0] + (b[0] - a[0]) * u, z = a[2] + (b[2] - a[2]) * u; let lx, lz;
  if (d === 4) { const vx = b[0] - a[0], vz = b[2] - a[2], h = Math.hypot(vx, vz); lx = -vz / h; lz = vx / h; } else { const h = Math.hypot(C.eixo[0], C.eixo[2]); lx = -C.eixo[0] / h; lz = -C.eixo[2] / h; }
  return [x + lx * lat, z + lz * lat];
}
export const JUNTAS = EIXOS.map((c) => c.S);
