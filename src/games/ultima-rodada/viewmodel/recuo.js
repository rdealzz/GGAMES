import { desenho } from '../coice.js';
import { Mola } from '../mola.js';
import { forca } from '../tranco.js';

// O coice que se vê na arma. Para onde a bala vai e quanto a mira sobe é regra do jogo (coice.js), não daqui.
export class Recuo {
  sinais = ['tranco', 'bico', 'torce', 'vira']; T = new Mola(1, 0.5); B = new Mola(1, 0.5); R = new Mola(1, 0.5); V = new Mola(1, 0.5); // para trás, cano para cima, torção e lado
  liga(p) { for (const [m, k] of [[this.T, p.tranco], [this.B, p.bico], [this.R, p.torce], [this.V, p.vira]]) [m.w, m.z] = k; }
  empurra(torce) { this.R.bate(torce); }
  /** Um tiro, o de número n da rajada. O empurrão segue o desenho do recuo, então a arma pende para o lado em que a mira vai. p: impulsos.tiro do perfil */
  dispara(w, n, p) {
    const f = forca(w), D = desenho(w), x = D[Math.min(D.length - 1, Math.max(0, Math.floor(n)))][0] / (w.lado || 1), sorte = () => Math.random() - 0.5;
    this.T.bate(p.tranco * f); this.B.bate((p.bico + Math.random() * p.bicoSorte) * f); this.R.bate(sorte() * p.torce * f + x * p.torceDesenho); this.V.bate((x * p.viraDesenho + sorte() * p.vira) * f); return f;
  }
  passo(dt, E, p, s) { s[0] = this.T.passo(dt); s[1] = this.B.passo(dt); s[2] = this.R.passo(dt); s[3] = this.V.passo(dt); }
}
