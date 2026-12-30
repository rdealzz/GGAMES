import { Colisao } from './colisao.js';
import { G, firme, materia } from './materiais.js';

// Corpo em pé que anda: desliza pelas paredes, sobe degrau, acompanha rampa e escada, cai, escorrega no que é íngreme demais e empurra o que é leve.
// Vale para você, para os bots e para os zumbis. Quem chama cuida da vontade de andar (velocidade horizontal); aqui ela encontra o mundo.
export const DEGRAU = 0.42; // maior degrau que se sobe sem pular
const A = { t: 0, x: 0, y: 0, z: 0, s: null }, P = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], I = { x: 0, y: 0, z: 0 }, V = { x: 0, y: 0, z: 0 }, E = { x: 0, z: 0 }, FIXOS = [];
let passo = 0;

// Anda (vx, vy, vz) × dt batendo e escorregando em até quatro superfícies. Devolve em I onde parou, em V a velocidade que sobrou e em E o que se soma a ela por acompanhar
// o que está sendo empurrado: isso vale para o passo seguinte, porque neste a caixa ou a porta ainda não saiu do lugar
function desliza(C, L, f, r, h, dt, empurra) {
  let resta = dt, n = 0; E.x = E.z = 0; const ox = V.x, oy = V.y, oz = V.z;
  for (let k = 0; k < 5 && resta > 1e-6; k++) {
    C.varre(L, I.x, I.y, I.z, V.x * resta, V.y * resta, V.z * resta, r, h, A);
    I.x += V.x * resta * A.t; I.y += V.y * resta * A.t; I.z += V.z * resta * A.t; if (A.t >= 1) return;
    resta *= 1 - A.t; let nx = A.x, ny = A.y, nz = A.z, de = 0; const s = A.s, b = s.corpo;
    if (ny < 0.999 && ny > 0 && f.ground && ny < firme(s.feito)) { const l = Math.hypot(nx, nz); nx /= l; nz /= l; ny = 0; } // de pé no chão, ladeira íngreme é parede
    if (b && ny < 0.7) {
      if (empurra && b.levou !== passo) { b.levou = passo; empurraCorpo(b, f, nx, ny, nz, h, dt); }
      de = Math.min(0, b.vx(I.x, I.y + 0.5, I.z) * nx + b.vz(I.x, I.y + 0.5, I.z) * nz); E.x = nx * de; E.z = nz * de;
    }
    if (n >= 5) { V.x = V.y = V.z = 0; return; } P[n * 3] = nx; P[n * 3 + 1] = ny; P[n * 3 + 2] = nz; n++;
    // Tira a parte da velocidade que entra na superfície; se cair noutra já tocada, segue pela quina entre as duas
    const corta = (x, y, z) => { const d = V.x * x + V.y * y + V.z * z; if (d < 0) { V.x -= x * d; V.y -= y * d; V.z -= z * d; } }; corta(nx, ny, nz);
    for (let i = 0; i < n - 1; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (V.x * x + V.y * y + V.z * z >= -1e-6 || nx * x + ny * y + nz * z > 0.9999) continue;
      let cx = ny * z - nz * y, cy = nz * x - nx * z, cz = nx * y - ny * x; const l = Math.hypot(cx, cy, cz); if (l < 1e-4) { V.x = V.z = 0; V.y = Math.min(0, V.y); break; } cx /= l; cy /= l; cz /= l; const d = V.x * cx + V.y * cy + V.z * cz; V.x = cx * d; V.y = cy * d; V.z = cz * d;
      for (let j = 0; j < n; j++) if (V.x * P[j * 3] + V.y * P[j * 3 + 1] + V.z * P[j * 3 + 2] < -1e-4) { V.x = V.y = V.z = 0; return; }
      break;
    }
    if (V.x * ox + V.y * oy + V.z * oz <= 0 && !b) { V.x = V.z = 0; if (V.y > 0) V.y = 0; return; } // canto fechado: parar é melhor do que tremer
  }
}
// Soma E a V. Empurrar nunca deixa ninguém mais rápido do que vinha: sem este teto, o embalo da caixa se somava passo a passo
function acompanha(vinha) { if (!E.x && !E.z) return; vinha = Math.max(vinha, Math.hypot(V.x, V.z)); V.x += E.x; V.z += E.z; const l = Math.hypot(V.x, V.z); if (l > vinha) { V.x *= vinha / l; V.z *= vinha / l; } }
// O choque divide o embalo pelas duas massas, e a força das pernas tem limite: caixa de papelão voa, tambor cheio mal anda
function empurraCorpo(b, f, nx, ny, nz, h, dt) {
  const px = I.x - nx * 0.3, pz = I.z - nz * 0.3, py = Math.min(I.y + h * 0.62, Math.max(I.y + 0.08, b.min.y + (b.max.y - b.min.y) * (b.porta ? 0.5 : 0.3))), u = -(V.x * nx + V.z * nz) + b.vx(px, py, pz) * nx + b.vz(px, py, pz) * nz; if (u <= 0) return;
  const m = 1 / (1 / f.massa + b.inerte(px, py, pz, nx, 0, nz)), J = Math.min(u * m, f.forca * dt + Math.min(b.massa, 30) * u * 0.12); b.impulso(-nx * J, 0, -nz * J, px, py, pz);
}

/** Um passo de quem anda. f: pos, vel, ground, height, massa, forca. Deixa em f o chão pisado (chaoN, chaoS), a queda (caiu) e a sobra visual do degrau (deg) */
export function anda(C, f, dt, r) {
  const p = f.pos, v = f.vel, h = f.height, antes = f.ground; passo++; f.caiu = 0; f.escorrega = false; f.deg *= Math.exp(-13 * dt); if (Math.abs(f.deg) < 1e-4) f.deg = 0;
  const vai = Math.hypot(v.x, v.z) * dt + 0.1, L = C.perto(p.x - r - vai, p.y - DEGRAU - 0.1 + Math.min(0, v.y * dt), p.z - r - vai, p.x + r + vai, p.y + h + DEGRAU + Math.max(0, v.y * dt), p.z + r + vai);
  // Algo se fechou em cima (porta, parede): sai pelo lado mais curto
  for (let k = 0; k < 3 && C.dentro(L, p.x, p.y, p.z, r, h, A, parado); k++) { const d = Math.min(A.t + 1e-3, 0.25); p.x += A.x * d; p.y += A.y * d; p.z += A.z * d; }
  if (antes && v.y <= 0.5) {
    // No chão, a velocidade corre pela superfície: na subida o passo horizontal encurta, na descida não descola
    const N = f.chaoN, sp = Math.hypot(v.x, v.z); v.y = 0; let ax = v.x, ay = 0, az = v.z;
    if (N.y < 0.999 && sp > 1e-4) { ay = -(N.x * v.x + N.z * v.z) / N.y; const k = sp / Math.hypot(v.x, ay, v.z); ax *= k; ay *= k; az *= k; }
    const y0 = p.y; I.x = p.x; I.y = p.y; I.z = p.z; V.x = ax; V.y = ay; V.z = az; const tenta = sp > 1e-4; if (tenta) { desliza(C, L, f, r, h, dt, true); acompanha(Math.hypot(ax, az)); }
    const dx = I.x, dy = I.y, dz = I.z, wx = V.x, wz = V.z, andou = (dx - p.x) ** 2 + (dz - p.z) ** 2, quer = sp * dt; let subiu = false;
    if (tenta && andou < (quer * 0.98) ** 2 * (N.y * N.y)) { // bateu em algo: e se for um degrau?
      C.varre(L, p.x, p.y, p.z, 0, DEGRAU, 0, r, h, A); const alto = DEGRAU * A.t; I.x = p.x; I.y = p.y + alto; I.z = p.z; V.x = v.x; V.y = 0; V.z = v.z; desliza(C, L, f, r, h, dt, false);
      C.varre(L, I.x, I.y, I.z, 0, -alto - 0.02, 0, r, h, A); const s = A.s, y = I.y - (alto + 0.02) * A.t;
      if (s && (!s.corpo || s.corpo.massa > 40) && Colisao.pisavel(s, A.y) && (I.x - p.x) ** 2 + (I.z - p.z) ** 2 > andou + 1e-9 && y > p.y - 1e-3) { subiu = true; p.x = I.x; p.y = y; p.z = I.z; v.x = V.x; v.z = V.z; if (y - y0 > 0.03) { const perde = 1 - Math.min(0.12, (y - y0) * 0.35); v.x *= perde; v.z *= perde; } }
    }
    if (!subiu) { p.x = dx; p.y = dy; p.z = dz; if (tenta) { const k = N.y < 0.999 && Math.hypot(ax, az) > 1e-5 ? sp / Math.hypot(ax, az) : 1; v.x = wx * k; v.z = wz * k; } }
    // Cola no chão: descer escada e rampa é andar, não cair aos pulinhos
    C.varre(L, p.x, p.y, p.z, 0, -DEGRAU - 0.02, 0, r, h, A);
    if (A.s?.corpo && !Colisao.pisavel(A.s, A.y)) { FIXOS.length = 0; for (const s of L) if (!s.corpo) FIXOS.push(s); C.varre(FIXOS, p.x, p.y, p.z, 0, -DEGRAU - 0.02, 0, r, h, A); } // o lado de uma caixa encostada não é falta de chão
    if (A.s && Colisao.pisavel(A.s, A.y)) { p.y -= (DEGRAU + 0.02) * A.t; pisa(f, A); const s = p.y - y0, liso = (v.x * N.x + v.z * N.z) / -N.y * dt; if (Math.abs(s - liso) > 0.03) f.deg = Math.max(-DEGRAU, Math.min(DEGRAU, f.deg + s - liso)); v.y = 0; } else { f.ground = false; f.chaoS = null; }
  } else {
    // No ar: metade da gravidade antes e metade depois, para a altura do pulo não depender do passo
    v.y -= G * dt * 0.5; const vy = v.y; I.x = p.x; I.y = p.y; I.z = p.z; V.x = v.x; V.y = v.y; V.z = v.z; f.ground = false; const vinha = Math.hypot(v.x, v.z); desliza(C, L, f, r, h, dt, true); acompanha(vinha); p.x = I.x; p.y = I.y; p.z = I.z; v.x = V.x; v.y = V.y; v.z = V.z;
    C.varre(L, p.x, p.y, p.z, 0, -0.03, 0, r, h, A); const s = A.s; f.chaoS = null;
    if (s && v.y < 0.6) {
      if (Colisao.pisavel(s, A.y)) { p.y -= 0.03 * A.t; pisa(f, A); f.ground = true; f.caiu = Math.max(0, -vy + G * dt * 0.5); v.y = 0; } else { // íngreme: escorrega, e o material diz quanto segura
        const l = Math.hypot(v.x, v.y, v.z), k = l > 1e-3 ? Math.max(0, l - materia(s.feito).atrito * 0.7 * G * A.y * dt) / l : 0; v.x *= k; v.y = v.y * k - G * dt * 0.5; v.z *= k; f.escorrega = true; pisa(f, A);
      }
    } else v.y -= G * dt * 0.5;
  }
  if (p.y < -3 && !f.solto) { p.y = 0; v.y = 0; }
}
const parado = (s) => !s.corpo;
function pisa(f, a) { f.chaoN.x = a.x; f.chaoN.y = a.y; f.chaoN.z = a.z; f.chaoS = a.s; }

/** Empurrão de lado (dx, dz), em metros, sem mexer na velocidade: para e escorrega nas paredes */
export function desloca(C, f, dx, dz, r) {
  const p = f.pos, h = f.height, L = C.perto(p.x - r - Math.abs(dx), p.y, p.z - r - Math.abs(dz), p.x + r + Math.abs(dx), p.y + h, p.z + r + Math.abs(dz));
  for (let k = 0; k < 2; k++) { C.varre(L, p.x, p.y + 0.02, p.z, dx, 0, dz, r, h - 0.03, A); p.x += dx * A.t; p.z += dz * A.t; if (A.t >= 1) return; dx *= 1 - A.t; dz *= 1 - A.t; const d = dx * A.x + dz * A.z; dx -= A.x * d; dz -= A.z * d; }
}
