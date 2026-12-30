import { clamp, damp, smoothstep } from '../../shared/util.js';
import { Mola, ruido, vagueia } from './vista/molas.js';

const TAU = Math.PI * 2;

// Câmera: o que a cabeça sente quando o corpo anda, respira, vira, pula, cai, atira e leva susto. Sai daqui só um desvio pequeno para somar.
// Regra: o balanço mexe na posição, na inclinação lateral e no campo de visão, nunca no ponto para onde se olha, porque o tiro sai do
// centro da tela. A única exceção é o pouso, que baixa a vista um instante, e só sem mirar.
// Não conhece a arma nem as mãos: trabalha com os mesmos Sinais que elas, cada uma do seu jeito.
export class Olhos {
  constructor() {
    Object.assign(this, { x: 0, y: 0, z: 0, pitch: 0, roll: 0, fov: 0, cx: 0, cy: 0, susto: 0, forte: 1, lado: 1, vf: 1, vl: 1 });
    this.M = { queda: new Mola(14.5, 0.68), aceno: new Mola(11.5, 0.62), tomba: new Mola(9.7, 0.82), ix: new Mola(11.4, 0.8), iz: new Mola(11.4, 0.8), tiro: new Mola(34, 0.38), tras: new Mola(30, 0.7), fov: new Mola(5.5, 0.95), cx: new Mola(85), cy: new Mola(85) };
  }
  zera() { for (const m of Object.values(this.M)) m.zera(); this.susto = 0; }
  pousa(v) { const k = Math.min(1.3, v / 8); this.M.queda.empurra(-0.115 * k); this.M.aceno.empurra(-0.021 * k); this.M.tomba.empurra((Math.random() < 0.5 ? -1 : 1) * 0.007 * k); }
  pula() { this.M.queda.empurra(-0.01); } // o corpo sobe e a cabeça chega um tico depois
  /** `forca`: 1 = fuzil. A coronha bate no ombro e a cabeça balança junto */
  atira(forca) { this.M.tiro.empurra((Math.random() < 0.5 ? -1 : 1) * (0.0022 + Math.random() * 0.0018) * forca); this.M.tras.empurra(0.0045 * forca); }
  /** Susto que vem de fora: explosão perto, pancada. 0 a 1 */
  treme(k) { this.susto = Math.min(1, this.susto + k); }

  /** s: Sinais. coice: o recuo da mira {x, y}. ads: 0 a 1, quanto a arma está no olho. forca: a preferência de quem joga, 0 a 1 */
  update(dt, s, coice, ads, forca) {
    const M = this.M; if (s.novo) { this.zera(); M.cx.zera(coice.x); M.cy.zera(coice.y); }
    // O recuo da mira salta de uma vez na regra do jogo; aqui ele leva uns 30 ms, e no tiro seguinte a imagem já está no lugar certo
    this.cx = M.cx.passo(dt, coice.x); this.cy = M.cy.passo(dt, coice.y);

    const solto = 1 - ads * 0.8, a = s.ritmo * (1 - s.agacha * 0.3) * solto, p = s.passada, c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    // Passo: a cabeça afunda logo depois que o pé bate e vai para cima da perna que segura o peso. Cada passo sai com uma força
    if (s.pisou) { this.vf = 0.8 + Math.random() * 0.4; this.vl = 0.78 + Math.random() * 0.44; }
    this.forte = damp(this.forte, this.vf, 9, dt); this.lado = damp(this.lado, this.vl, 9, dt);
    const by = -Math.cos((p - 0.12) * TAU) * 0.0115 * a * this.forte, bx = Math.sin(p * Math.PI) * 0.0078 * a * this.lado;
    // Respiração: funda depois de correr. O peito levanta a cabeça, e ela nunca para no mesmo lugar
    const ar = (s.ar01 - 0.5) * 0.0042 * s.fundo * (1 - Math.min(1, s.ritmo) * 0.75) * solto, vx = vagueia(s.t * 0.33, 21) * 0.0022 * solto, vr = vagueia(s.t * 0.27, 23) * 0.0011;
    // Inércia: a cabeça fica para trás quando o corpo arranca e passa da linha quando ele freia
    const ix = M.ix.passo(dt, clamp(-s.trancoX * 0.011, -0.035, 0.035)) + bx + vx, iz = M.iz.passo(dt, clamp(-s.trancoZ * 0.011, -0.035, 0.035)) - M.tras.passo(dt);
    const queda = clamp(M.queda.passo(dt), -0.19, 0.05), aceno = M.aceno.passo(dt);
    // Inclina para dentro da curva, para o lado do passo e no tranco do corpo
    const tomba = M.tomba.passo(dt, clamp(-s.lado * 0.0023 - s.trancoX * 0.003 + clamp(s.giro * 0.0013, -0.008, 0.008), -0.026, 0.026));
    // Tremor miúdo: ruído rápido que morre sozinho
    this.susto *= Math.exp(-dt * 3.6); const k = this.susto * this.susto, t = s.t * 19, tr = k * 0.03 * ruido(t, 31) + M.tiro.passo(dt), tx = k * 0.028 * ruido(t, 33), ty = k * 0.028 * ruido(t, 35);

    this.x = ((ix + tx) * c - iz * n) * forca; this.z = (-(ix + tx) * n - iz * c) * forca;
    this.y = (by + ar + queda + ty) * forca;
    this.pitch = aceno * (1 - ads) * forca;
    this.roll = ((tomba + vr) * (1 - ads * 0.5) - Math.sin(p * Math.PI) * 0.0018 * a * this.lado + tr) * forca;
    // Embalado de frente, o campo de visão abre um pouco; subindo num pulo, um tico. Com a arma no olho, nada
    this.fov = M.fov.passo(dt, smoothstep(0.25, 0.9, s.embalo) * 2.6 + s.ar * 0.7) * (1 - ads) * forca;
  }
}
