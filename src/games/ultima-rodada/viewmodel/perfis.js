import { MIRA } from '../medidas.js';
import { WEAPONS } from '../weapons.js';

// Todos os números do movimento da arma em primeira pessoa. É aqui que se afina o jeito de cada uma; `npm run regua` mede o resultado.
//
// Cada camada (camadas.js) calcula sinais, e a tabela `quadril` diz quanto cada sinal move cada eixo com a arma solta na mão;
// `mira`, com ela no olho. Eixo que não aparece vale 0. Entre um e outro, a postura mistura os dois.
//   x, y, z em metros: direita, cima, para trás.   gx, gy, gz em radianos: cano para cima, para a esquerda, topo para a esquerda.
// mola: [rapidez, freio]. Freio menor que 1 passa do ponto e volta.
//
// Onde está cada coisa:
//   atraso (weapon lag, sway) · embalo (inércia, movement offset, peso ao arrancar e frear) · passo (balanço de andar) · folego (respiração)
//   tremor (micro oscilação, parado) · queda (pulo e pouso) · agachado · recuo (coice e volta) · repouso e noOlho (translation, rotation e aim offset)
//   rumo (a arma aponta para onde o recuo leva a bala) · lente (campo de visão) · impulsos (pancadas: tiro, pouso, pulo, recarga) · cotovelo (quanto o braço acompanha)
const GERAL = {
  repouso: { x: 0, y: 0, z: 0, gx: 0, gy: 0.045, gz: 0 },
  lente: { fov: 54, emPe: 74 }, // emPe: celular em pé

  // Sinais x, y e rola: a arma chega depois quando a vista vira. porGiro: por rad/s; vertical: quanto disso vale para cima e para baixo. cai: quanto some no olho
  atraso: {
    molaX: [14, 0.58], molaY: [14, 0.62], molaRola: [11, 0.5], porGiro: 0.0085, vertical: 0.85, maxX: 0.062, maxY: 0.05, cai: 0.93,
    quadril: { x: { x: 0.32, gy: 0.85 }, y: { y: 0.25, gx: 0.9 }, rola: { gz: 1.1 } }, mira: {},
  },
  // Sinais lado e frente: o corpo anda e a arma fica; ele freia e ela passa. v: por m/s de velocidade, arranco: empurrão por m/s que ela muda
  embalo: {
    lado: { mola: [9.5, 0.72], v: 0.011, arranco: 0.05, max: 0.06 }, frente: { mola: [10.5, 0.7], v: 0.0022, arranco: 0.03, max: 0.014 },
    quadril: { lado: { x: -0.11, gz: -1.5 }, frente: { z: 1 } }, mira: { lado: { gz: -0.35 } },
  },
  // Sinais lado (de um pé para o outro), pe (1 = pé batendo) e volta (duas por passada). defasa: em passos, a arma chega um pouco depois da câmera e do som
  passo: {
    resposta: 9, defasa: 0.2, agachado: 0.4,
    quadril: { lado: { x: 0.0085, gy: 0.007, gz: 0.012 }, pe: { y: -0.0105 }, volta: { gx: 0.004 } }, mira: { lado: { x: 0.0009 }, pe: { y: -0.0012 } },
  },
  // ondas: [voltas (rad/s), começo (rad), tamanho]. agachado: quanto se acalma
  folego: { ondas: [[1.7, 0, 0.0015], [0.73, 1, 0.0009]], agachado: 0.45, quadril: { ar: { y: 1, gx: 1.6 } }, mira: { ar: { y: 0.18 } } },
  tremor: { ondas: [[0.61, 0, 0.0022], [1.13, 2, 0.0022], [1.97, 4, 0.0011]], agachado: 0.45, quadril: { mao: { gy: 1, gz: 1.4 } }, mira: {} },
  // No ar a arma flutua contra a velocidade; o pouso chega como impulso
  queda: { mola: [13, 0.62], porV: -0.006, max: 0.035, quadril: { v: { y: 0.7, gx: 0.9 } }, mira: { v: { y: 0.06 } } },
  agachado: { quadril: { a: { y: -0.008 } }, mira: {} },
  // Sinais tranco (para trás), bico (cano para cima), torce (gira no eixo do cano) e vira (para o lado)
  recuo: {
    tranco: [23, 0.62], bico: [19, 0.48], torce: [17, 0.55], vira: [18, 0.6],
    quadril: { tranco: { z: 0.62 }, bico: { y: 0.05, gx: 0.9 }, torce: { gz: 0.5 }, vira: { x: 0.12, gy: 0.6 } }, mira: { tranco: { z: 0.5 }, bico: { gx: 0.05 }, torce: { gz: 0.12 } },
  },
  // sobra: quanto do recuo a câmera deixa para a arma mostrar
  rumo: { sobra: 0.45, quadril: { lado: { x: -0.1, gy: 1 }, cima: { y: 0.12, gx: 1 } }, mira: {} },
  // Velocidade que cada pancada dá às molas
  impulsos: {
    tiro: { tranco: 1.75, bico: 1.1, bicoSorte: 0.3, torce: 1.9, torceDesenho: 0.35, vira: 0.35, viraDesenho: 0.3, queda: -0.05 }, // Desenho: por passo do recuo da arma (coice.js); o resto sai sorteado
    pouso: { queda: 0.11, max: 1.1 }, pulo: 0.35,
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

// O peso da ficha (weapons.js, 1 = um fuzil) entra aqui, uma vez só: massa maior responde mais devagar e leva mais longe o que o corpo faz
function comPeso(p, peso) {
  const m = 1 / Math.sqrt(peso), mola = ([w, z]) => [w * m, z], a = p.atraso, e = p.embalo, r = p.recuo, t = p.impulsos.tiro;
  return junta(p, {
    atraso: { molaX: mola(a.molaX), molaY: mola(a.molaY), molaRola: mola(a.molaRola), porGiro: a.porGiro + 0.0035 * peso },
    embalo: { lado: { arranco: e.lado.arranco * peso }, frente: { arranco: e.frente.arranco * peso } },
    recuo: { tranco: mola(r.tranco), bico: mola(r.bico), torce: mola(r.torce), vira: mola(r.vira) },
    impulsos: { tiro: { tranco: t.tranco * m, bico: t.bico * m, bicoSorte: t.bicoSorte * m, torce: t.torce * m, vira: t.vira * m, viraDesenho: t.viraDesenho * m } },
  });
}

const feitos = {};
/** Os números de uma arma. noOlho: { y, z, d, fov, arma, t } de medidas.js, ou nada para quem não mira */
export const perfil = (id, classe) => (feitos[id + classe] ??= comPeso(junta(GERAL, CLASSES[classe], { noOlho: MIRA[id] }, ARMAS[id]), WEAPONS[id].peso || 1));
