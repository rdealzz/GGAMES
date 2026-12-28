// ─────────────────────────────────────────────────────────────
//  MOTOS: medidas que o jogo e o escultor (tools/motos.mjs) dividem.
//  wb = entre-eixos, R/Rt = raio das rodas, tw/twt = largura dos pneus, rake = inclinação do garfo
//  piloto: banco [y, z], guidao [x, y, z], pedal [x, y, z], inc = quanto o corpo deita; olho = câmera em primeira pessoa
// ─────────────────────────────────────────────────────────────
export const MEDIDAS = {
  arraia: { wb: 1.44, R: 0.3, Rt: 0.325, tw: 0.12, twt: 0.198, rake: 0.42, banco: [0.8, -0.27], guidao: [0.33, 0.925, 0.385], pedal: [0.2, 0.4, -0.3], inc: 0.52, olho: [1.3, 0.06], tela: [0.985, 0.535, 0.55], placa: [0.72, -0.9] },
  ferrao: { wb: 1.38, R: 0.298, Rt: 0.31, tw: 0.12, twt: 0.16, rake: 0.41, banco: [0.785, -0.26], guidao: [0.335, 0.965, 0.36], pedal: [0.2, 0.37, -0.29], inc: 0.44, olho: [1.32, 0.03], tela: [1.012, 0.49, 0.5], placa: [0.72, -0.88] },
  lagosta: { wb: 1.485, R: 0.3, Rt: 0.33, tw: 0.12, twt: 0.2, rake: 0.427, banco: [0.83, -0.27], guidao: [0.335, 0.915, 0.4], pedal: [0.205, 0.41, -0.31], inc: 0.54, olho: [1.32, 0.05], tela: [1.035, 0.54, 0.55], placa: [0.74, -0.92] },
  moreia: { wb: 1.405, R: 0.3, Rt: 0.325, tw: 0.12, twt: 0.19, rake: 0.42, banco: [0.835, -0.26], guidao: [0.33, 0.915, 0.375], pedal: [0.205, 0.4, -0.29], inc: 0.55, olho: [1.32, 0.04], tela: [1.035, 0.515, 0.55], placa: [0.74, -0.88] },
  costeira: { wb: 1.518, R: 0.33, Rt: 0.335, tw: 0.12, twt: 0.17, rake: 0.46, banco: [0.835, -0.3], guidao: [0.44, 1.11, 0.2], pedal: [0.2, 0.36, -0.17], inc: 0.1, olho: [1.56, -0.17], tela: [1.12, 0.43, 0.5], placa: [0.7, -1.07] },
  farinha: { wb: 1.465, R: 0.345, Rt: 0.335, tw: 0.092, twt: 0.125, rake: 0.475, banco: [0.93, -0.22], guidao: [0.41, 1.215, 0.15], pedal: [0.17, 0.42, -0.22], inc: 0.06, olho: [1.63, -0.16], baixo: -0.36, telaK: 0.63, tela: [1.24, 0.2, 0.3], placa: [0.84, -0.98] },
};
