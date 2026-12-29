import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../../shared/util.js';
import { FORMAS } from './formas.js';
import { MEDIDAS } from './motos.js';

const G = 21; // gravidade um pouco mais forte que a real: pulos ficam mais gostosos
const SURFACES = {
  road: { grip: 1, drag: 0, top: 1 },
  sand: { grip: 0.62, drag: 1.7, top: 0.74 },
  grass: { grip: 0.7, drag: 1.7, top: 0.78 },
};
// Quanto o pneu segura, em m/s²: `lado` vale para grip 1 e `freio` para freio 1. Os rivais fazem as contas deles com os mesmos números
export const PNEU = { lado: 11, freio: 15.5 };
// Fôlego do motor: todo na saída, cada vez menos perto da máxima
const folego = (r) => Math.max(0, 1 - r * r * r) / (1 + 1.5 * r);
// Câmbio de seis marchas: até que parte da velocidade máxima vai cada uma
const MARCHAS = [0, 0.16, 0.3, 0.45, 0.61, 0.78, 1], ENTRA = [0, 0, 0.12, 0.24, 0.38, 0.53, 0.69];
/** Marcha e giro do motor (0 a 1) numa velocidade */
export function cambio(v, top) { const r = v / top; let g = 1; while (g < 6 && r > MARCHAS[g]) g++; return { g, giro: g === 1 ? 0.12 + (r / MARCHAS[1]) * 0.85 : 0.35 + ((r - ENTRA[g]) / (MARCHAS[g] - ENTRA[g])) * 0.6 }; }
const up = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), mat = new THREE.Matrix4(), quat = new THREE.Quaternion();

// Meia largura e meio comprimento de um carro, em metros, do para-choque da frente ao de trás
export const MEIO = { w: 1.02, l: 2.36 };
const EIXO = [0, 0, 0, 0, 0, 0, 0, 0];
/** Dois retângulos girados se tocam? `a` e `b` têm x, z, s, c (seno e cosseno do rumo), w, l. (vx, vz) = velocidade de a em relação a b.
 *  Devolve null ou { nx, nz: para onde empurrar a; f: quanto; px, pz: ponto da batida } */
export function encosta(a, b, vx = 0, vz = 0) {
  const dx = a.x - b.x, dz = a.z - b.z, R = Math.hypot(a.w, a.l) + Math.hypot(b.w, b.l); if (dx * dx + dz * dz > R * R) return null;
  EIXO[0] = a.s; EIXO[1] = a.c; EIXO[2] = a.c; EIXO[3] = -a.s; EIXO[4] = b.s; EIXO[5] = b.c; EIXO[6] = b.c; EIXO[7] = -b.s;
  let f = 1e9, nx = 0, nz = 0, tempo = 0.09, ft = 0, tx = 0, tz = 0;
  for (let i = 0; i < 8; i += 2) {
    let x = EIXO[i], z = EIXO[i + 1]; const d = dx * x + dz * z, ra = a.l * Math.abs(a.s * x + a.c * z) + a.w * Math.abs(a.c * x - a.s * z), rb = b.l * Math.abs(b.s * x + b.c * z) + b.w * Math.abs(b.c * x - b.s * z), e = ra + rb - Math.abs(d);
    if (e <= 0) return null; if (d < 0) { x = -x; z = -z; }
    if (e < f - 1e-4) { f = e; nx = x; nz = z; }
    const v = -(vx * x + vz * z); if (v > 1.5 && e / v < tempo - 1e-5) { tempo = e / v; ft = e; tx = x; tz = z; } // em batida rápida, vale o lado que encostou por último
  }
  if (ft) { f = ft; nx = tx; nz = tz; }
  let px = 0, pz = 0, n = 0;
  for (const [p, q] of [[a, b], [b, a]]) for (let i = 0; i < 4; i++) {
    const w = i & 1 ? p.w : -p.w, l = i & 2 ? p.l : -p.l, x = p.x + p.s * l + p.c * w, z = p.z + p.c * l - p.s * w, ex = x - q.x, ez = z - q.z;
    if (Math.abs(ex * q.s + ez * q.c) <= q.l + 0.02 && Math.abs(ex * q.c - ez * q.s) <= q.w + 0.02) { px += x; pz += z; n++; }
  }
  return { nx, nz, f, px: n ? px / n : (a.x + b.x) / 2, pz: n ? pz / n : (a.z + b.z) / 2 };
}
const K2 = 2.3; // raio de giro ao quadrado: quanto o carro resiste a rodar
const CA = { x: 0, z: 0, s: 0, c: 0, w: MEIO.w, l: MEIO.l }, CB = { ...CA }, CO = { ...CA };
const ocupa = (b, o) => { o.w = b.meiaW; o.l = b.meiaL; o.x = b.pos.x; o.z = b.pos.z; o.s = Math.sin(b.heading); o.c = Math.cos(b.heading); return o; };
// Troca de impulso no ponto da batida: empurra e também faz rodar. pa e pb: 1 = solto, 0 = não sai do lugar
function choque(a, b, t, pa, pb) {
  pa *= a.solto; if (b) pb *= b.solto; // moto voa mais longe, picape quase não se mexe
  const { nx, nz, f } = t, soma = pa + pb; if (!soma) return;
  a.pos.x += (nx * f * pa) / soma; a.pos.z += (nz * f * pa) / soma; if (b) { b.pos.x -= (nx * f * pb) / soma; b.pos.z -= (nz * f * pb) / soma; }
  const ax = t.px - a.pos.x, az = t.pz - a.pos.z, bx = b ? t.px - b.pos.x : 0, bz = b ? t.pz - b.pos.z : 0, ga = a.tranco, gb = b ? b.tranco : 0;
  const rx = a.vel.x + ga * az - (b ? b.vel.x + gb * bz : 0), rz = a.vel.z - ga * ax - (b ? b.vel.z - gb * bx : 0), vn = rx * nx + rz * nz; if (vn >= 0) return;
  const ma = az * nx - ax * nz, mb = bz * nx - bx * nz, j = (-1.18 * vn) / (soma + (pa * ma * ma + pb * mb * mb) / K2), tx = -nz, tz = nx, at = clamp(-(rx * tx + rz * tz) * 0.4 / soma, -0.22 * j, 0.22 * j), jx = nx * j + tx * at, jz = nz * j + tz * at;
  a.vel.x += jx * pa; a.vel.z += jz * pa; a.tranco = clamp(ga + ((az * jx - ax * jz) / K2) * pa * 0.55, -2.6, 2.6);
  if (b) { b.vel.x -= jx * pb; b.vel.z -= jz * pb; b.tranco = clamp(gb - ((bz * jx - bx * jz) / K2) * pb * 0.55, -2.6, 2.6); }
  const hit = Math.min(1, -vn / 13); a.impact = Math.max(a.impact, hit); if (b) b.impact = Math.max(b.impact, hit);
}

export class CarBody {
  constructor(spec, model, world) {
    Object.assign(this, { spec, model, world });
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.heading = 0;
    this.steer = 0;
    this.speed = this.slip = this.spin = this.roll = this.pitch = 0;
    this.onGround = true;
    this.normal = new THREE.Vector3(0, 1, 0);
    this.stats = { freio: 1, drift: 0, ...spec.stats };
    this.base = (spec.moto ? MEDIDAS : FORMAS)[spec.id].wb;
    this.raio = 0.98; this.vira = 0.56; this.reage = 14; this.meiaW = MEIO.w; this.meiaL = MEIO.l; this.solto = 1; // tamanho, agilidade e o quanto uma batida o empurra
    if (spec.picape) Object.assign(this, { raio: 1.07, vira: 0.54, reage: 11, meiaW: 1.09, meiaL: this.base / 2 + 1.14, solto: 0.72 }); // mais pesada: responde mais devagar
    this.batente = this.vira; // ângulo das rodas com o volante todo virado, na velocidade de agora
    this.heave = this.heaveV = 0; // molas da suspensão
    this.boost = 1; // ajuste dos rivais
    this.impact = this.tranco = 0; // tranco: giro que sobrou de uma batida
  }
  place(x, z, heading) {
    this.pos.set(x, this.world.ground(x, z), z);
    this.vel.set(0, 0, 0);
    this.heading = heading;
    this.steer = this.speed = this.slip = this.tranco = this.yawRate = this.volante = this.gas = this.freada = 0;
    this.guia = this.world.guia(x, z); this.ar = 0;
    this.normal.set(0, 1, 0);
    this.updateModel(1);
  }

  step(dt, ctl) {
    const { stats } = this, w = this.world, p = this.pos, v = this.vel;
    const sf = (this.surface = w.surface(p.x, p.z)), S = SURFACES[sf];
    const off = stats.offroad;
    const grip = sf === 'road' ? 1 : S.grip + (1 - S.grip) * off * 0.6;
    const top = stats.top * this.boost * (sf === 'road' ? 1 : S.top + (1 - S.top) * off * 0.7);
    const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    let vf = v.x * sin + v.z * cos, vl = v.x * cos - v.z * sin;
    const abs = Math.abs(vf);

    // Pedais: o pé leva um instante para afundar, então um toque na tecla é meio acelerador
    this.gas = ctl.throttle > this.gas ? Math.min(ctl.throttle, this.gas + 4.5 * dt) : Math.max(ctl.throttle, this.gas - 10 * dt);
    this.freada = ctl.brake > this.freada ? Math.min(ctl.brake, this.freada + 7 * dt) : Math.max(ctl.brake, this.freada - 12 * dt);
    const gas = this.gas, freada = this.freada;
    // Volante: -1 a 1, mais calmo em alta velocidade; soltar ou virar para o outro lado responde logo
    this.braking = ctl.brake > 0 && vf > 0.5;
    this.volante = damp(this.volante, ctl.steer, !ctl.steer || ctl.steer * this.volante < 0 ? 10 : 8 - 3 * clamp(abs / 45, 0, 1), dt);
    this.steer = this.volante * (this.vira / (1 + abs * 0.028)); // o que se vê nas rodas

    if (this.onGround) {
      if (gas > 0) vf += gas * stats.accel * this.boost * grip * folego(Math.max(vf, 0) / top) * dt * (vf < 0 ? 1.8 : 1);
      if (freada > 0) {
        if (vf > 0.6) vf = Math.max(0, vf - freada * PNEU.freio * stats.freio * grip * dt);
        else if (ctl.brake > 0) vf = Math.max(-9, vf - freada * 6 * dt);
      }
      if (ctl.hand) vf -= Math.sign(vf) * Math.min(abs, 7 * dt);
      // Chão solto segura; sem acelerar, o motor e o ar também
      const roll = (0.3 + S.drag * (1 - off * 0.7) + (1 - gas) * (ctl.brake ? 0.4 : 1.7 + vf * vf * 0.0011)) * dt;
      vf -= Math.sign(vf) * Math.min(Math.abs(vf), roll);
      if (vf > top) vf = damp(vf, top, 0.8, dt);
      // Ladeira puxa o carro
      vf += (this.normal.x * sin + this.normal.z * cos) * G * 0.45 * dt;
      if (!ctl.throttle && !ctl.brake && Math.abs(vf) < 0.9) vf = 0; // parado, fica parado mesmo na ladeira

      // O volante todo virado pede só um pouco mais do que o pneu aguenta: dá para dosar a curva em qualquer velocidade
      const segura = stats.grip * grip * PNEU.lado, maxYaw = (segura * (1 - 0.25 * (vf > 3 ? freada : 0))) / Math.max(abs, 4); // freando forte, sobra menos pneu para a curva
      this.batente = Math.min(this.vira / (1 + abs * 0.028), Math.atan((this.base * segura * 1.12) / Math.max(vf * vf, 1)));
      let yaw = clamp((vf / this.base) * Math.tan(this.volante * this.batente), -maxYaw, maxYaw);
      vf -= Math.sign(vf) * Math.min(Math.abs(vf), Math.abs(yaw * vf) * 0.07 * dt); // curva come velocidade
      if (ctl.hand && abs > 6) yaw *= 1.55;
      yaw = this.yawRate = damp(this.yawRate || 0, yaw, this.reage, dt); // massa: o carro não muda de rumo num estalo
      this.heading = wrapAngle(this.heading + yaw * dt);
      // A velocidade continua no rumo antigo: a diferença vira derrapagem
      const s2 = Math.sin(this.heading), c2 = Math.cos(this.heading);
      const vx = sin * vf + cos * vl, vz = cos * vf - sin * vl;
      vf = vx * s2 + vz * c2;
      vl = vx * c2 - vz * s2;
      const hold = (ctl.hand ? 1.5 : 6.5 * stats.grip * (1 - 0.35 * stats.drift)) * grip * (Math.abs(vl) > 6 ? 0.55 : 1);
      const kept = vl * Math.exp(-hold * dt);
      vf += Math.sign(vf) * Math.abs(vl - kept) * 0.16; // sair do drift devolve velocidade
      vl = kept;
      v.x = s2 * vf + c2 * vl;
      v.z = c2 * vf - s2 * vl;
    }
    this.accel = damp(this.accel || 0, (vf - this.speed) / dt, 6, dt);
    this.speed = vf;
    this.slip = vl;

    if (this.tranco) { this.heading = wrapAngle(this.heading + this.tranco * dt); this.tranco *= Math.exp(-4.5 * dt); if (Math.abs(this.tranco) < 0.01) this.tranco = 0; }

    const ox = p.x, oz = p.z;
    p.x += v.x * dt;
    p.z += v.z * dt;
    this.impact *= Math.exp(-6 * dt);
    this.bater(w);
    const lim = w.limite; // borda do mapa
    if (Math.abs(p.x) > lim) { p.x = clamp(p.x, -lim, lim); v.x *= -0.2; } if (p.z < -lim) { p.z = -lim; v.z *= -0.2; }

    // Chão liso (sem o degrau da calçada) decide subida e salto. A calçada só mexe na suspensão
    const gu = w.guia(p.x, p.z); let gl = w.liso(p.x, p.z);
    if (gl + gu - p.y > 0.7) { // parede
      p.x = ox; p.z = oz; v.x *= -0.3; v.z *= -0.3;
      this.impact = Math.max(this.impact, Math.min(1, abs / 14));
      gl = w.liso(ox, oz);
    }
    const gy = gl + gu, hv = Math.hypot(v.x, v.z);
    if (this.onGround) {
      const k = hv > 0.5 ? 1.6 / hv : 0, sobe = k ? ((gl - w.liso(p.x - v.x * k, p.z - v.z * k)) / 1.6) * hv : 0, frente = k ? ((w.liso(p.x + v.x * k, p.z + v.z * k) - gl) / 1.6) * hv : 0;
      v.y = clamp(sobe, -14, 14);
      if (hv > 8 && sobe - frente > 3.4 && frente < 0.5) { this.onGround = false; this.ar = 0; p.y += v.y * dt; } else p.y = gy; // só decola numa quina de verdade
      if (Math.abs(gu - this.guiaAnt) > 0.02 && hv > 3) { this.heaveV += Math.sign(gu - this.guiaAnt) * 0.16; this.batida = 0.5; }
    } else {
      this.ar += dt; v.y -= G * dt; p.y += v.y * dt;
      if (p.y <= gy) { this.heaveV += v.y * 0.09; if (v.y < -5) { this.landed = -v.y; this.pitch += 0.05; } v.y = 0; p.y = gy; this.onGround = true; }
    }
    this.guiaAnt = gu;
    if (p.y < -0.25) { // água freia
      const k = Math.exp(-2.6 * dt);
      v.x *= k; v.z *= k;
    }
  }

  // O carro é um par de círculos (frente e traseira) contra postes redondos e paredes retas
  bater(w) {
    for (const o of w.soltos) if (Math.abs(o.x - this.pos.x) < 6 && Math.abs(o.z - this.pos.z) < 6) { CO.x = o.x; CO.z = o.z; CO.s = o.s; CO.c = o.c; CO.w = o.hw; CO.l = o.hd; const t = encosta(ocupa(this, CA), CO, this.vel.x, this.vel.z); if (t) choque(this, null, t, 1, 0); } // carro parado
    const L = this.base * 0.47, R = this.raio;
    for (const e of [L, -L]) {
      const sin = Math.sin(this.heading), cos = Math.cos(this.heading), ex = sin * e, ez = cos * e;
      for (const o of w.near(this.pos.x + ex, this.pos.z + ez)) {
        if (o.carro) continue;
        const cx = this.pos.x + ex, cz = this.pos.z + ez; let nx, nz, f;
        if (o.r !== undefined) { const dx = cx - o.x, dz = cz - o.z, d = Math.hypot(dx, dz); f = o.r + R - d; if (f <= 0 || d < 1e-4) continue; nx = dx / d; nz = dz / d; }
        else {
          const dx = cx - o.x, dz = cz - o.z, a = dx * o.c - dz * o.s, b = dx * o.s + dz * o.c, qa = clamp(a, -o.hw, o.hw), qb = clamp(b, -o.hd, o.hd); let la = a - qa, lb = b - qb; const d = Math.hypot(la, lb);
          if (d >= R) continue;
          if (d > 1e-4) { la /= d; lb /= d; f = R - d; } else { const pa = o.hw - Math.abs(a), pb = o.hd - Math.abs(b); if (pa < pb) { la = Math.sign(a) || 1; lb = 0; f = pa + R; } else { la = 0; lb = Math.sign(b) || 1; f = pb + R; } }
          nx = la * o.c + lb * o.s; nz = -la * o.s + lb * o.c;
        }
        this.pos.x += nx * f; this.pos.z += nz * f;
        const vn = this.vel.x * nx + this.vel.z * nz;
        if (vn < 0) {
          this.vel.x -= nx * vn * 1.3; this.vel.z -= nz * vn * 1.3;
          this.heading = wrapAngle(this.heading + clamp((ez * nx - ex * nz) * -vn * 0.012, -0.05, 0.05)); // raspar no muro alinha o carro
          this.impact = Math.max(this.impact, Math.min(1, -vn / 14));
        }
      }
    }
  }

  /** Batida entre dois carros, pela forma inteira de cada um. pa, pb: 0 deixa aquele carro no lugar. Diz se encostou */
  static collide(a, b, pa = 1, pb = 1) {
    if (Math.abs(a.pos.y - b.pos.y) > 1.4) return false;
    const t = encosta(ocupa(a, CA), ocupa(b, CB), a.vel.x - b.vel.x, a.vel.z - b.vel.z); if (!t) return false;
    choque(a, b, t, pa, pb); return true;
  }

  updateModel(dt) {
    const w = this.world, p = this.pos, sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    if (this.onGround) {
      const L = 1.35, W = 0.85;
      const f = w.liso(p.x + sin * L, p.z + cos * L), b = w.liso(p.x - sin * L, p.z - cos * L);
      const r = w.liso(p.x + cos * W, p.z - sin * W), l = w.liso(p.x - cos * W, p.z + sin * W);
      fwd.set(sin * 2 * L, clamp(f - b, -1.6, 1.6), cos * 2 * L);
      right.set(cos * 2 * W, clamp(r - l, -1, 1), -sin * 2 * W);
      up.crossVectors(fwd, right).normalize();
      this.normal.lerp(up, 1 - Math.exp(-14 * dt)).normalize();
    }
    up.copy(this.normal);
    fwd.set(sin, 0, cos).addScaledVector(up, -up.dot(fwd.set(sin, 0, cos))).normalize();
    right.crossVectors(up, fwd);
    mat.makeBasis(right, up, fwd);
    const g = this.model.group;
    g.quaternion.copy(quat.setFromRotationMatrix(mat));
    g.position.copy(p);
    // A carroceria sobe a calçada com atraso; cada roda sobe na hora dela
    const gu = this.onGround ? w.guia(p.x, p.z) : 0; this.guia = damp(this.guia || 0, gu, 10, dt);
    g.position.y += 0.075 - gu + this.guia;
    this.model.blob.visible = this.onGround;
    // Inclinação da carroceria: visual, dá sensação de peso
    this.roll = damp(this.roll, clamp((this.yawRate || 0) * this.speed * 0.006, -0.09, 0.09), 7, dt);
    this.pitch = damp(this.pitch, clamp(-(this.accel || 0) * 0.0038, -0.05, 0.06), 6, dt);
    // Mola: afunda ao cair e treme um pouco no terreno solto
    const bump = this.onGround && this.surface !== 'road' ? Math.sin(p.x * 1.7 + p.z * 1.3) * Math.min(1, Math.abs(this.speed) / 20) * 0.6 : 0, h = Math.min(dt, 0.033);
    this.heaveV += (-190 * this.heave - 13 * this.heaveV + bump * 8) * h;
    this.heave = clamp(this.heave + this.heaveV * h, -0.07 - Math.min(0, this.model.altura) * 0.6, 0.07);
    this.model.shell.position.y = this.model.altura + this.heave;
    this.model.shell.rotation.set(this.pitch, 0, this.roll);
    this.model.brake(this.braking ? 1 : 0);
    this.model.blurWheels(this.speed);
    this.spin += (this.speed / 0.345) * dt;
    for (const wh of this.model.wheels) {
      wh.spin.rotation.x = this.spin;
      if (wh.front) wh.pivot.rotation.y = this.steer * 1.2;
      if (this.detalhe === false) continue; const q = wh.pivot.position; wh.y0 = wh.R;
      const alvo = this.onGround ? clamp(w.guia(p.x + q.z * sin + q.x * cos, p.z + q.z * cos - q.x * sin) - this.guia, -0.13, 0.13) : -0.07; q.y = damp(q.y, wh.y0 + alvo, 26, dt);
    }
  }
}

// ─────────────────────────────────────────────────────────────
//  MOTO: mesma direção do carro, corpo estreito, deita na curva e empina.
// ─────────────────────────────────────────────────────────────
export class MotoBody extends CarBody {
  constructor(spec, model, world) { super(spec, model, world); Object.assign(this, { raio: 0.5, meiaW: 0.4, meiaL: this.base / 2 + 0.34, solto: 1.9, vira: 0.5, reage: 8, deita: 0, empina: 0, mergulho: 0, tuck: 0 }); }
  step(dt, ctl) {
    super.step(dt, ctl); this.acel = ctl.throttle || 0; const v = this.speed, b = this.base;
    // Empinar: Shift segura a roda no ar; arrancada forte só alivia a frente
    const quer = ctl.empina && ctl.throttle > 0 && v > 3 && this.onGround ? 0.62 : clamp((this.accel || 0) * 0.007 * (v < 26 ? 1 : 0), 0, 0.075); this.empina = damp(this.empina, quer, quer > this.empina ? 3.6 : 5.5, dt); void b;
    this.mergulho = damp(this.mergulho, this.braking && v > 9 ? clamp(-(this.accel || 0) * 0.0028, 0, 0.05) : 0, 7, dt);
  }
  updateModel(dt) {
    const w = this.world, p = this.pos, sin = Math.sin(this.heading), cos = Math.cos(this.heading), m = this.model, b = this.base / 2, D = m.medidas, tem = !!m.piloto?.b.root.visible;
    if (this.onGround) { // de lado a moto fica em pé: só a subida inclina o conjunto
      const f = w.liso(p.x + sin * b, p.z + cos * b), t = w.liso(p.x - sin * b, p.z - cos * b); fwd.set(sin * 2 * b, clamp(f - t, -1.1, 1.1), cos * 2 * b); right.set(cos, 0, -sin); up.crossVectors(fwd, right).normalize(); this.normal.lerp(up, 1 - Math.exp(-14 * dt)).normalize();
    }
    up.copy(this.normal); fwd.set(sin, 0, cos).addScaledVector(up, -up.dot(fwd.set(sin, 0, cos))).normalize(); right.crossVectors(up, fwd); mat.makeBasis(right, up, fwd);
    const g = m.group; g.quaternion.copy(quat.setFromRotationMatrix(mat)); g.position.copy(p);
    const gu = this.onGround ? w.guia(p.x, p.z) : 0; this.guia = damp(this.guia || 0, gu, 12, dt); g.position.y += 0.075 - gu + this.guia; m.blob.visible = this.onGround;
    // Inclinação: a força da curva deita a moto; parada, ela descansa no pé ou no cavalete
    const v = Math.abs(this.speed), a = (this.yawRate || 0) * this.speed, para = clamp(1 - v / 1.6, 0, 1), alvo = 1.04 * Math.tanh(a / 12.5) + para * (tem ? 0.055 : 0.13);
    this.deita = damp(this.deita, alvo, 9, dt); const c = D.twt / 2, q = this.deita, I = m.inclina, e = this.empina - this.mergulho;
    I.rotation.set(-e, 0, -q); I.position.set(-Math.sin(q) * c, c * (1 - Math.cos(q)) * 0.9 + b * Math.abs(Math.sin(e)) * (e ? 1 : 0), (e > 0 ? -1 : 1) * b * (1 - Math.cos(e)));
    // Suspensão
    const bump = this.onGround && this.surface !== 'road' ? Math.sin(p.x * 1.7 + p.z * 1.3) * Math.min(1, v / 20) * 0.7 : 0, h = Math.min(dt, 0.033); this.heaveV += (-170 * this.heave - 12 * this.heaveV + bump * 9) * h; this.heave = clamp(this.heave + this.heaveV * h, -0.075, 0.05);
    this.pitch = damp(this.pitch, clamp(-(this.accel || 0) * 0.0028, -0.03, 0.045), 7, dt); m.shell.position.y = this.heave; m.shell.rotation.x = this.pitch;
    m.direcao.rotation.y = this.steer * (1.05 - 0.5 * clamp(v / 14, 0, 1)); m.brake(this.braking ? 1 : 0); m.blurWheels(this.speed); this.spin += (this.speed / D.Rt) * dt;
    for (const wh of m.wheels) { wh.spin.rotation.x = this.spin; if (this.detalhe === false) continue; const z = wh.front ? b : -b, k = this.onGround ? clamp(w.guia(p.x + z * sin, p.z + z * cos) - this.guia, -0.1, 0.1) : -0.05; wh.pivot.position.y = damp(wh.pivot.position.y, wh.y0 + k - (wh.front ? this.heave : 0), 26, dt); }
    this.tuck = damp(this.tuck, clamp((v - 22) / 24, 0, 1) * (this.acel ?? 0.6), 2.5, dt);
    if (tem && this.detalhe !== false) m.piloto.update(dt, { moto: D, pende: clamp(q, -1, 1), dir: this.steer, parado: v < 1.4, chao: 0, abaixa: this.tuck * 0.2 * (D.inc > 0.3 ? 1 : 0.4) + this.mergulho * 2 - Math.max(0, this.empina) * 0.4, olhar: this.olhar || 0 });
  }
}
/** Carro ou moto, conforme o veículo */
export const corpoDe = (spec, model, world) => new (spec.moto ? MotoBody : CarBody)(spec, model, world);
