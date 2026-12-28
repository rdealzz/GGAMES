import { store } from './store.js';
// Preferências valem para todos os jogos.
export const opt = {
  get blur() { return store.get('blur', 0.6); }, set blur(v) { store.set('blur', v); },
  get fps() { return store.get('fps', true); }, set fps(v) { store.set('fps', v); },
  get quality() { return store.get('quality', 'auto'); }, set quality(v) { store.set('quality', v); },
};
const Q = { auto: 'Automática (60 FPS)', baixa: 'Baixa', media: 'Média', alta: 'Alta' };
export const displaySettings = () => `<label>Desfoque de movimento<input name="blur" type="range" min="0" max="1" step="0.1" value="${opt.blur}"></label><label>Qualidade<select name="quality">${Object.entries(Q).map(([k, n]) => `<option value="${k}" ${k === opt.quality ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Mostrar FPS<input name="fps" type="checkbox" ${opt.fps ? 'checked' : ''}></label>`;
export function bindDisplay(root, on) {
  const f = (n) => root.querySelector(`[name=${n}]`);
  if (!f('blur')) return;
  on(f('blur'), 'input', (e) => { opt.blur = +e.target.value; });
  on(f('quality'), 'change', (e) => { opt.quality = e.target.value; });
  on(f('fps'), 'change', (e) => { opt.fps = e.target.checked; });
}
