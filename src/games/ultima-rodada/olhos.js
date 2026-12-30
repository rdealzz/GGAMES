import { Spring, clamp, damp, wrapAngle } from '../../shared/util.js';
import { MOV } from './movimento.js';

const TAU = Math.PI * 2;

// O que a cabeça sente quando o corpo anda, vira, pula e cai. Sai daqui só um desvio pequeno para somar à câmera.
// Regra: o balanço mexe na posição e na inclinação lateral, nunca no ponto para onde se olha, porque o tiro sai do centro
// da tela. A única exceção é o pouso, que baixa a vista um instante, e só sem mirar.
export class Olhos {
  constructor() {
    Object.assign(this, { x: 0, y: 0, z: 0, pitch: 0, roll: 0, amp: 0, t: 0, quem: null });
    this.S = { queda: new Spring(210, 21), tomba: new Spring(95, 17), ix: new Spring(130, 20), iz: new Spring(130, 20) };
  }
  zera(v) { this.quem = v; this.vida = v.lives; this.yaw = v.yaw; this.amp = 0; for (const m of Object.values(this.S)) m.x = m.v = 0; }
  pousa(v) { this.S.queda.v -= Math.min(4, v * 0.36); }
  pula() { this.S.queda.v -= 0.3; } // o corpo sobe e a cabeça chega um tico depois

  /** ads: 0 a 1, quanto a arma está no olho. forca: a preferência de quem joga, 0 a 1 */
  update(dt, v, ads, forca) {
    if (this.quem !== v || this.vida !== v.lives) this.zera(v);
    this.t += dt;
    const S = this.S, sp = Math.hypot(v.vel.x, v.vel.z), c = Math.cos(v.yaw), s = Math.sin(v.yaw), lado = v.vel.x * c - v.vel.z * s, [tx] = v.tranco();
    this.amp = damp(this.amp, v.ground ? clamp(sp / MOV.corrida, 0, 1.1) * (1 - v.crouch * 0.3) : 0, 9, dt);
    const a = this.amp * (1 - ads * 0.8), p = v.passada, giro = wrapAngle(v.yaw - this.yaw) / Math.max(dt, 1e-3); this.yaw = v.yaw;

    // Passo: a cabeça afunda logo depois que o pé bate e vai para cima da perna que segura o peso
    const by = -Math.cos((p - 0.12) * TAU) * 0.011 * a, bx = Math.sin(p * Math.PI) * 0.007 * a, folego = Math.sin(this.t * 1.7) * 0.0022 * (1 - this.amp);
    // Inércia: a cabeça fica para trás quando o corpo arranca e passa da linha quando ele freia
    const ix = S.ix.step(dt, clamp(-(v.vel.x - v.rastro.x) * 0.011, -0.035, 0.035)), iz = S.iz.step(dt, clamp(-(v.vel.z - v.rastro.z) * 0.011, -0.035, 0.035));
    const queda = Math.max(-0.17, S.queda.step(dt));
    const tomba = S.tomba.step(dt, clamp(-lado * 0.0023 - tx * 0.003 + clamp(giro * 0.0012, -0.007, 0.007), -0.024, 0.024));
    this.x = (bx * c + ix) * forca; this.z = (-bx * s + iz) * forca;
    this.y = (by + folego + queda) * forca;
    this.pitch = queda * 0.17 * (1 - ads) * forca;
    this.roll = (tomba * (1 - ads * 0.5) - Math.sin(p * Math.PI) * 0.0015 * a) * forca;
  }
}
