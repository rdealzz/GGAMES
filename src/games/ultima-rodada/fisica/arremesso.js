import { TMP } from './colisao.js';
import { G, materia } from './materiais.js';

// Granada: bola que quica, rola e desce ladeira. O que sobra da batida e quanto ela gira saem do material em que bate.
export const RAIO_GRANADA = 0.045;
const MASSA = 0.42;
/** Um passo. n: { pos, vel, giro (rad/s), q, apos, aq }. `bate(n, força, sólido)` avisa cada quique */
export function voa(C, n, dt, bate) {
  const { pos: p, vel: v, giro: w } = n, r = RAIO_GRANADA; n.apos.copy(p); n.aq.copy(n.q); let resta = dt; v.y -= G * dt * 0.5; n.chao = false;
  const f = Math.hypot(v.x, v.y, v.z) * dt + r + 0.05, L = C.perto(p.x - f, p.y - f, p.z - f, p.x + f, p.y + f, p.z + f);
  if (C.dentro(L, p.x, p.y - r, p.z, r, r * 2, TMP)) { p.x += TMP.x * TMP.t; p.y += TMP.y * TMP.t; p.z += TMP.z * TMP.t; }
  for (let k = 0; k < 4 && resta > 1e-6; k++) {
    C.varre(L, p.x, p.y - r, p.z, v.x * resta, v.y * resta, v.z * resta, r, r * 2, TMP); const { t, x, y, z, s } = TMP; p.x += v.x * resta * t; p.y += v.y * resta * t; p.z += v.z * resta * t; if (t >= 1) break; resta *= 1 - t;
    const m = materia(s.feito), b = s.corpo, vn = v.x * x + v.y * y + v.z * z - (b ? b.vx(p.x, p.y, p.z) * x + b.vy(p.x, p.y, p.z) * y + b.vz(p.x, p.y, p.z) * z : 0); if (vn >= 0) continue;
    const e = vn < -0.55 ? m.quique : 0, cede = b ? MASSA * b.inerte(p.x, p.y, p.z, x, y, z) : 0, J = (-(1 + e) * vn) / (1 + cede); v.x += x * J; v.y += y * J; v.z += z * J; if (b) b.impulso(-x * J * MASSA, -y * J * MASSA, -z * J * MASSA, p.x, p.y, p.z);
    // De raspão, o atrito troca deslize por giro: uma bola perde no máximo dois sétimos do que vinha de lado
    const q = v.x * x + v.y * y + v.z * z, tx = v.x - x * q, ty = v.y - y * q, tz = v.z - z * q, l = Math.hypot(tx, ty, tz); if (l > 1e-4 && e) { const c = Math.min(m.atrito * J, l * 0.29) / l; v.x -= tx * c; v.y -= ty * c; v.z -= tz * c; }
    const g = e ? 0.6 : 1; w.x += ((y * tz - z * ty) / r - w.x) * g; w.y += ((z * tx - x * tz) / r - w.y) * g; w.z += ((x * ty - y * tx) / r - w.z) * g;
    if (e) bate?.(n, -vn, s); else if (y > 0.3) { n.chao = true; const c = l > 1e-5 ? Math.max(0, 1 - (m.rola * G * y * dt + l * 0.35 * dt) / l) : 0; v.x -= tx * (1 - c); v.y -= ty * (1 - c); v.z -= tz * (1 - c); }
  }
  v.y -= G * dt * 0.5; const a = Math.hypot(w.x, w.y, w.z); if (a > 1e-3) { const h = Math.min(a, 60) * dt * 0.5, s = Math.sin(h) / a, qx = w.x * s, qy = w.y * s, qz = w.z * s, c = Math.cos(h), q = n.q, { x, y, z, w: o } = q; q.set(c * x + qx * o + qy * z - qz * y, c * y + qy * o + qz * x - qx * z, c * z + qz * o + qx * y - qy * x, c * o - qx * x - qy * y - qz * z).normalize(); }
}
