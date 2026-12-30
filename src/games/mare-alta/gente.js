import * as THREE from 'three';
import { Boneco, sortear } from '../../animation/boneco.js';
import { clamp, damp, lerp, rng, wrapAngle } from '../../core/util.js';
import { RECUO, costa } from './mapa.js';

// ─────────────────────────────────────────────────────────────
//  GENTE NA RUA: moradores e banhistas em volta do jogador.
//  Quem fica longe reaparece em outro lugar, com outra coisa para fazer.
// ─────────────────────────────────────────────────────────────
const LONGE = 125, D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export class Gente {
  constructor(world, scene, { cidade = 10, praia = 8 } = {}) {
    Object.assign(this, { world, scene, todos: [], fila: [], quadro: 0 }); this.R = rng(1234); this.ocupados = new Set();
    for (let i = 0; i < cidade + praia; i++) this.fila.push(() => {
      const naPraia = i % 2 === 1 && i < praia * 2, b = new Boneco(sortear(this.R, naPraia), 'dois'); b.root.visible = false; scene.add(b.root);
      this.todos.push({ b, naPraia, pos: v3(0, 0, 0), h: 0, v: 0, vivo: false, s: { modo: 'pe', vel: 0, chao: true, olhar: 0 }, foge: 0 });
    });
  }
  preparar() { this.fila.shift()?.(); return this.fila.length; }
  get posicoes() { return (this.lista ??= []); }

  // Escolhe o que a pessoa vai fazer, num raio em volta do jogador
  nascer(p, foco, cam, inicio) {
    const w = this.world, R = this.R, min = inicio ? 7 : 55, serve = (x, z) => { const d = Math.hypot(x - foco.x, z - foco.z); if (d < min || d > LONGE * 0.9) return false; if (!inicio && cam && d < 95) { if (Math.abs(wrapAngle(Math.atan2(x - cam.x, z - cam.z) - cam.h)) < 0.75) return false; } return true; };
    const poe = (x, z, h) => { p.pos.set(x, w.ground(x, z), z); p.h = h; p.v = 0; p.vivo = true; p.foge = p.preso = 0; p.b.root.visible = true; p.s = { modo: 'pe', vel: 0, chao: true, olhar: 0 }; };
    const senta = (tipos) => { const L = w.pontos.filter((q) => tipos.includes(q.t) && !this.ocupados.has(q) && serve(q.x, q.z)); if (!L.length) return false; const q = L[Math.floor(R() * L.length)]; this.ocupados.add(q); p.lugar = q; poe(q.x, q.z, q.h); p.faz = q.t === 'toalha' ? 'deita' : 'senta'; Object.assign(p.s, { modo: p.faz, assento: q.a, reclina: q.t === 'cadeira' ? 0.38 : 0.08, fone: q.t !== 'cadeira' && R() < 0.3 }); return true; };
    p.lugar = p.par = null; const r = R();
    if (p.naPraia) {
      if (r < 0.34 && senta(['toalha'])) return; if (r < 0.62 && senta(['cadeira'])) return;
      for (let k = 0; k < 12; k++) { const x = foco.x + (R() - 0.5) * 210, z = costa(x) - (R() < 0.5 ? 5 + R() * 9 : 20 + R() * 34); if (!serve(x, z) || Math.abs(x) > 900) continue; const s = R() < 0.5 ? 1 : -1; poe(x, z, s * 1.57); p.faz = 'areia'; p.dir = s; p.agua = costa(x) - z; p.passo = R() < 0.2 ? 2.9 : 0.95 + R() * 0.35; return; }
      return;
    }
    if (r < 0.3 && senta(['mesa', 'banco'])) return;
    if (r < 0.62) for (let k = 0; k < 8; k++) { const x = foco.x + (R() - 0.5) * 210, fundo = 64 + R() * 11, z = costa(x) - fundo; if (!serve(x, z) || Math.abs(x) > 930) continue; const s = R() < 0.5 ? 1 : -1; poe(x, z, s * 1.57); p.faz = 'calcadao'; p.dir = s; p.agua = fundo; p.passo = R() < 0.3 ? 2.9 + R() * 0.5 : 1.05 + R() * 0.4; return; }
    for (let k = 0; k < 14; k++) { // volta no quarteirão
      const q = w.quadras[Math.floor(R() * w.quadras.length)], b = q.j >= 4 ? 2.3 : 1.55, C = [[q.x0 + b, q.z0 + b], [q.x1 - b, q.z0 + b], [q.x1 - b, w.fundoQuadra(q, q.x1 - b) - b], [q.x0 + b, w.fundoQuadra(q, q.x0 + b) - b]];
      const i = Math.floor(R() * 4), t = R(), A = C[i], B = C[(i + 1) % 4], x = lerp(A[0], B[0], t), z = lerp(A[1], B[1], t); if (!serve(x, z)) continue;
      const s = R() < 0.5 ? 1 : -1; poe(x, z, 0); p.cantos = C; p.vai = s > 0 ? (i + 1) % 4 : i; p.dir = s; p.faz = 'calcada'; p.passo = 1 + R() * 0.45; p.h = Math.atan2(C[p.vai][0] - x, C[p.vai][1] - z);
      // às vezes duas pessoas param para conversar
      if (R() < 0.35) { const o = this.todos.find((o) => o !== p && !o.vivo && !o.naPraia); if (o) { const a = R() * 6.28, X = x + Math.sin(a) * 0.95, Z = z + Math.cos(a) * 0.95; p.faz = 'conversa'; p.h = a; poe.call(null, x, z, a); p.faz = 'conversa'; o.pos.set(X, w.ground(X, Z), Z); Object.assign(o, { h: a + Math.PI, v: 0, vivo: true, foge: 0, preso: 0, faz: 'conversa', par: p, lugar: null, s: { modo: 'pe', vel: 0, chao: true, olhar: 0 } }); o.b.root.visible = true; p.par = o; p.fala = 0; } }
      return;
    }
  }
  solta(p) { p.vivo = false; p.b.root.visible = false; if (p.lugar) this.ocupados.delete(p.lugar); p.lugar = null; if (p.par) { p.par.par = null; if (p.par.faz === 'conversa') p.par.faz = 'para'; p.par = null; } }

  update(dt, foco, { carros = [], jogador, cam } = {}) {
    const w = this.world; this.quadro++; const inicio = !this.passou; if (!this.fila.length && this.todos.length) this.passou = true;
    this.lista = [];
    this.todos.forEach((p, i) => {
      if (!p.vivo) { if (inicio || (this.quadro + i) % 12 === 0) this.nascer(p, foco, cam, inicio); return; }
      const d = D(p.pos, foco); if (d > LONGE) { this.solta(p); return; }
      if (p.faz !== 'senta' && p.faz !== 'deita') {
        // Carro vindo rápido na direção da pessoa: ela corre para o lado
        for (const c of carros) {
          const vx = c.vel.x, vz = c.vel.z, vel = Math.hypot(vx, vz), dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z, dist = Math.hypot(dx, dz);
          if (dist < 2.1) { const k = dist || 1; p.pos.x += (dx / k) * (2.15 - dist); p.pos.z += (dz / k) * (2.15 - dist); p.foge = Math.max(p.foge, 0.6); } // nunca é atropelada: pula para fora
          if (vel < 3 || dist > 5 + vel * 0.9) continue; const f = (dx * vx + dz * vz) / vel, l = (dx * vz - dz * vx) / vel;
          if (f > 0 && Math.abs(l) < 2.3) { p.foge = 0.9; const s = l >= 0 ? 1 : -1; p.hf = Math.atan2((vz / vel) * s, (-vx / vel) * s); }
        }
        let quer = 0, h = p.h;
        if (p.foge > 0) { p.foge -= dt; quer = 4.6; h = p.hf ?? p.h; if (p.foge <= 0 && p.faz === 'conversa') { if (p.par) { p.par.par = null; p.par.faz = 'para'; } p.par = null; p.faz = 'para'; } }
        else if (p.faz === 'calcada') { const c = p.cantos[p.vai]; if (Math.hypot(c[0] - p.pos.x, c[1] - p.pos.z) < 1.1) p.vai = (p.vai + p.dir + 4) % 4; const k = p.cantos[p.vai]; h = Math.atan2(k[0] - p.pos.x, k[1] - p.pos.z); quer = p.passo; }
        else if (p.faz === 'calcadao' || p.faz === 'areia') { const x = p.pos.x + p.dir * 4; if (Math.abs(x) > 920) p.dir *= -1; h = Math.atan2(p.dir * 4, costa(p.pos.x + p.dir * 4) - p.agua - p.pos.z); quer = p.passo; }
        else if (p.faz === 'para') { p.parou = (p.parou || 0) + dt; }
        p.v = damp(p.v, quer, 5, dt); const giro = wrapAngle(h - p.h); if (quer) p.h = wrapAngle(p.h + clamp(giro, -4.5 * dt, 4.5 * dt)); p.s.curva = giro; p.s.vel = p.v;
        if (p.v > 0.05) {
          const ox = p.pos.x, oz = p.pos.z; p.pos.x += Math.sin(p.h) * p.v * dt; p.pos.z += Math.cos(p.h) * p.v * dt;
          if (d < 70) { const e = w.livra(p.pos, 0.3); if (e > 0 && p.foge <= 0) { p.h += dt * 2.4 * p.dir; if (Math.hypot(p.pos.x - ox, p.pos.z - oz) < p.v * dt * 0.35) { if ((p.preso += dt) > 1.4) { p.preso = 0; p.dir *= -1; if (p.faz === 'calcada') p.vai = (p.vai + p.dir + 4) % 4; } } else p.preso = 0; } }
          if (p.faz !== 'areia' && p.foge <= 0 && w.surface(p.pos.x, p.pos.z) === 'grass' && p.faz === 'calcadao') p.dir *= -1;
          const y = w.ground(p.pos.x, p.pos.z); p.pos.y = damp(p.pos.y, y, 14, dt); if (Math.abs(p.pos.y - y) > 0.6) p.pos.y = y;
        }
        // Olha para o jogador quando ele chega perto
        if (jogador) { const q = D(jogador, p.pos), a = wrapAngle(Math.atan2(jogador.x - p.pos.x, jogador.z - p.pos.z) - p.h); p.s.olhar = damp(p.s.olhar || 0, q < 4 && Math.abs(a) < 1.5 ? a : 0, 4, dt); }
        if (p.faz === 'conversa' && p.fala !== undefined) { p.fala += dt; const eu = p.fala % 6 < 3; p.s.fala = eu; if (p.par) p.par.s.fala = !eu; const g = Math.max(0, Math.sin(p.b.t * 2.1)) * 0.8, q = eu ? p : p.par, o = eu ? p.par : p; if (q) q.s.braco = { R: { p: v3(-0.16, -0.16, 0.3), k: g, d: v3(0.1, 0.35, 0.9), o: v3(-0.6, 0.5, -0.4) } }; if (o) o.s.braco = null; }
      }
      const b = p.b, perto = d < 45; b.root.position.copy(p.pos); if (p.faz === 'senta' || p.faz === 'deita') b.root.position.y = w.ground(p.pos.x, p.pos.z); b.root.rotation.set(0, p.h, 0);
      const dc = cam ? Math.hypot(cam.x - p.pos.x, cam.z - p.pos.z) : d; b.lod(dc);
      const parado = p.faz === 'senta' || p.faz === 'deita'; p.acum = (p.acum || 0) + dt; if (perto ? !parado || this.quadro % 2 === i % 2 : this.quadro % (parado ? 6 : 3) === i % 3) { b.update(p.acum, p.s); p.acum = 0; }
      for (const m of [b.perto, b.longe]) m.castShadow = d < 70;
      if (!parado) this.lista.push(p.pos);
    });
  }
}
