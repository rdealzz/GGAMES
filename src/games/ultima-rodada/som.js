import * as THREE from 'three';
import { clamp } from '../../shared/util.js';
import { WEAPONS } from './weapons.js';

// Som de tiro, batida, ricochete e cápsula, e o lugar em volta deles. Nada de arquivo: cada som é calculado uma vez, vira um trecho pronto na memória
// e tocar custa só apontar para ele (antes cada tiro montava três sintetizadores na hora).
// O lugar: raios saem de quem ouve e medem as paredes. Beco responde curto e forte, pátio enche, campo aberto devolve o estouro lá de longe;
// parede a mais de oito metros manda eco no tempo certo, do lado certo.
const HZ = 44100, VOZES = 26, VEL_SOM = 343;
// Quanto cada mapa responde: volume da sala, brilho (corte dos agudos, em Hz) e quanto o eco se repete
const LUGAR = { porto: { sala: 1.1, brilho: 5200, repete: 0.34 }, vila: { sala: 1, brilho: 3800, repete: 0.22 }, estacao: { sala: 1.25, brilho: 4400, repete: 0.42 }, quarentena: { sala: 1.35, brilho: 3000, repete: 0.4 } };

// ── Síntese ──
const ruido = () => Math.random() * 2 - 1;
/** Filtro de dois polos: devolve passa-baixa, passa-faixa ou passa-alta; o corte pode mudar no meio do som */
function filtro(tipo, q = 0.8) { let l = 0, b = 0; return (x, hz) => { const f = Math.min(1.2, 2 * Math.sin((Math.PI * Math.min(hz, HZ / 6.2)) / HZ)); l += f * b; const h = x - l - b / q; b += f * h; return tipo === 'baixa' ? l : tipo === 'alta' ? h : b; }; }
function faz(seg, f) { const n = Math.round(seg * HZ), a = new AudioBuffer({ length: n, sampleRate: HZ, numberOfChannels: 1 }), d = a.getChannelData(0); let pico = 1e-6; for (let i = 0; i < n; i++) { const v = f(i / HZ, i); d[i] = v; if (Math.abs(v) > pico) pico = Math.abs(v); } const fim = Math.min(n, 400); for (let i = 0; i < n; i++) d[i] *= (0.95 / pico) * Math.min(1, (n - i) / fim); return a; }
const some = (t, tau) => Math.exp(-t / tau), sorteia = (a, b) => a + Math.random() * (b - a);
/** Toque de peça de metal: três notas que não combinam, curtas */
const clique = (t, em, hz, tau = 0.006) => (t < em ? 0 : (Math.sin(6.283 * hz * (t - em)) + 0.6 * Math.sin(6.283 * hz * 1.73 * (t - em)) + 0.5 * ruido()) * some(t - em, tau));

function tiro(w) { // estalo da bala + corpo da explosão + soco grave + ferrolho
  const g = clamp((2000 - w.sound) / 1300, 0, 1), alta = filtro('alta', 0.7), corpo = filtro('baixa', 0.9), meio = filtro('faixa', 1.1), cauda = filtro('baixa'), v = sorteia(0.96, 1.04);
  if (w.mudo) { const m = sorteia(0.045, 0.055); return faz(0.32, (t) => { const n = ruido(); return meio(n, w.sound * 1.35 * v) * some(t, 0.022) * 1.3 + corpo(n, 520) * some(t, 0.045) * 1.5 + Math.sin(6.283 * (150 * t - 160 * t * t)) * some(t, 0.035) * 0.5 + clique(t, m, 2900 * v) * 0.16 + clique(t, m + 0.032, 2200 * v) * 0.12; }); }
  const dur = 0.42 + g * 0.35, tc = 0.045 + g * 0.05, f0 = 185 - g * 75, m = sorteia(0.05, 0.06);
  return faz(dur, (t) => {
    const n = ruido(), ataque = Math.min(1, t * 9000), e = alta(n, 3200) * some(t, 0.006 + g * 0.003) * 1.1, c = corpo(n, 500 + w.sound * 3.4 * v * some(t, 0.03 + g * 0.02)) * some(t, tc) * 2.2, k = meio(n, 900 * v) * some(t, tc * 0.7) * 0.8;
    const s = Math.sin(6.283 * (42 * t + (f0 - 42) * 0.035 * (1 - some(t, 0.035)))) * some(t, 0.06 + g * 0.06) * (0.9 + g * 0.6), r = cauda(n, 420) * some(t, 0.16 + g * 0.1) * 0.35;
    return Math.tanh((e + c + k + s + r) * 1.5 * ataque) + clique(t, m, 2600 * v) * 0.07 + clique(t, m + 0.03, 1900 * v) * 0.05;
  });
}
const BATE = {
  concreto() { const a = filtro('alta'), b = filtro('faixa', 1.4), c = filtro('faixa', 3), f = sorteia(750, 1050); return faz(0.3, (t) => { const n = ruido(); return a(n, 3000) * some(t, 0.005) * 1.2 + b(n, f) * some(t, 0.022) * 1.4 + c(Math.random() < 0.012 * some(t, 0.12) ? ruido() * 9 : 0, 3600) * 0.7; }); }, // estalo seco e pedrinha caindo
  reboco() { const b = filtro('baixa'), c = filtro('faixa', 2), f = sorteia(900, 1300); return faz(0.3, (t) => { const n = ruido(); return b(n, 300 + f * some(t, 0.02)) * some(t, 0.035) * 1.6 + c(Math.random() < 0.02 * some(t, 0.1) ? ruido() * 6 : 0, 2100) * 0.6; }); }, // fofo, com farelo
  madeira() { const a = filtro('alta'), f = sorteia(170, 230), r = [[1, 0.045, 1], [2.32, 0.03, 0.7], [4.1, 0.018, 0.5], [6.9, 0.01, 0.35]]; return faz(0.26, (t) => { const n = ruido(); let s = a(n, 1900) * some(t, 0.008) * 0.9 + (t > 0.018 ? a(n, 2600) * some(t - 0.018, 0.012) * 0.35 : 0); for (const [k, tau, g] of r) s += Math.sin(6.283 * f * k * t) * some(t, tau) * g; return s; }); }, // caixa oca e lasca rachando
  metal() { const a = filtro('alta'), f = sorteia(430, 760), r = [[1, 0.16, 0.7], [2.76, 0.12, 0.8], [5.4, 0.08, 0.6], [8.93, 0.045, 0.45], [0.34, 0.09, 0.6]].map(([k, t, g]) => [k * sorteia(0.98, 1.02), t, g]); return faz(0.55, (t) => { let s = a(ruido(), 3500) * some(t, 0.004) * 1.6; for (const [k, tau, g] of r) s += Math.sin(6.283 * f * k * t) * some(t, tau) * g; return s; }); }, // chapa que fica cantando
  vidro() { const l = Array.from({ length: 16 }, () => [Math.random() ** 2 * 0.22, sorteia(2800, 8200), sorteia(0.01, 0.045), sorteia(0.2, 0.7)]), a = filtro('alta'); return faz(0.45, (t) => { let s = a(ruido(), 4500) * some(t, 0.014) * 1.3; for (const [t0, f, tau, g] of l) if (t > t0) s += Math.sin(6.283 * f * (t - t0)) * some(t - t0, tau) * g; return s; }); },
  carne() { const b = filtro('baixa'), c = filtro('faixa', 1.5), f = sorteia(95, 125); return faz(0.2, (t) => { const n = ruido(); return b(n, 700) * some(t, 0.022) * 1.5 + Math.sin(6.283 * f * t) * some(t, 0.035) * 0.9 + c(n * (0.5 + 0.5 * Math.sin(t * 900)), 1500) * some(t, 0.03) * 0.5; }); },
  pano() { const b = filtro('baixa'); return faz(0.14, (t) => b(ruido(), 1300) * some(t, 0.025)); },
  ricochete() { const f0 = sorteia(3000, 4600), f1 = sorteia(900, 1500), v = sorteia(28, 46), b = filtro('faixa', 5), d = sorteia(0.32, 0.5); let fase = 0; return faz(d, (t) => { const k = t / d, f = f0 * (f1 / f0) ** (k ** 0.7) * (1 + 0.02 * Math.sin(6.283 * v * t)); fase += f / HZ; return (Math.sin(6.283 * fase) * 0.55 + Math.sin(12.566 * fase) * 0.16 + b(ruido(), f) * 0.8) * Math.min(1, t * 160) * (1 - k) ** 1.6 * (0.75 + 0.25 * Math.sin(6.283 * v * t)); }); }, // bala torta girando para longe
  latao() { const f = sorteia(3900, 5000); return faz(0.16, (t) => Math.sin(6.283 * f * t) * some(t, 0.022) + Math.sin(6.283 * f * 1.58 * t) * some(t, 0.014) * 0.6 + Math.sin(6.283 * f * 2.3 * t) * some(t, 0.007) * 0.4 + ruido() * some(t, 0.002) * 0.4); },
  plastico() { const f = sorteia(760, 980), b = filtro('faixa', 2); return faz(0.1, (t) => Math.sin(6.283 * f * t) * some(t, 0.012) + b(ruido(), 1900) * some(t, 0.01)); },
  estouro() { const b = filtro('baixa'), a = filtro('alta'); return faz(1.5, (t) => { const n = ruido(); return Math.tanh((a(n, 2500) * some(t, 0.02) + b(n, 120 + 2600 * some(t, 0.09)) * some(t, 0.32) * 2.4 + Math.sin(6.283 * (28 * t + 9 * (1 - some(t, 0.12)))) * some(t, 0.3) * 1.4) * 1.6); }); },
};
/** Resposta de um lugar: primeiras batidas nas paredes e depois a cauda, que perde agudo com o tempo */
function sala(hz, seg, cheia, agudo, batidas) {
  const n = Math.round(seg * hz), a = new AudioBuffer({ length: n, sampleRate: hz, numberOfChannels: 2 });
  for (let c = 0; c < 2; c++) { const d = a.getChannelData(c), f = filtro('baixa', 0.7); let e = 0; for (let i = 0; i < n; i++) { const t = i / hz, v = f(ruido() * Math.min(1, t / cheia), 300 + agudo * some(t, seg * 0.22)) * some(t, seg * 0.2); d[i] = v; } for (let k = 0; k < batidas; k++) { const i = Math.floor(sorteia(0.004, cheia * 1.6) * hz), g = sorteia(0.5, 1) * some(i / hz, cheia) * (Math.random() < 0.5 ? -1 : 1); for (let j = 0; j < 40 && i + j < n; j++) d[i + j] += g * some(j, 9); } for (let i = 0; i < n; i++) e += d[i] * d[i]; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= e; }
  return a;
}
const RAIOS = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 4), 0, Math.sin((i * Math.PI) / 4)));
const V = new THREE.Vector3(), O = new THREE.Vector3();
const SALAS = [['beco', 0.45, 0.02, 6500, 16], ['patio', 1.3, 0.06, 4200, 10], ['campo', 2.4, 0.22, 1900, 5]]; // duração, quando enche, brilho e batidas soltas
let banco = null; // vale entre partidas: os sons não mudam

export class SomArmas {
  constructor(audio) { this.audio = audio; this.vozes = 0; this.paredes = new Float32Array(8).fill(12); this.vez = this.t = 0; this.leve = false; this.lugar = LUGAR.porto; this.dir = 0; }
  /** Calcula os sons aos poucos, para a tela não parar: até `ms` por vez. As salas só depois do primeiro clique, porque dependem da placa de som. Devolve true enquanto falta algum */
  static prepara(hz, ms = 12) {
    if (typeof AudioBuffer !== 'function') return false; const pede = (k, n, f) => { for (let i = 0; i < n; i++) banco.fila.push([k, f]); };
    if (!banco) { banco = { fila: [], sons: new Map(), hz: 0 }; for (const [id, w] of Object.entries(WEAPONS)) if (!w.melee && !w.orbe) pede(id, 2, () => tiro(w)); for (const k in BATE) pede(k, k === 'estouro' ? 1 : 3, BATE[k]); }
    if (hz && banco.hz !== hz) { banco.hz = hz; for (const [k, ...a] of SALAS) { banco.sons.delete(k); pede(k, 1, () => sala(hz, ...a)); } }
    const t0 = performance.now(); while (banco.fila.length && performance.now() - t0 < ms) { const [k, f] = banco.fila.pop(); if (!banco.sons.has(k)) banco.sons.set(k, []); banco.sons.get(k).push(f()); } return banco.fila.length > 0;
  }
  // Mesa de som: tudo entra em `seco`; o que ressoa vai também para `molhado`, que alimenta as três salas e o eco
  liga() {
    const c = this.audio.ctx; if (!c || !banco || banco.fila.length || banco.hz !== c.sampleRate) return false; if (this.ctx === c) return true; this.ctx = c;
    const G = (v, para) => { const g = c.createGain(); g.gain.value = v; if (para) g.connect(para); return g; }, F = (hz, para) => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.connect(para); return f; };
    this.seco = G(1, this.audio.master); this.brilho = F(5000, this.audio.master); this.molhado = G(1); this.salas = SALAS.map(([k]) => { const v = c.createConvolver(); v.normalize = false; v.buffer = banco.sons.get(k)[0]; const g = G(0); this.molhado.connect(g).connect(v).connect(this.brilho); return g; });
    this.ecos = [-0.85, 0.85].map((lado) => { const d = c.createDelay(0.6), p = c.createStereoPanner(), volta = G(0.25), g = G(0), f = F(1700, d); p.pan.value = lado; this.molhado.connect(g).connect(f); d.connect(p).connect(this.audio.master); d.connect(volta).connect(f); return { d, g, volta }; });
    this.mede(1, true); return true;
  }
  /** Um raio por vez, oito por volta: medir o lugar não pesa em quadro nenhum */
  ouvinte(dt, pos, yaw, map, leve) {
    if (this.map !== map) { this.map = map; this.lugar = LUGAR[map.id] || LUGAR.porto; this.vez = 0; for (let i = 0; i < 8; i++) this.sonda(pos, i); this.t = 0; }
    this.pos = pos; this.dir = yaw; this.leve = leve; this.sonda(pos, (this.vez = (this.vez + 1) % 8)); if ((this.t -= dt) <= 0) { this.t = 0.15; this.mede(0.12); }
  }
  sonda(pos, i) { this.paredes[i] = this.map.ray(pos, RAIOS[i], 60).dist; }
  mede(suave, ja) {
    if (!this.ctx) return; const P = this.paredes, t = this.ctx.currentTime, poe = (a, v) => (ja ? (a.value = v) : a.setTargetAtTime(v, t, suave)); let m = 0; for (const d of P) m += Math.min(d, 40); m /= 8; this.media = m;
    const L = this.lugar, beco = clamp(1 - (m - 3) / 5, 0, 1), campo = clamp((m - 9) / 9, 0, 1), patio = 1 - Math.max(beco * 0.7, campo * 0.6); // m = distância média até as paredes
    const k = this.leve ? 0 : 1; poe(this.salas[0].gain, beco * 0.5 * L.sala); poe(this.salas[1].gain, patio * 0.42 * L.sala); poe(this.salas[2].gain, k * campo * 0.6 * L.sala); poe(this.brilho.frequency, L.brilho);
    // Eco: a parede mais funda de cada lado. Perto demais, o ouvido já junta com o tiro
    for (const [i, e] of this.ecos.entries()) { let d = 0; for (let r = 0; r < 8; r++) { const a = RAIOS[r], lado = a.x * Math.cos(this.dir) - a.z * Math.sin(this.dir); if ((i ? lado : -lado) > 0.3 && P[r] < 59) d = Math.max(d, P[r]); } poe(e.g.gain, clamp((d - 8) / 12, 0, 1) * 0.3 * L.sala); if (d > 8) poe(e.d.delayTime, Math.min(0.58, (2 * d) / VEL_SOM)); poe(e.volta.gain, L.repete); }
  }
  /** Volume, lado e abafamento de quem está em `p`: longe perde agudo, atrás de parede perde quase tudo */
  onde(p, alcance) {
    if (!this.map) return null;
    V.subVectors(p, this.pos); const l = V.length(), lado = l > 0.5 ? (V.x * Math.cos(this.dir) - V.z * Math.sin(this.dir)) / l : 0, k = Math.max(0, 1 - l / alcance) ** 2; if (k < 0.004) return null;
    const tapado = l > 1 && this.map.ray(this.pos, V.divideScalar(l), l).dist < l - 0.6; return { gain: k * (tapado ? 0.62 : 1), pan: clamp(lado * 0.8, -1, 1), corta: (tapado ? 1500 : 16000) / (1 + l / 32), molha: Math.min(1.4, 0.7 + l / 40) };
  }
  toca(nome, { gain = 1, pan = 0, corta = 0, molha = 1, tom = 1, atraso = 0, sempre = false } = {}) {
    if (gain < 0.006 || !this.liga() || (this.vozes >= VOZES && !sempre)) return; const c = this.ctx, l = banco.sons.get(nome); if (!l) return;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = l[Math.floor(Math.random() * l.length)]; s.playbackRate.value = tom * sorteia(0.975, 1.025); g.gain.value = gain; let fim = s;
    if (corta && corta < 14000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = corta; f.Q.value = 0.5; fim = s.connect(f); }
    fim.connect(g); if (Math.abs(pan) > 0.02) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.seco); } else g.connect(this.seco);
    if (molha > 0.02) { const m = c.createGain(); m.gain.value = molha; g.connect(m).connect(this.molhado); }
    this.vozes++; s.onended = () => { this.vozes--; s.disconnect(); g.disconnect(); }; s.start(c.currentTime + atraso);
  }
  /** Tiro. `meu` = de quem se vê pelos olhos */
  tiro(f, meu) { const w = f.weapon, a = meu ? { gain: 0.85, molha: 0.75, sempre: true } : this.onde(f.eye(O), w.mudo ? 42 : 95); if (a) this.toca(f.gun.id, { ...a, gain: a.gain * (w.mudo ? 0.5 : 0.95), molha: a.molha * (w.mudo ? 0.35 : 1) }); }
  bate(p, som, k = 1) { const a = this.onde(p, 34); if (a) this.toca(som, { ...a, gain: a.gain * 0.42 * k, molha: a.molha * 0.45 }); }
  ricochete(p) { const a = this.onde(p, 48); if (a) this.toca('ricochete', { ...a, gain: a.gain * 0.3, molha: a.molha * 0.9, atraso: 0.015 }); }
  /** A cápsula soa conforme o chão: na madeira abafa, no metal tine mais alto */
  capsula(p, plastico, forca, feito) { const a = this.onde(p, 9); if (a) this.toca(plastico ? 'plastico' : 'latao', { ...a, gain: a.gain * 0.16 * (0.4 + 0.6 * forca) * (feito === 'madeira' ? 0.6 : 1), corta: feito === 'madeira' ? 3500 : a.corta, tom: feito === 'metal' ? 1.12 : 1, molha: 0.3 }); }
  estouro(p) { const a = this.onde(p, 120); if (a) this.toca('estouro', { ...a, gain: Math.min(1.3, a.gain * 1.5), molha: a.molha * 1.2 }); }
  dispose() { this.ctx = null; this.pos = this.map = null; }
}
