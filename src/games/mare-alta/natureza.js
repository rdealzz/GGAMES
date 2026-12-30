import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, recorte, reliefTexture, speckle } from '../../rendering/textures.js';
import { clamp, fbm, noise, rng } from '../../core/util.js';
import { LUZ_FOLHA } from './obra.js';
import { HALF, costa, inland, orlaZ, pedraEm } from './mapa.js';
import { Retrato } from './retrato.js';

// Folhas desenhadas em canvas com fundo transparente
function folhaCoco() {
  return recorte(512, 1024, (g) => {
    const w = 256, h = 512; g.scale(2, 2); g.clearRect(0, 0, w, h); const r = rng(9);
    for (let i = 0; i < 92; i++) for (const s of [-1, 1]) { const t = i / 92, y = h - 6 - t * (h - 30), L = w * 0.49 * Math.sin(Math.min(1, t * 1.25 + 0.22) * Math.PI * 0.62) * (1 - t ** 5) * (0.88 + r() * 0.12), c = 58 + r() * 50; g.strokeStyle = `rgb(${c * 0.72 | 0},${c * 1.12 | 0},${c * 0.36 | 0})`; g.lineWidth = 3.6 + r() * 1.6; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * L * 0.55, y - 14 - r() * 6, w / 2 + s * L, y + 4 + r() * 16 - 20 * t); g.stroke(); }
    g.strokeStyle = '#a59a55'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 22); g.stroke();
  });
}
// Ramo: galhinhos que saem do meio e se dividem, com folhas aos pares. Sobra vão entre eles, por onde a luz passa
function ramoFolhas(tom) {
  return recorte(512, 512, (g, w) => {
    g.clearRect(0, 0, w, w); const r = rng(tom + 3), folhas = [];
    const galho = (x, y, a, d, n) => {
      const p = [[x, y]]; let q = a; for (let k = 1; k <= 8; k++) { q += (r() - 0.5) * 0.28; x += (Math.cos(q) * d) / 8; y += (Math.sin(q) * d) / 8; p.push([x, y, q]); if (n && (k === 3 || k === 5)) galho(x, y, q + (k === 3 ? 0.75 : -0.8) * (r() < 0.5 ? 1 : -1), d * (0.5 + r() * 0.18), 0); }
      g.strokeStyle = '#4a3b26'; g.lineWidth = n ? 3.4 : 2; g.beginPath(); p.forEach(([a, b], k) => g[k ? 'lineTo' : 'moveTo'](a, b)); g.stroke();
      for (let k = 1; k <= 8; k++) for (const s of [-1, 1]) if (k > 1 || !n) folhas.push([p[k][0], p[k][1], p[k][2] + s * (0.75 + r() * 0.5), 9 + r() * 8]); folhas.push([x, y, q, 13 + r() * 6]);
    };
    for (let i = 0; i < 11; i++) galho(w / 2 + (r() - 0.5) * 40, w / 2 + (r() - 0.5) * 40, i * 0.571 + r() * 0.35, w * (0.3 + r() * 0.13), 1);
    folhas.sort(() => r() - 0.5).forEach(([x, y, a, L], i) => { // folha com nervura e metade mais clara; as de cima, mais iluminadas
      const k = 0.44 + 0.46 * (i / folhas.length) + r() * 0.24, cor = (m) => `rgb(${Math.min(255, (92 + tom * 14 + r() * 18) * k * m) | 0},${Math.min(255, (126 + tom * 8) * k * m) | 0},${Math.min(255, (44 + tom * 2) * k * m) | 0})`;
      g.save(); g.translate(x + Math.cos(a) * L, y + Math.sin(a) * L); g.rotate(a); g.fillStyle = cor(1); g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L * 0.1, -L * 0.72, L, 0); g.quadraticCurveTo(-L * 0.1, L * 0.72, -L, 0); g.fill();
      g.fillStyle = cor(1.2); g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L * 0.1, -L * 0.72, L, 0); g.fill(); g.strokeStyle = cor(1.4); g.lineWidth = 1; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L * 0.8, 0); g.stroke(); g.restore();
    });
  });
}
// Casca de árvore (rachaduras em pé) e de coqueiro (anéis deitados)
function casca(aneis) {
  const risca = (g, w, h, r, claro, escuro) => {
    if (aneis) for (let y = 0; y < h; y += 30 + r() * 14) { g.strokeStyle = escuro; g.lineWidth = 5 + r() * 5; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + r() * 14 - 7, w * 0.7, y + r() * 14 - 7, w, y); g.stroke(); g.strokeStyle = claro; g.lineWidth = 3; g.beginPath(); g.moveTo(0, y + 7); g.lineTo(w, y + 7); g.stroke(); }
    for (let i = 0; i < (aneis ? 90 : 190); i++) { let x = r() * w, y = r() * h; g.strokeStyle = r() < 0.62 ? escuro : claro; g.lineWidth = 1 + r() * (aneis ? 2 : 6); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) g.lineTo((x += r() * 12 - 6), (y += (aneis ? 6 : 26) * r() + 5)); g.stroke(); }
  };
  return {
    map: canvasTexture(256, 512, (g, w, h) => { const r = rng(6); g.fillStyle = aneis ? '#a89c86' : '#8c8171'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, s = 20 + r() * 60, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, r() < 0.35 ? 'rgba(96,112,72,.35)' : 'rgba(52,44,36,.35)'); q.addColorStop(1, 'rgba(60,52,42,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); } risca(g, w, h, rng(8), 'rgba(196,184,164,.4)', 'rgba(38,30,24,.55)'); speckle(g, w, h, 5000, 0.2, 3, 2); }),
    normalMap: reliefTexture(256, 512, (g, w, h) => { risca(g, w, h, rng(8), 'rgba(235,235,235,.6)', 'rgba(20,20,20,.75)'); speckle(g, w, h, 5000, 0.25, 3, 2); }, 2.6),
  };
}
const vento = { value: 0 };
function folhagem(map, forca, ramo = true) {
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true, vertexColors: ramo, roughness: 0.78, metalness: 0, envMapIntensity: 0.55 });
  m.userData.tinge = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.vento = vento;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float vento;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n vec3 io=instanceMatrix[3].xyz;\n#else\n vec3 io=vec3(0.);\n#endif\n float vw=sin(vento*1.3+io.x*.12+io.z*.09+position.y*.5)*.6+sin(vento*2.7+position.x*1.7+io.z)*.4;transformed.xz+=vw*vec2(.8,.5)*${forca.toFixed(3)}*max(0.,position.y-1.5);`);
    // De longe a textura encolhe e a copa ficaria rala: o recorte engorda junto. Ramo visto de lado viraria um risco: some aos poucos
    s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `{vec2 tx=vMapUv*vec2(textureSize(map,0)),ax=dFdx(tx),ay=dFdy(tx);diffuseColor.a*=1.+max(0.,.5*log2(max(dot(ax,ax),dot(ay,ay))))*.26;
        ${ramo ? 'vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));diffuseColor.a*=smoothstep(.05,.30,abs(dot(fn,normalize(vViewPosition))));' : ''}}
        #include <alphatest_fragment>`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);')
      // Luz atravessa a folha: contra o sol a copa acende em vez de virar mancha preta
      .replace('#include <lights_physical_pars_fragment>', LUZ_FOLHA).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90=.3;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse+=diffuseColor.rgb*.13*nU[2].x;');
  };
  return m;
}

// Espalha cópias por pedaços do mapa, com versão de perto e de longe
class Bosque {
  constructor(scene, celula = 150) { Object.assign(this, { scene, celula, grupos: [], alcance: 1, matas: [] }); }
  add(lista, partes, { perto = 130, longe = 900, sombra = true } = {}) { // partes: [{geo, mat, longe?}]
    const g = new Map();
    for (const p of lista) { const k = Math.floor(p.x / this.celula) * 1000 + Math.floor(p.z / this.celula); if (!g.has(k)) g.set(k, []); g.get(k).push(p); }
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (const l of g.values()) {
      const cx = l.reduce((s, p) => s + p.x, 0) / l.length, cz = l.reduce((s, p) => s + p.z, 0) / l.length, y = l.reduce((s, p) => s + p.y, 0) / l.length;
      const faz = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx || 0, p.ry || 0, 0, 'YXZ'); Array.isArray(p.s) ? o.scale.set(...p.s) : o.scale.setScalar(p.s || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (p.c && mat.userData.tinge) m.setColorAt(i, c.set(p.c)); }); m.castShadow = sombra; m.receiveShadow = true; m.computeBoundingSphere(); m.matrixAutoUpdate = false; this.scene.add(m); return m; };
      const de = partes.filter((p) => p.geo).map((p) => faz(p.geo, p.mat)), lo = partes.filter((p) => p.longe).map((p) => faz(p.longe, p.mat));
      this.grupos.push({ cx, cz, y, de, lo, perto, longe });
    }
  }
  /** Árvores: de perto, a de verdade, em oito fatias em volta de quem joga; de longe, a foto dela (ver retrato.js) */
  addMata(lista, partes, { perto = 75, longe = 1500, cabem = 170 } = {}) {
    const n = lista.length, foto = new Retrato(partes), M = new Float32Array(n * 16), C = new Float32Array(n * 3), o = new THREE.Object3D(), c = new THREE.Color(), casas = new Map(), g = new Map();
    lista.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx || 0, p.ry || 0, 0, 'YXZ'); o.scale.setScalar(p.s || 1); o.updateMatrix(); o.matrix.toArray(M, i * 16); c.set(p.c || '#fff').toArray(C, i * 3);
      for (const [m, l] of [[casas, 40], [g, this.celula]]) { const k = Math.floor(p.x / l) * 1000 + Math.floor(p.z / l); if (!m.has(k)) m.set(k, []); m.get(k).push(i); }
    });
    for (const l of g.values()) {
      const m = new THREE.InstancedMesh(foto.geo, foto.mat, l.length); m.customDepthMaterial = foto.sombra; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(l.length * 3), 3); let cx = 0, cz = 0;
      l.forEach((i, k) => { m.instanceMatrix.array.set(M.subarray(i * 16, i * 16 + 16), k * 16); m.instanceColor.array.set(C.subarray(i * 3, i * 3 + 3), k * 3); cx += lista[i].x / l.length; cz += lista[i].z / l.length; });
      m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); m.matrixAutoUpdate = false; this.scene.add(m); this.grupos.push({ cx, cz, y: 0, de: [], lo: [m], perto: 0, longe });
    }
    const fatias = Array.from({ length: 8 }, () => partes.map(({ geo, mat }) => { const m = new THREE.InstancedMesh(geo, mat, cabem); if (mat.userData.tinge) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cabem * 3), 3); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.count = 0; m.visible = false; m.boundingSphere = new THREE.Sphere(); this.scene.add(m); return m; }));
    this.matas.push({ lista, M, C, casas, fatias, foto, perto, cabem });
  }
  fotografa(r) { for (const m of this.matas) m.foto.fotografa(r); }
  soltar() { for (const m of this.matas) m.foto.soltar(); }
  cerca(p) { // quais árvores são de verdade agora
    for (const t of this.matas) {
      const D = t.perto * this.alcance, f = t.fatias.map(() => []); t.foto.u.rF.value.copy(p); t.foto.u.rM.value.w = D;
      for (let a = Math.floor((p.x - D) / 40); a <= Math.floor((p.x + D) / 40); a++) for (let b = Math.floor((p.z - D) / 40); b <= Math.floor((p.z + D) / 40); b++) for (const i of t.casas.get(a * 1000 + b) || []) {
        const dx = t.M[i * 16 + 12] - p.x, dz = t.M[i * 16 + 14] - p.z; if (dx * dx + dz * dz >= D * D) continue; let k = Math.floor((Math.atan2(dx, dz) / (Math.PI * 2) + 1) * 8) % 8; for (let q = 0; q < 8 && f[k].length >= t.cabem; q++) k = (k + 1) % 8; if (f[k].length < t.cabem) f[k].push(i);
      }
      f.forEach((l, k) => { for (const m of t.fatias[k]) {
        m.visible = l.length > 0; m.count = l.length; if (!l.length) continue; l.forEach((i, q) => { m.instanceMatrix.array.set(t.M.subarray(i * 16, i * 16 + 16), q * 16); m.instanceColor?.array.set(t.C.subarray(i * 3, i * 3 + 3), q * 3); });
        for (const [A, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) if (A) { A.clearUpdateRanges(); A.addUpdateRange(0, l.length * w); A.needsUpdate = true; } m.computeBoundingSphere();
      } });
    }
  }
  update(p) { this.cerca(p); for (const g of this.grupos) { const d = Math.hypot(g.cx - p.x, g.cz - p.z), v = d < g.longe * this.alcance, n = v && (d < g.perto * this.alcance || !g.lo.length); for (const m of g.de) m.visible = n; for (const m of g.lo) { m.visible = v && !n; m.castShadow = d < 560; } } }
}

// Onde a mata é fechada (0 a 1). O chão escurece junto com as árvores
export const matagal = (x, z) => { const s = inland(x, z), ax = Math.abs(x); if (s < 100 || (ax < 578 && z > -30)) return 0; const v = fbm(x / 95 + 7, z / 95, 3), l = z < -90 ? 0.36 : ax > 560 ? 0.44 : 0.52; return clamp((v - l) / 0.09, 0, 1) * clamp((s - 100) / 30, 0, 1); };

export function plantar(world) {
  const R = rng(41), bosque = new Bosque(world.fixo), std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }), pick = (a) => a[Math.floor(R() * a.length)];
  const livre = (x, z, r) => { if (world.clareiras.some((c) => x > c[0] && x < c[1] && z > c[2] && z < c[3]) || world.piso(x, z) !== null) return false; for (const o of world.near(x, z)) { if (o.r ? Math.hypot(o.x - x, o.z - z) < o.r + r : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hw + r && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hd + r) return false; } return true; };

  const estica = (g, a, b) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * a, u.getY(i) * b); return g; };
  // ── Coqueiros ──
  const cocos = [], coco = (x, z, forcar) => { if (world.naTrilha(x, z)) return; if (!forcar && (world.roadDist(x, z) < 1.6 || !livre(x, z, 1.6))) return; cocos.push({ x, y: world.ground(x, z) - 0.15, z, ry: R() * 6.28, rx: (R() - 0.4) * 0.13, s: 0.82 + R() * 0.5, c: pick(['#ffffff', '#f3ffe0', '#e6f2c8', '#fff3cf']) }); world.addSolid(x, z, 0.32); };
  for (let x = -930; x < 930; x += 11 + R() * 5) if (R() < 0.88) coco(x, costa(x) - 59 + R() * 3); // fila entre a areia e o calçadão
  for (let x = -930; x < 930; x += 17) if (R() < 0.35) coco(x, costa(x) - 47 + R() * 7);
  for (let i = 0; i < 260; i++) { const x = (R() - 0.5) * 2300, s = 90 + R() * 160; if (Math.abs(x) > 585) coco(x, costa(x) - s); }
  world.canteiros.forEach(([x, z, t]) => t === 'coco' && coco(x, z, true));
  const curva = (t) => [Math.sin(t * 1.35) * 1.5, t * 8.4];
  const tronco = (lados, seg) => { const g = new THREE.CylinderGeometry(0.115, 0.2, 1, lados, seg, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, [bx, by] = curva(t), k = (1 + 0.75 * Math.exp(-t * 16)) * (1 + 0.05 * Math.sin(t * 95)); p.setXYZ(i, p.getX(i) * k + bx, by, p.getZ(i) * k); } g.computeVertexNormals(); estica(g, 1, 4); return g; };
  const folha = (L, W, sg, queda, sobe) => { const pos = [], uv = [], nor = [], idx = []; for (let i = 0; i <= sg; i++) { const t = i / sg, y = sobe * t - queda * t * t, z = L * (t - 0.16 * t * t), ww = W; for (const s of [-1, 0, 1]) { pos.push(s * ww, y + (s ? -0.1 - 0.32 * t : 0.05), z); uv.push(s * 0.5 + 0.5, t); const n = new THREE.Vector3(s * 0.45, 1, -0.25 + t).normalize(); nor.push(n.x, n.y, n.z); } if (i) for (const k of [0, 1]) { const a = (i - 1) * 3 + k; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; };
  const copa = (n, sg) => { const l = [], [tx, ty] = curva(1), r = rng(4); for (let i = 0; i < n; i++) { const a = i / n; l.push(folha(3.3 + r() * 0.8, 0.52, sg, 0.8 + a * 3.1, 1.9 - a * 1.75).rotateY(i * 2.399).translate(tx, ty, 0)); } return mergeGeometries(l); };
  const cachos = []; for (let i = 0; i < 7; i++) { const [tx, ty] = curva(1); cachos.push(new THREE.SphereGeometry(0.15, 8, 6).scale(1, 1.2, 1).translate(tx + Math.cos(i * 0.9) * 0.27, ty - 0.24 - (i % 2) * 0.12, Math.sin(i * 0.9) * 0.27)); }
  const cCo = casca(true), mTr = std(cCo), mFo = folhagem(folhaCoco(), 0.018, false), mCo = std({ color: 0x7d8a34, roughness: 0.5 });
  bosque.addMata(cocos, [{ geo: tronco(9, 26), mat: mTr }, { geo: copa(24, 7), mat: mFo }, { geo: mergeGeometries(cachos), mat: mCo }], { perto: 90, longe: 1300, cabem: 60 });

  // ── Mata: tronco com copa feita de ramos ──
  const mata = [], arvore = (x, z, k, forcar) => { if (!forcar && (world.roadDist(x, z) < 4 || !livre(x, z, 1.4) || pedraEm(x, z) > 0.2)) return; mata.push({ x, y: world.ground(x, z) - 0.25, z, ry: R() * 6.28, s: k, c: pick(['#ffffff', '#d5e6bd', '#b7cf9d', '#f3e2a4', '#a3bf96', '#8fae8a']) }); world.addSolid(x, z, 0.35); };
  for (let i = 0; i < 26000 && mata.length < 8600; i++) { const x = (R() - 0.5) * (HALF * 2 - 30), z = -HALF + 15 + R() * 1800; if (R() > matagal(x, z) && R() > 0.012) continue; arvore(x, z, 0.8 + R() * 1.05); }
  world.canteiros.forEach(([x, z, t]) => t === 'arvore' && arvore(x, z, 0.62 + R() * 0.2, true));
  // Copa em lóbulos irregulares: cada um é um punhado de ramos virados para fora. Ramo de baixo e de dentro recebe menos luz
  const galhos = (n, tam, raio, seed, lob = 7) => {
    const l = [], r = rng(seed), L = Array.from({ length: lob }, (_, i) => { const a = i * 2.4 + r(), t = lob > 1 ? i / (lob - 1) : 0, d = raio * (0.18 + 0.72 * Math.sqrt(1 - Math.abs(t * 1.5 - 0.5) / 1.02)) * (i ? 1 : 0.5); return [Math.cos(a) * d, (t - 0.34) * raio * 1.05 + (r() - 0.5) * raio * 0.25, Math.sin(a) * d, raio * (0.4 + r() * 0.24)]; });
    for (let i = 0; i < n; i++) {
      const [lx, ly, lz, lr] = L[i % lob], a = r() * 6.28, b = Math.acos(1 - 1.8 * r()), k = 0.7 + 0.4 * r(), nx = Math.sin(b) * Math.cos(a), ny = Math.cos(b), nz = Math.sin(b) * Math.sin(a), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(nx, ny + 0.35, nz).normalize());
      const g = new THREE.PlaneGeometry(tam * k, tam * k).rotateZ(r() * 6.28).rotateX((r() - 0.5) * 1.1).applyQuaternion(q).translate(lx + nx * lr * k, ly + ny * lr * 0.8 * k, lz + nz * lr * k), p = g.attributes.position, no = g.attributes.normal, co = new Float32Array(12);
      for (let v = 0; v < 4; v++) { // a curva da luz mistura a do lóbulo com a da copa inteira
        const X = p.getX(v), Y = p.getY(v), Z = p.getZ(v), w = new THREE.Vector3((X - lx) * 1.1 + nx + (X * 0.9) / raio, (Y - ly) + 0.4 + ny + (Y * 0.9) / raio, (Z - lz) * 1.1 + nz + (Z * 0.9) / raio).normalize(); no.setXYZ(v, w.x, w.y, w.z);
        const fora = clamp(Math.hypot(X, Y * 1.1, Z) / (raio * 1.25), 0, 1), luz = 0.34 + 0.42 * fora + 0.3 * clamp(Y / raio + 0.45, 0, 1); co.fill(luz, v * 3, v * 3 + 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(co, 3)); l.push(g.translate(0, 4.7, 0));
    }
    return mergeGeometries(l);
  };
  // Tronco com raiz alargada e um pouco torto; os galhos sobem até os lóbulos
  const tr = (lados, seg) => {
    const g = [new THREE.CylinderGeometry(0.1, 0.2, 4.6, lados, seg, true).translate(0, 2.3, 0)], p = g[0].attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + 0.9 * Math.exp(-y * 2.6), a = Math.atan2(p.getZ(i), p.getX(i)); p.setXYZ(i, p.getX(i) * k * (1 + 0.1 * Math.sin(a * 3)) + Math.sin(y * 0.9) * 0.09, y, p.getZ(i) * k * (1 + 0.1 * Math.cos(a * 2)) + Math.cos(y * 0.7) * 0.07 - 0.07); }
    if (lados > 5) for (const [a, h, c, t] of [[0.4, 2.7, 2.2, 0.72], [2.5, 3.1, 2, 0.62], [4.6, 2.4, 2.3, 0.85], [1.5, 3.5, 1.7, 0.5], [3.6, 3.6, 1.6, 0.55]]) g.push(estica(new THREE.CylinderGeometry(0.03, 0.085, c, 5, 1, true), 0.5, 0.5).translate(0, c / 2, 0).rotateZ(t).rotateY(a).translate(0, h, 0)); g[0].computeVertexNormals(); return mergeGeometries(g);
  };
  const mM = std(casca(false));
  bosque.addMata(mata, [{ geo: tr(8, 6), mat: mM }, { geo: galhos(230, 1.42, 2.35, 8, 11), mat: folhagem(ramoFolhas(0), 0.012) }], { perto: 75, longe: 1500 });

  // ── Moitas, capim e flores na beira das estradas ──
  const moitas = []; for (let i = 0; i < 5200; i++) { const x = (R() - 0.5) * 2480, z = -1200 + R() * 1900, d = world.roadDist(x, z); if (d < 1.2 || d > 26 || inland(x, z) < 74 || world.quadraEm(x, z) || world.calcadao(x, z) || !livre(x, z, 0.4) || (Math.abs(x) < 570 && z > 60)) continue; const s = 0.35 + R() * 0.75; moitas.push({ x, y: world.height(x, z) - 0.1, z, ry: R() * 6, s: [s * 1.2, s, s * 1.2], c: pick(['#ffffff', '#e8f0b0', '#d5e0a0', '#ffe9a8']) }); }
  world.canteiros.forEach(([x, z, t]) => t === 'moita' && moitas.push({ x, y: world.ground(x, z) - 0.05, z, ry: R() * 6, s: 0.5 + R() * 0.25, c: '#eaf4c8' }));
  bosque.add(moitas, [{ geo: galhos(30, 0.85, 0.6, 3, 4).translate(0, -4.25, 0), longe: galhos(8, 1.3, 0.5, 3, 2).translate(0, -4.25, 0), mat: folhagem(ramoFolhas(2), 0) }], { perto: 90, longe: 420, sombra: false });

  // ── Pedras ──
  const pedras = []; for (let i = 0; i < 900 && pedras.length < 260; i++) { const x = (R() - 0.5) * 2500, z = -1100 + R() * 1900, s = inland(x, z), p = pedraEm(x, z); if (world.roadDist(x, z) < 3 || !livre(x, z, 2)) continue; if (!(s > -7 && s < 9 && Math.abs(x) > 930) && !(p > 0 && p < 0.45) && !(z < -120 && R() < 0.3)) continue; const k = 0.5 + R() ** 2 * 3; pedras.push({ x, y: world.height(x, z) + k * 0.1, z, ry: R() * 6, rx: R(), s: [k * 1.3, k * 0.85, k], c: pick(['#8d8377', '#9c9287', '#7a7268']) }); world.addSolid(x, z, k * 0.95); }
  const pg = new THREE.IcosahedronGeometry(1, 3), pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const a = pp.getX(i), b = pp.getY(i), c = pp.getZ(i), k = 0.8 + 0.4 * noise(a * 1.7 + 9, b * 1.7 + c * 2.1 + 9) + 0.08 * noise(a * 7 + 20, b * 7 + c * 5 + 20); pp.setXYZ(i, a * k, b * k, c * k); } pg.computeVertexNormals();
  const mP = std({ roughness: 0.95 }); mP.userData.tinge = true;
  bosque.add(pedras, [{ geo: pg, longe: new THREE.IcosahedronGeometry(1, 1), mat: mP }], { perto: 160, longe: 1100 });
  return { bosque, vento };
}
