// Constantes da física. Tudo que cai no jogo (gente, granada, caixa, cápsula, lasca, corpo) usa esta mesma gravidade.
export const G = 9.81;
export const PASSO = 1 / 128; // gente, tiro e granada
export const PASSO_CORPOS = 1 / 64; // caixas, portas e ragdoll

// atrito: quanto a sola segura (1 = concreto seco). Também decide a maior inclinação em que se fica de pé: tangente do ângulo
// quique: velocidade que sobra numa batida de frente. rola: freio de quem rola por cima. tom: som da batida, em Hz
const MATERIAIS = {
  concreto: { atrito: 1, quique: 0.42, rola: 0.12, tom: 1300 },
  reboco: { atrito: 0.95, quique: 0.36, rola: 0.14, tom: 1100 },
  tijolo: { atrito: 1, quique: 0.38, rola: 0.16, tom: 1150 },
  pedra: { atrito: 0.95, quique: 0.44, rola: 0.14, tom: 1400 },
  madeira: { atrito: 0.9, quique: 0.3, rola: 0.12, tom: 620 },
  metal: { atrito: 0.72, quique: 0.48, rola: 0.07, tom: 2300 },
  chapa: { atrito: 0.42, quique: 0.46, rola: 0.06, tom: 1900 }, // aço liso e inclinado: escorrega
  papelao: { atrito: 0.7, quique: 0.1, rola: 0.3, tom: 260 },
  borracha: { atrito: 1.05, quique: 0.55, rola: 0.25, tom: 180 },
};
MATERIAIS.chao = MATERIAIS.concreto;
export const materia = (n) => MATERIAIS[n] || MATERIAIS.concreto;
/** Menor componente vertical da normal em que ainda se fica de pé naquele material (no máximo 45°) */
export const firme = (n) => { const a = Math.min(1, materia(n).atrito); return 1 / Math.sqrt(1 + a * a) - 1e-3; };
