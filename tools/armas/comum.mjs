import { I, S, U, bloco, bola, cil, circ, dois, frente, lado, mais2, move, oblongo, pol, rep, ret2, roda, sub2, topo, torno } from '../solido.mjs';

/** Trilho de encaixe com dentes, base em y */
export const trilho = (z0, z1, y, w = 21) => { const h = w / 2; return S(frente(pol([[-h * 0.74, y - 3], [-h * 0.74, y + 2.6], [-h, y + 5], [-h, y + 7.4], [-h + 2, y + 9.4], [h - 2, y + 9.4], [h, y + 7.4], [h, y + 5], [h * 0.74, y + 2.6], [h * 0.74, y - 3]], 0.3), z0, z1, 0.6), 0.4, rep(bloco([0, y + 8.6, z0 + 9], [40, 6, 5.2], 0.4), 10, Math.floor((z1 - z0 - 8) / 10))); };
/** Pinos e parafusos nos dois lados: [z, y, raio, x de fora, fenda] */
export const pinos = (l) => l.map(([z, y, r, x, tipo]) => { const c = cil([x - 6, y, z], [x, y, z], r, 0.5); return dois(tipo === 'sextavado' ? S(c, 0.2, cil([x - 1.6, y, z], [x + 2, y, z], r * 0.6, 0.1)) : tipo === 'fenda' ? S(c, 0.2, bloco([x, y, z], [2, 1.2, r * 3], 0.2, [0.6, 0, 0])) : tipo === 'rebite' ? bola([x - r * 0.45, y, z], [r * 0.8, r, r]) : c); });
export const guarda = (fora, dentro, w = 11, r = 1.6) => lado(sub2(pol(fora), pol(dentro)), w, r);
/** Serrilhas fundas nos lados: fendas inclinadas */
export const serrilha = (z0, dz, n, y, h, x, larg = 2.2, giro = 0, fundo = 1.3) => dois(rep(bloco([x, y, z0], [fundo * 2, h, larg], 0.5, [giro, 0, 0]), dz, n));
/** Mira holográfica: capuz fino em volta do vidro, corpo com pilha, botões e trava. (z, y) = centro do vidro */
export const holo = (z, y) => {
  const q = (w, a, b, c) => pol([[-w, a], [-w, b - c, 1.5], [-w + c, b, 1.5], [w - c, b, 1.5], [w, b - c, 1.5], [w, a]]);
  const capuz = S(frente(sub2(q(20.6, y - 23, y + 21.6, 6), pol([[-17.4, y - 17.6, 2.5], [-17.4, y + 13.6, 1.5], [-13, y + 18.4, 1.5], [13, y + 18.4, 1.5], [17.4, y + 13.6, 1.5], [17.4, y - 17.6, 2.5]])), z - 24, z + 9, 0.9), 0.4, lado(pol([[z + 14, y - 14], [z + 9.6, y - 14], [z + 2, y + 26], [z + 14, y + 26]]), 60, 0.3), lado(pol([[z - 28, y - 10], [z - 24.6, y - 10], [z - 19, y + 26], [z - 28, y + 26]]), 60, 0.3));
  const corpo = lado(pol([[z - 34, y - 34], [z - 34, y - 25, 3], [z - 28, y - 19.4, 3], [z + 26, y - 19.4, 4], [z + 37, y - 25, 4], [z + 37, y - 34]]), 31, 2.6);
  return U(0.8, S(U(1.2, capuz, corpo), 0.7, frente(ret2(0, y - 27, 20, 7, 2), z + 36, z + 50, 0.4), dois(lado(oblongo(z - 20, y - 27.5, z + 22, y - 27.5, 1.6), 2.4, 0.6, 15.6))),
    lado(pol([[z - 26, y - 38.5], [z - 26, y - 33], [z + 32, y - 33], [z + 32, y - 38.5]]), 27, 1), cil([12, y - 28, z - 16], [21, y - 28, z - 16], 6.4, 1.2), S(cil([-21, y - 35, z + 10], [-13, y - 35, z + 10], 6.4, 1.2), 0.3, bloco([-22, y - 35, z + 10], [4, 1.8, 20], 0.3)), bloco([-18.6, y - 34.4, z + 22], [4, 6, 22], 1.6), ...[-4.4, 4.4].map((x) => cil([x, y - 27, z + 34], [x, y - 27, z + 38.4], 2.7, 0.8)), ...pinos([[z - 14, y - 12, 2.5, 21, 'sextavado'], [z + 1, y - 12, 2.5, 21, 'sextavado']]));
};
export { I, S, U, bloco, bola, cil, circ, dois, frente, lado, mais2, move, oblongo, pol, rep, ret2, roda, sub2, topo, torno };
