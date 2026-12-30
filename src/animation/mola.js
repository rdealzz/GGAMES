/** Mola com freio: persegue um alvo com peso. `k` é a força, `c` o freio; quanto menor o freio, mais balança. Serve à arma e à câmera */
export class Spring {
  constructor(k, c) { Object.assign(this, { k, c, x: 0, v: 0 }); }
  step(dt, to = 0) { for (let i = 0; i < 2; i++) { const h = dt / 2; this.v += ((to - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; }
  zera() { this.x = this.v = 0; }
}
