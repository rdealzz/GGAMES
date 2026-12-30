import { lerp } from '../../../shared/util.js';
import { EIXOS } from './camadas.js';

const Q = new Float64Array(6), M = new Float64Array(6), em = (o, k) => o?.[k] || 0;

// Junta tudo num lugar e num giro para a arma: repouso + camadas + gesto, do quadril ao olho
export class Postura {
  constructor(raiz) { this.raiz = raiz; }
  poe(p, camadas, gesto, mira) {
    const o = p.noOlho, { position: P, rotation: A } = this.raiz;
    for (let j = 0; j < 6; j++) Q[j] = p.repouso[EIXOS[j]] + camadas.quadril[j] + gesto[j];
    if (mira > 0 && o) { // no olho, a mira da arma fica no centro exato da tela
      const arco = Math.sin(mira * Math.PI);
      for (let j = 0; j < 6; j++) { M[j] = camadas.mira[j] + gesto[j] * em(p.gesto.mira, EIXOS[j]); if (j === 1) M[j] -= o.y; if (j === 2) M[j] -= o.d + o.z; Q[j] = lerp(Q[j], M[j], mira) + arco * em(p.arco, EIXOS[j]) * (j > 2 ? 1 - mira : 1); }
    }
    P.set(Q[0], Q[1], Q[2]); A.set(Q[3], Q[4], Q[5], 'YXZ'); this.raiz.updateMatrix();
  }
}
