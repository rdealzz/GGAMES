import { store } from './store.js';
// Preferências valem para todos os jogos.
export const opt = {
  get mira() { return store.get('mira', 'segura'); }, set mira(v) { store.set('mira', v); },
  // Balanço da câmera ao andar, cair e atirar. Quem pede menos movimento no sistema começa com pouco
  get balanco() { return store.get('balanco', matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.2 : 1); }, set balanco(v) { store.set('balanco', v); },
  get blur() { return store.get('blur', 0.6); }, set blur(v) { store.set('blur', v); },
  get fps() { return store.get('fps', true); }, set fps(v) { store.set('fps', v); },
  get cheia() { return store.get('cheia', true); }, set cheia(v) { store.set('cheia', v); },
  get alvo() { return store.get('alvo', 75); }, set alvo(v) { store.set('alvo', v); },
  get quality() { return store.get('quality', 'auto'); }, set quality(v) { store.set('quality', v); },
};
const Q = { auto: 'Automática (mais fluida)', baixa: 'Baixa (1080p)', media: 'Média (1080p)', alta: 'Alta', ultra: 'Ultra' };
const ALVOS = { 60: '60 FPS, imagem mais bonita', 75: '75 FPS', 120: '120 FPS', 999: 'Máxima do monitor' };
export const displaySettings = () => `<label>Desfoque de movimento<input name="blur" type="range" min="0" max="1" step="0.1" value="${opt.blur}"></label><label>Qualidade<select name="quality">${Object.entries(Q).map(([k, n]) => `<option value="${k}" ${k === opt.quality ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Fluidez<select name="alvo">${Object.entries(ALVOS).map(([k, n]) => `<option value="${k}" ${+k === opt.alvo ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${document.fullscreenEnabled ? `<label>Tela cheia na partida<input name="cheia" type="checkbox" ${opt.cheia ? 'checked' : ''}></label>` : ''}<label>Mostrar FPS<input name="fps" type="checkbox" ${opt.fps ? 'checked' : ''}></label>${tela.gargalo() ? `<small class="gargalo">${tela.gargalo()}</small>` : ''}`;
export function bindDisplay(root, on) {
  const f = (n) => root.querySelector(`[name=${n}]`);
  if (!f('blur')) return;
  on(f('blur'), 'input', (e) => { opt.blur = +e.target.value; });
  on(f('quality'), 'change', (e) => { opt.quality = e.target.value; });
  on(f('alvo'), 'change', (e) => { opt.alvo = +e.target.value; });
  if (f('cheia')) on(f('cheia'), 'change', (e) => { opt.cheia = e.target.checked; if (!opt.cheia && document.fullscreenElement) document.exitFullscreen(); });
  on(f('fps'), 'change', (e) => { opt.fps = e.target.checked; });
}

// Quantas imagens por segundo o monitor mostra. Medido no menu, onde nada pesa; em partida só corrige para cima
const TELAS = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240, 360];
const certo = (v) => TELAS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
export const tela = { gargalo: () => '', hz: store.get('hz', 60), vista(v) { if (v > this.hz * 1.08) this.poe(v); }, poe(v) { this.hz = certo(v); store.set('hz', this.hz); } };
export function medirTela() {
  const d = []; let antes = 0; const passo = (t) => { if (document.hidden) { antes = 0; requestAnimationFrame(passo); return; } if (antes) d.push(t - antes); antes = t; if (d.length < 50) requestAnimationFrame(passo); else { d.sort((a, b) => a - b); const m = d[12]; if (m > 2) tela.poe(1000 / m); } };
  setTimeout(() => requestAnimationFrame(passo), 1200);
}
