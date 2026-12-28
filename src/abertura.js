import { store } from './shared/store.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Onda de luz da abertura: fitas e partículas em canvas 2D
export function onda(canvas) {
  const g = canvas.getContext('2d'), N = 420, P = [];
  for (let i = 0; i < N; i++) P.push({ u: Math.random(), v: (Math.random() + Math.random() + Math.random()) / 1.5 - 1, s: 0.3 + Math.random() * 0.9, r: 0.5 + Math.random() ** 3 * 2.6, f: Math.random() * 6.3 });
  const cor = (k) => (k < 0.5 ? [239 + (255 - 239) * k * 2, 75 + (194 - 75) * k * 2, 47 - 21 * k * 2] : [255 - (255 - 60) * (k - 0.5) * 2, 194 - 14 * (k - 0.5) * 2, 26 + 160 * (k - 0.5) * 2]);
  let raf = 0, t0 = performance.now(), energia = 0, alvo = 0.35, foi = 0;
  const y = (u, v, t, k) => 0.5 + Math.sin(u * 5.2 + t * 0.55 + k) * 0.09 * (1 + energia) + Math.sin(u * 11 - t * 0.8 + v * 2) * 0.03 + v * (0.05 + 0.13 * energia) * (0.4 + Math.sin(u * Math.PI));
  function quadro(now) {
    const t = (now - t0) / 1000, d = Math.min(devicePixelRatio, 1.5), W = (canvas.width = innerWidth * d), H = (canvas.height = innerHeight * d);
    energia += (alvo - energia) * 0.045;
    if (foi) alvo = Math.max(0, 1.6 - (now - foi) / 700);
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let k = 0; k < 9; k++) {
      const a = (0.13 + energia * 0.16) * (1 - k * 0.07), grad = g.createLinearGradient(0, 0, W, 0);
      for (const q of [0, 0.25, 0.5, 0.75, 1]) { const c = cor(q); grad.addColorStop(q, `rgba(${c.map((x) => x | 0)},${q === 0 || q === 1 ? 0 : a})`); }
      g.strokeStyle = grad; g.lineWidth = (k ? 1.2 : 2.4) * d + energia * k * 0.9 * d; g.beginPath();
      for (let i = 0; i <= 70; i++) { const u = i / 70, yy = y(u, (k - 4) / 4.5, t, k * 0.16) * H; i ? g.lineTo(u * W, yy) : g.moveTo(0, yy); }
      g.stroke();
    }
    for (const p of P) {
      p.u += (0.00035 + energia * 0.0022) * p.s; if (p.u > 1) p.u -= 1;
      const c = cor(p.u), a = Math.sin(p.u * Math.PI) * (0.38 + energia * 0.62) * (0.6 + 0.4 * Math.sin(t * 2 + p.f)), r = p.r * d * (1 + energia * 0.7), X = p.u * W, Y = y(p.u, p.v * 1.7, t, p.f * 0.12) * H;
      g.fillStyle = `rgba(${c.map((x) => x | 0)},${a * 0.22})`; g.beginPath(); g.arc(X, Y, r * 3.4, 0, 7); g.fill();
      g.fillStyle = `rgba(${c.map((x) => (x + 255) >> 1)},${a})`; g.beginPath(); g.arc(X, Y, r, 0, 7); g.fill();
    }
    raf = requestAnimationFrame(quadro);
  }
  raf = requestAnimationFrame(quadro);
  return { estoura: () => { foi = performance.now(); energia = Math.max(energia, 0.8); }, fim: () => cancelAnimationFrame(raf) };
}

// Sons da tela inicial, gerados na hora
let ctx = null;
export const som = {
  nota(f, dur, gain, delay = 0, type = 'sine', to = f) {
    if (!ctx || ctx.state === 'closed') return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), a = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(gain * store.get('volume', 0.7), t + Math.min(0.06, dur / 4)); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(a).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.05);
  },
  ligar() { try { ctx ||= new AudioContext(); ctx.resume(); } catch { ctx = null; } },
  abertura() { this.ligar(); for (const [f, d, k] of [[110, 3.2, 0], [220, 2.8, 0.05], [329.6, 2.4, 0.28], [493.9, 2.2, 0.5], [740, 2, 0.72], [1108.7, 1.7, 0.95]]) { this.nota(f, d, 0.1, k); this.nota(f * 1.004, d, 0.06, k, 'triangle'); } },
  mover() { this.nota(620, 0.06, 0.07, 0, 'triangle', 760); },
  entrar() { this.nota(392, 0.3, 0.12); this.nota(587.3, 0.45, 0.12, 0.08); this.nota(880, 0.6, 0.09, 0.16); },
};

// Tela de ligar: espera um toque, toca a abertura e chama `pronto`
export function ligar(app, pronto) {
  const el = document.createElement('button');
  el.className = 'liga'; el.setAttribute('aria-label', 'Ligar o GGames');
  el.innerHTML = '<canvas></canvas><span class="liga-nome">GGames</span><span class="liga-dica">Aperte qualquer tecla ou toque na tela</span>';
  app.append(el);
  const o = calm.matches ? null : onda(el.querySelector('canvas'));
  let foi = false; const ac = new AbortController();
  const vai = () => {
    if (foi) return; foi = true; ac.abort(); som.abertura(); o?.estoura(); el.classList.add('foi');
    setTimeout(() => pronto(), calm.matches ? 0 : 1500);
    setTimeout(() => { o?.fim(); el.remove(); }, calm.matches ? 60 : 2500);
  };
  addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); vai(); } }, { signal: ac.signal });
  el.addEventListener('click', vai, { signal: ac.signal });
  const ver = () => { if (foi) return; if (!el.isConnected) { ac.abort(); o?.fim(); return; } if ([...(navigator.getGamepads?.() || [])].some((g) => g?.buttons.some((b) => b.pressed))) vai(); else setTimeout(ver, 80); };
  ver();
  el.focus({ preventScroll: true });
}
