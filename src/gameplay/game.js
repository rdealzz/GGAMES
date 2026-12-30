import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { TICK } from '../engine/passos.js';
import { Brain, LEVELS } from '../ai/bot.js';
import { Fighter } from '../player/fighter.js';
import { BOMBA, GEAR, WEAPONS, avancaRecarga, newGun, recarga, recoilStep } from '../weapons/weapons.js';
import { trajeto } from '../weapons/balistica.js';

export const RULES = { buy: 8, round: 105, hackTime: 30, hackHold: 3.5, stopHold: 7, end: 5, toWin: 7, half: 6, reach: 2.2, dmTime: 300, dmKills: 30, respawn: 3, safe: 1.6 };
const NAMES = { mare: ['Cida', 'Rato', 'Dondoca'], brasa: ['Faísca', 'Tijolo', 'Neblina', 'Gambá'] };
export const MODES = { rodadas: { name: 'Rodadas', note: '4 contra 4: invadir ou proteger os terminais' }, mata: { name: 'Mata-mata', note: 'Cada um por si, volta em 3 segundos, armas livres' }, zumbis: { name: 'Zumbis', note: 'Sobreviva à horda: ganhe dinheiro, abra portas e evolua as armas' } };
const d = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Vector3();
export const other = (t) => (t === 'mare' ? 'brasa' : 'mare');

// Regras da partida. Não sabe nada de tela: avisa o que aconteceu por `emit`.
export class Game {
  constructor(map, emit, level = 'normal', mode = 'rodadas') {
    Object.assign(this, { map, emit, level: LEVELS[level], ffa: mode === 'mata' });
    this.player = new Fighter('Você', 'mare', true, map);
    this.fighters = [this.player];
    this.brains = [];
    this.povoa();
    this.score = { mare: 0, brasa: 0 };
    this.losses = { mare: 0, brasa: 0 };
    this.attack = 'mare';
    this.round = 0;
    this.nades = [];
    this.smokes = [];
  }
  povoa() {
    for (const team of ['mare', 'brasa']) for (const n of NAMES[team]) {
      const f = new Fighter(n, this.ffa ? 'brasa' : team, false, this.map);
      this.fighters.push(f);
      this.brains.push(new Brain(f, this));
    }
  }
  // No mata-mata todo mundo é inimigo
  enemy(a, b) { return a !== b && (this.ffa || a.team !== b.team); }
  begin() { this.ffa ? this.startFree() : this.nextRound(); }
  brain(f) { return this.brains.find((b) => b.f === f); }

  // ── Mata-mata ──
  startFree() {
    this.round = 1; this.phase = 'live'; this.time = RULES.dmTime; this.hack = null; this.attack = '';
    this.player.guns[1] = newGun('falcao');
    this.player.helmet = true; this.player.granada = 1;
    for (const f of this.fighters) this.spawnFree(f);
    this.emit('round');
  }
  spawnFree(f) {
    let best = null, bs = -1;
    for (let i = 0; i < 14; i++) { // o ponto mais longe dos inimigos e fora da vista deles
      const p = this.map.nav.anywhere();
      let s = 60;
      o.set(p.x, 1.5, p.z);
      for (const e of this.fighters) { if (e === f || !e.alive) continue; const r = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); s = Math.min(s, this.map.clear(o, e.eye(q)) ? r * 0.4 : r); }
      if (s > bs) { bs = s; best = p; }
    }
    if (!f.isPlayer) { const l = ['falcao', 'marreta', 'falcao', 'marreta', 'sombra', 'lince', 'brisa', 'marimbondo', 'tranco', 'agulha', 'arpao', 'muralha'], g = l[Math.floor(Math.random() * l.length)]; f.guns[1] = newGun(g); f.granada = Math.random() < 0.4 ? 1 : 0; }
    f.respawn(best, this.map.spawnYaw(best));
    f.armor = 100; f.helmet = true; f.safe = RULES.safe;
    this.brain(f)?.reset('A');
    this.emit('spawn', f);
  }
  top() { return [...this.fighters].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths); }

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
      f.respawn(cells[(i * 5 + 1) % cells.length], this.map.spawnYaw(cells[(i * 5 + 1) % cells.length]));
      const b = this.brain(f);
      if (b) { b.reset(z === 'T' ? site : posts[i]); b.buy(); }
    }
    this.emit('round');
  }

  buy(id) {
    const p = this.player, w = WEAPONS[id], g = GEAR[id], price = (w || g).price;
    if (this.ffa) { // arma livre: vale na hora e continua depois de voltar
      if (!w || p.guns[w.slot]?.id === id) return false;
      p.guns[w.slot] = newGun(id);
      if (p.alive) { p.last = p.slot; p.slot = w.slot; p.cool = 0.45; p.reloading = p.pronta = p.ads = 0; p.scoped = false; this.emit('equip'); }
      return true;
    }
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
    f.last = f.slot; f.slot = slot; f.tiroAsk = 0;
    f.cool = f.weapon.coice.saca; f.reloading = f.pronta = f.ads = 0; f.scoped = false; f.shots = 0;
    if (f.isPlayer) this.emit('equip');
  }
  reload(f) {
    const g = f.gun, w = f.weapon;
    if (w.melee || f.reloading || (!g.etapa && (g.ammo >= w.mag || g.reserve <= 0))) return;
    f.rec = recarga(w, g); f.reloading = f.rec.t * (1 - f.rec.de); f.scoped = false; // continua de onde parou
    this.emit('reload', f);
  }

  // Pode atirar agora? Se sim, já conta o intervalo até o próximo tiro
  gatilho(f, heavy) {
    const w = f.weapon, g = f.gun;
    if (f.reloading && w.bomba && f.rec.postos && g.ammo > 0) f.reloading = 0; // já tem cartucho: larga a recarga e atira
    if (this.phase === 'buy' || f.cool > 0 || f.reloading || !f.alive) return false;
    if (!w.melee && (g.ammo <= 0 || g.etapa)) { this.reload(f); f.cool = 0.25; if (f.isPlayer) this.emit('dry'); return false; }
    // O que passou do ponto desconta do próximo intervalo: sem isso a cadência caía conforme o tamanho do passo
    const passou = f.cool > -TICK * 1.01 ? f.cool : 0;
    f.cool = passou + (heavy ? 1.05 : 60 / w.rpm);
    f.heavy = heavy;
    f.safe = 0;
    return true;
  }
  /** Gatilho do jogador, a cada passo. Clique dado um instante antes da hora também vale (ver Fighter.pedeTiro) */
  puxaGatilho(f, dt) {
    f.tiroAsk -= dt;
    if (!(f.segura || f.tiroAsk > 0) || f.use > 0 || !f.alive) return;
    if (this.fire(f)) f.tiroAsk = 0;
  }
  /** Chama `faz` para tudo que se move, para a imagem ficar lisa entre dois passos */
  cadaMovel(faz) { this.fighters.forEach(faz); this.nades.forEach(faz); }
  // Direção de um tiro, já com a imprecisão
  direcao(f, spread, d) {
    const r = Math.sqrt(Math.random()) * spread, a = Math.random() * 6.283, pitch = f.pitch + f.punch.y + Math.sin(a) * r, yaw = f.yaw + f.punch.x + Math.cos(a) * r;
    return d.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  }
  // Bala a menos e coice
  coice(f) {
    const w = f.weapon;
    f.gun.ammo--;
    if (f.isPlayer) { const k = recoilStep(w, f.shots), q = 1 - 0.2 * f.ads; f.punch.y += k.up * q; f.punch.x += k.side * q; }
    f.shots++;
    if (w.scope && f.isPlayer) { f.scoped = false; f.pronta = f.levanta - 0.87; } // sai da luneta para puxar o ferrolho e volta sozinho
  }
  fire(f, heavy = false) {
    if (!this.gatilho(f, heavy)) return false;
    const w = f.weapon;
    f.eye(o);
    if (w.chumbos) return this.chumbos(f, w);
    this.direcao(f, w.melee ? 0 : f.inaccuracy(), d);
    if (!w.melee) this.coice(f);
    f.sinceShot = 0;
    const A = this.bala(f, w, w.melee ? 1.9 : 150);
    this.emit('shot', f, A.fim[0], A.normal, A.feito); this.contaTrechos(f, A);
    if (A.quem) {
      let dmg = w.dmg * A.forca * (w.melee ? (heavy ? 1.45 : 1) : Math.pow(w.falloff, A.dist / 1.4));
      if (A.part === 'head') dmg *= w.head || 1.6;
      if (A.part === 'legs') dmg *= 0.75;
      if (w.melee && Math.cos(A.quem.yaw - f.yaw) > 0.4) dmg *= 3; // golpe pelas costas
      this.damage(A.quem, dmg, f, A.part, w.pen ?? 0.8, w.name);
    }
    return true;
  }
  /** Solta uma bala de `o` no rumo `d` e segue trecho a trecho (ver balistica.js) até acertar alguém ou parar.
   *  fim: ponto final de cada trecho; normal e feito: o que o primeiro trecho atingiu; quem, part, dist, forca: o acerto */
  bala(f, w, max) {
    const T = trajeto(this.map, o, d, w, max), A = { fim: [], normal: null, feito: undefined, quem: null, part: '', dist: 0, forca: 1, T };
    for (let i = 0; i < T.n; i++) {
      const t = T[i]; let best = null, who = null;
      for (const q of this.fighters) { if (q === f || !q.alive || !this.enemy(f, q)) continue; const h = q.hit(t.o, t.d, best ? best.dist : t.l); if (h) { best = h; who = q; } }
      A.fim.push(t.o.clone().addScaledVector(t.d, best ? best.dist : t.l));
      if (!i) { A.normal = best ? null : t.normal; A.feito = t.feito; }
      if (who) return Object.assign(A, { quem: who, part: best.part, dist: t.antes + best.dist, forca: t.forca });
    }
    return A;
  }
  /** Avisa os trechos depois do primeiro: por onde a bala saiu, até onde foi e no que bateu */
  contaTrechos(f, A) {
    for (let i = 1; i < A.fim.length; i++) { const t = A.T[i], fim = i === A.fim.length - 1; this.emit('bala', f, t.como, t.o.clone(), A.fim[i], fim && A.quem ? null : t.normal, t.feito, t.sai); }
  }
  // Tiro de escopeta: cada chumbo tem seu caminho; o dano de quem levou vários é somado
  chumbos(f, w) {
    const soma = new Map(), abre = f.inaccuracy() + w.cone * (1 - 0.35 * f.ads);
    for (let k = 0; k < w.chumbos; k++) {
      this.direcao(f, abre, d); const A = this.bala(f, w, 150);
      if (A.quem) { const q = soma.get(A.quem) || { dano: 0, part: A.part }; q.dano += w.dmg * A.forca * Math.pow(w.falloff, A.dist / 1.4) * (A.part === 'head' ? w.head : A.part === 'legs' ? 0.75 : 1); if (A.part === 'head') q.part = 'head'; soma.set(A.quem, q); }
      this.emit(k ? 'z-chumbo' : 'shot', f, A.fim[0], A.normal, A.feito); this.contaTrechos(f, A);
    }
    this.coice(f); f.sinceShot = 0;
    for (const [t, q] of soma) this.damage(t, q.dano, f, q.part, w.pen, w.name);
    return true;
  }
  damage(t, dmg, by, part, pen, how) {
    if (!t.alive || this.phase === 'buy' || this.phase === 'done' || t.safe > 0) return;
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
    t.hp = 0; t.alive = false; t.deaths++; t.use = 0; t.back = RULES.respawn;
    t.fallDir = Math.cos(Math.atan2(-(by.pos.x - t.pos.x), -(by.pos.z - t.pos.z)) - t.yaw) > 0 ? -1 : 1; // cai para longe do tiro
    if (this.enemy(by, t)) { by.kills++; by.money = Math.min(16000, by.money + (Object.values(WEAPONS).find((w) => w.name === how)?.reward ?? 300)); }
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
      this.estoura(n);
    }
    this.nades = this.nades.filter((n) => !n.dead);
    for (const s of this.smokes) s.age += dt;
    this.smokes = this.smokes.filter((s) => s.age < 16);
  }

  estoura(n) {
    for (const t of this.fighters) {
      if (!t.alive || (t !== n.by && !this.enemy(n.by, t))) continue;
      q.set(t.pos.x, t.pos.y + 1, t.pos.z);
      const dist = q.distanceTo(n.pos);
      if (dist < 7.5 && this.map.clear(o.copy(n.pos).setY(n.pos.y + 0.15), q)) this.damage(t, 100 * (1 - dist / 7.5) ** 0.8, n.by, 'body', 0.6, 'Granada');
    }
  }

  // Segurar E no terminal: ataque invade, defesa desliga
  stepUse(dt, playerUse) {
    if (this.ffa) return;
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

  // Intervalo entre tiros, coice voltando e recarga
  stepArmas(dt) {
    for (const f of this.fighters) {
      f.safe -= dt;
      f.cool -= dt; f.sinceShot += dt;
      const calm = f.sinceShot > 60 / (f.weapon.rpm || 600) + 0.06;
      if (calm) f.shots = Math.max(0, f.shots - dt * 22);
      const k = Math.exp(-(calm ? f.weapon.coice.volta : 1.6) * dt);
      f.punch.x *= k; f.punch.y *= k;
      if (f.reloading > 0 && f.weapon.bomba) { // cartucho a cartucho
        const R = f.rec, i = clamp(Math.floor(((R.t - f.reloading) / R.k - BOMBA.entra) / BOMBA.cada + 0.24), 0, R.n);
        if (i > R.postos) { const n = Math.min(f.gun.reserve, Math.floor((i * R.falta) / R.n) - Math.floor((R.postos * R.falta) / R.n)); f.gun.ammo += n; f.gun.reserve -= n; R.postos = i; this.emit('cartucho', f); }
      }
      const g = f.gun, w = f.weapon;
      if (g.etapa && !f.reloading && f.alive && f.cool <= 0 && !(f.use > 0)) this.reload(f); // voltou à arma com a recarga pela metade: termina
      if (f.reloading > 0) {
        f.reloading -= dt; const etapa = w.bomba ? '' : avancaRecarga(w, g, f.rec, 1 - Math.max(0, f.reloading) / f.rec.t);
        if (etapa) this.emit('peca', f, etapa);
        if (f.reloading <= 0) f.reloading = 0;
      }
    }
  }
  step(dt, playerUse = false) {
    if (this.phase === 'done') return;
    this.time -= dt;
    this.stepArmas(dt);
    for (const b of this.brains) if (b.f.alive) b.update(dt);
    this.stepNades(dt);
    this.stepUse(dt, playerUse);
    if (this.ffa) {
      for (const f of this.fighters) if (!f.alive && (f.back -= dt) <= 0) this.spawnFree(f);
      if (this.time <= 0 || this.top()[0].kills >= RULES.dmKills) { this.phase = 'done'; this.emit('over'); }
      return;
    }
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
