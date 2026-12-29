// Esqueleto da mão direita, em metros: pulso na origem, dedos para -Z, palma para -Y, polegar para -X.
// Usado pela escultura (tools/mao.mjs) e pelo jogo (maos.js). A mão esquerda é o espelho.
export const OSSOS = ['braco', 'palma', 'ind1', 'ind2', 'ind3', 'med1', 'med2', 'med3', 'ane1', 'ane2', 'ane3', 'min1', 'min2', 'min3', 'pol1', 'pol2', 'pol3'];
const G = Math.PI / 180;
// Dobra em que a malha foi esculpida: meio fechada, para não amassar nem aberta nem em punho
export const DOBRA = [20 * G, 28 * G, 18 * G];
// [base do dedo, abertura lateral, comprimentos das três partes, raio com luva]
const D = [[[-0.0275, 0.003, -0.0915], 6 * G, [0.0455, 0.0275, 0.0215], 0.0099], [[-0.0055, 0.006, -0.0955], 0.5 * G, [0.05, 0.0315, 0.0225], 0.0102], [[0.0165, 0.0035, -0.0895], -5 * G, [0.0465, 0.0295, 0.0225], 0.0097], [[0.0355, -0.003, -0.0795], -12 * G, [0.0365, 0.0215, 0.02], 0.0087]];
export const RAIOS = [...D.map((d) => d[3]), 0.0118];
/** Cadeia de pontos de cada dedo na pose de escultura, e o eixo em que ele dobra (ângulo positivo fecha) */
export const DEDOS = D.map(([b, ab, l]) => {
  const c = Math.cos(ab), s = Math.sin(ab), pts = [b]; let a = 0;
  l.forEach((m, i) => { a += DOBRA[i]; const p = pts[i], h = Math.cos(a) * m; pts.push([p[0] - s * h, p[1] - Math.sin(a) * m, p[2] - c * h]); });
  return { pts, eixo: [-c, 0, s] };
});
export const POLEGAR = { pts: [[-0.0195, -0.0105, -0.021], [-0.0445, -0.021, -0.0545], [-0.0585, -0.0265, -0.0855], [-0.0655, -0.031, -0.1115]], eixo: null };
{ // o polegar dobra para dentro da palma
  const [, a, , b] = POLEGAR.pts, d = b.map((v, i) => v - a[i]), L = Math.hypot(...d); d.forEach((v, i) => { d[i] = v / L; }); const q = [0.72, -0.62, -0.1], k = q[0] * d[0] + q[1] * d[1] + q[2] * d[2], n = q.map((v, i) => v - d[i] * k), l = Math.hypot(...n); n.forEach((v, i) => { n[i] = v / l; });
  POLEGAR.eixo = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]];
}
export const CADEIAS = [...DEDOS, POLEGAR];
export const COTOVELO = [0, 0, 0.275];
