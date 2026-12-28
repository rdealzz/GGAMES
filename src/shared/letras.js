import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import fonte from '../assets/letras.json';

// Letras em 3D, extrudadas dos contornos da fonte do jogo (tools/letras.py)
const K = 1 / fonte.alto, formas = {}, feitas = new Map();
function forma(ch) {
  if (formas[ch]) return formas[ch];
  const g = fonte.g[ch] || fonte.g['-'], p = new THREE.ShapePath(), n = (s) => s.slice(1).split(' ').map((v) => +v * K);
  for (const c of g[1].match(/[MLQC][^MLQC]*/g) || []) { const a = n(c.trim()); if (c[0] === 'M') p.moveTo(...a); else if (c[0] === 'L') p.lineTo(...a); else if (c[0] === 'Q') p.quadraticCurveTo(...a); else p.bezierCurveTo(...a); }
  return (formas[ch] = { larg: g[0] * K, f: p.subPaths.length ? p.toShapes(false) : [] });
}
export const largura = (t, tam = 1, esp = 0) => [...t].reduce((s, c) => s + forma(c).larg + esp, 0) * tam;

/** Geometria do texto. `tam` é a altura da maiúscula; a base fica em y = 0. Grupo 0 = frente, grupo 1 = lado */
export function letras(t, { tam = 0.2, prof = 0.03, chanfro = 0.004, alinha = 'e', esp = 0, curva = 5, linha = 1.28 } = {}) {
  const key = [t, tam, prof, chanfro, alinha, esp, curva].join('|'); if (feitas.has(key)) return feitas.get(key);
  const partes = [];
  t.split('\n').forEach((l, j) => {
    let x = -largura(l, 1, esp) * (alinha === 'c' ? 0.5 : alinha === 'd' ? 1 : 0);
    for (const ch of l) {
      const q = forma(ch);
      if (q.f.length) {
        const e = chanfro / tam, g = new THREE.ExtrudeGeometry(q.f, { depth: Math.max(0.001, prof / tam - e), curveSegments: curva, bevelEnabled: e > 0, bevelThickness: e, bevelSize: e * 0.8, bevelOffset: -e * 0.8, bevelSegments: 2 });
        g.translate(x, -j * linha, 0); partes.push(g);
      }
      x += q.larg + esp;
    }
  });
  if (!partes.length) return new THREE.BufferGeometry();
  // junta mantendo frente e lado separados
  const lado = (k) => mergeGeometries(partes.flatMap((g) => g.groups.filter((q) => q.materialIndex === k).map((r) => { const n = new THREE.BufferGeometry(); for (const a of ['position', 'normal']) n.setAttribute(a, new THREE.BufferAttribute(g.attributes[a].array.slice(r.start * 3, (r.start + r.count) * 3), 3)); return n; })));
  const out = mergeGeometries([lado(0), lado(1)], true); out.scale(tam, tam, tam); out.computeBoundingBox(); for (const g of partes) g.dispose();
  feitas.set(key, out); return out;
}
