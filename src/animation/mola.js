/** Mola com freio: persegue um alvo com peso. `k` é a força, `c` o freio; quanto menor o freio, mais balança. Serve à arma e à câmera */
export class Spring {
  constructor(k, c) { Object.assign(this, { k, c, x: 0, v: 0 }); }
  step(dt, to = 0) { const n = dt > 0.02 ? Math.ceil(dt * 100) : 2, h = dt / n; for (let i = 0; i < n; i++) { this.v += ((to - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; }
  /** Afina pelo que se sente: `hz` = balanços por segundo, `freio` de 0 (balança para sempre) a 1 (nem passa do ponto) */
  afina(hz, freio) { const w = hz * 6.2832; this.k = w * w; this.c = 2 * freio * w; this.ganho = w * Math.exp((freio / Math.sqrt(1 - freio * freio)) * Math.acos(freio)); }
  /** Pancada que leva a mola parada até `pico` (depois de `afina`) */
  bate(pico) { this.v += pico * this.ganho; }
  zera() { this.x = this.v = 0; }
}
