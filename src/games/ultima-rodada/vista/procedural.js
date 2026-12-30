import { clamp } from '../../../shared/util.js';
import { Mola, macio, ruido } from './molas.js';

// Movimento físico da arma: o que não é animação, é peso. Cada efeito é uma mola própria, e todas correm juntas:
//  atraso    a câmera vira primeiro, a arma chega alguns milissegundos depois, e a pesada demora mais e passa do ponto
//  inércia   arrancar, frear, andar de lado, subir, cair e pousar empurram a arma para o lado contrário
//  passo     cada pé que bate dá um tranco pequeno, nunca igual ao anterior
//  coice     recua, sobe, vira e torce, cada um com o seu ritmo de volta
// Sai daqui um deslocamento `p` (metros) e um giro `r` (radianos) para aplicar em volta do pivô da arma.
export class Procedural {
  constructor() {
    this.p = new Float64Array(3); this.r = new Float64Array(3); this.t = 0;
    this.M = { atrasoX: new Mola(14, 0.6), atrasoY: new Mola(14, 0.6), x: new Mola(11, 0.7), y: new Mola(13, 0.52), z: new Mola(11, 0.72), tomba: new Mola(9.5, 0.78), bicoX: new Mola(12.5, 0.55), recuo: new Mola(28, 0.6), sobe: new Mola(19, 0.55), vira: new Mola(17, 0.5), torce: new Mola(18, 0.42), aperta: new Mola(26, 0.6) };
  }
  zera() { for (const m of Object.values(this.M)) m.zera(); }
  usa(P) { const M = this.M; this.P = P; for (const m of [M.atrasoX, M.atrasoY]) m.afina(P.w, P.z); M.recuo.afina(P.wz); M.sobe.afina(P.wg); M.vira.afina(P.wg * 0.92); M.torce.afina(P.wg * 0.95); }

  /** `lado`: para onde o recuo desta arma puxa neste tiro (-1 a 1) */
  tiro(lado = 0) {
    const { M, P } = this, u = 0.9 + Math.random() * 0.2, h = Math.random() - 0.5;
    M.recuo.empurra(P.recua * u); M.sobe.empurra(P.sobe * (0.88 + Math.random() * 0.24)); M.vira.empurra((lado * 0.34 + h * 0.5) * P.sobe); M.torce.empurra((-lado * 0.5 + h * 1.3) * (0.012 + P.sobe * 0.45)); M.y.empurra(-0.0022 * P.forca); M.aperta.empurra(1);
  }
  pousa(v) { const { M } = this, k = Math.min(1.25, v / 8); M.y.empurra(-0.042 * k); M.bicoX.empurra(-0.062 * k); M.tomba.empurra((Math.random() < 0.5 ? -1 : 1) * 0.035 * k); M.z.empurra(0.014 * k); M.aperta.empurra(0.6 * k); }
  pula() { const { M } = this; M.y.empurra(-0.017); M.bicoX.empurra(0.022); M.z.empurra(0.006); }
  /** Tranco avulso: encaixar o carregador, soltar o ferrolho, acertar a mira */
  tranco(y, torce = 0, z = 0) { const { M } = this; M.y.empurra(y); M.torce.empurra(torce); M.recuo.empurra(z); }

  /** `mira`: 0 a 1. `s`: Sinais */
  passo(dt, s, mira) {
    const { M, P, p, r } = this, solto = 1 - mira; this.t += dt;
    if (s.pisou && s.cheio > 0.25) { // o pé bateu: o peso desce pelo braço
      const k = Math.min(1, s.cheio) * (0.75 + 0.5 * Math.random()) * (1 - s.agacha * 0.4) * (0.35 + 0.65 * solto), d = s.direito ? 1 : -1;
      M.y.empurra(-0.0042 * k); M.bicoX.empurra(-0.0085 * k); M.tomba.empurra(d * 0.007 * k); M.z.empurra(0.0018 * k);
    }
    if (Math.abs(s.desce) > 0.5) { M.y.v += s.desce * 0.3 * dt; M.bicoX.v += s.desce * 0.5 * dt; } // agachar deixa a arma no alto um instante, e levantar o contrário
    const ay = M.atrasoY.passo(dt, macio(-s.giro * P.atraso, P.solta)), ax = M.atrasoX.passo(dt, macio(-s.sobe * P.atraso, P.solta * 0.8));
    const x = M.x.passo(dt, clamp(-s.lado * 0.0014 - s.trancoX * 0.0075, -0.024, 0.024)), z = M.z.passo(dt, clamp(s.frente * 0.0016 + s.trancoZ * 0.0085, -0.024, 0.026)), y = M.y.passo(dt, s.chao ? 0 : clamp(-s.vy * 0.0088, -0.03, 0.04));
    const tomba = M.tomba.passo(dt, clamp(-s.lado * 0.0125 - s.trancoX * 0.016, -0.1, 0.1)), bico = M.bicoX.passo(dt, s.chao ? clamp(s.trancoZ * 0.007, -0.03, 0.03) : clamp(-s.vy * 0.0155, -0.05, 0.075));
    const rec = M.recuo.passo(dt), sobe = M.sobe.passo(dt), vira = M.vira.passo(dt), torce = M.torce.passo(dt); this.mao = M.aperta.passo(dt);
    this.ay = ay; this.ax = ax; this.recuo = rec; this.sobe = sobe; this.balanco = tomba;
    // Com a arma no olho ela gira em volta do ponto da mira (ver `pivo` em visao.js): o corpo da arma mexe, o ponto não sai do centro
    const g = 1 - mira * 0.76, q = 1 - mira * 0.7;
    p[0] = (x + ay * 0.03) * solto; p[1] = (y - ax * 0.02) * solto; p[2] = z * solto + rec * (1 - mira * 0.3);
    r[0] = ax * g + bico * q * (1 - mira * 0.5) + sobe * (1 - mira * 0.74); r[1] = ay * g + vira * (1 - mira * 0.8); r[2] = ay * 0.62 * g + tomba * (1 - mira * 0.55) + torce * (1 - mira * 0.55);
  }
}
