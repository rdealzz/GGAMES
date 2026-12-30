import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../shared/util.js';

// Voo de fliperama com peso: o nariz manda, a velocidade vai atrás com um atraso, curva forte come velocidade e subir também.
const L = new THREE.Vector3(), F = new THREE.Vector3(), R = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Vector3();
const RAD = Math.PI / 180, CANTO = 215; // m/s em que se vira mais
export const TETO = 9500;

export class Voo {
  constructor(ficha) { this.f = ficha; this.pos = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.dir = new THREE.Vector3(0, 0, -1); this.vel = new THREE.Vector3(); this.w = new THREE.Vector3(); this.v = 220; this.motor = 0.6; this.pos2 = false; this.queima = 0; this.g = 1; this.puxa = 0; this.rola = 0; this.varre = 0.4; this.estol = 0; this.mole = 1; }
  frente(o = new THREE.Vector3()) { return o.set(0, 0, -1).applyQuaternion(this.q); }
  cima(o = new THREE.Vector3()) { return o.set(0, 1, 0).applyQuaternion(this.q); }
  poe(pos, para, v = 220) { this.pos.copy(pos); const m = new THREE.Matrix4().lookAt(pos, para, E.set(0, 1, 0)); this.q.setFromRotationMatrix(m); this.frente(this.dir); this.v = v; this.vel.copy(this.dir).multiplyScalar(v); this.w.set(0, 0, 0); return this; }
  /** Quanto o avião consegue virar agora, em radianos por segundo */
  giro(forte = false) { const v = this.v, f = v < CANTO ? smoothstep(45, CANTO, v) : 1 - 0.46 * (v - CANTO) / Math.max(1, this.f.vel - CANTO); return this.f.giro * RAD * Math.max(0.12, f) * (forte ? 1.45 : 1); }
  /** c: pitch (sobe +), yaw e roll (direita +) de -1 a 1; motor 0 a 1; ab pós-combustor; freio */
  passo(dt, c) {
    const forte = c.freio && c.pitch > 0.55 && this.v > 95, cobra = forte && this.f.furtivo && this.v < 260, G = this.giro(forte) * (cobra ? 1.9 : 1), rolaMax = this.f.rola * RAD * lerp(0.55, 1, smoothstep(80, 240, this.v));
    const wx = clamp(c.pitch, -0.45, 1) * G, wy = -clamp(c.yaw, -1, 1) * G * 0.3, wz = -clamp(c.roll, -1, 1) * rolaMax, kp = 1 - Math.exp(-dt * 6), kr = 1 - Math.exp(-dt * 9);
    this.w.x += (wx - this.w.x) * kp; this.w.y += (wy - this.w.y) * kp; this.w.z += (wz - this.w.z) * kr;
    const a = this.w.length() * dt; if (a > 1e-6) this.q.multiply(Q.setFromAxisAngle(E.copy(this.w).normalize(), a)).normalize();
    this.frente(F);
    // Velocidade: motor, freio, subida e curva
    this.motor += (c.motor - this.motor) * Math.min(1, dt * 3); this.ab = !!c.ab; this.queima += ((c.ab ? 1 : 0) - this.queima) * Math.min(1, dt * 5);
    const alvo = c.ab ? this.f.vel : lerp(110, this.f.vel * 0.68, c.motor), dv = alvo - this.v; let ac = dv > 0 ? clamp(dv * 0.5, 0, (c.ab ? 58 : 27) * this.f.acel) : clamp(dv * 0.22, -26, 0);
    ac -= 17 * F.y; ac -= Math.abs(this.w.x) / (this.f.giro * RAD) * (forte ? 62 : 13) * clamp(this.v / CANTO, 0.3, 1.5); if (c.freio) ac -= 62 * clamp(this.v / 220, 0.3, 1.4); this.v = clamp(this.v + ac * dt, 40, this.f.vel * 1.12);
    // O caminho do avião persegue o nariz
    const gruda = cobra ? 0.75 : forte ? 2.5 : 4.6; this.mole += (gruda - this.mole) * Math.min(1, dt * 5); const antes = L.copy(this.dir); this.dir.lerp(F, 1 - Math.exp(-dt * this.mole)).normalize();
    // Sem velocidade a asa solta: o nariz cai sozinho
    this.estol = 1 - smoothstep(62, 98, this.v); if (this.estol > 0) { R.set(0, -1, 0).applyQuaternion(Q.copy(this.q).invert()); this.q.multiply(Q.setFromAxisAngle(E.set(R.y, 0, 0).normalize(), Math.abs(R.y) > 0.02 ? this.estol * dt * 0.9 * Math.abs(R.y) : 0)); this.pos.y -= this.estol * 34 * dt; }
    if (this.pos.y > TETO) { this.pos.y = lerp(this.pos.y, TETO, Math.min(1, dt)); this.dir.y = Math.min(this.dir.y, 0.02); }
    const curva = antes.angleTo(this.dir) / Math.max(dt, 1e-4); this.gR = 1 + (curva * this.v / 9.8) * 0.62 * (this.w.x < -0.05 ? -0.6 : 1); this.g += (clamp(this.gR, -3, 11) - this.g) * Math.min(1, dt * 5);
    this.vel.copy(this.dir).multiplyScalar(this.v); this.pos.addScaledVector(this.vel, dt); this.puxa += (c.pitch - this.puxa) * Math.min(1, dt * 9); this.rola += (c.roll - this.rola) * Math.min(1, dt * 9);
    this.varre += (smoothstep(230, 430, this.v) - this.varre) * Math.min(1, dt * 1.2);
  }
  /** Piloto automático: comandos para apontar o nariz para `d`. Longe do alvo, rola e puxa; perto, nivela as asas */
  guia(d, o = {}, nivela = 1) {
    L.copy(d).applyQuaternion(Q.copy(this.q).invert()); const ang = Math.acos(clamp(-L.z, -1, 1)), rolE = Math.atan2(L.x, L.y), s = smoothstep(0.04, 0.24, ang), G = this.giro();
    R.set(1, 0, 0).applyQuaternion(this.q); const cy = this.cima(E).y, nivel = clamp((cy > 0 ? R.y : Math.sign(R.y || 1)) * 1.5, -1, 1) * nivela;
    o.roll = clamp(lerp(nivel + L.x * 4, rolE * 1.25, s), -1, 1); o.pitch = clamp(lerp((L.y * 3.2) / G, ((ang * 3) / G) * Math.max(-0.1, Math.cos(rolE)), s), -0.45, 1); o.yaw = clamp(L.x * 5, -1, 1) * (1 - s * 0.6); o.ang = ang; return o;
  }
}

/** Ponto para onde atirar: onde o alvo estará quando a bala (ou o míssil) chegar */
export function adianta(de, alvoPos, alvoVel, vBala, o = new THREE.Vector3(), velMinha = null) { let t = de.distanceTo(alvoPos) / vBala; for (let i = 0; i < 3; i++) { o.copy(alvoPos).addScaledVector(alvoVel, t); if (velMinha) o.addScaledVector(velMinha, -t); t = de.distanceTo(o) / vBala; } return o; }
