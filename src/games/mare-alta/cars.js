// ─────────────────────────────────────────────────────────────
//  GARAGEM: para criar um carro novo, copie um bloco e mude os números.
//  Medidas em metros. `body` é o contorno do carro visto de lado
//  (x = traseira → frente, y = altura). `cabin` é o contorno dos vidros.
// ─────────────────────────────────────────────────────────────
export const COLORS = ['#e8432e', '#f6b21b', '#12a5a0', '#2456c9', '#f4f1ea', '#22252b', '#ff7fa8'];

export const CARS = [
  {
    id: 'maresia', name: 'Maresia GT', note: 'Rápido no asfalto, sofre na areia',
    color: '#e8432e',
    stats: { top: 66, accel: 17, grip: 1.45, offroad: 0.55 },
    width: 1.86, wheelbase: 2.62, axleRear: -1.3, wheel: 0.34, wheelWidth: 0.27,
    body: [[-2.15, 0.36], [-2.2, 0.62], [-2.12, 0.92], [-1.3, 0.98], [0.75, 0.9], [1.75, 0.76], [2.16, 0.6], [2.2, 0.36]],
    cabin: [[-1.65, 0.94], [-0.75, 1.3], [0.05, 1.31], [1.0, 0.88]],
    spoiler: 'lip',
  },
  {
    id: 'siri', name: 'Siri', note: 'Bugue leve que voa na areia',
    color: '#f6b21b',
    stats: { top: 54, accel: 18, grip: 1.25, offroad: 0.95 },
    width: 1.56, wheelbase: 2.3, axleRear: -1.12, wheel: 0.42, wheelWidth: 0.34,
    body: [[-1.6, 0.5], [-1.62, 0.95], [-0.85, 1.0], [-0.72, 0.74], [0.42, 0.74], [0.6, 0.98], [1.45, 0.84], [1.66, 0.6], [1.6, 0.46]],
    cage: true,
  },
  {
    id: 'jangada', name: 'Jangada', note: 'Picape pesada, encara qualquer terreno',
    color: '#12a5a0',
    stats: { top: 58, accel: 15, grip: 1.3, offroad: 0.85 },
    width: 1.96, wheelbase: 3.05, axleRear: -1.5, wheel: 0.43, wheelWidth: 0.31,
    body: [[-2.5, 0.52], [-2.52, 1.12], [-0.72, 1.12], [1.0, 1.12], [2.2, 1.02], [2.42, 0.82], [2.42, 0.5]],
    cabin: [[-0.82, 1.1], [-0.68, 1.72], [0.35, 1.74], [1.12, 1.1]],
    bed: true,
  },
];
