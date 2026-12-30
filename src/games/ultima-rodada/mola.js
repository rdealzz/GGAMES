/** Mola com amortecimento, resolvida pela fórmula exata: dá o mesmo movimento a 30 ou a 240 quadros por segundo e nunca dispara. w = rapidez, z = freio (abaixo de 1 ela passa um pouco do ponto) */
export class Mola {
  constructor(w, z) { this.w = w; this.z = z; this.x = this.v = 0; }
  passo(dt, alvo = 0, w = this.w) {
    const y = this.x - alvo, k = this.z * w, q = w * Math.sqrt(1 - this.z * this.z), e = Math.exp(-k * dt), c = Math.cos(q * dt), s = Math.sin(q * dt) / q;
    this.x = alvo + e * (y * (c + k * s) + this.v * s); this.v = e * (this.v * (c - k * s) - y * w * w * s); return this.x;
  }
  bate(v) { this.v += v; }
  zera() { this.x = this.v = 0; }
}
