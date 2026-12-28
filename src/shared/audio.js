// Todos os sons são sintetizados na hora, sem arquivos de áudio.
import { store } from './store.js';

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
    return { gain: g.gain, freq: f.frequency };
  }
  suspend() { this.ctx?.suspend(); }
  dispose() { this.ctx?.close(); this.ctx = null; }
}
