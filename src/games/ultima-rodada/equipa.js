import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Boneco } from '../../shared/boneco.js';
import { letras } from '../../shared/letras.js';
import { canvasTexture, reliefTexture, speckle } from '../../shared/textures.js';
import { clamp, damp, lerp, smoothstep } from '../../shared/util.js';
import { v3 } from '../../shared/esqueleto.js';
import { GUN_INFO, buildGun } from './models.js';
import { GLOVES, inv } from './skins.js';

// Operador do lobby: uma pessoa de verdade com colete, coldre e fone moldados no próprio corpo.
let mats = null;
const materiais = () => (mats ??= {
  cordura: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, map: canvasTexture(256, 256, (x, w, h) => { x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, w, h); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const k = (i + j) % 2; x.fillStyle = k ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.12)'; x.fillRect(i * 4, j * 4, 4, 4); } speckle(x, w, h, 5000, 0.12, 4, 2); }), normalMap: reliefTexture(256, 256, (x) => { for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { x.fillStyle = (i + j) % 2 ? '#b8b8b8' : '#4c4c4c'; x.fillRect(i * 4, j * 4, 3.4, 3.4); } }, 1.2) }),
  polimero: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.05 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.85 }),
});
const pinta = (g, c) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const plana = (g) => { const q = g.index ? g.toNonIndexed() : g; if (!q.attributes.uv) q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); return q; };

// Superfície do tronco: raio em função do ângulo (0 = frente) e da altura, já suavizada
class Tronco {
  constructor(b) {
    const g = b.perto.geometry, P = g.attributes.position.array, I = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, nomes = b.skel.bones.map((o) => Object.keys(b.bones).find((k) => b.bones[k] === o)), tr = new Set(['hips', 'spine', 'chest', 'neck'].map((n) => nomes.indexOf(n)));
    const J = b.J; this.y0 = J.hips[2] + 0.02; this.y1 = J.neck[2] + 0.05; this.cz = J.chest[3] - 0.01; this.nt = 72; this.ny = 36;
    const R = (this.R = new Float32Array(this.nt * this.ny)), pts = (this.pts = []);
    for (let i = 0; i < P.length / 3; i++) {
      const y = P[i * 3 + 1]; if (y < this.y0 - 0.04 || y > this.y1 + 0.02) continue; let w = 0; const s = [0, 0, 0, 0]; for (let k = 0; k < 4; k++) if (tr.has(I[i * 4 + k])) { w += W[i * 4 + k]; s[['hips', 'spine', 'chest', 'neck'].indexOf(nomes[I[i * 4 + k]])] += W[i * 4 + k]; }
      if (w < 150) continue; const x = P[i * 3], z = P[i * 3 + 2] - this.cz; pts.push([Math.atan2(x, z), y, Math.hypot(x, z), s]);
    }
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nt; i++) { const a = (i / this.nt) * 6.2832, y = lerp(this.y0, this.y1, j / (this.ny - 1)); let m = 0; for (const p of pts) { const da = Math.abs(Math.atan2(Math.sin(p[0] - a), Math.cos(p[0] - a))), dy = Math.abs(p[1] - y); if (da < 0.13 && dy < 0.026) m = Math.max(m, p[2] * (1 - da * 0.25)); } R[j * this.nt + i] = m; }
    for (let k = 0; k < 40; k++) for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nt; i++) if (!R[j * this.nt + i]) { const q = [R[j * this.nt + ((i + 1) % this.nt)], R[j * this.nt + ((i + this.nt - 1) % this.nt)], j ? R[(j - 1) * this.nt + i] : 0, j < this.ny - 1 ? R[(j + 1) * this.nt + i] : 0].filter(Boolean); if (q.length) R[j * this.nt + i] = q.reduce((s, v) => s + v, 0) / q.length; }
    for (let k = 0; k < 3; k++) { const S = R.slice(); for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nt; i++) { let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const q = S[clamp(j + dj, 0, this.ny - 1) * this.nt + ((i + di + this.nt) % this.nt)]; s += q; n++; } R[j * this.nt + i] = Math.max(s / n, S[j * this.nt + i] * 0.985); } }
    this.nomes = nomes; this.P = P; this.IX = g.index.array; this.usa = (i) => { let w = 0; for (let k = 0; k < 4; k++) if (tr.has(I[i * 4 + k])) w += W[i * 4 + k]; return w > 120; };
  }
  raio(a, y) { const u = ((((a / 6.2832) % 1) + 1) % 1) * this.nt, v = clamp((y - this.y0) / (this.y1 - this.y0), 0, 0.9999) * (this.ny - 1), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, g = (a2, b2) => this.R[Math.min(this.ny - 1, b2) * this.nt + (a2 % this.nt)]; return lerp(lerp(g(i, j), g(i + 1, j), fu), lerp(g(i, j + 1), g(i + 1, j + 1), fu), fv); }
  ponto(a, y, fora) { const r = this.raio(a, y) + fora; return [Math.sin(a) * r, y, this.cz + Math.cos(a) * r]; }
  topo(x, z) { // altura do ombro num ponto visto de cima
    const { P, IX } = this; let m = -1; for (let i = 0; i < IX.length; i += 3) { const a = IX[i] * 3, b = IX[i + 1] * 3, c = IX[i + 2] * 3; if (P[a + 1] < this.y0 + 0.2 || P[a + 1] > this.y1 + 0.03) continue; const d = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]); if (Math.abs(d) < 1e-9) continue; const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / d, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / d; if (u < 0 || v < 0 || u + v > 1 || !this.usa(IX[i])) continue; m = Math.max(m, u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[c + 1]); }
    return m;
  }
  pesos(x, y, z) { // mesmos ossos da pele ao lado
    const a = Math.atan2(x, z - this.cz), s = [0, 0, 0, 0]; let t = 0; for (const p of this.pts) { const da = Math.atan2(Math.sin(p[0] - a), Math.cos(p[0] - a)) * 0.16, dy = p[1] - y, d = da * da + dy * dy; if (d > 0.0064) continue; const w = 1 / (d + 0.0002); t += w; for (let k = 0; k < 4; k++) s[k] += p[3][k] * w; }
    if (!t) return [0, 0, 1, 0]; const q = s[0] + s[1] + s[2] + s[3]; return s.map((v) => v / q);
  }
}
/** Placa almofadada que acompanha o corpo. meia(t) = meia largura em metros na altura t (0 a 1) */
let DET = 1; // menor = versão leve, para longe
function placa(T, { a = 0, meia, y0, y1, base = 0.006, esp = 0.022, nu = 22, nv = 22, cor, borda = 0.16, topo = 1 }) {
  if (DET < 1) { nu = Math.max(5, Math.round(nu * DET)); nv = Math.max(2, Math.round(nv * DET)); }
  const P = [], U = [], I = [], sup = (s) => (1 - Math.abs(s) ** (2 / borda)) ** borda;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const su = Math.sin(((i / nu) * 2 - 1) * 1.5708), tv = Math.sin(((j / nv) * 2 - 1) * 1.5708), t = tv * 0.5 + 0.5, y = lerp(y0, y1, t), r = T.raio(a, y) || 0.13, an = a + (su * meia(t)) / r, e = base + esp * sup(su) * sup(tv) * lerp(1, topo, t);
    P.push(...T.ponto(an, y, e)); U.push((su * meia(t)) * 9, y * 9);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; I.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return pinta(plana(g), cor);
}
// Peça rígida encostada no corpo, virada para fora
function encosta(T, g, a, y, fora, giro = 0) { const [x, yy, z] = T.ponto(a, y, fora), d = 0.03, q = T.ponto(a, y + d, fora), w = T.ponto(a, y - d, fora), inc = Math.atan2(Math.hypot(w[0], w[2] - T.cz) - Math.hypot(q[0], q[2] - T.cz), 2 * d); return plana(g).rotateZ(giro).rotateX(-inc).rotateY(a).translate(x, yy, z); }
const caixa = (w, h, d, r = 0.004, c = '#2a2c2b') => pinta(plana(new RoundedBoxGeometry(w, h, d, DET < 1 ? 1 : 3, r)), c);

export function vestir(b, T, m, lista, pronto = null) {
  return cose(b, m, pronto || costura(T, lista));
}
function costura(T, lista) { // junta e prende nos ossos
  const g = mergeGeometries(lista), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), P = g.attributes.position.array, id = ['hips', 'spine', 'chest', 'neck'].map((k) => T.nomes.indexOf(k)), memo = new Map();
  for (let i = 0; i < n; i++) { const k = P.slice(i * 3, i * 3 + 3).map((v) => Math.round(v * 200)).join(); let w = memo.get(k); if (!w) memo.set(k, (w = T.pesos(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]))); si.set(id, i * 4); sw.set(w, i * 4); }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}
function cose(b, m, g) {
  const o = new THREE.SkinnedMesh(g, m); o.bind(b.skel, new THREE.Matrix4()); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; b.root.add(o); return o;
}

export function colete(b, look, pronto = null) {
  if (pronto) return (b.colete = [vestir(b, null, materiais().cordura, 0, pronto[0]), vestir(b, null, materiais().polimero, 0, pronto[1])]);
  const T = b.tronco || new Tronco(b), J = b.J, M = materiais(), cor = look.colete, esc = look.fita, yb = J.spine[2] - 0.015, yt = J.neck[2] - 0.05, F = [], K = [], Y = (t) => lerp(yb, yt, t);
  const corte = (larg, t0 = 0.7) => (t) => larg * (1 - 0.46 * smoothstep(t0, 1, t)); // cantos chanfrados em cima
  F.push(placa(T, { a: 0, meia: corte(0.126, 0.52), y0: Y(0.02), y1: Y(0.93), esp: 0.03, cor }), placa(T, { a: Math.PI, meia: corte(0.128, 0.5), y0: Y(0.02), y1: Y(0.98), esp: 0.032, cor }));
  for (const s of [-1, 1]) F.push(placa(T, { a: s * 1.5708, meia: () => 0.15, y0: Y(0.05), y1: Y(0.33), base: 0.003, esp: 0.012, cor: esc, nu: 26, borda: 0.12 }));
  const fora = (a, y, e = 0.036) => e; void fora;
  // Fitas para prender os bolsos
  for (const [a, larg, t0, n] of [[0, 0.102, 0.5, 4], [Math.PI, 0.098, 0.14, 6]]) for (let i = 0; i < n; i++) F.push(placa(T, { a, meia: () => larg, y0: Y(t0 + i * 0.072), y1: Y(t0 + i * 0.072) + 0.022, base: a ? 0.0372 : 0.0345, esp: 0.0042, nu: 18, nv: 4, cor: esc, borda: 0.2 }));
  // Bolsos dos carregadores
  const J2 = (T.raio(0, Y(0.2)) || 0.13) + 0.05;
  for (const s of [-1, 0, 1]) { const a = (s * 0.083) / J2; F.push(encosta(T, caixa(0.076, 0.15, 0.034, 0.012, cor), a, Y(0.2), 0.048)); F.push(encosta(T, caixa(0.079, 0.052, 0.039, 0.012, esc), a, Y(0.2) + 0.056, 0.049)); K.push(encosta(T, caixa(0.056, 0.03, 0.021, 0.004, '#17181a'), a, Y(0.2) + 0.09, 0.047)); F.push(encosta(T, caixa(0.02, 0.05, 0.004, 0.0015, '#191b1a'), a, Y(0.2) + 0.026, 0.069)); }
  // Bolso administrativo, emblema e plaqueta
  F.push(encosta(T, caixa(0.17, 0.088, 0.024, 0.01, cor), 0, Y(0.69), 0.045)); K.push(encosta(T, caixa(0.118, 0.034, 0.004, 0.0015, look.time), 0, Y(0.695), 0.0585));
  { const l = letras(look.nome || 'MARÉ', { tam: 0.016, prof: 0.0014, chanfro: 0.0003, alinha: 'c', esp: 0.06 }).clone().translate(0, -0.008, 0); K.push(encosta(T, pinta(plana(l), '#f1e6cc'), 0, Y(0.695), 0.0605)); }
  // Rádio com antena, kit médico nas costas
  F.push(encosta(T, caixa(0.062, 0.13, 0.045, 0.01, esc), 2.2, Y(0.36), 0.05)); K.push(encosta(T, caixa(0.05, 0.1, 0.034, 0.006, '#1a1b1d'), 2.2, Y(0.36) + 0.05, 0.05)); { const [x, y, z] = T.ponto(2.2, Y(0.36) + 0.1, 0.05); K.push(pinta(plana(new THREE.CylinderGeometry(0.0032, 0.0045, 0.17, 8).translate(x, y + 0.08, z)), '#131415')); }
  F.push(encosta(T, caixa(0.19, 0.24, 0.075, 0.03, esc), Math.PI, Y(0.42), 0.075)); F.push(encosta(T, caixa(0.13, 0.12, 0.05, 0.02, cor), Math.PI, Y(0.34), 0.125));
  // Alças: uma faixa de cada lado, por cima do ombro
  for (const s of [-1, 1]) {
    const f = v3(...T.ponto(s * 0.72, Y(0.88), 0.024)), t = v3(...T.ponto(Math.PI - s * 0.7, Y(0.92), 0.024)), sx = s * 0.098, meio = []; f.x = lerp(f.x, sx, 0.5); t.x = lerp(t.x, sx, 0.5);
    for (let i = 0; i <= 10; i++) { const z = lerp(f.z - 0.026, t.z + 0.026, i / 10), y = T.topo(sx, z); if (y > 0) meio.push(v3(sx, y + 0.0005, z)); }
    const c = new THREE.CatmullRomCurve3([f.clone().add(v3(0, -0.03, 0)), f, ...meio.filter((q) => q.y > f.y + 0.02), t, t.clone().add(v3(0, -0.03, 0))], false, 'centripetal');
    const P = [], U = [], I = [], n = 30, w = 0.029, h = 0.0065; for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n), tg = c.getTangent(i / n), lado = v3(1, 0, 0), nor = v3().crossVectors(tg, lado).normalize().multiplyScalar(-1); if (nor.y < 0 && i > 4 && i < n - 4) nor.negate(); const A = [[-w, 0], [-w * 0.92, h], [w * 0.92, h], [w, 0]]; for (const [u, v] of A) { P.push(p.x + lado.x * u + nor.x * v, p.y + nor.y * v, p.z + nor.z * v); U.push(u * 9, i * 0.12); } }
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const q = i * 4 + k; I.push(q, q + 4, q + 1, q + 1, q + 4, q + 5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); F.push(pinta(plana(g), esc));
    K.push(encosta(T, caixa(0.05, 0.018, 0.012, 0.003, '#151617'), s * 0.7, Y(0.84), 0.03));
  }
  // Cinto
  const cy = J.hips[2] + 0.045; F.push(placa(T, { a: 0, meia: () => 0.5, y0: cy - 0.024, y1: cy + 0.024, base: 0.006, esp: 0.008, nu: 60, nv: 5, cor: '#2c2b27', borda: 0.12 })); K.push(encosta(T, caixa(0.05, 0.04, 0.012, 0.004, '#141516'), 0, cy, 0.017));
  if (DET < 1) return costura(T, [...F, ...K]);
  b.colete = [vestir(b, T, M.cordura, F), vestir(b, T, M.polimero, K)]; b.tronco = T;
}

export function coleteLeve(b, look) { DET = 0.3; try { return colete(b, look); } finally { DET = 1; } }

// Peça rígida presa num osso; posições no corpo em repouso
function prende(b, osso, m, lista) { const [, x, y, z] = b.J[osso], novo = Array.isArray(lista), o = new THREE.Mesh(novo ? mergeGeometries(lista) : lista, m); if (novo) o.geometry.translate(-x, -y, -z); o.castShadow = o.receiveShadow = true; b.bones[osso].add(o); return o; }

export function fones(b, pronto = null) {
  if (pronto) return prende(b, 'head', materiais().polimero, pronto);
  const g = b.perto.geometry, P = g.attributes.position.array, tp = g.attributes.tp.array, ey = b.J.palpebra?.[2] ?? b.J.head[2] + 0.09, M = materiais(); let mx = 0, mz = 0; for (let i = 0; i < P.length / 3; i++) if (tp[i * 4] === 0 && Math.abs(P[i * 3 + 1] - ey + 0.02) < 0.03 && P[i * 3] > mx) { mx = P[i * 3]; mz = P[i * 3 + 2]; }
  const L = [], y = ey - 0.022, x = mx - 0.004; for (const s of [-1, 1]) {
    const casca = new THREE.LatheGeometry([[0.0001, 0.031], [0.022, 0.03], [0.031, 0.024], [0.035, 0.012], [0.036, 0.002], [0.036, -0.004]].map(([r, h]) => new THREE.Vector2(r, h)), 32).scale(1, 1, 1.28).rotateZ(-s * Math.PI / 2).translate(s * x, y, mz); L.push(pinta(plana(casca), '#3b4238'));
    L.push(pinta(plana(new THREE.TorusGeometry(0.033, 0.0085, 10, 32).scale(1, 1.25, 1).rotateY(Math.PI / 2).translate(s * (x - 0.004), y, mz)), '#131415'), pinta(plana(new RoundedBoxGeometry(0.008, 0.05, 0.02, 2, 0.003).translate(s * (x + 0.026), y + 0.014, mz)), '#17181a'), pinta(plana(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 14).rotateZ(Math.PI / 2).translate(s * (x + 0.031), y - 0.016, mz + 0.008)), '#0f1011'));
  }
  const topo = ey + 0.147, arco = new THREE.CatmullRomCurve3([[-x - 0.014, y + 0.03], [-x - 0.012, y + 0.09], [-x * 0.72, topo - 0.012], [0, topo + 0.006], [x * 0.72, topo - 0.012], [x + 0.012, y + 0.09], [x + 0.014, y + 0.03]].map(([a, c]) => v3(a, c, mz - 0.004))), band = new THREE.TubeGeometry(arco, 48, 0.0052, 8); band.translate(0, 0, -mz).scale(1, 1, 2.2).translate(0, 0, mz); L.push(pinta(plana(band), '#1a1b1c'));
  const hm = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v3(x + 0.014, y - 0.02, mz + 0.02), v3(x + 0.008, y - 0.055, mz + 0.05), v3(x * 0.72, y - 0.075, mz + 0.098)]), 20, 0.0022, 6); L.push(pinta(plana(hm), '#101112'), pinta(plana(new THREE.SphereGeometry(0.0085, 14, 10).scale(1.3, 0.8, 0.9).translate(x * 0.7, y - 0.075, mz + 0.1)), '#0c0d0e'));
  return prende(b, 'head', M.polimero, L);
}

export const OPERADOR = { sexo: 'm', tom: 0.46, etnia: [0.6, 0.35, 0.05], idade: 0.22, forte: 0.5, peso: -0.05, tracos: { mandibula: 0.55, sorriso: 0.05, serio: 0.25, rosto_quadrado: 0.35 }, cabelo: 'curto', corCabelo: '#1a1512', barba: 'cheia', fio: 0.55, olhos: '#4a3420', sobrancelha: 1, blusa: 'camiseta', corBlusa: '#66705a', corBlusa2: '#39463a', estampa: 0, baixo: 'calca', corBaixo: '#6d6a52', corBaixo2: '#3f4a3a', camo: true, folga: 0, pes: 'bota', corPes: '#4a3a29', cabeca: 'bone', corCabeca: '#4a5143', luvas: true, altura: 1.0 };

export class Operador extends Boneco {
  constructor() {
    super(OPERADOR, 'perto'); colete(this, { colete: '#4d5243', fita: '#3b3f34', time: '#1f8d86' }); fones(this);
    this.arma = new THREE.Group(); this.root.add(this.arma); this.coldre = null; this.s = 0; this.atraso = 0; this.tique = 0;
  }
  empunha(id) {
    this.id = id; this.arma.clear(); this.arma.add(buildGun(id, true, { skin: inv.skin(id), knife: inv.knife }));
    // Reserva no coldre da coxa: a pistola escolhida também aparece
    if (this.coldre) for (const o of this.coldre) o.removeFromParent();
    const J = this.J, M = materiais(), x = J.thighR[1] - 0.105, y = J.thighR[2] - 0.17, z = J.thighR[3] + 0.0, L = [caixa(0.05, 0.17, 0.082, 0.014, '#1d1f1e').translate(x, y - 0.03, z), caixa(0.012, 0.024, 0.19, 0.004, '#2c2f2a').translate(x + 0.03, y + 0.03, z), caixa(0.012, 0.024, 0.19, 0.004, '#2c2f2a').translate(x + 0.03, y - 0.05, z)];
    const p = prende(this, 'thighR', M.polimero, L), pist = id === 'vento' ? 'trovao' : 'vento', g = buildGun(pist, true, { skin: inv.skin(pist) }); g.rotation.set(-Math.PI / 2, 0, 0); g.position.set(x - J.thighR[1], y + 0.05 - J.thighR[2], z - J.thighR[3] - 0.045); this.bones.thighR.add(g); this.coldre = [p, g];
  }
  /** olha: [guinada, inclinação] para onde o ponteiro está */
  posa(dt, olha = [0, 0]) {
    this.t += dt; this.s = (this.s || 0) + dt; const t = this.t, r = Math.sin(t * 1.35), b = Math.sin(t * 0.43), E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), info = GUN_INFO[this.id], pist = info.hold === 'pistol', faca = info.hold === 'knife';
    this.oy = damp(this.oy || 0, clamp(olha[0], -0.7, 0.7), 3.5, dt); this.op = damp(this.op || 0, clamp(olha[1], -0.3, 0.3), 3.5, dt); this.rosto(dt, { olho: [clamp(olha[0] - this.oy, -0.4, 0.4) + this.olhar[0] * 0.3, clamp(olha[1] - this.op, -0.2, 0.2) + this.olhar[1] * 0.3] });
    const h = this.bones.hips; h.position.set(0.014 + b * 0.012, 0.93 + this.q0 + r * 0.0015, this.qz); this.set('hips', E(0.01, 0.16, -0.025 - b * 0.012)); this.set('spine', E(0.02, 0.08, 0.012)); this.set('chest', E(-0.02 + r * 0.012, -0.02 + this.oy * 0.12, 0.012 + b * 0.006)); this.set('neck', E(0.1 + this.op * 0.4, this.oy * 0.45, 0)); this.set('head', E(0.05 + this.op, this.oy, b * 0.02));
    for (const [k, sg] of [['L', 1], ['R', -1]]) { this.ik('leg' + k, v3(sg * 0.15 + 0.01, this.pe0, sg > 0 ? 0.09 : -0.06), v3(sg * 0.2, 0, 1)); this.set('foot' + k, E(0, sg * 0.3 + 0.05, 0)); }
    // Arma cruzada na frente do peito, cano para baixo
    const peito = this.where('chest', v3()), B = pist ? v3(0.05, -0.06, 0.36) : faca ? v3(-0.16, -0.09, 0.33) : v3(-0.13, -0.085, 0.35), g = this.arma; B.y += r * 0.006; g.position.copy(peito).add(B);
    const cano = pist ? v3(0.5, -0.42, 0.75) : faca ? v3(0.62, 0.42, 0.45) : v3(0.86, -0.36 - b * 0.012, 0.3), cima = pist ? v3(0.1, 1, 0.1) : faca ? v3(-0.4, 0.8, 0) : v3(0.18, 0.9, 0.42); cano.normalize(); const X = v3().crossVectors(cano.clone().negate(), cima).negate().normalize(), Y = v3().crossVectors(cano.clone().negate(), X).normalize(); if (Y.dot(cima) < 0) { Y.negate(); X.negate(); } g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X.crossVectors(Y, cano.clone().negate()).normalize(), Y, cano.clone().negate()));
    const G = (x, y, z) => v3(x, y, z).applyQuaternion(g.quaternion).add(g.position), D = (x, y, z) => v3(x, y, z).applyQuaternion(g.quaternion);
    // Mão direita no punho, esquerda no guarda-mão
    this.ik('armR', G(0.022, -0.075, 0.07), v3(-0.9, -0.55, -0.15)); this.mao('R', D(-0.1, -0.05, -1).normalize(), D(1, 0.15, 0).normalize()); this.dedos('R', 1.25);
    if (faca) { this.ik('armL', peito.clone().add(v3(0.27, -0.36, 0.12)), v3(0.8, -0.2, -0.7)); this.mao('L', v3(0.05, -0.8, 0.5).normalize(), v3(1, 0.2, 0.1)); this.dedos('L', 0.6); } else { const f = pist ? G(-0.03, -0.075, 0.055) : G(-0.012, info.front[0] - 0.062, info.front[1] + 0.06); this.ik('armL', f, v3(1.7, -0.3, 0.3)); this.mao('L', (pist ? D(0.25, 0.1, -1) : D(0.62, 0.42, -0.66)).normalize(), (pist ? D(-1, 0.1, 0) : D(-0.45, -0.85, 0.1)).normalize()); this.dedos('L', pist ? 1.1 : 0.85); }
  }
}
void GLOVES;
