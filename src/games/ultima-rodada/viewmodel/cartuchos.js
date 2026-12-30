import { clamp } from '../../../shared/util.js';
import { BOMBEIA, TUBO } from '../gestos.js';
import { suave } from '../maos.js';
import { BOMBA } from '../weapons.js';

const PARADO = [0, 0, 0, 0, 0], prende = (v) => clamp(v, 0, 1);

/** Recarga da escopeta de bomba: onde estão a arma, o cartucho e a mão neste instante */
export class Cartuchos {
  constructor() { this.telha = 0; this.leva = 0; this.mao = PARADO; this.cartucho = PARADO; this.deita = [0, 0, 0, 0, 0, 0]; }
  /** rec: 0 a 1 na recarga inteira, ou -1 fora dela. R: o que o jogo decidiu ao começar (recarga em weapons.js) */
  passo(R, rec, total) {
    this.telha = 0; if (rec < 0) return;
    const t = (rec * total) / (R?.k || 1), n = R?.n || 4, x = (t - BOMBA.entra) / BOMBA.cada, i = clamp(Math.floor(x), 0, n - 1), c = prende(x - i), sobra = t - BOMBA.entra - n * BOMBA.cada, fim = R?.vazia ? BOMBA.puxa : BOMBA.fim;
    const m = (this.mao = TUBO.mao(x < 0 ? 0 : c)), k = suave(t / (BOMBA.entra * 0.9)) * (1 - suave(sobra / fim)), [e, s] = x >= 0 && x < n ? TUBO.tranco(c) : [0, 0];
    this.leva = x < 0 ? prende(t / BOMBA.entra) : 1 - prende(sobra / (R?.vazia ? 0.3 : fim));
    // O cartucho fica na ponta dos dedos, com o vermelho para fora, e escorrega para dentro no fim
    const q = x >= 0 && x < n && c < 0.77 ? m : x < 0 ? TUBO.mao(0) : null, a = q ? 0.022 * (1 - prende((c - 0.6) / 0.16)) : 0; this.cartucho = q ? [q[0], q[1] + Math.sin(q[3]) * a, q[2] - Math.cos(q[3]) * a, q[3], q[4]] : PARADO;
    if (R?.vazia && sobra > 0.3) this.telha = BOMBEIA.telha(sobra - 0.3 + 0.17)[0];
    this.deita = TUBO.deita.map((v, j) => v * k + (j === 1 ? e * 0.004 : j === 3 ? e * 0.018 - s * 0.01 : j === 5 ? e * 0.02 : 0) * k);
  }
}
