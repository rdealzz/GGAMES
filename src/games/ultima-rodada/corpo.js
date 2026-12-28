import * as THREE from 'three';
import { clamp, damp, lerp } from '../../shared/util.js';
import { clothMaterial, dress, loadMeshes } from '../../shared/malha.js';
import url from '../../assets/malhas/combatente.bin?url';
import { buildGun, GUN_INFO } from './models.js';

// Mesmas medidas de tools/esculpir.mjs. Frente em +Z.
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const J = { hips: [null, 0, 0.96, 0], spine: ['hips', 0, 1.08, 0], chest: ['spine', 0, 1.24, 0], neck: ['chest', 0, 1.48, -0.01], head: ['neck', 0, 1.56, 0], upperL: ['chest', 0.18, 1.43, -0.01], foreL: ['upperL', 0.357, 1.207, -0.01], handL: ['foreL', 0.515, 1.007, 0.01], thighL: ['hips', 0.095, 0.93, 0], shinL: ['thighL', 0.108, 0.505, 0.012], footL: ['shinL', 0.115, 0.09, -0.02] };
const ORDER = ['hips', 'spine', 'chest', 'neck', 'head', 'upperL', 'foreL', 'handL', 'thighL', 'shinL', 'footL', 'upperR', 'foreR', 'handR', 'thighR', 'shinR', 'footR'];
for (const n of ['upper', 'fore', 'hand', 'thigh', 'shin', 'foot']) { const [p, x, y, z] = J[n + 'L']; J[n + 'R'] = [p.replace(/L$/, 'R'), -x, y, z]; }
const rest = (n) => v3(J[n][1], J[n][2], J[n][3]);

let geos = null;
const mats = {}, dressed = {};
export async function loadBodies() {
  const g = await loadMeshes(url);
  geos = g;
  for (const t of ['mare', 'brasa']) dressed[t] = [dress(g.soldier, t), dress(g.soldierFar, t)];
}

const A = v3(), B = v3(), C = v3(), D = v3(), E = v3(), m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const X = v3(1, 0, 0), Y = v3(0, 1, 0);
// Rotação que leva a base (direção, dobra) de repouso para a nova
function basis(dir, pole, out) {
  const y = A.copy(dir).normalize(), x = B.crossVectors(y, pole).normalize(), z = C.crossVectors(x, y);
  return out.setFromRotationMatrix(m4.makeBasis(x, y, z));
}

export class Corpo {
  constructor(team, scene, looks = null) {
    this.looks = looks;
    this.root = new THREE.Group();
    this.bones = {};
    for (const n of ORDER) {
      const b = (this.bones[n] = new THREE.Bone()), [p] = J[n];
      b.position.copy(rest(n));
      if (p) { b.position.sub(rest(p)); this.bones[p].add(b); } else this.root.add(b);
      b.userData.q = new THREE.Quaternion();
    }
    const skel = new THREE.Skeleton(ORDER.map((n) => this.bones[n]));
    this.root.updateMatrixWorld(true);
    skel.calculateInverses();
    mats[0] ??= clothMaterial();
    this.lods = dressed[team].map((g, i) => {
      const m = new THREE.SkinnedMesh(g, mats[0]);
      m.bind(skel, new THREE.Matrix4());
      m.boundingSphere = new THREE.Sphere(v3(0, 0.95, 0), 1.35);
      m.receiveShadow = true;
      this.root.add(m);
      return m;
    });
    this.lods[1].castShadow = true;
    // A sombra sempre usa a versão leve; de perto, ela some só para a câmera
    this.shadow = new THREE.SkinnedMesh(dressed[team][1], new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.shadow.bind(skel, new THREE.Matrix4());
    this.shadow.boundingSphere = this.lods[0].boundingSphere;
    this.shadow.castShadow = true;
    this.root.add(this.shadow);
    this.chain = {};
    for (const s of ['L', 'R']) for (const [k, a, b, c, pole] of [['arm', 'upper', 'fore', 'hand', [0, 0, -1]], ['leg', 'thigh', 'shin', 'foot', [0, 0, 1]]]) {
      const pa = rest(a + s), pb = rest(b + s), pc = rest(c + s), P = v3(...pole);
      this.chain[k + s] = { a: a + s, b: b + s, c: c + s, l1: pa.distanceTo(pb), l2: pb.distanceTo(pc), r1: basis(D.subVectors(pb, pa), P, new THREE.Quaternion()).clone().invert(), r2: basis(D.subVectors(pc, pb), P, new THREE.Quaternion()).clone().invert() };
    }
    this.gun = new THREE.Group();
    this.root.add(this.gun);
    this.phase = 0; this.crouch = 0; this.air = 0; this.lean = 0; this.recoil = 0; this.dead = 0; this.dip = 0; this.hipYaw = 0; this.breath = Math.random() * 6; this.legDir = v3();
    scene.add(this.root);
  }
  setGun(id) {
    if (this.gunId === id) return;
    this.gunId = id;
    this.gun.clear();
    this.gun.add(buildGun(id, true, this.looks?.(id)));
  }
  // Orientação global → local do osso
  set(n, q) {
    const b = this.bones[n], p = J[n][0];
    b.userData.q.copy(q);
    if (p) b.quaternion.copy(this.bones[p].userData.q).invert().multiply(q); else b.quaternion.copy(q);
  }
  where(n, out) { // posição da junta no espaço do corpo
    const p = J[n][0];
    if (!p) return out.copy(this.bones[n].position);
    const off = this.bones[n].position, pq = this.bones[p].userData.q;
    const o = this.where(p, v3());
    return out.copy(off).applyQuaternion(pq).add(o);
  }
  ik(k, target, pole) {
    const c = this.chain[k], a = this.where(c.a, D.clone()), to = v3().subVectors(target, a), L = clamp(to.length(), 0.08, (c.l1 + c.l2) * 0.998);
    to.normalize();
    const cs = clamp((c.l1 * c.l1 + L * L - c.l2 * c.l2) / (2 * c.l1 * L), -1, 1), side = v3().copy(pole).addScaledVector(to, -pole.dot(to)).normalize();
    const mid = v3().copy(a).addScaledVector(to, c.l1 * cs).addScaledVector(side, c.l1 * Math.sqrt(1 - cs * cs)), end = v3().copy(a).addScaledVector(to, L);
    this.set(c.a, basis(v3().subVectors(mid, a), side, q1).multiply(c.r1).clone());
    this.set(c.b, basis(v3().subVectors(end, mid), side, q1).multiply(c.r2).clone());
  }

  /** s: { speed, vx, vz (no espaço do corpo), crouch, ground, vy, pitch, dead, fallDir, reload (0-1), since } */
  update(dt, s) {
    const e = (x, y, z, o = 'YXZ') => q2.setFromEuler(new THREE.Euler(x, y, z, o)).clone();
    this.crouch = s.crouch;
    this.air = damp(this.air, s.ground ? 0 : 1, 14, dt);
    if (s.ground && !this.wasGround) this.dip = 0.09;
    this.wasGround = s.ground;
    this.dip = damp(this.dip, 0, 9, dt);
    this.breath += dt * 1.5;
    const run = clamp(s.speed / 5.2, 0, 1), c = this.crouch, d = this.dead = s.dead;
    this.legDir.x = damp(this.legDir.x, s.vx, 12, dt); this.legDir.z = damp(this.legDir.z, s.vz, 12, dt);
    const stride = lerp(0.62, 1.35, run) * (1 - c * 0.3);
    this.phase += (s.speed * dt) / (stride * 1.15);
    const ph = this.phase * Math.PI, mv = Math.min(1, s.speed / 1.2), dl = Math.hypot(this.legDir.x, this.legDir.z) || 1, dx = this.legDir.x / dl, dz = this.legDir.z / dl;
    // Quadril gira para onde anda, o tronco continua mirando
    const want = mv * clamp(Math.atan2(dx, Math.abs(dz) + 0.001) * (dz >= -0.2 ? 1 : -1), -0.75, 0.75);
    this.hipYaw = damp(this.hipYaw, want + 0.28 * (1 - mv * 0.6), 10, dt);
    this.lean = damp(this.lean, dz * run * 0.16, 8, dt);
    const alive = 1 - d, hy = lerp(0.93, 0.56, c) - this.dip - Math.abs(Math.sin(ph)) * 0.035 * run + this.air * 0.02;
    const hips = this.bones.hips;
    hips.position.set(Math.sin(ph) * 0.018 * mv, hy, -0.03 - c * 0.07);
    this.set('hips', e(this.lean * 0.6 + c * 0.12, this.hipYaw + Math.sin(ph) * 0.1 * run, Math.sin(ph) * 0.03 * mv));
    const aim = s.pitch, bl = 0.4;
    this.set('spine', e(this.lean + c * 0.3 - aim * 0.2 + 0.05, this.hipYaw * 0.5 + bl * 0.4, 0));
    this.set('chest', e(this.lean + c * 0.24 - aim * 0.42 + 0.1 + Math.sin(this.breath) * 0.008, bl, -Math.sin(ph) * 0.02 * mv));
    this.set('neck', e(this.lean * 0.4 + 0.1 - aim * 0.6, 0.18, -0.03));
    this.set('head', e(-aim * 0.92 + 0.02, 0.02, -0.07));

    // Pernas: cada pé segue um alvo no chão
    for (const [k, sg, off] of [['L', 1, 0], ['R', -1, Math.PI]]) {
      const p = ph + off, sw = Math.cos(p), lift = Math.max(0, Math.sin(p));
      const reach = stride * 0.36 * mv, stanceX = sg * lerp(0.115, 0.15, c), stanceZ = (sg > 0 ? 0.13 : -0.12) * (1 - mv * 0.8) + (c * (sg > 0 ? 0.14 : -0.2)) * (1 - mv * 0.6);
      const f = v3(stanceX + dx * -sw * reach, 0.09 + lift * lerp(0.05, 0.2, run) * mv, stanceZ - 0.03 + dz * -sw * reach);
      if (this.air > 0.01) f.lerp(v3(sg * 0.12, hy - lerp(0.62, 0.74, sg > 0 ? 0 : 1) + (c * 0.2), sg > 0 ? 0.16 : -0.2), this.air * 0.9);
      this.ik('leg' + k, f, v3(sg * 0.18 + Math.sin(this.hipYaw) * 0.5, 0, 1));
      const push = Math.max(0, -Math.cos(p + 0.7)) * mv * run * lerp(0, 0.75, lift + 0.2) + this.air * 0.5 + (c && sg < 0 ? c * 0.6 * (1 - mv) : 0);
      this.set('foot' + k, e(push, this.hipYaw * 0.7 + sg * 0.16, 0));
    }

    // Arma apoiada no ombro direito; as mãos buscam o punho e o guarda-mão
    const info = GUN_INFO[this.gunId] || GUN_INFO.falcao, pistol = info.hold === 'pistol', knife = info.hold === 'knife';
    this.recoil = s.since < 0.07 ? 1 : damp(this.recoil, 0, 16, dt);
    const head = this.where('head', v3());
    const gp = pistol ? v3(-0.035, -0.115, 0.47) : knife ? v3(-0.16, -0.28, 0.36) : v3(-0.085, -0.145, 0.255);
    gp.z -= this.recoil * 0.035;
    gp.y += Math.sin(ph * 2) * 0.008 * mv;
    gp.applyQuaternion(q2.setFromAxisAngle(X, -aim)).add(head);
    const rl = Math.sin(Math.PI * clamp(s.reload, 0, 1));
    this.gun.position.copy(gp);
    this.gun.quaternion.setFromEuler(new THREE.Euler(aim - this.recoil * 0.03 + rl * 0.25, Math.PI + rl * 0.25, rl * -0.35 + 0.04, 'YXZ'));
    const G = (x, y, z) => v3(x, y, z).applyQuaternion(this.gun.quaternion).add(gp);
    const rt = G(0.02, -0.075, 0.085), lt = knife ? v3(0.18, -0.42, 0.24).add(head) : pistol ? G(-0.045, -0.095, 0.055) : G(-0.03, info.front[0] - 0.055, info.front[1] + 0.05);
    if (rl > 0 && !knife) lt.lerp(G(-0.03, -0.2 - rl * 0.12, info.mag + 0.05), Math.min(1, rl * 1.6));
    this.ik('armR', rt, v3(-0.62, -0.8, -0.25));
    this.ik('armL', lt, v3(0.55, -0.85, -0.1));
    // Mãos acompanham a arma
    const gd = v3(0, -0.25, -1).applyQuaternion(this.gun.quaternion);
    const hr = (side, fwd, up) => { const dir = v3(side * 0.62, -0.785, 0), F = v3(0, 0, 1); basis(dir, F, q1); const r = q1.clone().invert(); basis(fwd, up, q1); return q1.clone().multiply(r); };
    this.set('handR', hr(-1, gd, v3(0, 1, 0).applyQuaternion(this.gun.quaternion)));
    this.set('handL', hr(1, knife ? v3(-0.2, 0.3, 1) : v3(0.35, 0.35, -1).applyQuaternion(this.gun.quaternion), v3(1, 0.2, 0.1).applyQuaternion(this.gun.quaternion)));

    if (d > 0) this.collapse(d, s.fallDir || 1);
    this.gun.visible = true;
  }
  // Queda: joelhos cedem, tronco tomba e os membros soltam
  collapse(d, dir) {
    const k = d * d * (3 - 2 * d), kn = Math.sin(Math.min(1, d * 1.6) * Math.PI * 0.5), e = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    const h = this.bones.hips;
    h.position.y = lerp(h.position.y, 0.13, k); h.position.z += dir * 0.35 * k;
    const S = (n, q, w = k) => { const c = this.bones[n].userData.q.clone().slerp(q, w); this.set(n, c); };
    S('hips', e(dir * 1.5, 0.25, 0.1)); S('spine', e(dir * 1.53, 0.2, 0.05)); S('chest', e(dir * 1.52, 0.12, -0.04)); S('neck', e(dir * 1.45, 0.3, 0.1)); S('head', e(dir * 1.42, 0.6, 0.15));
    S('thighL', e(dir * 1.35 - 0.3 * kn, 0.2, 0.22)); S('shinL', e(dir * 1.35 + 0.55 * kn, 0.2, 0.1)); S('footL', e(dir * 1.2, 0.5, 0.2));
    S('thighR', e(dir * 1.5, -0.2, -0.16)); S('shinR', e(dir * 1.55 + 0.1, -0.2, -0.1)); S('footR', e(dir * 1.2, -0.5, -0.2));
    S('upperL', e(dir * 1.5, 0, 0.85)); S('foreL', e(dir * 1.5, 0.2, 0.35)); S('handL', e(dir * 1.4, 0.2, 0.2)); S('upperR', e(dir * 1.5, 0, -0.5)); S('foreR', e(dir * 1.52, 0, -1.15)); S('handR', e(dir * 1.5, 0, -1.1));
    this.gun.position.lerp(v3(-0.55, 0.05, 0.3 + dir * 0.3), k);
    this.gun.quaternion.slerp(e(0, 2.2, 1.5), k);
  }
  lod(dist) {
    const near = dist < 9;
    this.lods[0].visible = near; this.lods[1].visible = !near; this.shadow.visible = near;
  }
  // Copia o estado do combatente para o corpo
  follow(f, dt, cam) {
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw), v = f.vel;
    if (this.life !== f.lives) { this.life = f.lives; f.fall = 0; }
    f.fall = f.alive ? 0 : Math.min(1, f.fall + dt * 1.7);
    this.root.position.copy(f.pos);
    this.root.rotation.y = f.yaw + Math.PI;
    this.setGun(f.gun.id);
    const k = f.alive ? 1 : 0;
    this.update(dt, { speed: k * Math.hypot(v.x, v.z), vx: k * (-c * v.x + s * v.z), vz: k * (-s * v.x - c * v.z), crouch: f.crouch, ground: f.ground, vy: v.y, pitch: f.pitch, dead: f.fall, fallDir: f.fallDir, reload: f.reloading ? 1 - f.reloading / f.weapon.reload : 0, since: f.sinceShot });
    this.lod(cam.distanceTo(f.pos));
  }
  dispose() { this.root.removeFromParent(); this.lods[0].skeleton.dispose(); }
}
