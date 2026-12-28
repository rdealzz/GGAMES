// Arsenal fictício. Mude os números à vontade: é aqui que se equilibra o jogo.
//  spread = imprecisão parado (radianos) · move = imprecisão extra correndo
//  kick = quanto a mira sobe por tiro · sway = desenho lateral do recuo
export const WEAPONS = {
  faca:   { name: 'Faca', slot: 3, price: 0, melee: true, dmg: 45, rpm: 110, speed: 1, reward: 1500 },
  vento:  { name: 'Vento 9', slot: 2, price: 0, dmg: 27, head: 3.6, rpm: 380, mag: 14, reserve: 56, reload: 2.0, spread: 0.0035, move: 0.022, kick: 0.013, sway: 0.004, speed: 0.97, pen: 0.5, falloff: 0.988, reward: 300, sound: 1900 },
  trovao: { name: 'Trovão 50', slot: 2, price: 650, dmg: 54, head: 3.6, rpm: 210, mag: 7, reserve: 28, reload: 2.2, spread: 0.0035, move: 0.05, kick: 0.036, sway: 0.008, speed: 0.95, pen: 0.85, falloff: 0.99, reward: 300, sound: 1100 },
  brisa:  { name: 'Brisa', slot: 1, price: 1300, dmg: 25, head: 3.6, rpm: 840, mag: 30, reserve: 120, reload: 2.2, auto: true, spread: 0.007, move: 0.014, kick: 0.009, sway: 0.006, speed: 0.95, pen: 0.55, falloff: 0.982, reward: 600, sound: 1700 },
  falcao: { name: 'Falcão', slot: 1, price: 2900, dmg: 31, head: 3.8, rpm: 680, mag: 30, reserve: 90, reload: 2.7, auto: true, spread: 0.0022, move: 0.05, kick: 0.0115, sway: 0.0065, speed: 0.89, pen: 0.7, falloff: 0.994, reward: 300, sound: 1300 },
  marreta:{ name: 'Marreta', slot: 1, price: 2700, dmg: 37, head: 4, rpm: 590, mag: 28, reserve: 84, reload: 2.5, auto: true, spread: 0.0028, move: 0.06, kick: 0.0165, sway: 0.0095, speed: 0.87, pen: 0.78, falloff: 0.993, reward: 300, sound: 950 },
  arpao:  { name: 'Arpão', slot: 1, price: 4500, dmg: 118, head: 4, rpm: 42, mag: 5, reserve: 20, reload: 3.4, scope: true, spread: 0.045, scoped: 0.0004, move: 0.09, kick: 0.05, sway: 0.004, speed: 0.8, pen: 0.97, falloff: 0.999, reward: 150, sound: 700 },
  // Só no modo zumbis. chumbos = quantos saem por tiro, cone = abertura deles; orbe = bola de energia que explode
  boca:   { name: 'Boca de Lobo', slot: 1, price: 1200, dmg: 16, head: 1.8, rpm: 165, mag: 8, reserve: 40, reload: 2.6, spread: 0.008, move: 0.01, kick: 0.032, sway: 0.006, speed: 0.92, pen: 0.5, falloff: 0.94, chumbos: 8, cone: 0.052, reward: 600, sound: 620 },
  raio:   { name: 'Vaga-lume', slot: 1, price: 0, dmg: 100, head: 1, rpm: 200, mag: 20, reserve: 140, reload: 2.8, spread: 0.003, move: 0.01, kick: 0.012, sway: 0.004, speed: 0.95, pen: 1, falloff: 1, orbe: true, reward: 300, sound: 2600 },
};
export const GEAR = {
  colete:  { name: 'Colete', price: 650 },
  capacete:{ name: 'Colete e capacete', price: 1000 },
  granada: { name: 'Granada', price: 300 },
  fumaca:  { name: 'Fumaça', price: 300 },
};

// Desvio da mira no tiro número `n` da rajada: sobe primeiro, depois serpenteia.
// É sempre igual para a mesma arma, então dá para aprender e compensar.
export function recoilStep(w, n) {
  const up = w.kick * (n < 1 ? 0.7 : n < 9 ? 1.25 : 0.28);
  const phase = n < 4 ? 0.15 : Math.sin((n - 4) * 0.42 + (w.kick > 0.014 ? 0 : Math.PI));
  return { up, side: w.sway * phase * 1.7 };
}
export const newGun = (id) => ({ id, ammo: WEAPONS[id].mag, reserve: WEAPONS[id].reserve });
