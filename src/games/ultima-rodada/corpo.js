import * as THREE from 'three';
import { clamp, damp, lerp } from '../../shared/util.js';
import { v3 } from '../../shared/esqueleto.js';
import { Boneco, montar } from '../../shared/boneco.js';
import { colete, coleteLeve, fones, vestir } from './equipa.js';
import { buildGun, GUN_INFO } from './models.js';

// Gente de verdade com farda, colete e fone. Cada time tem três rostos; a malha de cada um é montada uma vez só
const ROSTOS = [
  { tom: 0.46, etnia: [0.6, 0.35, 0.05], idade: 0.22, forte: 0.5, barba: 'cheia', fio: 0.55, corCabelo: '#1a1512', olhos: '#4a3420', tracos: { mandibula: 0.55, serio: 0.35, rosto_quadrado: 0.3 } },
  { tom: 0.86, etnia: [0.1, 0.9, 0], idade: 0.3, forte: 0.65, barba: 'cavanhaque', fio: 0.4, corCabelo: '#100d0c', olhos: '#3a2416', tracos: { mandibula: 0.35, serio: 0.3, labio: 0.3 } },
  { tom: 0.2, etnia: [0.95, 0.05, 0], idade: 0.42, forte: 0.4, barba: 'rala', fio: 0.4, corCabelo: '#54371f', olhos: '#4c7186', tracos: { mandibula: 0.45, serio: 0.4, nariz_comprido: 0.3 } },
];
const TIME = {
  mare: { farda: { corBlusa: '#66705a', corBlusa2: '#39463a', corBaixo: '#6d6a52', corBaixo2: '#3f4a3a', corPes: '#4a3a2a', corCabeca: '#4a5647' }, cabeca: [{ cabeca: 'bone' }, { cabeca: 'boneTras' }, { cabeca: 'nada', cabelo: 'penteado', oculos: true }], colete: { colete: '#59604c', fita: '#444a3a', time: '#1f8d86', nome: 'MARÉ' } },
  brasa: { farda: { corBlusa: '#8a6b4c', corBlusa2: '#5a4130', corBaixo: '#75614a', corBaixo2: '#4a3a2e', corPes: '#2c2420', corCabeca: '#4b3526' }, cabeca: [{ cabeca: 'boneTras', oculos: true }, { cabeca: 'nada', cabelo: 'curto' }, { cabeca: 'bone' }], colete: { colete: '#5c4d3f', fita: '#46392e', time: '#d8562a', nome: 'BRASA' } },
};
const prontos = {};
export function loadBodies() {
  if (prontos.mare) return;
  for (const t of ['mare', 'brasa']) prontos[t] = ROSTOS.map((r, i) => {
    const look = { ...r, sexo: 'm', peso: 0, cabelo: 'curto', sobrancelha: 1, blusa: 'social', estampa: 0, baixo: 'calca', camo: true, folga: 0, pes: 'bota', luvas: true, altura: [1.0, 1.02, 0.985][i], ...TIME[t].farda, ...TIME[t].cabeca[i] };
    return { look, corpo: montar(look), kit: null };
  });
}
export function soltarCorpos() { for (const l of Object.values(prontos)) for (const p of l) { for (const g of [p.corpo.perto, p.corpo.longe, ...(p.kit || [])]) g?.dispose(); p.kit = null; } delete prontos.mare; delete prontos.brasa; }

const q2 = new THREE.Quaternion(), X = v3(1, 0, 0);

// Queda: joelhos cedem, tronco tomba e os membros soltam. Vale para qualquer Boneco já posado
export function tombar(b, d, dir) {
  const k = d * d * (3 - 2 * d), kn = Math.sin(Math.min(1, d * 1.6) * Math.PI * 0.5), e = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  const h = b.bones.hips;
  h.position.y = lerp(h.position.y, 0.13, k); h.position.z += dir * 0.35 * k;
  const S = (n, q, w = k) => { const c = b.bones[n].userData.q.clone().slerp(q, w); b.set(n, c); };
  S('hips', e(dir * 1.5, 0.25, 0.1)); S('spine', e(dir * 1.53, 0.2, 0.05)); S('chest', e(dir * 1.52, 0.12, -0.04)); S('neck', e(dir * 1.45, 0.3, 0.1)); S('head', e(dir * 1.42, 0.6, 0.15));
  S('thighL', e(dir * 1.35 - 0.3 * kn, 0.2, 0.22)); S('shinL', e(dir * 1.35 + 0.55 * kn, 0.2, 0.1)); S('footL', e(dir * 1.2, 0.5, 0.2));
  S('thighR', e(dir * 1.5, -0.2, -0.16)); S('shinR', e(dir * 1.55 + 0.1, -0.2, -0.1)); S('footR', e(dir * 1.2, -0.5, -0.2));
  S('upperL', e(dir * 1.5, 0, 0.85)); S('foreL', e(dir * 1.5, 0.2, 0.35)); S('handL', e(dir * 1.4, 0.2, 0.2)); S('upperR', e(dir * 1.5, 0, -0.5)); S('foreR', e(dir * 1.52, 0, -1.15)); S('handR', e(dir * 1.5, 0, -1.1));
  return k;
}

export class Corpo extends Boneco {
  constructor(team, scene, looks = null, n = 0) {
    const l = prontos[team], p = l[n % l.length];
    super(p.look, 'dois', p.corpo);
    this.looks = looks;
    if (p.kit) { colete(this, null, p.kit); fones(this, p.kit[2]); } else { colete(this, TIME[team].colete); p.kit = [...this.colete.map((m) => m.geometry), fones(this).geometry]; }
    this.colete.push(vestir(this, null, this.colete[0].material, 0, (p.kit[3] ??= coleteLeve(this, TIME[team].colete)))); this.lod(20);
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
  /** s: { speed, vx, vz (no espaço do corpo), crouch, ground, vy, pitch, dead, fallDir, reload (0-1), since } */
  update(dt, s) {
    const e = (x, y, z, o = 'YXZ') => q2.setFromEuler(new THREE.Euler(x, y, z, o)).clone();
    this.crouch = s.crouch;
    this.air = damp(this.air, s.ground ? 0 : 1, 14, dt);
    if (s.ground && !this.wasGround) this.dip = 0.09;
    this.wasGround = s.ground;
    this.dip = damp(this.dip, 0, 9, dt);
    this.breath += dt * 1.5; this.t += dt;
    const run = clamp(s.speed / 5.2, 0, 1), c = this.crouch, d = this.dead = s.dead;
    this.legDir.x = damp(this.legDir.x, s.vx, 12, dt); this.legDir.z = damp(this.legDir.z, s.vz, 12, dt);
    const stride = lerp(0.62, 1.35, run) * (1 - c * 0.3);
    this.phase += (s.speed * dt) / (stride * 1.15);
    const ph = this.phase * Math.PI, mv = Math.min(1, s.speed / 1.2), dl = Math.hypot(this.legDir.x, this.legDir.z) || 1, dx = this.legDir.x / dl, dz = this.legDir.z / dl;
    // Quadril gira para onde anda, o tronco continua mirando
    const want = mv * clamp(Math.atan2(dx, Math.abs(dz) + 0.001) * (dz >= -0.2 ? 1 : -1), -0.75, 0.75);
    this.hipYaw = damp(this.hipYaw, want + 0.28 * (1 - mv * 0.6), 10, dt);
    this.lean = damp(this.lean, dz * run * 0.16, 8, dt);
    const alive = 1 - d, hy = this.q0 + lerp(0.93, 0.56, c) - this.dip - Math.abs(Math.sin(ph)) * 0.035 * run + this.air * 0.02;
    const hips = this.bones.hips;
    hips.position.set(Math.sin(ph) * 0.018 * mv, hy, this.qz - 0.03 - c * 0.07);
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
      const f = v3(stanceX + dx * -sw * reach, this.pe0 + lift * lerp(0.05, 0.2, run) * mv, stanceZ - 0.03 + dz * -sw * reach);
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
    // Mãos fechadas na arma: punho, guarda-mão ou carregador
    const D = (x, y, z) => v3(x, y, z).applyQuaternion(this.gun.quaternion).normalize();
    this.mao('R', D(-0.1, -0.15, -1), D(1, 0.15, 0)); this.dedos('R', 1.2 * alive + 0.3 * d);
    this.mao('L', knife ? v3(-0.2, 0.2, 1).normalize() : pistol ? D(0.25, 0.1, -1) : D(0.45, 0.45, -0.8), knife ? v3(1, 0.3, 0.1).normalize() : pistol ? D(-1, 0.1, 0) : D(-0.5, -0.8, 0.1)); this.dedos('L', knife ? 0.7 : 0.95 * alive + 0.3 * d);
    this.rosto(dt, { sono: d * 1.2 });

    if (d > 0) this.collapse(d, s.fallDir || 1);
    this.gun.visible = true;
  }
  collapse(d, dir) {
    const k = tombar(this, d, dir);
    this.gun.position.lerp(v3(-0.55, 0.05, 0.3 + dir * 0.3), k);
    this.gun.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 2.2, 1.5, 'YXZ')), k);
  }
  lod(d) { super.lod(d); if (this.colete?.[2]) { this.colete[0].visible = this.colete[1].visible = this.perto.visible; this.colete[2].visible = this.longe.visible; } }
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
    this.lod(cam.distanceTo(f.pos) * Boneco.zoom);
  }
  dispose() { this.gun.clear(); super.dispose(); }
}
