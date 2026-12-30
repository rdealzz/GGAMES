// Arsenal. Mude os números à vontade: é aqui que se equilibra o jogo. As chaves são só nomes internos.
//  spread = imprecisão parado (radianos) · move = imprecisão extra correndo
//  kick = quanto a mira sobe por tiro · sway = desenho lateral do recuo
//  atravessa = quanto de parede a bala vence (ver balistica.js)
//  chumbos = quantos saem por tiro, cone = abertura deles · mudo = silenciador: som baixo e quase sem clarão · bomba = recarrega cartucho a cartucho e engatilha a cada tiro
export const WEAPONS = {
  faca:   { name: 'Faca', slot: 3, price: 0, melee: true, dmg: 45, rpm: 110, speed: 1, reward: 1500 },
  vento:  { name: 'Glock-18', slot: 2, price: 0, dmg: 27, head: 3.6, rpm: 380, mag: 14, reserve: 56, reload: 2.0, spread: 0.0035, move: 0.022, kick: 0.013, sway: 0.004, speed: 0.97, pen: 0.5, atravessa: 0.4, falloff: 0.988, reward: 300, sound: 1900 },
  trovao: { name: 'Desert Eagle', slot: 2, price: 650, dmg: 54, head: 3.6, rpm: 210, mag: 7, reserve: 28, reload: 2.2, spread: 0.0035, move: 0.05, kick: 0.036, sway: 0.008, speed: 0.95, pen: 0.85, atravessa: 0.85, falloff: 0.99, reward: 300, sound: 1100 },
  cochicho: { name: 'USP-S', slot: 2, price: 300, dmg: 30, head: 3.5, rpm: 330, mag: 12, reserve: 36, reload: 2.1, spread: 0.0028, move: 0.024, kick: 0.011, sway: 0.0035, speed: 0.97, pen: 0.55, atravessa: 0.4, falloff: 0.987, reward: 300, sound: 1500, mudo: true },
  marimbondo: { name: 'MP7', slot: 1, price: 1100, dmg: 21, head: 3.4, rpm: 1020, mag: 32, reserve: 128, reload: 2.1, auto: true, spread: 0.0085, move: 0.011, kick: 0.0085, sway: 0.0075, speed: 0.97, pen: 0.5, atravessa: 0.45, falloff: 0.977, reward: 600, sound: 2000 },
  brisa:  { name: 'UMP-45', slot: 1, price: 1300, dmg: 25, head: 3.6, rpm: 840, mag: 30, reserve: 120, reload: 2.2, auto: true, spread: 0.007, move: 0.014, kick: 0.009, sway: 0.006, speed: 0.95, pen: 0.55, atravessa: 0.5, falloff: 0.982, reward: 600, sound: 1700 },
  tranco: { name: 'Nova', slot: 1, price: 1400, dmg: 15, head: 1.8, rpm: 68, mag: 7, reserve: 28, reload: 3.6, spread: 0.006, move: 0.012, kick: 0.04, sway: 0.006, speed: 0.93, pen: 0.5, atravessa: 0.25, falloff: 0.94, chumbos: 9, cone: 0.044, bomba: true, reward: 900, sound: 620 },
  falcao: { name: 'M4A4', slot: 1, price: 2900, dmg: 31, head: 3.8, rpm: 680, mag: 30, reserve: 90, reload: 2.7, auto: true, spread: 0.0022, move: 0.05, kick: 0.0115, sway: 0.0065, speed: 0.89, pen: 0.7, atravessa: 1.3, falloff: 0.994, reward: 300, sound: 1300 },
  marreta:{ name: 'AK-47', slot: 1, price: 2700, dmg: 37, head: 4, rpm: 590, mag: 28, reserve: 84, reload: 2.5, auto: true, spread: 0.0028, move: 0.06, kick: 0.0165, sway: 0.0095, speed: 0.87, pen: 0.78, atravessa: 1.5, falloff: 0.993, reward: 300, sound: 950 },
  sombra: { name: 'M4A1-S', slot: 1, price: 3000, dmg: 33, head: 3.8, rpm: 620, mag: 24, reserve: 72, reload: 2.7, auto: true, spread: 0.0018, move: 0.048, kick: 0.0098, sway: 0.0052, speed: 0.9, pen: 0.7, atravessa: 1.3, falloff: 0.993, reward: 300, sound: 1250, mudo: true },
  lince:  { name: 'AUG', slot: 1, price: 3200, dmg: 28, head: 3.9, rpm: 720, mag: 30, reserve: 90, reload: 2.9, auto: true, spread: 0.0018, move: 0.045, kick: 0.0105, sway: 0.006, speed: 0.88, pen: 0.75, atravessa: 1.4, falloff: 0.996, reward: 300, sound: 1400 },
  agulha: { name: 'SSG 08', slot: 1, price: 1700, dmg: 82, head: 4, rpm: 52, mag: 8, reserve: 32, reload: 2.9, scope: true, spread: 0.03, scoped: 0.0004, move: 0.06, kick: 0.035, sway: 0.004, speed: 0.94, pen: 0.9, atravessa: 1.9, falloff: 0.998, reward: 300, sound: 900 },
  muralha: { name: 'M249', slot: 1, price: 4800, dmg: 30, head: 3.6, rpm: 760, mag: 100, reserve: 200, reload: 4.6, auto: true, spread: 0.0042, move: 0.075, kick: 0.0125, sway: 0.0085, speed: 0.76, pen: 0.75, atravessa: 1.5, falloff: 0.994, reward: 300, sound: 1000 },
  arpao:  { name: 'AWP', slot: 1, price: 4500, dmg: 118, head: 4, rpm: 42, mag: 5, reserve: 20, reload: 3.4, scope: true, spread: 0.045, scoped: 0.0004, move: 0.09, kick: 0.05, sway: 0.004, speed: 0.8, pen: 0.97, atravessa: 2.5, falloff: 0.999, reward: 150, sound: 700 },
  // Só no modo zumbis. orbe = bola de energia que explode
  boca:   { name: 'AA-12', slot: 1, price: 1200, dmg: 16, head: 1.8, rpm: 165, mag: 8, reserve: 40, reload: 2.6, spread: 0.008, move: 0.01, kick: 0.032, sway: 0.006, speed: 0.92, pen: 0.5, atravessa: 0.25, falloff: 0.94, chumbos: 8, cone: 0.052, reward: 600, sound: 620 },
  raio:   { name: 'Vaga-lume', slot: 1, price: 0, dmg: 100, head: 1, rpm: 200, mag: 20, reserve: 140, reload: 2.8, spread: 0.003, move: 0.01, kick: 0.012, sway: 0.004, speed: 0.95, pen: 1, falloff: 1, orbe: true, reward: 300, sound: 2600 },
};
export const GEAR = {
  colete:  { name: 'Colete', price: 650 },
  capacete:{ name: 'Colete e capacete', price: 1000 },
  granada: { name: 'Granada', price: 300 },
  fumaca:  { name: 'Fumaça', price: 300 },
};

// ── Assinatura de cada arma ──
// Duas metades: `mira` é regra (para onde a bala vai) e o resto é só o que se vê na mão.
//  mira  = [primeiro tiro, subida, depois de firme, quantos tiros sobe], em partes de `kick`
//  lado  = desenho lateral, um valor a cada 3 tiros, em partes de `sway`; no fim vai e volta a partir do terceiro. Sempre igual: dá para aprender
//  volta = pressa com que a mira desce depois de soltar o gatilho
//  tras (m), sobe, gira e guina (rad) = pico do tranco na mão · hz e freio = quanto demora e se balança
//  saca  = segundos até poder atirar depois de trocar · fogo = tamanho do clarão · vira = quanto a arma se mexe na recarga · ferro = segundos do ferrolho
const C = (mira, lado, volta, [tras, sobe, gira, guina, hz, freio], saca, fogo, vira = 1, ferro = 0.085) => ({ mira, lado, volta, tras, sobe, gira, guina, hz, freio, saca, fogo, vira, ferro });
export const COICE = {
  faca:   C([0, 0, 0, 1], [0], 9, [0, 0, 0, 0, 3.3, 0.6], 0.45, 0),
  // pistolas: pouco recuo, muito giro para cima, porque só o punho segura
  vento:  C([0.8, 1.2, 0.4, 7], [0.1, 0.3, -0.5, 0.6], 11, [0.011, 0.062, 0.016, 0.01, 5.6, 0.5], 0.42, 0.75, 0.95, 0.06),
  cochicho: C([0.75, 1.15, 0.38, 7], [-0.1, -0.3, 0.4, -0.5], 11, [0.009, 0.044, 0.01, 0.007, 4.6, 0.62], 0.46, 1, 0.95, 0.075),
  trovao: C([1.0, 1.2, 0.9, 5], [0.2, -0.5, 0.7, -0.6], 6.5, [0.034, 0.21, 0.05, 0.026, 3, 0.52], 0.52, 1.5, 1.1, 0.11),
  // submetralhadoras: tremor rápido e curto, quase sem subir
  marimbondo: C([0.6, 1.05, 0.32, 10], [0.2, 0.7, -0.6, 0.9, -0.9, 0.5], 12, [0.009, 0.012, 0.016, 0.009, 7.2, 0.62], 0.46, 0.7, 0.9, 0.05),
  brisa:  C([0.7, 1.2, 0.3, 9], [-0.1, 0.5, 0.9, 0.2, -0.8, -0.4], 10, [0.015, 0.021, 0.014, 0.007, 4.5, 0.6], 0.5, 0.85, 0.95, 0.07),
  // fuzis
  falcao: C([0.65, 1.2, 0.3, 9], [0.1, 0.4, -0.7, -0.9, 0.3, 0.9, 0.5], 10, [0.019, 0.023, 0.014, 0.007, 5, 0.66], 0.58, 1, 1, 0.075),
  sombra: C([0.6, 1.15, 0.3, 9], [0.1, 0.3, -0.5, -0.9, 0.5, 0.7], 10.5, [0.016, 0.018, 0.009, 0.005, 4.4, 0.75], 0.6, 1, 1, 0.08),
  marreta: C([0.8, 1.35, 0.25, 8], [0.1, 0.5, -0.7, -1, 0.2, 1, 0.9], 8, [0.03, 0.041, 0.028, 0.014, 3.6, 0.5], 0.6, 1.25, 1.1, 0.095),
  lince:  C([0.6, 1.1, 0.33, 9], [-0.1, -0.4, 0.5, 0.8, -0.3, -0.8], 10, [0.018, 0.015, 0.011, 0.006, 5.4, 0.74], 0.62, 0.9, 0.95, 0.075),
  muralha: C([0.9, 1.15, 0.36, 8], [0.3, 0.8, -0.8, 0.9, -1, 0.7], 6.5, [0.021, 0.014, 0.024, 0.011, 2.9, 0.5], 0.95, 1.3, 1.25, 0.075),
  // um tiro por vez: o ombro inteiro leva
  tranco: C([1, 1, 0.7, 4], [0.2, -0.4, 0.5], 7, [0.05, 0.115, 0.034, 0.016, 2.6, 0.58], 0.6, 1.5),
  boca:   C([0.9, 1.1, 0.5, 5], [0.2, 0.6, -0.8, 0.7], 7.5, [0.034, 0.055, 0.03, 0.014, 3.2, 0.55], 0.62, 1.4, 1.1, 0.11),
  agulha: C([0.7, 1, 1, 3], [0.2, -0.3, 0.3], 8, [0.042, 0.07, 0.026, 0.012, 2.9, 0.62], 0.6, 1.3),
  arpao:  C([0.7, 1, 1, 3], [0.2, -0.3, 0.3], 6, [0.075, 0.115, 0.042, 0.02, 2.1, 0.62], 0.8, 1.7, 1.15),
  raio:   C([0.7, 1.1, 0.5, 7], [0.3, -0.5, 0.5], 9, [0.016, 0.05, 0.02, 0.012, 3.8, 0.45], 0.5, 1),
};
for (const k in WEAPONS) WEAPONS[k].coice = COICE[k];

/** Desvio da mira no tiro número `n` da rajada. É sempre igual para a mesma arma, então dá para aprender e compensar */
export function recoilStep(w, n) {
  const C = w.coice, [um, sobe, firme, ate] = C.mira, L = C.lado, u = L.length;
  let i = n / 3; if (i > u - 1) { const de = Math.min(2, u - 1), vai = u - 1 - de || 1, q = (i - (u - 1)) % (2 * vai); i = u - 1 - (q <= vai ? q : 2 * vai - q); } // o fim do desenho vai e volta
  const a = Math.floor(i), b = Math.min(u - 1, a + 1);
  return { up: w.kick * (n < 1 ? um : n < ate ? sobe : firme), side: w.sway * (L[a] + (L[b] - L[a]) * (i - a)) * 1.7 };
}

// ── Recarga ──
// A comum anda em etapas e a arma lembra onde parou (`gun.etapa`): 0 pronta · 1 sem pente · 2 pente novo, câmara vazia.
// O pente tirado devolve as balas à reserva na hora, então nenhuma se perde nem se ganha por interromper.
// Frações do tempo total, as mesmas marcas da animação (gestos.js): quando o pente sai, quando entra e quando o ferrolho solta
export const ETAPAS = { sai: 0.19, entra: 0.602, ferrolho: 0.815, volta: [0, 0.355, 0.64] }; // `volta`: de onde continua em cada etapa
/** A de bomba põe um cartucho por vez (n = quantos vão, um a cada BOMBA.cada segundos) e pode ser cortada por um tiro */
export const BOMBA = { entra: 0.42, cada: 0.46, fim: 0.42, puxa: 0.95 };
export function recarga(w, g) {
  if (!w.bomba) { const e = g.etapa || 0; return { t: w.reload, de: ETAPAS.volta[e], vazia: e ? !g.camara : g.ammo === 0 }; }
  const falta = Math.min(w.mag - g.ammo, g.reserve), n = Math.min(8, falta), k = w.reload / 3.6, vazia = g.ammo === 0;
  return { falta, n, k, vazia, postos: 0, de: 0, t: k * (BOMBA.entra + BOMBA.cada * n + (vazia ? BOMBA.puxa : BOMBA.fim)) };
}
/** Leva a recarga comum até a fração `x` do tempo. Devolve o nome da etapa que acabou de passar, ou '' */
export function avancaRecarga(w, g, R, x) {
  if (!g.etapa && !R.trocou && x >= ETAPAS.sai) { g.camara = !R.vazia; g.reserve += g.ammo; g.ammo = 0; g.etapa = 1; R.trocou = true; return 'sai'; }
  if (g.etapa === 1 && x >= ETAPAS.entra) { const n = Math.min(w.mag, g.reserve); g.ammo = n; g.reserve -= n; R.trocou = true; g.etapa = R.vazia && !w.scope ? 2 : 0; return 'entra'; }
  if (g.etapa === 2 && x >= ETAPAS.ferrolho) { g.etapa = 0; return 'ferrolho'; }
  return '';
}
export const newGun = (id) => ({ id, ammo: WEAPONS[id].mag, reserve: WEAPONS[id].reserve, etapa: 0 });
/** Pente e reserva cheios, pronta para atirar */
export const enche = (g, w = g.w || WEAPONS[g.id]) => { g.ammo = w.mag; g.reserve = w.reserve; g.etapa = 0; };
