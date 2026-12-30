// Arsenal. Mude os números à vontade: é aqui que se equilibra o jogo. As chaves são só nomes internos.
//  Precisão (radianos): spread = parado · move = a mais na corrida cheia · abre = a mais a cada tiro · firme = segundos para a mira fechar de novo
//  Recuo: kick = quanto a mira sobe por tiro · lado = largura do zigue-zague · sobe = tiros da rajada em que ela mais sobe · semente = desenho do zigue-zague (coice.js)
//  Bala: pen = quanto do dano passa pelo colete · passa = força contra parede (materiais.js) · falloff = dano que sobra a cada 1,4 m
//  Na mão: peso = inércia da arma, 1 é um fuzil · fogo = [força do clarão, desenho da boca (clarao.js)] · capsula = tamanho da que sai (efeitos.js)
//  chumbos = quantos saem por tiro, cone = abertura deles · mudo = silenciador: som baixo e quase sem clarão · bomba = recarrega cartucho a cartucho e engatilha a cada tiro
export const WEAPONS = {
  faca: { name: 'Faca', slot: 3, price: 0, melee: true, dmg: 45, rpm: 110, speed: 1, reward: 1500, peso: 0.4 },

  // ── Pistolas ──
  vento: { name: 'Glock-18', slot: 2, price: 0, dmg: 27, head: 3.6, rpm: 380, mag: 14, reserve: 56, reload: 2.0, speed: 0.97, reward: 300,
    spread: 0.0035, move: 0.022, abre: 0.0040, firme: 0.30, kick: 0.013, lado: 0.004, sobe: 6, semente: 11, pen: 0.5, passa: 0.55, falloff: 0.988, peso: 0.45, fogo: [0.6, 'bola'], capsula: 'pistola', sound: 1900 },
  cochicho: { name: 'USP-S', slot: 2, price: 300, dmg: 30, head: 3.5, rpm: 330, mag: 12, reserve: 36, reload: 2.1, speed: 0.97, reward: 300, mudo: true,
    spread: 0.0028, move: 0.024, abre: 0.0036, firme: 0.32, kick: 0.011, lado: 0.0035, sobe: 6, semente: 23, pen: 0.55, passa: 0.55, falloff: 0.987, peso: 0.55, fogo: [0.1, 'bola'], capsula: 'pistola', sound: 1500 },
  trovao: { name: 'Desert Eagle', slot: 2, price: 650, dmg: 54, head: 3.6, rpm: 210, mag: 7, reserve: 28, reload: 2.2, speed: 0.95, reward: 300,
    spread: 0.0035, move: 0.05, abre: 0.0200, firme: 0.70, kick: 0.036, lado: 0.008, sobe: 4, semente: 37, pen: 0.85, passa: 1.0, falloff: 0.99, peso: 0.7, fogo: [1.25, 'bola'], capsula: 'pistola', sound: 1100 },

  // ── Médias ──
  marimbondo: { name: 'MP7', slot: 1, price: 1100, dmg: 21, head: 3.4, rpm: 1020, mag: 32, reserve: 128, reload: 2.1, auto: true, speed: 0.97, reward: 600,
    spread: 0.0085, move: 0.011, abre: 0.0016, firme: 0.30, kick: 0.0085, lado: 0.0075, sobe: 10, semente: 41, pen: 0.5, passa: 0.6, falloff: 0.977, peso: 0.7, fogo: [0.6, 'bola'], capsula: 'pistola', sound: 2000 },
  brisa: { name: 'UMP-45', slot: 1, price: 1300, dmg: 25, head: 3.6, rpm: 840, mag: 30, reserve: 120, reload: 2.2, auto: true, speed: 0.95, reward: 600,
    spread: 0.007, move: 0.014, abre: 0.0018, firme: 0.32, kick: 0.009, lado: 0.006, sobe: 9, semente: 53, pen: 0.55, passa: 0.65, falloff: 0.982, peso: 0.8, fogo: [0.7, 'bola'], capsula: 'pistola', sound: 1700 },
  tranco: { name: 'Nova', slot: 1, price: 1400, dmg: 15, head: 1.8, rpm: 68, mag: 7, reserve: 28, reload: 3.6, speed: 0.93, reward: 900, chumbos: 9, cone: 0.044, bomba: true,
    spread: 0.006, move: 0.012, abre: 0.0060, firme: 0.50, kick: 0.04, lado: 0.006, sobe: 3, semente: 61, pen: 0.5, passa: 0.32, falloff: 0.94, peso: 1.05, fogo: [1.5, 'bola'], capsula: 'cartucho', sound: 620 },

  // ── Rifles ──
  marreta: { name: 'AK-47', slot: 1, price: 2700, dmg: 37, head: 4, rpm: 590, mag: 28, reserve: 84, reload: 2.5, auto: true, speed: 0.87, reward: 300,
    spread: 0.0028, move: 0.06, abre: 0.0022, firme: 0.37, kick: 0.0165, lado: 0.0095, sobe: 9, semente: 77, pen: 0.78, passa: 1.25, falloff: 0.993, peso: 1.05, fogo: [1.1, 'jato'], capsula: 'fuzil', sound: 950 },
  falcao: { name: 'M4A4', slot: 1, price: 2900, dmg: 31, head: 3.8, rpm: 680, mag: 30, reserve: 90, reload: 2.7, auto: true, speed: 0.89, reward: 300,
    spread: 0.0022, move: 0.05, abre: 0.0016, firme: 0.34, kick: 0.0115, lado: 0.0065, sobe: 9, semente: 83, pen: 0.7, passa: 1.15, falloff: 0.994, peso: 1, fogo: [0.95, 'estrela'], capsula: 'fuzil', sound: 1300 },
  sombra: { name: 'M4A1-S', slot: 1, price: 3000, dmg: 33, head: 3.8, rpm: 620, mag: 24, reserve: 72, reload: 2.7, auto: true, speed: 0.9, reward: 300, mudo: true,
    spread: 0.0018, move: 0.048, abre: 0.0014, firme: 0.33, kick: 0.0098, lado: 0.0052, sobe: 9, semente: 97, pen: 0.7, passa: 1.15, falloff: 0.993, peso: 1.1, fogo: [0.14, 'jato'], capsula: 'fuzil', sound: 1250 },
  lince: { name: 'AUG', slot: 1, price: 3200, dmg: 28, head: 3.9, rpm: 720, mag: 30, reserve: 90, reload: 2.9, auto: true, speed: 0.88, reward: 300,
    spread: 0.0018, move: 0.045, abre: 0.0014, firme: 0.34, kick: 0.0105, lado: 0.006, sobe: 9, semente: 103, pen: 0.75, passa: 1.15, falloff: 0.996, peso: 1.05, fogo: [0.9, 'estrela'], capsula: 'fuzil', sound: 1400 },
  muralha: { name: 'M249', slot: 1, price: 4800, dmg: 30, head: 3.6, rpm: 760, mag: 100, reserve: 200, reload: 4.6, auto: true, speed: 0.76, reward: 300,
    spread: 0.0042, move: 0.075, abre: 0.0020, firme: 0.45, kick: 0.0125, lado: 0.0085, sobe: 11, semente: 113, pen: 0.75, passa: 1.25, falloff: 0.994, peso: 1.6, fogo: [1.15, 'estrela'], capsula: 'fuzil', sound: 1000 },
  agulha: { name: 'SSG 08', slot: 1, price: 1700, dmg: 82, head: 4, rpm: 52, mag: 8, reserve: 32, reload: 2.9, scope: true, speed: 0.94, reward: 300,
    spread: 0.03, scoped: 0.0004, move: 0.06, abre: 0.0100, firme: 0.30, kick: 0.035, lado: 0.004, sobe: 2, semente: 127, pen: 0.9, passa: 1.5, falloff: 0.998, peso: 1.1, fogo: [1.1, 'freio'], capsula: 'precisao', sound: 900 },
  arpao: { name: 'AWP', slot: 1, price: 4500, dmg: 118, head: 4, rpm: 42, mag: 5, reserve: 20, reload: 3.4, scope: true, speed: 0.8, reward: 150,
    spread: 0.045, scoped: 0.0004, move: 0.09, abre: 0.0200, firme: 0.40, kick: 0.05, lado: 0.004, sobe: 2, semente: 131, pen: 0.97, passa: 1.9, falloff: 0.999, peso: 1.5, fogo: [1.7, 'freio'], capsula: 'precisao', sound: 700 },

  // ── Só no modo zumbis. orbe = bola de energia que explode ──
  boca: { name: 'AA-12', slot: 1, price: 1200, dmg: 16, head: 1.8, rpm: 165, mag: 8, reserve: 40, reload: 2.6, speed: 0.92, reward: 600, chumbos: 8, cone: 0.052,
    spread: 0.008, move: 0.01, abre: 0.0040, firme: 0.45, kick: 0.032, lado: 0.006, sobe: 4, semente: 149, pen: 0.5, passa: 0.32, falloff: 0.94, peso: 1.3, fogo: [1.4, 'bola'], capsula: 'cartucho', sound: 620 },
  raio: { name: 'Vaga-lume', slot: 1, price: 0, dmg: 100, head: 1, rpm: 200, mag: 20, reserve: 140, reload: 2.8, speed: 0.95, reward: 300, orbe: true,
    spread: 0.003, move: 0.01, abre: 0.0020, firme: 0.35, kick: 0.012, lado: 0.004, sobe: 5, semente: 151, pen: 1, passa: 1, falloff: 1, peso: 0.7, fogo: [0, 'bola'], sound: 2600 },
};
export const GEAR = {
  colete:  { name: 'Colete', price: 650 },
  capacete:{ name: 'Colete e capacete', price: 1000 },
  granada: { name: 'Granada', price: 300 },
  fumaca:  { name: 'Fumaça', price: 300 },
};

// Na mão, granada e fumaça ocupam os lugares 4 e 5. Segurar o botão puxa o pino e deixa o braço armado; soltar arremessa.
//  pino = até poder soltar, sai = quando ela larga a mão, volta = quando a arma de antes é sacada (segundos) · forte e leve = velocidade (m/s) e quanto sobe
export const NADE = { saca: 0.42, pino: 0.36, sai: 0.13, volta: 0.44, forte: [15.5, 0.16], leve: [7, 0.3] };
const naMao = (id, slot) => ({ id, w: { ...WEAPONS.faca, name: GEAR[id].name, slot, nade: id } });
export const NADES = { 4: naMao('granada', 4), 5: naMao('fumaca', 5) };

/** Recarga: a comum enche tudo no fim; a de bomba põe um cartucho por vez (n = quantos vão, um a cada BOMBA.cada segundos) e pode ser cortada por um tiro */
export const BOMBA = { entra: 0.42, cada: 0.46, fim: 0.42, puxa: 0.95 };
export function recarga(w, g) {
  if (!w.bomba) return { t: w.reload };
  const falta = Math.min(w.mag - g.ammo, g.reserve), n = Math.min(8, falta), k = w.reload / 3.6, vazia = g.ammo === 0;
  return { falta, n, k, vazia, postos: 0, t: k * (BOMBA.entra + BOMBA.cada * n + (vazia ? BOMBA.puxa : BOMBA.fim)) };
}
export const newGun = (id) => ({ id, ammo: WEAPONS[id].mag, reserve: WEAPONS[id].reserve });
