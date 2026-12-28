import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FORMAS, curve } from './formas.js';

// Perfil de asa de verdade: borda da frente redonda, saída fina. t = espessura, c = curvatura
function lamina(largura, corda, t = 0.11, c = 0.09, arco = 0) {
  const n = 22, S = 24, pos = [], idx = [], P = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, u = 0.5 + 0.5 * Math.cos(a), e = 5 * t * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) + 0.004; P.push([(0.5 - u) * corda, (-c * 4 * u * (1 - u) + (a < Math.PI ? e : -e)) * corda]); }
  for (let s = 0; s <= S; s++) { const x = (s / S - 0.5) * largura, k = Math.abs(x) / (largura / 2); for (const [z, y] of P) pos.push(x, y + arco * (1 - k * k), z); }
  for (let s = 0; s < S; s++) for (let i = 0; i < n; i++) { const a = s * n + i, b = s * n + ((i + 1) % n); idx.push(a, b, a + n, b, b + n, a + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function placa(pts, esp) { // chapa com cantos redondos, no plano z-y
  const s = new THREE.Shape(); pts.forEach(([z, y], i) => { const a = pts[(i + pts.length - 1) % pts.length], c = pts[(i + 1) % pts.length], r = 0.25; const p = [z + (a[0] - z) * r, y + (a[1] - y) * r], q = [z + (c[0] - z) * r, y + (c[1] - y) * r]; i ? s.lineTo(...p) : s.moveTo(...p); s.quadraticCurveTo(z, y, ...q); }); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: esp, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -esp / 2).rotateY(-Math.PI / 2);
  g.deleteAttribute('uv'); return g;
}
export const ASAS = [
  { id: 'nenhum', nome: 'Sem aerofólio' }, { id: 'pato', nome: 'Rabo de pato' }, { id: 'baixa', nome: 'Baixo' }, { id: 'alta', nome: 'Alto clássico' }, { id: 'gt', nome: 'GT de pista' }, { id: 'dupla', nome: 'Duplo radical' },
];
// Picape troca o aerofólio por peças de caçamba. 'pato' é a peça esculpida em tools/carros.mjs (o arco)
const CACAMBA = [{ id: 'nenhum', nome: 'Caçamba livre' }, { id: 'pato', nome: 'Santo-antônio' }, { id: 'capota', nome: 'Capota marítima' }, { id: 'completa', nome: 'Capota e arco' }];
export const asasDe = (spec) => (spec.picape ? CACAMBA : ASAS);
// Lona esticada sobre a caçamba, com as costelas marcando de leve
function capota(c) {
  const q = c.cortes[0].p, x1 = Math.max(...q.map((p) => p[0])) + 0.035, z0 = Math.min(...q.map((p) => p[1])) - 0.03, z1 = Math.max(...q.map((p) => p[1])) + 0.03, T = curve(c.topo, c.st), n = 20, m = 60, pos = [], I = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = (i / n) * 2 - 1, v = j / m, z = z0 + (z1 - z0) * v, b = Math.min(1, (1 - Math.abs(u)) * 9, v * 16, (1 - v) * 16); pos.push(u * x1, T(z) - 0.022 + 0.034 * Math.sqrt(Math.max(0, b)) + 0.006 * (1 - u * u) * Math.abs(Math.cos(v * Math.PI * 4)), z); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// Devolve a geometria pronta e em qual material ela vai: 1 = cor do carro, 5 = carbono
export function buildAsa(id, tipo) {
  const c = FORMAS[id]; if (!c.picape === (tipo === 'capota' || tipo === 'completa') || (c.picape && ['baixa', 'alta', 'gt', 'dupla'].includes(tipo))) return null;
  const T = curve(c.topo, c.st ?? 0.07), zt = c.tras.reduce((m, p) => Math.min(m, p[1]), 0), W = Math.max(...c.planta.map((p) => p[1])), parts = [];
  const add = (g, m, x = 0, y = 0, z = 0) => { g = g.index ? g.toNonIndexed() : g; g.translate(x, y, z); const n = g.attributes.position.count, sf = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { sf[i * 2] = m * 32; sf[i * 2 + 1] = 255; } g.setAttribute('sf', new THREE.BufferAttribute(sf, 2)); parts.push(g); };
  const solo = (z) => T(z) - 0.03;
  if (tipo === 'baixa' || tipo === 'alta') {
    const h = tipo === 'alta' ? 0.24 : 0.15, z = zt + 0.2, y = solo(z) + h, w = W * (tipo === 'alta' ? 1.72 : 1.66);
    add(lamina(w, 0.25, 0.1, 0.07, 0.012), 1, 0, y, z - 0.03); if (tipo === 'alta') add(lamina(w * 0.98, 0.09, 0.12, 0.1).rotateX(-0.35), 5, 0, y + 0.045, z - 0.13);
    for (const s of [-1, 1]) {
      add(placa([[-0.17, -0.035], [0.12, -0.05], [0.13, 0.03], [0.02, 0.055], [-0.18, 0.07]], 0.012), 1, (s * w) / 2, y, z - 0.03);
      add(placa([[-0.06, -h - 0.015], [0.13, -h - 0.015], [0.07, 0.01], [-0.07, 0.01]], 0.022), 1, s * W * 0.6, y, z);
    }
  } else if (tipo === 'gt' || tipo === 'dupla') {
    const z = zt + 0.12, h = tipo === 'gt' ? 0.33 : 0.27, y = solo(z + 0.1) + h, w = W * 1.9;
    add(lamina(w, 0.3, 0.09, 0.1).rotateX(-0.1), 5, 0, y, z - 0.06); add(lamina(w, 0.085, 0.1, 0.12).rotateX(-0.5), 5, 0, y + 0.055, z - 0.2);
    if (tipo === 'dupla') add(lamina(w * 0.94, 0.2, 0.09, 0.1).rotateX(-0.06), 5, 0, y - 0.13, z - 0.03);
    for (const s of [-1, 1]) {
      add(placa([[-0.27, -0.1], [0.13, -0.14], [0.14, 0.05], [0.02, 0.1], [-0.28, 0.13]], 0.008), 5, (s * w) / 2, y, z - 0.03);
      add(placa([[0.1, -h - 0.02], [0.26, -h - 0.01], [0.24, -h + 0.05], [0.17, 0.06], [0.02, 0.075], [-0.08, 0.045], [-0.07, 0.025], [0.06, 0.03], [0.11, -0.02]], 0.014), 5, s * 0.36, y, z);
    }
  } else if (tipo === 'capota' || tipo === 'completa') add(capota(c), 3);
  else return null;
  return mergeGeometries(parts);
}
