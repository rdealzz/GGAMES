import { clamp, damp, lerp } from '../core/util.js';
import { Spring } from '../animation/mola.js';
import { CORPO } from '../physics/movimento.js';

// O olho do jogador: tudo que dá peso ao corpo sem ser regra. Só lê o combatente e escreve na câmera.
// Regra da casa: nenhum efeito desvia o centro da tela do rumo do tiro. Peso aparece em posição, inclinação (roll) e abertura (FOV),
// nunca em girar a mira. Quem mira pelo ponto precisa que o tiro saia nele, sempre.
export class Olho {
  constructor() {
    this.S = { y: new Spring(210, 19), lado: new Spring(120, 17), frente: new Spring(120, 17), roll: new Spring(150, 17), fov: new Spring(190, 21) };
    this.troca();
  }
  /** Outro corpo (renasceu, passou a assistir alguém): começa parado */
  troca() { for (const s of Object.values(this.S)) s.zera(); this.passada = this.quanto = this.degrau = this.corrida = this.folego = 0; this.vx = this.vz = 0; this.y = null; }
  pousa(v) { this.S.y.v -= Math.min(3.2, v * 0.38); this.S.roll.v += (Math.random() < 0.5 ? -1 : 1) * Math.min(0.12, v * 0.016); this.S.fov.v -= Math.min(24, v * 3); }
  pula() { this.S.y.v -= 0.22; }
  /** Tremor curto do tiro, conforme o coice da arma */
  atira(coice, ads) { const k = 1 - ads * 0.5; this.S.roll.v += (Math.random() < 0.5 ? -1 : 1) * coice * 5.5 * k; this.S.fov.v += coice * 900 * k; this.S.frente.v += coice * 7 * k; }
  /** Dano: a cabeça tomba para o lado oposto ao do golpe. `lado` de -1 a 1 */
  fere(lado) { this.S.roll.v += lado * 0.28; }

  /** v: combatente; giro: quanto a mira virou neste quadro; ads: 0 a 1; fov: abertura sem efeito; k: intensidade de Ajustes, 0 a 1 */
  aplica(cam, v, dt, { giro = 0, ads = 0, fov, recuo = 1, k = 1, luneta = false }) {
    const S = this.S, c = Math.cos(v.yaw), s = Math.sin(v.yaw), corre = Math.hypot(v.vel.x, v.vel.z), solta = k * (1 - ads * 0.88) * (luneta ? 0 : 1);
    // Degrau: o corpo sobe de uma vez, o olho acompanha
    if (this.y !== null && v.ground && this.chao && Math.abs(v.pos.y - this.y) <= CORPO.degrau + 0.02) this.degrau += this.y - v.pos.y;
    this.y = v.pos.y; this.chao = v.ground; this.degrau = damp(this.degrau, 0, 14, dt);
    // Passada: sobe e desce duas vezes por ciclo, vai de um pé ao outro uma vez
    if (v.ground) this.passada += corre * dt * 1.75;
    this.quanto = damp(this.quanto, v.ground ? clamp(corre / CORPO.correr, 0, 1) : 0, 9, dt); this.folego += dt;
    const b = this.passada, q = this.quanto, sobe = (Math.sin(b * 2) * 0.012 * q + Math.sin(this.folego * 1.55) * 0.0022 * (1 - q)) * solta, anda = Math.cos(b) * 0.007 * q * solta;
    // Inércia: a cabeça fica um pouco para trás quando o corpo arranca, para ou muda de lado
    const ax = clamp((v.vel.x - this.vx) / dt, -60, 60), az = clamp((v.vel.z - this.vz) / dt, -60, 60); this.vx = v.vel.x; this.vz = v.vel.z;
    const lado = S.lado.step(dt, -(ax * c - az * s) * 0.0007), frente = S.frente.step(dt, (-ax * s - az * c) * 0.0007), y = S.y.step(dt);
    const deLado = (v.vel.x * c - v.vel.z * s) / CORPO.correr, paraFrente = (-v.vel.x * s - v.vel.z * c) / CORPO.correr;
    const roll = S.roll.step(dt, clamp(-deLado, -1, 1) * 0.0125 + clamp(giro / Math.max(dt, 1e-3) * 0.0012, -0.007, 0.007)), abre = S.fov.step(dt);
    this.corrida = damp(this.corrida, v.ground ? clamp((paraFrente - 0.55) / 0.4, 0, 1) : this.corrida, 5, dt);

    const alto = 1.64 - v.crouch * 0.5 + this.degrau, X = (lado + anda) * solta, Z = frente * solta;
    if (v.alive) cam.position.set(v.pos.x + c * X + s * Z, v.pos.y + alto + clamp(y, -0.13, 0.05) * lerp(1, 0.35, ads) * k + sobe, v.pos.z - s * X + c * Z);
    else cam.position.set(v.pos.x, v.pos.y + Math.max(0.28, alto - v.fall * 1.4), v.pos.z);
    cam.rotation.set(v.pitch + v.punch.y * recuo, v.yaw + v.punch.x * recuo, v.alive ? (roll + Math.sin(b) * 0.0016 * q) * lerp(1, 0.25, ads) * k * (luneta ? 0 : 1) : v.fall * 0.5);
    cam.fov = fov + (this.corrida * 2.2 + clamp(abre, -2, 2)) * solta;
    cam.updateProjectionMatrix();
  }
}
