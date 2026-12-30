import * as THREE from 'three';
import { clamp, damp } from '../../shared/util.js';
import { MOV, acelera, aceleraNoAr, anda, freia, limita } from './movimento.js';
import { NADES, WEAPONS, newGun } from './weapons.js';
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
    this.rastro = { x: 0, z: 0 }; // a velocidade de instantes atrás: a diferença para a de agora é o tranco que câmera, arma e tronco sentem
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
    this.crouch = this.abaixa = 0; this.duck = false; this.cool = 0.4; this.reloading = 0; this.shots = 0; this.sinceShot = 9;
    this.punch.x = this.punch.y = 0; this.scoped = this.mira = false; this.ads = 0; this.fall = 0; this.use = 0; this.slow = 0; this.cansaco = 0; this.air = 0; this.jumpAsk = 0; this.safe = 0;
    this.passada = 0.5; this.pisou = this.landed = 0; this.hopped = false; this.sola = 'chao'; this.rastro.x = this.rastro.z = 0;
    for (const g of Object.values(this.guns)) if (g.ammo !== undefined) { g.ammo = WEAPONS[g.id].mag; g.reserve = WEAPONS[g.id].reserve; }
    this.pino = this.lanca = this.quer = 0; this.slot = this.guns[1] ? 1 : this.slot > 3 ? 2 : this.slot;
    this.lives = (this.lives || 0) + 1;
  }
  get gun() { return this.slot > 3 ? NADES[this.slot] : this.guns[this.slot]; }
  /** Tem alguma coisa neste lugar? 1 e 2 armas, 3 faca, 4 granada, 5 fumaça */
  tem(slot) { return slot > 3 ? this[NADES[slot].id] > 0 : !!this.guns[slot]; }
  /** A última arma de verdade: a da mão ou a que volta depois da granada */
  get arma() { return this.slot < 4 ? this.slot : this.guns[this.antes] ? this.antes : [1, 2, 3].find((n) => this.guns[n]); }
  get weapon() { return this.gun.w || WEAPONS[this.gun.id]; } // no modo zumbis cada arma leva os próprios números
  get height() { return 1.8 - this.crouch * 0.52; }
  eye(out = eyeV) { return out.set(this.pos.x, this.pos.y + 1.64 - this.crouch * 0.5, this.pos.z); }

  /** Corrida cheia com o que está na mão, sem agachar nem mirar */
  get corrida() { return MOV.corrida * (this.folego || 1) * this.weapon.speed; }
  /** Teto de velocidade agora. Agachar, mirar e cansaço mudam aos poucos, então ele também */
  teto(walk) {
    const mira = this.scoped ? 0.5 : 1 - this.ads * 0.36;
    return this.corrida * mira * Math.min(walk ? MOV.manso : 1, 1 - (1 - MOV.agachado) * this.crouch) * (1 - this.slow * 0.55) * (1 - this.cansaco) ** 2;
  }

  // O pedido de pulo vale por um instante: apertar pouco antes de tocar o chão também pula.
  askJump() { this.jumpAsk = MOV.pedido; }

  /** Um passo da física; os números estão em movimento.js. wish = para onde quer ir (qualquer tamanho) */
  move(dt, wishX, wishZ, { walk = false, duck = false } = {}) {
    this.duck = duck;
    this.abaixa = clamp(this.abaixa + (duck ? dt : -dt) * MOV.agacha, 0, 1); this.crouch = this.abaixa * this.abaixa * (3 - 2 * this.abaixa);
    this.slow = Math.max(0, this.slow - dt * 2.2); this.cansaco = Math.max(0, this.cansaco - dt * MOV.recupera);
    // Levanta a arma até o olho; recarregar, trocar e correr no ar baixam
    const M = MIRA[this.gun.id];
    if (this.isPlayer) { this.ads = clamp(this.ads + (this.mira && M && !this.reloading && this.pronta > 0.32 ? dt : -dt * 1.25) / (M?.t || 0.15), 0, 1); this.scoped = !!this.weapon.scope && this.ads > 0.92; this.pronta = (this.pronta || 0) + dt; }
    const l = Math.hypot(wishX, wishZ), vel = this.vel, corrida = this.corrida;
    if (l) { wishX /= l; wishZ /= l; }
    this.jumpAsk -= dt;
    this.air = this.ground ? 0 : this.air + dt;
    // Pula antes do atrito: quem acerta o tempo leva o embalo, até o limite
    if (this.jumpAsk > 0 && this.air < MOV.borda && vel.y <= 0.01) { vel.y = MOV.pulo; this.ground = false; this.air = 1; this.jumpAsk = 0; this.hopped = true; limita(vel, corrida * MOV.salto); }
    if (this.ground) {
      freia(vel, dt);
      // A força é a da corrida cheia mesmo agachado: senão o atrito ganharia dela e ninguém sairia do lugar
      if (l) acelera(vel, wishX, wishZ, this.teto(walk), MOV.empurra * corrida, dt);
    } else if (l) aceleraNoAr(vel, wishX, wishZ, corrida, dt);
    this.slide('x', vel.x * dt); this.slide('z', vel.z * dt);
    // Metade da gravidade antes, metade depois: o pulo tem a mesma altura em qualquer taxa de quadros
    vel.y -= MOV.gravidade * dt * 0.5; this.pos.y += vel.y * dt; vel.y -= MOV.gravidade * dt * 0.5;
    const fell = vel.y, voava = !this.ground;
    this.ground = false;
    if (this.pos.y <= 0) { this.pos.y = 0; vel.y = 0; this.ground = true; this.sola = 'chao'; }
    const s = this.map.overlaps(this.pos, RADIUS, this.height);
    if (s) {
      if (fell <= 0) { this.pos.y = s.max.y; this.ground = true; this.sola = s.feito; } else this.pos.y = s.min.y - this.height;
      vel.y = 0;
    }
    if (this.ground && voava && fell < -3) this.pousa(-fell);
    anda(this, dt);
    this.rastro.x = damp(this.rastro.x, vel.x, 10, dt); this.rastro.z = damp(this.rastro.z, vel.z, 10, dt);
  }
  pousa(v) {
    this.landed = v; this.passada = Math.round(this.passada) + 0.02; // os dois pés acabaram de bater
    this.cansaco = Math.max(this.cansaco, Math.min(MOV.cansaMax, v * MOV.cansa));
    if (v > 8) { const k = 1 - Math.min(0.35, (v - 8) / 12); this.vel.x *= k; this.vel.z *= k; } // queda alta também come o embalo
  }
  /** Tranco no corpo, em m/s, visto por quem olha: [para a direita, para a frente]. Positivo = acelerando para lá */
  tranco() { const x = this.vel.x - this.rastro.x, z = this.vel.z - this.rastro.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [x * c - z * s, -x * s - z * c]; }
  slide(k, d) {
    this.pos[k] += d;
    const s = this.map.overlaps(this.pos, RADIUS, this.height);
    if (!s) return;
    this.pos[k] = d > 0 ? s.min[k] - RADIUS - 1e-4 : s.max[k] + RADIUS + 1e-4;
    this.vel[k] = 0;
  }

  inaccuracy() {
    const w = this.weapon, sp = Math.hypot(this.vel.x, this.vel.z) / MOV.corrida;
    let s = w.scope && this.scoped ? w.scoped : w.spread;
    s += w.move * clamp((sp - 0.3) / 0.6, 0, 1) + (this.ground ? this.cansaco * 0.06 : 0.09); // logo depois do pouso a mira ainda balança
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
