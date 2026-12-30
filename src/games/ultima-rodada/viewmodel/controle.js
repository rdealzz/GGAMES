import { clamp, lerp, smoothstep } from '../../../shared/util.js';
import { BOMBEIA, CICLO, CORTA, OLHA, PUXA, SACA, TROCA } from '../gestos.js';
import { suave } from '../maos.js';
import { Cartuchos } from './cartuchos.js';

const NADA = new Float64Array(6), LONGE = 99;

// O que a arma está fazendo: qual gesto manda, em que ponto ele está e onde ficam as peças que se mexem.
// Decide e mede o tempo; quem move a arma, as mãos e a faca lê daqui.
export class Controle {
  constructor() {
    this.tiro = this.saque = 9; this.olhar = LONGE; // segundos desde o último tiro, desde que a arma veio para a mão e desde que começou a inspeção
    this.gesto = ''; this.lado = -1; this.forte = false;
    this.rec = -1; this.vazia = false; this.recAntes = 0;
    this.desvio = new Float64Array(6); this.de = new Float64Array(6); this.desde = 9; this.dura = 0.25; this.emenda = 1; // ao trocar de gesto, sai de onde estava (`de`) e chega ao novo em `dura` segundos
    this.trocou = false; // este quadro começou um gesto novo: as mãos guardam a pose de onde saem
    this.puxa = this.ergue = 0; this.pente = null; this.cartuchos = new Cartuchos();
  }
  saca() { this.tiro = 9; this.saque = 0; this.olhar = LONGE; this.gesto = 'saca'; this.desde = 9; }
  /** A arma já está na mão: pula o gesto de sacar */
  pronta() { this.saque = 1; }
  dispara() { this.tiro = 0; this.olhar = LONGE; }
  golpeia(forte) { this.dispara(); this.forte = forte; this.lado = -this.lado; }
  inspeciona() { if (this.tiro > 0.3 && this.gesto !== 'ciclo') { this.olhar = 0; if (this.gesto === 'olha') this.gesto = ''; } }
  get olhando() { return this.olhar < OLHA[this.classe]?.fim - 0.9; }

  qual(E) {
    if (this.rec >= 0) return 'troca';
    if (E.faca && this.tiro < (this.forte ? 0.82 : 0.54)) return this.lado > 0 ? 'golpe1' : 'golpe2';
    if ((E.luneta && this.tiro < 1.3) || (E.bomba && this.tiro < BOMBEIA.fim)) return 'ciclo';
    return this.olhar < OLHA[E.classe].fim ? 'olha' : this.saque < 0.65 ? 'saca' : '';
  }
  curva(E) {
    switch (this.gesto) {
      case 'troca': return E.bomba ? this.cartuchos.deita : TROCA[E.info.hold][this.vazia ? 'vazia' : 'cheia'](this.rec);
      case 'golpe1': case 'golpe2': return CORTA[this.forte ? 'forte' : this.lado > 0 ? 'leve' : 'volta'](this.tiro);
      case 'ciclo': return (E.bomba ? BOMBEIA : CICLO).corpo(this.tiro);
      case 'olha': return OLHA[E.classe].corpo(this.olhar);
      case 'saca': return SACA[E.info.hold](this.saque);
      default: return NADA;
    }
  }
  /** sente(queda, torce): o tranco que as mãos dão na arma no meio de um gesto */
  passo(dt, E, p, sente) {
    this.classe = E.classe; this.tiro += dt; this.saque += dt; this.olhar += dt; if (E.falta || E.ads > 0.02) this.olhar = LONGE;
    this.rec = E.falta && !E.faca ? clamp(1 - E.falta / E.duracao, 0, 1) : -1;
    const g = this.qual(E); this.desde += dt; this.trocou = false;
    if (g !== this.gesto) {
      if (g !== 'saca') { this.de.set(this.desvio); this.desde = 0; this.dura = this.tiro < 0.05 ? 0.13 : 0.3; this.trocou = true; }
      this.gesto = g; if (g === 'troca') { this.vazia = E.municao === 0; this.recAntes = 0; }
    }
    if (E.bomba) this.cartuchos.passo(E.recarga, this.rec, E.duracao);
    const alvo = this.curva(E); this.emenda = this.desde < this.dura ? suave(this.desde / this.dura) : 1;
    for (let i = 0; i < 6; i++) this.desvio[i] = lerp(this.de[i], alvo[i], this.emenda);
    this.pecas(E, p, sente);
  }
  // Ferrolho: recua a cada tiro e trava aberto com o pente vazio. puxa: 0 a 1 do curso; ergue: 0 a 1 da alavanca do rifle de precisão
  pecas(E, p, sente) {
    const { rec, tiro: T, vazia, cartuchos: c } = this; let puxa = E.luneta || E.bomba ? 0 : Math.max(0, 1 - T / 0.085) * (T < 0.012 ? T / 0.012 : 1), ergue = 0; this.pente = null;
    if (E.pistola && E.municao === 0 && rec < 0.79) puxa = 1;
    if (E.bomba) { if (rec >= 0) this.pente = c.cartucho; puxa = Math.max(this.gesto === 'ciclo' ? BOMBEIA.telha(T)[0] : 0, c.telha); }
    else if (rec >= 0) {
      this.pente = TROCA[E.info.hold].pente(rec); if (vazia && !E.luneta) puxa = Math.max(rec < 0.79 && E.pistola ? 1 : 0, PUXA(rec)[0] * (E.pistola ? 1.12 : 1));
      for (const [quando, queda, torce, so] of p.impulsos.recarga) if (this.recAntes < quando && rec >= quando && (!so || vazia)) sente(queda, torce);
      this.recAntes = rec;
    }
    if (this.gesto === 'olha' && !E.faca) { const t = this.olhar, k = OLHA[E.classe].puxa(t)[0]; if (E.luneta) { ergue = smoothstep(3.0, 3.2, t) * (1 - smoothstep(3.85, 4.02, t)); puxa = k * 1.4; } else puxa = Math.max(puxa, k); }
    if (this.gesto === 'ciclo' && !E.bomba) [ergue, puxa] = CICLO.ferrolho(T);
    this.puxa = puxa; this.ergue = ergue;
  }
}
