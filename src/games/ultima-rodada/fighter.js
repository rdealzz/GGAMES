import * as THREE from 'three';
import { clamp, wrapAngle } from '../../shared/util.js';
import { WEAPONS, newGun } from './weapons.js';
import { MIRA } from './models.js';

export const RADIUS = 0.34;
export const TEAM_COLOR = { mare: '#35b7ae', brasa: '#f0763a' };
const v = new THREE.Vector3(), eyeV = new THREE.Vector3();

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
    this.antes = new Float64Array(9); this.real = new Float64Array(9); this.visto = new Float64Array(9); this.trocado = false; this.cada = 1; this.idade = 0; // ver poeNoQuadro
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
    this.punch.x = this.punch.y = 0; this.scoped = this.mira = false; this.ads = 0; this.fall = 0; this.step = 0; this.use = 0; this.slow = 0; this.air = 0; this.jumpAsk = 0; this.safe = 0;
    for (const g of Object.values(this.guns)) if (g.ammo !== undefined) { g.ammo = WEAPONS[g.id].mag; g.reserve = WEAPONS[g.id].reserve; }
    if (this.guns[1]) this.slot = 1;
    this.lives = (this.lives || 0) + 1;
  }
  get gun() { return this.guns[this.slot]; }
  get weapon() { return this.gun.w || WEAPONS[this.gun.id]; } // no modo zumbis cada arma leva os próprios números
  get height() { return 1.8 - this.crouch * 0.52; }
  eye(out = eyeV) { return out.set(this.pos.x, this.pos.y + 1.64 - this.crouch * 0.5, this.pos.z); }

  // O pedido de pulo vale por um instante: apertar pouco antes de tocar o chão também pula.
  askJump() { this.jumpAsk = 0.13; }

  // Movimento com inércia: acelera, freia por atrito e tem pouco controle no ar.
  move(dt, wishX, wishZ, duck = false, walk = false) {
    this.duck = duck;
    this.crouch = clamp(this.crouch + (duck ? dt : -dt) * 7, 0, 1);
    this.slow = Math.max(0, this.slow - dt * 2.2);
    // Levanta a arma até o olho; recarregar, trocar e correr no ar baixam
    const M = MIRA[this.gun.id];
    if (this.isPlayer) { this.ads = clamp(this.ads + (this.mira && M && !this.reloading && this.pronta > 0.32 ? dt : -dt * 1.25) / (M?.t || 0.15), 0, 1); this.scoped = !!this.weapon.scope && this.ads > 0.92; this.pronta = (this.pronta || 0) + dt; }
    const l = Math.hypot(wishX, wishZ), max = 5.4 * (this.folego || 1) * this.weapon.speed * (this.scoped ? 0.5 : 1 - this.ads * 0.36) * (duck ? 0.38 : walk ? 0.5 : 1) * (1 - this.slow * 0.55);
    if (l) { wishX /= l; wishZ /= l; }
    const vel = this.vel;
    this.jumpAsk -= dt;
    this.air = this.ground ? 0 : this.air + dt;
    if (this.jumpAsk > 0 && this.air < 0.09 && vel.y <= 0.01) { vel.y = 6.05; this.ground = false; this.air = 1; this.jumpAsk = 0; this.hopped = true; }
    if (this.ground) {
      const sp = Math.hypot(vel.x, vel.z);
      if (sp > 0) { const k = Math.max(0, sp - Math.max(sp, 1.9) * 5.4 * dt) / sp; vel.x *= k; vel.z *= k; }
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
    if (this.ground && fell < -3) { this.landed = -fell; this.slow = Math.max(this.slow, Math.min(0.5, -fell * 0.05)); }
    if (this.ground) this.step += Math.hypot(vel.x, vel.z) * dt;
  }
  slide(k, d) {
    const p = this.pos, x = k === 'x'; if (x) p.x += d; else p.z += d;
    const s = this.map.overlaps(p, RADIUS, this.height);
    if (!s) return;
    if (x) { p.x = d > 0 ? s.min.x - RADIUS - 1e-4 : s.max.x + RADIUS + 1e-4; this.vel.x = 0; } else { p.z = d > 0 ? s.min.z - RADIUS - 1e-4 : s.max.z + RADIUS + 1e-4; this.vel.z = 0; }
  }

  // ── Entre um passo e outro ── (ver tempo.js)
  // As regras andam em passos e a tela em quadros. `guardaPasso` guarda onde ele estava antes do passo; `poeNoQuadro` põe o combatente no ponto do caminho que o quadro pede,
  // e é ali que ele é desenhado e que o seu tiro acerta: o que está na mira é o que leva a bala. `tiraDoQuadro` desfaz antes do próximo passo.
  copia(o) { const p = this.pos; o[0] = p.x; o[1] = p.y; o[2] = p.z; o[3] = this.crouch; o[4] = this.step; o[5] = this.ads; o[6] = this.punch.x; o[7] = this.punch.y; o[8] = this.yaw; }
  guardaPasso() { this.copia(this.antes); this.idade = 0; }
  poeNoQuadro(alfa) {
    const a = this.antes, r = this.real, p = this.pos, k = Math.min(1, (this.idade + alfa) / this.cada); this.copia(r); this.trocado = true;
    if ((a[0] - r[0]) ** 2 + (a[1] - r[1]) ** 2 + (a[2] - r[2]) ** 2 < 4) { // mais que isso num passo só: nasceu em outro lugar
      p.x = a[0] + (r[0] - a[0]) * k; p.y = a[1] + (r[1] - a[1]) * k; p.z = a[2] + (r[2] - a[2]) * k; this.crouch = a[3] + (r[3] - a[3]) * k; this.step = a[4] + (r[4] - a[4]) * k;
      if (this.isPlayer) { this.ads = a[5] + (r[5] - a[5]) * k; this.punch.x = a[6] + (r[6] - a[6]) * k; this.punch.y = a[7] + (r[7] - a[7]) * k; } else this.yaw = a[8] + wrapAngle(r[8] - a[8]) * k; // o olhar do jogador já anda por quadro
    }
    this.copia(this.visto);
  }
  tiraDoQuadro() {
    if (!this.trocado) return; this.trocado = false; const r = this.real, v = this.visto, p = this.pos, q = this.punch; // o que mudou enquanto era mostrado (coice, troca de arma) fica valendo
    if (p.x === v[0] && p.y === v[1] && p.z === v[2]) { p.x = r[0]; p.y = r[1]; p.z = r[2]; }
    if (this.crouch === v[3]) this.crouch = r[3]; if (this.step === v[4]) this.step = r[4]; if (this.ads === v[5]) this.ads = r[5]; q.x += r[6] - v[6]; q.y += r[7] - v[7]; if (!this.isPlayer) this.yaw += r[8] - v[8];
  }

  inaccuracy() {
    const w = this.weapon, sp = Math.hypot(this.vel.x, this.vel.z) / 5.4;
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
