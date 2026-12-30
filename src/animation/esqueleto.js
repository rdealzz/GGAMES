import { dorme } from '../engine/shell.js';
import * as THREE from 'three';
import { clamp } from '../core/util.js';

// Esqueleto usado por todas as pessoas dos jogos. Mesmas medidas de tools/esculpir.mjs. Frente em +Z.
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
// Rascunhos em anel para contas de um quadro só: posar um corpo pede dezenas de vetores, e criar cada um é lixo que o
// navegador depois para o jogo para recolher. O valor vale até o fim da pose: quem precisa guardar copia, ou usa v3
const ANEL = 512, vs = Array.from({ length: ANEL }, () => new THREE.Vector3()), qs = Array.from({ length: ANEL }, () => new THREE.Quaternion()), eu = new THREE.Euler(); let vi = 0, qi = 0;
export const tv = (x = 0, y = 0, z = 0) => vs[(vi = (vi + 1) % ANEL)].set(x, y, z);
export const tq = () => qs[(qi = (qi + 1) % ANEL)].identity();
/** Rotação a partir de ângulos, em rascunho */
export const te = (x, y, z, o = 'YXZ') => tq().setFromEuler(eu.set(x, y, z, o));
export const J = { hips: [null, 0, 0.96, 0], spine: ['hips', 0, 1.08, 0], chest: ['spine', 0, 1.24, 0], neck: ['chest', 0, 1.48, -0.01], head: ['neck', 0, 1.56, 0], upperL: ['chest', 0.18, 1.43, -0.01], foreL: ['upperL', 0.357, 1.207, -0.01], handL: ['foreL', 0.515, 1.007, 0.01], thighL: ['hips', 0.095, 0.93, 0], shinL: ['thighL', 0.108, 0.505, 0.012], footL: ['shinL', 0.115, 0.09, -0.02] };
export const ORDER = ['hips', 'spine', 'chest', 'neck', 'head', 'upperL', 'foreL', 'handL', 'thighL', 'shinL', 'footL', 'upperR', 'foreR', 'handR', 'thighR', 'shinR', 'footR'];
for (const n of ['upper', 'fore', 'hand', 'thigh', 'shin', 'foot']) { const [p, x, y, z] = J[n + 'L']; J[n + 'R'] = [p.replace(/L$/, 'R'), -x, y, z]; }
export const rest = (n) => v3(J[n][1], J[n][2], J[n][3]);

const A = v3(), B = v3(), C = v3(), D = v3(), m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), W = v3(), V = v3(), kA = v3(), kT = v3(), kS = v3(), kM = v3(), kE = v3(), kD = v3(); // rascunhos: evitam criar vetores a cada quadro
// Rotação que leva a base (direção, dobra) de repouso para a nova
export function basis(dir, pole, out) {
  const y = A.copy(dir).normalize(), x = B.crossVectors(y, pole).normalize(), z = C.crossVectors(x, y);
  return out.setFromRotationMatrix(m4.makeBasis(x, y, z));
}

export class Esqueleto {
  constructor(juntas = J, ordem = ORDER) {
    this.root = dorme(new THREE.Group());
    this.bones = {}; this.J = juntas;
    const rest = (n) => v3(juntas[n][1], juntas[n][2], juntas[n][3]);
    for (const n of ordem) {
      const b = (this.bones[n] = new THREE.Bone()), [p] = juntas[n];
      b.position.copy(rest(n));
      if (p) { b.position.sub(rest(p)); this.bones[p].add(b); } else this.root.add(b);
      b.userData.q = new THREE.Quaternion();
    }
    this.skel = new THREE.Skeleton(ordem.map((n) => this.bones[n]));
    this.root.updateMatrixWorld(true);
    this.skel.calculateInverses();
    this.chain = {};
    for (const s of ['L', 'R']) for (const [k, a, b, c, pole] of [['arm', 'upper', 'fore', 'hand', [0, 0, -1]], ['leg', 'thigh', 'shin', 'foot', [0, 0, 1]]]) {
      const pa = rest(a + s), pb = rest(b + s), pc = rest(c + s), P = v3(...pole);
      if (juntas !== J) P.copy(pb).addScaledVector(pa, -0.5).addScaledVector(pc, -0.5); // a dobra de repouso vem do próprio corpo
      this.chain[k + s] = { a: a + s, b: b + s, c: c + s, l1: pa.distanceTo(pb), l2: pb.distanceTo(pc), r1: basis(D.subVectors(pb, pa), P, new THREE.Quaternion()).clone().invert(), r2: basis(D.subVectors(pc, pb), P, new THREE.Quaternion()).clone().invert() };
    }
  }
  // Orientação global → local do osso
  set(n, q) {
    const b = this.bones[n], p = this.J[n][0];
    b.userData.q.copy(q);
    if (p) b.quaternion.copy(this.bones[p].userData.q).invert().multiply(q); else b.quaternion.copy(q);
  }
  where(n, out) { // posição da junta no espaço do corpo
    W.set(0, 0, 0);
    for (let p = this.J[n][0]; p; n = p, p = this.J[n][0]) W.add(V.copy(this.bones[n].position).applyQuaternion(this.bones[p].userData.q));
    return out.copy(W).add(this.bones[n].position);
  }
  ik(k, target, pole) {
    const c = this.chain[k], a = this.where(c.a, kA), to = kT.subVectors(target, a), L = clamp(to.length(), 0.08, (c.l1 + c.l2) * 0.998);
    to.normalize();
    const cs = clamp((c.l1 * c.l1 + L * L - c.l2 * c.l2) / (2 * c.l1 * L), -1, 1), side = kS.copy(pole).addScaledVector(to, -pole.dot(to)).normalize();
    const mid = kM.copy(a).addScaledVector(to, c.l1 * cs).addScaledVector(side, c.l1 * Math.sqrt(1 - cs * cs)), end = kE.copy(a).addScaledVector(to, L);
    this.set(c.a, basis(kD.subVectors(mid, a), side, q1).multiply(c.r1));
    this.set(c.b, basis(kD.subVectors(end, mid), side, q1).multiply(c.r2));
  }
}
