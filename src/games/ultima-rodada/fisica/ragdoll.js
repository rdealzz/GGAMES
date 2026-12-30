import * as THREE from 'three';
import { TMP } from './colisao.js';
import { G, PASSO_CORPOS, materia } from './materiais.js';

// Corpo que cai sozinho: 16 bolinhas ligadas por distâncias, com a memória da posição anterior no lugar da velocidade (Verlet).
// Tão barato que cabem vários na tela; e quando para, congela e não custa mais nada.
const N = 16, [PELVE, NUCA, CABECA, OE, OD, CE, CD, ME, MD, QE, QD, JE, JD, PE, PD, MEIO] = Array.from({ length: N }, (_, i) => i);
const OSSO = ['hips', 'neck', 'head', 'upperL', 'upperR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'chest'];
const RAIO = [0.115, 0.075, 0.105, 0.085, 0.085, 0.05, 0.05, 0.045, 0.045, 0.1, 0.1, 0.06, 0.06, 0.055, 0.055, 0.12], MASSA = [14, 5, 5.5, 4, 4, 2.4, 2.4, 1.4, 1.4, 8, 8, 5, 5, 2.5, 2.5, 12];
// [a, b, mínimo, máximo] em partes da distância de quando a pessoa está em pé. Iguais = osso; diferentes = até onde a junta dobra
const LIGA = [[PELVE, QE, 1, 1], [PELVE, QD, 1, 1], [QE, QD, 1, 1], [NUCA, OE, 1, 1], [NUCA, OD, 1, 1], [OE, OD, 1, 1], [PELVE, MEIO, 1, 1], [MEIO, NUCA, 1, 1], [MEIO, OE, 1, 1], [MEIO, OD, 1, 1], [MEIO, QE, 1, 1], [MEIO, QD, 1, 1], [NUCA, CABECA, 1, 1], [OE, CE, 1, 1], [OD, CD, 1, 1], [CE, ME, 1, 1], [CD, MD, 1, 1], [QE, JE, 1, 1], [QD, JD, 1, 1], [JE, PE, 1, 1], [JD, PD, 1, 1],
  [PELVE, NUCA, 0.8, 1.02], [OE, QE, 0.72, 1.12], [OD, QD, 0.72, 1.12], [OE, QD, 0.76, 1.1], [OD, QE, 0.76, 1.1], [CABECA, MEIO, 0.84, 1.02], [CABECA, OE, 0.78, 1.25], [CABECA, OD, 0.78, 1.25]];
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), CORPO = [null];

export class Ragdoll {
  /** b: Boneco já posado, com a raiz no lugar. vel: velocidade que ele trazia. L: quanto a pessoa é maior do que o normal (a escala da raiz) */
  constructor(C, bon, vel) {
    this.C = C; this.b = bon; const s = (this.s = bon.root.scale.x), yaw = bon.root.rotation.y; this.cy = Math.cos(yaw); this.sy = Math.sin(yaw); this.p = new Float64Array(N * 3); this.o = new Float64Array(N * 3); this.a = new Float64Array(N * 3); this.t = 0; this.quieto = 0; this.parado = false; this.lista = []; this.toca = new Uint8Array(N); this.bateu = 0;
    this.r = RAIO.map((r) => r * s); this.im = MASSA.map((m) => 1 / m);
    const R = bon.root.position, poe = (i, v) => { const x = v.x * s, z = v.z * s; this.p[i * 3] = R.x + x * this.cy + z * this.sy; this.p[i * 3 + 1] = R.y + v.y * s; this.p[i * 3 + 2] = R.z - x * this.sy + z * this.cy; };
    for (let i = 0; i < N; i++) { bon.where(OSSO[i], a); if (i === CABECA) a.add(b.set(0, 0.1, 0.02).applyQuaternion(bon.bones.head.userData.q)); poe(i, a); }
    // Medidas de quem está em pé, para que uma pose de corrida não vire o tamanho dos ossos
    const J = bon.J, pe = OSSO.map((n, i) => (i === CABECA ? [J.head[1], J.head[2] + 0.1, J.head[3] + 0.02] : J[n].slice(1))), d = (i, j) => Math.hypot(pe[i][0] - pe[j][0], pe[i][1] - pe[j][1], pe[i][2] - pe[j][2]) * s;
    this.liga = LIGA.map(([i, j, m, M]) => [i, j, m * d(i, j), M * d(i, j)]);
    const S = d(QE, JE) + d(JE, PE), B = d(OE, CE) + d(CE, ME); this.liga.push([QE, PE, S * 0.42, S * 0.998], [QD, PD, S * 0.42, S * 0.998], [OE, ME, B * 0.36, B * 0.998], [OD, MD, B * 0.36, B * 0.998], [JE, JD, 0.13 * s, 0.72 * s], [PE, PD, 0.12 * s, 1.05 * s], [JE, NUCA, 0.42 * s, 9], [JD, NUCA, 0.42 * s, 9], [ME, PELVE, 0.17 * s, 9], [MD, PELVE, 0.17 * s, 9], [ME, MEIO, 0.2 * s, 9], [MD, MEIO, 0.2 * s, 9], [CE, MEIO, 0.2 * s, 9], [CD, MEIO, 0.2 * s, 9]);
    this.a.set(this.p); for (let i = 0; i < N * 3; i += 3) { this.o[i] = this.p[i] - vel.x * PASSO_CORPOS; this.o[i + 1] = this.p[i + 1] - vel.y * PASSO_CORPOS; this.o[i + 2] = this.p[i + 2] - vel.z * PASSO_CORPOS; }
    // Os joelhos cedem para a frente: sem isso o corpo cairia como uma tábua
    const fx = this.sy, fz = this.cy; for (const [i, k] of [[JE, 1.5], [JD, 1.1], [PELVE, -0.25]]) this.da(i, fx * k, -0.3, fz * k);
    this.memoria();
  }
  /** Soma (x, y, z) m/s à parte i */
  da(i, x, y, z) { const o = this.o, k = i * 3; o[k] -= x * PASSO_CORPOS; o[k + 1] -= y * PASSO_CORPOS; o[k + 2] -= z * PASSO_CORPOS; }
  acorda() { this.parado = false; this.quieto = 0; this.t = Math.min(this.t, 3); }
  /** Impulso em N·s no ponto (x, y, z): a parte mais perto leva mais, e o resto vai junto */
  impulso(jx, jy, jz, x, y, z) {
    const { p, im } = this; let S = 0; const w = this.w ??= new Float64Array(N); for (let i = 0; i < N; i++) { const d2 = (p[i * 3] - x) ** 2 + (p[i * 3 + 1] - y) ** 2 + (p[i * 3 + 2] - z) ** 2; S += w[i] = 1 / (0.02 + d2); }
    for (let i = 0; i < N; i++) { const k = Math.min((w[i] / S) * im[i], 0.09); this.da(i, jx * k, jy * k, jz * k); } this.acorda();
  }
  explode(x, y, z, vel) { // vel(distância) devolve m/s: braços e pernas, mais leves, voam mais
    const { p } = this; for (let i = 0; i < N; i++) { const X = p[i * 3] - x, Y = p[i * 3 + 1] - y + 0.35, Z = p[i * 3 + 2] - z, l = Math.hypot(X, Y, Z) || 1, v = vel(l) * (MASSA[i] < 3 ? 1.35 : 1); this.da(i, (X / l) * v, (Y / l) * v, (Z / l) * v); } this.acorda();
  }
  passo() {
    if (this.parado) return; const { p, o, C, r, toca } = this, dt = PASSO_CORPOS, g = G * dt * dt, freia = 1 - 0.25 * dt; this.t += dt; this.a.set(p); toca.fill(0); this.mudou = true;
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = 0; i < N * 3; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } const f = 0.4, L = C.perto(x0 - f, y0 - f, z0 - f, x1 + f, y1 + f, z1 + f, this.lista);
    for (let i = 0; i < N; i++) { // anda até onde não há parede: rápido como for, não atravessa
      const k = i * 3; let dx = (p[k] - o[k]) * freia, dy = (p[k + 1] - o[k + 1]) * freia - g, dz = (p[k + 2] - o[k + 2]) * freia; const l = Math.hypot(dx, dy, dz); if (l > 0.24) { const q = 0.24 / l; dx *= q; dy *= q; dz *= q; } o[k] = p[k]; o[k + 1] = p[k + 1]; o[k + 2] = p[k + 2];
      C.varre(L, p[k], p[k + 1] - r[i], p[k + 2], dx, dy, dz, r[i], r[i] * 2, TMP); const t = TMP.t; if (t < 1) { const n = (dx * TMP.x + dy * TMP.y + dz * TMP.z) * (1 - t); dx -= TMP.x * n; dy -= TMP.y * n; dz -= TMP.z * n; const s = TMP.s.corpo; if (s && s.massa) { const J = -n / dt * MASSA[i] * 0.7; if (J > 0.4) s.impulso(-TMP.x * J, -TMP.y * J, -TMP.z * J, p[k], p[k + 1], p[k + 2]); } if (-n / dt > this.bateu) this.bateu = -n / dt; }
      p[k] += dx; p[k + 1] += dy; p[k + 2] += dz;
    }
    for (let v = 0; v < 7; v++) { this.une(); if (v % 2) this.dobra(); if (v > 2) this.fora(L, v === 6); }
    let m = 0; for (let i = 0; i < N * 3; i++) m = Math.max(m, Math.abs(p[i] - this.a[i])); this.quieto = m < 0.0022 ? this.quieto + dt : 0; if ((this.quieto > 0.35 || this.t > 7) && toca[PELVE] + toca[MEIO] + toca[QE] + toca[QD] > 0) { this.parado = true; this.a.set(p); }
  }
  une() {
    const { p, im } = this; for (const [i, j, m, M] of this.liga) { const a = i * 3, b = j * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.hypot(x, y, z) || 1e-6, q = l < m ? m : l > M ? M : l; if (q === l) continue; const wa = im[i], wb = im[j], k = (l - q) / l / (wa + wb); p[a] += x * k * wa; p[a + 1] += y * k * wa; p[a + 2] += z * k * wa; p[b] -= x * k * wb; p[b + 1] -= y * k * wb; p[b + 2] -= z * k * wb; }
  }
  // Joelho só dobra para a frente do quadril; cotovelo, para trás do peito
  dobra() {
    const { p } = this; for (const [e, d, u0, u1, L, s] of DOBRA) {
      const X = p[e] - p[d], Y = p[e + 1] - p[d + 1], Z = p[e + 2] - p[d + 2], U = p[u1] - p[u0], V = p[u1 + 1] - p[u0 + 1], W = p[u1 + 2] - p[u0 + 2]; let fx = (Y * W - Z * V) * s, fy = (Z * U - X * W) * s, fz = (X * V - Y * U) * s; const l = Math.hypot(fx, fy, fz); if (l < 1e-5) continue; fx /= l; fy /= l; fz /= l;
      for (const [h, j, t] of L) { const k = (p[j] - (p[h] + p[t]) / 2) * fx + (p[j + 1] - (p[h + 1] + p[t + 1]) / 2) * fy + (p[j + 2] - (p[h + 2] + p[t + 2]) / 2) * fz; if (k > -0.01) continue; const c = -k * 0.4; p[j] += fx * c; p[j + 1] += fy * c; p[j + 2] += fz * c; for (const q of [h, t]) { p[q] -= fx * c * 0.5; p[q + 1] -= fy * c * 0.5; p[q + 2] -= fz * c * 0.5; } }
    }
  }
  fora(L, fim) {
    const { p, o, C, r } = this; for (let i = 0; i < N; i++) {
      const k = i * 3; for (let v = 0; v < 2; v++) {
        if (!C.dentro(L, p[k], p[k + 1] - r[i] - 0.002, p[k + 2], r[i], r[i] * 2, TMP)) break; const n = Math.min(TMP.t, 0.08); p[k] += TMP.x * n; p[k + 1] += TMP.y * n; p[k + 2] += TMP.z * n; this.toca[i] = 1; if (!fim) continue;
        // Atrito: tira do que andou de lado até o que o material segura
        const dx = p[k] - o[k], dy = p[k + 1] - o[k + 1], dz = p[k + 2] - o[k + 2], d = dx * TMP.x + dy * TMP.y + dz * TMP.z, tx = dx - TMP.x * d, ty = dy - TMP.y * d, tz = dz - TMP.z * d, l = Math.hypot(tx, ty, tz); if (l < 1e-7) continue; const q = Math.min(1, (materia(TMP.s.feito).atrito * (0.0028 + n * 0.8)) / l); p[k] -= tx * q; p[k + 1] -= ty * q; p[k + 2] -= tz * q; if (d > 0) { o[k] += TMP.x * d; o[k + 1] += TMP.y * d; o[k + 2] += TMP.z * d; }
      }
    }
  }

  // ── Das bolinhas para os ossos ──
  // Posição de cada parte no espaço do boneco, entre o passo anterior e o atual
  le(k) { const { p, a: A, cy, sy, s } = this, R = this.b.root.position, V = (this.v ??= Array.from({ length: N }, () => new THREE.Vector3())); for (let i = 0; i < N; i++) { const j = i * 3, x = A[j] + (p[j] - A[j]) * k - R.x, y = A[j + 1] + (p[j + 1] - A[j + 1]) * k - R.y, z = A[j + 2] + (p[j + 2] - A[j + 2]) * k - R.z; V[i].set((x * cy - z * sy) / s, y / s, (x * sy + z * cy) / s); } return V; }
  quadro(lado, alto, out) { const y = b.copy(alto).normalize(), x = a.copy(lado).addScaledVector(y, -lado.dot(y)).normalize(); c.crossVectors(x, y); return out.setFromRotationMatrix(m4.makeBasis(x, y, c)); }
  quadros(V) {
    const F = (this.F ??= { bacia: new THREE.Quaternion(), peito: new THREE.Quaternion(), cabeca: new THREE.Quaternion() }), S = (i, j) => new THREE.Vector3().subVectors(V[i], V[j]);
    this.quadro(S(QE, QD), S(MEIO, PELVE), F.bacia); this.quadro(S(OE, OD), S(NUCA, MEIO), F.peito); this.quadro(S(OE, OD), S(CABECA, NUCA), F.cabeca); return F;
  }
  memoria() { // como cada osso estava em relação às bolinhas na hora da queda
    const V = this.le(1), F = this.quadros(V), B = this.b.bones, q = (n) => B[n].userData.q, M = (this.m = {}), rel = (f, n) => f.clone().invert().multiply(q(n)); M.hips = rel(F.bacia, 'hips'); M.spine = [rel(F.bacia, 'spine'), rel(F.peito, 'spine')]; M.chest = rel(F.peito, 'chest'); M.neck = [rel(F.peito, 'neck'), rel(F.cabeca, 'neck')]; M.head = rel(F.cabeca, 'head');
    this.membros = []; for (const [s, o, cot, mao, qd, jo, pe] of [['L', OE, CE, ME, QE, JE, PE], ['R', OD, CD, MD, QD, JD, PD]]) for (const [pai, n, i, j] of [['chest', 'upper' + s, o, cot], ['upper' + s, 'fore' + s, cot, mao], ['hips', 'thigh' + s, qd, jo], ['thigh' + s, 'shin' + s, jo, pe]]) { const P = q(pai).clone().invert(); this.membros.push({ pai, n, i, j, d0: new THREE.Vector3().subVectors(V[j], V[i]).normalize().applyQuaternion(P), q0: P.multiply(q(n)), q: new THREE.Quaternion() }); }
    M.ponta = [['fore', 'hand'], ['shin', 'foot']].flatMap(([p, n]) => ['L', 'R'].map((s) => [p + s, n + s, q(p + s).clone().invert().multiply(q(n + s))]));
  }
  /** Veste os ossos. alfa: quanto do passo atual já passou */
  aplica(alfa = 1) {
    if (this.pronto && this.parado && !this.mudou) return; if (this.parado) { alfa = 1; this.mudou = false; } this.pronto = true;
    const { b: B, m: M, a: A, p } = this, R = B.root.position, k = (j) => A[j] + (p[j] - A[j]) * alfa; R.set(k(0), k(1) - 0.9 * this.s, k(2)); const V = this.le(alfa), F = this.quadros(V), Q = (f, m) => q1.copy(f).multiply(m);
    B.bones.hips.position.copy(V[PELVE]); B.set('hips', Q(F.bacia, M.hips)); q2.copy(F.peito).multiply(M.spine[1]); B.set('spine', Q(F.bacia, M.spine[0]).slerp(q2, 0.5)); B.set('chest', Q(F.peito, M.chest)); q2.copy(F.cabeca).multiply(M.neck[1]); B.set('neck', Q(F.peito, M.neck[0]).slerp(q2, 0.5)); B.set('head', Q(F.cabeca, M.head));
    for (const e of this.membros) { const P = B.bones[e.pai].userData.q; a.subVectors(V[e.j], V[e.i]).normalize().applyQuaternion(q2.copy(P).invert()); q2.setFromUnitVectors(e.d0, a); B.set(e.n, q1.copy(P).multiply(q2).multiply(e.q0)); }
    for (const [pai, n, r] of M.ponta) B.set(n, q1.copy(B.bones[pai].userData.q).multiply(r));
  }
}
const DOBRA = [[QE, QD, PELVE, MEIO, [[QE, JE, PE], [QD, JD, PD]], 1], [OE, OD, MEIO, NUCA, [[OE, CE, ME], [OD, CD, MD]], -1]].map(([e, d, u0, u1, L, s]) => [e * 3, d * 3, u0 * 3, u1 * 3, L.map((l) => l.map((i) => i * 3)), s]);
