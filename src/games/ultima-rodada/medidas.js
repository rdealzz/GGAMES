// Medidas das armas, em metros: só números, nada de tela. As regras (fighter.js) e o desenho (models.js, viewmodel) leem daqui.
// Cano em -Z, punho na origem.
// Peças que se mexem ficam separadas: `mag` (carregador) e `bolt` (ferrolho).
export const GUN_INFO = {
  faca: { hold: 'knife', muzzle: -0.3, front: [0, 0], mag: 0, eject: [0, 0, 0] },
  vento: { hold: 'pistol', muzzle: -0.168, front: [0, 0], mag: 0.02, eject: [0.02, 0.07, -0.05] },
  trovao: { hold: 'pistol', muzzle: -0.262, front: [0, 0], mag: 0.02, eject: [0.02, 0.075, -0.06] },
  brisa: { hold: 'rifle', muzzle: -0.363, front: [0.006, -0.21], mag: -0.11, eject: [0.03, 0.055, -0.08] },
  falcao: { hold: 'rifle', muzzle: -0.66, front: [0.006, -0.31], mag: -0.13, eject: [0.03, 0.06, -0.09] },
  marreta: { hold: 'rifle', muzzle: -0.665, front: [0.004, -0.31], mag: -0.13, eject: [0.03, 0.065, -0.08] },
  arpao: { hold: 'rifle', muzzle: -0.98, front: [0.0, -0.27], mag: -0.12, eject: [0.03, 0.065, -0.06] },
  cochicho: { hold: 'pistol', muzzle: -0.352, front: [0, 0], mag: 0.02, eject: [0.02, 0.07, -0.05] },
  marimbondo: { hold: 'rifle', muzzle: -0.286, front: [0.006, -0.165], mag: 0.02, eject: [0.03, 0.055, -0.07] },
  sombra: { hold: 'rifle', muzzle: -0.566, front: [0.006, -0.27], mag: -0.13, eject: [0.03, 0.06, -0.09] },
  lince: { hold: 'rifle', muzzle: -0.474, front: [0.006, -0.225], mag: 0.12, eject: [0.03, 0.055, 0.12] },
  agulha: { hold: 'rifle', muzzle: -0.87, front: [0, -0.27], mag: -0.11, eject: [0.03, 0.065, -0.06] },
  tranco: { hold: 'rifle', muzzle: -0.6, front: [0.006, -0.32], mag: -0.08, eject: [0.03, 0.065, -0.08], bomba: 1 },
  muralha: { hold: 'rifle', muzzle: -0.706, front: [0.006, -0.32], mag: -0.12, eject: [0.03, 0.035, -0.06] },
  boca: { hold: 'rifle', muzzle: -0.62, front: [0.002, -0.3], mag: -0.12, eject: [0.03, 0.062, -0.07] },
  raio: { hold: 'pistol', muzzle: -0.31, front: [0, 0], mag: 0.02, eject: [0.02, 0.07, -0.05] },
};

// Mirar com a arma: altura e posição da mira na peça, distância do olho, zoom (campo de visão do mundo e da arma) e tempo para levantar
export const MIRA = {
  vento: { y: 0.0835, z: 0.036, d: 0.34, fov: 60, arma: 38, t: 0.16 }, trovao: { y: 0.0945, z: 0.036, d: 0.36, fov: 58, arma: 38, t: 0.19 },
  brisa: { y: 0.12, z: -0.06, d: 0.19, fov: 57, arma: 42, t: 0.18 }, falcao: { y: 0.1235, z: 0, d: 0.19, fov: 52, arma: 40, t: 0.22 }, marreta: { y: 0.1024, z: -0.182, d: 0.34, fov: 52, arma: 40, t: 0.24 },
  arpao: { y: 0.138, z: 0.157, d: 0.09, fov: 20, arma: 46, t: 0.28 },
  cochicho: { y: 0.0885, z: 0.042, d: 0.34, fov: 58, arma: 38, t: 0.17 }, marimbondo: { y: 0.1115, z: -0.052, d: 0.22, fov: 58, arma: 42, t: 0.15 }, sombra: { y: 0.1235, z: 0.002, d: 0.2, fov: 50, arma: 40, t: 0.22 }, lince: { y: 0.126, z: -0.01, d: 0.18, fov: 42, arma: 40, t: 0.24 },
  agulha: { y: 0.126, z: 0.142, d: 0.09, fov: 24, arma: 46, t: 0.22 }, tranco: { y: 0.101, z: 0.008, d: 0.27, fov: 58, arma: 42, t: 0.2 }, muralha: { y: 0.126, z: 0.027, d: 0.24, fov: 54, arma: 42, t: 0.34 },
  boca: { y: 0.1305, z: -0.03, d: 0.2, fov: 60, arma: 42, t: 0.2 }, raio: { y: 0.1095, z: 0.03, d: 0.34, fov: 58, arma: 40, t: 0.2 },
};
/** Quanto da arma já está no olho, a partir do avanço de `Fighter.ads` (os dois de 0 a 1): sai devagar e chega devagar */
export const noOlho = (ads) => ads * ads * (3 - 2 * ads);
