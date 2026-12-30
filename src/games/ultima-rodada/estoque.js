// Lugares fixos para o que nasce e some toda hora (granada, bola de energia, poeira, lasca, cápsula).
// Os objetos são feitos uma vez; quem acaba devolve o lugar e o próximo usa o mesmo. Durante a partida não sobra lixo para o navegador recolher.
export class Estoque {
  constructor(max, faz) { this.l = Array.from({ length: max }, faz); this.n = 0; }
  /** Um lugar livre. Sem nenhum, toma o de quem está mais perto do fim */
  pega() { const l = this.l; if (this.n < l.length) return l[this.n++]; let k = 0; for (let i = 1; i < l.length; i++) if (l[i].t < l[k].t) k = i; return l[k]; }
  /** Conta o tempo de todos e devolve o lugar de quem acabou. Os vivos ficam na mesma ordem */
  passa(dt) { const l = this.l; let n = 0; for (let i = 0; i < this.n; i++) { const o = l[i]; if ((o.t -= dt) > 0) { l[i] = l[n]; l[n++] = o; } } this.n = n; return n; }
  /** Devolve o lugar `i`: o último vivo vem para ele */
  solta(i) { const l = this.l, o = l[i]; l[i] = l[--this.n]; l[this.n] = o; }
  zera() { this.n = 0; }
}
