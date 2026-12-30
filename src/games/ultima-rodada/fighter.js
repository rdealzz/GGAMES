import * as THREE from 'three';
import { clamp, damp } from '../../shared/util.js';
import { MOV, acelera, aceleraNoAr, anda as passos, freia, limita } from './movimento.js';
import { NADES, WEAPONS, newGun } from './weapons.js';
import { MIRA } from './models.js';
import { imprecisao, zera } from './coice.js';
import { anda, desloca } from './fisica/andar.js';
import { Colisao } from './fisica/colisao.js';
import { G, materia } from './fisica/materiais.js';

export const RADIUS = 0.34;
export const TEAM_COLOR = { mare: '#35b7ae', brasa: '#f0763a' };
const ALCANCE = 0.8; // até onde as mãos ajudam a subir numa beirada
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
    this.punch = { x: 0, y: 0, vx: 0, vy: 0 }; // para onde o recuo levou a mira, e com que pressa
    this.rastro = { x: 0, z: 0 }; // a velocidade de instantes atrás: a diferença para a de agora é o tranco que câmera, arma e tronco sentem
    this.strip();
  }
  strip() {
    this.guns = { 2: newGun('vento'), 3: { id: 'faca' } };
    this.slot = 2;
    this.armor = 0; this.helmet = false; this.granada = 0; this.fumaca = 0;
  }
  respawn(p, yaw) {
    this.pos.copy(p); this.vel.set(0, 0, 0); this.antes.copy(p); this.vis.copy(p); this.deg = this.degAntes = this.caiu = this.tombo = 0; this.chaoN.x = this.chaoN.z = 0; this.chaoN.y = 1; this.chaoS = null; this.escorrega = false; this.apoiou = false;
    this.yaw = yaw; this.pitch = 0;
    this.hp = 100; this.alive = true; this.ground = true;
    this.crouch = this.abaixa = 0; this.duck = false; this.cool = 0.4; this.reloading = 0; this.sinceShot = 9; zera(this); this.manso = false;
    this.scoped = this.mira = false; this.ads = 0; this.fall = 0; this.use = 0; this.slow = 0; this.cansaco = 0; this.air = 0; this.jumpAsk = 0; this.safe = 0;
    this.passada = 0.5; this.pisou = this.landed = 0; this.hopped = false; this.sola = 'chao'; this.rastro.x = this.rastro.z = 0;
    for (const g of Object.values(this.guns)) if (g.ammo !== undefined) { g.ammo = WEAPONS[g.id].mag; g.reserve = WEAPONS[g.id].reserve; }
    this.pino = this.lanca = this.quer = 0; this.slot = this.guns[1] ? 1 : this.slot > 3 ? 2 : this.slot;
    this.lives = (this.lives || 0) + 1;
  }
  get gun() { return this.slot > 3 ? NADES[this.slot] : this.guns[this.slot]; }
  /** Tem alguma coisa neste lugar? 1 e 2 armas, 3 faca, 4 granada, 5 fumaça */
  tem(slot) { return slot > 3 ? this[NADES[slot].id] > 0 : !!this.guns[slot]; }
  /** A última arma de verdade: a da mão ou a que volta depois da granada */
  get arma() { return this.slot < 4 ? this.slot : this.guns[this.guardada] ? this.guardada : [1, 2, 3].find((n) => this.guns[n]); }
  get weapon() { return this.gun.w || WEAPONS[this.gun.id]; } // no modo zumbis cada arma leva os próprios números
  get height() { return 1.8 - this.crouch * 0.52; }
  eye(out = eyeV) { return out.set(this.pos.x, this.pos.y - this.deg + 1.64 - this.crouch * 0.5, this.pos.z); }

  /** Guarda onde estava, antes de cada passo fixo */
  marca() { this.antes.copy(this.pos); this.degAntes = this.deg; }
  /** Onde desenhar: entre o passo anterior e o atual. O degrau subido de uma vez vira uma subida lisa */
  mostra(alfa) { this.vis.lerpVectors(this.antes, this.pos, alfa); this.vis.y -= this.degAntes + (this.deg - this.degAntes) * alfa; }

  /** Corrida cheia com o que está na mão, sem agachar nem mirar */
  get corrida() { return MOV.corrida * (this.folego || 1) * this.weapon.speed; }
  /** Teto de velocidade agora. Agachar, mirar e cansaço mudam aos poucos, então ele também */
  teto(walk) {
    const mira = this.scoped ? 0.5 : 1 - this.ads * 0.36;
    return this.corrida * mira * Math.min(walk ? MOV.manso : 1, 1 - (1 - MOV.agachado) * this.crouch) * (1 - this.slow * 0.55) * (1 - this.cansaco) ** 2;
  }

  // O pedido de pulo vale por um instante: apertar pouco antes de tocar o chão também pula.
  askJump() { this.jumpAsk = MOV.pedido; }

  /** Um passo: a vontade de andar é movimento.js, o encontro com o mundo é fisica/andar.js. wish = para onde quer ir (qualquer tamanho) */
  move(dt, wishX, wishZ, { walk = false, duck = false } = {}) {
    this.duck = duck; this.manso = walk || duck;
    this.agacha(dt, duck);
    this.slow = Math.max(0, this.slow - dt * 2.2); this.cansaco = Math.max(0, this.cansaco - dt * MOV.recupera);
    // Levanta a arma até o olho; recarregar, trocar e correr no ar baixam
    const M = MIRA[this.gun.id];
    if (this.isPlayer) { this.ads = clamp(this.ads + (this.mira && M && !this.reloading && this.pronta > 0.32 ? dt : -dt * 1.25) / (M?.t || 0.15), 0, 1); this.scoped = !!this.weapon.scope && this.ads > 0.92; this.pronta = (this.pronta || 0) + dt; }
    const l = Math.hypot(wishX, wishZ), vel = this.vel, corrida = this.corrida;
    if (l) { wishX /= l; wishZ /= l; }
    const N = this.chaoN, m = this.ground && this.chaoS ? Math.min(1, materia(this.chaoS.feito).atrito) : 1; let teto = this.teto(walk);
    if (this.ground && l) { const k = -(N.x * wishX + N.z * wishZ); teto *= k > 0 ? 1 - 0.7 * k : Math.min(1.08, 1 - 0.3 * k); } // ladeira acima cansa
    this.jumpAsk -= dt;
    this.air = this.ground ? 0 : this.air + dt;
    // Pula antes do atrito: quem acerta o tempo leva o embalo, até o limite
    if (this.jumpAsk > 0 && this.air < MOV.borda && vel.y <= 0.01) { vel.y = MOV.pulo; this.ground = false; this.air = 1; this.jumpAsk = 0; this.hopped = true; limita(vel, corrida * MOV.salto); }
    if (this.ground) {
      this.apoiou = false; freia(vel, dt * m); // o piso segura e empurra na mesma medida: no liso demora mais para arrancar e para parar
      // A força é a da corrida cheia mesmo agachado: senão o atrito ganharia dela e ninguém sairia do lugar
      if (l) acelera(vel, wishX, wishZ, teto, MOV.empurra * corrida * m, dt);
    } else if (l) { aceleraNoAr(vel, wishX, wishZ, corrida, dt); this.apoia(wishX, wishZ); }
    anda(this.map.col, this, dt, RADIUS);
    if (this.ground) this.sola = this.chaoS?.feito || 'chao';
    if (this.caiu) this.pousa(this.caiu);
    passos(this, dt);
    this.rastro.x = damp(this.rastro.x, vel.x, 10, dt); this.rastro.z = damp(this.rastro.z, vel.z, 10, dt);
  }
  /** Tranco no corpo, em m/s, visto por quem olha: [para a direita, para a frente]. Positivo = acelerando para lá */
  tranco() { const x = this.vel.x - this.rastro.x, z = this.vel.z - this.rastro.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [x * c - z * s, -x * s - z * c]; }
  // Agachar no ar recolhe as pernas, não abaixa a cabeça; e só levanta quem tem espaço em cima
  agacha(dt, duck) {
    const antes = this.crouch, a = clamp(this.abaixa + (duck ? dt : -dt) * MOV.agacha, 0, 1), c = a * a * (3 - 2 * a), C = this.map.col, p = this.pos; if (a === this.abaixa) return;
    const d = (c - antes) * 0.52, alto = 1.8 - c * 0.52, cabe = (y) => C.cabe(p.x, y + 0.01, p.z, RADIUS - 0.01, alto); let sobe = !this.ground && !this.deg;
    if (c < antes && !cabe(this.ground ? p.y : p.y + d)) { if (this.ground || !cabe(p.y)) return; sobe = false; }
    this.abaixa = a; this.crouch = c; if (sobe) p.y += d;
  }
  // As mãos ajudam: no ar, de frente para uma beirada um pouco acima dos pés, dá um impulso só até ela
  apoia(x, z) {
    if (this.apoiou || this.vel.y > 1.2) return; const p = this.pos, C = this.map.col, X = p.x + x * (RADIUS + 0.16), Z = p.z + z * (RADIUS + 0.16);
    DE.set(X, p.y + ALCANCE, Z); C.raio(DE, BAIXO, ALCANCE - 0.05, B); if (!B.s || B.t < 0.001 || !Colisao.pisavel(B.s, B.y) || (B.s.corpo && B.s.corpo.massa < 10)) return;
    const y = p.y + ALCANCE - B.t; if (y < 0.3 || !C.cabe(X, y + 0.03, Z, RADIUS * 0.7, 1.27)) return;
    this.apoiou = true; this.vel.y = Math.max(this.vel.y, Math.sqrt(2 * G * (y - p.y + 0.06))); this.slow = Math.max(this.slow, 0.45); this.hopped = true;
  }
  pousa(v) {
    const b = this.chaoS?.corpo, k = v * 1.8; if (b) b.impulso(0, -v * this.massa * 0.3, 0, this.pos.x, b.max.y, this.pos.z); if (v < 1.7) return;
    // k: o tranco que corpo, câmera e som sentem. Um pulo no plano pousa a 3,6 m/s e vale 6,5
    this.landed = k; this.passada = Math.round(this.passada) + 0.02; // os dois pés acabaram de bater
    this.cansaco = Math.max(this.cansaco, Math.min(MOV.cansaMax, k * MOV.cansa)); this.susto = Math.max(this.susto, Math.min(0.06, k * 0.007)); // e bater no chão sacode a mira (coice.js)
    if (k > 8) { const q = 1 - Math.min(0.35, (k - 8) / 12); this.vel.x *= q; this.vel.z *= q; } // queda alta também come o embalo
    if (v > 7.6) this.tombo = v;
  }
  /** Quem morreu continua sujeito ao chão: cai, freia e para */
  inerte(dt) { const v = this.vel, k = Math.exp(-(this.ground ? 5 : 0.2) * dt); v.x *= k; v.z *= k; anda(this.map.col, this, dt, RADIUS); }
  desloca(x, z) { desloca(this.map.col, this, x, z, RADIUS); }

  inaccuracy() { return imprecisao(this); }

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
