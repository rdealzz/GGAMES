import { MIRA } from '../medidas.js';

// Todos os números do movimento da arma em primeira pessoa. É aqui que se afina o jeito de cada uma; `npm run regua` mede o resultado.
//
// Cada camada (camadas.js) calcula sinais, e a tabela `quadril` diz quanto cada sinal move cada eixo com a arma solta na mão;
// `mira`, com ela no olho. Eixo que não aparece vale 0. Entre um e outro, a postura mistura os dois.
//   x, y, z em metros: direita, cima, para trás.   gx, gy, gz em radianos: cano para cima, para a esquerda, topo para a esquerda.
// mola: [força, freio]. Freio menor que 2 × √força passa do ponto e volta.
//
// Onde está cada coisa:
//   atraso (weapon lag, sway) · embalo (inércia, movement offset, peso ao arrancar e frear) · passo (balanço de andar) · folego (respiração)
//   tremor (micro oscilação, parado) · queda (pulo e pouso) · agachado · recuo (coice e volta) · repouso e noOlho (translation, rotation e aim offset)
//   lente (campo de visão) · impulsos (pancadas: tiro, pouso, pulo, recarga) · cotovelo (quanto o braço acompanha)
const GERAL = {
  repouso: { x: 0, y: 0, z: 0, gx: 0, gy: 0.045, gz: 0 },
  lente: { fov: 54, emPe: 74 }, // emPe: celular em pé

  // Sinais x e y: a arma chega depois quando a vista vira. porX, porY: alvo da mola por unidade do mouse a 60 quadros. cai: quanto disso some no olho
  atraso: {
    mola: [190, 19], porX: -0.0013, maxX: 0.055, porY: 0.0011, maxY: 0.045, cai: 0.93,
    quadril: { x: { x: 0.32, gy: 0.85, gz: 0.7 }, y: { y: 0.25, gx: 0.9 } }, mira: {},
  },
  // Sinais lado, frente e tomba: o corpo anda e a arma fica; ele freia e ela passa. v: por m/s de velocidade, t: por m/s de tranco
  embalo: {
    lado: { mola: [120, 15], v: -0.0012, t: -0.006, max: 0.02 }, frente: { mola: [110, 17], v: 0.0018, t: 0.006, max: 0.02 }, tomba: { mola: [90, 15], v: 0.009, t: 0.012, max: 0.07 },
    quadril: { lado: { x: 1 }, frente: { z: 1 }, tomba: { gz: -1.5 } }, mira: { tomba: { gz: -0.35 } },
  },
  // Sinais lado (de um pé para o outro), pe (1 = pé batendo) e volta (duas por passada). defasa: em passos, a arma chega um pouco depois da câmera e do som
  passo: {
    resposta: 9, defasa: 0.2, agachado: 0.4,
    quadril: { lado: { x: 0.0085, gy: 0.007, gz: 0.012 }, pe: { y: -0.0105 }, volta: { gx: 0.004 } }, mira: { lado: { x: 0.0009 }, pe: { y: -0.0012 } },
  },
  // ondas: [voltas (rad/s), começo (rad), tamanho]
  folego: { ondas: [[1.7, 0, 0.0015], [0.73, 1, 0.0008]], quadril: { ar: { y: 1, gx: 1.6 } }, mira: { ar: { y: 0.18 } } },
  tremor: { ondas: [[0.61, 0, 0.0022], [1.13, 2, 0.0022]], quadril: { mao: { gy: 1, gz: 1.4 } }, mira: {} },
  // No ar a arma flutua contra a velocidade; o pouso chega como impulso
  queda: { mola: [170, 17], porV: -0.006, max: 0.035, quadril: { v: { y: 0.7, gx: 0.9 } }, mira: { v: { y: 0.06 } } },
  agachado: { quadril: { a: { y: -0.008 } }, mira: {} },
  // Sinais tranco (para trás) e torce (gira no eixo do cano)
  recuo: { tranco: [420, 26], torce: [300, 20], quadril: { tranco: { z: 0.62, gx: 0.62 }, torce: { gz: 0.5 } }, mira: { tranco: { z: 0.5, gx: 0.045 }, torce: { gz: 0.12 } } },
  // Velocidade que cada pancada dá às molas
  impulsos: {
    tiro: { porKick: 48, min: 0.5, max: 2.2, tranco: 1.35, torce: 1.6, lado: 0.25 }, // força = kick da ficha × porKick; torce e lado saem sorteados
    pouso: { queda: 0.13, maxQueda: 1.5, torce: 0.07, maxTorce: 0.9 }, pulo: 0.35,
    recarga: [[0.19, -0.16, 0.25], [0.6, 0.42, -0.5], [0.815, -0.12, 0.4, 'vazia']], // [quando (0 a 1), queda, torce]: tirar o pente, encaixar e soltar o ferrolho
  },
  gesto: { mira: { y: 0.4, gx: 0.5 } }, // quanto de um gesto (sacar, engatilhar) ainda aparece com a arma no olho
  arco: { y: -0.012, gz: 0.07 }, // caminho do quadril ao olho: passa um pouco por baixo e deitada
  ferrolho: { curso: 0.042 },
  // Onde ficam os cotovelos no espaço da vista, e quanto seguem a mão e as molas. base: o repouso da arma para o qual eles foram postos
  cotovelo: { base: [0.1, -0.136, -0.35], d: [0.235, -0.37, 0.06], e: [-0.1, -0.45, -0.13], segue: [0.55, 0.5, 0.6], atraso: [0.5, 0.3], tranco: [-0.25, -0.5] },
};

const CLASSES = {
  rifle: { repouso: { x: 0.1, y: -0.136, z: -0.35 } },
  sniper: { repouso: { x: 0.108, y: -0.158, z: -0.4 }, ferrolho: { curso: 0.075 } },
  pistol: { repouso: { x: 0.085, y: -0.112, z: -0.42 }, ferrolho: { curso: 0.034 }, cotovelo: { base: [0.085, -0.112, -0.42], e: [-0.2, -0.37, -0.02] } },
  knife: { repouso: { x: 0.1, y: -0.125, z: -0.34, gx: -0.2, gy: 0.62, gz: 0.2 }, cotovelo: { base: [0.1, -0.125, -0.34] } },
};

// O que uma arma tem de só seu
const ARMAS = {
  tranco: { ferrolho: { curso: 0.076 } }, // a telha da escopeta
};

const objeto = (v) => v && typeof v === 'object' && !Array.isArray(v);
/** Junta do geral para o particular. Lista e número trocam; tabela se completa */
export function junta(...l) { const o = {}; for (const p of l) for (const k in p) o[k] = objeto(p[k]) ? junta(objeto(o[k]) ? o[k] : {}, p[k]) : p[k]; return o; }

const feitos = {};
/** Os números de uma arma. noOlho: { y, z, d, fov, arma, t } de medidas.js, ou nada para quem não mira */
export const perfil = (id, classe) => (feitos[id + classe] ??= junta(GERAL, CLASSES[classe], { noOlho: MIRA[id] }, ARMAS[id]));
