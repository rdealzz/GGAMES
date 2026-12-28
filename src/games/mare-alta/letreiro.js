import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FORMAS, curve } from './formas.js';

// Letras de bloco em relevo, que acompanham a curva da grade, da tampa ou da lateral.
// Cada letra é uma lista de traços numa caixa de 0 a 1; `true` no fim fecha o traço.
const Q = 0.24, O = [[Q, 0], [1 - Q, 0], [1, Q], [1, 1 - Q], [1 - Q, 1], [Q, 1], [0, 1 - Q], [0, Q], true];
const L = {
  A: [[[0, 0], [0, 1 - Q], [Q, 1], [1 - Q, 1], [1, 1 - Q], [1, 0]], [[0, 0.38], [1, 0.38]]],
  B: [[[0, 0], [1 - Q, 0], [1, Q * 0.8], [1, 0.38], [0.86, 0.5], [1, 0.62], [1, 1 - Q * 0.8], [1 - Q, 1], [0, 1], true], [[0, 0.5], [0.86, 0.5]]],
  C: [[[1, 0.2], [1 - Q, 0], [Q, 0], [0, Q], [0, 1 - Q], [Q, 1], [1 - Q, 1], [1, 0.8]]],
  D: [[[0, 0], [1 - Q, 0], [1, Q], [1, 1 - Q], [1 - Q, 1], [0, 1], true]],
  E: [[[1, 0], [0, 0], [0, 1], [1, 1]], [[0, 0.5], [0.86, 0.5]]],
  H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]],
  L: [[[0, 1], [0, 0], [1, 0]]],
  O: [O],
  R: [[[0, 0], [0, 1], [1 - Q, 1], [1, 1 - Q], [1, 0.62], [1 - Q, 0.42], [0, 0.42]], [[0.5, 0.42], [1, 0]]],
  T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]],
  U: [[[0, 1], [0, Q], [Q, 0], [1 - Q, 0], [1, Q], [1, 1]]],
};
// Traço com quinas em esquadro
function traco(pts, e) {
  const fecha = pts.at(-1) === true, P = fecha ? pts.slice(0, -1) : pts, n = P.length, lado = (s) => P.map((p, i) => {
    const a = fecha || i ? P[(i + n - 1) % n] : null, b = fecha || i < n - 1 ? P[(i + 1) % n] : null, u = (q, r) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]); return [-(r[1] - q[1]) / l, (r[0] - q[0]) / l]; };
    const m = a && u(a, p), k = b && u(p, b); if (!m || !k) { const o = m || k; return [p[0] + o[0] * e * s, p[1] + o[1] * e * s]; }
    const d = 1 + m[0] * k[0] + m[1] * k[1]; return [p[0] + ((m[0] + k[0]) / d) * e * s, p[1] + ((m[1] + k[1]) / d) * e * s];
  });
  const A = lado(1), B = lado(-1), forma = (l) => l.map(([x, y]) => new THREE.Vector2(x, y));
  if (!fecha) return new THREE.Shape(forma([...A, ...B.reverse()]));
  const s = new THREE.Shape(forma(B)); s.holes.push(new THREE.Path(forma(A))); return s;
}
export function letreiro(id, d) {
  const c = FORMAS[id], F = curve(c.frente, 0.035), R = curve(c.tras, 0.03), W = curve(c.planta, 0.14), S = curve(c.perfil, 0.035), n = d.t.length, passo = d.w / n, lw = passo * 0.72, e = Math.min(lw * 0.13, d.h * 0.105), partes = [];
  for (const s of d.v === 'l' ? [1, -1] : [1]) {
    const g = mergeGeometries([...d.t].flatMap((ch, i) => L[ch].map((t) => { const x0 = (i - (n - 1) / 2) * passo - lw / 2 + e, P = t.map((q) => (q === true ? q : [x0 + q[0] * (lw - 2 * e), d.y - d.h / 2 + e + q[1] * (d.h - 2 * e)])); return new THREE.ExtrudeGeometry(traco(P, e), { depth: d.esp, bevelEnabled: true, bevelSize: e * 0.14, bevelThickness: e * 0.2, bevelSegments: 2, curveSegments: 2 }); }))), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), y = p.getY(i), w = p.getZ(i) + d.a;
      if (d.v === 'f') p.setXYZ(i, u, y, F(y) - c.fc * Math.abs(u) ** c.fp + (c.nariz?.(Math.abs(u), y) ?? 0) + w); else if (d.v === 't') p.setXYZ(i, -u, y, R(y) + c.tc * Math.abs(u) ** c.tp - w);
      else { const z = d.x - s * u; p.setXYZ(i, s * (W(z) - S(y) + (c.lado?.(y, z) ?? 0) + w), y, z); }
    }
    g.deleteAttribute('uv'); g.computeVertexNormals(); partes.push(g);
  }
  return mergeGeometries(partes);
}
