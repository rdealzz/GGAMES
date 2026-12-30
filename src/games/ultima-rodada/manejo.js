import { clamp, damp, wrapAngle } from '../../shared/util.js';
import { desenho } from './coice.js';
import { MOV } from './movimento.js';

// O peso da arma na mão: coice, atraso ao girar, balanço do passo e respiração. Só imagem: nada aqui muda para onde a bala vai (isso é coice.js).

/** Mola com amortecimento, resolvida pela fórmula exata: dá o mesmo movimento a 30 ou a 240 quadros por segundo e nunca dispara. w = rapidez, z = freio (abaixo de 1 ela passa um pouco do ponto) */
export class Mola {
  constructor(w, z) { this.w = w; this.z = z; this.x = this.v = 0; }
  passo(dt, alvo = 0, w = this.w) {
    const y = this.x - alvo, k = this.z * w, q = w * Math.sqrt(1 - this.z * this.z), e = Math.exp(-k * dt), c = Math.cos(q * dt), s = Math.sin(q * dt) / q;
    this.x = alvo + e * (y * (c + k * s) + this.v * s); this.v = e * (this.v * (c - k * s) - y * w * w * s); return this.x;
  }
  bate(v) { this.v += v; }
  zera() { this.x = this.v = 0; }
}
const forca = (w) => clamp(w.kick * 48, 0.5, 2.3);

export class Manejo {
  constructor() {
    this.recua = new Mola(23, 0.62); this.bico = new Mola(19, 0.48); this.torce = new Mola(17, 0.55); this.vira = new Mola(18, 0.6); // coice: para trás, cano para cima, torção e lado
    this.sx = new Mola(14, 0.58); this.sy = new Mola(14, 0.62); this.rola = new Mola(11, 0.5); // atraso ao girar a câmera
    this.lado = new Mola(9.5, 0.72); this.frente = new Mola(10.5, 0.7); this.cai = new Mola(13, 0.62); // o corpo anda, freia, pula e pousa
    this.zera();
  }
  zera() { for (const m of Object.values(this)) if (m instanceof Mola) m.zera(); this.passo = this.t = this.anda = 0; this.quem = null; }
  /** Disparo: o empurrão segue o desenho do recuo, então a arma pende para o lado em que a mira vai */
  tiro(w, n) {
    const p = forca(w), D = desenho(w), x = D[Math.min(D.length - 1, Math.max(0, Math.floor(n)))][0] / (w.lado || 1), m = 1 / Math.sqrt(w.peso || 1);
    this.recua.bate(1.75 * p * m); this.bico.bate((1.1 + Math.random() * 0.3) * p * m); this.torce.bate((Math.random() - 0.5) * 1.9 * p * m + x * 0.35); this.vira.bate((x * 0.3 + (Math.random() - 0.5) * 0.35) * p * m); this.cai.bate(-0.05 * p);
  }
  pousa(v) { this.cai.bate(-Math.min(1.1, v * 0.11)); }
  pula() { this.cai.bate(0.35); }
  anima(dt, f, e) { // e = quanto a arma está no olho
    const peso = f.weapon.peso || 1, m = 1 / Math.sqrt(peso), solta = 1 - e * 0.93, c = Math.cos(f.yaw), s = Math.sin(f.yaw), vl = f.vel.x * c - f.vel.z * s, vf = -f.vel.x * s - f.vel.z * c, sp = Math.hypot(vl, vf);
    if (this.quem !== f) { this.quem = f; this.yaw = f.yaw; this.pitch = f.pitch; this.vl = vl; this.vf = vf; }
    // Inércia de giro: a câmera vira na hora, a arma pesada chega depois e passa um pouco
    const h = Math.max(dt, 1e-3), gy = clamp(wrapAngle(f.yaw - this.yaw) / h, -9, 9), gp = clamp((f.pitch - this.pitch) / h, -7, 7); this.yaw = f.yaw; this.pitch = f.pitch;
    const k = 0.0085 + 0.0035 * peso, x = clamp(gy * k, -0.062, 0.062), y = clamp(-gp * k * 0.85, -0.05, 0.05);
    this.t += dt; this.passo = (f.passada - 0.2) * Math.PI; this.anda = damp(this.anda, f.ground ? clamp(sp / MOV.corrida, 0, 1) : 0, 9, dt); // o mesmo passo da câmera e do som, com a arma chegando um pouco depois
    // Inércia de corpo: arrancar joga a arma para trás, frear joga para a frente
    this.frente.bate(clamp(this.vf - vf, -1.2, 1.2) * 0.03 * peso); this.lado.bate(clamp(this.vl - vl, -1.2, 1.2) * 0.05 * peso); this.vl = vl; this.vf = vf;
    this.recua.passo(dt, 0, 23 * m); this.bico.passo(dt, 0, 19 * m); this.torce.passo(dt, 0, 17 * m); this.vira.passo(dt, 0, 18 * m);
    this.sx.passo(dt, x, 14 * m); this.sy.passo(dt, y, 14 * m); this.rola.passo(dt, x * 1.1, 11 * m);
    this.lado.passo(dt, clamp(vl * 0.011, -0.06, 0.06)); this.frente.passo(dt, clamp(vf * 0.0022, -0.014, 0.014)); this.cai.passo(dt, f.ground ? 0 : clamp(-f.vel.y * 0.006, -0.035, 0.035));
    // Respiração e mão que não para quieta: curvas lentas que nunca se repetem juntas. Agachado e mirando, quase somem
    const t = this.t, calma = 1 - 0.45 * f.crouch;
    this.respira = (Math.sin(t * 1.7) * 0.0015 + Math.sin(t * 0.73 + 1) * 0.0009) * calma; this.vago = (Math.sin(t * 0.61) + Math.sin(t * 1.13 + 2) + 0.5 * Math.sin(t * 1.97 + 4)) * 0.0022 * calma; this.solta = solta;
  }
}

/** Tranco da câmera por tiro: sacode a vista e volta. O recuo de verdade já entra por f.punch; isto é o soco no ombro */
export class Tranco {
  constructor() { this.cima = new Mola(30, 0.5); this.gira = new Mola(24, 0.42); this.tras = new Mola(26, 0.6); }
  tiro(w) { const p = forca(w); this.cima.bate(0.075 * p); this.gira.bate((Math.random() < 0.5 ? -1 : 1) * (0.10 + Math.random() * 0.12) * p); this.tras.bate(p); for (const m of [this.cima, this.gira, this.tras]) m.v = clamp(m.v, -5, 5); }
  passo(dt) { this.cima.passo(dt); this.gira.passo(dt); this.tras.passo(dt); }
  zera() { this.cima.zera(); this.gira.zera(); this.tras.zera(); }
}
