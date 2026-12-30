// Arsenal. Mude os números à vontade: é aqui que se equilibra o jogo. As chaves são só nomes internos.
//  spread = imprecisão parado (radianos) · move = imprecisão extra correndo
//  kick = quanto a mira sobe por tiro · sway = desenho lateral do recuo
//  chumbos = quantos saem por tiro, cone = abertura deles · mudo = silenciador: som baixo e quase sem clarão · bomba = recarrega cartucho a cartucho e engatilha a cada tiro
export const WEAPONS = {
  faca:   { name: 'Faca', slot: 3, price: 0, melee: true, dmg: 45, rpm: 110, speed: 1, reward: 1500 },
  vento:  { name: 'Glock-18', slot: 2, price: 0, dmg: 27, head: 3.6, rpm: 380, mag: 14, reserve: 56, reload: 2.0, spread: 0.0035, move: 0.022, kick: 0.013, sway: 0.004, speed: 0.97, pen: 0.5, falloff: 0.988, reward: 300, sound: 1900 },
  trovao: { name: 'Desert Eagle', slot: 2, price: 650, dmg: 54, head: 3.6, rpm: 210, mag: 7, reserve: 28, reload: 2.2, spread: 0.0035, move: 0.05, kick: 0.036, sway: 0.008, speed: 0.95, pen: 0.85, falloff: 0.99, reward: 300, sound: 1100 },
  cochicho: { name: 'USP-S', slot: 2, price: 300, dmg: 30, head: 3.5, rpm: 330, mag: 12, reserve: 36, reload: 2.1, spread: 0.0028, move: 0.024, kick: 0.011, sway: 0.0035, speed: 0.97, pen: 0.55, falloff: 0.987, reward: 300, sound: 1500, mudo: true },
  marimbondo: { name: 'MP7', slot: 1, price: 1100, dmg: 21, head: 3.4, rpm: 1020, mag: 32, reserve: 128, reload: 2.1, auto: true, spread: 0.0085, move: 0.011, kick: 0.0085, sway: 0.0075, speed: 0.97, pen: 0.5, falloff: 0.977, reward: 600, sound: 2000 },
  brisa:  { name: 'UMP-45', slot: 1, price: 1300, dmg: 25, head: 3.6, rpm: 840, mag: 30, reserve: 120, reload: 2.2, auto: true, spread: 0.007, move: 0.014, kick: 0.009, sway: 0.006, speed: 0.95, pen: 0.55, falloff: 0.982, reward: 600, sound: 1700 },
  tranco: { name: 'Nova', slot: 1, price: 1400, dmg: 15, head: 1.8, rpm: 68, mag: 7, reserve: 28, reload: 3.6, spread: 0.006, move: 0.012, kick: 0.04, sway: 0.006, speed: 0.93, pen: 0.5, falloff: 0.94, chumbos: 9, cone: 0.044, bomba: true, reward: 900, sound: 620 },
  falcao: { name: 'M4A4', slot: 1, price: 2900, dmg: 31, head: 3.8, rpm: 680, mag: 30, reserve: 90, reload: 2.7, auto: true, spread: 0.0022, move: 0.05, kick: 0.0115, sway: 0.0065, speed: 0.89, pen: 0.7, falloff: 0.994, reward: 300, sound: 1300 },
  marreta:{ name: 'AK-47', slot: 1, price: 2700, dmg: 37, head: 4, rpm: 590, mag: 28, reserve: 84, reload: 2.5, auto: true, spread: 0.0028, move: 0.06, kick: 0.0165, sway: 0.0095, speed: 0.87, pen: 0.78, falloff: 0.993, reward: 300, sound: 950 },
  sombra: { name: 'M4A1-S', slot: 1, price: 3000, dmg: 33, head: 3.8, rpm: 620, mag: 24, reserve: 72, reload: 2.7, auto: true, spread: 0.0018, move: 0.048, kick: 0.0098, sway: 0.0052, speed: 0.9, pen: 0.7, falloff: 0.993, reward: 300, sound: 1250, mudo: true },
  lince:  { name: 'AUG', slot: 1, price: 3200, dmg: 28, head: 3.9, rpm: 720, mag: 30, reserve: 90, reload: 2.9, auto: true, spread: 0.0018, move: 0.045, kick: 0.0105, sway: 0.006, speed: 0.88, pen: 0.75, falloff: 0.996, reward: 300, sound: 1400 },
  agulha: { name: 'SSG 08', slot: 1, price: 1700, dmg: 82, head: 4, rpm: 52, mag: 8, reserve: 32, reload: 2.9, scope: true, spread: 0.03, scoped: 0.0004, move: 0.06, kick: 0.035, sway: 0.004, speed: 0.94, pen: 0.9, falloff: 0.998, reward: 300, sound: 900 },
  muralha: { name: 'M249', slot: 1, price: 4800, dmg: 30, head: 3.6, rpm: 760, mag: 100, reserve: 200, reload: 4.6, auto: true, spread: 0.0042, move: 0.075, kick: 0.0125, sway: 0.0085, speed: 0.76, pen: 0.75, falloff: 0.994, reward: 300, sound: 1000 },
  arpao:  { name: 'AWP', slot: 1, price: 4500, dmg: 118, head: 4, rpm: 42, mag: 5, reserve: 20, reload: 3.4, scope: true, spread: 0.045, scoped: 0.0004, move: 0.09, kick: 0.05, sway: 0.004, speed: 0.8, pen: 0.97, falloff: 0.999, reward: 150, sound: 700 },
  // Só no modo zumbis. orbe = bola de energia que explode
  boca:   { name: 'AA-12', slot: 1, price: 1200, dmg: 16, head: 1.8, rpm: 165, mag: 8, reserve: 40, reload: 2.6, spread: 0.008, move: 0.01, kick: 0.032, sway: 0.006, speed: 0.92, pen: 0.5, falloff: 0.94, chumbos: 8, cone: 0.052, reward: 600, sound: 620 },
  raio:   { name: 'Vaga-lume', slot: 1, price: 0, dmg: 100, head: 1, rpm: 200, mag: 20, reserve: 140, reload: 2.8, spread: 0.003, move: 0.01, kick: 0.012, sway: 0.004, speed: 0.95, pen: 1, falloff: 1, orbe: true, reward: 300, sound: 2600 },
};
export const GEAR = {
  colete:  { name: 'Colete', price: 650 },
  capacete:{ name: 'Colete e capacete', price: 1000 },
  granada: { name: 'Granada', price: 300 },
  fumaca:  { name: 'Fumaça', price: 300 },
};

// Na mão, granada e fumaça ocupam os lugares 4 e 5. Segurar o botão puxa o pino e deixa o braço armado; soltar arremessa.
//  pino = até poder soltar, sai = quando ela larga a mão, volta = quando a arma de antes é sacada (segundos) · forte e leve = velocidade (m/s) e quanto sobe
export const NADE = { saca: 0.42, pino: 0.36, sai: 0.13, volta: 0.44, forte: [17, 0.16], leve: [7.5, 0.3] };
const naMao = (id, slot) => ({ id, w: { name: GEAR[id].name, slot, nade: id, melee: true, rpm: 110, speed: 1, spread: 0.004, move: 0.01 } });
export const NADES = { 4: naMao('granada', 4), 5: naMao('fumaca', 5) };

// Desvio da mira no tiro número `n` da rajada: sobe primeiro, depois serpenteia.
// É sempre igual para a mesma arma, então dá para aprender e compensar.
export function recoilStep(w, n) {
  const up = w.kick * (n < 1 ? 0.7 : n < 9 ? 1.25 : 0.28);
  const phase = n < 4 ? 0.15 : Math.sin((n - 4) * 0.42 + (w.kick > 0.014 ? 0 : Math.PI));
  return { up, side: w.sway * phase * 1.7 };
}
/** Recarga: a comum enche tudo no fim; a de bomba põe um cartucho por vez (n = quantos vão, um a cada BOMBA.cada segundos) e pode ser cortada por um tiro */
export const BOMBA = { entra: 0.42, cada: 0.46, fim: 0.42, puxa: 0.95 };
export function recarga(w, g) {
  if (!w.bomba) return { t: w.reload };
  const falta = Math.min(w.mag - g.ammo, g.reserve), n = Math.min(8, falta), k = w.reload / 3.6, vazia = g.ammo === 0;
  return { falta, n, k, vazia, postos: 0, t: k * (BOMBA.entra + BOMBA.cada * n + (vazia ? BOMBA.puxa : BOMBA.fim)) };
}
export const newGun = (id) => ({ id, ammo: WEAPONS[id].mag, reserve: WEAPONS[id].reserve });
