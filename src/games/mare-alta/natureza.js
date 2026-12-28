import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../../shared/textures.js';
import { clamp, fbm, noise, rng } from '../../shared/util.js';
import { HALF, costa, inland, orlaZ, pedraEm } from './mapa.js';

// Folhas desenhadas em canvas com fundo transparente
function folhaCoco() {
  return canvasTexture(256, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); const r = rng(9);
    for (let i = 0; i < 92; i++) for (const s of [-1, 1]) { const t = i / 92, y = h - 6 - t * (h - 30), L = w * 0.49 * Math.sin(Math.min(1, t * 1.25 + 0.22) * Math.PI * 0.62) * (1 - t ** 5) * (0.88 + r() * 0.12), c = 58 + r() * 50; g.strokeStyle = `rgb(${c * 0.72 | 0},${c * 1.12 | 0},${c * 0.36 | 0})`; g.lineWidth = 3.6 + r() * 1.6; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * L * 0.55, y - 14 - r() * 6, w / 2 + s * L, y + 4 + r() * 16 - 20 * t); g.stroke(); }
    g.strokeStyle = '#a59a55'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 22); g.stroke();
  }, false);
}
function ramoFolhas(tom) {
  return canvasTexture(256, 256, (g, w) => {
    g.clearRect(0, 0, w, w); const r = rng(tom + 3);
    for (let i = 0; i < 420; i++) { const a = r() * 6.28, d = r() ** 0.62 * w * 0.46 * (0.72 + 0.28 * Math.sin(a * 5 + tom)), x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d, L = 7 + r() * 8, k = 0.3 + 0.5 * (i / 420) + r() * 0.18; g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.fillStyle = `rgb(${(78 + tom * 14) * k | 0},${(112 + tom * 8) * k | 0},${(44 + tom * 2) * k | 0})`; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -L * 0.62, L, 0); g.quadraticCurveTo(0, L * 0.62, -L, 0); g.fill(); g.restore(); }
  }, false);
}
const vento = { value: 0 };
function folhagem(map, forca) {
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.42, roughness: 0.92, metalness: 0, envMapIntensity: 0.55 });
  m.onBeforeCompile = (s) => {
    s.uniforms.vento = vento;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float vento;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n vec3 io=instanceMatrix[3].xyz;\n#else\n vec3 io=vec3(0.);\n#endif\n float vw=sin(vento*1.3+io.x*.12+io.z*.09+position.y*.5)*.6+sin(vento*2.7+position.x*1.7+io.z)*.4;transformed.xz+=vw*vec2(.8,.5)*${forca.toFixed(3)}*max(0.,position.y-1.5);`);
    // Luz atravessa a folha: lado de trás também brilha
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse+=diffuseColor.rgb*.10;');
  };
  return m;
}

// Espalha cópias por pedaços do mapa, com versão de perto e de longe
class Bosque {
  constructor(scene, celula = 150) { Object.assign(this, { scene, celula, grupos: [], alcance: 1 }); }
  add(lista, partes, { perto = 130, longe = 900, sombra = true } = {}) { // partes: [{geo, mat, longe?}]
    const g = new Map();
    for (const p of lista) { const k = Math.floor(p.x / this.celula) * 1000 + Math.floor(p.z / this.celula); if (!g.has(k)) g.set(k, []); g.get(k).push(p); }
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (const l of g.values()) {
      const cx = l.reduce((s, p) => s + p.x, 0) / l.length, cz = l.reduce((s, p) => s + p.z, 0) / l.length, y = l.reduce((s, p) => s + p.y, 0) / l.length;
      const faz = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx || 0, p.ry || 0, 0, 'YXZ'); Array.isArray(p.s) ? o.scale.set(...p.s) : o.scale.setScalar(p.s || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (p.c && mat.map) m.setColorAt(i, c.set(p.c)); else if (p.c && !mat.map && mat.userData.tinge) m.setColorAt(i, c.set(p.c)); }); m.castShadow = sombra; m.receiveShadow = true; m.computeBoundingSphere(); m.matrixAutoUpdate = false; this.scene.add(m); return m; };
      const de = partes.filter((p) => p.geo).map((p) => faz(p.geo, p.mat)), lo = partes.filter((p) => p.longe).map((p) => faz(p.longe, p.mat));
      this.grupos.push({ cx, cz, y, de, lo, perto, longe });
    }
  }
  update(p) { for (const g of this.grupos) { const d = Math.hypot(g.cx - p.x, g.cz - p.z), v = d < g.longe * this.alcance, n = v && (d < g.perto * this.alcance || !g.lo.length); for (const m of g.de) m.visible = n; for (const m of g.lo) { m.visible = v && !n; m.castShadow = d < 260; } } }
}

// Onde a mata é fechada (0 a 1). O chão escurece junto com as árvores
export const matagal = (x, z) => { const s = inland(x, z), ax = Math.abs(x); if (s < 100 || (ax < 578 && z > -30)) return 0; const v = fbm(x / 95 + 7, z / 95, 3), l = z < -90 ? 0.36 : ax > 560 ? 0.44 : 0.52; return clamp((v - l) / 0.09, 0, 1) * clamp((s - 100) / 30, 0, 1); };

export function plantar(world) {
  const R = rng(41), scene = world.scene, bosque = new Bosque(scene), std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }), pick = (a) => a[Math.floor(R() * a.length)];
  const livre = (x, z, r) => { if (world.clareiras.some((c) => x > c[0] && x < c[1] && z > c[2] && z < c[3]) || world.piso(x, z) !== null) return false; for (const o of world.near(x, z)) { if (o.r ? Math.hypot(o.x - x, o.z - z) < o.r + r : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hw + r && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hd + r) return false; } return true; };

  // ── Coqueiros ──
  const cocos = [], coco = (x, z, forcar) => { if (world.naTrilha(x, z)) return; if (!forcar && (world.roadDist(x, z) < 1.6 || !livre(x, z, 1.6))) return; cocos.push({ x, y: world.ground(x, z) - 0.15, z, ry: R() * 6.28, rx: (R() - 0.4) * 0.13, s: 0.82 + R() * 0.5, c: pick(['#ffffff', '#f3ffe0', '#e6f2c8', '#fff3cf']) }); world.addSolid(x, z, 0.32); };
  for (let x = -930; x < 930; x += 11 + R() * 5) if (R() < 0.88) coco(x, costa(x) - 59 + R() * 3); // fila entre a areia e o calçadão
  for (let x = -930; x < 930; x += 17) if (R() < 0.35) coco(x, costa(x) - 47 + R() * 7);
  for (let i = 0; i < 260; i++) { const x = (R() - 0.5) * 2300, s = 90 + R() * 160; if (Math.abs(x) > 585) coco(x, costa(x) - s); }
  world.canteiros.forEach(([x, z, t]) => t === 'coco' && coco(x, z, true));
  const curva = (t) => [Math.sin(t * 1.35) * 1.5, t * 8.4];
  const tronco = (lados, seg) => { const g = new THREE.CylinderGeometry(0.115, 0.2, 1, lados, seg, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, [bx, by] = curva(t), k = (1 + 0.75 * Math.exp(-t * 16)) * (1 + 0.05 * Math.sin(t * 95)); p.setXYZ(i, p.getX(i) * k + bx, by, p.getZ(i) * k); } g.computeVertexNormals(); return g; };
  const folha = (L, W, sg, queda, sobe) => { const pos = [], uv = [], nor = [], idx = []; for (let i = 0; i <= sg; i++) { const t = i / sg, y = sobe * t - queda * t * t, z = L * (t - 0.16 * t * t), ww = W; for (const s of [-1, 0, 1]) { pos.push(s * ww, y + (s ? -0.1 - 0.32 * t : 0.05), z); uv.push(s * 0.5 + 0.5, t); const n = new THREE.Vector3(s * 0.45, 1, -0.25 + t).normalize(); nor.push(n.x, n.y, n.z); } if (i) for (const k of [0, 1]) { const a = (i - 1) * 3 + k; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; };
  const copa = (n, sg) => { const l = [], [tx, ty] = curva(1), r = rng(4); for (let i = 0; i < n; i++) { const a = i / n; l.push(folha(3.3 + r() * 0.8, 0.52, sg, 0.8 + a * 3.1, 1.9 - a * 1.75).rotateY(i * 2.399).translate(tx, ty, 0)); } return mergeGeometries(l); };
  const cachos = []; for (let i = 0; i < 7; i++) { const [tx, ty] = curva(1); cachos.push(new THREE.SphereGeometry(0.15, 8, 6).scale(1, 1.2, 1).translate(tx + Math.cos(i * 0.9) * 0.27, ty - 0.24 - (i % 2) * 0.12, Math.sin(i * 0.9) * 0.27)); }
  const mTr = std({ color: 0x9a8871 }), mFo = folhagem(folhaCoco(), 0.018), mCo = std({ color: 0x7d8a34, roughness: 0.5 });
  bosque.add(cocos, [{ geo: tronco(9, 26), longe: tronco(5, 5), mat: mTr }, { geo: copa(24, 7), longe: copa(13, 3), mat: mFo }, { geo: mergeGeometries(cachos), mat: mCo }], { perto: 120, longe: 1300 });

  // ── Mata: tronco com copa feita de ramos ──
  const mata = [], arvore = (x, z, k, forcar) => { if (!forcar && (world.roadDist(x, z) < 4 || !livre(x, z, 1.4) || pedraEm(x, z) > 0.2)) return; mata.push({ x, y: world.ground(x, z) - 0.25, z, ry: R() * 6.28, s: k, c: pick(['#ffffff', '#d5e6bd', '#b7cf9d', '#f3e2a4', '#a3bf96', '#8fae8a']) }); world.addSolid(x, z, 0.35); };
  for (let i = 0; i < 26000 && mata.length < 8600; i++) { const x = (R() - 0.5) * (HALF * 2 - 30), z = -HALF + 15 + R() * 1800; if (R() > matagal(x, z) && R() > 0.012) continue; arvore(x, z, 0.8 + R() * 1.05); }
  world.canteiros.forEach(([x, z, t]) => t === 'arvore' && arvore(x, z, 0.62 + R() * 0.2, true));
  // Copa em lóbulos irregulares: cada um é um punhado de ramos virados para fora
  const galhos = (n, tam, raio, seed, lob = 7) => {
    const l = [], r = rng(seed), L = Array.from({ length: lob }, (_, i) => { const a = i * 2.4 + r(), d = i ? raio * (0.45 + r() * 0.55) : 0; return [Math.cos(a) * d, (r() - 0.3) * raio * 0.62 + (i ? 0 : raio * 0.4), Math.sin(a) * d, raio * (0.42 + r() * 0.3)]; });
    for (let i = 0; i < n; i++) {
      const [lx, ly, lz, lr] = L[i % lob], a = r() * 6.28, b = Math.acos(1 - 1.8 * r()), k = 0.7 + 0.4 * r(), nx = Math.sin(b) * Math.cos(a), ny = Math.cos(b), nz = Math.sin(b) * Math.sin(a), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(nx, ny + 0.35, nz).normalize());
      const g = new THREE.PlaneGeometry(tam * k, tam * k).rotateZ(r() * 6.28).rotateX((r() - 0.5) * 1.1).applyQuaternion(q).translate(lx + nx * lr * k, ly + ny * lr * 0.8 * k, lz + nz * lr * k), p = g.attributes.position, no = g.attributes.normal;
      for (let v = 0; v < 4; v++) { const w = new THREE.Vector3((p.getX(v) - lx) * 1.4 + nx, (p.getY(v) - ly) * 1.2 + 0.35 + ny, (p.getZ(v) - lz) * 1.4 + nz).normalize(); no.setXYZ(v, w.x, w.y, w.z); }
      l.push(g.translate(0, 4.7, 0));
    }
    return mergeGeometries(l);
  };
  const tr = (l) => { const g = [new THREE.CylinderGeometry(0.13, 0.27, 4.2, l, 1, true).translate(0, 2.1, 0)]; if (l > 5) for (const [a, h] of [[0.4, 3], [2.5, 3.4], [4.6, 2.7]]) g.push(new THREE.CylinderGeometry(0.05, 0.1, 2.1, 5, 1, true).translate(0, 1.05, 0).rotateZ(0.8).rotateY(a).translate(0, h, 0)); return mergeGeometries(g); };
  const mM = std({ color: 0x6d5a48 });
  bosque.add(mata, [{ geo: tr(7), longe: tr(4), mat: mM }, { geo: galhos(76, 1.45, 2.5, 8, 9), longe: galhos(18, 2.5, 2.3, 8, 9), mat: folhagem(ramoFolhas(0), 0.012) }], { perto: 95, longe: 1500 });

  // ── Moitas, capim e flores na beira das estradas ──
  const moitas = []; for (let i = 0; i < 5200; i++) { const x = (R() - 0.5) * 2480, z = -1200 + R() * 1900, d = world.roadDist(x, z); if (d < 1.2 || d > 26 || inland(x, z) < 74 || world.quadraEm(x, z) || world.calcadao(x, z) || !livre(x, z, 0.4) || (Math.abs(x) < 570 && z > 60)) continue; const s = 0.35 + R() * 0.75; moitas.push({ x, y: world.height(x, z) - 0.1, z, ry: R() * 6, s: [s * 1.2, s, s * 1.2], c: pick(['#ffffff', '#e8f0b0', '#d5e0a0', '#ffe9a8']) }); }
  world.canteiros.forEach(([x, z, t]) => t === 'moita' && moitas.push({ x, y: world.ground(x, z) - 0.05, z, ry: R() * 6, s: 0.5 + R() * 0.25, c: '#eaf4c8' }));
  bosque.add(moitas, [{ geo: galhos(16, 0.95, 0.62, 3, 3).translate(0, -4.25, 0), longe: galhos(5, 1.5, 0.5, 3, 2).translate(0, -4.25, 0), mat: folhagem(ramoFolhas(2), 0) }], { perto: 90, longe: 420, sombra: false });

  // ── Pedras ──
  const pedras = []; for (let i = 0; i < 900 && pedras.length < 260; i++) { const x = (R() - 0.5) * 2500, z = -1100 + R() * 1900, s = inland(x, z), p = pedraEm(x, z); if (world.roadDist(x, z) < 3 || !livre(x, z, 2)) continue; if (!(s > -7 && s < 9 && Math.abs(x) > 930) && !(p > 0 && p < 0.45) && !(z < -120 && R() < 0.3)) continue; const k = 0.5 + R() ** 2 * 3; pedras.push({ x, y: world.height(x, z) + k * 0.1, z, ry: R() * 6, rx: R(), s: [k * 1.3, k * 0.85, k], c: pick(['#8d8377', '#9c9287', '#7a7268']) }); world.addSolid(x, z, k * 0.95); }
  const pg = new THREE.IcosahedronGeometry(1, 3), pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const a = pp.getX(i), b = pp.getY(i), c = pp.getZ(i), k = 0.8 + 0.4 * noise(a * 1.7 + 9, b * 1.7 + c * 2.1 + 9) + 0.08 * noise(a * 7 + 20, b * 7 + c * 5 + 20); pp.setXYZ(i, a * k, b * k, c * k); } pg.computeVertexNormals();
  const mP = std({ roughness: 0.95 }); mP.userData.tinge = true;
  bosque.add(pedras, [{ geo: pg, longe: new THREE.IcosahedronGeometry(1, 1), mat: mP }], { perto: 160, longe: 1100 });
  return { bosque, vento };
}
