import * as THREE from 'three';
import { clamp, wrapAngle } from '../../shared/util.js';
import { GEAR, WEAPONS, newGun } from './weapons.js';

export const LEVELS = {
  facil: { name: 'Fácil', react: 0.75, error: 0.05, turn: 4.5, head: 0.08 },
  normal: { name: 'Normal', react: 0.45, error: 0.03, turn: 7, head: 0.22 },
  dificil: { name: 'Difícil', react: 0.26, error: 0.017, turn: 11, head: 0.45 },
};
const eye = new THREE.Vector3(), aim = new THREE.Vector3(), tmp = new THREE.Vector3();

export class Brain {
  constructor(f, game) { this.f = f; this.game = game; this.reset('A'); }
  reset(site) {
    Object.assign(this, { site, path: [], goal: null, target: null, seen: 0, lost: 9, think: Math.random() * 0.2, burst: 0, rest: 0, wait: 0, alert: null, stuck: 0, using: false, jx: 0, jy: 0, jt: 0, side: 1, look: null });
  }
  buy() {
    const f = this.f, pay = (n) => f.money >= n && ((f.money -= n), true);
    if (!f.guns[1]) {
      const um = (...l) => l[Math.floor(Math.random() * l.length)], pick = f.money >= 6200 && Math.random() < 0.4 ? um('arpao', 'arpao', 'muralha') : f.money >= 4200 ? um('falcao', 'marreta', 'sombra', 'lince') : f.money >= 3700 ? um('falcao', 'marreta') : f.money >= 2000 ? um('brisa', 'marimbondo', 'tranco', 'agulha') : null;
      if (pick && pay(WEAPONS[pick].price)) { f.guns[1] = newGun(pick); f.slot = 1; }
    }
    if (!f.helmet && pay(GEAR.capacete.price)) { f.armor = 100; f.helmet = true; } else if (f.armor < 60 && pay(GEAR.colete.price)) f.armor = 100;
    if (!f.granada && f.money > 1500 && pay(300)) f.granada = 1;
  }
  go(p) {
    this.goal = p;
    this.path = this.game.map.path(this.f.pos, p);
    this.path.shift();
  }

  // Escolhe para onde ir conforme o lado e a situação da rodada
  plan() {
    const { f, game } = this, m = game.map, hack = game.hack;
    if (game.ffa) { // circula pelo mapa, de vez em quando atrás do inimigo mais próximo
      if (this.path.length) return;
      const e = Math.random() < 0.45 && game.fighters.filter((o) => o.alive && o !== f).sort((a, b) => a.pos.distanceToSquared(f.pos) - b.pos.distanceToSquared(f.pos))[0];
      this.go(e ? m.around(e.pos, 7) : m.anywhere());
      return;
    }
    const far = (p, r) => Math.hypot(p.x - f.pos.x, p.z - f.pos.z) > r;
    if (f.team === game.attack) {
      if (hack) { // protege o terminal invadido
        if (!this.goal || this.phase !== 'guard') { this.phase = 'guard'; this.go(m.around(m.sites[hack.site], 6.5)); }
        return;
      }
      const s = m.sites[this.site];
      if (!m.inSite(f.pos)) { if (this.phase !== 'push' || !this.path.length) { this.phase = 'push'; this.go(m.around(s, 3)); } return; }
      const owner = game.fighters.find((o) => o !== f && o.alive && o.team === f.team && o.use > 0);
      if (!owner && far(s, 1.7)) { this.phase = 'use'; if (!this.path.length) this.go(s); }
      return;
    }
    if (hack) {
      if (!far(m.sites[hack.site], 1.9)) { this.path = []; return; }
      if (this.phase !== 'retake' || !this.path.length) { this.phase = 'retake'; this.go(m.sites[hack.site]); }
      return;
    }
    if (this.alert && this.phase !== 'help') { this.phase = 'help'; this.go(this.alert); this.alert = null; return; }
    if (!this.path.length && (this.wait -= 0.15) <= 0) {
      this.phase = 'hold';
      this.wait = 4 + Math.random() * 7;
      this.go(m.around(this.site === 'M' ? m.center : m.sites[this.site], 7).clone());
    }
  }

  update(dt) {
    const { f, game } = this, L = game.level, m = game.map;
    f.eye(eye);
    if ((this.think -= dt) <= 0) {
      this.think = 0.13 + Math.random() * 0.06;
      let best = null, bd = 1e9;
      for (const o of game.fighters) {
        if (!o.alive || !game.enemy(f, o) || o.safe > 0) continue;
        o.eye(aim);
        const d = eye.distanceTo(aim), ang = Math.abs(wrapAngle(Math.atan2(-(aim.x - eye.x), -(aim.z - eye.z)) - f.yaw));
        if ((ang < 1.05 || o === this.target || d < 2.5) && d < bd && !game.smoked(eye, aim) && (m.clear(eye, aim) || m.clear(eye, tmp.set(o.pos.x, o.pos.y + 0.95, o.pos.z)))) { best = o; bd = d; }
      }
      if (best) {
        if (best !== this.target) this.seen = 0;
        this.target = best;
        this.lost = 0;
        this.last = best.pos.clone();
        if (!game.ffa) for (const o of game.brains) if (o.f.team === f.team && o !== this && !o.target && Math.random() < 0.25) o.alert = this.last.clone();
      } else if (this.target && this.lost > 1.2) { this.target = null; this.goal = null; this.path = []; }
      if (!this.target) this.plan();
    }
    this.lost += dt;
    this.rest -= dt;
    let wx = 0, wz = 0, duck = false, walk = false;
    const T = this.target;
    this.using = false;

    if (T && T.alive && this.lost < 1.2) {
      this.seen += dt;
      const w = f.weapon, d = Math.hypot(T.pos.x - f.pos.x, T.pos.z - f.pos.z);
      if ((this.jt -= dt) <= 0) { // erro humano, muda algumas vezes por segundo
        this.jt = 0.18 + Math.random() * 0.2;
        const e = L.error * (1 + 1.6 / (1 + this.seen * 2)) * (1 + Math.hypot(T.vel.x, T.vel.z) * 0.12);
        this.jx = (Math.random() - 0.5) * 2 * e; this.jy = (Math.random() - 0.5) * 1.2 * e;
        this.high = Math.random() < L.head;
        if (Math.random() < 0.3) this.side *= -1;
      }
      const ty = T.pos.y + (this.high ? 1.62 : 1.15) - T.crouch * 0.45;
      const yaw = Math.atan2(-(T.pos.x - eye.x), -(T.pos.z - eye.z)) + this.jx, pitch = Math.atan2(ty - eye.y, d) + this.jy;
      const dy = this.turn(yaw, pitch, L.turn, dt);
      if (this.lost < 0.35 && this.seen > L.react && dy < 0.09 && this.rest <= 0) {
        if (w.scope) f.scoped = true;
        if (game.fire(f)) {
          this.burst++;
          if (this.burst >= (w.auto ? (d > 22 ? 3 : 7) : 2)) { this.burst = 0; this.rest = 0.22 + Math.random() * 0.35; }
        }
      }
      // Anda de lado entre rajadas e para na hora de atirar
      if (this.rest > 0.05 || this.seen < L.react * 0.6) { wx = Math.cos(f.yaw) * this.side; wz = -Math.sin(f.yaw) * this.side; }
      duck = d > 14 && this.seen > 1.2 && this.rest <= 0;
      if (this.lost > 0.5 && this.last) { wx = this.last.x - f.pos.x; wz = this.last.z - f.pos.z; }
    } else {
      f.scoped = false;
      if (f.gun.ammo !== undefined && f.gun.ammo < f.weapon.mag * 0.4) game.reload(f);
      const site = !game.ffa && (game.hack?.site || m.inSite(f.pos)), s = site && m.sites[site];
      const close = s && Math.hypot(s.x - f.pos.x, s.z - f.pos.z) < 2.1;
      const attacker = f.team === game.attack;
      const other = game.fighters.some((o) => o !== f && o.alive && o.team === f.team && o.use > 0);
      if (!game.ffa && game.phase === 'live' && close && !other && attacker !== !!game.hack) {
        this.using = true; duck = true;
        this.turn(Math.atan2(-(s.x - f.pos.x), -(s.z - f.pos.z)), -0.3, 6, dt);
      } else if (this.path.length) {
        const p = this.path[0], dx = p.x - f.pos.x, dz = p.z - f.pos.z;
        if (Math.hypot(dx, dz) < 0.45) this.path.shift();
        wx = dx; wz = dz;
        const a = this.path[Math.min(4, this.path.length - 1)] || p;
        this.turn(Math.atan2(-(a.x - f.pos.x), -(a.z - f.pos.z)), 0, 5, dt);
        walk = attacker && !game.ffa && this.path.length < 7;
        this.stuck = Math.hypot(f.vel.x, f.vel.z) < 0.4 ? this.stuck + dt : 0;
        if (this.stuck > 0.9) { this.stuck = 0; if (this.goal) this.go(this.goal); if (this.path.length > 1 && Math.random() < 0.5) this.path = [m.around(f.pos, 2), ...this.path]; }
      } else {
        // Parado: vigia a direção mais aberta
        if (!this.look || (this.lookT -= dt) <= 0) {
          this.lookT = 1.6 + Math.random() * 2.4;
          let far = -1;
          // Quem protege o terminal invadido olha para ele metade do tempo
          const guard = game.hack && attacker && Math.random() < 0.5 && m.sites[game.hack.site];
          if (guard) { this.look = Math.atan2(-(guard.x - f.pos.x), -(guard.z - f.pos.z)); far = 99; }
          for (let i = 0; i < 7; i++) {
            const a = Math.random() * 6.283, r = m.ray(eye, tmp.set(-Math.sin(a), 0, -Math.cos(a)), 40).dist;
            if (r > far) { far = r; this.look = a + 1e-6; }
          }
        }
        this.turn(this.look, 0, 3.2, dt);
      }
    }
    // Não ficar um em cima do outro
    for (const o of game.fighters) if (o !== f && o.alive) {
      const dx = f.pos.x - o.pos.x, dz = f.pos.z - o.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.8 && d > 0.001) { const n = Math.hypot(wx, wz) || 1; wx = wx / n + (dx / d) * 0.9; wz = wz / n + (dz / d) * 0.9; }
    }
    if (game.phase === 'buy') wx = wz = 0;
    f.move(dt, wx, wz, { duck, walk });
  }
  turn(yaw, pitch, speed, dt) {
    const f = this.f, d = wrapAngle(yaw - f.yaw), s = speed * dt, k = 1 - 0.75 ** (dt * 180); // a mesma mira a 60 ou a 240 quadros
    f.yaw = wrapAngle(f.yaw + clamp(d * k, -s, s));
    f.pitch += clamp((pitch - f.pitch) * k, -s, s);
    return Math.abs(d) + Math.abs(pitch - f.pitch);
  }
  // Levou tiro: vira para quem atirou
  hurt(by) {
    if (this.target) return;
    this.look = Math.atan2(-(by.pos.x - this.f.pos.x), -(by.pos.z - this.f.pos.z));
    this.lookT = 1.5;
    this.path = [];
    this.f.yaw = wrapAngle(this.f.yaw + wrapAngle(this.look - this.f.yaw) * 0.5);
  }
}
