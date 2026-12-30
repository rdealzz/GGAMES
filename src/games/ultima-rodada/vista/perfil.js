import { clamp, lerp } from '../../../shared/util.js';
import { store } from '../../../shared/store.js';
import { WEAPONS } from '../weapons.js';

// Como cada arma se comporta na mão. Metros e graus, no espaço da câmera (x direita, y cima, -z frente).
//  pos, giro = descanso · pivo = em volta de onde ela gira ao ficar para trás: o ombro nas longas, o punho nas curtas
//  recua (mm) e sobe (graus) = tamanho do coice com kick 1/48 · peso: 0 leve, 1 pesada
const CLASSE = {
  rifle: { pos: [0.108, -0.142, -0.372], giro: [0.8, 2.2, -2.2], pivo: [0.12, -0.14, -0.1], recua: 23, sobe: 2.7 },
  curta: { pos: [0.106, -0.14, -0.375], giro: [0.8, 2.4, -2.6], pivo: [0.12, -0.14, -0.14], recua: 20, sobe: 2.5 },
  bomba: { pos: [0.108, -0.138, -0.375], giro: [0.8, 2.2, -2], pivo: [0.12, -0.14, -0.1], recua: 22, sobe: 3 },
  fuzilao: { pos: [0.112, -0.16, -0.41], giro: [0.8, 2.2, -1.6], pivo: [0.12, -0.15, -0.08], recua: 25, sobe: 2.8 },
  metranca: { pos: [0.112, -0.152, -0.385], giro: [0.6, 2, -1.4], pivo: [0.12, -0.15, -0.08], recua: 24, sobe: 1.9 },
  pistola: { pos: [0.088, -0.116, -0.43], giro: [0.6, 2.2, -1.2], pivo: [0.12, -0.17, -0.22], recua: 19, sobe: 5.6 },
  faca: { pos: [0.104, -0.13, -0.36], giro: [-11.5, 35.5, 11.5], pivo: [0.15, -0.2, -0.16], recua: 0, sobe: 0 },
};
const ARMA = { // classe, peso
  faca: ['faca', 0], vento: ['pistola', 0.1], cochicho: ['pistola', 0.18], raio: ['pistola', 0.22], trovao: ['pistola', 0.34], marimbondo: ['curta', 0.28], brisa: ['curta', 0.4], sombra: ['rifle', 0.5], falcao: ['rifle', 0.54], lince: ['rifle', 0.58], marreta: ['rifle', 0.62],
  tranco: ['bomba', 0.6], boca: ['bomba', 0.72], agulha: ['fuzilao', 0.64], arpao: ['fuzilao', 0.86], muralha: ['metranca', 1],
};
const G = Math.PI / 180, feitos = {};
export function perfil(id) {
  if (feitos[id]) return feitos[id]; const [classe, peso] = ARMA[id] || ARMA.falcao, C = CLASSE[classe], forca = clamp((WEAPONS[id].kick || 0) * 48, 0, 1.75), m = (a, b) => lerp(a, b, peso);
  return (feitos[id] = {
    classe, peso, pos: C.pos, giro: C.giro.map((x) => x * G), pivo: C.pivo, forca,
    recua: (C.recua * forca) / 1000, sobe: C.sobe * forca * G,
    atraso: m(0.0095, 0.021),              // segundos que a arma leva a mais que a câmera para virar
    solta: m(2.5, 4.2) * G,                // até onde ela pode ficar para trás
    w: m(17.5, 10.5), z: m(0.64, 0.56),    // rapidez e freio com que ela alcança a câmera
    wz: m(31, 23), wg: m(23, 15.5),        // volta do coice: para trás e para cima
  });
}

// ── Ajustes de quem joga: campo de visão, posição (cm) e giro (graus) da arma. Mirando, eles somem: a mira tem lugar certo ──
export const PADRAO = { fov: 54, x: 0, y: 0, z: 0, gx: 0, gy: 0, gz: 0 };
export const LIMITE = { fov: [44, 70, 1], x: [-6, 6, 0.5], y: [-5, 5, 0.5], z: [-8, 8, 0.5], gx: [-8, 8, 0.5], gy: [-10, 10, 0.5], gz: [-15, 15, 1] };
const NOME = { fov: 'Campo de visão da arma', x: 'Para a direita', y: 'Para cima', z: 'Para a frente', gx: 'Cano para cima', gy: 'Cano para dentro', gz: 'Inclinação' };
export const ajuste = { ...PADRAO }; { const g = store.get('rodada.arma', {}); for (const k in PADRAO) if (Number.isFinite(g?.[k])) ajuste[k] = clamp(g[k], LIMITE[k][0], LIMITE[k][1]); }
export function ajusta(k, v) { ajuste[k] = v; store.set('rodada.arma', ajuste); }
export const painelArma = () => `<details class="u-arma"><summary>Arma na tela</summary><div class="u-ops">${Object.keys(PADRAO).map((k) => `<label>${NOME[k]}<input name="arma-${k}" type="range" min="${LIMITE[k][0]}" max="${LIMITE[k][1]}" step="${LIMITE[k][2]}" value="${ajuste[k]}"></label>`).join('')}</div><button type="button" class="u-volta">Voltar ao padrão</button></details>`;
/** Liga os controles do painel. `mudou` é chamado a cada mexida */
export function ligaPainel(raiz, on, mudou) {
  const p = raiz.querySelector('.u-arma'); if (!p) return; const campo = (k) => p.querySelector(`[name=arma-${k}]`);
  for (const k in PADRAO) on(campo(k), 'input', (e) => { ajusta(k, +e.target.value); mudou(); });
  on(p.querySelector('.u-volta'), 'click', () => { for (const k in PADRAO) { ajusta(k, PADRAO[k]); campo(k).value = PADRAO[k]; } mudou(); });
}
