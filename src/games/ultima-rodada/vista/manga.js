import * as THREE from 'three';
import { canvasTexture } from '../../../shared/textures.js';
import { COTOVELO } from '../ossosMao.js';
import { PONTA, UMERO } from '../maos.js';

// A manga arregaçada: começa no antebraço, cobre o cotovelo e sobe até o ombro. Sem ela o braço acabava num corte no ar
// quando a arma vinha para perto. A malha nasce esticada ao longo de Z e dobra com dois ossos: antebraço e braço.
const C = COTOVELO[2], N = 40, liso = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function manga(pele) {
  const P = pele.pos, corte = (z) => { // contorno do braço nesta altura: centro e raio em cada direção
    let cx = 0, cy = 0, n = 0; const r = new Float32Array(N); for (let i = 0; i < pele.n; i++) if (Math.abs(P[i * 3 + 2] - z) < 0.012) { cx += P[i * 3]; cy += P[i * 3 + 1]; n++; } cx /= n; cy /= n;
    for (let i = 0; i < pele.n; i++) if (Math.abs(P[i * 3 + 2] - z) < 0.012) { const x = P[i * 3] - cx, y = P[i * 3 + 1] - cy, d = Math.hypot(x, y), a = Math.round((Math.atan2(y, x) / (Math.PI * 2) + 1) * N); for (let k = -3; k <= 3; k++) { const q = (a + k + N) % N; r[q] = Math.max(r[q], d * Math.cos((k / N) * 6.283)); } }
    for (let k = 0; k < 2; k++) { const o = r.slice(); for (let i = 0; i < N; i++) r[i] = o[(i + N - 1) % N] * 0.25 + o[i] * 0.5 + o[(i + 1) % N] * 0.25; } return { cx, cy, r };
  }, A = corte(0.195), B = corte(0.235);
  // Barra enrolada duas vezes, e depois pano solto
  const aneis = [[0.1965, -0.002], [0.1915, 0.0012], [0.1895, 0.0042], [0.1905, 0.0072], [0.195, 0.0092], [0.204, 0.0098], [0.2125, 0.0092], [0.2165, 0.0074], [0.2185, 0.0085], [0.224, 0.0092], [0.2325, 0.0084], [0.2365, 0.0062], [0.24, 0.0052]]; for (let z = 0.2475; z < 0.66; z += 0.0078) aneis.push([z, 0.0052]);
  const pos = [], uv = [], si = [], sw = [], idx = [];
  aneis.forEach(([z, fora]) => {
    const u = liso(0.195, 0.235, z), v = liso(0.235, 0.31, z), solto = liso(0.236, 0.262, z), dobra = Math.exp(-(((z - C) / 0.05) ** 2)), w = liso(C - 0.05, C + 0.05, z), braco = 0.053 + 0.012 * liso(0.36, 0.62, z);
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, r0 = A.r[i % N] * (1 - u) + B.r[i % N] * u, ruga = Math.sin(z * 235 + 1.9 * Math.sin(a + 0.6) + 1.2 * Math.sin(2 * a + 2)) * (0.0011 + 0.0026 * dobra) + Math.sin(z * 96 - 2.4 * Math.sin(a - 1) + a) * 0.0022, r = (r0 * (1 - v) + braco * v) + fora + ruga * solto, cx = (A.cx * (1 - u) + B.cx * u) * (1 - v), cy = (A.cy * (1 - u) + B.cy * u) * (1 - v);
      pos.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z); uv.push((i / N) * 6, z * 18); si.push(PONTA, UMERO, 0, 0); sw.push(1 - w, w, 0, 0);
    }
  });
  const M = N + 1; for (let k = 0; k < aneis.length - 1; k++) for (let i = 0; i < N; i++) { const a = k * M + i, b = a + 1, c = a + M, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; for (let k = 0; k < aneis.length; k++) { const a = k * M, b = a + N, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; for (const i of [a, b]) n.setXYZ(i, x / l, y / l, z / l); } // a emenda some
  return g;
}
/** Tecido de farda: trama fina e desbotado leve */
export function materialManga() {
  const pinta = (x, relevo) => {
    x.fillStyle = relevo ? '#808080' : '#474b40'; x.fillRect(0, 0, 256, 256);
    if (!relevo) for (let i = 0; i < 90; i++) { const a = Math.random() * 256, b = Math.random() * 256, r = 14 + Math.random() * 34, g = x.createRadialGradient(a, b, 0, a, b, r), k = Math.random() < 0.5 ? '30,32,26' : '104,106,90'; g.addColorStop(0, `rgba(${k},.16)`); g.addColorStop(1, `rgba(${k},0)`); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); }
    for (let i = 0; i < 256; i += 4) for (let j = 0; j < 256; j += 4) { const q = ((i + j) >> 2) % 3; x.fillStyle = q ? (relevo ? 'rgba(255,255,255,.34)' : 'rgba(255,255,240,.045)') : relevo ? 'rgba(0,0,0,.5)' : 'rgba(0,0,0,.16)'; x.fillRect(i, j, 3, 3); }
  }, cor = canvasTexture(256, 256, (x) => pinta(x, false)), rel = canvasTexture(256, 256, (x) => pinta(x, true)); for (const t of [cor, rel]) t.anisotropy = 8; rel.colorSpace = THREE.NoColorSpace;
  return new THREE.MeshStandardMaterial({ map: cor, bumpMap: rel, bumpScale: 1.1, roughness: 0.93, metalness: 0 });
}
