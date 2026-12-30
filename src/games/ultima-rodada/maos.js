import * as THREE from 'three';
import { SOMBRA_OSSOS } from '../../shared/shell.js';
import { CADEIAS, COTOVELO, DOBRA, OSSOS } from './ossosMao.js';

// Pose da mão, 27 números: posição do pulso, giro (quatérnio) e, para cada dedo, [abre, dobra 1, dobra 2, dobra 3].
// Os ângulos são absolutos: 0 é o dedo esticado. Vale para a mão direita; a esquerda é o espelho em X.
export const NP = 27;
export const pose = (p, q, dedos) => Float32Array.from([...p, ...q, ...dedos]);
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), CIMA = new THREE.Vector3(0, 1, 0), TRAS = new THREE.Vector3(0, 0, 1);
const suave = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (t * 6 - 15) + 10); };

/** Vai de `a` para `b`. A mão faz um arco (`arco`, em metros) e os dedos saem um depois do outro, do mínimo ao indicador */
export function mistura(a, b, t, out, arco) {
  const k = suave(t), h = Math.sin(k * Math.PI);
  for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k + (arco ? arco[i] * h : 0);
  Q.fromArray(a, 3).slerp(Q2.fromArray(b, 3), k).toArray(out, 3);
  for (let d = 0; d < 5; d++) { const atraso = [0.16, 0.12, 0.07, 0, 0.1][d], kd = suave((t - atraso) / 0.84), abre = arco ? Math.sin(kd * Math.PI) * 0.22 : 0; for (let j = 0; j < 4; j++) { const i = 7 + d * 4 + j; out[i] = a[i] + (b[i] - a[i]) * kd - (j ? abre * (j === 3 ? 0.4 : 1) * (d === 4 ? 0.4 : 1) : 0); } }
  return out;
}
/** Leva a pose junto com uma peça que se mexeu (carregador, ferrolho) */
export function junto(a, m, out) { out.set(a); V.fromArray(a).applyMatrix4(m).toArray(out); Q3.setFromRotationMatrix(m).multiply(Q.fromArray(a, 3)).toArray(out, 3); return out; }

// Geometria espelhada para a mão esquerda
export function espelha(g) {
  const o = g.clone(), P = o.attributes.position, N = o.attributes.normal, I = o.index;
  for (let i = 0; i < P.count; i++) { P.setX(i, -P.getX(i)); N.setX(i, -N.getX(i)); }
  for (let i = 0; i < I.count; i += 3) { const a = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, a); }
  return o;
}

const UM = new THREE.Quaternion();
export class Mao {
  /** `pecas`: [[geometria, material], ...] (pele, luva), todas presas aos mesmos ossos */
  constructor(pecas, esquerda = false) {
    // 17 ossos e, em cada junta, um osso de meia dobra: a pele da junta gira só metade e o dedo não afina ao fechar
    const e = (this.e = esquerda ? -1 : 1), B = (this.ossos = Array.from({ length: OSSOS.length + 15 }, () => new THREE.Bone()));
    this.raiz = B[1]; this.raiz.add(B[0]); this.eixos = [];
    CADEIAS.forEach((c, d) => {
      this.eixos.push(new THREE.Vector3(c.eixo[0], c.eixo[1] * e, c.eixo[2] * e).normalize()); // espelhar inverte o giro
      for (let k = 0; k < 3; k++) { const o = B[2 + d * 3 + k], m = B[17 + d * 3 + k], p = c.pts[k], a = k ? c.pts[k - 1] : [0, 0, 0], pai = k ? B[1 + d * 3 + k] : this.raiz; o.position.set((p[0] - a[0]) * e, p[1] - a[1], p[2] - a[2]); m.position.copy(o.position); pai.add(o, m); }
    });
    this.raiz.updateMatrixWorld(true); const S = new THREE.Skeleton(B);
    this.malhas = pecas.map(([geo, mat]) => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(S, new THREE.Matrix4()); m.customDepthMaterial = SOMBRA_OSSOS; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; return m; });
    this.g = new THREE.Group(); this.g.add(this.raiz, ...this.malhas);
  }
  /** Relógio: preso no osso do braço */
  prende(o) { o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } }); this.ossos[0].add(o); }
  junta(i, q) { this.ossos[i].quaternion.copy(q); this.ossos[i + 15].quaternion.copy(q).slerp(UM, 0.5); }
  dedo(d, abre, a, b, c) {
    const i = 2 + d * 3, x = this.eixos[d], r = DOBRA[d];
    this.junta(i, Q3.setFromAxisAngle(CIMA, abre * this.e).multiply(Q.setFromAxisAngle(x, a - r[0])));
    this.junta(i + 1, Q3.setFromAxisAngle(x, b - r[1])); this.junta(i + 2, Q3.setFromAxisAngle(x, c - r[2]));
  }
  /** `cotovelo` (opcional) fica no mesmo espaço da pose: o braço aponta para ele e o pulso dobra */
  aplica(P, cotovelo, limite = 0.95) {
    const R = this.raiz; R.position.fromArray(P); R.quaternion.fromArray(P, 3);
    for (let d = 0; d < 5; d++) { const i = 7 + d * 4; this.dedo(d, P[i], P[i + 1], P[i + 2], P[i + 3]); }
    const b = this.ossos[0]; b.quaternion.identity();
    if (cotovelo) {
      V.copy(cotovelo).sub(R.position).applyQuaternion(Q.copy(R.quaternion).invert()).normalize();
      const ang = Math.acos(Math.min(1, V.z)); b.quaternion.setFromUnitVectors(TRAS, V); if (ang > limite) b.quaternion.slerp(Q2.identity(), 1 - (limite + (ang - limite) * 0.35) / ang);
    }
  }
}
// Onde fica o cotovelo de uma pose em descanso
export const cotoveloDe = (P, v = new THREE.Vector3()) => v.set(...COTOVELO).applyQuaternion(Q.fromArray(P, 3)).add(V2.fromArray(P));

// Curva redonda que passa por todos os pontos, sem quina de velocidade (spline cúbica, parada nas pontas).
// chaves: [[tempo, v1, v2, ...], ...]
export function curva(chaves) {
  const n = chaves.length, m = chaves[0].length - 1, T = chaves.map((c) => c[0]), D = chaves.map(() => new Float64Array(m));
  for (let c = 0; c < m; c++) { // tangentes que deixam a aceleração contínua
    const Y = chaves.map((k) => k[c + 1]), cp = [0], dp = [0];
    for (let i = 1; i < n - 1; i++) { const a = T[i] - T[i - 1], b = T[i + 1] - T[i], r = 3 * ((b * (Y[i] - Y[i - 1])) / a + (a * (Y[i + 1] - Y[i])) / b), w = 2 * (a + b) - b * cp[i - 1]; cp[i] = a / w; dp[i] = (r - b * dp[i - 1]) / w; }
    D[n - 1][c] = 0; for (let i = n - 2; i > 0; i--) D[i][c] = dp[i] - cp[i] * D[i + 1][c];
  }
  const out = new Float64Array(m);
  return (t) => {
    if (t <= T[0] || t >= T[n - 1]) { const k = chaves[t <= T[0] ? 0 : n - 1]; for (let c = 0; c < m; c++) out[c] = k[c + 1]; return out; }
    let i = 0; while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    for (let c = 0; c < m; c++) out[c] = chaves[i][c + 1] * (2 * u3 - 3 * u2 + 1) + chaves[i + 1][c + 1] * (3 * u2 - 2 * u3) + h * (D[i][c] * (u3 - 2 * u2 + u) + D[i + 1][c] * (u3 - u2));
    return out;
  };
}
