import { store } from './store.js';
// Preferências valem para todos os jogos.
export const opt = {
  get mira() { return store.get('mira', 'segura'); }, set mira(v) { store.set('mira', v); },
  get blur() { return store.get('blur', 0.6); }, set blur(v) { store.set('blur', v); },
  get fps() { return store.get('fps', true); }, set fps(v) { store.set('fps', v); },
  get cheia() { return store.get('cheia', true); }, set cheia(v) { store.set('cheia', v); },
  get quality() { return store.get('quality', 'auto'); }, set quality(v) { store.set('quality', v); },
};
const Q = { auto: 'Automática (60 FPS)', baixa: 'Baixa (1080p)', media: 'Média (1080p)', alta: 'Alta', ultra: 'Ultra' };
export const displaySettings = () => `<label>Desfoque de movimento<input name="blur" type="range" min="0" max="1" step="0.1" value="${opt.blur}"></label><label>Qualidade<select name="quality">${Object.entries(Q).map(([k, n]) => `<option value="${k}" ${k === opt.quality ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${document.fullscreenEnabled ? `<label>Tela cheia na partida<input name="cheia" type="checkbox" ${opt.cheia ? 'checked' : ''}></label>` : ''}<label>Mostrar FPS<input name="fps" type="checkbox" ${opt.fps ? 'checked' : ''}></label>`;
export function bindDisplay(root, on) {
  const f = (n) => root.querySelector(`[name=${n}]`);
  if (!f('blur')) return;
  on(f('blur'), 'input', (e) => { opt.blur = +e.target.value; });
  on(f('quality'), 'change', (e) => { opt.quality = e.target.value; });
  if (f('cheia')) on(f('cheia'), 'change', (e) => { opt.cheia = e.target.checked; if (!opt.cheia && document.fullscreenElement) document.exitFullscreen(); });
  on(f('fps'), 'change', (e) => { opt.fps = e.target.checked; });
}
