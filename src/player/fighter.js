import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { WEAPONS, enche, newGun } from '../weapons/weapons.js';
import { MIRA } from '../weapons/medidas.js';
import { CORPO, altura, desliza, mover } from '../physics/movimento.js';

export const RADIUS = CORPO.raio;
export const TEAM_COLOR = { mare: '#35b7ae', brasa: '#f0763a' };
const PARADO = {}, v = new THREE.Vector3(), eyeV = new THREE.Vector3();

// Um combatente, seja o jogador ou um bot. Só regras e física: o corpo visível é corpo.js.
export class Fighter {
  constructor(name, team, isPlayer, map) {
    Object.assign(this, { name, team, isPlayer, map });
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.money = 800;
    this.kills = this.deaths = 0;
    this.yaw = this.pitch = 0;
    this.guns = {};
    this.punch = { x: 0, y: 0 };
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
    this.crouch = this.agacha = this.cansa = 0; this.duck = false; this.cool = 0.4; this.reloading = 0; this.shots = 0; this.sinceShot = 9;
    this.punch.x = this.punch.y = 0; this.scoped = this.mira = false; this.ads = 0; this.fall = 0; this.step = 0; this.use = 0; this.slow = 0; this.air = 0; this.jumpAsk = 0; this.tiroAsk = 0; this.segura = false; this.safe = 0;
    for (const g of Object.values(this.guns)) if (g.ammo !== undefined) enche(g, WEAPONS[g.id]);
    if (this.guns[1]) this.slot = 1;
    this.lives = (this.lives || 0) + 1;
  }
  get gun() { return this.guns[this.slot]; }
  get weapon() { return this.gun.w || WEAPONS[this.gun.id]; } // no modo zumbis cada arma leva os próprios números
  /** Segundos com a arma na mão até dar para mirar: arma pesada demora mais */
  get levanta() { return this.weapon.coice.saca * 0.58; }
  get height() { return altura(this); }
  eye(out = eyeV) { return out.set(this.pos.x, this.pos.y + 1.64 - this.crouch * 0.5, this.pos.z); }

  // O pedido de pulo vale por um instante: apertar pouco antes de tocar o chão também pula.
  askJump() { this.jumpAsk = CORPO.adiantado; }
  // O clique também: entre dois tiros de pistola, apertar um pouco cedo não se perde
  pedeTiro() { this.tiroAsk = 0.09; }

  // O estado da arma e do corpo decide a corrida máxima; o andar em si é de physics/movimento.js
  move(dt, wishX, wishZ, { walk = false, duck = false } = PARADO) {
    this.duck = duck;
    this.slow = Math.max(0, this.slow - dt * 2.2);
    // Levanta a arma até o olho; recarregar, trocar e correr no ar baixam
    const M = MIRA[this.gun.id];
    if (this.isPlayer) { this.ads = clamp(this.ads + (this.mira && M && !this.reloading && this.pronta > this.levanta ? dt : -dt * 1.25) / (M?.t || 0.15), 0, 1); this.scoped = !!this.weapon.scope && this.ads > 0.92; this.pronta = (this.pronta || 0) + dt; }
    mover(this, this.map.mundo, dt, wishX, wishZ, CORPO.correr * (this.folego || 1) * this.weapon.speed * (this.scoped ? 0.5 : 1 - this.ads * 0.36) * (1 - this.slow * 0.55), walk, duck);
  }
  slide(k, d) { desliza(this, this.map.mundo, k, d); }

  inaccuracy() {
    const w = this.weapon, sp = Math.hypot(this.vel.x, this.vel.z) / CORPO.correr;
    let s = w.scope && this.scoped ? w.scoped : w.spread;
    s += w.move * clamp((sp - 0.3) / 0.6, 0, 1) + (this.ground ? 0 : 0.09);
    s += Math.min(this.shots, 12) * w.spread * 0.14;
    if (!w.scope) s *= 1 - 0.68 * this.ads; // pela mira o tiro sai bem mais junto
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
}
