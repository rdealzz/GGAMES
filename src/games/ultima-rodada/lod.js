import * as THREE from 'three';
import { SO_SOMBRA, SOMBRA_OSSOS } from '../../shared/shell.js';
import { comRebate } from './rebate.js';
import { tomDaSkin } from './skins.js';

// Detalhe automático: a versão de longe de pessoas, coletes e armas sai da própria malha, sem ninguém modelar nada.
// O espaço é dividido em cubinhos; tudo que cai no mesmo cubinho vira um canto só, e triângulo que
// ficou sem área some. Com o cubinho menor que um pixel na distância em que a versão entra, a troca não se vê.
/** `tipo(i)`: número até 4095; cantos de tipos diferentes não se juntam (pele e pano, por exemplo). `fino(i)`: onde o cubinho é três vezes menor (rosto) */
export function simplifica(g, lado0, tipo = () => 0, fino = null) {
  const A = g.attributes, P = A.position, n = P.count, I = g.index, nT = (I ? I.count : n) / 3, S = A.skinIndex, N = A.normal, casa = new Map(), canto = new Map(), aCasa = new Int32Array(n), aCanto = new Int32Array(n), soma = [], dono = [], rep = [];
  for (let i = 0; i < n; i++) { // casa: só o lugar (e o osso). Canto: lugar, lado para onde olha e tipo
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), f = fino && fino(i) ? 1 : 0, cel = f ? lado0 / 3 : lado0, k = ((f * 1024 + Math.floor(x / cel) + 512) * 1024 + Math.floor(y / cel) + 512) * 1024 + Math.floor(z / cel) + 512; let c = casa.get(k); if (c === undefined) { casa.set(k, (c = dono.length)); dono.push(i); soma.push(0, 0, 0, 0); } const s = c * 4; soma[s] += x; soma[s + 1] += y; soma[s + 2] += z; soma[s + 3]++; aCasa[i] = c;
    const a = N.getX(i), b = N.getY(i), d = N.getZ(i), m = Math.max(Math.abs(a), Math.abs(b), Math.abs(d)), lado = Math.abs(a) === m ? (a > 0 ? 0 : 1) : Math.abs(b) === m ? (b > 0 ? 2 : 3) : d > 0 ? 4 : 5, q = (c * 6 + lado) * 4096 + tipo(i); let r = canto.get(q); if (r === undefined) { canto.set(q, (r = rep.length)); rep.push(i); } aCanto[i] = r;
  }
  const idx = [], visto = new Set(), V = rep.length; for (let t = 0; t < nT; t++) {
    const i = I ? I.getX(t * 3) : t * 3, j = I ? I.getX(t * 3 + 1) : t * 3 + 1, k = I ? I.getX(t * 3 + 2) : t * 3 + 2; if (aCasa[i] === aCasa[j] || aCasa[j] === aCasa[k] || aCasa[i] === aCasa[k]) continue;
    const a = aCanto[i], b = aCanto[j], c = aCanto[k], h = a < b && a < c ? (a * V + b) * V + c : b < c ? (b * V + c) * V + a : (c * V + a) * V + b; if (visto.has(h)) continue; visto.add(h); idx.push(a, b, c);
  }
  const o = new THREE.BufferGeometry(); for (const [nome, a] of Object.entries(A)) { const w = a.itemSize, v = new a.array.constructor(V * w); for (let r = 0; r < V; r++) { const de = nome === 'skinIndex' || nome === 'skinWeight' ? dono[aCasa[rep[r]]] : rep[r]; for (let q = 0; q < w; q++) v[r * w + q] = a.array[de * w + q]; } const b = new THREE.BufferAttribute(v, w, a.normalized); if (a.isFloat16BufferAttribute) b.isFloat16BufferAttribute = true; o.setAttribute(nome, b); }
  const p = new Float32Array(V * 3); for (let r = 0; r < V; r++) { const s = aCasa[rep[r]] * 4; for (let q = 0; q < 3; q++) p[r * 3 + q] = soma[s + q] / soma[s + 3]; } o.setAttribute('position', new THREE.BufferAttribute(p, 3)); // o mesmo lugar para todos os cantos da casa: não abre fresta
  o.setIndex(new THREE.BufferAttribute(V > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1)); return o;
}
/** Uma malha com ossos presa no mesmo esqueleto de `de` */
export function presa(de, g, material, esfera) { const m = new THREE.SkinnedMesh(g, material); m.bind(de.skel, new THREE.Matrix4()); if (!m.material.alphaToCoverage) m.customDepthMaterial = SOMBRA_OSSOS; m.boundingSphere = esfera; m.castShadow = m.receiveShadow = true; m.visible = false; de.root.add(m); return m; }

// ── Armas de quem está longe: as dez malhas viram uma, e outra só para a sombra ──
const MAT = new Map(), prontas = new Map(), COR = new THREE.Color(), V = new THREE.Vector3();
// Cor negativa na malha quer dizer "parte pintada": entra a cor média da pintura de cada um
function tinta(skin) {
  let m = MAT.get(skin); if (m) return m; m = comRebate(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 })); const antes = m.onBeforeCompile, chave = m.customProgramCacheKey, cor = { value: skin ? tomDaSkin(skin) : new THREE.Color(0.2, 0.2, 0.2) };
  m.onBeforeCompile = function (s, r) { antes.call(this, s, r); s.uniforms.tinta = cor; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 tinta;').replace('#include <color_fragment>', 'diffuseColor.rgb*=vColor.r<0.?tinta:vColor.rgb;'); };
  m.customProgramCacheKey = function () { return 'armaLonge' + chave.call(this); }; MAT.set(skin, m); return m;
}
/** `chave`: nome da arma; cada uma é feita uma vez só */
export function armaLonge(chave, grupo, skin) {
  let g = prontas.get(chave); if (!g) {
    const p = [], n = [], c = [], sp = [], inv = new THREE.Matrix4(); grupo.updateMatrixWorld(true); inv.copy(grupo.matrixWorld).invert();
    grupo.traverse((o) => {
      if (!o.isMesh || o.material.transparent) return; const G = o.geometry, P = G.attributes.position, N = G.attributes.normal, K = o.material.vertexColors && G.attributes.color, I = G.index, M = inv.clone().multiply(o.matrixWorld), R = new THREE.Matrix3().getNormalMatrix(M);
      for (let t = 0, f = I ? I.count : P.count; t < f; t++) { const i = I ? I.getX(t) : t; V.fromBufferAttribute(P, i).applyMatrix4(M); p.push(V.x, V.y, V.z); if (o.castShadow) sp.push(V.x, V.y, V.z); V.fromBufferAttribute(N, i).applyMatrix3(R).normalize(); n.push(V.x, V.y, V.z); const pintada = o.material.userData.pintada; pintada ? COR.setRGB(-1, -1, -1) : COR.copy(o.material.color); if (K && !pintada) { COR.r *= K.getX(i); COR.g *= K.getY(i); COR.b *= K.getZ(i); } c.push(COR.r, COR.g, COR.b); }
    });
    const faz = (P, N, C) => { const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); o.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); if (C) o.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); return o; };
    const deg = (v) => (v < 0 ? 6 : Math.min(5, Math.floor(Math.sqrt(v) * 7))), tom = (i) => deg(c[i * 3]) * 49 + deg(c[i * 3 + 1]) * 7 + deg(c[i * 3 + 2]), longe = simplifica(faz(p, n, c), 0.016, tom), sombra = simplifica(faz(sp, new Array(sp.length).fill(0)), 0.006); sombra.deleteAttribute('normal'); longe.computeBoundingSphere(); sombra.computeBoundingSphere(); prontas.set(chave, (g = { longe, sombra }));
  }
  const longe = new THREE.Mesh(g.longe, tinta(skin)), sombra = new THREE.Mesh(g.sombra, SO_SOMBRA); longe.castShadow = longe.receiveShadow = sombra.castShadow = true; longe.visible = false; return { longe, sombra };
}
export function soltaLonge() { for (const g of prontas.values()) { g.longe.dispose(); g.sombra.dispose(); } prontas.clear(); for (const m of MAT.values()) m.dispose(); MAT.clear(); }

/** Quem está atrás de uma parede, mas com a sombra à vista, entra só no mapa de sombra. `corpo.soSombra` liga e desliga */
export function soNaSombra(corpo, raiz) { const testa = function (f) { return corpo.soSombra && !SO_SOMBRA.visible ? false : THREE.Mesh.prototype.intersectsFrustum.call(this, f); }; raiz.traverse((o) => { if (o.isMesh) o.intersectsFrustum = testa; }); }
