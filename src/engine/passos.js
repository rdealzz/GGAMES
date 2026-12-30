// Relógio das regras: passos sempre do mesmo tamanho, qualquer que seja a taxa de quadros.
// Pulo, recuo e cadência saem iguais a 30, 144 ou 500 quadros por segundo, e uma partida pode ser repetida passo a passo.
export const TICK = 1 / 128;

export class Passos {
  constructor(passo = TICK, max = 8) { Object.assign(this, { passo, max, sobra: 0, n: 0 }); }
  /** Gasta `dt` em passos inteiros; `faz(passo)` devolve false para parar no meio (a partida acabou). O que falta para o próximo fica guardado */
  avanca(dt, faz) {
    this.sobra = Math.min(this.sobra + dt, this.passo * this.max); // engasgo longo não vira uma avalanche de passos
    let n = 0;
    while (this.sobra >= this.passo - 1e-9) { this.sobra -= this.passo; this.n++; n++; if (faz(this.passo) === false) break; }
    return n;
  }
  /** Quanto do próximo passo já correu, de 0 a 1: é onde a imagem fica entre o passo anterior e o atual */
  get alfa() { return Math.max(0, Math.min(1, this.sobra / this.passo)); }
  zera() { this.sobra = 0; }
}
