import { rng } from '../../../shared/util.js';

// Lê na planta do mapa as peças em que se sobe, se escorrega e se empurra. Só contas: a colisão (map.js) e o desenho (cenario.js, soltos.js) partem da mesma lista.
//  E tablado de 1,2 m   e escada   R rampa   S chapa íngreme   _ laje de 20 cm   P porta de vaivém   b caixas, tambores e pneus soltos
const LADOS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const ALTO = { E: 1.2, C: 2.6 }, LAJE = 0.2, ESPELHO = 0.2; // ESPELHO: altura de cada degrau
export const PORTA = { larga: 0.97, alta: 2.2, grossa: 0.07, vao: 2, topo: 2.95 };

/** plan: linhas da planta; cel: metros por letra; w2, d2: metade do mapa */
export function lePlanta(plan, cel, w2, d2, semente = 5) {
  const em = (i, j) => plan[j]?.[i] ?? '#', pecas = [], portas = [], soltos = [], r = rng(semente), X = (i) => i * cel - w2, Z = (j) => j * cel - d2;
  // Escada, rampa e chapa: a ponta que encosta no alto manda na direção; a fila de letras iguais atrás dela é o comprimento
  plan.forEach((l, j) => [...l].forEach((ch, i) => {
    if (!'eRS'.includes(ch)) return; const achou = ['E', 'C'].flatMap((t) => LADOS.filter(([x, z]) => em(i + x, j + z) === t).map((d) => [t, d])).find(([, [x, z]]) => ch === 'S' || !'#Cc'.includes(em(i - x, j - z)));
    if (!achou) return; const [t, [dx, dz]] = achou; let n = 1; while (em(i - dx * n, j - dz * n) === ch && !LADOS.some(([x, z]) => em(i - dx * n + x, j - dz * n + z) === t)) n++;
    const a = i - dx * (n - 1), b = j - dz * (n - 1); pecas.push({ tipo: { e: 'escada', R: 'rampa', S: 'chapa' }[ch], x0: X(Math.min(a, i)), z0: Z(Math.min(b, j)), x1: X(Math.max(a, i) + 1), z1: Z(Math.max(b, j) + 1), alt: ALTO[t], dx, dz, n: Math.round(ALTO[t] / ESPELHO), ate: t });
  }));
  // Porta: a fila de P tapa a passagem inteira; o vão de 2 m fica no meio e o resto é parede
  const visto = new Set();
  plan.forEach((l, j) => [...l].forEach((ch, i) => {
    if (ch !== 'P' || visto.has(j * 999 + i)) return; const deX = em(i - 1, j) === '#' || em(i + 1, j) === 'P'; let n = 0; while (em(i + (deX ? n : 0), j + (deX ? 0 : n)) === 'P') { visto.add((j + (deX ? 0 : n)) * 999 + i + (deX ? n : 0)); n++; }
    portas.push({ x: X(i) + (deX ? (n * cel) / 2 : cel / 2), z: Z(j) + (deX ? cel / 2 : (n * cel) / 2), meia: (n * cel) / 2, deX });
  }));
  // Monte solto: um arranjo sorteado por letra, sempre o mesmo naquele mapa
  plan.forEach((l, j) => [...l].forEach((ch, i) => {
    if (ch !== 'b') return; const x = X(i) + cel / 2, z = Z(j) + cel / 2, q = Math.floor(r() * 4), g = () => (r() - 0.5) * 0.5, P = (tipo, a, y, c) => soltos.push({ tipo, x: x + a, y, z: z + c, giro: g() });
    if (q === 0) { P('caixa', -0.36, 0.3, 0.1); P('caixa', 0.34, 0.3, -0.05); P('caixa', 0, 0.9, 0.02); P('papelao', 0.1, 0.2, 0.72); }
    else if (q === 1) { P('tambor', -0.35, 0.44, -0.2); P('tambor', 0.36, 0.44, 0.1); P('papelao', -0.3, 0.2, 0.55); }
    else if (q === 2) { for (let k = 0; k < 4; k++) P('pneu', -0.35, 0.1 + k * 0.2, 0); P('caixa', 0.45, 0.3, 0.2); P('pneu', 0.4, 0.1, -0.6); }
    else { P('papelao', -0.3, 0.2, -0.2); P('papelao', 0.3, 0.2, -0.1); P('papelao', 0, 0.6, -0.15); P('caixa', 0, 0.3, 0.6); P('tambor', 0.7, 0.44, 0.6); }
  }));
  return { pecas, portas, soltos };
}

/** Põe no mundo de colisão as peças fixas. `feitos`: material de cada tipo neste mapa */
export function ergue(col, planta, feitos) {
  for (const p of planta.pecas) {
    if (p.tipo !== 'escada') { col.cunha(p.x0, p.z0, p.x1, p.z1, p.alt, p.dx, p.dz, p.tipo === 'chapa' ? 'chapa' : feitos.rampa); continue; }
    const L = p.dx ? p.x1 - p.x0 : p.z1 - p.z0, f = p.ate === 'C' ? 'metal' : feitos.escada; // cada degrau vai do chão até a própria altura
    for (let k = 0; k < p.n; k++) { const a = (L * k) / p.n, y = (p.alt * (k + 1)) / p.n; col.caixa(p.dx > 0 ? p.x0 + a : p.x0, 0, p.dz > 0 ? p.z0 + a : p.z0, p.dx < 0 ? p.x1 - a : p.x1, y, p.dz < 0 ? p.z1 - a : p.z1, false, f); }
  }
  for (const p of planta.portas) { // batente: verga em cima e parede dos lados quando a passagem é maior que o vão
    const B = (a, b, y0, y1, e = 0.12) => (p.deX ? col.caixa(p.x + a, y0, p.z - e, p.x + b, y1, p.z + e, false, 'metal') : col.caixa(p.x - e, y0, p.z + a, p.x + e, y1, p.z + b, false, 'metal')), v = PORTA.vao / 2;
    B(-p.meia, p.meia, PORTA.alta + 0.05, PORTA.topo); if (p.meia > v) { B(-p.meia, -v, 0, PORTA.alta + 0.05); B(v, p.meia, 0, PORTA.alta + 0.05); }
  }
}
