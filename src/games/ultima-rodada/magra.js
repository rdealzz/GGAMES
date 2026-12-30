import * as THREE from 'three';
import { MeshoptSimplifier as S } from 'three/addons/libs/meshopt_simplifier.module.js';

// Malha afinada para placa fraca: usa os mesmos pontos da malha cheia, com um quinto dos triângulos. Só a lista de triângulos é nova.
const feitas = new WeakMap();
/** Esperar antes de usar `magra` pela primeira vez */
export const prontaMagra = S.ready;
/** `erro`: quanto a forma pode sair do lugar, em metros. Malha pequena volta como veio */
export function magra(g, alvo = 0.2, erro = 0.0008) {
  if (feitas.has(g)) return feitas.get(g); const I = g.index, P = g.attributes.position, N = g.attributes.normal; let m = g;
  if (I && N && I.count > 9000) {
    const nor = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { nor[i * 3] = N.getX(i); nor[i * 3 + 1] = N.getY(i); nor[i * 3 + 2] = N.getZ(i); }
    const [idx] = S.simplifyWithAttributes(Uint32Array.from(I.array), P.array, 3, nor, 3, [0.003, 0.003, 0.003], null, Math.floor((I.count * alvo) / 3) * 3, erro, ['ErrorAbsolute']);
    m = new THREE.BufferGeometry(); for (const k in g.attributes) m.setAttribute(k, g.attributes[k]); m.setIndex(new THREE.BufferAttribute(P.count > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1)); m.boundingSphere = g.boundingSphere; m.boundingBox = g.boundingBox;
    g.addEventListener('dispose', () => m.dispose());
  }
  feitas.set(g, m); return m;
}
