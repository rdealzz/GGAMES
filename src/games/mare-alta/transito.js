import * as THREE from 'three';
import { clamp, damp, rng, wrapAngle } from '../../shared/util.js';
import { CARS } from './cars.js';
import { buildCar } from './carModel.js';
import { CarBody, MEIO, corpoDe } from './physics.js';
import { Piloto } from './piloto.js';

// ─────────────────────────────────────────────────────────────
//  TRÂNSITO: carros que rodam pela cidade e carros parados na rua.
//  Só existem perto do jogador; quem fica longe demais renasce noutra esquina.
// ─────────────────────────────────────────────────────────────
const PERTO = 90, LONGE = 260, COMUNS = ['#e6e8ea', '#c4c6c9', '#0c0d10', '#5b6066', '#1f2f4d', '#7a1a1c', '#8a8172'];
const DIST = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const caixa = (o, x, z, h, W = MEIO.w, L = MEIO.l) => { o.carro = true; o.x = x; o.z = z; o.hw = W; o.hd = L; o.s = Math.sin(h); o.c = Math.cos(h); o.alto = W < 0.6 ? 1.1 : W > 1.05 ? 1.95 : 1.62; return o; };
export const caixaDe = (o, b, x = b.pos.x, z = b.pos.z, h = b.heading) => caixa(o, x, z, h, b.meiaW, b.meiaL);

export class Transito {
  constructor(world, scene, { rodando = 9, parados = 10, evita = [] } = {}) {
    Object.assign(this, { world, scene, ativo: true, evita });
    this.R = rng(31); this.nos = world.grafo(); this.carros = []; this.parados = []; this.fila = [];
    const pick = (a) => a[Math.floor(this.R() * a.length)];
    const S4 = CARS.filter((c) => !c.moto), S2 = CARS.filter((c) => c.moto); let nm = 1;
    const cria = (i, moto) => { const spec = moto ? S2[(nm += 5) % S2.length] : S4[(i * 2 + (i >> 1)) % S4.length], cor = !moto && this.R() < 0.75 ? pick(COMUNS) : pick(spec.colors), m = buildCar(spec, { cor, asa: spec.asa === 'gt' ? 'nenhum' : undefined }, { px: 200, perto: 15 }); m.group.visible = false; scene.add(m.group); if (moto === 2) { m.piloto = new Piloto(null, 'longe', [cor, '#15171a']); m.shell.add(m.piloto.b.root); } return corpoDe(spec, m, world); };
    for (let i = 0; i < rodando; i++) this.fila.push(() => { const b = cria(i, i % 4 === 2 ? 2 : 0); b.vez = i; this.carros.push({ b, vez: i, box: {}, v: 0, espera: 0, batido: 0, buzina: 0, vivo: false }); });
    for (let i = 0; i < parados; i++) this.fila.push(() => { const b = cria(i + 4, i % 5 === 3 ? 1 : 0); this.parados.push({ b, box: null, vaga: null }); });
    this.vagas = this.marcarVagas();
  }
  // Monta um carro por vez, para não travar a abertura
  preparar() { const f = this.fila.shift(); f?.(); return this.fila.length; }

  marcarVagas() {
    const w = this.world, out = [], R = rng(9), casas = Object.values(w.lugares.casas).flatMap((c) => [c.rua, c.vaga, ...c.vagas]);
    for (const r of w.ruas) {
      const orla = r.tipo === 14; if (!(r.bairro && !r.av) && !orla) continue;
      for (let i = 14; i < r.pts.length - 14; i += R() < 0.45 ? 4 : 7 + Math.floor(R() * 9)) {
        const p = r.pts[i], q = r.pts[i + 1], h = Math.atan2(q.x - p.x, q.z - p.z), off = r.half - 1.05, x = p.x - Math.cos(h) * off, z = p.z + Math.sin(h) * off;
        if (orla && Math.abs(p.x) > 900) continue;
        if (this.nos.some((n) => n.r !== r && Math.hypot(n.x - p.x, n.z - p.z) < 13) || casas.some((c) => Math.hypot(c.x - x, c.z - z) < 9)) continue;
        if ([...w.near(x, z)].some((o) => Math.hypot(o.x - x, o.z - z) < 2.4 + (o.r || 0) && o.r !== undefined && o.r > 0.5)) continue;
        out.push({ x, z, h });
      }
    }
    return out;
  }
  lado(r) { return r.half < 5 ? 1.3 : r.half < 6 ? 2.5 : r.tipo === 15 ? (this.R() < 0.5 ? 2.7 : 6.3) : r.tipo === 14 ? 2.5 : 3.1; }

  nascer(c, foco, cam, inicio) {
    const N = this.nos;
    for (let k = 0; k < 24; k++) {
      const i = Math.floor(this.R() * N.length), n = N[i], d = DIST(n, foco); if (d > LONGE * 0.85 || d < (inicio ? 26 : 130) || !n.v.length) continue;
      const j = n.v[Math.floor(this.R() * n.v.length)][0]; if (N[j].r !== n.r) continue;
      if (this.carros.some((o) => o.vivo && DIST(o.b.pos, n) < 22)) continue;
      if (!inicio && cam) { const a = Math.atan2(n.x - cam.x, n.z - cam.z); if (Math.abs(wrapAngle(a - cam.h)) < 0.7 && d < 190) continue; }
      c.lado = this.lado(n.r); c.cam = [i, j]; c.pts = []; this.esticar(c); const p = c.pts[0], q = c.pts[1];
      c.b.place(p.x, p.z, Math.atan2(q.x - p.x, q.z - p.z)); c.v = 6; c.vivo = true; c.batido = c.espera = 0; c.b.model.group.visible = true; return;
    }
  }
  // Decide as próximas esquinas e desenha o caminho pela mão direita
  esticar(c) {
    const N = this.nos;
    while (c.pts.length < 14) {
      const [a, b] = c.cam.slice(-2), A = N[a], B = N[b], dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1;
      let op = B.v.map((v) => v[0]).filter((v) => v !== a && DIST(N[v], A) > 1);
      const reto = op.filter((v) => N[v].r === B.r), vira = op.filter((v) => N[v].r !== B.r);
      let prox;
      if (A.r !== B.r) { const s = op.filter((v) => N[v].r === B.r); prox = s.length ? s[Math.floor(this.R() * s.length)] : op[0]; } // acabou de entrar na rua nova: escolhe o sentido
      else if (vira.length && (!reto.length || this.R() < 0.28)) prox = vira[Math.floor(this.R() * vira.length)];
      else prox = reto[0] ?? op[0];
      if (prox === undefined) prox = a;
      if (A.r === B.r) { if (B.r !== c.rua) { c.rua = B.r; c.lado = this.lado(B.r); } c.pts.push({ x: B.x - (dz / l) * c.lado, z: B.z + (dx / l) * c.lado, r: B.r }); }
      c.cam.push(prox); if (c.cam.length > 6) c.cam.shift();
    }
  }

  // Alguém na frente? Devolve a distância livre
  livre(c, outros) {
    const b = c.b, s = Math.sin(b.heading), k = Math.cos(b.heading); let m = 99, quem = null;
    for (const o of outros) {
      if (o === b) continue; const p = o.pos || o;
      // Agora e daqui a pouco: numa esquina, quem tem número maior dá a vez
      for (let q = 0; q < 2; q++) {
        if (q && !(o.vel && Math.abs(o.speed) > 1.5 && (o.vez ?? -1) < c.vez && Math.abs(Math.cos(o.heading - b.heading)) < 0.8)) break;
        const dx = p.x + (q ? o.vel.x * 0.9 : 0) - b.pos.x, dz = p.z + (q ? o.vel.z * 0.9 : 0) - b.pos.z, f = dx * s + dz * k, l = dx * k - dz * s; if (f < 0.5 || f > 34) continue;
        const largura = o.pos ? 1.9 : 1.35, desvio = l - Math.sin(b.steer) * f * 0.25; if (Math.abs(desvio) < largura + f * 0.012 && f < m) { m = f; quem = o; }
      }
    }
    return [m, quem];
  }
  update(dt, foco, { jogador, parado, pessoas = [], cam, audio } = {}) {
    const w = this.world; w.moveis.length = 0; const seu = jogador || parado;
    // O jogador apareceu noutro lugar (voltou para a pista, trocou de rua): quem estava ali some
    if (seu) { const p = seu.pos, u = (this.ultima ??= { x: 1e9, z: 0 }); if (Math.hypot(p.x - u.x, p.z - u.z) > 12 + Math.abs(seu.speed) * dt * 2) { for (const c of this.carros) if (c.vivo && DIST(c.b.pos, p) < 14) { c.vivo = false; c.b.model.group.visible = false; } for (const q of this.parados) if (q.vaga && DIST(q.vaga, p) < 5.5) this.liberar(q); } u.x = p.x; u.z = p.z; }
    if (!this.ativo) return;
    const corpos = [seu, ...this.carros.filter((c) => c.vivo).map((c) => c.b)].filter(Boolean), outros = [...corpos, ...pessoas];
    for (const c of this.carros) {
      if (!c.vivo) { this.nascer(c, foco, cam, !this.passou); continue; }
      const b = c.b, d = DIST(b.pos, foco); if (d > LONGE) { c.vivo = false; b.model.group.visible = false; continue; }
      if (c.batido > 0) { // levou uma batida: escorrega e depois segue viagem
        c.batido -= dt; const k = Math.exp(-2.4 * dt); b.vel.x *= k; b.vel.z *= k; b.pos.x += b.vel.x * dt; b.pos.z += b.vel.z * dt; w.livra(b.pos, 1.1, null); b.heading = wrapAngle(b.heading + b.tranco * dt); b.tranco *= Math.exp(-3 * dt); c.v = 0; b.speed = 0;
      } else {
        this.esticar(c);
        while (c.pts.length > 3 && DIST(c.pts[0], b.pos) < 4.5 + c.v * 0.42) c.pts.shift();
        const alvo = c.pts[0], dif = wrapAngle(Math.atan2(alvo.x - b.pos.x, alvo.z - b.pos.z) - b.heading);
        const a1 = Math.atan2(c.pts[1].x - alvo.x, c.pts[1].z - alvo.z), a2 = Math.atan2(c.pts[2].x - c.pts[1].x, c.pts[2].z - c.pts[1].z), curva = Math.max(Math.abs(dif), Math.abs(wrapAngle(a1 - b.heading)), Math.abs(wrapAngle(a2 - a1)) * 0.8);
        let quer = { 13: 8.5, 14: 13.5, 15: 23, 16: 13 }[alvo.r.tipo] || 9; quer = Math.min(quer, clamp(13 - curva * 10, 3.6, 30));
        const [liv, quem] = this.livre(c, outros); if (liv < 30) quer = Math.min(quer, Math.max(0, (liv - (quem.pos ? 6.4 : 4.6)) * 0.75));
        if (quer < 0.4) { c.espera += dt; if (quem && quem === jogador && c.espera > 2.5 && (c.buzina -= dt) <= 0) { c.buzina = 2.5 + this.R() * 3; if (audio && d < 60) for (const f of [370, 466]) audio.tone({ freq: f, dur: 0.35, type: 'square', gain: 0.07 * (1 - d / 60) }); } if (c.espera > 7 && quem !== seu) { if (d > 70) { c.vivo = false; b.model.group.visible = false; continue; } quer = 2.5; } } else c.espera = Math.max(0, c.espera - dt * 2);
        b.braking = quer < c.v - 0.6; c.v = quer < c.v ? Math.max(quer, c.v - 8.5 * dt) : Math.min(quer, c.v + 3.2 * dt);
        b.steer = damp(b.steer, clamp(dif * 1.4, -0.6, 0.6), 7, dt); b.yawRate = clamp((c.v / b.base) * Math.tan(b.steer), -1.6, 1.6); b.heading = wrapAngle(b.heading + b.yawRate * dt);
        b.vel.set(Math.sin(b.heading) * c.v, 0, Math.cos(b.heading) * c.v); b.accel = (c.v - b.speed) / Math.max(dt, 1e-3) * 0.3; b.speed = c.v; b.pos.x += b.vel.x * dt; b.pos.z += b.vel.z * dt;
        if (Math.abs(dif) > 2.4) { c.vivo = false; b.model.group.visible = false; continue; } // perdeu o caminho
      }
      b.pos.y = w.ground(b.pos.x, b.pos.z); b.surface = 'road'; b.onGround = true;
      if (seu && DIST(seu.pos, b.pos) < 6) { const antes = b.impact; b.impact = 0; const vx = b.vel.x, vz = b.vel.z; if (CarBody.collide(seu, b, jogador ? 1 : 0, 1)) { if (Math.hypot(b.vel.x - vx, b.vel.z - vz) > 1.2) c.batido = Math.min(3, 1 + b.impact * 2.5); else c.v = Math.min(c.v, 1.5); } b.impact = Math.max(antes * 0.9, b.impact); }
      for (const q of this.carros) { // entre eles também: encostou, separa e quem vem atrás freia
        if (q === c || !q.vivo || DIST(q.b.pos, b.pos) > 6) continue; if (!CarBody.collide(b, q.b)) continue; const f = (q.b.pos.x - b.pos.x) * Math.sin(b.heading) + (q.b.pos.z - b.pos.z) * Math.cos(b.heading); (f > 0 ? c : q).v *= 0.3; b.tranco = q.b.tranco = b.impact = q.b.impact = 0;
      }
      if (d < PERTO * 1.6 || (this.quadro + this.carros.indexOf(c)) % 3 === 0) b.updateModel(d < PERTO * 1.6 ? dt : dt * 3);
      else b.model.group.position.set(b.pos.x, b.pos.y + 0.075, b.pos.z);
      w.moveis.push(caixaDe(c.box, b));
    }
    this.passou = this.passou || (this.carros.length > 0 && !this.fila.length); this.quadro = (this.quadro || 0) + 1;
    if (this.quadro % 20 === 0 || !this.arrumou) this.estacionar(foco);
  }
  liberar(p) { const S = this.world.soltos, k = p.box ? S.indexOf(p.box) : -1; if (k >= 0) S.splice(k, 1); p.box = p.vaga = null; p.b.model.group.visible = false; }
  // Cada carro parado ocupa a vaga livre mais perto do jogador
  estacionar(foco) {
    this.arrumou = !this.fila.length; const w = this.world, usa = new Set(this.parados.map((p) => p.vaga).filter(Boolean));
    const perto = this.vagas.filter((v) => !usa.has(v) && DIST(v, foco) < 150 && !(this.rota && this.rota(v))).sort((a, b) => DIST(a, foco) - DIST(b, foco));
    for (const p of this.parados) {
      if (p.vaga && DIST(p.vaga, foco) < 175) continue;
      this.liberar(p);
      const k = perto.findIndex((v) => (!this.arrumou || DIST(v, foco) > 70 || this.quadro < 40)); if (k < 0) continue; const v = perto.splice(k, 1)[0]; if (this.ultima && DIST(v, this.ultima) < 6 || this.carros.some((c) => c.vivo && DIST(c.b.pos, v) < 5)) continue;
      p.vaga = v; p.b.place(v.x, v.z, v.h); p.b.model.group.visible = true; w.soltos.push((p.box = caixaDe({}, p.b, v.x, v.z, v.h)));
    }
  }
  // Em corrida a pista fica só para os pilotos
  corrida(rota) {
    this.ativo = !rota; this.rota = rota ? (v) => { for (let d = 0; d < rota.length; d += 12) { const p = rota.at(d); if (Math.hypot(p.x - v.x, p.z - v.z) < 14) return true; } return false; } : null;
    for (const c of this.carros) if (rota) { c.vivo = false; c.b.model.group.visible = false; } this.world.moveis.length = 0; this.passou = false; this.quadro = 0;
    if (rota) for (const p of this.parados) if (p.vaga && this.rota(p.vaga)) this.liberar(p);
  }
}
