import { Spring, clamp } from '../../../shared/util.js';

// O coice que se vê na arma. Para onde a bala vai e quanto a mira sobe é regra do jogo (weapons.js e Game.coice), não daqui.
export class Recuo {
  sinais = ['tranco', 'torce']; Z = new Spring(0, 0); R = new Spring(0, 0);
  liga(p) { [this.Z.k, this.Z.c] = p.tranco; [this.R.k, this.R.c] = p.torce; }
  empurra(torce) { this.R.v += torce; }
  /** Um tiro. Devolve o puxão para o lado, que é da camada do atraso */
  dispara(kick, p) {
    const f = clamp(kick * p.porKick, p.min, p.max); this.Z.v += p.tranco * f; this.R.v += (Math.random() - 0.5) * p.torce * f;
    return (Math.random() - 0.5) * p.lado * f;
  }
  passo(dt, E, p, s) { s[0] = this.Z.step(dt); s[1] = this.R.step(dt); }
}
