// O relógio das regras anda sozinho: 128 passos iguais por segundo, em qualquer tela. A 30 ou a 240 quadros por segundo o pulo tem a mesma altura,
// o tiro a mesma cadência e o bot a mesma mira. A imagem quase nunca cai bem em cima de um passo: por isso cada um é desenhado entre onde estava e onde está
// (ver Fighter.poeNoQuadro). O movimento chega à tela com até 8 ms de atraso, e o olhar do mouse, que não passa por aqui, com nenhum.
export const TIQUE = 1 / 128;
export class Relogio {
  constructor() { this.zera(); }
  zera() { this.resto = 0; this.alfa = 1; }
  /** Soma o tempo do quadro e devolve quantos passos cabem. O que passar de 0,1 s é perdoado: melhor o jogo atrasar do que travar tentando alcançar */
  passos(dt) { this.resto = Math.min(this.resto + dt, 0.1); const n = Math.floor(this.resto / TIQUE + 1e-6); this.resto = Math.max(0, this.resto - n * TIQUE); this.alfa = this.resto / TIQUE; return n; }
}
