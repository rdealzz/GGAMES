import * as THREE from 'three';
import { clamp, damp, smoothstep, wrapAngle } from '../../shared/util.js';
import { Fighter, RADIUS } from './fighter.js';
import { Game, empurra, golpe } from './game.js';
import { anda } from './fisica/andar.js';
import { G } from './fisica/materiais.js';
import { WEAPONS } from './weapons.js';

// ─────────────────────────────────────────────────────────────
//  MODO ZUMBIS. Tudo que se equilibra está aqui em cima; as regras vêm depois.
//  Como o resto de game.js, não sabe nada de tela: avisa o que aconteceu por `emit`.
// ─────────────────────────────────────────────────────────────
export const Z = {
  inicio: 500, vivos: 24, respiro: 9, tabuas: 6, conserto: 0.75, granadas: 4,
  pontos: { acerto: 10, corpo: 60, cabeca: 100, faca: 130, explosao: 50, tabua: 10, bruto: 500, bomba: 400, carpinteiro: 200 },
  vida: 100, vidaFerro: 250, cura: 2.6, efeito: 30, itemDura: 26, itensPorRodada: 4,
  caixa: 950, forja: [5000, 10000, 15000], municaoForjada: 4500, nevoaACada: 5,
};
// Dificuldade: vida dos zumbis, dano do golpe e quantas rodadas eles se adiantam para correr
const NIVEL = { facil: { vida: 0.75, golpe: 34, pressa: -2 }, normal: { vida: 1, golpe: 50, pressa: 0 }, dificil: { vida: 1.25, golpe: 50, pressa: 2 } };
// Números das armas contra a horda (por cima dos de weapons.js). fura = quantos zumbis um tiro atravessa
const ARMAS = {
  faca: { dmg: 160, head: 1 }, vento: { dmg: 45, head: 3, reserve: 98 }, trovao: { dmg: 160, head: 2.5, reserve: 56 }, brisa: { dmg: 72, head: 2.5, reserve: 210 },
  falcao: { dmg: 115, head: 3, reserve: 240, fura: 2 }, marreta: { dmg: 150, head: 3, reserve: 224, fura: 2 },
  cochicho: { dmg: 58, head: 3, reserve: 84 }, marimbondo: { dmg: 62, head: 2.5, reserve: 256 }, sombra: { dmg: 125, head: 3, reserve: 216, fura: 2 }, lince: { dmg: 112, head: 3.2, reserve: 240, fura: 2 }, tranco: { dmg: 44, head: 1.8, reserve: 49, fura: 2 }, agulha: { dmg: 620, head: 3, reserve: 48, fura: 4 }, muralha: { dmg: 108, head: 2.8, reserve: 300, fura: 3 },
  arpao: { dmg: 1400, head: 3, reserve: 45, fura: 5 },
  boca: { dmg: 72, head: 1.6, reserve: 56, fura: 2 }, raio: { dmg: 900, reserve: 160 },
};
// O que a forja faz em cada nível
const FORJA = { dano: [1, 2.3, 4.6, 9], pente: [1, 1.5, 1.5, 2], reserva: [1, 1.5, 2, 2.5] };
const FORJADAS = {
  vento: ['Ventania', 'Vendaval', 'Furacão'], trovao: ['Trovoada', 'Tempestade', 'Fim do Mundo'], brisa: ['Rajada', 'Ressaca', 'Maremoto'], falcao: ['Gavião', 'Harpia', 'Carcará'],
  marreta: ['Bigorna', 'Britadeira', 'Terremoto'], arpao: ['Arpão de Aço', 'Baleeiro', 'Leviatã'], boca: ['Boca de Fogo', 'Bocarra', 'Boca do Inferno'], raio: ['Pirilampo', 'Farol', 'Supernova'],
  cochicho: ['Sussurro', 'Segredo', 'Silêncio'], marimbondo: ['Ferrão', 'Enxame', 'Praga'], sombra: ['Penumbra', 'Vulto', 'Eclipse'], lince: ['Jaguatirica', 'Suçuarana', 'Onça'], agulha: ['Espinho', 'Estilete', 'Arpéu'], tranco: ['Solavanco', 'Pancada', 'Desabamento'], muralha: ['Paredão', 'Fortaleza', 'Avalanche'],
};
export const PINTURA_FORJA = [null, 'forja1', 'forja2', 'forja3'];
export const BEBIDAS = {
  ferro: { nome: 'Guaraná de Ferro', efeito: 'Aguenta cinco golpes em vez de dois', preco: 2500, cor: '#d8391f', sigla: 'FE' },
  mate: { nome: 'Mate Ligeiro', efeito: 'Recarrega e conserta na metade do tempo', preco: 3000, cor: '#3fae55', sigla: 'MT' },
  cafe: { nome: 'Café Duplo', efeito: 'Atira mais rápido e dobra o dano', preco: 2000, cor: '#e39a2b', sigla: 'CF' },
  caldo: { nome: 'Caldo de Cana', efeito: 'Corre mais que a horda', preco: 2000, cor: '#c3d63a', sigla: 'CN' },
  coco: { nome: 'Água de Coco', efeito: 'Levanta você uma vez quando cair', preco: 500, cor: '#35bfd1', sigla: 'CO', vezes: 3, semLuz: true },
};
export const ITENS = { municao: 'Munição máxima', subita: 'Morte súbita', dobro: 'Pontos em dobro', bomba: 'Bomba', carpinteiro: 'Carpinteiro' };
const SORTE = { cochicho: 1, marimbondo: 2, sombra: 2, lince: 2, tranco: 2, agulha: 2, muralha: 2, trovao: 2, brisa: 3, falcao: 3, marreta: 3, arpao: 2, boca: 3, raio: 1 }; // peso de cada arma na caixa

const POUCOS = [6, 8, 13, 18, 24, 27, 28, 28, 29];
/** Quantos zumbis a rodada tem */
export const quantos = (r) => POUCOS[r - 1] ?? Math.ceil(0.0842 * r * r + 0.1954 * r + 22.05);
/** Vida de um zumbi comum: sobe 100 por rodada até a 9, depois 10% por rodada */
export const vidaDe = (r) => Math.round(r < 10 ? 50 + 100 * r : 950 * 1.1 ** (r - 9));

export function numeros(id, nivel = 0, bebidas = new Set()) {
  const w = { ...WEAPONS[id], ...ARMAS[id] };
  if (nivel) w.name += ' ' + FORJADAS[id][nivel - 1]; // AK-47 Bigorna
  w.dmg *= FORJA.dano[nivel] * (bebidas.has('cafe') && !w.melee ? 2 : 1);
  if (!w.melee) { w.mag = Math.round(w.mag * FORJA.pente[nivel]); w.reserve = Math.round(w.reserve * FORJA.reserva[nivel]); if (bebidas.has('cafe')) w.rpm *= 1.33; if (bebidas.has('mate')) w.reload *= 0.5; }
  return w;
}
export const arma = (id, nivel, bebidas) => { const w = numeros(id, nivel, bebidas); return { id, nivel: nivel || 0, w, pintura: PINTURA_FORJA[nivel || 0], ammo: w.mag, reserve: w.reserve }; };

const o = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), alvo = new THREE.Vector3();
const TIPOS = {
  comum: { vida: 1, esc: 1 }, corredor: { vida: 0.6, esc: 0.97 }, soldado: { vida: 1.2, esc: 1.03 }, bruto: { vida: 6, esc: 1.32, golpe: 1.5 },
};

export class Zumbi extends Fighter {
  constructor(map, tipo, vida, passo, J) {
    super('Zumbi', 'brasa', false, map);
    const T = TIPOS[tipo], lado = (Math.random() - 0.5) * 0.7;
    Object.assign(this, { tipo, esc: T.esc, passo, janela: J, estado: 'brota', t: 0, golpe: -1, atonta: 0, preso: 0, semente: Math.random(), voz: tipo === 'bruto' ? 58 : 78 + Math.random() * 46, alive: true, crouch: 0, ground: true, fall: 0, lado, cabeca: null, morto: 0 });
    this.hp = this.vida = Math.round(vida * T.vida);
    this.pos.copy(J.toca).addScaledVector(J.n, (Math.random() - 0.5) * 0.8); this.pos.x += J.n.z * lado * 2.4; this.pos.z += J.n.x * lado * 2.4; this.pos.y = -1.9;
    this.massa = 75 * T.esc ** 3; this.forca = tipo === 'bruto' ? 1500 : 480; this.pousou = 9; this.salta = 0; this.antes.copy(this.pos); this.vis.copy(this.pos);
    this.yaw = Math.atan2(-J.n.x, -J.n.z);
  }
  /** Cabeça na posição que o corpo desenhado está; tronco e pernas num cilindro */
  hit(o, d, max) {
    const e = this.esc, c = this.cabeca, r = 0.18 * e, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    if (c) q.copy(c).sub(o); else q.set(this.pos.x + fx * 0.2 * e - o.x, this.pos.y + 1.52 * e - o.y, this.pos.z + fz * 0.2 * e - o.z);
    const t = q.dot(d), d2 = q.lengthSq() - t * t;
    if (t > 0 && t < max && d2 < r * r) return { dist: Math.max(0, t - Math.sqrt(r * r - d2)), part: 'head' };
    const a = d.x * d.x + d.z * d.z; if (a < 1e-8) return null;
    const ox = o.x - this.pos.x - fx * 0.05, oz = o.z - this.pos.z - fz * 0.05, b = ox * d.x + oz * d.z, R = 0.3 * e, disc = b * b - a * (ox * ox + oz * oz - R * R);
    if (disc < 0) return null; const k = Math.max(0, (-b - Math.sqrt(disc)) / a); if ((-b + Math.sqrt(disc)) / a < 0 || k > max) return null;
    const y = (o.y + d.y * k - this.pos.y) / e; return y < 0 || y > 1.42 ? null : { dist: k, part: y < 0.78 ? 'legs' : 'body' };
  }
  vira(x, z, dt, v = 7) { const a = wrapAngle(Math.atan2(-x, -z) - this.yaw); this.yaw = wrapAngle(this.yaw + clamp(a, -v * dt, v * dt)); }
  empurra(x, z) { if (this.estado === 'caca') this.desloca(x, z); else if (this.estado !== 'pula') { this.pos.x += x; this.pos.z += z; } }

  pensa(dt, g) {
    const p = g.player, J = this.janela; this.t += dt; this.atonta -= dt; this.salta -= dt; if (this.estado !== 'caca') { this.deg = 0; this.ground = true; }
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dist = Math.hypot(dx, dz); this.perto = dist < 5;
    if (this.estado === 'brota') { this.pos.y = -1.9 * (1 - smoothstep(0, 1.15, this.t)); if (this.t > 1.15) { this.pos.y = 0; this.troca('fora'); } return; }
    if (this.estado === 'pula') {
      const k = clamp(this.t / this.salto, 0, 1), e = this.lado * 0.5; this.pos.lerpVectors(alvo.copy(J.fora).add(q.set(J.n.z * e, 0, J.n.x * e)), q.copy(J.dentro).add(o.set(J.n.z * e, 0, J.n.x * e)), k * k * (3 - 2 * k));
      this.pos.y = 0.82 * smoothstep(0, 0.38, k) * (1 - smoothstep(0.62, 1, k)); this.vira(J.n.x, J.n.z, dt); if (k >= 1) { this.pos.y = 0; this.troca('caca'); } return;
    }
    // Golpe: ergue, desce (é aqui que acerta) e volta
    if (this.golpe >= 0) {
      const antes = this.golpe; this.golpe += dt; if (p.alive) this.vira(dx, dz, dt, 5);
      if (antes < 0.36 && this.golpe >= 0.36 && dist < 1.75 * this.esc && this.alcanca(p)) g.machuca(g.nivel.golpe * (TIPOS[this.tipo].golpe || 1), this);
      if (this.golpe > 0.95) this.golpe = -1;
    }
    const bate = () => { if (this.golpe < 0 && p.alive && dist < 1.35 * this.esc && this.alcanca(p)) { this.golpe = 0; g.emit('z-golpe', this); } };
    if (this.estado === 'fora' || this.estado === 'quebra') {
      alvo.copy(J.fora); alvo.x += J.n.z * this.lado * 0.8; alvo.z += J.n.x * this.lado * 0.8; const ax = alvo.x - this.pos.x, az = alvo.z - this.pos.z, l = Math.hypot(ax, az), chegou = l < 0.7; this.estado = chegou && J.tabuas > 0 ? 'quebra' : 'fora';
      if (chegou) {
        this.vira(J.n.x, J.n.z, dt); this.vel.set(0, 0, 0); bate();
        if (J.tabuas > 0) { if (this.golpe < 0 && (this.puxa = (this.puxa ?? 0.8) - dt) <= 0) { this.puxa = g.puxada; const n = this.tipo === 'bruto' ? 3 : 1; for (let i = 0; i < n && J.tabuas > 0; i++) { J.tabuas--; g.emit('z-tabua', J, -1); } } }
        else if (J.livre <= 0 && this.golpe < 0) { J.livre = 0.75; this.salto = clamp(2.1 - this.passo * 0.3, 0.85, 1.6); this.troca('pula'); }
      } else { const v = Math.min(this.passo, 2.6); this.vira(ax, az, dt); this.vel.set((ax / l) * v, 0, (az / l) * v); this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; }
      this.step += Math.hypot(this.vel.x, this.vel.z) * dt; return;
    }
    // Caçada: segue a rota comum; perto e com caminho livre, vai direto
    bate();
    let x = dx, z = dz;
    if (dist > 2.4 || !this.livreAte(p)) { const n = this.map.rumo(this.pos, alvo); if (n && this.map.longe(this.pos) > 1.1) { x = alvo.x - this.pos.x; z = alvo.z - this.pos.z; } }
    const l = Math.hypot(x, z) || 1, lento = this.golpe >= 0 ? 0.3 : this.atonta > 0 ? 0.35 : 1, v = p.alive && dist < 0.75 * this.esc ? 0 : this.passo * lento;
    const pega = this.ground ? 9 : 1.2; this.vel.x = damp(this.vel.x, (x / l) * v, pega, dt); this.vel.z = damp(this.vel.z, (z / l) * v, pega, dt); if (this.golpe < 0) this.vira(x, z, dt);
    const ax = this.pos.x, az = this.pos.z; 
    // Você lá no alto e nenhum caminho por perto: ele se atira para cima, agarrando a beirada
    const sobe = p.pos.y - this.pos.y; if (p.alive && this.ground && this.salta <= 0 && sobe > 1 && sobe < 3.4 && dist < 1.9 && this.map.longe(this.pos) > 3) { this.salta = 1.6 + this.semente; this.vel.y = Math.sqrt(2 * G * (sobe + 0.25)); this.ground = false; this.vel.x = (dx / (dist || 1)) * 1.6; this.vel.z = (dz / (dist || 1)) * 1.6; }
    anda(this.map.col, this, dt, RADIUS); this.tombo = 0; this.step += Math.hypot(this.pos.x - ax, this.pos.z - az) * dt;
    // Enroscou: tenta um passo de lado; se não sai do lugar de jeito nenhum, volta por outra janela
    const andou = Math.hypot(this.pos.x - ax, this.pos.z - az) / dt; this.preso = v > 0 && andou < v * 0.2 && dist > 2 ? this.preso + dt : Math.max(0, this.preso - dt * 2);
    if (this.preso > 0.8) { const s = Math.sin(this.semente * 60 + g.tempo * 2) > 0 ? 1 : -1; this.desloca((-z / l) * s * dt * 1.5, (x / l) * s * dt * 1.5); }
    if (this.preso > 7) { this.preso = 0; g.recoloca(this); }
  }
  troca(e) { this.estado = e; this.t = 0; }
  alcanca(p) { return Math.abs(p.pos.y - this.pos.y) < 1.75 && this.map.clear(o.set(this.pos.x, this.pos.y + 1.3, this.pos.z), q.set(p.pos.x, p.pos.y + 1.25, p.pos.z)); }
  livreAte(p) { return Math.abs(p.pos.y - this.pos.y) < 0.5 && this.map.clear(o.set(this.pos.x, this.pos.y + 0.5, this.pos.z), q.set(p.pos.x, p.pos.y + 0.5, p.pos.z), false); }
}

export class Horda extends Game {
  constructor(map, emit, level = 'normal') {
    super(map, emit, level, 'zumbis');
    Object.assign(this, { horda: true, nivel: NIVEL[level] || NIVEL.normal, zumbis: [], orbes: [], itens: [], efeito: { subita: 0, dobro: 0 }, luz: false, tempo: 0, cabecas: 0, ganhos: 0, juntou: 0, meta: 1500, saco: [], cocos: 0, rota: 0, conserta: 0, usava: false, perto: null, faltam: 0, pausa: 0, puxada: 1.5, forja: { estado: 'livre', t: 0, arma: null } });
    map.fechaPortas(); for (const J of map.janelas) { J.tabuas = Z.tabuas; J.livre = 0; }
    this.gente = () => { const l = this.zumbis.filter((z) => z.alive && z.estado === 'caca'); if (this.player.alive) l.push(this.player); return l; };
    this.locais = map.itens.filter((i) => i.tipo === 'caixa');
    this.caixa = { local: this.locais[Math.floor(Math.random() * this.locais.length)], estado: 'fechada', t: 0, premio: null, usos: 0 };
  }
  povoa() {} // aqui os inimigos chegam pelas janelas

  begin() {
    const p = this.player, I = this.map.zones.I;
    p.bebidas = new Set(); p.strip(); p.respawn(I[0].clone().lerp(I[I.length - 1], 0.5), -Math.PI / 2); // de frente para um portão e uma janela
    p.guns = { 2: arma('vento'), 3: arma('faca') }; p.slot = 2; p.last = 3; p.money = this.ganhos = Z.inicio; p.granada = 2; p.vidaMax = Z.vida; p.ferido = 9; p.safe = 0;
    this.phase = 'live'; this.attack = ''; this.time = 0; this.pausa = 4;
    this.map.miraEm(p.pos); this.emit('round');
  }
  proxima() {
    const r = ++this.round, R = r + this.nivel.pressa;
    this.nevoa = r % Z.nevoaACada === 0;
    this.faltam = this.nevoa ? Math.min(26, 3 + r) : quantos(r);
    this.vidaZ = vidaDe(r) * this.nivel.vida * (this.nevoa ? 0.6 : 1);
    this.ritmo = this.nevoa ? Math.max(0.5, 2 - r * 0.1) : Math.max(0.15, 2 * 0.93 ** (r - 1)); this.solta = 1.2;
    this.puxada = clamp(1.6 - R * 0.05, 0.65, 1.7);
    this.brutos = r >= 8 && !this.nevoa ? Math.min(4, 1 + Math.floor((r - 8) / 3)) : 0;
    this.correm = clamp((R - 4) / 6, 0, 0.85); this.trotam = clamp((R - 1) / 4, 0, 1);
    this.saiu = this.pagas = 0;
    if (r > 1) this.player.granada = Math.min(Z.granadas, this.player.granada + 2);
    this.emit('z-rodada', r, this.nevoa ? 'Névoa: só corredores. Aguente até o fim' : { 1: 'Atire, conserte as janelas e junte dinheiro', 3: 'Alguns já vêm depressa', 6: 'Os primeiros corredores se misturaram à horda', 7: 'Zumbis de colete: mire na cabeça', 8: 'Um brutamontes vem aí' }[r] || '');
  }

  // ── Horda ──
  sorteiaTipo() {
    const r = this.round; if (this.nevoa) return 'corredor';
    if (this.brutos && Math.random() < this.brutos / Math.max(1, this.faltam * 0.7)) { this.brutos--; return 'bruto'; }
    const x = Math.random(), s = r >= 7 ? Math.min(0.35, 0.12 + (r - 7) * 0.025) : 0, c = r >= 6 ? Math.min(0.3, 0.08 + (r - 6) * 0.03) : 0;
    return x < s ? 'soldado' : x < s + c ? 'corredor' : 'comum';
  }
  passoDe(tipo) {
    const x = Math.random(), a = (m, n) => m + Math.random() * (n - m);
    if (tipo === 'corredor') return a(4.1, 4.4); if (tipo === 'soldado') return a(2.2, 3.1); if (tipo === 'bruto') return Math.min(3.6, 2.4 + (this.round - 8) * 0.07);
    return x < this.correm ? a(3.6, 4.15) : x < this.correm + (1 - this.correm) * this.trotam ? a(2, 2.8) : a(0.95, 1.4);
  }
  // Eles saem pelas janelas mais perto de você, só das áreas já abertas
  escolheJanela() {
    const l = this.map.janelas.map((J) => [this.map.longe(J.dentro), J]).filter(([k]) => k < 1e9).sort((a, b) => a[0] - b[0]).slice(0, 5).map(([, J]) => [J, this.zumbis.filter((z) => z.alive && z.janela === J && z.estado !== 'caca').length]).sort((a, b) => a[1] - b[1] + (Math.random() - 0.5) * 3);
    return l[0]?.[0];
  }
  surge() {
    const J = this.escolheJanela(); if (!J) return;
    const tipo = this.sorteiaTipo(), z = new Zumbi(this.map, tipo, this.vidaZ, this.passoDe(tipo), J); this.zumbis.push(z); this.faltam--; this.emit('z-surge', z);
  }
  recoloca(z) { const J = this.escolheJanela(); if (!J) return; const n = new Zumbi(this.map, z.tipo, 1, z.passo, J); z.janela = J; z.pos.copy(n.pos); z.yaw = n.yaw; z.vel.set(0, 0, 0); z.troca('brota'); }
  get vivos() { let n = 0; for (const z of this.zumbis) if (z.alive) n++; return n; }

  stepHorda(dt) {
    const p = this.player, L = this.zumbis;
    if (this.pausa > 0) { if ((this.pausa -= dt) <= 0) this.proxima(); }
    else if (this.round && !this.faltam && !this.vivos) { this.pausa = Z.respiro; this.emit('z-limpa', this.round); }
    if (this.pausa <= 0 && this.faltam > 0 && this.phase === 'live' && (this.solta -= dt) <= 0 && this.vivos < Z.vivos) { this.solta = this.ritmo * (0.7 + Math.random() * 0.6); this.surge(); }
    for (const J of this.map.janelas) J.livre -= dt;
    if ((this.rota -= dt) <= 0) { this.rota = 0.18; this.map.miraEm(p.pos); }
    for (const z of L) if (z.alive) z.pensa(dt, this);
    // Ninguém ocupa o mesmo lugar. Cercado, você também é empurrado e fica preso
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (!a.alive || a.estado === 'brota' || a.estado === 'pula') continue;
      for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (!b.alive || b.estado === 'brota' || b.estado === 'pula' || (a.estado === 'caca') !== (b.estado === 'caca')) continue; if (Math.abs(a.pos.y - b.pos.y) > 1.6) continue; const x = a.pos.x - b.pos.x, z = a.pos.z - b.pos.z, m = 0.33 * (a.esc + b.esc), l2 = x * x + z * z; if (l2 > m * m || l2 < 1e-6) continue; const l = Math.sqrt(l2), k = ((m - l) / l) * Math.min(1, dt * 14) * 0.5; a.empurra(x * k, z * k); b.empurra(-x * k, -z * k); }
      if (a.estado !== 'caca' || !p.alive || Math.abs(p.pos.y - a.pos.y) > 0.9) continue; const x = a.pos.x - p.pos.x, z = a.pos.z - p.pos.z, m = 0.36 * a.esc + RADIUS * 0.8, l = Math.hypot(x, z); if (l > m || l < 1e-3) continue; const k = ((m - l) / l) * Math.min(1, dt * 18) * 0.5; a.empurra(x * k, z * k); p.desloca(-x * k, -z * k);
    }
    for (const z of L) if (!z.alive) { z.morto += dt; if (z.estado !== 'brota') z.inerte(dt); }
    this.zumbis = L.filter((z) => z.alive || z.morto < 7);
  }

  // ── Pontos e dano ──
  ganha(n) { n *= this.efeito.dobro > 0 ? 2 : 1; this.player.money += n; this.ganhos += n; this.juntou += n; this.emit('z-pontos', n); }
  gasta(n) { this.player.money -= n; this.emit('z-pontos', -n); }
  fere(z, dmg, part, modo = '', how = '', fim = null) {
    if (!z.alive) return;
    if (this.efeito.subita > 0) dmg = z.tipo === 'bruto' ? dmg * 5 : 1e9;
    if (z.tipo === 'soldado' && part !== 'head' && modo !== 'explosao') dmg *= 0.45;
    z.hp -= dmg; if (z.tipo !== 'bruto') z.atonta = 0.2;
    this.emit('hurt', z, this.player, part, dmg);
    if (z.hp > 0) return this.ganha(Z.pontos.acerto);
    z.fim = fim;
    this.mata(z, part, modo, how);
  }
  mata(z, part, modo, how, paga = true) {
    const p = this.player, cab = part === 'head' && !modo; z.hp = 0; z.alive = false; z.morto = 0;
    z.fallDir = Math.cos(Math.atan2(-(p.pos.x - z.pos.x), -(p.pos.z - z.pos.z)) - z.yaw) > 0 ? -1 : 1; z.explodiu = modo === 'explosao';
    p.kills++; if (cab) this.cabecas++;
    if (paga) this.ganha(z.tipo === 'bruto' ? Z.pontos.bruto : modo === 'explosao' ? Z.pontos.explosao : modo === 'faca' ? Z.pontos.faca : cab ? Z.pontos.cabeca : Z.pontos.corpo);
    this.emit('kill', p, z, how, cab);
    const ultimo = !this.faltam && !this.vivos;
    if (this.nevoa && ultimo) return this.solta1(z.estado === 'caca' ? z.pos : z.janela.dentro, 'municao'); // sempre do lado em que dá para pegar
    if (z.estado !== 'caca' || !paga) return; // item só cai do lado de dentro
    if (z.tipo === 'bruto') this.solta1(z.pos);
    else if (this.saiu < Z.itensPorRodada && (this.juntou >= this.meta || Math.random() < 0.02)) { this.saiu++; this.juntou = 0; this.meta *= 1.14; this.solta1(z.pos); }
  }
  machuca(n, z) {
    const p = this.player; if (!p.alive || p.safe > 0 || this.phase !== 'live') return;
    p.hp -= n; p.ferido = 0; p.slow = Math.max(p.slow, 0.4); this.emit('hurt', p, z || p, 'body', n);
    if (p.hp > 0) return;
    if (p.bebidas.has('coco')) { // a Água de Coco levanta você e joga a horda para trás
      p.bebidas.delete('coco'); p.hp = p.vidaMax; p.safe = 3;
      for (const e of this.zumbis) { const x = e.pos.x - p.pos.x, y = e.pos.z - p.pos.z, l = Math.hypot(x, y); if (e.alive && e.estado === 'caca' && l < 7) { e.atonta = 3; e.golpe = -1; for (let i = 0; i < 8; i++) e.empurra((x / (l || 1)) * 0.25, (y / (l || 1)) * 0.25); } }
      this.emit('z-salvo'); return;
    }
    p.hp = 0; p.alive = false; p.deaths++; p.fall = 0; this.phase = 'fim'; this.time = 3.6; this.emit('z-caiu', z);
  }

  // ── Tiro ──
  fire(f, forte = false) {
    const salvo = f.safe; if (this.phase !== 'live' || !this.gatilho(f, forte)) return false;
    const w = f.weapon; f.eye(o); f.sinceShot = 0; f.safe = salvo; // aqui atirar não cancela a proteção de quem acabou de levantar
    if (w.melee) return this.corta(f, w, forte);
    if (w.orbe) {
      this.direcao(f, f.inaccuracy(), d); this.coice(f);
      const livre = this.map.ray(o, d, 120).dist, pos = o.clone().addScaledVector(d, Math.min(0.7, livre * 0.5)), vel = d.clone();
      if (livre > 1.5) { pos.x += Math.cos(f.yaw) * 0.08; pos.z -= Math.sin(f.yaw) * 0.08; pos.y -= 0.06; vel.copy(o).addScaledVector(d, livre).sub(pos).normalize(); } // sai do cano e vai para onde a mira aponta
      this.orbes.push({ pos, vel: vel.multiplyScalar(40), w, vida: 3 }); this.emit('shot', f, pos.clone(), null); return true;
    }
    const soma = new Map(), n = w.chumbos || 1, abre = f.inaccuracy() + (w.cone || 0) * (1 - 0.35 * f.ads), saidas = [];
    for (let k = 0; k < n; k++) {
      this.direcao(f, abre, d); const muro = this.map.ray(o, d, 150), l = [];
      for (const z of this.zumbis) { if (!z.alive) continue; const h = z.hit(o, d, muro.dist); if (h) l.push([h.dist, z, h.part]); }
      l.sort((a, b) => a[0] - b[0]); const usa = l.slice(0, w.fura || 1); let forca = 1;
      for (const [dist, z, part] of usa) { const s = soma.get(z) || { dano: 0, part, n: 0 }; s.fim = golpe(o.clone().addScaledVector(d, dist), d, empurra(w) * ++s.n * forca); s.dano += w.dmg * forca * w.falloff ** (dist / 1.4) * (part === 'head' ? w.head : part === 'legs' ? 0.75 : 1); if (part === 'head') s.part = part; soma.set(z, s); forca *= 0.75; }
      const parou = usa.length === (w.fura || 1); saidas.push([o.clone().addScaledVector(d, parou ? usa.at(-1)[0] : muro.dist), parou ? null : muro.normal, muro.feito, muro.corpo]); if (!parou && muro.corpo) this.mundo.tiro(muro.corpo, saidas.at(-1)[0], d, empurra(w) * forca);
    }
    this.coice(f); this.emit('shot', f, ...saidas[0]); for (let k = 1; k < saidas.length; k++) this.emit('z-chumbo', f, ...saidas[k]);
    for (const [z, s] of soma) this.fere(z, s.dano, s.part, '', w.name, s.fim);
    return true;
  }
  // Faca perdoa a mira: vale o zumbi mais perto na frente
  corta(f, w, forte) {
    this.direcao(f, 0, d); const muro = this.map.ray(o, d, 2.1); let quem = null, m = 2.1;
    for (const z of this.zumbis) { if (!z.alive || z.estado === 'brota') continue; const x = z.pos.x - f.pos.x, y = z.pos.z - f.pos.z, l = Math.hypot(x, y); if (l < m && (x * d.x + y * d.z) / (l || 1) > 0.72 * Math.hypot(d.x, d.z) && this.map.clear(o, q.set(z.pos.x, z.pos.y + 1.2, z.pos.z))) { m = l; quem = z; } }
    const fim = o.clone().addScaledVector(d, muro.dist); this.emit('shot', f, fim, null); if (quem) this.fere(quem, w.dmg * (forte ? 1.5 : 1), 'body', 'faca', w.name, golpe(q.set(quem.pos.x, quem.pos.y + 1.25, quem.pos.z), d, empurra(w, forte) * 2)); else if (muro.corpo) this.mundo.tiro(muro.corpo, fim, d, empurra(w, forte)); return true;
  }
  /** Facada rápida (V) sem trocar de arma: puxa a faca, corta e devolve a arma */
  facada(p) {
    if (!p.alive || p.volta || (p.slot === 3 && p.cool > 0)) return; if (p.slot !== 3) { p.resta = p.cool; p.volta = p.slot; p.slot = 3; p.reloading = p.ads = 0; p.scoped = false; this.emit('z-facada'); } p.cool = 0; p.tVolta = 0.44; this.fire(p);
  }
  equip(f, slot) { if (f.volta) { if (!f.guns[slot]) return; f.volta = 0; } super.equip(f, slot); }
  estoura(n) {
    for (const z of this.zumbis) { if (!z.alive) continue; q.set(z.pos.x, z.pos.y + 1, z.pos.z); const l = q.distanceTo(n.pos); if (l < 6.5 && this.map.clear(o.copy(n.pos).setY(n.pos.y + 0.2), q, false)) { if (z.estado === 'caca') this.sopra(z, n.pos, l); this.fere(z, (320 + 65 * this.round) * (1 - (l / 6.5) * 0.7), 'body', 'explosao', 'Granada', { p: n.pos.clone(), sopro: true }); } }
    const p = this.player, l = q.set(p.pos.x, p.pos.y + 1, p.pos.z).distanceTo(n.pos); if (p.alive && l < 5 && this.map.clear(o.copy(n.pos).setY(n.pos.y + 0.2), q, false)) { this.sopra(p, n.pos, l); if (p.hp > 1) this.machuca(Math.min(p.hp - 1, 60 * (1 - l / 5)), null); }
    this.mundo.explode(n.pos.x, n.pos.y, n.pos.z);
  }
  stepOrbes(dt) {
    for (const b of this.orbes) {
      const v = b.vel.length(), passo = v * dt; d.copy(b.vel).divideScalar(v); const r = this.map.ray(b.pos, d, passo + 0.05); let l = r.dist < passo + 0.05 ? r.dist : 1e9, quem = null;
      for (const z of this.zumbis) { if (!z.alive) continue; const h = z.hit(b.pos, d, Math.min(l, passo + 0.3)); if (h) { l = h.dist; quem = z; } }
      if (l < 1e9 || (b.vida -= dt) <= 0) {
        b.fim = true; if (l < 1e9) b.pos.addScaledVector(d, Math.max(0, l - 0.08)); this.emit('z-orbe', b.pos); this.mundo.explode(b.pos.x, b.pos.y, b.pos.z, 0.45, 4);
        for (const z of this.zumbis) { if (!z.alive) continue; const k = z === quem ? 0 : q.set(z.pos.x, z.pos.y + 1, z.pos.z).distanceTo(b.pos); if (z === quem || (k < 2.9 && this.map.clear(b.pos, q, false))) this.fere(z, b.w.dmg * (z === quem ? 1 : 0.7 * (1 - (k / 2.9) * 0.6)), 'body', 'explosao', b.w.name, { p: b.pos.clone(), sopro: true }); }
      } else b.pos.addScaledVector(d, passo);
    }
    this.orbes = this.orbes.filter((b) => !b.fim);
  }

  // ── Itens que caem ──
  solta1(pos, tipo) {
    if (!tipo) { if (!this.saco.length) this.saco = Object.keys(ITENS).sort(() => Math.random() - 0.5); tipo = this.saco.pop(); if (tipo === 'carpinteiro' && this.map.janelas.filter((J) => J.tabuas < Z.tabuas).length < 3) tipo = 'municao'; }
    const it = { tipo, pos: new THREE.Vector3(pos.x, this.map.piso(pos.x, pos.y + 0.5, pos.z), pos.z), t: Z.itemDura }; this.itens.push(it); this.emit('z-item', it);
  }
  pega(tipo) {
    const p = this.player;
    if (tipo === 'municao') { for (const g of Object.values(p.guns)) if (g.ammo !== undefined && !g.w.melee) { g.reserve = g.w.reserve; g.ammo = g.w.mag; } p.granada = Z.granadas; p.reloading = 0; }
    if (tipo === 'subita' || tipo === 'dobro') this.efeito[tipo] = Z.efeito;
    if (tipo === 'bomba') { for (const z of this.zumbis) if (z.alive) this.mata(z, 'body', 'explosao', 'Bomba', false); this.ganha(Z.pontos.bomba); }
    if (tipo === 'carpinteiro') { for (const J of this.map.janelas) while (J.tabuas < Z.tabuas) { J.tabuas++; this.emit('z-tabua', J, 1, true); } this.ganha(Z.pontos.carpinteiro); }
    this.emit('z-pega', tipo);
  }
  stepItens(dt) {
    const p = this.player; for (const k in this.efeito) this.efeito[k] = Math.max(0, this.efeito[k] - dt);
    for (const it of this.itens) { it.t -= dt; if (p.alive && Math.hypot(it.pos.x - p.pos.x, it.pos.z - p.pos.z) < 1.1 && Math.abs(it.pos.y - p.pos.y) < 1.5) { it.fim = true; this.pega(it.tipo); } }
    this.itens = this.itens.filter((i) => !i.fim && i.t > 0);
  }

  // ── O que dá para usar com E ──
  acha() {
    const p = this.player, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); let m = 1e9, r = null; if (!p.alive) return null;
    const olha = (x, z) => { const a = x - p.pos.x, b = z - p.pos.z, l = Math.hypot(a, b); return l < 0.5 || (a * fx + b * fz) / l > 0.25; }, vale = (k, max, x, z, it) => { if (k < max && k < m && olha(x, z)) { m = k; r = it; } };
    for (const P of Object.values(this.map.portas)) { if (P.aberta) continue; const b = P.caixa, x = clamp(p.pos.x, b.min.x, b.max.x), z = clamp(p.pos.z, b.min.z, b.max.z); vale(Math.hypot(x - p.pos.x, z - p.pos.z), 1.5, P.pos.x, P.pos.z, { tipo: 'porta', P }); }
    for (const it of this.map.itens) if (it.tipo !== 'caixa' || it === this.caixa.local) vale(Math.hypot(it.uso.x - p.pos.x, it.uso.z - p.pos.z), 1.55, it.parede.x, it.parede.z, it);
    for (const J of this.map.janelas) if (J.tabuas < Z.tabuas) vale(Math.hypot(J.dentro.x - p.pos.x, J.dentro.z - p.pos.z), 1.5, J.c.x, J.c.z, { tipo: 'janela', J });
    return r;
  }
  tem(id) { return Object.values(this.player.guns).find((g) => g?.id === id); }
  /** Texto, preço e se dá para usar agora */
  descreve(it) {
    const p = this.player, B = (t, preco = 0, pode = true) => ({ texto: t, preco, pode: pode && p.money >= preco, falta: pode && p.money < preco });
    if (!it) return null;
    if (it.tipo === 'porta') return B('Abrir passagem', it.P.preco);
    if (it.tipo === 'janela') return { texto: 'Janela quebrada', sub: 'Segure para consertar', solto: true, pode: true, preco: 0 };
    if (it.tipo === 'gerador') return this.luz ? null : B('Ligar o gerador');
    if (it.tipo === 'granada') return p.granada >= Z.granadas ? B('Granadas completas', 0, false) : B('Granadas', it.preco);
    if (it.tipo === 'arma') { const g = this.tem(it.id); if (!g && this.forja.arma?.id === it.id) return B(`${WEAPONS[it.id].name}: a sua está na forja`, 0, false); if (!g) return B(WEAPONS[it.id].name, it.preco); return g.reserve >= g.w.reserve ? B('Munição completa', 0, false) : B(`Munição para ${g.w.name}`, g.nivel ? Z.municaoForjada : Math.ceil(it.preco / 20) * 10); }
    if (it.tipo === 'bebida') { const b = BEBIDAS[it.id]; if (!this.luz && !b.semLuz) return B(`${b.nome}: falta ligar o gerador`, 0, false); if (p.bebidas.has(it.id)) return B(`${b.nome}: você já tomou`, 0, false); if (it.id === 'coco' && this.cocos >= b.vezes) return B('Água de Coco: acabou', 0, false); return { ...B(b.nome, b.preco), sub: b.efeito }; }
    if (it.tipo === 'caixa') { const c = this.caixa; return c.estado === 'fechada' ? { ...B('Caixa Surpresa', Z.caixa), sub: 'Uma arma sorteada' } : c.estado === 'pronta' ? B(`Pegar ${WEAPONS[c.premio].name}`) : null; }
    if (it.tipo === 'forja') { const F = this.forja, g = p.gun; if (!this.luz) return B('Forja: falta ligar o gerador', 0, false); if (F.estado === 'pronta') return B(`Pegar ${F.arma.w.name}`); if (F.estado !== 'livre') return null; if (g.w.melee) return B('Forja: segure a arma que quer evoluir', 0, false); if (g.nivel >= 3) return B(`${g.w.name} já está no máximo`, 0, false); return { ...B(`Evoluir ${g.w.name} para ${FORJADAS[g.id][g.nivel]}`, Z.forja[g.nivel]), sub: 'Mais dano, pente e munição' }; }
    return null;
  }
  usa(it) {
    const p = this.player, D = this.descreve(it); if (!D || it.tipo === 'janela') return false;
    if (!D.pode) { this.emit('z-nega', D); return false; }
    if (D.preco) this.gasta(D.preco);
    if (it.tipo === 'porta') { this.map.abrePorta(it.P.id); this.map.miraEm(p.pos); this.emit('z-porta', it.P); }
    if (it.tipo === 'gerador') { this.luz = true; this.emit('z-luz', it); }
    if (it.tipo === 'granada') { p.granada = Z.granadas; this.emit('z-compra'); }
    if (it.tipo === 'arma') { const g = this.tem(it.id); if (g) { g.reserve = g.w.reserve; this.emit('z-compra'); } else this.recebe(arma(it.id, 0, p.bebidas)); }
    if (it.tipo === 'bebida') { p.bebidas.add(it.id); if (it.id === 'coco') this.cocos++; if (it.id === 'ferro') { p.vidaMax = Z.vidaFerro; p.hp = Z.vidaFerro; } if (it.id === 'caldo') p.folego = 1.14; for (const g of Object.values(p.guns)) g.w = numeros(g.id, g.nivel, p.bebidas); if (this.forja.arma) this.forja.arma.w = numeros(this.forja.arma.id, this.forja.arma.nivel, p.bebidas); p.cool = Math.max(p.cool, 0.9); this.emit('z-bebida', it.id); }
    if (it.tipo === 'caixa') { const c = this.caixa; if (c.estado === 'fechada') { c.usos++; c.t = 0; c.pato = c.usos > 3 && Math.random() < 0.18 + (c.usos - 4) * 0.12; c.premio = this.sorteiaArma(); c.estado = 'girando'; this.emit('z-caixa', 'abre'); } else { const g = arma(c.premio, 0, p.bebidas); c.estado = 'fechada'; this.recebe(g); this.emit('z-caixa', 'fecha'); } }
    if (it.tipo === 'forja') { const F = this.forja; if (F.estado === 'livre') { const g = p.gun, s = p.slot; F.arma = arma(g.id, g.nivel + 1, p.bebidas); F.antes = g; F.t = 0; F.estado = 'forjando'; delete p.guns[s]; const outra = p.guns[1] ? 1 : p.guns[2] ? 2 : 3; this.equip(p, outra); this.emit('z-forja', 'entra'); } else { const g = F.arma; F.arma = null; F.estado = 'livre'; this.recebe(g); this.emit('z-forja', 'sai'); } }
    return true;
  }
  sorteiaArma() { const l = Object.entries(SORTE).filter(([id]) => !this.tem(id) && this.forja.arma?.id !== id); let x = Math.random() * l.reduce((s, [, n]) => s + n, 0); for (const [id, n] of l) if ((x -= n) <= 0) return id; return l[0][0]; }
  // Você leva duas armas e a faca: a nova ocupa o lugar vago ou o da arma na mão. Se já tem uma igual, fica com a melhor das duas, cheia
  recebe(g) {
    const p = this.player, igual = [1, 2].find((k) => p.guns[k]?.id === g.id); if (igual && p.guns[igual].nivel > g.nivel) { const a = p.guns[igual]; a.ammo = a.w.mag; a.reserve = a.w.reserve; g = a; }
    const s = igual || (!p.guns[1] ? 1 : !p.guns[2] ? 2 : p.slot !== 3 ? p.slot : p.last === 2 ? 2 : 1); if (p.slot !== s) p.last = p.slot; p.volta = 0; p.guns[s] = g; p.slot = s; p.cool = 0.5; p.reloading = p.pronta = p.ads = p.shots = 0; p.scoped = false; this.emit('equip');
  }
  stepUso(dt, usa) {
    const p = this.player, it = (this.perto = this.phase === 'live' ? this.acha() : null), J = it?.tipo === 'janela' ? it.J : null;
    if (usa && !this.usava && it && !J) this.usa(it);
    this.usava = usa;
    if (!usa || !J || this.zumbis.some((z) => z.alive && z.janela === J && z.estado === 'pula')) this.conserta = 0;
    else if ((this.conserta += dt) >= Z.conserto * (p.bebidas.has('mate') ? 0.5 : 1)) { this.conserta = 0; J.tabuas++; this.emit('z-tabua', J, 1); if (this.pagas < Math.min(490, 40 + 50 * (this.round - 1))) { this.pagas += Z.pontos.tabua; this.ganha(Z.pontos.tabua); } }
    const c = this.caixa, F = this.forja; c.t += dt; F.t += dt;
    if (c.estado === 'girando' && c.t > 3.6) { c.t = 0; if (c.pato) { c.estado = 'pato'; p.money += Z.caixa; this.emit('z-caixa', 'pato'); } else { c.estado = 'pronta'; this.emit('z-caixa', 'pronta'); } }
    else if (c.estado === 'pronta' && c.t > 10) { c.estado = 'fechada'; this.emit('z-caixa', 'fecha'); }
    else if (c.estado === 'pato' && c.t > 3.4) { const l = this.locais.filter((i) => i !== c.local); c.local = l[Math.floor(Math.random() * l.length)]; c.estado = 'fechada'; c.usos = 0; this.emit('z-caixa', 'mudou'); }
    if (F.estado === 'forjando' && F.t > 3.4) { F.estado = 'pronta'; F.t = 0; this.emit('z-forja', 'pronta'); }
  }

  queda(f) { const v = f.tombo; f.tombo = 0; if (v > 7.6 && f.alive) this.machuca((v - 7.6) * 24, null); }
  marca() { super.marca(); for (const z of this.zumbis) z.marca(); }
  mostra(alfa) { super.mostra(alfa); for (const z of this.zumbis) z.mostra(alfa); }
  step(dt, usa = false) {
    if (this.phase === 'done') return;
    const p = this.player; this.tempo += dt;
    if (this.phase === 'fim') { p.fall = Math.min(1, p.fall + dt * 1.6); if ((this.time -= dt) <= 0) { this.phase = 'done'; this.emit('over'); return; } }
    this.stepArmas(dt); p.ferido += dt;
    if (p.alive && p.ferido > Z.cura && p.hp < p.vidaMax) p.hp = Math.min(p.vidaMax, p.hp + dt * p.vidaMax * 0.7);
    if (p.volta && (p.tVolta -= dt) <= 0) { const s = p.volta; p.volta = 0; if (p.guns[s]) { p.slot = s; p.cool = Math.max(0.16, p.resta - 0.44); p.pronta = p.shots = 0; this.emit('z-guarda'); /* o intervalo da arma continua contando: a faca não acelera o tiro */ } }
    this.stepHorda(dt); this.stepNades(dt); this.stepFisica(dt); this.stepOrbes(dt); this.stepItens(dt); this.stepUso(dt, usa);
  }
}
