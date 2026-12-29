import * as THREE from 'three';
import { clamp } from '../../shared/util.js';
import { WEAPONS, newGun } from './weapons.js';
import { MIRA } from './models.js';

export const RADIUS = 0.34;
export const TEAM_COLOR = { mare: '#35b7ae', brasa: '#f0763a' };
// Movimento. Mude os números à vontade: é aqui que se decide como o jogo anda. Velocidades em metros por segundo.
//  corre, manso, baixo = quanto da velocidade normal vale correndo, em silêncio e agachado
//  atrito e impulso = quão rápido para e arranca · tiro = segundos sem correr depois de atirar
//  rasteira: ganho de velocidade ao entrar, teto, quanto dura, quanto freia e a espera até a próxima
//  disparada (dois toques em correr): quanto soma à corrida, quantos segundos de fôlego e quantos para o fôlego voltar inteiro
//  passa: com embalo, atravessa por cima do que tem até `max` de altura e `longe` de travessia; `min` é a velocidade que já conta como embalo
//  escala: menor e maior degrau que dá para subir com as mãos, contado do chão de onde se saiu
export const ANDA = {
  passo: 5.4, corre: 1.3, manso: 0.5, baixo: 0.38, atrito: 6, impulso: 7.5, pulo: 6.05, queda: 15.5, tiro: 0.45,
  rasteira: { ganho: 1.9, teto: 8.4, dura: 0.8, freia: 4.2, espera: 0.7 },
  disparada: { soma: 0.22, dura: 2.4, volta: 5 },
  passa: { max: 1.2, longe: 2.7, min: 3.4 },
  escala: { min: 0.35, max: 1.45 },
};
const v = new THREE.Vector3(), eyeV = new THREE.Vector3(), aqui = new THREE.Vector3();

// Um combatente, seja o jogador ou um bot. Só regras e física: o corpo visível é corpo.js.
export class Fighter {
  constructor(name, team, isPlayer, map) {
    Object.assign(this, { name, team, isPlayer, map });
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.money = 800;
    this.kills = this.deaths = 0;
    this.arranque = ANDA.corre;
    this.yaw = this.pitch = 0;
    this.guns = {};
    this.punch = { x: 0, y: 0 };
    this.livre();
    this.strip();
  }
  strip() {
    this.guns = { 2: newGun('vento'), 3: { id: 'faca' } };
    this.slot = 2;
    this.armor = 0; this.helmet = false; this.granada = 0; this.fumaca = 0;
  }
  /** Larga qualquer movimento especial: corrida, rasteira, escalada */
  livre() { Object.assign(this, { corre: 0, correndo: false, embalo: 0, rasteira: 0, deita: 0, esperaR: 0, querR: 0, escala: null, tiro: 0, base: 0, disparada: false, gas: 1, pique: 0, vinha: 0 }); }
  /** Pique curto por cima da corrida. Precisa de um pouco de fôlego para começar */
  disparar() { if (this.gas > 0.25) this.disparada = true; }
  respawn(p, yaw) {
    this.pos.copy(p); this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = 0;
    this.hp = 100; this.alive = true; this.ground = true;
    this.crouch = 0; this.duck = false; this.cool = 0.4; this.reloading = 0; this.shots = 0; this.sinceShot = 9;
    this.punch.x = this.punch.y = 0; this.scoped = this.mira = false; this.ads = 0; this.fall = 0; this.step = 0; this.use = 0; this.slow = 0; this.air = 0; this.jumpAsk = 0; this.safe = 0; this.livre(); this.base = p.y; this.quer = 0;
    for (const g of Object.values(this.guns)) if (g.ammo !== undefined) { g.ammo = WEAPONS[g.id].mag; g.reserve = WEAPONS[g.id].reserve; }
    if (this.guns[1]) this.slot = 1;
    this.lives = (this.lives || 0) + 1;
  }
  get gun() { return this.guns[this.slot]; }
  get weapon() { return this.gun.w || WEAPONS[this.gun.id]; } // no modo zumbis cada arma leva os próprios números
  get height() { return 1.8 - this.crouch * 0.52; }
  get olho() { return 1.64 - this.crouch * 0.5 - this.deita * 0.2; } // altura dos olhos
  eye(out = eyeV) { return out.set(this.pos.x, this.pos.y + this.olho, this.pos.z); }

  // O pedido de pulo vale por um instante: apertar pouco antes de tocar o chão também pula.
  askJump() { this.jumpAsk = 0.13; }

  // Movimento com inércia: acelera, freia por atrito e tem pouco controle no ar.
  // `corre` pede corrida; agachar correndo vira rasteira; `pula` (tecla segurada) agarra a beirada que estiver ao alcance; `passa` agarra sem precisar pular (bots)
  move(dt, wishX, wishZ, { walk = false, duck = false, corre = false, pula = false, passa = false } = {}) {
    if (this.escala) return this.subir(dt);
    const vel = this.vel, R = ANDA.rasteira, l = Math.hypot(wishX, wishZ), sp0 = Math.hypot(vel.x, vel.z);
    if (l) { wishX /= l; wishZ /= l; }
    this.vinha = Math.max(vel.x * wishX + vel.z * wishZ, this.vinha - dt * 20); // o embalo de há pouco: um esbarrão na caixa não o apaga
    const frente = -wishX * Math.sin(this.yaw) - wishZ * Math.cos(this.yaw);
    // Corrida: só para a frente, com a arma baixa. Mirar ou atirar interrompe
    this.tiro -= dt;
    this.correndo = corre && l > 0 && frente > 0.55 && !duck && !walk && !this.mira && this.tiro <= 0 && this.sinceShot > ANDA.tiro && (this.ground || this.correndo);
    this.corre = clamp(this.corre + (this.correndo ? dt * 5 : -dt * 8), 0, 1);
    if (!this.correndo && this.ground && !this.rasteira) this.disparada = false;
    this.gas = clamp(this.gas + (this.disparada && this.correndo ? -dt / ANDA.disparada.dura : dt / ANDA.disparada.volta), 0, 1); if (!this.gas) this.disparada = false;
    this.pique = clamp(this.pique + (this.disparada && this.correndo ? dt * 5 : -dt * 4), 0, 1);
    if (this.correndo && this.corre > 0.5) this.embalo = 0.25; else if (this.ground) this.embalo -= dt;
    // Rasteira: agachar no embalo da corrida. Vale por um instante, então apertar no ar desliza ao tocar o chão
    this.querR = duck && !this.duck ? 0.22 : this.querR - dt; this.duck = duck; this.esperaR -= dt;
    if (this.querR > 0 && duck && this.ground && this.embalo > 0 && this.esperaR <= 0 && !this.rasteira && sp0 > 3.6) {
      const k = Math.max(sp0, Math.min(R.teto, sp0 + R.ganho)) / sp0; vel.x *= k; vel.z *= k;
      this.rasteira = R.dura; this.esperaR = R.dura + R.espera; this.querR = 0; this.deslizou = true;
    }
    if (this.rasteira) { this.rasteira = Math.max(0, this.rasteira - dt); if (sp0 < 2.6 || (!duck && this.rasteira < R.dura - 0.2) || this.air > 0.12) this.rasteira = 0; }
    const rasa = this.rasteira > 0;
    this.deita = clamp(this.deita + (rasa ? dt * 9 : -dt * 6), 0, 1);
    this.crouch = clamp(this.crouch + (duck || rasa ? dt : -dt) * (rasa ? 10 : 7), 0, 1);
    this.slow = Math.max(0, this.slow - dt * 2.2);
    // Levanta a arma até o olho; recarregar, trocar e correr no ar baixam
    const M = MIRA[this.gun.id];
    if (this.isPlayer) { this.ads = clamp(this.ads + (this.mira && M && !this.reloading && this.pronta > 0.32 && this.corre < 0.4 ? dt : -dt * 1.25) / (M?.t || 0.15), 0, 1); this.scoped = !!this.weapon.scope && this.ads > 0.92; this.pronta = (this.pronta || 0) + dt; }
    const pleno = ANDA.passo * (this.folego || 1) * this.weapon.speed, max = pleno * (this.scoped ? 0.5 : 1 - this.ads * 0.36) * (duck ? ANDA.baixo : walk ? ANDA.manso : 1 + (this.arranque - 1) * this.corre + ANDA.disparada.soma * this.pique) * (1 - this.slow * 0.55);
    this.jumpAsk -= dt;
    this.air = this.ground ? 0 : this.air + dt;
    if (l && frente > 0.2 && (this.jumpAsk > 0 || passa || pula) && this.agarra(wishX, wishZ, this.jumpAsk <= 0 && !passa && !(this.air > 0.1 && vel.y < 3.5))) return this.subir(dt);
    if (this.jumpAsk > 0 && this.air < 0.09 && vel.y <= 0.01) {
      vel.y = ANDA.pulo; this.ground = false; this.air = 1; this.jumpAsk = 0; this.hopped = true; this.rasteira = 0;
      const t = pleno * (this.arranque + ANDA.disparada.soma * this.pique) * 1.04, s = Math.hypot(vel.x, vel.z); if (s > t) { vel.x *= t / s; vel.z *= t / s; } // pular da rasteira guarda o embalo, mas não soma um pulo no outro
    }
    if (this.ground) {
      const sp = Math.hypot(vel.x, vel.z);
      if (sp > 0) { const k = Math.max(0, sp - (rasa ? R.freia : Math.max(sp, 1.9) * ANDA.atrito) * dt) / sp; vel.x *= k; vel.z *= k; }
      if (rasa && l) { // deslizando dá para entortar o caminho, não para acelerar
        const s = Math.hypot(vel.x, vel.z); vel.x += wishX * 6 * dt; vel.z += wishZ * 6 * dt; const n = Math.hypot(vel.x, vel.z); if (n > s && n > 0) { vel.x *= s / n; vel.z *= s / n; }
      }
    }
    if (l && !rasa) {
      const cap = this.ground ? max : 0.75, add = cap - (vel.x * wishX + vel.z * wishZ);
      if (add > 0) { const a = Math.min(add, (this.ground ? ANDA.impulso : 14) * max * dt); vel.x += wishX * a; vel.z += wishZ * a; }
    }
    vel.y -= ANDA.queda * dt;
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
    if (this.ground) this.base = this.pos.y;
    if (this.ground && fell < -3) { this.landed = -fell; this.slow = Math.max(this.slow, Math.min(0.5, -fell * 0.05)); }
    if (this.ground && !rasa) this.step += Math.hypot(vel.x, vel.z) * dt;
  }
  // Procura à frente uma beirada ao alcance das mãos, com lugar para ficar de pé em cima. `so`: só vale passar por cima com embalo
  agarra(dx, dz, so) {
    const p = this.pos, E = ANDA.escala, topo = this.map.topo(aqui.set(p.x + dx * 0.5, p.y + (this.ground ? 0.05 : -0.12), p.z + dz * 0.5), RADIUS * 0.6, this.height);
    if (topo === null || topo - p.y > E.max || topo - this.base > E.max) return false; // conta do chão de onde pulou: caixa e pulo somados não levam ao teto do contêiner
    if (this.map.overlaps(aqui.set(p.x, topo + 0.02, p.z), RADIUS * 0.9, 1.8)) return false;
    if (topo - this.base >= E.min && this.transpor(dx, dz, topo)) return true; // no ar, com o pé já perto da beirada, também passa
    if (so || topo - p.y < E.min) return false;
    for (const d of [0.78, 0.62]) {
      if (this.map.overlaps(aqui.set(p.x + dx * d, topo + 0.02, p.z + dz * d), RADIUS, 1.8)) continue;
      this.escala = { t: 0, dura: 0.24 + 0.2 * (topo - p.y), de: p.clone(), ate: aqui.clone().setY(topo), dx, dz };
      Object.assign(this, { jumpAsk: 0, rasteira: 0, scoped: false, ground: false, agarrou: true }); return true;
    }
    return false;
  }
  // Com embalo e chão livre do outro lado: apoia a mão e passa por cima, sem parar
  transpor(dx, dz, topo) {
    const p = this.pos, A = ANDA.passa, v = Math.max(this.vel.x * dx + this.vel.z * dz, this.vinha), R = RADIUS * 0.9; if (v < A.min || topo - this.base > A.max) return false;
    for (let d = 0.8; d <= A.longe; d += 0.1) {
      const x = p.x + dx * d, z = p.z + dz * d; if (this.map.overlaps(aqui.set(x, topo + 0.02, z), R, 1.3)) return false; // algo mais alto no caminho
      if (this.map.overlaps(aqui.set(x, this.base + 0.02, z), RADIUS + 0.02, 1.8)) continue;
      const sai = Math.min(v, 7.2);
      this.escala = { passa: true, t: 0, dura: d / clamp(v, 4.4, 6.6) + 0.06, de: p.clone(), ate: aqui.clone().setY(this.base), topo: Math.max(topo + 0.02, p.y), dx, dz, sai };
      Object.assign(this, { jumpAsk: 0, rasteira: 0, scoped: false, ground: false, agarrou: true }); return true;
    }
    return false;
  }
  atravessa(dt) {
    const E = this.escala, t = (E.t = Math.min(1, E.t + dt / E.dura)), sua = (k) => k * k * (3 - 2 * k), sobe = sua(clamp(t / 0.36, 0, 1)), desce = sua(clamp((t - 0.62) / 0.38, 0, 1));
    this.pos.set(E.de.x + (E.ate.x - E.de.x) * t, E.de.y + (E.topo - E.de.y) * sobe + (E.ate.y - E.topo) * desce, E.de.z + (E.ate.z - E.de.z) * t);
    this.vel.set(E.dx * E.sai, 0, E.dz * E.sai); this.crouch = clamp(this.crouch + (t < 0.6 ? dt * 7 : -dt * 7), 0, 0.8); this.ads = Math.max(0, this.ads - dt * 8); this.air = 0; this.embalo = 0.25; // caindo, dá para emendar uma rasteira
    if (t < 1) return;
    this.ground = true; this.base = E.ate.y; this.escala = null; this.landed = 2;
  }
  // Sobe primeiro, passa o corpo por cima depois e sai andando
  subir(dt) {
    if (this.escala.passa) return this.atravessa(dt);
    const E = this.escala, t = (E.t = Math.min(1, E.t + dt / E.dura)), suave = (a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, h = suave(0, 0.72), f = suave(0.3, 1);
    this.pos.set(E.de.x + (E.ate.x - E.de.x) * f, E.de.y + (E.ate.y - E.de.y) * h, E.de.z + (E.ate.z - E.de.z) * f);
    this.crouch = clamp(this.crouch + (t < 0.6 ? dt * 4 : -dt * 6), 0, 0.7); this.ads = Math.max(0, this.ads - dt * 8); this.corre = Math.max(0, this.corre - dt * 4); this.deita = Math.max(0, this.deita - dt * 6);
    this.vel.set(0, 0, 0); this.air = 0;
    if (t < 1) return;
    this.vel.set(E.dx, 0, E.dz).multiplyScalar(ANDA.passo * this.weapon.speed * 0.75); this.base = E.ate.y; this.ground = true; this.escala = null;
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
    if (!w.scope) s *= 1 - 0.68 * this.ads; // pela mira o tiro sai bem mais junto
    return s * (1 - this.crouch * 0.25);
  }

  // Teste do tiro contra cabeça (esfera), tronco e pernas.
  hit(o, d, max) {
    const hY = this.pos.y + this.olho - 0.01;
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
    const y = o.y + d.y * q - this.pos.y, top = this.olho - 0.18;
    if (y < 0 || y > top) return null;
    return { dist: q, part: y < 0.78 - this.crouch * 0.3 ? 'legs' : 'body' };
  }
}
