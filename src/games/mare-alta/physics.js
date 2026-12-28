import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../../shared/util.js';
import { FORMAS } from './formas.js';

const G = 21; // gravidade um pouco mais forte que a real: pulos ficam mais gostosos
const SURFACES = {
  road: { grip: 1, drag: 0, top: 1 },
  sand: { grip: 0.62, drag: 2.6, top: 0.74 },
  grass: { grip: 0.7, drag: 2.2, top: 0.78 },
};
const up = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), mat = new THREE.Matrix4(), quat = new THREE.Quaternion();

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
    this.base = FORMAS[spec.id].wb;
    this.heave = this.heaveV = 0; // molas da suspensão
    this.boost = 1; // ajuste dos rivais
    this.impact = 0;
  }
  place(x, z, heading) {
    this.pos.set(x, this.world.ground(x, z), z);
    this.vel.set(0, 0, 0);
    this.heading = heading;
    this.steer = this.speed = this.slip = 0;
    this.lastGround = this.pos.y;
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

    // Volante mais lento e mais curto em alta velocidade
    this.braking = ctl.brake > 0 && vf > 0.5;
    const target = ctl.steer * (0.56 / (1 + abs * 0.028));
    this.steer = damp(this.steer, target, ctl.steer ? 7 : 11, dt);

    if (this.onGround) {
      if (ctl.throttle > 0) vf += ctl.throttle * stats.accel * this.boost * grip * Math.max(0, 1 - Math.max(vf, 0) / top) * dt * (vf < 0 ? 1.8 : 1);
      if (ctl.brake > 0) {
        if (vf > 0.6) vf = Math.max(0, vf - ctl.brake * 27 * stats.freio * grip * dt);
        else vf = Math.max(-11, vf - ctl.brake * 9 * dt);
      }
      if (ctl.hand) vf -= Math.sign(vf) * Math.min(abs, 7 * dt);
      const roll = (0.7 + S.drag * (1 - off * 0.7) + (ctl.throttle || ctl.brake ? 0 : 1.6)) * dt;
      vf -= Math.sign(vf) * Math.min(Math.abs(vf), roll);
      if (vf > top) vf = damp(vf, top, 0.8, dt);
      // Ladeira puxa o carro
      vf += (this.normal.x * sin + this.normal.z * cos) * G * 0.45 * dt;

      const maxYaw = (stats.grip * grip * 17) / Math.max(abs, 4);
      const wanted = (vf / this.base) * Math.tan(this.steer);
      let yaw = clamp(wanted, -maxYaw, maxYaw);
      if (ctl.hand && abs > 6) yaw *= 1.55;
      this.heading = wrapAngle(this.heading + yaw * dt);
      // A velocidade continua no rumo antigo: a diferença vira derrapagem
      const s2 = Math.sin(this.heading), c2 = Math.cos(this.heading);
      const vx = sin * vf + cos * vl, vz = cos * vf - sin * vl;
      vf = vx * s2 + vz * c2;
      vl = vx * c2 - vz * s2;
      const hold = (ctl.hand ? 1.5 : 7.5 * stats.grip * (1 - 0.35 * stats.drift)) * grip * (Math.abs(vl) > 6 ? 0.55 : 1);
      const kept = vl * Math.exp(-hold * dt);
      vf += Math.sign(vf) * Math.abs(vl - kept) * 0.22; // sair do drift devolve velocidade
      vl = kept;
      v.x = s2 * vf + c2 * vl;
      v.z = c2 * vf - s2 * vl;
      this.yawRate = yaw;
    }
    this.accel = damp(this.accel || 0, (vf - this.speed) / dt, 6, dt);
    this.speed = vf;
    this.slip = vl;

    const ox = p.x, oz = p.z;
    p.x += v.x * dt;
    p.z += v.z * dt;
    this.impact *= Math.exp(-6 * dt);
    for (const o of w.near(p.x, p.z)) this.hitCircle(o.x, o.z, o.r + 1.05);

    let gy = w.ground(p.x, p.z);
    if (gy - p.y > 0.7) { // parede da rampa
      p.x = ox; p.z = oz; v.x *= -0.3; v.z *= -0.3;
      this.impact = 1;
      gy = w.ground(ox, oz);
    }
    v.y -= G * dt;
    p.y += v.y * dt;
    const was = this.onGround;
    if (p.y <= gy + (was && v.y < 1 ? 0.045 : 0)) {
      if (!was) this.heaveV += v.y * 0.09;
      if (!was && v.y < -5) { this.landed = -v.y; this.pitch += 0.05; }
      v.y = was ? clamp((gy - this.lastGround) / dt, -14, 16) : 0;
      p.y = gy;
      this.onGround = true;
    } else this.onGround = false;
    this.lastGround = gy;
    if (p.y < -0.25) { // água freia
      const k = Math.exp(-2.6 * dt);
      v.x *= k; v.z *= k;
    }
  }

  hitCircle(x, z, r) {
    const dx = this.pos.x - x, dz = this.pos.z - z, d = Math.hypot(dx, dz);
    if (d >= r || d < 1e-4) return;
    const nx = dx / d, nz = dz / d, vn = this.vel.x * nx + this.vel.z * nz;
    this.pos.x = x + nx * r;
    this.pos.z = z + nz * r;
    if (vn < 0) {
      this.vel.x -= nx * vn * 1.35;
      this.vel.z -= nz * vn * 1.35;
      this.impact = Math.max(this.impact, Math.min(1, -vn / 14));
    }
  }

  static collide(a, b) {
    const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz), R = 2.35;
    if (d >= R || d < 1e-4 || Math.abs(a.pos.y - b.pos.y) > 1.5) return;
    const nx = dx / d, nz = dz / d, push = (R - d) / 2;
    a.pos.x += nx * push; a.pos.z += nz * push;
    b.pos.x -= nx * push; b.pos.z -= nz * push;
    const rel = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz;
    if (rel < 0) {
      const j = -rel * 0.65;
      a.vel.x += nx * j; a.vel.z += nz * j;
      b.vel.x -= nx * j; b.vel.z -= nz * j;
      const hit = Math.min(1, -rel / 12);
      a.impact = Math.max(a.impact, hit);
      b.impact = Math.max(b.impact, hit);
    }
  }

  updateModel(dt) {
    const w = this.world, p = this.pos, sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    if (this.onGround) {
      const L = 1.35, W = 0.85;
      const f = w.ground(p.x + sin * L, p.z + cos * L), b = w.ground(p.x - sin * L, p.z - cos * L);
      const r = w.ground(p.x + cos * W, p.z - sin * W), l = w.ground(p.x - cos * W, p.z + sin * W);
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
    g.position.y += 0.075;
    this.model.blob.visible = this.onGround;
    // Inclinação da carroceria: visual, dá sensação de peso
    this.roll = damp(this.roll, clamp((this.yawRate || 0) * this.speed * 0.0042, -0.09, 0.09), 7, dt);
    this.pitch = damp(this.pitch, clamp(-(this.accel || 0) * 0.0022, -0.05, 0.06), 6, dt);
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
    }
  }
}
