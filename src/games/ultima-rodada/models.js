import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, speckle } from '../../shared/textures.js';
import { rng } from '../../shared/util.js';
import { clothMaterial, dress, loadMeshes, noBlur } from '../../shared/malha.js';
import { FORJADAS, GLOVES, SKINS, inv, skinTexture } from './skins.js';
import handsUrl from '../../assets/malhas/maos.bin?url';

// Armas fictícias. Cano em -Z, punho na origem, medidas em metros.
// Peças que se mexem ficam separadas: `mag` (carregador) e `bolt` (ferrolho).
export const GUN_INFO = {
  faca: { hold: 'knife', muzzle: -0.3, front: [0, 0], mag: 0, eject: [0, 0, 0] },
  vento: { hold: 'pistol', muzzle: -0.2, front: [0, 0], mag: 0.02, eject: [0.02, 0.07, -0.05] },
  trovao: { hold: 'pistol', muzzle: -0.27, front: [0, 0], mag: 0.02, eject: [0.02, 0.075, -0.06] },
  brisa: { hold: 'rifle', muzzle: -0.36, front: [0.006, -0.21], mag: -0.11, eject: [0.03, 0.055, -0.08] },
  falcao: { hold: 'rifle', muzzle: -0.7, front: [0.006, -0.31], mag: -0.13, eject: [0.03, 0.06, -0.09] },
  marreta: { hold: 'rifle', muzzle: -0.68, front: [0.004, -0.31], mag: -0.13, eject: [0.03, 0.065, -0.08] },
  arpao: { hold: 'rifle', muzzle: -0.98, front: [0.0, -0.27], mag: -0.12, eject: [0.03, 0.065, -0.06] },
  boca: { hold: 'rifle', muzzle: -0.62, front: [0.002, -0.3], mag: -0.12, eject: [0.03, 0.062, -0.07] },
  raio: { hold: 'pistol', muzzle: -0.31, front: [0, 0], mag: 0.02, eject: [0.02, 0.07, -0.05] },
};

// Mirar com a arma: altura e posição da mira na peça, distância do olho, zoom (campo de visão do mundo e da arma) e tempo para levantar
export const MIRA = {
  vento: { y: 0.0868, z: 0.036, d: 0.34, fov: 60, arma: 38, t: 0.16 }, trovao: { y: 0.0945, z: 0.036, d: 0.36, fov: 58, arma: 38, t: 0.19 },
  brisa: { y: 0.12, z: -0.06, d: 0.19, fov: 57, arma: 42, t: 0.18 }, falcao: { y: 0.1235, z: 0, d: 0.19, fov: 52, arma: 40, t: 0.22 }, marreta: { y: 0.127, z: -0.05, d: 0.2, fov: 52, arma: 40, t: 0.24 },
  arpao: { y: 0.138, z: 0.157, d: 0.09, fov: 20, arma: 46, t: 0.28 },
  boca: { y: 0.128, z: -0.03, d: 0.2, fov: 60, arma: 42, t: 0.2 }, raio: { y: 0.118, z: 0.03, d: 0.34, fov: 58, arma: 40, t: 0.2 },
};

let M = null;
function materials() {
  if (M) return M;
  const wear = (base, seed) => canvasTexture(512, 512, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h); speckle(x, w, h, 26000, 0.2, seed, 1.5);
    const r = rng(seed);
    for (let i = 0; i < 130; i++) { x.strokeStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.28})`; x.lineWidth = 0.6 + r(); x.beginPath(); const a = r() * w, b = r() * h, t = r() * 6.3, l = 10 + r() * 60; x.moveTo(a, b); x.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l); x.stroke(); }
  });
  const rough = (b, s) => { const t = wear(b, s); t.colorSpace = THREE.NoColorSpace; return t; };
  const wood = canvasTexture(512, 512, (x, w, h) => { x.fillStyle = '#6b3d22'; x.fillRect(0, 0, w, h); const r = rng(3); for (let i = 0; i < 260; i++) { x.strokeStyle = `rgba(${r() > 0.55 ? '40,18,6' : '190,120,66'},${0.08 + r() * 0.3})`; x.lineWidth = 0.6 + r() * 3; const y = r() * h; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + r() * 26 - 13, w * 0.6, y + r() * 26 - 13, w, y); x.stroke(); } });
  M = {
    metal: new THREE.MeshStandardMaterial({ color: 0x7d8288, roughness: 0.5, metalness: 0.92, map: wear('#8c8f92', 4), roughnessMap: rough('#b8b8b8', 6) }),
    dark: new THREE.MeshStandardMaterial({ color: 0x53565b, roughness: 0.58, metalness: 0.7, map: wear('#9a9a9a', 5), roughnessMap: rough('#b0b0b0', 7) }),
    poly: new THREE.MeshStandardMaterial({ color: 0x3b3f3e, roughness: 0.7, metalness: 0, map: wear('#c8c8c8', 8), bumpMap: rough('#808080', 9), bumpScale: 0.6 }),
    tan: new THREE.MeshStandardMaterial({ color: 0x8a7758, roughness: 0.8, metalness: 0, map: wear('#d8d8d8', 10), bumpMap: rough('#808080', 11), bumpScale: 0.6 }),
    wood: new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.45 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb9bec3, roughness: 0.3, metalness: 1, roughnessMap: rough('#cfcfcf', 12) }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x10303a, roughness: 0.05, metalness: 0.5, clearcoat: 1 }),
    lente: new THREE.MeshBasicMaterial({ color: 0xd4ecf4, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false }), // vidro: só tinge de leve o que está atrás
    ponto: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.12, 0.08) }),
    glow: new THREE.MeshStandardMaterial({ color: 0x223300, emissive: 0xb8ff3a, emissiveIntensity: 1.6 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc99a45, roughness: 0.32, metalness: 1 }),
  };
  M.brass.map = null;
  return M;
}

const uvScale = (g, s = 5) => { // UV por projeção, para o desgaste ter tamanho real
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)); uv[i * 2] = p.getZ(i) * s; uv[i * 2 + 1] = (a > b ? p.getY(i) : p.getX(i)) * s; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  return g;
};
// Perfil lateral [z, y] com cantos chanfrados e largura w
const prof = (pts, w, x = 0, bevel = 0.004, curve = false) => {
  const v = pts.map(([z, y]) => new THREE.Vector2(z, y)), s = curve ? new THREE.Shape(new THREE.SplineCurve([...v, v[0]]).getPoints(48)) : new THREE.Shape(v);
  const b = Math.min(bevel, w / 2 - 0.0005), g = new THREE.ExtrudeGeometry(s, { depth: w - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 8 });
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
// Mira holográfica: moldura em volta do vidro e o ponto vermelho aceso
const otica = (z, y) => [rect(0.036, 0.012, 0.052, 0, y - 0.024, z, 0, 0.003), ...[-1, 1].map((q) => rect(0.0032, 0.037, 0.03, q * 0.0182, y + 0.0005, z - 0.004, 0, 0.0012)), rect(0.0396, 0.0034, 0.03, 0, y + 0.0198, z - 0.004, 0, 0.0014), rect(0.012, 0.009, 0.016, 0.0225, y - 0.02, z + 0.006, 0, 0.002)];
const lente = (z, y) => ({ lente: [rect(0.0335, 0.036, 0.0015, 0, y + 0.0005, z - 0.012, 0, 0.0005)], ponto: [uvScale(new THREE.CircleGeometry(0.00062, 14).translate(0, y, z - 0.0108)), uvScale(new THREE.RingGeometry(0.0046, 0.0052, 40).translate(0, y, z - 0.0108))] });
const DEF = {
  vento: () => ({
    poly: [prof([[-0.168, 0.023], [-0.168, 0.0465], [0.05, 0.0465], [0.054, 0.036], [0.047, 0.018], [0.043, -0.004], [0.047, -0.03], [0.062, -0.094], [0.057, -0.1], [0.012, -0.1], [0.006, -0.094], [-0.008, -0.05], [-0.018, -0.014], [-0.026, 0.004], [-0.022, 0.016], [-0.034, 0.021]], 0.0285, 0, 0.0052), ...slots(8, 0.006, 0.0056, -0.05, 0.052, 0.0024, 0.0139, -0.24)],
    dark: [guard(-0.05, 0.016, 0.022), trigger(-0.042, 0.022), rect(0.031, 0.004, 0.022, 0, 0.03, 0.0)], metal: [tube(-0.196, -0.06, 0.0072, 0, 0.0585, 0.0045)],
    mag: { dark: [prof([[0.022, -0.02], [0.044, -0.02], [0.062, -0.105], [0.01, -0.105]], 0.021), rect(0.031, 0.011, 0.056, 0, -0.106, 0.034, -0.03, 0.004)] },
    bolt: { dark: [prof([[-0.19, 0.045], [-0.19, 0.068], [-0.184, 0.077], [0.05, 0.077], [0.055, 0.072], [0.055, 0.045]], 0.0285, 0, 0.005), ...slots(7, 0.012, 0.0055, 0.061, 0.025, 0.0024, 0.0143, -0.12), ...slots(4, -0.175, 0.0055, 0.061, 0.022, 0.0024, 0.0143, -0.12), rect(0.004, 0.007, 0.006, 0, 0.081, -0.178, 0, 0.001), rect(0.018, 0.008, 0.01, 0, 0.081, 0.042, 0, 0.002)], steel: [rect(0.0295, 0.013, 0.038, 0.0006, 0.066, -0.052, 0, 0.001)], glow: [rect(0.0022, 0.0022, 0.001, 0, 0.0825, -0.1745, 0, 0.0003), rect(0.0022, 0.0022, 0.001, -0.006, 0.0825, 0.0478, 0, 0.0003), rect(0.0022, 0.0022, 0.001, 0.006, 0.0825, 0.0478, 0, 0.0003)] } }),
  trovao: () => ({
    wood: [prof([[0.002, -0.006], [0.032, -0.002], [0.034, -0.03], [0.05, -0.09], [0.014, -0.092], [-0.002, -0.045]], 0.0365, 0, 0.0075)], steel: [prof([[-0.226, 0.02], [-0.226, 0.0475], [0.05, 0.0475], [0.056, 0.034], [0.04, 0.012], [0.042, -0.02], [0.062, -0.094], [0.056, -0.101], [0.008, -0.101], [-0.012, -0.04], [-0.026, 0.004], [-0.022, 0.016], [-0.036, 0.021]], 0.031, 0, 0.005), tube(-0.264, -0.06, 0.0092, 0, 0.0625, 0.0064), ...bolts([[0.02, -0.045, 0.004, 0.0185]])],
    dark: [guard(-0.054, 0.016, 0.024), trigger(-0.044, 0.024)], mag: { dark: [prof([[0.018, -0.02], [0.042, -0.02], [0.062, -0.108], [0.01, -0.108]], 0.024), rect(0.035, 0.011, 0.056, 0, -0.106, 0.033, -0.03, 0.004)] },
    bolt: { steel: [prof([[-0.25, 0.046], [-0.25, 0.07], [-0.236, 0.082], [0.045, 0.084], [0.056, 0.078], [0.056, 0.046]], 0.033, 0, 0.006), ...slots(6, 0.012, 0.0066, 0.064, 0.028, 0.003, 0.0166)], dark: [rect(0.034, 0.015, 0.05, 0.0006, 0.071, -0.06, 0, 0.001), rect(0.005, 0.01, 0.014, 0, 0.087, -0.232, 0.2, 0.001), rect(0.022, 0.011, 0.012, 0, 0.088, 0.036, 0, 0.002), ...slots(5, -0.225, 0.012, 0.067, 0.02, 0.005, 0.0166, -0.3)] } }),
  brisa: () => ({
    poly: [...gripP(), prof([[-0.05, 0.012], [-0.25, 0.018], [-0.252, 0.05], [-0.05, 0.05]], 0.044, 0, 0.008), prof([[0.19, 0.07], [0.235, 0.076], [0.24, -0.05], [0.222, -0.052], [0.2, 0.02]], 0.034, 0, 0.008), ...slots(8, -0.235, 0.019, 0.034, 0.018, 0.008, 0.0215)],
    dark: [prof([[-0.24, 0.05], [-0.24, 0.082], [-0.22, 0.09], [0.075, 0.09], [0.085, 0.08], [0.085, 0.02], [0.04, 0.002], [-0.05, 0.004], [-0.095, 0.012]], 0.046, 0, 0.006), rect(0.03, 0.045, 0.045, 0, 0.0, -0.11, 0.05, 0.004), ...rail(-0.23, 0.07, 0.093), guard(-0.05, 0.004), tube(0.08, 0.2, 0.0085, -0.012, 0.062), tube(0.08, 0.2, 0.0085, 0.012, 0.062), ...bolts([[0.05, 0.03, 0.004, 0.0232], [-0.12, 0.03, 0.004, 0.0232]])],
    metal: [trigger(-0.042, 0.012), tube(-0.29, -0.2, 0.009, 0, 0.062), turn([[-0.285, 0.016], [-0.355, 0.016], [-0.36, 0.013], [-0.36, 0.006], [-0.33, 0.006]], 0, 0.062)], ...lente(-0.06, 0.12),
    tan: otica(-0.06, 0.12),
    mag: { dark: [prof([[-0.13, 0], [-0.092, 0], [-0.084, -0.19], [-0.122, -0.192]], 0.024), rect(0.028, 0.009, 0.045, 0, -0.192, -0.103, 0, 0.003), ...slots(5, -0.104, 0, -0.05, 0.002, 0.026, 0.0118)] }, bolt: { steel: [rect(0.012, 0.01, 0.02, -0.028, 0.074, -0.16, 0, 0.003), rect(0.0475, 0.016, 0.05, 0.0006, 0.062, -0.08, 0, 0.001)] } }),
  falcao: () => ({
    poly: [turn([[-0.182, 0.02], [-0.182, 0.0285], [-0.2, 0.0305], [-0.2, 0.0268], [-0.41, 0.0262], [-0.415, 0.0225], [-0.42, 0.014]], 0, 0.052, 28), ...Array.from({ length: 12 }, (_, i) => ring(-0.212 - i * 0.0162, 0.026, 0.0288, 0.052)),
      prof([[0.172, 0.071], [0.3, 0.078], [0.316, 0.07], [0.312, -0.052], [0.292, -0.056], [0.268, -0.03], [0.225, 0.012], [0.172, 0.034]], 0.04, 0, 0.0085), ...gripP(0.004)],
    dark: [prof([[-0.18, 0.034], [-0.18, 0.072], [-0.165, 0.083], [0.085, 0.083], [0.098, 0.074], [0.1, 0.044], [0.05, 0.036], [-0.09, 0.034]], 0.038, 0, 0.0065), prof([[-0.172, 0.036], [0.092, 0.038], [0.092, 0.024], [0.05, 0.004], [-0.055, 0.002], [-0.084, -0.028], [-0.166, -0.024]], 0.034, 0, 0.0045), ...rail(-0.172, 0.086, 0.086), guard(-0.052, 0.002), tube(0.09, 0.3, 0.0145, 0, 0.056), rect(0.036, 0.122, 0.012, 0, 0.012, 0.319, 0.03, 0.005), prof([[0.19, 0.012], [0.235, 0.008], [0.24, -0.012], [0.2, -0.006]], 0.016, 0, 0.003),
      ...bolts([[0.06, 0.02, 0.0042, 0.0172], [-0.066, 0.02, 0.0042, 0.0172], [-0.155, 0.02, 0.0045, 0.0172]]), uvScale(new THREE.CylinderGeometry(0.0085, 0.0085, 0.022, 16).rotateZ(Math.PI / 2).rotateY(0.5).translate(0.021, 0.063, 0.046)), rect(0.004, 0.012, 0.026, 0.0185, 0.052, -0.088, 0, 0.001), rect(0.006, 0.007, 0.022, -0.0175, 0.025, 0.02, 0.4, 0.002),
      bar(-0.525, 0.058, -0.488, 0.116, 0.012, 0.0085), bar(-0.44, 0.058, -0.474, 0.116, 0.012, 0.0085), rect(0.017, 0.014, 0.088, 0, 0.056, -0.482, 0, 0.004), rect(0.0165, 0.011, 0.026, 0, 0.117, -0.481, 0, 0.003), ...[-1, 1].map((q) => prof([[-0.494, 0.12], [-0.468, 0.12], [-0.474, 0.14], [-0.488, 0.14]], 0.0028, q * 0.0072, 0.0008)), rect(0.0025, 0.014, 0.0025, 0, 0.127, -0.481, 0, 0.0005),
      ...otica(0, 0.1235)],
    ...lente(0, 0.1235),
    metal: [trigger(-0.044, 0.012), turn([[-0.415, 0.0092], [-0.62, 0.0086]], 0, 0.052), turn([[-0.612, 0.0105], [-0.622, 0.0128], [-0.692, 0.0128], [-0.702, 0.0108], [-0.702, 0.0056], [-0.66, 0.0056]], 0, 0.052), ...slots(4, -0.68, 0.014, 0.052, 0.012, 0.0055, 0.0121), tube(-0.48, -0.41, 0.004, 0, 0.076)],
    mag: { dark: [prof([[-0.162, -0.012], [-0.098, -0.012], [-0.098, -0.07], [-0.114, -0.165], [-0.18, -0.156], [-0.164, -0.07]], 0.0235, 0, 0.0042), prof([[-0.184, -0.152], [-0.11, -0.163], [-0.112, -0.175], [-0.186, -0.164]], 0.029, 0, 0.004), ...slots(3, -0.122, -0.018, -0.088, 0.1, 0.0045, 0.0118, 0.14)] },
    bolt: { steel: [rect(0.0392, 0.017, 0.056, 0.0006, 0.062, -0.09, 0, 0.001)], dark: [prof([[0.092, 0.077], [0.112, 0.077], [0.116, 0.083], [0.092, 0.085]], 0.044, 0, 0.002)] } }),
  marreta: () => ({
    wood: [prof([[-0.41, 0.018], [-0.415, 0.052], [-0.2, 0.054], [-0.19, 0.014], [-0.25, 0.004], [-0.36, 0.004]], 0.05, 0, 0.012), prof([[-0.4, 0.068], [-0.4, 0.094], [-0.21, 0.092], [-0.21, 0.066]], 0.035, 0, 0.011), prof([[0.09, 0.058], [0.2, 0.046], [0.325, 0.036], [0.336, 0.026], [0.33, -0.088], [0.315, -0.092], [0.18, -0.01], [0.1, 0.012]], 0.036, 0, 0.0115), prof([[-0.02, 0.0], [0.03, 0.002], [0.036, -0.02], [0.058, -0.094], [0.016, -0.1], [-0.01, -0.04]], 0.033, 0, 0.0098)],
    metal: [prof([[-0.2, 0.018], [-0.2, 0.066], [0.09, 0.066], [0.1, 0.05], [0.1, 0.012], [0.04, 0.0], [-0.09, 0.0], [-0.19, 0.008]], 0.037, 0, 0.003), prof([[-0.2, 0.062], [-0.195, 0.088], [-0.17, 0.092], [0.075, 0.09], [0.094, 0.076], [0.094, 0.06]], 0.034, 0, 0.012), guard(-0.054, 0.0), trigger(-0.044, 0.01), rect(0.034, 0.118, 0.008, 0, -0.03, 0.337, 0, 0.004), ...bolts([[0.06, 0.03, 0.004, 0.0186], [-0.07, 0.03, 0.004, 0.0186], [-0.17, 0.03, 0.004, 0.0186]]), ...slots(5, -0.15, 0.045, 0.08, 0.002, 0.03, 0.0165)],
    ...lente(-0.05, 0.127), dark: [...otica(-0.05, 0.127), tube(-0.6, -0.19, 0.0085, 0, 0.036), tube(-0.43, -0.19, 0.0075, 0, 0.08), rect(0.024, 0.05, 0.026, 0, 0.055, -0.43, 0, 0.004), turn([[-0.595, 0.011], [-0.655, 0.013], [-0.68, 0.013], [-0.68, 0.006], [-0.65, 0.006]], 0, 0.036), prof([[-0.565, 0.036], [-0.59, 0.036], [-0.584, 0.095], [-0.574, 0.095]], 0.007, 0, 0.002), prof([[-0.195, 0.09], [-0.235, 0.09], [-0.23, 0.1], [-0.195, 0.106]], 0.02, 0, 0.003), rect(0.008, 0.007, 0.075, 0.0205, 0.044, 0.0, 0.1, 0.002)], glow: [rect(0.0026, 0.0026, 0.002, 0, 0.0945, -0.5785, 0, 0.0004)],
    mag: { dark: [prof([[-0.158, 0.004], [-0.092, 0.004], [-0.092, -0.05], [-0.108, -0.115], [-0.142, -0.186], [-0.2, -0.158], [-0.172, -0.095], [-0.158, -0.04]], 0.026, 0, 0.004), ...slots(3, -0.128, -0.016, -0.09, 0.13, 0.004, 0.0132, 0.24)] }, bolt: { steel: [rect(0.0372, 0.016, 0.075, 0.0008, 0.066, -0.06, 0, 0.001), uvScale(new THREE.CapsuleGeometry(0.0048, 0.022, 4, 10).rotateZ(Math.PI / 2).translate(0.034, 0.068, -0.09))] } }),
  arpao: () => ({
    poly: [prof([[-0.42, 0.012], [-0.425, 0.05], [0.14, 0.05], [0.18, 0.04], [0.18, 0.022], [0.09, 0.02], [0.05, 0.0], [-0.06, 0.0], [-0.2, -0.018], [-0.38, 0.0]], 0.048, 0, 0.01), prof([[0.17, 0.06], [0.345, 0.062], [0.36, 0.05], [0.356, -0.07], [0.335, -0.074], [0.24, -0.02], [0.17, 0.004]], 0.038, 0, 0.01), prof([[0.19, 0.066], [0.3, 0.066], [0.295, 0.092], [0.2, 0.092]], 0.032, 0, 0.01), ...gripP(0.004, 0.036), ...slots(5, -0.39, 0.034, 0.03, 0.013, 0.022, 0.0234)],
    metal: [prof([[-0.16, 0.048], [-0.16, 0.075], [-0.15, 0.082], [0.1, 0.082], [0.11, 0.07], [0.11, 0.048]], 0.036, 0, 0.008), turn([[-0.15, 0.0165], [-0.3, 0.0145], [-0.86, 0.0112]], 0, 0.064, 28), turn([[-0.855, 0.014], [-0.87, 0.021], [-0.965, 0.021], [-0.98, 0.016], [-0.98, 0.006], [-0.94, 0.006]], 0, 0.064), trigger(-0.044, 0.008)],
    dark: [guard(-0.052, 0.0), ...rail(-0.14, 0.09, 0.086), ...slots(4, -0.945, 0.02, 0.064, 0.02, 0.009, 0.0198), rect(0.036, 0.125, 0.014, 0, -0.004, 0.364, 0, 0.005), turn([[0.16, 0.012], [0.16, 0.0215], [0.125, 0.0225], [0.115, 0.0175], [0.02, 0.0165], [0.012, 0.0195], [-0.03, 0.0195], [-0.038, 0.0165], [-0.13, 0.0165], [-0.17, 0.0275], [-0.24, 0.0285], [-0.24, 0.0245], [-0.2, 0.0235]], 0, 0.138, 30), uvScale(new THREE.CylinderGeometry(0.0125, 0.0125, 0.02, 20).translate(0, 0.164, -0.009)), uvScale(new THREE.CylinderGeometry(0.0125, 0.0125, 0.02, 20).rotateZ(Math.PI / 2).translate(0.026, 0.138, -0.009)), rect(0.03, 0.046, 0.022, 0, 0.112, 0.055, 0, 0.004), rect(0.03, 0.046, 0.022, 0, 0.112, -0.09, 0, 0.004), tube(-0.6, -0.41, 0.005, -0.022, 0.016), tube(-0.6, -0.41, 0.005, 0.022, 0.016)],
    glass: [uvScale(new THREE.SphereGeometry(0.025, 24, 10, 0, 6.3, 0, 0.85).rotateX(-Math.PI / 2).scale(1, 1, 0.5).translate(0, 0.138, -0.2)), uvScale(new THREE.CircleGeometry(0.0205, 24).translate(0, 0.138, 0.157))],
    mag: { dark: [prof([[-0.165, 0.0], [-0.075, 0.0], [-0.08, -0.075], [-0.16, -0.08]], 0.03, 0, 0.005)] }, bolt: { steel: [tube(-0.04, 0.125, 0.0085, 0, 0.066), uvScale(new THREE.CylinderGeometry(0.0045, 0.0045, 0.05, 10).rotateZ(1.1).translate(0.034, 0.056, 0.075)), uvScale(new THREE.SphereGeometry(0.0115, 16, 12).translate(0.06, 0.044, 0.075))] } }),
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
const cache = {}, painted = new Map();
// Quais materiais de cada arma recebem a pintura; o resto fica de metal ou borracha
const PAINT = { faca: ['steel', 'band'], vento: ['poly', 'dark'], trovao: ['steel', 'wood'], brisa: ['poly', 'dark', 'tan'], falcao: ['poly', 'dark'], marreta: ['wood', 'metal', 'dark'], arpao: ['poly', 'metal', 'dark'], boca: ['poly', 'dark'], raio: ['poly', 'steel'] };
function paint(base, id, skin, b) {
  const key = [id, skin, base.uuid].join();
  if (painted.has(key)) return painted.get(key);
  const S = SKINS[skin] || FORJADAS[skin], [rough, metal] = S.f, m = new THREE.MeshStandardMaterial({ map: base.map || materials().dark.map, roughness: rough, metalness: metal }), tex = skinTexture(skin);
  const up = id.startsWith('faca'), a = up ? 'y' : 'z', c = up ? 'z' : 'y', len = Math.max(b.max[a] - b.min[a], (b.max[c] - b.min[c]) * 1.5) * (up ? 1 : 1.0), frame = new THREE.Vector4(b.min[a], 1 / len, (b.min[c] + b.max[c]) / 2, 2 / len), glow = S.glow || 0;
  m.onBeforeCompile = (s) => {
    s.uniforms.skinT = { value: tex }; s.uniforms.skinF = { value: frame };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSk=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSk;uniform sampler2D skinT;uniform vec4 skinF;')
      .replace('#include <map_fragment>', `vec3 skC=texture2D(skinT,vec2((vSk.${a}-skinF.x)*skinF.y,(vSk.${c}-abs(vSk.x)*.9-skinF.z)*skinF.w+.5)).rgb;float skW=texture2D(map,vMapUv).g;diffuseColor.rgb=skC*mix(.72,1.12,smoothstep(.1,.5,skW));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=skC*skC*${glow.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => 'skin' + glow + up;
  painted.set(key, m);
  return m;
}
/** look: { skin, knife } */
export function buildGun(id, shadow = false, look = {}) {
  const mm = materials(), knife = id === 'faca' ? look.knife || 'tatica' : '', key = id + knife, skin = look.skin && look.skin !== 'original' ? look.skin : null;
  mm.band ??= new THREE.MeshStandardMaterial({ color: 0x3f8f95, roughness: 0.45, map: mm.poly.map });
  if (!cache[key]) {
    const conv = (o) => Object.entries(o).filter(([k]) => k !== 'mag' && k !== 'bolt').map(([m, l]) => [mergeGeometries(l), m]), d = knife ? seat(KNIFE[knife]()) : DEF[id]();
    const c = (cache[key] = { base: conv(d), mag: conv(d.mag || {}), bolt: conv(d.bolt || {}), box: new THREE.Box3() });
    for (const p of [c.base, c.mag, c.bolt]) for (const [g] of p) { g.computeBoundingBox(); c.box.union(g.boundingBox); }
  }
  const g = new THREE.Group();
  for (const part of ['base', 'mag', 'bolt']) {
    const s = new THREE.Group();
    for (const [geo, m] of cache[key][part]) { const o = new THREE.Mesh(geo, skin && PAINT[id].includes(m) ? paint(mm[m], key, skin, cache[key].box) : mm[m]); o.castShadow = shadow; s.add(o); }
    g.add(s);
    g.userData[part] = s;
  }
  g.userData.box = cache[key].box;
  return g;
}

let hands = null, raw = null, handMat = null, gloveOn = null;
export async function loadHands() {
  const g = await loadMeshes(handsUrl);
  raw = g; dressHands();
}
export function dressHands() {
  if (gloveOn === inv.glove) return;
  gloveOn = inv.glove;
  const [a, b] = GLOVES[gloveOn].c;
  hands = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, dress(v, 'mare', { 2: a, 14: b })]));
}
// Arma e braços em primeira pessoa, com materiais que o desfoque ignora
const stillMats = new Map();
export function buildView(id, look) {
  dressHands();
  const gun = buildGun(id, false, look), info = GUN_INFO[id], root = new THREE.Group();
  gun.traverse((o) => { if (o.isMesh) { if (!stillMats.has(o.material)) { const c = o.material.clone(); c.onBeforeCompile = o.material.onBeforeCompile; c.customProgramCacheKey = o.material.customProgramCacheKey; stillMats.set(o.material, noBlur(c)); } o.material = stillMats.get(o.material); } });
  handMat ??= clothMaterial(1.6, true);
  const right = new THREE.Mesh(hands.direita, handMat), left = new THREE.Group();
  root.add(gun, right);
  if (info.hold !== 'knife') {
    left.add(new THREE.Mesh(info.hold === 'pistol' ? hands.pistola : hands.apoio, handMat));
    if (info.hold === 'rifle') left.position.set(0, info.front[0], info.front[1]);
    left.userData.home = left.position.clone();
    root.add(left);
  }
  root.userData = { gun, mag: gun.userData.mag, bolt: gun.userData.bolt, right, left };
  return root;
}
export const brass = () => materials().brass;
// Luva vestida, para o inventário
export function luva() { dressHands(); handMat ??= clothMaterial(1.6, true); return { geo: hands.direita, mat: handMat }; }
