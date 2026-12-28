import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Armas montadas com peças simples. O cano aponta para -Z e o punho fica na origem.
const M = {
  metal: new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.42, metalness: 0.65 }),
  poly: new THREE.MeshStandardMaterial({ color: 0x3f4a45, roughness: 0.8 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9a5c30, roughness: 0.6 }),
  accent: new THREE.MeshStandardMaterial({ color: 0xc9f04b, roughness: 0.5 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xc3cad0, roughness: 0.25, metalness: 0.9 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x18414d, roughness: 0.08, metalness: 0.4 }),
};
const box = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z).toNonIndexed();
const tube = (r, l, x, y, z) => new THREE.CylinderGeometry(r, r, l, 14).rotateX(Math.PI / 2).translate(x, y, z).toNonIndexed();
const DEF = {
  faca: { steel: [box(0.008, 0.045, 0.2, 0, 0.03, -0.17), box(0.008, 0.03, 0.05, 0, 0.022, -0.29, 0.3)], poly: [box(0.03, 0.045, 0.13, 0, 0.02, 0)], metal: [box(0.045, 0.065, 0.014, 0, 0.02, -0.07)] },
  vento: { metal: [box(0.034, 0.042, 0.22, 0, 0.055, -0.07), tube(0.009, 0.03, 0, 0.058, -0.19)], poly: [box(0.03, 0.03, 0.18, 0, 0.022, -0.06), box(0.032, 0.125, 0.05, 0, -0.045, 0.02, -0.22), box(0.008, 0.01, 0.06, 0, -0.012, -0.045)], accent: [box(0.006, 0.01, 0.006, 0, 0.082, -0.17)] },
  trovao: { steel: [box(0.04, 0.052, 0.28, 0, 0.06, -0.1), tube(0.013, 0.04, 0, 0.064, -0.255)], metal: [box(0.036, 0.03, 0.2, 0, 0.022, -0.07), box(0.007, 0.012, 0.01, 0, 0.092, -0.22)], wood: [box(0.038, 0.135, 0.058, 0, -0.048, 0.025, -0.22)] },
  brisa: { metal: [box(0.05, 0.07, 0.28, 0, 0.045, -0.1), tube(0.012, 0.1, 0, 0.05, -0.29), box(0.028, 0.2, 0.04, 0, -0.08, -0.12, 0.08), tube(0.008, 0.2, 0, 0.055, 0.13)], poly: [box(0.036, 0.11, 0.05, 0, -0.035, 0.02, -0.25), box(0.034, 0.12, 0.03, 0, 0.02, 0.24), box(0.045, 0.045, 0.1, 0, 0.0, -0.2)], accent: [box(0.052, 0.008, 0.1, 0, 0.06, -0.06), box(0.006, 0.02, 0.006, 0, 0.09, -0.22)] },
  falcao: { poly: [box(0.052, 0.075, 0.3, 0, 0.045, -0.06), box(0.05, 0.055, 0.22, 0, 0.045, -0.31), box(0.036, 0.12, 0.05, 0, -0.045, 0.04, -0.3), box(0.042, 0.1, 0.2, 0, 0.02, 0.24), box(0.046, 0.13, 0.025, 0, 0.01, 0.345)], metal: [tube(0.011, 0.26, 0, 0.05, -0.52), tube(0.017, 0.06, 0, 0.05, -0.65), box(0.032, 0.17, 0.065, 0, -0.07, -0.13, 0.14), box(0.022, 0.014, 0.38, 0, 0.09, -0.15), tube(0.024, 0.09, 0, 0.128, -0.07)], glass: [tube(0.019, 0.092, 0, 0.128, -0.07)], accent: [box(0.0535, 0.012, 0.09, 0, 0.055, -0.31)] },
  marreta: { metal: [box(0.05, 0.065, 0.3, 0, 0.05, -0.05), tube(0.012, 0.3, 0, 0.05, -0.5), tube(0.009, 0.24, 0, 0.082, -0.35), box(0.034, 0.12, 0.07, 0, -0.045, -0.13, 0.15), box(0.034, 0.1, 0.068, 0, -0.13, -0.158, 0.42), box(0.008, 0.045, 0.01, 0, 0.09, -0.6), box(0.02, 0.02, 0.02, 0, 0.09, -0.14)], wood: [box(0.052, 0.05, 0.2, 0, 0.04, -0.29), box(0.036, 0.115, 0.045, 0, -0.045, 0.045, -0.3), box(0.04, 0.085, 0.26, 0, 0.012, 0.23, 0.12)] },
  arpao: { poly: [box(0.05, 0.075, 0.42, 0, 0.03, -0.1), box(0.036, 0.12, 0.05, 0, -0.045, 0.05, -0.3), box(0.044, 0.1, 0.26, 0, 0.01, 0.24), box(0.04, 0.035, 0.14, 0, 0.075, 0.22)], metal: [tube(0.015, 0.6, 0, 0.055, -0.6), tube(0.024, 0.09, 0, 0.055, -0.93), box(0.034, 0.08, 0.1, 0, -0.035, -0.12), tube(0.022, 0.26, 0, 0.13, -0.05), tube(0.033, 0.07, 0, 0.13, -0.2), tube(0.029, 0.06, 0, 0.13, 0.1), box(0.02, 0.05, 0.02, 0, 0.095, -0.1), box(0.02, 0.05, 0.02, 0, 0.095, 0.02), box(0.09, 0.012, 0.012, 0.04, 0.05, 0.03)], glass: [tube(0.028, 0.072, 0, 0.13, -0.2), tube(0.025, 0.062, 0, 0.13, 0.1)], accent: [box(0.052, 0.01, 0.16, 0, 0.045, -0.22)] },
};
const cache = {};
export function gunMesh(id) {
  cache[id] ??= Object.entries(DEF[id]).map(([m, g]) => [mergeGeometries(g), M[m]]);
  const g = new THREE.Group();
  for (const [geo, m] of cache[id]) { const o = new THREE.Mesh(geo, m); o.castShadow = true; g.add(o); }
  return g;
}
export const MUZZLE = { faca: -0.3, vento: -0.21, trovao: -0.28, brisa: -0.35, falcao: -0.69, marreta: -0.66, arpao: -0.98 };

// Braços e mãos vistos em primeira pessoa
export function armsMesh(color, id) {
  const g = new THREE.Group();
  const sleeve = new THREE.MeshStandardMaterial({ color, roughness: 0.9 }), glove = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.85 });
  const limb = (a, b, r0, r1, m) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), 14), m); o.position.copy(A).lerp(B, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); g.add(o); };
  const palm = (x, y, z) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(0.033, 0.045, 5, 12), glove); o.position.set(x, y, z); o.rotation.x = 0.4; g.add(o); };
  limb([0.17, -0.3, 0.42], [0.02, -0.07, 0.07], 0.06, 0.038, sleeve); palm(0.004, -0.045, 0.035);
  const z = { vento: 0.02, trovao: 0.02, brisa: -0.2, falcao: -0.33, marreta: -0.3, arpao: -0.26 }[id];
  if (z !== undefined) {
    const low = z > 0;
    limb([-0.25, -0.33, 0.3], [-0.035, low ? -0.085 : -0.03, z + 0.05], 0.06, 0.036, sleeve);
    palm(-0.015, low ? -0.07 : -0.0, z);
  }
  return g;
}
