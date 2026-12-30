/** Mola com amortecimento, resolvida pela fórmula exata: dá o mesmo movimento a 30 ou a 240 quadros por segundo e nunca dispara.
 *  w = rapidez, z = freio: abaixo de 1 ela passa do ponto e volta, 1 chega sem passar, acima de 1 chega arrastada */
export class Mola {
  constructor(w, z) { this.w = w; this.z = z; this.x = this.v = 0; }
  passo(dt, alvo = 0, w = this.w) {
    const y = this.x - alvo, k = this.z * w, d = 1 - this.z * this.z, q = w * Math.sqrt(Math.abs(d)), e = Math.exp(-k * dt), a = q * dt;
    const c = d > 0 ? Math.cos(a) : Math.cosh(a), s = a < 1e-6 ? dt : (d > 0 ? Math.sin(a) : Math.sinh(a)) / q;
    this.x = alvo + e * (y * (c + k * s) + this.v * s); this.v = e * (this.v * (c - k * s) - y * w * w * s); return this.x;
  }
  bate(v) { this.v += v; }
  zera() { this.x = this.v = 0; }
}
