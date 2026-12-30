import * as THREE from 'three';
import { clamp } from '../../shared/util.js';
import { Brain, LEVELS } from './bot.js';
import { Fighter } from './fighter.js';
import { atingidos, percorre } from './balistica.js';
import { direcao, dispara, recupera } from './coice.js';
import { voa } from './fisica/arremesso.js';
import { PASSO } from './fisica/materiais.js';
import { BOMBA, GEAR, NADE, WEAPONS, newGun, recarga } from './weapons.js';

export const RULES = { buy: 8, round: 105, hackTime: 30, hackHold: 3.5, stopHold: 7, end: 5, toWin: 7, half: 6, reach: 2.2, dmTime: 300, dmKills: 30, respawn: 3, safe: 1.6 };
const NAMES = { mare: ['Cida', 'Rato', 'Dondoca'], brasa: ['Faísca', 'Tijolo', 'Neblina', 'Gambá'] };
export const MODES = { rodadas: { name: 'Rodadas', note: '4 contra 4: invadir ou proteger os terminais' }, mata: { name: 'Mata-mata', note: 'Cada um por si, volta em 3 segundos, armas livres' }, zumbis: { name: 'Zumbis', note: 'Sobreviva à horda: ganhe dinheiro, abra portas e evolua as armas' } };
const d = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Vector3();
// Embalo da bala em N·s: o corpo leva o mesmo empurrão que a parede ou a caixa levaria
export const empurra = (w, forte) => (w.melee ? (forte ? 22 : 12) : w.chumbos ? 2.2 : 1.5 + w.dmg * 0.085), golpe = (p, d, J) => ({ p: p.clone(), d: d.clone(), J });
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
    this.mundo = map.mundo; this.mundo.arruma(); this.mundo.som = (b, v, x, y, z, feito) => this.emit('batida', b, v, { x, y, z }, feito);
    this.gente = () => this.fighters.filter((f) => f.alive);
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
      const p = this.map.anywhere();
      let s = 60;
      o.set(p.x, p.y + 1.5, p.z);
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
    this.nades = []; this.smokes = []; this.mundo.arruma();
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
      if (p.alive) { p.last = p.arma; p.slot = w.slot; p.cool = 0.45; p.reloading = p.pronta = p.ads = 0; p.scoped = false; this.emit('equip'); }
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
    if (!f.tem(slot) || f.slot === slot) return;
    const de = f.arma; if (slot > 3) f.guardada = de; else if (de !== slot) f.last = de; // a granada passa pela mão sem mexer no par de armas do Q
    f.slot = slot; f.pino = f.lanca = f.quer = 0;
    f.cool = slot > 3 ? NADE.saca : 0.55; f.reloading = f.pronta = f.ads = 0; f.scoped = false; f.shots = 0;
    if (f.isPlayer) this.emit('equip');
  }
  reload(f) {
    const g = f.gun, w = f.weapon;
    if (w.melee || f.reloading || g.ammo >= w.mag || g.reserve <= 0) return;
    f.rec = recarga(w, g); f.reloading = f.rec.t; f.scoped = false;
    this.emit('reload', f);
  }

  // Pode atirar agora? Se sim, já conta o intervalo até o próximo tiro
  gatilho(f, heavy) {
    const w = f.weapon, g = f.gun; if (w.nade) return false;
    if (f.reloading && w.bomba && f.rec.postos && g.ammo > 0) f.reloading = 0; // já tem cartucho: larga a recarga e atira
    if (this.phase === 'buy' || f.cool > 0 || f.reloading || !f.alive) return false;
    if (!w.melee && g.ammo <= 0) { this.reload(f); f.cool = 0.25; if (f.isPlayer) this.emit('dry'); return false; }
    f.cool = heavy ? 1.05 : 60 / w.rpm;
    f.heavy = heavy;
    f.safe = 0;
    return true;
  }
  // Bala a menos e recuo
  coice(f) {
    const w = f.weapon; f.gun.ammo--; f.sinceShot = 0; dispara(f, w, f.ads);
    if (w.scope && f.isPlayer) { f.scoped = false; f.pronta = -0.55; } // sai da luneta para puxar o ferrolho e volta sozinho
  }
  fire(f, heavy = false) {
    if (!this.gatilho(f, heavy)) return false;
    const w = f.weapon;
    if (w.melee) return this.golpe(f, w, heavy);
    const soma = new Map(), tiros = this.balas(f, w, soma);
    this.emit('shot', f, tiros);
    for (const [t, s] of soma) this.damage(t, s.dano, f, s.part, w.pen, w.name, s.fim);
    return true;
  }
  /** As balas de um disparo, com o caminho de cada uma. Quem levou várias tem o dano somado em `soma` */
  balas(f, w, soma) {
    const tiros = []; f.eye(o);
    for (let k = 0; k < (w.chumbos || 1); k++) tiros.push(percorre(this.map, o, direcao(f, w, d), w, (b, max) => this.alvos(f, w, b, max, soma)));
    for (const t of tiros) for (const m of t.marcas) if (m.corpo && m.tipo !== 'sai') this.mundo.tiro(m.corpo, m.p, m.v, empurra(w) * m.forca); // caixa e porta levam o embalo da bala
    this.coice(f); return tiros;
  }
  alvos(f, w, b, max, soma) {
    return atingidos(b, max, this.fighters, (t) => t !== f && t.alive && this.enemy(f, t), (t, h, b) => this.soma(soma, t, h, w, b.forca * Math.pow(w.falloff, (b.andou + h.dist) / 1.4), b), () => 0.45 / w.passa); // fuzil passa por uma pessoa, pistola não
  }
  /** `fim`: de onde veio o golpe e com que embalo, para o corpo cair para o lado certo */
  soma(soma, t, h, w, k, b) {
    let s = soma.get(t); if (!s) soma.set(t, (s = { dano: 0, part: h.part, n: 0 }));
    s.fim = golpe(b.p.clone().addScaledVector(b.v, h.dist), b.v, empurra(w) * (s.n += b.forca));
    s.dano += w.dmg * k * (h.part === 'head' ? w.head : h.part === 'legs' ? 0.75 : 1); if (h.part === 'head') s.part = 'head';
  }
  golpe(f, w, heavy) {
    f.eye(o); f.sinceShot = 0; direcao(f, w, d);
    const wall = this.map.ray(o, d, 1.9); let best = null, who = null;
    for (const t of this.fighters) { if (t === f || !t.alive || !this.enemy(f, t)) continue; const h = t.hit(o, d, best ? best.dist : wall.dist); if (h) { best = h; who = t; } }
    this.emit('golpe', f, who ? null : wall.normal && o.clone().addScaledVector(d, wall.dist), wall); if (!who && wall.corpo) this.mundo.tiro(wall.corpo, q.copy(o).addScaledVector(d, wall.dist), d, empurra(w, heavy));
    if (who) this.damage(who, w.dmg * (heavy ? 1.45 : 1) * (best.part === 'head' ? 1.6 : best.part === 'legs' ? 0.75 : 1) * (Math.cos(who.yaw - f.yaw) > 0.4 ? 3 : 1), f, best.part, 0.8, w.name, golpe(o.clone().addScaledVector(d, best.dist), d, empurra(w, heavy))); // golpe pelas costas vale o triplo
    return true;
  }
  /** `fim`: ponto, direção e força do golpe; é o que joga o corpo para trás */
  damage(t, dmg, by, part, pen, how, fim = null) {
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
    t.fim = fim; t.hp = 0; t.alive = false; t.deaths++; t.use = 0; t.back = RULES.respawn;
    t.fallDir = Math.cos(Math.atan2(-(by.pos.x - t.pos.x), -(by.pos.z - t.pos.z)) - t.yaw) > 0 ? -1 : 1; // cai para longe do tiro
    if (this.enemy(by, t)) { by.kills++; by.money = Math.min(16000, by.money + (Object.values(WEAPONS).find((w) => w.name === how)?.reward ?? 300)); }
    this.emit('kill', by, t, how, part === 'head');
  }

  /** Granada na mão: `aperta` 1 = longe, 2 = de leve, 0 = nada novo; `segura` = o botão continua apertado */
  armaNade(f, aperta, segura) {
    if (!f.weapon.nade || !f.alive || f.lanca || this.phase === 'buy') return;
    if (aperta && !f.quer) { f.quer = aperta; } // pedido feito enquanto ela ainda sobe também vale
    f.largou = !segura;
  }
  stepMao(f, dt) {
    if (!f.weapon.nade) { f.pino = f.lanca = f.quer = 0; return; }
    if (!f.quer || !f.alive) return;
    if (!f.pino) { if (f.cool > 0) return; this.emit('pino', f); }
    f.pino += dt;
    if (f.lanca) { const a = f.lanca; f.lanca += dt; if (a < NADE.sai && f.lanca >= NADE.sai) this.throwNade(f, f.weapon.nade, f.quer === 2 ? NADE.leve : NADE.forte); if (f.lanca >= NADE.volta) this.equip(f, f.arma); }
    else if (f.largou && f.pino >= NADE.pino) f.lanca = 1e-6;
  }
  throwNade(f, type, [forca, sobe] = NADE.forte) {
    if (!f[type] || this.phase === 'buy') return false;
    f[type]--;
    f.eye(o);
    d.set(-Math.sin(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch) + sobe, -Math.cos(f.yaw) * Math.cos(f.pitch)).normalize();
    this.nades.push({ type, by: f, pos: o.clone().addScaledVector(d, Math.max(0, Math.min(0.35, this.map.ray(o, d, 0.5).dist - 0.06))), vel: d.clone().multiplyScalar(forca).addScaledVector(f.vel, 0.8), apos: o.clone(), q: new THREE.Quaternion(), aq: new THREE.Quaternion(), giro: new THREE.Vector3(Math.cos(f.yaw) * -9, 3, Math.sin(f.yaw) * 9), fuse: type === 'granada' ? 1.9 : 2 });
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
      voa(this.map.col, n, dt, (n, v, s) => v > 0.8 && this.emit('bounce', n, v, s.feito));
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
      q.set(t.pos.x, t.pos.y + 1, t.pos.z); const dist = q.distanceTo(n.pos); if (!t.alive || dist > 7.5 || !this.map.clear(o.copy(n.pos).setY(n.pos.y + 0.15), q, false)) continue;
      this.sopra(t, n.pos, dist);
      if (t === n.by || this.enemy(n.by, t)) this.damage(t, 100 * (1 - dist / 7.5) ** 0.8, n.by, 'body', 0.6, 'Granada', { p: n.pos.clone(), sopro: true });
    }
    this.mundo.explode(n.pos.x, n.pos.y, n.pos.z);
  }
  // O ar da explosão empurra quem está por perto, com o quadrado da distância
  sopra(t, p, dist) {
    const v = Math.min(8, 14 / (0.8 + dist * dist)) / (t.esc ? t.esc ** 3 : 1), x = t.pos.x - p.x, z = t.pos.z - p.z, l = Math.hypot(x, z) || 1; if (v < 0.25) return; t.vel.x += (x / l) * v; t.vel.z += (z / l) * v; if (v > 1.4) { t.vel.y = Math.max(t.vel.y, 0) + v * 0.45; t.ground = false; }
  }
  // Queda: até uns 3 m não machuca; daí para cima dói conforme a velocidade da batida
  queda(f) { const v = f.tombo; f.tombo = 0; if (v > 7.6 && f.alive) this.damage(f, (v - 7.6) * 24, f, 'legs', 1, 'Queda'); }
  /** O que se move por conta própria. Vem depois de gente andar */
  stepFisica(dt) {
    for (const f of this.fighters) { if (!f.alive) f.inerte(dt); if (f.tombo) this.queda(f); }
    this.mundo.avanca(dt, this.gente());
  }
  /** Antes de cada passo fixo: guarda as posições para a imagem poder ficar entre dois passos */
  marca() { for (const f of this.fighters) f.marca(); }
  /** Quanto falta (de 0 a 1) para o próximo passo: cada coisa aparece no meio do caminho */
  mostra(alfa) { for (const f of this.fighters) f.mostra(alfa); this.mundo.alfa = Math.min(1, (this.mundo.sobra + alfa * PASSO) * 64); this.alfa = alfa; }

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
      const k = Math.exp(-60 * dt); f.vel.x *= k; f.vel.z *= k; // mãos no terminal: os pés param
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
      f.cool -= dt; f.sinceShot += dt; if (f.isPlayer) this.stepMao(f, dt);
      recupera(f, dt);
      if (f.reloading > 0 && f.weapon.bomba) { // cartucho a cartucho
        const R = f.rec, i = clamp(Math.floor(((R.t - f.reloading) / R.k - BOMBA.entra) / BOMBA.cada + 0.24), 0, R.n);
        if (i > R.postos) { const n = Math.min(f.gun.reserve, Math.floor((i * R.falta) / R.n) - Math.floor((R.postos * R.falta) / R.n)); f.gun.ammo += n; f.gun.reserve -= n; R.postos = i; this.emit('cartucho', f); }
      }
      if (f.reloading > 0 && (f.reloading -= dt) <= 0) {
        const g = f.gun, n = Math.min(f.weapon.mag - g.ammo, g.reserve);
        g.ammo += n; g.reserve -= n; f.reloading = 0;
      }
    }
  }
  step(dt, playerUse = false) {
    if (this.phase === 'done') return;
    this.time -= dt;
    this.stepArmas(dt);
    for (const b of this.brains) if (b.f.alive) b.update(dt);
    this.stepNades(dt);
    this.stepFisica(dt);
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
