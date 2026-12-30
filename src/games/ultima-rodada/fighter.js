import * as THREE from 'three';
import { clamp } from '../../shared/util.js';
import { WEAPONS, newGun } from './weapons.js';
import { MIRA } from './models.js';
import { anda, desloca } from './fisica/andar.js';
import { Colisao } from './fisica/colisao.js';
import { G, materia } from './fisica/materiais.js';

export const RADIUS = 0.34;
export const TEAM_COLOR = { mare: '#35b7ae', brasa: '#f0763a' };
const PULO = 3.6, ALCANCE = 0.8; // PULO: m/s na saída do chão (66 cm de altura). ALCANCE: até onde as mãos ajudam a subir numa beirada
const v = new THREE.Vector3(), DE = new THREE.Vector3(), BAIXO = { x: 0, y: -1, z: 0 }, B = { t: 0, x: 0, y: 0, z: 0, s: null }, eyeV = new THREE.Vector3();

// Um combatente, seja o jogador ou um bot. Só regras e física: o corpo visível é corpo.js.
export class Fighter {
  constructor(name, team, isPlayer, map) {
    Object.assign(this, { name, team, isPlayer, map });
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.antes = new THREE.Vector3(); this.vis = new THREE.Vector3(); // onde estava no passo anterior e onde aparece na tela, entre os dois
    Object.assign(this, { raio: RADIUS, massa: 80, forca: 520, chaoN: { x: 0, y: 1, z: 0 }, chaoS: null, deg: 0, degAntes: 0, caiu: 0, escorrega: false }); // forca: o empurrão das pernas, em newtons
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
    this.pos.copy(p); this.vel.set(0, 0, 0); this.antes.copy(p); this.vis.copy(p); this.deg = this.degAntes = this.caiu = this.landed = this.tombo = 0; this.chaoN.x = this.chaoN.z = 0; this.chaoN.y = 1; this.chaoS = null; this.escorrega = false; this.pousou = 9; this.apoiou = false;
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
  eye(out = eyeV) { return out.set(this.pos.x, this.pos.y - this.deg + 1.64 - this.crouch * 0.5, this.pos.z); }

  /** Guarda onde estava, antes de cada passo fixo */
  marca() { this.antes.copy(this.pos); this.degAntes = this.deg; }
  /** Onde desenhar: entre o passo anterior e o atual. O degrau subido de uma vez vira uma subida lisa */
  mostra(alfa) { this.vis.lerpVectors(this.antes, this.pos, alfa); this.vis.y -= this.degAntes + (this.deg - this.degAntes) * alfa; }

  // O pedido de pulo vale por um instante: apertar pouco antes de tocar o chão também pula.
  askJump() { this.jumpAsk = 0.13; }

  // Movimento com inércia: acelera e freia conforme o que está sob os pés, e no ar quase não muda de rumo. O encontro com o mundo é fisica/andar.js
  move(dt, wishX, wishZ, { walk = false, duck = false, } = {}) {
    this.duck = duck;
    this.agacha(dt, duck);
    this.slow = Math.max(0, this.slow - dt * 2.2);
    // Levanta a arma até o olho; recarregar, trocar e correr no ar baixam
    const M = MIRA[this.gun.id];
    if (this.isPlayer) { this.ads = clamp(this.ads + (this.mira && M && !this.reloading && this.pronta > 0.32 ? dt : -dt * 1.25) / (M?.t || 0.15), 0, 1); this.scoped = !!this.weapon.scope && this.ads > 0.92; this.pronta = (this.pronta || 0) + dt; }
    const l = Math.hypot(wishX, wishZ), max = 5.4 * (this.folego || 1) * this.weapon.speed * (this.scoped ? 0.5 : 1 - this.ads * 0.36) * (duck ? 0.38 : walk ? 0.5 : 1) * (1 - this.slow * 0.55);
    if (l) { wishX /= l; wishZ /= l; }
    const vel = this.vel;
    const N = this.chaoN, m = this.ground && this.chaoS ? Math.min(1, materia(this.chaoS.feito).atrito) : 1; let alto = max;
    if (this.ground && l) { const k = -(N.x * wishX + N.z * wishZ); alto *= k > 0 ? 1 - 0.7 * k : Math.min(1.08, 1 - 0.3 * k); } // ladeira acima cansa
    this.jumpAsk -= dt; this.pousou += dt;
    this.air = this.ground ? 0 : this.air + dt;
    if (this.jumpAsk > 0 && this.air < 0.09 && vel.y <= 0.01) { vel.y = PULO * (this.pousou < 0.35 ? 0.82 : 1); this.ground = false; this.air = 1; this.jumpAsk = 0; this.hopped = true; } // pular em seguida, sem fôlego, sobe menos
    if (this.ground) {
      this.apoiou = false; const sp = Math.hypot(vel.x, vel.z);
      if (sp > 0) { const k = Math.max(0, sp - Math.max(sp, 1.9) * 5.4 * m * dt) / sp; vel.x *= k; vel.z *= k; }
    }
    if (l) {
      const cap = this.ground ? alto : 0.75, add = cap - (vel.x * wishX + vel.z * wishZ);
      if (add > 0) { const a = Math.min(add, (this.ground ? 6 * m : 14) * max * dt); vel.x += wishX * a; vel.z += wishZ * a; }
      if (!this.ground) this.apoia(wishX, wishZ);
    }
    const x = this.pos.x, z = this.pos.z; anda(this.map.col, this, dt, RADIUS);
    if (this.caiu) this.pousa();
    if (this.ground) this.step += Math.hypot(this.pos.x - x, this.pos.z - z);
  }
  // Agachar no ar recolhe as pernas, não abaixa a cabeça; e só levanta quem tem espaço em cima
  agacha(dt, duck) {
    const antes = this.crouch, c = clamp(antes + (duck ? dt : -dt) * 7, 0, 1), C = this.map.col, p = this.pos; if (c === antes) return; const d = (c - antes) * 0.52;
    if (c < antes) { const y = this.ground ? p.y : p.y + d; if (!C.cabe(p.x, y + 0.01, p.z, RADIUS - 0.01, 1.8 - c * 0.52)) { if (this.ground || !C.cabe(p.x, p.y + 0.01, p.z, RADIUS - 0.01, 1.8 - c * 0.52)) return; this.crouch = c; return; } }
    this.crouch = c; if (!this.ground && !this.deg) p.y += d;
  }
  // As mãos ajudam: no ar, de frente para uma beirada um pouco acima dos pés, dá um impulso só até ela
  apoia(x, z) {
    if (this.apoiou || this.vel.y > 1.2) return; const p = this.pos, C = this.map.col, X = p.x + x * (RADIUS + 0.16), Z = p.z + z * (RADIUS + 0.16);
    DE.set(X, p.y + ALCANCE, Z); C.raio(DE, BAIXO, ALCANCE - 0.05, B); if (!B.s || B.t < 0.001 || !Colisao.pisavel(B.s, B.y) || (B.s.corpo && B.s.corpo.massa < 10)) return;
    const y = p.y + ALCANCE - B.t; if (y < 0.3 || !C.cabe(X, y + 0.03, Z, RADIUS * 0.7, 1.27)) return;
    this.apoiou = true; this.vel.y = Math.max(this.vel.y, Math.sqrt(2 * G * (y - p.y + 0.06))); this.slow = Math.max(this.slow, 0.45); this.hopped = true;
  }
  pousa() {
    const v = this.caiu, b = this.chaoS?.corpo; if (b) b.impulso(0, -v * this.massa * 0.3, 0, this.pos.x, b.max.y, this.pos.z); if (v < 2) return; this.pousou = 0;
    if (v > 2.4) { this.landed = v * 1.5; this.slow = Math.max(this.slow, Math.min(0.75, (v - 2) * 0.1)); } if (v > 7.6) this.tombo = v;
  }
  /** Quem morreu continua sujeito ao chão: cai, freia e para */
  inerte(dt) { const v = this.vel, k = Math.exp(-(this.ground ? 5 : 0.2) * dt); v.x *= k; v.z *= k; anda(this.map.col, this, dt, RADIUS); }
  desloca(x, z) { desloca(this.map.col, this, x, z, RADIUS); }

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
    const pe = this.pos.y - this.deg, hY = pe + 1.63 - this.crouch * 0.5;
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
    const y = o.y + d.y * q - pe, top = 1.46 - this.crouch * 0.5;
    if (y < 0 || y > top) return null;
    return { dist: q, part: y < 0.78 - this.crouch * 0.3 ? 'legs' : 'body' };
  }
}
