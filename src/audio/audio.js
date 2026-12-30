// Todos os sons são sintetizados na hora, sem arquivos de áudio.
import { store } from '../core/store.js';

export class Audio {
  constructor() {
    this.volume = store.get('volume', 0.6);
    this.ctx = null;
  }
  // Navegadores só liberam som depois de um clique ou tecla.
  start() {
    if (this.ctx) return this.ctx.resume();
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    this.ctx = new C();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  setVolume(v) {
    this.volume = v;
    store.set('volume', v);
    if (this.master) this.master.gain.value = v;
  }
  _out(gain, pan) {
    const g = this.ctx.createGain();
    g.gain.value = gain;
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(this.master);
    return g;
  }
  burst({ gain = 0.5, freq = 1200, q = 0.7, dur = 0.15, type = 'lowpass', pan = 0, delay = 0 }) {
    if (!this.ctx || gain < 0.004) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this._out(gain, pan);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f).connect(g);
    src.start(t, Math.random(), dur + 0.05);
  }
  tone({ gain = 0.3, freq = 440, to = freq, dur = 0.15, type = 'sine', pan = 0, delay = 0 }) {
    if (!this.ctx || gain < 0.004) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    const g = this._out(gain, pan);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  // Gemido: voz rouca que escorrega de um tom a outro, com duas ressonâncias de garganta
  gemido({ gain = 0.3, freq = 95, dur = 1.1, pan = 0, raiva = 0, delay = 0 }) {
    if (!this.ctx || gain < 0.004) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), g = this._out(gain, pan), n = c.createBufferSource(), ng = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(freq * (1.1 + raiva * 0.4), t); o.frequency.linearRampToValueAtTime(freq * (1.25 + raiva * 0.7), t + dur * 0.35); o.frequency.exponentialRampToValueAtTime(freq * 0.72, t + dur);
    v.frequency.value = 17 + raiva * 16; vg.gain.value = freq * 0.16; v.connect(vg).connect(o.frequency); n.buffer = this.noise; ng.gain.value = 0.22 + raiva * 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.16, dur * 0.25)); g.gain.setValueAtTime(gain, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    for (const [f, k, q] of [[430 + raiva * 240, 1, 5], [980 + raiva * 420, 0.6, 7], [2300, 0.18, 4]]) { const b = c.createBiquadFilter(), w = c.createGain(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f * 0.8, t); b.frequency.linearRampToValueAtTime(f * 1.15, t + dur * 0.4); b.frequency.linearRampToValueAtTime(f * 0.7, t + dur); w.gain.value = k * 2.2; o.connect(b); ng.connect(b); b.connect(w).connect(g); }
    n.connect(ng); o.start(t); v.start(t); n.start(t, Math.random(), dur + 0.05); o.stop(t + dur + 0.05); v.stop(t + dur + 0.05);
  }
  // Som contínuo de ruído filtrado (mar, vento, pneu).
  loop(freq, type = 'lowpass') {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return { gain: g.gain, freq: f.frequency, para: () => { src.stop(); g.disconnect(); } };
  }
  suspend() { this.ctx?.suspend(); }
  dispose() { this.ctx?.close(); this.ctx = null; }
}
