import { clamp } from '../../shared/util.js';
import { store } from '../../shared/store.js';

// Som do avião, das armas e a trilha de sintetizador. Tudo feito na hora, sem arquivo nenhum.
const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
// Quatro compassos por volta: baixo em colcheias, acordes largos e uma melodia que entra na caçada
const BAIXO = [40, 40, 36, 38], ACORDES = [[64, 67, 71], [64, 67, 72], [60, 64, 67], [62, 66, 69]], MELODIA = [[76, 0, 0, 74, 0, 71, 0, 0, 74, 0, 0, 76, 0, 79, 0, 0], [79, 0, 78, 0, 76, 0, 0, 0, 74, 0, 76, 0, 0, 0, 71, 0], [72, 0, 0, 74, 0, 76, 0, 0, 79, 0, 0, 76, 0, 74, 0, 0], [78, 0, 0, 0, 74, 0, 78, 0, 81, 0, 0, 0, 0, 0, 0, 0]];
export class Som {
  constructor(audio) { this.a = audio; this.nivel = 0; this.vol = store.get('caca.musica', 0.5); this.passo = 0; this.prox = 0; }
  musica(v) { this.vol = v; store.set('caca.musica', v); if (this.gm) this.gm.gain.value = v * 0.5; }
  liga() {
    const a = this.a; a.start(); if (!a.ctx || this.on) return; this.on = true; const c = a.ctx; this.ronco = a.loop(320); this.chiado = a.loop(2400, 'bandpass'); this.fogo = a.loop(95); this.vento = a.loop(900, 'bandpass');
    this.turb = c.createOscillator(); this.turb.type = 'sawtooth'; this.tf = c.createBiquadFilter(); this.tf.type = 'bandpass'; this.tf.Q.value = 7; this.tg = c.createGain(); this.tg.gain.value = 0; this.turb.connect(this.tf).connect(this.tg).connect(a.master); this.turb.start();
    this.arma = c.createOscillator(); this.arma.type = 'square'; this.arma.frequency.value = 62; this.ag = c.createGain(); this.ag.gain.value = 0; const af = c.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 900; this.arma.connect(af).connect(this.ag).connect(a.master); this.arma.start(); this.an = a.loop(1500);
    this.tom = c.createOscillator(); this.tom.type = 'square'; this.tomG = c.createGain(); this.tomG.gain.value = 0; const lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 2600; this.tom.connect(lf).connect(this.tomG).connect(a.master); this.tom.start();
    this.gm = c.createGain(); this.gm.gain.value = this.vol * 0.5; const eco = c.createDelay(1), eg = c.createGain(), ef = c.createBiquadFilter(); eco.delayTime.value = 0.36; eg.gain.value = 0.34; ef.type = 'lowpass'; ef.frequency.value = 2200; this.eco = c.createGain(); this.eco.connect(eco).connect(ef).connect(eg).connect(eco); ef.connect(this.gm); this.gm.connect(a.master); this.prox = c.currentTime + 0.2;
  }
  cala() { if (!this.on) return; const t = this.a.ctx.currentTime; for (const g of [this.ronco.gain, this.chiado.gain, this.fogo.gain, this.vento.gain, this.tg.gain, this.ag.gain, this.an.gain, this.tomG.gain]) g.setTargetAtTime(0, t, 0.08); }
  /** d: { motor, queima, v (0 a 1), g, atira, trava (0 nada, 1 buscando, 2 travou), perigo (0 a 1; 0 = nenhum míssil), mira (inimigo travando), dentro } */
  voo(d) {
    if (!this.on) return; const t = this.a.ctx.currentTime, s = (p, v, k = 0.07) => p.setTargetAtTime(v, t, k), k = d.dentro ? 0.5 : 1; s(this.ronco.gain, (0.1 + d.motor * 0.2) * k); s(this.ronco.freq, (d.dentro ? 170 : 260) + d.motor * 380 + d.queima * 260); s(this.chiado.gain, (0.012 + d.motor * 0.03) * k); s(this.chiado.freq, 1500 + d.motor * 2300); s(this.fogo.gain, d.queima * 0.75); s(this.vento.gain, d.v * d.v * 0.09 + Math.max(0, d.g - 4) * 0.018); s(this.vento.freq, 500 + d.v * 1300 + d.g * 40);
    s(this.turb.frequency, 190 + d.motor * 430 + d.queima * 60); s(this.tf.frequency, 900 + d.motor * 2200); s(this.tg.gain, (0.01 + d.motor * 0.016) * k); s(this.ag.gain, d.atira ? 0.26 : 0, 0.012); s(this.an.gain, d.atira ? 0.3 : 0, 0.015);
    // Avisos: míssil chegando fica mais rápido quanto mais perto
    let f = 0, on = 0; if (d.perigo > 0) { f = 1180; on = (t * (4 + d.perigo * 15)) % 1 < 0.55 ? 0.085 : 0; } else if (d.mira) { f = 640; on = (t * 3.4) % 1 < 0.4 ? 0.05 : 0; } else if (d.trava === 2) { f = 1520; on = 0.03; } else if (d.trava === 1) { f = 900; on = (t * 7) % 1 < 0.4 ? 0.028 : 0; } if (f) this.tom.frequency.setValueAtTime(f, t); this.tomG.gain.setTargetAtTime(on, t, 0.004);
  }
  /** Trilha. nivel: 0 menu, 1 voo, 2 combate, 3 chefe */
  toca(nivel) {
    if (!this.on || this.a.ctx.state !== 'running') return; const c = this.a.ctx, bpm = [92, 112, 132, 140][nivel], d = 60 / bpm / 4; if (this.prox < c.currentTime - 0.5) this.prox = c.currentTime + 0.05; if (this.vol < 0.01) { this.prox = c.currentTime; return; }
    while (this.prox < c.currentTime + 0.16) { const p = this.passo++, s = p % 16, b = (p >> 4) % 4, volta = (p >> 6) % 4, t = this.prox; this.prox += d; const r = BAIXO[b];
      if (nivel ? s % 2 === 0 : s === 0 || s === 10) this.nota(N(r - (s % 8 === 6 && nivel > 1 ? -12 : 0)), t, nivel ? d * 1.7 : d * 7, 'sawtooth', nivel > 1 ? 0.2 : 0.15, nivel > 1 ? 620 : 340, 5);
      if (s === 0) for (const n of ACORDES[b]) for (const q of [-4, 4]) this.nota(N(n - 12) * (1 + q / 1500), t, d * 15.5, 'sawtooth', nivel ? 0.03 : 0.045, nivel ? 1100 : 850, 1, 0.35);
      if (nivel === 0 && s % 4 === 2) this.nota(N(ACORDES[b][(s >> 2) % 3] + 12), t, d * 3, 'triangle', 0.05, 3000, 1, 0.01, true);
      if (nivel >= 1) { if (s % 8 === 0 || (nivel > 1 && s === 10)) this.bumbo(t); if (s % 8 === 4) this.caixa(t); if (s % 2 === 0 || nivel > 2) this.chimbal(t, s % 4 === 2 ? 0.05 : 0.025); }
      if (nivel >= 2) { this.nota(N(ACORDES[b][[0, 1, 2, 1][s % 4]] + (s % 8 > 3 ? 12 : 0)), t, d * 0.9, 'square', 0.022, 2400, 2, 0.003, true); const m = MELODIA[b][s]; if (m && volta > 0) this.nota(N(m), t, d * 2.6, 'sawtooth', 0.06, 2600, 2, 0.01, true); } }
  }
  nota(f, t, d, tipo, g, corte, q = 1, sobe = 0.006, eco = false) { const c = this.a.ctx, o = c.createOscillator(), fl = c.createBiquadFilter(), v = c.createGain(); o.type = tipo; o.frequency.value = f; fl.type = 'lowpass'; fl.Q.value = q; fl.frequency.setValueAtTime(corte, t); fl.frequency.exponentialRampToValueAtTime(Math.max(120, corte * 0.45), t + d); v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + sobe); v.gain.setValueAtTime(g, t + Math.max(sobe, d * 0.6)); v.gain.exponentialRampToValueAtTime(0.0004, t + d); o.connect(fl).connect(v).connect(this.gm); if (eco) v.connect(this.eco); o.start(t); o.stop(t + d + 0.02); }
  bumbo(t) { const c = this.a.ctx, o = c.createOscillator(), v = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); v.gain.setValueAtTime(0.5, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.24); o.connect(v).connect(this.gm); o.start(t); o.stop(t + 0.26); }
  ruido(t, d, g, f, tipo) { const c = this.a.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.a.noise; fl.type = tipo; fl.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(fl).connect(v).connect(this.gm); s.start(t, Math.random(), d + 0.02); }
  caixa(t) { this.ruido(t, 0.24, 0.34, 1500, 'bandpass'); this.ruido(t, 0.1, 0.2, 500, 'lowpass'); } chimbal(t, g) { this.ruido(t, 0.05, g, 7500, 'highpass'); }
  lanca(k) { this.a.burst({ gain: 0.6 * k, freq: 1900, dur: 0.9 }); this.a.burst({ gain: 0.5 * k, freq: 380, dur: 1.5 }); }
  explosao(d, k = 1) { const g = clamp(1.15 - d / 5200, 0, 1) * k, at = Math.min(1.6, d / 1900); this.a.burst({ gain: 0.95 * g, freq: 190 + 900 * g, dur: 1.7, delay: at }); this.a.burst({ gain: 0.8 * g, freq: 70, dur: 2.6, delay: at }); if (d < 900) this.a.burst({ gain: 0.4 * g, freq: 3000, dur: 0.35, delay: at }); }
  ferido(q) { this.a.burst({ gain: Math.min(0.8, 0.2 + q * 0.03), freq: 900, dur: 0.18 }); this.a.tone({ gain: 0.14, freq: 210, to: 70, dur: 0.16, type: 'square' }); }
  acerto() { const t = performance.now(); if (t - (this.ta || 0) < 60) return; this.ta = t; this.a.tone({ gain: 0.09, freq: 2100, to: 1500, dur: 0.05, type: 'triangle' }); }
  iscas() { for (let i = 0; i < 5; i++) this.a.burst({ gain: 0.3, freq: 2600, dur: 0.13, delay: i * 0.09 }); }
  travou(k = 1) { this.a.tone({ gain: 0.09 * k, freq: 1300, to: 1900, dur: 0.09, type: 'square' }); } clique() { this.a.tone({ gain: 0.09, freq: 880, to: 1180, dur: 0.05, type: 'triangle' }); } nada() { this.a.tone({ gain: 0.1, freq: 200, to: 150, dur: 0.1, type: 'square' }); }
  radio() { this.a.burst({ gain: 0.11, freq: 1900, q: 2, dur: 0.09, type: 'bandpass' }); this.a.tone({ gain: 0.045, freq: 1250, dur: 0.05, type: 'square', delay: 0.05 }); }
  abate() { [76, 79, 83].forEach((n, i) => this.a.tone({ gain: 0.11, freq: N(n), dur: 0.26, type: 'triangle', delay: i * 0.07 })); } onda() { [52, 59, 64].forEach((n, i) => this.a.tone({ gain: 0.16, freq: N(n), dur: 0.7, type: 'sawtooth', delay: i * 0.11 })); }
  vitoria() { [[64, 0], [67, 0.16], [71, 0.32], [76, 0.48], [79, 0.8], [76, 0.8], [71, 0.8]].forEach(([n, d]) => this.a.tone({ gain: 0.13, freq: N(n), dur: 1.3, type: 'sawtooth', delay: d })); } trovao() { this.a.burst({ gain: 0.7, freq: 130, dur: 3.4, delay: 0.5 + Math.random() }); this.a.burst({ gain: 0.25, freq: 600, dur: 1.2, delay: 0.5 }); } catapulta() { this.a.burst({ gain: 0.9, freq: 520, dur: 2.1 }); this.a.tone({ gain: 0.3, freq: 60, to: 190, dur: 1.9, type: 'sawtooth' }); }
}
