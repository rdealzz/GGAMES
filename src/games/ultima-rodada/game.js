import * as THREE from 'three';
import { clamp } from '../../shared/util.js';
import { Brain, LEVELS } from './bot.js';
import { Fighter } from './fighter.js';
import { GEAR, WEAPONS, newGun, recoilStep } from './weapons.js';

export const RULES = { buy: 8, round: 105, hackTime: 30, hackHold: 3.5, stopHold: 7, end: 5, toWin: 7, half: 6, reach: 2.2 };
const NAMES = { mare: ['Cida', 'Rato', 'Dondoca'], brasa: ['Faísca', 'Tijolo', 'Neblina', 'Gambá'] };
const d = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Vector3();
export const other = (t) => (t === 'mare' ? 'brasa' : 'mare');

// Regras da partida. Não sabe nada de tela: avisa o que aconteceu por `emit`.
export class Game {
  constructor(scene, map, emit, level = 'normal') {
    Object.assign(this, { map, emit, level: LEVELS[level] });
    this.player = new Fighter('Você', 'mare', true, scene, map);
    this.fighters = [this.player];
    this.brains = [];
    for (const team of ['mare', 'brasa']) for (const n of NAMES[team]) {
      const f = new Fighter(n, team, false, scene, map);
      this.fighters.push(f);
      this.brains.push(new Brain(f, this));
    }
    this.score = { mare: 0, brasa: 0 };
    this.losses = { mare: 0, brasa: 0 };
    this.attack = 'mare';
    this.round = 0;
    this.nades = [];
    this.smokes = [];
  }
  begin() { this.nextRound(); }
  brain(f) { return this.brains.find((b) => b.f === f); }

  nextRound() {
    this.round++;
    if (this.round === RULES.half + 1) { // troca de lado: dinheiro volta ao início
      this.attack = other(this.attack);
      for (const f of this.fighters) { f.strip(); f.money = 800; }
      this.losses = { mare: 0, brasa: 0 };
      this.emit('swap');
    }
    this.phase = 'buy';
    this.time = RULES.buy;
    this.hack = null;
    this.nades = []; this.smokes = [];
    const count = { T: 0, D: 0 }, site = Math.random() < 0.5 ? 'A' : 'B', posts = ['A', 'B', 'M', Math.random() < 0.5 ? 'A' : 'B'];
    for (const f of this.fighters) {
      if (f.alive === false) f.strip();
      const z = f.team === this.attack ? 'T' : 'D', cells = this.map.zones[z], i = count[z]++;
      f.respawn(cells[(i * 5 + 1) % cells.length], z === 'T' ? 0 : Math.PI);
      const b = this.brain(f);
      if (b) { b.reset(z === 'T' ? site : posts[i]); b.buy(); }
    }
    this.emit('round');
  }

  buy(id) {
    const p = this.player, w = WEAPONS[id], g = GEAR[id], price = (w || g).price;
    if (this.phase !== 'buy' || !p.alive) return false;
    if (w && p.guns[w.slot]?.id === id) return false;
    if ((id === 'colete' && p.armor >= 100) || (id === 'capacete' && p.helmet && p.armor >= 100) || (g && p[id])) return false;
    if (p.money < price) return false;
    p.money -= price;
    if (w) { p.guns[w.slot] = newGun(id); this.equip(p, w.slot); }
    else if (id === 'colete') p.armor = 100;
    else if (id === 'capacete') { p.armor = 100; p.helmet = true; }
    else p[id] = 1;
    return true;
  }
  equip(f, slot) {
    if (!f.guns[slot] || f.slot === slot) return;
    f.last = f.slot; f.slot = slot;
    f.cool = 0.45; f.reloading = 0; f.scoped = false; f.shots = 0;
    if (f.isPlayer) this.emit('equip');
  }
  reload(f) {
    const g = f.gun, w = f.weapon;
    if (w.melee || f.reloading || g.ammo >= w.mag || g.reserve <= 0) return;
    f.reloading = w.reload; f.scoped = false;
    this.emit('reload', f);
  }

  fire(f) {
    const w = f.weapon, g = f.gun;
    if (this.phase === 'buy' || f.cool > 0 || f.reloading || !f.alive) return false;
    if (!w.melee && g.ammo <= 0) { this.reload(f); f.cool = 0.25; if (f.isPlayer) this.emit('dry'); return false; }
    f.cool = 60 / w.rpm;
    f.eye(o);
    const spread = w.melee ? 0 : f.inaccuracy(), r = Math.sqrt(Math.random()) * spread, a = Math.random() * 6.283;
    const pitch = f.pitch + f.punch.y + Math.sin(a) * r, yaw = f.yaw + f.punch.x + Math.cos(a) * r;
    d.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const max = w.melee ? 1.9 : 150, wall = this.map.ray(o, d, max);
    let best = null, who = null;
    for (const t of this.fighters) {
      if (t === f || !t.alive || t.team === f.team) continue;
      const h = t.hit(o, d, best ? best.dist : wall.dist);
      if (h) { best = h; who = t; }
    }
    if (!w.melee) {
      g.ammo--;
      if (f.isPlayer) { const k = recoilStep(w, f.shots); f.punch.y += k.up; f.punch.x += k.side; }
      f.shots++;
      if (w.scope && f.isPlayer) f.scoped = false;
    }
    f.sinceShot = 0;
    const end = o.clone().addScaledVector(d, best ? best.dist : wall.dist);
    this.emit('shot', f, end, best ? null : wall.normal);
    if (who) {
      let dmg = w.dmg * (w.melee ? 1 : Math.pow(w.falloff, best.dist / 1.4));
      if (best.part === 'head') dmg *= w.head || 1.6;
      if (best.part === 'legs') dmg *= 0.75;
      if (w.melee && Math.cos(who.yaw - f.yaw) > 0.4) dmg *= 3; // golpe pelas costas
      this.damage(who, dmg, f, best.part, w.pen ?? 0.8, w.name);
    }
    return true;
  }
  damage(t, dmg, by, part, pen, how) {
    if (!t.alive || this.phase === 'buy') return;
    if (part !== 'legs' && t.armor > 0 && (part !== 'head' || t.helmet)) {
      const pass = dmg * pen;
      t.armor = Math.max(0, t.armor - (dmg - pass) * 0.6);
      dmg = pass;
    }
    dmg = Math.max(1, Math.round(dmg));
    t.hp -= dmg;
    t.slow = 1;
    this.brain(t)?.hurt(by);
    this.emit('hurt', t, by, part, dmg);
    if (t.hp > 0) return;
    t.hp = 0; t.alive = false; t.deaths++; t.use = 0;
    if (by !== t && by.team !== t.team) { by.kills++; by.money = Math.min(16000, by.money + (Object.values(WEAPONS).find((w) => w.name === how)?.reward ?? 300)); }
    this.emit('kill', by, t, how, part === 'head');
  }

  throwNade(f, type) {
    if (!f[type] || this.phase === 'buy') return false;
    f[type]--;
    f.eye(o);
    d.set(-Math.sin(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch) + 0.16, -Math.cos(f.yaw) * Math.cos(f.pitch)).normalize();
    this.nades.push({ type, by: f, pos: o.clone().addScaledVector(d, 0.35), vel: d.clone().multiplyScalar(17).addScaledVector(f.vel, 0.6), fuse: type === 'granada' ? 1.6 : 1.8 });
    this.emit('throw', f);
    return true;
  }
  smoked(a, b) {
    d.subVectors(b, a);
    const l = d.length(); d.divideScalar(l || 1);
    return this.smokes.some((s) => {
      if (s.age < 0.4 || s.age > 14) return false;
      const t = clamp(q.subVectors(s.pos, a).dot(d), 0, l);
      return q.copy(a).addScaledVector(d, t).distanceTo(s.pos) < 3.1;
    });
  }
  stepNades(dt) {
    for (const n of this.nades) {
      n.vel.y -= 15 * dt;
      for (const k of ['x', 'y', 'z']) {
        n.pos[k] += n.vel[k] * dt;
        q.set(n.pos.x, n.pos.y - 0.06, n.pos.z);
        if (this.map.overlaps(q, 0.06, 0.12) || n.pos.y < 0.06) {
          n.pos[k] -= n.vel[k] * dt;
          if (Math.abs(n.vel[k]) > 1.5) this.emit('bounce', n);
          n.vel[k] *= -0.42;
          if (k === 'y') { n.vel.x *= 0.72; n.vel.z *= 0.72; n.pos.y = Math.max(0.06, n.pos.y); }
        }
      }
      if ((n.fuse -= dt) > 0) continue;
      n.dead = true;
      if (n.type === 'fumaca') { const s = { pos: n.pos.clone(), age: 0 }; s.pos.y += 1.2; this.smokes.push(s); this.emit('smoke', s); continue; }
      this.emit('boom', n.pos);
      for (const t of this.fighters) {
        if (!t.alive || (t.team === n.by.team && t !== n.by)) continue;
        q.set(t.pos.x, t.pos.y + 1, t.pos.z);
        const dist = q.distanceTo(n.pos);
        if (dist < 7.5 && this.map.clear(o.copy(n.pos).setY(n.pos.y + 0.15), q)) this.damage(t, 100 * (1 - dist / 7.5) ** 0.8, n.by, 'body', 0.6, 'Granada');
      }
    }
    this.nades = this.nades.filter((n) => !n.dead);
    for (const s of this.smokes) s.age += dt;
    this.smokes = this.smokes.filter((s) => s.age < 16);
  }

  // Segurar E no terminal: ataque invade, defesa desliga
  stepUse(dt, playerUse) {
    for (const f of this.fighters) {
      const wants = f.alive && this.phase === 'live' && (f.isPlayer ? playerUse : this.brain(f).using);
      const site = f.team === this.attack ? this.map.inSite(f.pos) : this.hack?.site;
      const s = site && this.map.sites[site];
      const ok = wants && s && !!this.hack === (f.team !== this.attack) && Math.hypot(s.x - f.pos.x, s.z - f.pos.z) < RULES.reach;
      if (!ok) { f.use = 0; continue; }
      if (!f.use) {
        this.emit('use', f);
        // Quem protege o terminal ouve a tentativa de desligar e vai conferir
        if (this.hack) for (const b of this.brains) if (b.f.team === this.attack && b.f.alive && !b.target) b.go(s);
      }
      f.use += dt;
      f.vel.x *= 0.6; f.vel.z *= 0.6;
      if (f.use < (this.hack ? RULES.stopHold : RULES.hackHold)) continue;
      f.use = 0;
      f.money = Math.min(16000, f.money + 300);
      if (this.hack) return this.finish(f.team, 'Invasão interrompida');
      this.hack = { site };
      this.time = RULES.hackTime;
      this.brains.forEach((b) => { b.goal = null; b.path = []; });
      this.emit('hacked', site);
    }
  }
  finish(team, reason) {
    if (this.phase === 'end') return;
    this.phase = 'end';
    this.time = RULES.end;
    this.winner = team;
    this.score[team]++;
    const lose = other(team);
    this.losses[team] = 0;
    const bonus = 1400 + 450 * Math.min(4, this.losses[lose]++);
    for (const f of this.fighters) f.money = Math.min(16000, f.money + (f.team === team ? 3100 : bonus));
    this.over = this.score[team] >= RULES.toWin || this.round >= RULES.half * 2;
    this.emit('end', team, reason);
  }

  step(dt, playerUse = false) {
    if (this.phase === 'done') return;
    this.time -= dt;
    for (const f of this.fighters) {
      f.cool -= dt; f.sinceShot += dt;
      const calm = f.sinceShot > 60 / (f.weapon.rpm || 600) + 0.06;
      if (calm) f.shots = Math.max(0, f.shots - dt * 22);
      const k = Math.exp(-(calm ? 9 : 1.6) * dt);
      f.punch.x *= k; f.punch.y *= k;
      if (f.reloading > 0 && (f.reloading -= dt) <= 0) {
        const g = f.gun, n = Math.min(f.weapon.mag - g.ammo, g.reserve);
        g.ammo += n; g.reserve -= n; f.reloading = 0;
      }
    }
    for (const b of this.brains) if (b.f.alive) b.update(dt);
    this.stepNades(dt);
    this.stepUse(dt, playerUse);
    if (this.phase === 'live') {
      const alive = (t) => this.fighters.some((f) => f.alive && f.team === t), def = other(this.attack);
      if (!alive(def)) this.finish(this.attack, 'Defesa eliminada');
      else if (!alive(this.attack) && !this.hack) this.finish(def, 'Ataque eliminado');
      else if (this.time <= 0) this.hack ? this.finish(this.attack, 'Terminal invadido') : this.finish(def, 'Tempo esgotado');
    } else if (this.time <= 0) {
      if (this.phase === 'buy') { this.phase = 'live'; this.time = RULES.round; this.emit('live'); }
      else if (this.phase === 'end') { if (this.over) { this.phase = 'done'; this.emit('over'); } else this.nextRound(); }
    }
  }
}
