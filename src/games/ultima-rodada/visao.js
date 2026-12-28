import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../shared/util.js';
import { canvasTexture } from '../../shared/textures.js';
import { GUN_INFO, MIRA, PIVOT, RING, buildView } from './models.js';
import { inv } from './skins.js';

// Mola amortecida: dá peso à arma
class Spring {
  constructor(k, c) { Object.assign(this, { k, c, x: 0, v: 0 }); }
  step(dt, to = 0) { for (let i = 0; i < 2; i++) { const h = dt / 2; this.v += ((to - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; }
}
const REST = { rifle: [0.105, -0.142, -0.27], pistol: [0.085, -0.118, -0.4], knife: [0.1, -0.125, -0.34] };
export const sua = (t) => t * t * (3 - 2 * t);
const seg = (t, a, b) => smoothstep(a, b, t);

export class Visao {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
    this.root = new THREE.Group();
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.fill = new THREE.HemisphereLight(0xffffff, 0x8a7a68, 1);
    this.scene.add(this.root, this.sun, this.sun.target, this.fill);
    this.views = {};
    this.S = { kick: new Spring(420, 26), roll: new Spring(300, 20), sx: new Spring(190, 19), sy: new Spring(190, 19), dip: new Spring(170, 17), tilt: new Spring(90, 15), fwd: new Spring(110, 17) };
    this.bob = this.idle = 0; this.draw = 1; this.lit = 1; this.shot = 9;
    const tex = canvasTexture(256, 256, (x) => {
      const g = x.createRadialGradient(128, 128, 0, 128, 128, 126); g.addColorStop(0, '#fff'); g.addColorStop(0.18, '#ffe9b0'); g.addColorStop(0.45, 'rgba(255,150,50,.4)'); g.addColorStop(1, 'rgba(255,90,0,0)');
      x.fillStyle = g; x.translate(128, 128);
      for (let i = 0; i < 9; i++) { x.rotate(0.7 + (i % 3) * 0.13); x.beginPath(); x.ellipse(0, 0, 60 + (i % 4) * 22, 13 + (i % 3) * 5, 0, 0, 7); x.fill(); }
    }, false);
    this.flashMat = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(9, 6.5, 4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.flash = new THREE.Sprite(this.flashMat);
  }
  // Monta tudo antes da partida para não travar na primeira troca
  prepare() { this.views = {}; this.id = null; for (const id of Object.keys(GUN_INFO)) this.get(id, mine(id)); }
  aquece(r) { const l = [...this.root.children]; for (const v of Object.values(this.views)) this.root.add(v); const F = this.flash, vis = F.visible; F.visible = true; F.frustumCulled = false; this.root.add(F); r.render(this.scene, this.cam); F.visible = vis; this.root.clear(); for (const o of l) this.root.add(o); }
  get(id, look) { return (this.views[[id, look.skin, look.knife]] ??= buildView(id, look)); }
  inspect() { if (this.shot > 0.3) this.look = 0; }
  use(map) {
    this.map = map;
    this.scene.environment = map.scene.environment;
    this.scene.environmentIntensity = map.theme.ambient * 0.9;
    this.fill.intensity = map.theme.night ? 1.1 : 1.5; this.fill.color.set(map.theme.night ? '#9fb6e6' : '#ffffff');
    this.sun.color.set(map.theme.sunColor);
    this.sunDir = new THREE.Vector3(...map.theme.sun).normalize();
  }
  set(id, look) {
    const v = this.get(id, look);
    if (this.view === v && this.root.children.includes(v)) return;
    this.id = id; this.view = v; this.info = GUN_INFO[id]; this.knife = look.knife;
    this.root.clear(); this.root.add(v, this.flash);
    this.flash.position.set(0, this.info.eject[1] || 0.05, this.info.muzzle - 0.05);
    this.equip();
  }
  equip() { this.draw = 1; this.shot = 9; this.since = 0; this.look = 99; }
  fire(w, heavy) {
    this.shot = 0; this.look = 99;
    const S = this.S;
    if (w.melee) { this.heavy = heavy; this.side = -(this.side || 1); return; }
    const p = clamp(w.kick * 48, 0.5, 2.2);
    S.kick.v += 1.35 * p; S.roll.v += (Math.random() - 0.5) * 1.6 * p; S.sx.v += (Math.random() - 0.5) * 0.25 * p;
    this.flash.material.rotation = Math.random() * 6; this.flash.scale.setScalar(0.13 + Math.random() * 0.1);
  }
  land(v) { this.S.dip.v -= Math.min(1.1, v * 0.11); }
  jump() { this.S.dip.v += 0.35; }

  update(dt, f, dx, dy, camera, light) {
    this.set(f.gun.id, f.gun.pintura ? { skin: f.gun.pintura } : f.isPlayer || !f.skins ? mine(f.gun.id) : f.skins(f.gun.id));
    const S = this.S, w = f.weapon, info = this.info, U = this.view.userData, sp = Math.hypot(f.vel.x, f.vel.z), run = clamp(sp / 5.2, 0, 1);
    this.shot += dt; this.since += dt; this.look += dt; if (f.reloading || f.ads > 0.02) this.look = 99; this.idle += dt; this.draw = damp(this.draw, 0, 7.5, dt);
    if (f.ground) this.bob += sp * dt * 1.8;
    this.amp = damp(this.amp || 0, f.ground ? run : run * 0.15, 10, dt);
    const a = this.amp * (1 - f.crouch * 0.4), b = this.bob, c = Math.cos(f.yaw), s = Math.sin(f.yaw), side = f.vel.x * c - f.vel.z * s, fwd = -f.vel.x * s - f.vel.z * c;
    const kick = S.kick.step(dt), roll = S.roll.step(dt), e = sua(f.isPlayer ? f.ads : 0), solta = 1 - e * 0.93, sx = S.sx.step(dt, clamp(-dx * 0.0013 / Math.max(dt * 60, 0.3), -0.055, 0.055)) * solta, sy = S.sy.step(dt, clamp(dy * 0.0011 / Math.max(dt * 60, 0.3), -0.045, 0.045)) * solta, dip = S.dip.step(dt, f.ground ? 0 : clamp(-f.vel.y * 0.006, -0.035, 0.035)), tilt = S.tilt.step(dt, clamp(side * 0.011, -0.06, 0.06)), push = S.fwd.step(dt, clamp(fwd * 0.0022, -0.014, 0.014));
    const R = REST[info.hold], breathe = Math.sin(this.idle * 1.7) * 0.0016, d = this.draw, T = this.shot, melee = info.hold === 'knife';
    // Facada: puxa para trás, corta rápido e volta
    const cut = melee && T < 0.8 ? (this.heavy ? { a: seg(T, 0, 0.13) * (1 - seg(T, 0.13, 0.22)), b: seg(T, 0.12, 0.2) * (1 - seg(T, 0.38, 0.8)) } : { a: seg(T, 0, 0.07) * (1 - seg(T, 0.07, 0.15)), b: seg(T, 0.06, 0.14) * (1 - seg(T, 0.2, 0.46)) }) : { a: 0, b: 0 }, q = this.side || 1;
    this.root.position.set(R[0] + Math.cos(b) * 0.0085 * a + sx * 0.32 - side * 0.0012 - (this.heavy ? 0.07 : 0.17 * q) * cut.b + cut.a * 0.05 * q, R[1] - Math.abs(Math.sin(b)) * 0.0105 * a + breathe + dip * 0.7 + sy * 0.25 - d * 0.24 - f.crouch * 0.008 + cut.a * 0.05 + cut.b * (this.heavy ? 0.05 : 0.02), R[2] + kick * 0.62 + push + cut.a * 0.06 - cut.b * (this.heavy ? 0.24 : 0.14));
    this.root.rotation.set(kick * 0.62 + sy * 0.9 - d * 0.75 + dip * 0.9 + Math.sin(b * 2) * 0.004 * a + cut.a * 0.35 - cut.b * (this.heavy ? 0.85 : 0.35) - (melee ? 0.2 : 0), (melee ? 0.62 : 0.045) + sx * 0.85 + cut.b * (this.heavy ? 0.1 : 0.95 * q) - cut.a * 0.3 * q + Math.cos(b) * 0.007 * a, roll * 0.5 - tilt * 1.5 + sx * 0.7 + (melee ? 0.2 + cut.b * (this.heavy ? 0 : 0.95 * q) : 0) + Math.cos(b) * 0.012 * a, 'YXZ');

    if (e > 0 && !melee) { // arma no olho: a mira fica no centro exato da tela
      const M = MIRA[this.id], P = this.root.position, A = this.root.rotation, arco = Math.sin(e * Math.PI), pesa = 1 - e;
      P.set(lerp(P.x, Math.cos(b) * 0.0009 * a, e), lerp(P.y, -M.y - Math.abs(Math.sin(b)) * 0.0012 * a + breathe * 0.18 - d * 0.1 + dip * 0.06, e) - arco * 0.012, lerp(P.z, -M.d - M.z + kick * 0.5, e));
      A.set(lerp(A.x, kick * 0.045 - d * 0.5, e), lerp(A.y, 0, e), lerp(A.z, roll * 0.12 - tilt * 0.35, e) + arco * 0.07 * pesa);
    }
    this.cam.fov = lerp(54, MIRA[this.id]?.arma || 54, e); this.cam.updateProjectionMatrix();

    // Ferrolho: recua a cada tiro; trava aberto com o pente vazio
    const cyc = w.scope ? (this.shot > 0.35 && this.shot < 1.15 ? Math.sin(((this.shot - 0.35) / 0.8) * Math.PI) : 0) : Math.max(0, 1 - this.shot / 0.085) * (this.shot < 0.012 ? this.shot / 0.012 : 1);
    let bolt = cyc, magY = 0, magZ = 0, magR = 0, hx = 0, hy = 0, hz = 0, hr = 0;
    if (w.scope && cyc) { this.root.rotation.z += cyc * 0.22; this.root.rotation.x += cyc * 0.07; this.root.position.y -= cyc * 0.02; }
    if (!w.melee && f.gun.ammo === 0 && !f.reloading && info.hold === 'pistol') bolt = 1;
    if (f.reloading && !w.melee) {
      const t = clamp(1 - f.reloading / w.reload, 0, 1), H = U.left?.userData.home || new THREE.Vector3(), tilt2 = seg(t, 0, 0.14) * (1 - seg(t, 0.86, 1));
      const grab = seg(t, 0.02, 0.15), out = seg(t, 0.17, 0.32), back = seg(t, 0.4, 0.58), chg = seg(t, 0.62, 0.72), pull = seg(t, 0.74, 0.8) * (1 - seg(t, 0.82, 0.85)), home = seg(t, 0.86, 0.98);
      const gone = out * (1 - back), bump = Math.exp(-(((t - 0.585) / 0.018) ** 2));
      const pist = info.hold === 'pistol', mx = -0.004 - H.x, my = (pist ? -0.085 : -0.09) - H.y, mz = (pist ? 0.02 : info.mag + 0.02) - H.z;
      magY = -gone * 0.3; magZ = gone * 0.05; magR = gone * 0.35;
      hx = lerp(mx * grab, pist ? 0 : -0.035, chg); hy = lerp(my * grab + magY, (pist ? 0.055 : 0.03) - H.y, chg); hz = lerp(mz * grab + magZ, (pist ? 0.03 : info.eject[2] + 0.02) - H.z + pull * 0.045, chg);
      hr = grab * (1 - chg) * 0.25;
      hx *= 1 - home; hy *= 1 - home; hz *= 1 - home; hr *= 1 - home;
      bolt = Math.max(pull, pist && t < 0.8 && f.gun.ammo === 0 ? 1 : 0);
      this.root.rotation.x += tilt2 * 0.2 + bump * 0.05 - pull * 0.03; this.root.rotation.z += tilt2 * (0.34 - chg * 0.62 * (1 - home)); this.root.rotation.y += tilt2 * 0.13;
      this.root.position.y += tilt2 * 0.022 + bump * 0.012; this.root.position.x -= tilt2 * 0.02;
    }
    if (!melee && this.since > 0.16 && this.since < 0.5) bolt = Math.max(bolt, seg(this.since, 0.18, 0.28) * (1 - seg(this.since, 0.36, 0.42))); // engatilha ao sacar
    if (!melee) U.bolt.position.z = bolt * (info.hold === 'pistol' ? 0.034 : w.scope ? 0.075 : 0.042);
    if (!melee) { U.mag.position.set(0, magY, magZ); U.mag.rotation.x = magR; U.mag.visible = magY > -0.27; }
    if (U.left.userData.home) { U.left.position.copy(U.left.userData.home).add(TMP.set(hx, hy, hz)); U.left.rotation.x = hr; }
    this.flourish(U, melee, w);
    this.flash.visible = this.shot < 0.045 && !w.melee;

    // A luz do sol só bate na arma quando bate em quem segura
    this.lit = damp(this.lit, light, 7, dt);
    this.sun.intensity = this.map.theme.sunPower * this.lit;
    this.sun.position.copy(TMP.copy(this.sunDir).applyQuaternion(Q.copy(camera.quaternion).invert())).multiplyScalar(3);
    this.scene.environmentRotation.setFromQuaternion(Q); // reflexos acompanham para onde se olha
  }
  // Saque das facas e inspeção (F)
  flourish(U, melee, w) {
    const P = this.root.position, A = this.root.rotation, t = this.look, spin = (n, a, b, x) => n * TAU * (1 - seg(x, a, b)), g = U.gun;
    g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
    let turn = 0, py = -0.042, pz = 0.02, phi = 0, psi = 0;
    if (melee) {
      const s = this.since, k = this.knife;
      if (k === 'garra') { pz = RING.z; py = RING.y; turn = spin(-2, 0.05, 0.7, s); }
      else if (k === 'asa') { phi = lerp(Math.PI, -TAU, seg(s, 0.08, 0.62)); psi = lerp(0, -TAU, seg(s, 0.2, 0.78)); if (s > 0.9) phi = psi = 0; }
      else turn = spin(k === 'baioneta' ? -1 : 1, 0.06, 0.55, s);
      A.z += Math.sin(clamp(s / 0.7, 0, 1) * Math.PI) * 0.35;
      if (t < 4) {
        const a = seg(t, 0, 0.35) * (1 - seg(t, 3.5, 4)), b = seg(t, 1.7, 2.1) * (1 - seg(t, 3.4, 3.9));
        P.x -= a * 0.075; P.y += a * 0.045; P.z += a * 0.02; A.y += a * 0.5 - b * 1.9; A.x += a * 0.3 + Math.sin(t * 2.2) * 0.05 * a; A.z += -a * 0.35 + b * 0.55;
        if (k === 'garra') turn -= TAU * 3 * seg(t, 0.5, 1.5) + TAU * 2 * seg(t, 2.4, 3.2);
        else if (k === 'asa') { phi -= TAU * (seg(t, 0.35, 0.95) + seg(t, 1.05, 1.6) + seg(t, 2.4, 3.1)); psi -= TAU * (seg(t, 0.45, 1.05) + seg(t, 1.15, 1.7) + seg(t, 2.55, 3.25)); }
        else turn += TAU * seg(t, 2.5, 3.1);
      }
      if (k === 'asa') { // cabo solto e lâmina giram nos pinos
        const [a, b] = PIVOT;
        U.bolt.rotation.x = phi; U.bolt.position.copy(a).sub(TMP.copy(a).applyAxisAngle(AX, phi));
        U.mag.rotation.x = psi; U.mag.position.copy(b).sub(a).applyAxisAngle(AX, phi).add(a).sub(TMP.copy(b).applyAxisAngle(AX, psi));
      }
      if (turn) { g.rotation.x = turn; g.position.set(0, py, pz).sub(TMP.set(0, py, pz).applyAxisAngle(AX, turn)); }
    } else if (t < 4.8) {
      const a = seg(t, 0, 0.55) * (1 - seg(t, 2.05, 2.6)), b = seg(t, 2.05, 2.6) * (1 - seg(t, 4.2, 4.8)), pist = this.info.hold === 'pistol', wob = Math.sin(t * 1.9) * 0.04 * (a + b);
      P.x += a * (pist ? -0.09 : -0.02) - b * 0.085; P.y += a * (pist ? 0.055 : 0.045) + b * 0.06; P.z -= a * (pist ? 0.02 : 0.2) + b * (pist ? 0.02 : 0.1);
      A.y += a * 0.98 - b * 0.62 + wob; A.x += a * 0.22 + b * 0.3; A.z += -a * 0.12 - b * 1.0 + wob * 0.6;
      if (pist || b) { const l = pist ? Math.max(a, b) : b; U.left.position.y -= l * 0.28; U.left.position.x -= l * 0.1; }
    }
  }
  render(r) {
    const gl = r.getContext();
    gl.depthRange(0, 0.02); // nunca atravessa parede
    r.render(this.scene, this.cam);
    gl.depthRange(0, 1);
  }
}
const TAU = Math.PI * 2, AX = new THREE.Vector3(1, 0, 0);
export const mine = (id) => ({ skin: inv.skin(id), knife: id === 'faca' ? inv.knife : undefined });
const TMP = new THREE.Vector3(), Q = new THREE.Quaternion();
