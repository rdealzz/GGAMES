import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bar, lathe, qualidade, tone } from './rodas.js';

// Rodas de moto: pneu redondo, aro, raios de liga ou de arame, discos furados e coroa.
// est: { tipo: 'liga' | 'arame', n, par, w, cor, aro, friso, cubo, disco, cravo }
const ARO = { 0.3: 0.219, 0.298: 0.219 };
const furado = (R0, R1, esp, n, filas, onda = 0) => { // disco de freio com furos de verdade
  const s = new THREE.Shape(), N = 72; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, r = R1 + (onda ? Math.abs(Math.sin(a * 6)) * onda - onda : 0); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); }
  const h = new THREE.Path(); for (let i = N; i >= 0; i--) { const a = (i / N) * Math.PI * 2; i === N ? h.moveTo(R0, 0) : h.lineTo(Math.cos(a) * R0, Math.sin(a) * R0); } s.holes.push(h);
  for (let f = 0; f < filas; f++) for (let i = 0; i < n; i++) { const a = ((i + f / filas) / n) * Math.PI * 2, r = R0 + (R1 - R0 - onda) * ((f + 0.75) / (filas + 0.4)), p = new THREE.Path(), q = 0.0042; for (let k = 5; k >= 0; k--) { const b = (k / 5) * Math.PI * 2; k === 5 ? p.moveTo(Math.cos(a) * r + q, Math.sin(a) * r) : p.lineTo(Math.cos(a) * r + Math.cos(b) * q, Math.sin(a) * r + Math.sin(b) * q); } s.holes.push(p); }
  return new THREE.ExtrudeGeometry(s, { depth: esp, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -esp / 2).rotateY(Math.PI / 2);
};
const cil = (a, b, r, seg) => { const d = new THREE.Vector3().subVectors(b, a), g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };

export function rodaMoto(R, W, est, frente, q = 1) {
  qualidade(q); const S = [], h = W / 2, rim = est.rim || ARO[R] || (R > 0.34 ? 0.274 : R > 0.327 && frente ? 0.247 : est.tipo === 'arame' && est.cravo ? 0.236 : 0.22), sec = R - rim, L = q === 1, add = (g, c, r, m) => S.push(tone(g, c, r, m)), P = [];
  // Perfil do pneu: talão, lateral e banda redonda
  const lado = (s) => [[rim - 0.004, s * h * 0.6], [rim + 0.006, s * h * 0.74], [rim + sec * 0.35, s * h * 0.94], [rim + sec * 0.55, s * h * 0.995]];
  const coroa = []; for (let i = -7; i <= 7; i++) { const a = (i / 7) * 1.25; coroa.push([R - (R - rim) * 0.42 * (1 - Math.cos(a)) / (1 - Math.cos(1.25)), (h * Math.sin(a)) / Math.sin(1.25)]); }
  P.push(...lado(-1), ...coroa, ...lado(1).reverse()); add(lathe(P, 64), '#0d0d0e', 0.84, 0);
  if (est.cravo && L) { // cravos: três filas alternadas
    const n = Math.round((R * 6.283) / est.cravo), g = []; for (let i = 0; i < n; i++) for (const [x, w, o] of i % 2 ? [[0, 0.24, 0], [0.8, 0.2, 0], [-0.8, 0.2, 0]] : [[0.42, 0.22, 0], [-0.42, 0.22, 0]]) { const a = (i / n) * Math.PI * 2, al = est.alto ?? 0.013, r = R - (R - rim) * 0.42 * (1 - Math.cos(x * 1.25)) / (1 - Math.cos(1.25)) - al * 0.35; g.push(new THREE.BoxGeometry(w * W, al, est.cravo * 0.86).rotateZ(-x * 0.75).translate((h * Math.sin(x * 1.25)) / Math.sin(1.25) * 0.97, r + al * 0.5 * Math.cos(x * 0.75), o).rotateX(a)); }
    add(mergeGeometries(g), '#0f0f10', 0.9, 0);
  } else if (L) { const g = []; for (let i = 0; i < 26; i++) for (const s of [1, -1]) { const a = ((i + (s > 0 ? 0 : 0.5)) / 26) * Math.PI * 2, pts = [0.1, 0.35, 0.6, 0.85].map((u, k) => { const t = u * 1.25, r = R - (R - rim) * 0.42 * (1 - Math.cos(t)) / (1 - Math.cos(1.25)) + 0.0006, b = a + k * 0.075; return new THREE.Vector3((s * h * Math.sin(t)) / Math.sin(1.25), Math.cos(b) * r, Math.sin(b) * r); }); for (let k = 0; k < 3; k++) g.push(cil(pts[k], pts[k + 1], 0.0022, 3)); } add(mergeGeometries(g), '#030303', 1, 0); } // sulcos
  const aw = h * 0.7; add(lathe([[rim - 0.016, -aw * 0.6], [rim - 0.012, -aw * 0.9], [rim + 0.004, -aw], [rim + 0.007, -aw * 0.97], [rim - 0.003, -aw * 0.86], [rim - 0.003, aw * 0.86], [rim + 0.007, aw * 0.97], [rim + 0.004, aw], [rim - 0.012, aw * 0.9], [rim - 0.016, aw * 0.6], [rim - 0.02, 0], [rim - 0.016, -aw * 0.6]], 64), est.aro || est.cor, est.qa ?? 0.32, est.ma ?? 0.7);
  if (est.friso && L) for (const s of [1, -1]) { const cs = [].concat(est.friso); cs.forEach((c, i) => { const n = cs.length > 1 ? 0.42 : 6.2832, a0 = (i / cs.length) * Math.PI * 2; for (const k of cs.length > 1 ? [0, Math.PI] : [0]) add(new THREE.RingGeometry(rim - 0.009, rim + 0.0045, cs.length > 1 ? 12 : 60, 1, a0 / (cs.length > 1 ? 2 : 1) + k, n).rotateY((s * Math.PI) / 2).translate(s * (aw + 0.0012), 0, 0), c, 0.45, 0.1); }); }
  const hub = est.tipo === 'arame' ? 0.034 : 0.042, cor = est.cor;
  add(lathe([[0.014, -0.062], [hub * 0.8, -0.058], [hub * 0.86, -0.03], [hub * 0.7, 0], [hub * 0.86, 0.03], [hub * 0.8, 0.058], [0.014, 0.062]], 24), est.cubo || cor, 0.35, 0.7);
  if (est.tipo === 'arame') {
    const n = L ? 32 : 12, g = []; for (const s of [1, -1]) add(lathe([[hub, s * 0.03 - 0.004], [hub + 0.014, s * 0.03 - 0.003], [hub + 0.014, s * 0.03 + 0.003], [hub, s * 0.03 + 0.004]], 24), est.cubo || cor, 0.35, 0.7);
    for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, a = (i / n) * Math.PI * 2, b = a + (i % 4 < 2 ? 0.42 : -0.42); g.push(cil(new THREE.Vector3(s * 0.03, Math.cos(b) * (hub + 0.01), Math.sin(b) * (hub + 0.01)), new THREE.Vector3(s * 0.006, Math.cos(a) * (rim - 0.012), Math.sin(a) * (rim - 0.012)), L ? 0.0021 : 0.003, L ? 5 : 3)); }
    add(mergeGeometries(g), est.raio || '#b9bdc2', 0.3, 0.9);
  } else for (let i = 0; i < est.n; i++) for (const s of est.par ? [-1, 1] : [0]) { // raio em Y: sai junto do cubo e abre perto do aro
    const a0 = (i / est.n) * Math.PI * 2, j = est.junto ?? 0.35;
    add(bar((t, o) => { const r = hub * 0.7 + (rim - 0.012 - hub * 0.7) * t, u = Math.max(0, (t - j) / (1 - j)), a = a0 + s * (est.par || 0) * u ** 0.9 + (est.torto || 0) * t; return o.set((frente ? 0 : 0.006) * (1 - t), Math.cos(a) * r, Math.sin(a) * r); }, (t) => (est.w || 0.0095) * (1.25 - 0.35 * t + 1.1 * Math.max(0, t - 0.86) * 4), (t) => 0.02 - 0.006 * t, 9, 10), cor, est.q ?? 0.35, est.m ?? 0.7);
  }
  // Freios
  const D = est.disco || (frente ? 0.158 : 0.11), ds = frente ? (est.simples ? [1] : [1, -1]) : [-1], onda = est.onda || 0;
  for (const s of ds) {
    const x = s * (est.dx || 0.07); add(L ? furado(D * 0.71, D, 0.005, frente ? 30 : 22, 3, onda) : new THREE.RingGeometry(D * 0.71, D, 28).rotateY((s * Math.PI) / 2).translate(x * 0, 0, 0), '#a7abb0', 0.28, 0.95); S.at(-1).translate(x, 0, 0);
    if (L) for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.008, 8).rotateZ(Math.PI / 2).translate(x, Math.cos(a) * D * 0.71, Math.sin(a) * D * 0.71), est.botao || '#3a3c40', 0.4, 0.8); }
    for (let i = 0; i < 5; i++) { const a0 = (i / 5) * Math.PI * 2; add(bar((t, o) => { const r = 0.03 + (D * 0.7 - 0.03) * t, a = a0 + t * 0.35; return o.set(x * (0.82 + 0.18 * t), Math.cos(a) * r, Math.sin(a) * r); }, () => 0.0085, () => 0.0028, 4, 8), est.aranha || '#1a1b1d', 0.4, 0.8); }
  }
  if (!frente && !est.cardan) { const x = 0.088, s = new THREE.Shape(), n = 43, r = 0.098; for (let i = 0; i <= n * 4; i++) { const a = (i / (n * 4)) * Math.PI * 2, q2 = r + (i % 4 < 2 ? 0.004 : -0.003); i ? s.lineTo(Math.cos(a) * q2, Math.sin(a) * q2) : s.moveTo(q2, 0); } for (let i = 0; i < 6; i++) { const p = new THREE.Path(), a = (i / 6) * Math.PI * 2; p.absellipse(Math.cos(a) * 0.066, Math.sin(a) * 0.066, 0.02, 0.013, 0, Math.PI * 2, true, a + Math.PI / 2); s.holes.push(p); } add(new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false, curveSegments: L ? 8 : 3 }).rotateY(Math.PI / 2).translate(x - 0.003, 0, 0), est.coroa || '#7d8186', 0.4, 0.9); }
  qualidade(1); return mergeGeometries(S.map((g) => { g.deleteAttribute('uv'); return g; }));
}
