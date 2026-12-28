import * as THREE from 'three';
import { clamp, damp } from '../../shared/util.js';
import { WEAPONS, newGun } from './weapons.js';
import { gunMesh } from './models.js';

export const RADIUS = 0.34;
export const TEAM_COLOR = { mare: '#35b7ae', brasa: '#f0763a' };
const v = new THREE.Vector3(), eyeV = new THREE.Vector3();

// Um combatente, seja o jogador ou um bot.
export class Fighter {
  constructor(name, team, isPlayer, scene, map) {
    Object.assign(this, { name, team, isPlayer, map });
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.money = 800;
    this.kills = this.deaths = 0;
    this.yaw = this.pitch = 0;
    this.guns = {};
    this.punch = { x: 0, y: 0 };
    this.body = buildBody(TEAM_COLOR[team]);
    scene.add(this.body.root);
    this.strip();
  }
  strip() {
    this.guns = { 2: newGun('vento'), 3: { id: 'faca' } };
    this.slot = 2;
    this.armor = 0; this.helmet = false; this.granada = 0; this.fumaca = 0;
  }
  respawn(p, yaw) {
    this.pos.copy(p); this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = 0;
    this.hp = 100; this.alive = true; this.ground = true;
    this.crouch = 0; this.duck = false; this.cool = 0.4; this.reloading = 0; this.shots = 0; this.sinceShot = 9;
    this.punch.x = this.punch.y = 0; this.scoped = false; this.fall = 0; this.step = 0; this.use = 0; this.slow = 0;
    this.body.root.visible = true;
    for (const g of Object.values(this.guns)) if (g.ammo !== undefined) { g.ammo = WEAPONS[g.id].mag; g.reserve = WEAPONS[g.id].reserve; }
    if (this.guns[1]) this.slot = 1;
  }
  get gun() { return this.guns[this.slot]; }
  get weapon() { return WEAPONS[this.gun.id]; }
  get height() { return 1.8 - this.crouch * 0.52; }
  eye(out = eyeV) { return out.set(this.pos.x, this.pos.y + 1.64 - this.crouch * 0.5, this.pos.z); }

  // Movimento com inércia: acelera, freia por atrito e tem pouco controle no ar.
  move(dt, wishX, wishZ, { walk = false, duck = false, jump = false } = {}) {
    this.duck = duck;
    this.crouch = clamp(this.crouch + (duck ? dt : -dt) * 7, 0, 1);
    this.slow = Math.max(0, this.slow - dt * 2.2);
    const l = Math.hypot(wishX, wishZ), max = 5.4 * this.weapon.speed * (this.scoped ? 0.5 : 1) * (duck ? 0.38 : walk ? 0.5 : 1) * (1 - this.slow * 0.55);
    if (l) { wishX /= l; wishZ /= l; }
    const vel = this.vel;
    if (this.ground) {
      const sp = Math.hypot(vel.x, vel.z);
      if (sp > 0) { const k = Math.max(0, sp - Math.max(sp, 1.9) * 5.4 * dt) / sp; vel.x *= k; vel.z *= k; }
      if (jump) { vel.y = 5.6; this.ground = false; this.jumped = true; }
    }
    if (l) {
      const cap = this.ground ? max : 0.75, add = cap - (vel.x * wishX + vel.z * wishZ);
      if (add > 0) { const a = Math.min(add, (this.ground ? 6 : 14) * max * dt); vel.x += wishX * a; vel.z += wishZ * a; }
    }
    vel.y -= 15.5 * dt;
    this.slide('x', vel.x * dt); this.slide('z', vel.z * dt);
    const fell = vel.y;
    this.pos.y += vel.y * dt;
    this.ground = false;
    if (this.pos.y <= 0) { this.pos.y = 0; vel.y = 0; this.ground = true; }
    const s = this.map.overlaps(this.pos, RADIUS, this.height);
    if (s) {
      if (fell <= 0) { this.pos.y = s.max.y; this.ground = true; } else this.pos.y = s.min.y - this.height;
      vel.y = 0;
    }
    if (this.ground && fell < -5) this.landed = -fell;
    if (this.ground) this.step += Math.hypot(vel.x, vel.z) * dt;
  }
  slide(k, d) {
    this.pos[k] += d;
    const s = this.map.overlaps(this.pos, RADIUS, this.height);
    if (!s) return;
    this.pos[k] = d > 0 ? s.min[k] - RADIUS - 1e-4 : s.max[k] + RADIUS + 1e-4;
    this.vel[k] = 0;
  }

  inaccuracy() {
    const w = this.weapon, sp = Math.hypot(this.vel.x, this.vel.z) / 5.4;
    let s = w.scope && this.scoped ? w.scoped : w.spread;
    s += w.move * clamp((sp - 0.3) / 0.6, 0, 1) + (this.ground ? 0 : 0.09);
    s += Math.min(this.shots, 12) * w.spread * 0.14;
    return s * (1 - this.crouch * 0.25);
  }

  // Teste do tiro contra cabeça (esfera), tronco e pernas.
  hit(o, d, max) {
    const hY = this.pos.y + 1.63 - this.crouch * 0.5;
    const fx = -Math.sin(this.yaw) * 0.06, fz = -Math.cos(this.yaw) * 0.06;
    v.set(this.pos.x + fx - o.x, hY - o.y, this.pos.z + fz - o.z);
    const t = v.dot(d), d2 = v.lengthSq() - t * t, r = 0.155;
    if (t > 0 && t < max && d2 < r * r) return { dist: t - Math.sqrt(r * r - d2), part: 'head' };
    // Cilindro vertical do corpo
    const a = d.x * d.x + d.z * d.z;
    if (a < 1e-8) return null;
    const ox = o.x - this.pos.x, oz = o.z - this.pos.z, b = ox * d.x + oz * d.z, R = 0.27, disc = b * b - a * (ox * ox + oz * oz - R * R);
    if (disc < 0) return null;
    const q = (-b - Math.sqrt(disc)) / a;
    if (q < 0 || q > max) return null;
    const y = o.y + d.y * q - this.pos.y, top = 1.46 - this.crouch * 0.5;
    if (y < 0 || y > top) return null;
    return { dist: q, part: y < 0.78 - this.crouch * 0.3 ? 'legs' : 'body' };
  }

  animate(dt, t) {
    const b = this.body, sp = Math.hypot(this.vel.x, this.vel.z);
    b.root.position.copy(this.pos);
    b.root.rotation.y = this.yaw + Math.PI;
    if (!this.alive) {
      this.fall = Math.min(1, this.fall + dt * 3);
      const e = 1 - (1 - this.fall) ** 2;
      b.root.rotation.order = 'YXZ';
      b.root.rotation.x = -e * 1.5;
      b.root.position.y += 0.15 * e;
      return;
    }
    b.root.rotation.x = 0;
    const c = this.crouch, sw = clamp(sp / 5, 0, 1) * 0.75, ph = this.step * 2.3;
    b.torso.position.y = damp(b.torso.position.y, 0.92 - c * 0.42, 18, dt);
    b.torso.rotation.x = c * 0.16 + sw * 0.1;
    b.upper.rotation.x = this.pitch * -0.75;
    b.legs.forEach((l, i) => {
      const s = Math.sin(ph + i * Math.PI);
      l.hip.position.y = 0.92 - c * 0.42;
      l.hip.rotation.x = -s * sw - c * 1.05;
      l.knee.rotation.x = Math.max(0, -Math.cos(ph + i * Math.PI)) * sw * 1.2 + c * 1.95;
    });
    if (b.gunId !== this.gun.id) {
      b.gunId = this.gun.id;
      b.hand.clear();
      b.hand.add(gunMesh(this.gun.id));
    }
    b.hand.position.z = 0.36 - Math.max(0, 0.06 - this.sinceShot) * 1.2;
  }
}

function buildBody(color) {
  const root = new THREE.Group(), M = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const cloth = M('#4a4d55'), vest = M(color), skin = M('#b27a55'), boot = M('#26241f'), dark = M('#2c2f35'), visor = M('#141b20', 0.15);
  const add = (p, g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12);
  const torso = new THREE.Group(), upper = new THREE.Group();
  root.add(torso); torso.add(upper);
  torso.position.y = 0.92;
  add(torso, cap(0.155, 0.1).rotateZ(Math.PI / 2), cloth, 0, 0.02, 0);
  const chest = add(upper, cap(0.17, 0.26), cloth, 0, 0.27, 0); chest.scale.set(1.2, 1, 0.85);
  const v1 = add(upper, new THREE.CapsuleGeometry(0.19, 0.17, 5, 14), vest, 0, 0.29, 0); v1.scale.set(1.16, 1, 0.92);
  for (const x of [-0.11, 0, 0.11]) add(upper, new THREE.BoxGeometry(0.09, 0.13, 0.06), dark, x, 0.18, 0.19);
  add(upper, new THREE.BoxGeometry(0.28, 0.32, 0.13), dark, 0, 0.32, -0.22);
  add(upper, new THREE.CylinderGeometry(0.06, 0.07, 0.12, 10), skin, 0, 0.55, 0);
  const head = add(upper, new THREE.SphereGeometry(0.125, 20, 14), skin, 0, 0.7, 0.03); head.scale.set(0.92, 1.12, 1);
  add(upper, new THREE.SphereGeometry(0.152, 20, 12, 0, 6.3, 0, 1.65), vest, 0, 0.73, 0.015);
  add(upper, new THREE.BoxGeometry(0.21, 0.06, 0.06), visor, 0, 0.72, 0.13);
  // Braços segurando a arma
  const limb = (p, a, b, r, m) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = add(p, cap(r, A.distanceTo(B)), m, 0, 0, 0); o.position.copy(A).lerp(B, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); };
  limb(upper, [-0.25, 0.44, 0], [-0.24, 0.24, 0.17], 0.058, cloth); limb(upper, [-0.24, 0.24, 0.17], [-0.08, 0.36, 0.34], 0.047, cloth);
  limb(upper, [0.25, 0.44, 0], [0.24, 0.25, 0.26], 0.058, cloth); limb(upper, [0.24, 0.25, 0.26], [-0.01, 0.38, 0.58], 0.047, cloth);
  add(upper, new THREE.SphereGeometry(0.05, 10, 8), dark, -0.08, 0.37, 0.36); add(upper, new THREE.SphereGeometry(0.05, 10, 8), dark, -0.02, 0.38, 0.6);
  const hand = new THREE.Group(); hand.position.set(-0.07, 0.42, 0.36); hand.rotation.y = Math.PI; upper.add(hand);
  const legs = [-0.1, 0.1].map((x) => {
    const hip = new THREE.Group(), knee = new THREE.Group();
    hip.position.set(x, 0.92, 0); root.add(hip);
    add(hip, cap(0.082, 0.3), cloth, 0, -0.21, 0);
    knee.position.y = -0.43; hip.add(knee);
    add(knee, cap(0.064, 0.28), cloth, 0, -0.18, 0);
    add(knee, new THREE.BoxGeometry(0.12, 0.05, 0.06), dark, 0, -0.01, 0.07);
    add(knee, new THREE.BoxGeometry(0.12, 0.12, 0.27), boot, 0, -0.42, 0.045);
    return { hip, knee };
  });
  return { root, torso, upper, legs, hand };
}
