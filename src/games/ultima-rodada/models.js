import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadMeshes, noBlur } from '../../shared/malha.js';
import { refletir, valoresSonda } from '../../shared/reflexo.js';
import { acabar, alisar, gravura } from './acabamento.js';
import { FORJADAS, SKINS, inv, skinTexture } from './skins.js';
import { materialLuva, materialPele, relogio } from './couro.js';
import { LUVAS, costura } from './luvas.js';
import { QPELE, QUADRO, calca, lerMao, peleNua } from './malhaMao.js';
import { Mao, espelha } from './maos.js';
import handsUrl from '../../assets/malhas/mao.bin?url';
import peleUrl from '../../assets/gente/mao.webp?url';
import relevoUrl from '../../assets/gente/mao_relevo.webp?url';

// Armas esculpidas por tools/armas.mjs: { falcao: { 'base.dark': malha, 'base.dark~': versão de longe } }
const ARMAS = import.meta.glob('../../assets/malhas/arma-*.bin', { eager: true, query: '?url', import: 'default' }), feitas = {};
export const loadArmas = () => Promise.all(Object.entries(ARMAS).map(async ([k, url]) => {
  const l = await loadMeshes(url); for (const g of Object.values(l)) { const { mat, ao } = g.userData, q = new Uint8Array(mat.length * 2); for (let i = 0; i < mat.length; i++) { q[i * 2] = mat[i]; q[i * 2 + 1] = ao[i]; } g.setAttribute('gasto', new THREE.BufferAttribute(q, 2, true)); g.userData = {}; }
  feitas[k.match(/arma-(\w+)/)[1]] = l;
}));

// Armas fictícias. Cano em -Z, punho na origem, medidas em metros.
// Peças que se mexem ficam separadas: `mag` (carregador) e `bolt` (ferrolho).
export const GUN_INFO = {
  faca: { hold: 'knife', muzzle: -0.3, front: [0, 0], mag: 0, eject: [0, 0, 0] },
  vento: { hold: 'pistol', muzzle: -0.168, front: [0, 0], mag: 0.02, eject: [0.02, 0.07, -0.05] },
  trovao: { hold: 'pistol', muzzle: -0.262, front: [0, 0], mag: 0.02, eject: [0.02, 0.075, -0.06] },
  brisa: { hold: 'rifle', muzzle: -0.363, front: [0.006, -0.21], mag: -0.11, eject: [0.03, 0.055, -0.08] },
  falcao: { hold: 'rifle', muzzle: -0.66, front: [0.006, -0.31], mag: -0.13, eject: [0.03, 0.06, -0.09] },
  marreta: { hold: 'rifle', muzzle: -0.665, front: [0.004, -0.31], mag: -0.13, eject: [0.03, 0.065, -0.08] },
  arpao: { hold: 'rifle', muzzle: -0.98, front: [0.0, -0.27], mag: -0.12, eject: [0.03, 0.065, -0.06] },
  cochicho: { hold: 'pistol', muzzle: -0.352, front: [0, 0], mag: 0.02, eject: [0.02, 0.07, -0.05] },
  marimbondo: { hold: 'rifle', muzzle: -0.286, front: [0.006, -0.165], mag: 0.02, eject: [0.03, 0.055, -0.07] },
  sombra: { hold: 'rifle', muzzle: -0.566, front: [0.006, -0.27], mag: -0.13, eject: [0.03, 0.06, -0.09] },
  lince: { hold: 'rifle', muzzle: -0.474, front: [0.006, -0.225], mag: 0.12, eject: [0.03, 0.055, 0.12] },
  agulha: { hold: 'rifle', muzzle: -0.87, front: [0, -0.27], mag: -0.11, eject: [0.03, 0.065, -0.06] },
  tranco: { hold: 'rifle', muzzle: -0.6, front: [0.006, -0.32], mag: -0.08, eject: [0.03, 0.065, -0.08], bomba: 1 },
  muralha: { hold: 'rifle', muzzle: -0.706, front: [0.006, -0.32], mag: -0.12, eject: [0.03, 0.035, -0.06] },
  boca: { hold: 'rifle', muzzle: -0.62, front: [0.002, -0.3], mag: -0.12, eject: [0.03, 0.062, -0.07] },
  raio: { hold: 'pistol', muzzle: -0.31, front: [0, 0], mag: 0.02, eject: [0.02, 0.07, -0.05] },
};

// Mirar com a arma: altura e posição da mira na peça, distância do olho, zoom (campo de visão do mundo e da arma) e tempo para levantar
export const MIRA = {
  vento: { y: 0.0835, z: 0.036, d: 0.34, fov: 60, arma: 38, t: 0.16 }, trovao: { y: 0.0945, z: 0.036, d: 0.36, fov: 58, arma: 38, t: 0.19 },
  brisa: { y: 0.12, z: -0.06, d: 0.19, fov: 57, arma: 42, t: 0.18 }, falcao: { y: 0.1235, z: 0, d: 0.19, fov: 52, arma: 40, t: 0.22 }, marreta: { y: 0.1024, z: -0.182, d: 0.34, fov: 52, arma: 40, t: 0.24 },
  arpao: { y: 0.138, z: 0.157, d: 0.09, fov: 20, arma: 46, t: 0.28 },
  cochicho: { y: 0.0885, z: 0.042, d: 0.34, fov: 58, arma: 38, t: 0.17 }, marimbondo: { y: 0.1115, z: -0.052, d: 0.22, fov: 58, arma: 42, t: 0.15 }, sombra: { y: 0.1235, z: 0.002, d: 0.2, fov: 50, arma: 40, t: 0.22 }, lince: { y: 0.126, z: -0.01, d: 0.18, fov: 42, arma: 40, t: 0.24 },
  agulha: { y: 0.126, z: 0.142, d: 0.09, fov: 24, arma: 46, t: 0.22 }, tranco: { y: 0.101, z: 0.008, d: 0.27, fov: 58, arma: 42, t: 0.2 }, muralha: { y: 0.126, z: 0.027, d: 0.24, fov: 54, arma: 42, t: 0.34 },
  boca: { y: 0.128, z: -0.03, d: 0.2, fov: 60, arma: 42, t: 0.2 }, raio: { y: 0.118, z: 0.03, d: 0.34, fov: 58, arma: 40, t: 0.2 },
};

export const MAO = valoresSonda(); // reflexo do mapa em volta de quem segura a arma
let M = null;
function materials() {
  if (M) return M;
  const fis = (o) => new THREE.MeshStandardMaterial(o);
  M = {
    metal: acabar(fis({ color: 0x6d7176, roughness: 0.44, metalness: 0.88 }), 'metal'),
    dark: acabar(fis({ color: 0x53575b, roughness: 0.5, metalness: 0.5 }), 'metal'),
    poly: acabar(fis({ color: 0x43474a, roughness: 0.62, metalness: 0 }), 'poli'),
    tan: acabar(fis({ color: 0x7d6a4c, roughness: 0.7, metalness: 0 }), 'poli'),
    cinza: acabar(fis({ color: 0x8d9092, roughness: 0.66, metalness: 0 }), 'poli'),
    oliva: acabar(fis({ color: 0x59614a, roughness: 0.68, metalness: 0 }), 'poli'),
    ardosia: acabar(fis({ color: 0x4c5b68, roughness: 0.64, metalness: 0 }), 'poli'),
    casco: new THREE.MeshStandardMaterial({ color: 0xa92419, roughness: 0.42 }),
    wood: acabar(new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.32 }), 'pau', '', null, 'v'),
    steel: acabar(fis({ color: 0xb4b8bc, roughness: 0.3, metalness: 1 }), 'aco'),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x10303a, roughness: 0.05, metalness: 0.5, clearcoat: 1 }),
    lente: new THREE.MeshBasicMaterial({ color: 0xd4ecf4, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false }), // vidro: só tinge de leve o que está atrás
    ponto: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.12, 0.08) }),
    glow: new THREE.MeshStandardMaterial({ color: 0x223300, emissive: 0xb8ff3a, emissiveIntensity: 1.6 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc99a45, roughness: 0.28, metalness: 1 }),
  };
  return M;
}

const uvScale = (g, s = 5) => { // UV por projeção, para o desgaste ter tamanho real
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)); uv[i * 2] = p.getZ(i) * s; uv[i * 2 + 1] = (a > b ? p.getY(i) : p.getX(i)) * s; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (!g.attributes.gasto) g.setAttribute('gasto', new THREE.BufferAttribute(new Float32Array(p.count), 1));
  for (const k in g.attributes) if (!['position', 'normal', 'uv', 'gasto'].includes(k)) g.deleteAttribute(k);
  return g;
};
// Perfil lateral [z, y] com cantos chanfrados e largura w
const prof = (pts, w, x = 0, bevel = 0.004, curve = false) => {
  const v = pts.map(([z, y]) => new THREE.Vector2(z, y)), s = curve ? new THREE.Shape(new THREE.SplineCurve([...v, v[0]]).getPoints(48)) : new THREE.Shape(v);
  const b = Math.min(bevel, w / 2 - 0.0005), g = new THREE.ExtrudeGeometry(s, { depth: w - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 8 }), nr = g.attributes.normal, q = new Float32Array(nr.count);
  for (let i = 0; i < q.length; i++) { const k = Math.abs(nr.getZ(i)); q[i] = Math.max(0, 1 - Math.abs(k - 0.71) / 0.3) * Math.min(1, 0.0042 / b); } g.setAttribute('gasto', new THREE.BufferAttribute(q, 1)); // só os chanfros gastam
  return uvScale(g.translate(0, 0, -(w - b * 2) / 2).rotateY(-Math.PI / 2).translate(x, 0, 0));
};
const rect = (w, h, d, x, y, z, rx = 0, bevel = 0.0025) => { const g = prof([[-d / 2, -h / 2], [d / 2, -h / 2], [d / 2, h / 2], [-d / 2, h / 2]], w, 0, Math.min(bevel, h / 2.2, d / 2.2)); return g.rotateX(rx).translate(x, y, z); };
// Peça torneada ao longo do cano: lista de [z, raio]
const turn = (pts, x, y, seg = 22) => uvScale(new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(r, -z)), seg).rotateX(-Math.PI / 2).translate(x, y, 0));
const tube = (z0, z1, r, x, y, inner = 0) => turn(inner ? [[z1, inner], [z1, r], [z0, r], [z0, inner], [z0 + 0.03, inner]] : [[z1, 0], [z1, r * 0.92], [z1 - 0.001, r], [z0 + 0.001, r], [z0, r * 0.92], [z0, 0]], x, y);
const rail = (z0, z1, y, w = 0.021) => { const o = [rect(w * 0.72, 0.006, z1 - z0, 0, y, (z0 + z1) / 2)]; for (let z = z0 + 0.005; z < z1 - 0.004; z += 0.0102) o.push(rect(w, 0.0052, 0.0054, 0, y + 0.0052, z, 0, 0.001)); return o; };
const bolts = (l) => l.flatMap(([z, y, r = 0.0035, x = 0.0255]) => [-1, 1].map((s) => uvScale(new THREE.CylinderGeometry(r, r, 0.004, 12).rotateZ(Math.PI / 2).translate(s * x, y, z))));
const guard = (z, y, r = 0.026) => uvScale(new THREE.TorusGeometry(r, 0.0032, 8, 24, Math.PI).rotateX(Math.PI).scale(1.25, 1, 1).rotateY(Math.PI / 2).translate(0, y, z));
const trigger = (z, y) => prof([[z - 0.004, y], [z + 0.005, y], [z + 0.001, y - 0.012], [z - 0.006, y - 0.024], [z - 0.01, y - 0.023], [z - 0.006, y - 0.011]], 0.006, 0, 0.0012);
const slots = (n, z0, dz, y, h, d, x, rx = 0) => Array.from({ length: n }, (_, i) => [-1, 1].map((s) => rect(0.003, h, d, s * x, y, z0 + i * dz, rx, 0.001))).flat();
const gripP = (z = 0, w = 0.034) => [prof([[z - 0.026, 0.004], [z + 0.03, 0.006], [z + 0.036, -0.012], [z + 0.03, -0.03], [z + 0.053, -0.092], [z + 0.048, -0.1], [z + 0.008, -0.1], [z + 0.002, -0.092], [z - 0.012, -0.045], [z - 0.02, -0.028]], w, 0, 0.0095)];
// Lâmina com fio: o chanfro vai até a borda
const blade = (pts, w, edge, curve = false) => {
  const v = pts.map(([z, y]) => new THREE.Vector2(z, y)), sh = new THREE.Shape(curve ? new THREE.CatmullRomCurve3(v.map((p) => new THREE.Vector3(p.x, p.y, 0)), true, 'catmullrom', 0.35).getPoints(90).map((p) => new THREE.Vector2(p.x, p.y)) : v);
  return uvScale(new THREE.ExtrudeGeometry(sh, { depth: 0.0008, bevelEnabled: true, bevelSize: edge, bevelThickness: w / 2, bevelOffset: -edge, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -0.0004).rotateY(-Math.PI / 2));
};
const ycyl = (r0, r1, y0, y1, z = 0, sx = 1, seg = 20) => uvScale(new THREE.CylinderGeometry(r1, r0, y1 - y0, seg).scale(sx, 1, 1).translate(0, (y0 + y1) / 2, z));
const ringX = (r, t, y, z) => uvScale(new THREE.TorusGeometry(r, t, 10, 36).rotateY(Math.PI / 2).translate(0, y, z));
// Facas: lâmina para +Y, fio para -Z. Depois são inclinadas para caber no punho fechado.
export const TILT = -0.42;
const PA = [-0.0085, 0.056], PB = [0.0085, 0.056]; // pinos da faca Asa [z, y]
const seat = (o) => { for (const k in o) { if (k === 'mag' || k === 'bolt') seat(o[k]); else o[k].forEach((g) => g.rotateX(TILT).translate(0, -0.042, 0.02)); } return o; };
const wing = (z, d) => prof([[z - 0.0072, 0.063], [z + 0.0072, 0.063], [z + 0.0082 + d * 0.002, 0.03], [z + 0.0078 + d * 0.005, -0.03], [z + 0.0072 + d * 0.001, -0.088], [z - 0.006 + d * 0.001, -0.09], [z - 0.0062 + d * 0.005, -0.03], [z - 0.0062 + d * 0.002, 0.03]], 0.013, 0, 0.0032);
const inlay = (z, d) => [[0.018, 0.02], [-0.032, 0.046]].flatMap(([y, l]) => [-1, 1].map((q) => rect(0.0016, l, 0.0062, q * 0.0066, y, z + d * 0.0028, 0, 0.0007)));
const turned = (o) => { for (const k in o) o[k].forEach((g) => g.rotateZ(Math.PI)); return o; };
const KNIFE = {
  tatica: () => ({ steel: [blade([[-0.017, 0.066], [-0.0195, 0.12], [-0.019, 0.205], [-0.01, 0.26], [0.007, 0.294], [0.0115, 0.25], [0.013, 0.2], [0.0125, 0.066]], 0.005, 0.0078)], dark: [rect(0.022, 0.009, 0.06, 0, 0.062, -0.002, 0, 0.0035), ycyl(0.0125, 0.012, -0.082, -0.07), ...[-1, 1].map((q) => rect(0.0012, 0.1, 0.003, q * 0.0022, 0.14, 0.0035, 0, 0.0004))], poly: [prof([[-0.014, 0.058], [0.014, 0.058], [0.0155, 0.02], [0.0125, -0.02], [0.016, -0.066], [-0.012, -0.07], [-0.0165, -0.045], [-0.0115, -0.02], [-0.0165, 0.012]], 0.024, 0, 0.0085), ...Array.from({ length: 9 }, (_, i) => rect(0.0252, 0.0028, 0.025, 0, 0.045 - i * 0.0125, 0.0, 0, 0.0012))] }),
  baioneta: () => ({ steel: [blade([[-0.0175, 0.07], [-0.0185, 0.25], [-0.006, 0.31], [0.0015, 0.325], [0.0065, 0.28], [0.0155, 0.258], ...Array.from({ length: 9 }, (_, i) => [[0.0155, 0.24 - i * 0.0115], [0.0095, 0.235 - i * 0.0115]]).flat(), [0.0155, 0.13], [0.0155, 0.07]], 0.0052, 0.0062)], metal: [rect(0.016, 0.0075, 0.062, 0, 0.066, 0.004, 0, 0.003), ringX(0.0125, 0.0032, 0.066, -0.04), ycyl(0.0165, 0.0155, -0.084, -0.074)], poly: [ycyl(0.0125, 0.0125, -0.075, 0.062), ...Array.from({ length: 6 }, (_, i) => ycyl(0.0148, 0.0158, 0.04 - i * 0.0215, 0.058 - i * 0.0215))] }),
  cacadora: () => ({ steel: [blade([[-0.014, 0.066], [-0.019, 0.085], [-0.025, 0.14], [-0.0305, 0.2], [-0.024, 0.248], [-0.004, 0.292], [0.008, 0.302], [0.006, 0.262], [0.0145, 0.215], [0.0165, 0.14], [0.0145, 0.066]], 0.006, 0.0105)], metal: [rect(0.024, 0.011, 0.046, 0, 0.061, -0.002, 0, 0.004), prof([[-0.016, -0.07], [0.015, -0.066], [0.02, -0.08], [-0.012, -0.088]], 0.025, 0, 0.004), ...bolts([[0, 0.03, 0.0042, 0.0118], [0.001, -0.045, 0.0042, 0.0118]])], wood: [prof([[-0.0145, 0.057], [0.0145, 0.057], [0.0165, 0.02], [0.012, -0.025], [0.0185, -0.068], [-0.014, -0.073], [-0.0175, -0.045], [-0.011, -0.018], [-0.0165, 0.02]], 0.024, 0, 0.0098)] }),
  garra: () => turned({ steel: [blade([[-0.0135, -0.058], [-0.017, -0.1], [-0.029, -0.14], [-0.052, -0.168], [-0.088, -0.188], [-0.112, -0.19], [-0.072, -0.21], [-0.03, -0.202], [0.002, -0.172], [0.0185, -0.128], [0.0185, -0.085], [0.0145, -0.058]], 0.0054, 0.0082, true), ringX(0.0165, 0.0048, 0.083, 0.004)], poly: [prof([[-0.014, 0.066], [0.013, 0.068], [0.0165, 0.03], [0.016, -0.02], [0.0175, -0.064], [-0.018, -0.066], [-0.0145, -0.045], [-0.0185, -0.028], [-0.0125, -0.008], [-0.017, 0.012], [-0.0115, 0.034]], 0.023, 0, 0.0085)], dark: [...[-1, 1].map((q) => prof([[-0.004, 0.05], [0.009, 0.052], [0.0115, 0.0], [0.0125, -0.05], [-0.006, -0.05], [-0.005, 0.0]], 0.0022, q * 0.0116, 0.001)), ...bolts([[0.004, 0.04, 0.0032, 0.0128], [0.004, -0.04, 0.0032, 0.0128]])] }),
  asa: () => ({ dark: [wing(PA[0], -1), ...bolts([[PA[0], PA[1], 0.0046, 0.0068]])], band: inlay(PA[0], -1),
    bolt: { steel: [blade([[-0.0135, 0.05], [-0.0155, 0.09], [-0.013, 0.1], [-0.019, 0.112], [-0.021, 0.17], [-0.016, 0.225], [0.002, 0.27], [0.0235, 0.292], [0.0145, 0.24], [0.0115, 0.21], [0.0165, 0.18], [0.0135, 0.12], [0.0125, 0.05]], 0.0046, 0.0074)] },
    mag: { dark: [wing(PB[0], 1), ...bolts([[PB[0], PB[1], 0.0046, 0.0068]])], band: inlay(PB[0], 1), metal: [rect(0.004, 0.02, 0.005, 0, -0.096, PB[0] + 0.001, 0.2, 0.0015)] } }),
};
const rot = ([z, y]) => new THREE.Vector3(0, y, z).applyAxisAngle(new THREE.Vector3(1, 0, 0), TILT).add(new THREE.Vector3(0, -0.042, 0.02));
export const PIVOT = [rot(PA), rot(PB)], RING = rot([0.004, -0.083]);
const ring = (z, r0, r1, y) => turn([[z, r0 * 0.9], [z, r1], [z - 0.0055, r1], [z - 0.0055, r0 * 0.9]], 0, y);
const bar = (z0, y0, z1, y1, w, t) => rect(w, t, Math.hypot(z1 - z0, y1 - y0), 0, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(y0 - y1, z1 - z0) , 0.001);
// Moldura de cantos redondos com furo, extrudada ao longo do cano
const redondo = (P, w, h, r) => { const a = w / 2, b = h / 2; P.moveTo(-a + r, -b); P.lineTo(a - r, -b); P.quadraticCurveTo(a, -b, a, -b + r); P.lineTo(a, b - r); P.quadraticCurveTo(a, b, a - r, b); P.lineTo(-a + r, b); P.quadraticCurveTo(-a, b, -a, b - r); P.lineTo(-a, -b + r); P.quadraticCurveTo(-a, -b, -a + r, -b); return P; };
const moldura = (w, h, e, d, x, y, z, r = 0.006, bv = 0.0011) => {
  const s = redondo(new THREE.Shape(), w - bv * 2, h - bv * 2, r); s.holes.push(redondo(new THREE.Path(), w - e * 2 + bv * 2, h - e * 2 + bv * 2, Math.max(0.001, r - e * 0.6)));
  const g = new THREE.ExtrudeGeometry(s, { depth: d - bv * 2, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 2, curveSegments: 6 }), n = g.attributes.normal, q = new Float32Array(n.count);
  for (let i = 0; i < q.length; i++) { const k = Math.abs(n.getZ(i)); q[i] = k > 0.15 && k < 0.98 ? 0.9 : 0; } g.setAttribute('gasto', new THREE.BufferAttribute(q, 1)); return uvScale(g.translate(x, y, z - d / 2 + bv));
};
// Mira holográfica: capuz arredondado em volta do vidro, base com trava, regulagens e o ponto vermelho aceso
const otica = (z, y) => [moldura(0.0405, 0.0425, 0.0036, 0.034, 0, y, z - 0.005, 0.0085), rect(0.034, 0.0105, 0.058, 0, y - 0.0252, z + 0.001, 0, 0.003), rect(0.0285, 0.006, 0.02, 0, y - 0.0195, z + 0.02, 0, 0.0022), rect(0.0405, 0.0055, 0.018, 0, y - 0.0305, z + 0.008, 0, 0.0016),
  uvScale(new THREE.CylinderGeometry(0.0052, 0.0052, 0.007, 20).rotateZ(Math.PI / 2).translate(0.0205, y - 0.0235, z - 0.008)), uvScale(new THREE.CylinderGeometry(0.0046, 0.0046, 0.006, 20).rotateZ(Math.PI / 2).translate(-0.0195, y - 0.0305, z + 0.008)), ...[0, 1].map((i) => uvScale(new THREE.CylinderGeometry(0.0024, 0.0024, 0.0022, 14).rotateZ(Math.PI / 2).translate(-0.0172, y - 0.0245, z + 0.006 + i * 0.011)))];
const lente = (z, y) => ({ lente: [rect(0.0335, 0.036, 0.0015, 0, y + 0.0005, z - 0.012, 0, 0.0005)], ponto: [uvScale(new THREE.CircleGeometry(0.00062, 14).translate(0, y, z - 0.0108)), uvScale(new THREE.RingGeometry(0.0046, 0.0052, 40).translate(0, y, z - 0.0108))] });
const redonda = (z, y, r) => ({ lente: [uvScale(new THREE.CircleGeometry(r, 36).translate(0, y, z))], ponto: [uvScale(new THREE.CircleGeometry(0.0007, 14).translate(0, y, z + 0.0008))] });
const DEF = {
  cochicho: () => ({ bolt: { glow: [rect(0.0022, 0.0022, 0.001, 0, 0.0855, -0.1655, 0, 0.0003), rect(0.0022, 0.0022, 0.001, -0.0062, 0.0855, 0.0482, 0, 0.0003), rect(0.0022, 0.0022, 0.001, 0.0062, 0.0855, 0.0482, 0, 0.0003)] } }),
  marimbondo: () => ({ lente: [rect(0.0272, 0.0262, 0.0012, 0, 0.1114, -0.0575, 0, 0.004)], ponto: [uvScale(new THREE.CircleGeometry(0.0006, 14).translate(0, 0.1115, -0.0562))] }),
  sombra: () => ({ ...redonda(-0.016, 0.1235, 0.0182) }), tranco: () => ({ glow: [uvScale(new THREE.SphereGeometry(0.0021, 14, 10).translate(0, 0.1, -0.5765))] }), muralha: () => ({}),
  lince: () => { const o = redonda(-0.03, 0.126, 0.0205); o.ponto = [uvScale(new THREE.RingGeometry(0.0021, 0.0024, 40).translate(0, 0.126, -0.029)), ...[0, 1, 2, 3].map((i) => uvScale(new THREE.PlaneGeometry(0.0003, 0.0034).translate(0, 0.0046, 0).rotateZ((i * Math.PI) / 2).translate(0, 0.126, -0.029)))]; return o; },
  agulha: () => ({ glass: [uvScale(new THREE.SphereGeometry(0.0214, 24, 10, 0, 6.3, 0, 0.85).rotateX(-Math.PI / 2).scale(1, 1, 0.5).translate(0, 0.126, -0.178)), uvScale(new THREE.CircleGeometry(0.0176, 24).translate(0, 0.126, 0.1355))] }),
  // O corpo vem da escultura; aqui só vidros, pontos acesos e retículo
  vento: () => ({ bolt: { glow: [rect(0.0022, 0.0022, 0.001, 0, 0.0808, -0.1439, 0, 0.0003), rect(0.0022, 0.0022, 0.001, -0.0058, 0.0808, 0.0477, 0, 0.0003), rect(0.0022, 0.0022, 0.001, 0.0058, 0.0808, 0.0477, 0, 0.0003)] } }),
  trovao: () => ({}), marreta: () => ({}),
  brisa: () => ({ ...lente(-0.06, 0.12) }), falcao: () => ({ ...lente(0, 0.1235) }),
  arpao: () => ({ glass: [uvScale(new THREE.SphereGeometry(0.025, 24, 10, 0, 6.3, 0, 0.85).rotateX(-Math.PI / 2).scale(1, 1, 0.5).translate(0, 0.138, -0.2)), uvScale(new THREE.CircleGeometry(0.0205, 24).translate(0, 0.138, 0.151))] }),
  // Espingarda de tambor: cano grosso com camisa furada
  boca: () => ({
    poly: [...gripP(0.004, 0.036), prof([[0.12, 0.07], [0.3, 0.076], [0.316, 0.066], [0.312, -0.05], [0.292, -0.054], [0.255, -0.014], [0.17, 0.026], [0.12, 0.036]], 0.038, 0, 0.0085), prof([[-0.39, 0.0], [-0.395, 0.034], [-0.2, 0.036], [-0.2, -0.006], [-0.3, -0.016]], 0.05, 0, 0.011), ...slots(7, -0.375, 0.026, 0.012, 0.024, 0.012, 0.0244)],
    dark: [prof([[-0.2, 0.004], [-0.2, 0.08], [-0.18, 0.09], [0.1, 0.09], [0.122, 0.076], [0.122, 0.03], [0.05, 0.004]], 0.044, 0, 0.006), ...rail(-0.19, 0.09, 0.093), guard(-0.054, 0.002), turn([[-0.2, 0.0215], [-0.56, 0.0215], [-0.57, 0.018]], 0, 0.056, 28), ...[-1, 1].flatMap((q) => Array.from({ length: 11 }, (_, i) => rect(0.004, 0.013, 0.017, q * 0.0208, 0.058, -0.235 - i * 0.029, 0, 0.0015))), rect(0.034, 0.12, 0.012, 0, 0.012, 0.319, 0.03, 0.005), prof([[-0.545, 0.076], [-0.565, 0.076], [-0.56, 0.1], [-0.55, 0.1]], 0.006, 0, 0.001), ...bolts([[0.07, 0.024, 0.0042, 0.0222], [-0.075, 0.024, 0.0042, 0.0222], [-0.17, 0.024, 0.0045, 0.0222]]), ...otica(-0.03, 0.128)],
    ...lente(-0.03, 0.128), metal: [trigger(-0.044, 0.012), turn([[-0.565, 0.0165], [-0.615, 0.0185], [-0.622, 0.017], [-0.622, 0.0118], [-0.58, 0.0118]], 0, 0.056, 28), ...slots(6, 0.09, -0.03, 0.05, 0.005, 0.02, 0.0225)],
    mag: { dark: [uvScale(new THREE.CylinderGeometry(0.066, 0.066, 0.052, 32).rotateX(Math.PI / 2).translate(0, -0.062, -0.118)), uvScale(new THREE.CylinderGeometry(0.052, 0.052, 0.06, 32).rotateX(Math.PI / 2).translate(0, -0.062, -0.118)), rect(0.03, 0.05, 0.046, 0, 0.0, -0.118, 0, 0.004)], steel: [uvScale(new THREE.CylinderGeometry(0.016, 0.016, 0.066, 20).rotateX(Math.PI / 2).translate(0, -0.062, -0.118)), ...Array.from({ length: 8 }, (_, i) => uvScale(new THREE.CylinderGeometry(0.0065, 0.0065, 0.0625, 12).rotateX(Math.PI / 2).translate(Math.cos(i * 0.785) * 0.034, -0.062 + Math.sin(i * 0.785) * 0.034, -0.118)))] },
    bolt: { steel: [rect(0.0452, 0.018, 0.062, 0.0006, 0.064, -0.08, 0, 0.001), uvScale(new THREE.CapsuleGeometry(0.0055, 0.02, 4, 10).rotateZ(Math.PI / 2).translate(0.034, 0.066, -0.108))] } }),
  // Pistola de energia: ampola acesa no meio e anéis no cano
  raio: () => ({
    poly: [prof([[0.0, -0.004], [0.034, 0.0], [0.036, -0.03], [0.054, -0.09], [0.014, -0.094], [-0.004, -0.045]], 0.036, 0, 0.009)],
    steel: [prof([[-0.13, 0.026], [-0.13, 0.05], [0.05, 0.05], [0.06, 0.034], [0.042, 0.008], [-0.03, 0.006], [-0.05, 0.02]], 0.032, 0, 0.007), turn([[0.075, 0.004], [0.07, 0.016], [0.04, 0.0215], [0.02, 0.0225], [0.012, 0.018]], 0, 0.076, 28), turn([[-0.085, 0.0185], [-0.1, 0.0225], [-0.13, 0.021], [-0.15, 0.0135], [-0.285, 0.0085], [-0.3, 0.0135], [-0.312, 0.0145], [-0.314, 0.007], [-0.29, 0.005]], 0, 0.076, 28), ...[-0.17, -0.2, -0.23, -0.26].map((z, i) => turn([[z, 0.007], [z, 0.0235 - i * 0.0028], [z - 0.0045, 0.0235 - i * 0.0028], [z - 0.0045, 0.007]], 0, 0.076, 28)), ...[-1, 1].map((q) => rect(0.0035, 0.006, 0.105, q * 0.0215, 0.076, -0.037, 0, 0.001))],
    dark: [guard(-0.05, 0.014, 0.022), trigger(-0.042, 0.022), rect(0.006, 0.014, 0.008, 0, 0.1, -0.12, 0, 0.001), ...[-1, 1].map((q) => rect(0.005, 0.016, 0.008, q * 0.0085, 0.104, 0.03, 0, 0.001))],
    glow: [turn([[0.012, 0.0165], [-0.01, 0.0182], [-0.06, 0.0182], [-0.086, 0.0165]], 0, 0.076, 24), turn([[-0.302, 0.0095], [-0.3155, 0.0095], [-0.3155, 0.002]], 0, 0.076, 16), rect(0.0034, 0.0034, 0.002, 0, 0.1105, -0.1155, 0, 0.0005)],
    mag: { steel: [rect(0.022, 0.05, 0.03, 0, -0.07, 0.034, -0.03, 0.004)], glow: [rect(0.0372, 0.006, 0.022, 0, -0.05, 0.026, -0.2, 0.001), rect(0.0372, 0.006, 0.022, 0, -0.066, 0.03, -0.2, 0.001)] },
    bolt: { dark: [turn([[0.09, 0.004], [0.088, 0.012], [0.078, 0.013], [0.074, 0.006]], 0, 0.076, 18)] } }),
};
// Peças antigas não trazem a sombra dos cantos: completa com 1
const inteiro = (g) => { const a = g.attributes.gasto, q = new Float32Array(a.count * 2); for (let i = 0; i < a.count; i++) { q[i * 2] = a.getX(i); q[i * 2 + 1] = 1; } g.setAttribute('gasto', new THREE.BufferAttribute(q, 2)); return g; };
const cache = {}, painted = new Map(), LISOS = new Set(['glass', 'lente', 'ponto', 'glow']);
// Quais materiais de cada arma recebem a pintura; o resto fica de metal ou borracha
const PAINT = { faca: ['steel', 'band'], vento: ['poly', 'dark'], trovao: ['steel', 'wood'], brisa: ['poly', 'dark', 'tan'], falcao: ['poly', 'dark'], marreta: ['wood', 'metal', 'dark'],  arpao: ['tan', 'metal'], cochicho: ['poly', 'dark'], marimbondo: ['cinza', 'poly', 'dark'], sombra: ['tan', 'dark'], lince: ['oliva', 'dark'], agulha: ['ardosia', 'metal'], tranco: ['wood', 'metal'], muralha: ['metal', 'poly', 'tan'], boca: ['poly', 'dark'], raio: ['poly', 'steel'] };
function paint(base, id, skin, b) {
  const key = [id, skin, base.uuid].join();
  if (painted.has(key)) return painted.get(key);
  const S = SKINS[skin] || FORJADAS[skin], [rough, metal, verniz = 0.9] = S.f, m = new THREE.MeshPhysicalMaterial({ roughness: rough, metalness: metal, clearcoat: verniz, clearcoatRoughness: 0.1 }), tex = skinTexture(skin);
  const up = id.startsWith('faca'), a = up ? 'y' : 'z', c = up ? 'z' : 'y', len = Math.max(b.max[a] - b.min[a], (b.max[c] - b.min[c]) * 1.5) * (up ? 1 : 1.0), frame = new THREE.Vector4(b.min[a], 1 / len, (b.min[c] + b.max[c]) / 2, 2 / len), glow = S.glow || 0;
  acabar(m, 'tinta', `float sU=(vO.${a}-skinF.x)*skinF.y;${S.lados && !up ? 'if(vO.x>0.)sU=1.-sU;' : ''}c=textureGrad(skinT,vec2(sU,(vO.${c}-abs(vO.x)*.9-skinF.z)*skinF.w+.5),vec2(dFdx(vO.${a})*skinF.y,dFdx(vO.${c})*skinF.w),vec2(dFdy(vO.${a})*skinF.y,dFdy(vO.${c})*skinF.w)).rgb;gB=c;`, (s) => {
    s.uniforms.skinT = { value: tex }; s.uniforms.skinF = { value: frame };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D skinT;uniform vec4 skinF;vec3 gB;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gB*gB*${glow.toFixed(2)}*(1.-lasca);`);
  }, 'skin' + glow + up + !!S.lados);
  painted.set(key, m);
  return m;
}
/** look: { skin, knife } */
export function buildGun(id, shadow = false, look = {}) {
  const mm = materials(), knife = id === 'faca' ? look.knife || 'tatica' : '', pronta = feitas[id], fim = pronta && look.longe ? '~' : '', key = id + knife + fim, skin = look.skin && look.skin !== 'original' ? look.skin : null;
  mm.band ??= acabar(new THREE.MeshStandardMaterial({ color: 0x3f8f95, roughness: 0.45 }), 'poli');
  if (!cache[key]) {
    const conv = (o) => Object.entries(o).filter(([k]) => k !== 'mag' && k !== 'bolt').map(([m, l]) => [LISOS.has(m) ? mergeGeometries(l) : inteiro(alisar(mergeGeometries(l))), m]), d = knife ? seat(KNIFE[knife]()) : DEF[id](), P = (p) => (pronta ? Object.entries(pronta).filter(([k]) => k.startsWith(p + '.') && k.endsWith('~') === !!fim).map(([k, g]) => [g, k.slice(p.length + 1).replace('~', '')]) : []);
    const c = (cache[key] = { base: [...conv(d), ...P('base')], mag: [...conv(d.mag || {}), ...P('mag')], bolt: [...conv(d.bolt || {}), ...P('bolt')], box: new THREE.Box3() });
    for (const p of [c.base, c.mag, c.bolt]) for (const [g] of p) { g.computeBoundingBox(); c.box.union(g.boundingBox); }
    const G = knife ? null : gravura(id); if (G) { mm.gravura = G.m; c[GUN_INFO[id].hold === 'pistol' ? 'bolt' : 'base'].push([mergeGeometries(G.l), 'gravura']); }
  }
  const g = new THREE.Group();
  for (const part of ['base', 'mag', 'bolt']) {
    const s = new THREE.Group();
    for (const [geo, m] of cache[key][part]) { const o = new THREE.Mesh(geo, skin && PAINT[id].includes(m) ? paint(mm[m], key, skin, cache[key].box) : mm[m]); o.userData.tipo = m; o.castShadow = shadow && m !== 'gravura' && m !== 'lente' && m !== 'ponto'; s.add(o); }
    g.add(s);
    g.userData[part] = s;
  }
  g.userData.box = cache[key].box;
  return g;
}

// ── Mãos: a pele é sempre a mesma; a luva escolhida é cortada e costurada em cima dela na hora ──
let cru = null, vestida = null, par = null; const matMao = {}, U = { cor: { value: null }, fino: { value: null } };
const PEQUENA = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; // no celular a pintura da luva vem na metade do tamanho
export async function loadHands() {
  const T = new THREE.TextureLoader(), [m, cor, relevo] = await Promise.all([lerMao(handsUrl), T.loadAsync(peleUrl), T.loadAsync(relevoUrl)]), foto = { cor, relevo }; cor.colorSpace = THREE.SRGBColorSpace; for (const t of [cor, relevo]) { t.flipY = false; t.anisotropy = 8; } cru = m;
  for (const [k, l] of [['d', 1], ['e', -1]]) { matMao[k] = refletir(materialPele(l, foto, QPELE), MAO); matMao['l' + k] = refletir(materialLuva(l, U, QUADRO), MAO); }
  matMao.vd = materialPele(1, foto, QPELE); matMao.ve = materialPele(-1, foto, QPELE); matMao.vld = materialLuva(1, U, QUADRO); matMao.vle = materialLuva(-1, U, QUADRO); dressHands();
}
export function dressHands() {
  if (vestida?.id === inv.glove) return; par = null;
  const id = inv.glove, L = costura(id, PEQUENA ? 2.5 : 5), g = L ? calca(cru, L.corte, L.altura) : { pele: peleNua(cru), luva: null };
  if (L) { U.cor.value?.dispose(); U.fino.value?.dispose(); const c = (U.cor.value = new THREE.CanvasTexture(L.cor)), f = (U.fino.value = new THREE.DataTexture(L.fino, L.w, L.h)); c.colorSpace = THREE.SRGBColorSpace; c.flipY = false; f.minFilter = THREE.LinearMipmapLinearFilter; f.magFilter = THREE.LinearFilter; f.generateMipmaps = true; c.anisotropy = f.anisotropy = 8; f.needsUpdate = true; }
  if (vestida) for (const m of [vestida.d, vestida.e]) { m.pele.dispose(); m.luva?.dispose(); for (const c of [m.corte]) c?.forEach((x) => x.dispose()); }
  vestida = { id, d: g, e: { pele: espelha(g.pele), luva: g.luva && espelha(g.luva) } };
}
/** As duas mãos em primeira pessoa, com ossos: { d, e } */
export function maos() {
  dressHands(); if (par) return par; const um = (k) => new Mao([[vestida[k].pele, matMao[k]], ...(vestida[k].luva ? [[vestida[k].luva, matMao['l' + k]]] : [])], k === 'e');
  par = { d: um('d'), e: um('e') }; par.e.prende(relogio(cru)); return par;
}
/** As duas mãos com a luva vestida, de pé e à vontade, para o inventário: uma mostra as costas, a outra a palma */
export function maosNaVitrine(fim = 0.1) {
  dressHands(); const g = new THREE.Group();
  for (const k of ['d', 'e']) {
    const v = vestida[k], curta = (x) => { const o = new THREE.BufferGeometry(); for (const n in x.attributes) o.setAttribute(n, x.attributes[n]); const P = x.attributes.position, I = x.index.array, J = []; for (let i = 0; i < I.length; i += 3) if (P.getZ(I[i]) < fim && P.getZ(I[i + 1]) < fim && P.getZ(I[i + 2]) < fim) J.push(I[i], I[i + 1], I[i + 2]); o.setIndex(J); return o; };
    v.corte ??= [curta(v.pele), v.luva && curta(v.luva)]; const e = k === 'e', m = new Mao([[v.corte[0], matMao['v' + k]], ...(v.luva ? [[v.corte[1], matMao['vl' + k]]] : [])], e);
    const s = e ? -1 : 1, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.08, 0, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), e ? Math.PI - 0.35 : -0.25));
    m.aplica([s * 0.088, -0.045, 0, ...q.toArray(), 0.07, 0.16, 0.2, 0.12, 0, 0.2, 0.26, 0.14, -0.07, 0.27, 0.3, 0.16, -0.16, 0.34, 0.32, 0.18, 0.05, 0.12, 0.16, 0.14]); g.add(m.g);
  }
  return g;
}
// Arma em primeira pessoa, com materiais que o desfoque ignora
const stillMats = new Map();
export function buildView(id, look) {
  const gun = buildGun(id, true, look), root = new THREE.Group();
  gun.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; if (!stillMats.has(o.material)) { const c = o.material.clone(); c.onBeforeCompile = o.material.onBeforeCompile; c.customProgramCacheKey = o.material.customProgramCacheKey; stillMats.set(o.material, c.transparent ? c : noBlur(c.isMeshStandardMaterial ? refletir(c, MAO) : c)); } o.material = stillMats.get(o.material); } });
  root.add(gun); root.userData = { gun, mag: gun.userData.mag, bolt: gun.userData.bolt };
  return root;
}
export const brass = () => materials().brass;
