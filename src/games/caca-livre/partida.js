import * as THREE from 'three';
import { clamp, lerp } from '../../shared/util.js';
import { Jato, FICHA, novoMissil } from './jatos.js';
import { INIMIGOS } from './pintura.js';
import { Voo, adianta } from './voo.js';
import { novaIA, pensa } from './bando.js';

export const DIF = {
  facil: { nome: 'Fácil', dano: 0.35, ini: 0.62, espera: 1.8, vez: 1, ajuda: 0.05, pontos: 0.7 },
  normal: { nome: 'Normal', dano: 0.7, ini: 0.85, espera: 1.15, vez: 2, ajuda: 0.032, pontos: 1 },
  as: { nome: 'Ás', dano: 1.15, ini: 1.08, espera: 0.8, vez: 3, ajuda: 0.016, pontos: 1.5 },
};
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), Z = new THREE.Vector3(0, 0, -1), VO = new THREE.Vector3(1, 1, 1);
const MISSIL = { curto: { v: 900, giro: 74, vida: 6.5, dano: 72, cone: 0.2, alc: 2700 }, longo: { v: 1150, giro: 46, vida: 11, dano: 66, cone: 0, alc: 8200 }, sam: { v: 640, giro: 27, vida: 9, dano: 40, cone: 0.35, alc: 6000 }, navio: { v: 330, giro: 20, vida: 40, dano: 100, cone: -1, alc: 9000 } };
let serie = 1;

/** Uma partida: quem voa, o que foi disparado e as regras de dano. Não desenha a tela nem lê teclado */
export class Partida {
  constructor({ cena, ar, ef, terra, som, dif, aviso, cam }) {
    Object.assign(this, { cena, ar, ef, terra, som, cam, dif: DIF[dif] || DIF.normal, aviso }); this.t = 0; this.naves = []; this.alvos = []; this.misseis = []; this.balas = []; this.iscas = []; this.vezes = new Set(); this.tVez = 0; this.abates = 0; this.pontos = 0; this.mira = null; this.trava = 0; this.multi = []; this.arma = 'curto'; this.trilho = [0, 0]; this.tremor = 0; this.soCanhao = false; this.tiros = this.acertos = 0;
    // Destroço: chapa rasgada e torta, com borda irregular
    const g = new THREE.RingGeometry(0.02, 1, 34, 5), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), a = Math.atan2(y, x), r = Math.hypot(x, y), k = 0.62 + 0.2 * Math.sin(a * 2 + 0.7) + 0.12 * Math.sin(a * 5 + 2) + 0.07 * Math.sin(a * 11), X = x * k * 1.35, Y = y * k * 0.8; P.setXYZ(i, X, Y, 0.34 * X * X - 0.22 * Y * X + 0.1 * Math.sin(X * 5 + Y * 4) + r * r * 0.05 * Math.sin(a * 9)); } g.computeVertexNormals();
    this.cacos = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.55, metalness: 0.5, side: THREE.DoubleSide }), 60); this.cacos.frustumCulled = false; this.cacos.castShadow = false; this.caco = Array.from({ length: 60 }, () => ({ t: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1, f: null })); this.iCaco = 0; for (let i = 0; i < 60; i++) this.cacos.setMatrixAt(i, M.makeScale(0, 0, 0)); cena.add(this.cacos);
  }
  // ── Quem está no céu ──
  nave(tipo, lado, pos, para, { ini = 0.5, hp, nome, pint, v = 230, ia, meu = false, num, abates, ficha = {} } = {}) {
    const f = { ...FICHA[tipo], ...ficha }, voo = new Voo(f).poe(pos, para, v), j = new Jato(tipo, pint || INIMIGOS[lado ? tipo : 'ala'], { meu, fx: this.ar.fx, num: num || String(10 + ((serie * 37) % 89)), abates }); this.cena.add(j.grupo);
    const e = { id: serie++, tipo, lado, nome: nome || f.nome, voo, jato: j, pos: voo.pos, vel: voo.vel, hp: hp || (lado && tipo === 'abutre' ? 58 + 50 * ini : f.hp), hpMax: hp || (lado && tipo === 'abutre' ? 58 + 50 * ini : f.hp), raio: tipo === 'baleia' ? 21 : 9.5, viva: true, furtivo: !!f.furtivo, iscas: meu ? 6 : Math.round(ini * 4), ar: true, tTiro: 0, rA: [{}, {}], rF: {}, tremeu: 0, sol: 1 };
    if (!meu) e.ia = ia || novaIA(ini * (lado ? this.dif.ini : 1)); this.naves.push(e); if (meu) this.eu = e; return e;
  }
  /** Alvo no chão ou no mar. o: { pos, raio, hp, nome, obj, passo(dt), morre() } */
  alvo(o) { const e = { id: serie++, lado: 1, vel: new THREE.Vector3(), viva: true, ar: false, hpMax: o.hp, sol: 1, ...o }; this.alvos.push(e); return e; }
  inimigos() { return this.naves.filter((e) => e.lado === 1 && e.viva && !e.fora); }
  hostis() { return [...this.naves, ...this.alvos].filter((e) => e.lado === 1 && e.viva && !e.fora && !e.imune); }
  temVez(a) { if (this.vezes.has(a)) return true; if (this.vezes.size < this.dif.vez) { this.vezes.add(a); return true; } return false; }

  // ── Armas ──
  atira(e, dir, espalha, dano, r = 1, g = 0.62, b = 0.2) { const j = e.jato.f.arma || [0, 0, -5]; A.set(j[0], j[1], j[2]).applyQuaternion(e.voo.q).add(e.pos); C.copy(dir).add(B.set((Math.random() - 0.5) * espalha, (Math.random() - 0.5) * espalha, (Math.random() - 0.5) * espalha)).normalize(); this.balas.push({ p: A.clone(), v: C.clone().multiplyScalar(1250).add(e.vel), d: C.clone(), t: 1.5, dono: e, dano, c: [r, g, b] }); }
  lanca(e, alvo, tipo) {
    const m = MISSIL[tipo]; let p, d; if (e.voo) { e.troca = -(e.troca || 1); const pt = e.jato.f.cargas.find((q) => q[3] === tipo) || e.jato.f.cargas[0] || [1.5, -1, 0]; p = new THREE.Vector3(pt[0] * e.troca, pt[1] - 0.6, pt[2]).applyQuaternion(e.voo.q).add(e.pos); d = e.voo.frente(new THREE.Vector3()); } else { p = e.boca ? e.boca(new THREE.Vector3()) : e.pos.clone(); d = new THREE.Vector3(0, 1, 0).addScaledVector(A.copy(alvo.pos).sub(p).normalize(), 0.6).normalize(); }
    const o = novoMissil(tipo === 'curto' ? 'curto' : 'longo'); if (tipo === 'navio' || tipo === 'sam') o.scale.setScalar(1.7); this.cena.add(o); const q = { pos: p, dir: d, v: (e.voo?.v || 0) + 60, alvo, tipo, m, dono: e, lado: e.lado, t: 0, obj: o, f: {}, da: Infinity, vel: new THREE.Vector3(), queda: e.voo ? 0.16 : 0 }; this.misseis.push(q); if (e === this.eu) { this.tiros++; this.som?.lanca(1); } else this.som?.lanca(clamp(1 - p.distanceTo(this.cam.position) / 3000, 0, 0.8)); return q;
  }
  soltaIscas(e) { const n = e.tipo === 'baleia' ? 10 : 7; for (let i = 0; i < n; i++) this.iscas.push({ p: e.pos.clone().addScaledVector(e.voo.dir, -6), v: e.vel.clone().multiplyScalar(0.72).add(A.set((i % 2 ? 1 : -1) * (14 + i * 6), -10 + Math.random() * 14, 0).applyQuaternion(e.voo.q)), t: 3.4 - i * 0.05, at: i * 0.09, f: {}, dono: e }); e.isca = this.t; if (e === this.eu) this.som?.iscas(); }
  dano(e, q, dono, modo = '') {
    if (!e.viva || e.imune) return; if (e === this.eu) { q *= this.dif.dano; this.tremor = Math.min(1.6, this.tremor + q * 0.05); this.aviso('ferido', q); this.som?.ferido(q); } else if (dono === this.eu) { this.acertos++; this.aviso('acerto', modo); this.som?.acerto(); } else if (dono?.lado === 0) q *= 0.32;
    e.hp -= q; e.ult = dono; if (e.hp <= 0) this.mata(e, dono, modo);
  }
  mata(e, dono, modo) {
    e.viva = false; this.vezes.delete(e); if (this.mira === e) this.mira = null; if (e.travando) e.travando = null;
    if (!e.ar) { this.ef.explosao(e.pos, e.estouro || 2.4); this.som?.explosao(e.pos.distanceTo(this.cam.position), 1.6); e.morre?.(); } else if (e.treino) { e.fora = true; this.ef.puf(4, e.pos, e.vel.x, e.vel.y, e.vel.z, 2, 4, 18, 1, 1, 1, 0.8); } else { e.caindo = e === this.eu ? 0.9 : modo === 'missil' ? Math.random() * 0.35 : 0.5 + Math.random() * 2; e.gira = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 3); this.ef.puf(3, e.pos, e.vel.x, e.vel.y, e.vel.z, 0.3, 26, 14, 6, 3.4, 1.4, 1); this.som?.explosao(e.pos.distanceTo(this.cam.position), 0.6); }
    if (dono === this.eu && e.lado === 1) { if (e.ar) this.abates++; const p = Math.round((e.pontos || (e.tipo === 'baleia' ? 400 : 200)) * (modo === 'canhao' ? 1.5 : 1) * this.dif.pontos); this.pontos += p; this.aviso('abate', { e, p, modo }); } else this.aviso('caiu', { e, dono });
  }
  estoura(e) { this.ef.explosao(e.pos, e.tipo === 'baleia' ? 2.3 : 1, e.vel); this.som?.explosao(e.pos.distanceTo(this.cam.position), e.tipo === 'baleia' ? 1.6 : 1); const n = e.tipo === 'baleia' ? 20 : 9; for (let i = 0; i < n; i++) { const c = this.caco[this.iCaco++ % 60]; c.t = 5; c.p.copy(e.pos); c.v.copy(e.vel).multiplyScalar(0.55).add(A.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).multiplyScalar(95)); c.w.set(Math.random() * 9, Math.random() * 9, Math.random() * 9); c.s = (0.5 + Math.random() * 1.7) * (e.tipo === 'baleia' ? 2 : 1); c.f = i < n * 0.6 ? {} : null; } e.jato.mostra(false); e.sumiu = true; const d = e.pos.distanceTo(this.cam.position); if (d < 600) this.tremor = Math.min(1.6, this.tremor + (1 - d / 600) * 1.3); this.aviso('estouro', e); }

  // ── Jogador ──
  /** Alvos na frente, do mais perto da mira para o mais longe */
  ordena() { const e = this.eu, f = e.voo.frente(A.clone()); return this.hostis().map((h) => { B.copy(h.pos).sub(e.pos); const d = B.length(); return { h, d, k: B.dot(f) / d }; }).sort((a, b) => (b.k - b.d / 16000) - (a.k - a.d / 16000)); }
  troca() { const l = this.ordena(); if (!l.length) { this.mira = null; return; } const i = l.findIndex((q) => q.h === this.mira), n = i < 0 ? l[0] : l.slice(0, 5)[(i + 1) % Math.min(l.length, 5)]; this.mira = n.h; this.trava = 0; this.som?.clique(); }
  armasEu(dt, c) {
    const e = this.eu, f = e.voo.frente(new THREE.Vector3()); if (!this.mira?.viva || this.mira.fora) { this.mira = this.ordena()[0]?.h || null; this.trava = 0; }
    this.trilho[0] -= dt; this.trilho[1] -= dt; if (c.arma && c.arma !== this.arma) { this.arma = c.arma; this.trava = 0; this.multi = []; this.som?.clique(); } const m = MISSIL[this.arma], al = this.mira; this.ponto = null; this.alcance = m.alc;
    if (al) { const d = al.pos.distanceTo(e.pos); this.dAlvo = d; if (d < 2100) this.ponto = adianta(e.pos, al.pos, al.vel, 1250, this.pt ||= new THREE.Vector3(), e.vel); }
    // Canhão, com uma ajuda pequena quando a mira já está quase no ponto certo
    e.calor = Math.max(0, (e.calor || 0) - dt * (c.tiro && !e.travou ? 0 : 0.42)); if (e.calor < 0.25) e.travou = false; this.atirando = false;
    if (c.tiro && !e.travou) { this.atirando = true; e.calor += dt * 0.2; if (e.calor >= 1) { e.travou = true; this.aviso('quente'); } e.tTiro += dt * 30; const dir = B.copy(f); if (this.ponto && this.dAlvo < 1600) { C.copy(this.ponto).sub(e.pos).normalize(); const an = C.angleTo(f); if (an < this.dif.ajuda + (c.toque ? 0.03 : 0)) dir.lerp(C, 0.85).normalize(); } const D = dir.clone(); while (e.tTiro >= 1) { e.tTiro -= 1; this.atira(e, D, 0.005, 5.5); } this.tremor = Math.max(this.tremor, 0.1); }
    if (this.soCanhao) { this.trava = 0; this.multi = []; return; }
    if (this.arma === 'curto') { const ok = al && this.dAlvo < m.alc * (al.furtivo ? 0.55 : 1) && A.copy(al.pos).sub(e.pos).normalize().dot(f) > 0.88; this.trava = clamp(this.trava + (ok ? dt / 0.85 : -dt * 2.5), 0, 1); this.multi = this.trava >= 1 ? [al] : []; } else {
      const n = e.voo.f.alvos || 4, l = this.ordena().filter((q) => q.d < m.alc * (q.h.furtivo ? 0.4 : 1) && q.k > 0.86).slice(0, Math.min(n, e.longos)); this.tMul = (this.tMul || 0) + dt; this.multi = this.multi.filter((h) => l.some((q) => q.h === h)); if (l.length > this.multi.length && this.tMul > 0.38) { this.tMul = 0; const q = l.find((w) => !this.multi.includes(w.h)); if (q) { this.multi.push(q.h); this.som?.travou(0.5); } } this.trava = this.multi.length ? 1 : 0;
    }
    if (c.missil) {
      if (this.arma === 'curto') { const i = this.trilho[0] <= 0 ? 0 : this.trilho[1] <= 0 ? 1 : -1; if (i < 0 || e.curtos <= 0) { this.som?.nada(); if (e.curtos <= 0) this.aviso('vazio'); } else { this.trilho[i] = 3; e.curtos--; this.lanca(e, this.trava >= 1 ? al : null, 'curto'); } }
      else if (e.longos <= 0 || this.trilho[0] > 0) { this.som?.nada(); if (e.longos <= 0) this.aviso('vazio'); } else { const l = this.multi.length ? [...this.multi] : [null]; this.trilho[0] = this.trilho[1] = 2.4; l.forEach((h, i) => { e.longos--; this.fila ||= []; this.fila.push({ t: i * 0.16, h }); }); this.multi = []; }
    }
    if (c.isca) { if (e.iscas > 0) { e.iscas--; e.tIsca = 0; this.soltaIscas(e); } else this.som?.nada(); } if (e.iscas < 6) { e.tIsca = (e.tIsca || 0) + dt; if (e.tIsca > 11) { e.tIsca = 0; e.iscas++; } }
  }

  // ── Um passo do mundo ──
  passo(dt, c) {
    this.t += dt; const eu = this.eu; if ((this.tVez -= dt) < 0) { this.tVez = 9; this.vezes.clear(); }
    if (this.fila) { for (const q of this.fila) q.t -= dt; for (const q of this.fila.filter((w) => w.t <= 0)) if (eu.viva) this.lanca(eu, q.h?.viva ? q.h : null, 'longo'); this.fila = this.fila.filter((w) => w.t > 0); }
    if (eu?.viva && c) { if (!eu.preso) eu.voo.passo(dt, c); this.armasEu(dt, c); this.bateu(eu); }
    for (const e of this.naves) {
      if (e.viva && e !== eu) { if (e.fora) { e.voo.passo(dt, { pitch: 0.1, yaw: 0, roll: 0, motor: 1, ab: true }); if (e.pos.distanceTo(this.cam.position) > 6000) { e.sumiu = true; e.jato.mostra(false); } } else { pensa(e, this, dt); if (e.atira) { e.tTiro += dt * 13; while (e.tTiro >= 1) { e.tTiro -= 1; const al = e.ia.alvo; if (al) this.atira(e, adianta(e.pos, al.pos, al.vel, 1250, B, e.vel).sub(e.pos).normalize().clone(), lerp(0.055, 0.022, e.ia.ini), 5, 0.4, 1, 0.45); } } } this.bateu(e); }
      if (!e.viva && e.fora) e.voo.passo(dt, { pitch: 0.12, yaw: 0, roll: 0.1, motor: 0.8 }); else if (!e.viva && !e.sumiu) { e.caindo -= dt; e.voo.passo(dt, { pitch: -0.15, yaw: 0.2, roll: e.gira * 0.3, motor: 0 }); e.vel.y -= 40 * dt; e.voo.dir.y -= dt * 0.3; if (e.caindo <= 0 || e.pos.y < Math.max(0, this.terra.chao(e.pos.x, e.pos.z)) + 6) this.estoura(e); }
    }
    for (const a of this.alvos) a.passo?.(dt, a);
    this.andaBalas(dt); this.andaMisseis(dt);
    for (const i of this.iscas) { if ((i.at -= dt) > 0) { i.p.addScaledVector(i.dono.vel, dt); continue; } i.t -= dt; i.v.multiplyScalar(1 - dt * 0.9); i.v.y -= 15 * dt; i.p.addScaledVector(i.v, dt); const k = clamp(i.t, 0, 1) * (0.8 + Math.random() * 0.4); this.ef.luz(i.p, null, 0, 2.2, 13 * k, 9.5 * k, 6 * k, 0.0035); this.ef.fita(i.f, i.p, { passo: 5, w: 0.7, cresce: 3.4, vida: 3.2, cor: [0.9, 0.9, 0.92], a: 0.75 }); } this.iscas = this.iscas.filter((i) => i.t > 0);
    this.caco.forEach((k, i) => { if (k.t <= 0) return; k.t -= dt; k.v.multiplyScalar(1 - dt * 0.35); k.v.y -= 12 * dt; k.p.addScaledVector(k.v, dt); k.r.x += k.w.x * dt; k.r.y += k.w.y * dt; k.r.z += k.w.z * dt; if (k.f && k.t > 1.6) this.ef.fita(k.f, k.p, { passo: 6, w: 0.7, cresce: 3.6, vida: 2.4, cor: [0.09, 0.085, 0.08], a: 0.7 }); if (k.t <= 0 || k.p.y < 0) k.t = 0; this.cacos.setMatrixAt(i, k.t > 0 ? M.compose(k.p, Q.setFromEuler(k.r), A.setScalar(k.s)) : M.makeScale(0, 0, 0)); this.cacos.instanceMatrix.needsUpdate = true; });
    this.tremor = Math.max(0, this.tremor - dt * 1.9);
  }
  bateu(e) {
    const h = this.terra.chao(e.pos.x, e.pos.z), s = Math.max(0, h), f = e.pos.y - s; e.solo = f; if (f > 5 || e.fora) return; const mar = h < 0;
    if (e === this.eu && this.t > (e.raspou || 0)) { const d = this.normal(e.pos, C), n = -e.voo.dir.dot(d); if (n < 0.24) { e.raspou = this.t + 0.7; this.dano(e, 24 / this.dif.dano, null); e.pos.y = s + 7; e.voo.dir.addScaledVector(d, n + 0.13).normalize(); e.voo.w.x += 0.5; Q.setFromUnitVectors(e.voo.frente(A), e.voo.dir); e.voo.q.premultiply(Q.slerp(VOq, 0.3)); (mar ? this.ef.agua(e.pos, 0.8) : this.ef.poeira(e.pos, 0.8)); if (e.viva) return; } } else if (e === this.eu && e.viva) { e.pos.y = Math.max(e.pos.y, s + 5); return; }
    e.hp = 0; if (e.viva) this.mata(e, e === this.eu ? null : e.ult || null, 'chao'); mar ? this.ef.agua(e.pos, 1.6) : this.ef.poeira(e.pos, 1.4); if (!e.sumiu) this.estoura(e);
  }
  normal(p, o) { const d = 24, t = this.terra; return o.set(t.chao(p.x - d, p.z) - t.chao(p.x + d, p.z), 2 * d, t.chao(p.x, p.z - d) - t.chao(p.x, p.z + d)).normalize(); }
  andaBalas(dt) {
    const alvos = [...this.naves, ...this.alvos].filter((e) => e.viva && !e.fora); let n = 0;
    for (const b of this.balas) {
      b.t -= dt; let fim = b.t <= 0; if (!fim) for (const e of alvos) { if (e.lado === b.dono.lado) continue; // menor distância entre bala e alvo durante o quadro
        A.copy(b.p).sub(e.pos); B.copy(b.v).sub(e.vel); const k = clamp(-A.dot(B) / Math.max(1, B.lengthSq()), 0, dt), r = e === this.eu ? 5 : e.raio; if (A.addScaledVector(B, k).lengthSq() < r * r) { C.copy(e.pos).addScaledVector(A.normalize(), r * 0.3); this.ef.impacto(C, e.vel); this.dano(e, b.dano, b.dono, 'canhao'); fim = true; break; } }
      if (!fim) { b.p.addScaledVector(b.v, dt); if (b.p.y < 1400 && (n + (this.t * 60 | 0)) % 2 === 0) { const h = this.terra.chao(b.p.x, b.p.z); if (b.p.y < Math.max(0, h)) { b.p.y = Math.max(0, h); h < 0 ? this.ef.puf(4, b.p, 0, 26, 0, 0.9, 1, 4, 0.9, 0.95, 1, 0.6) : this.ef.puf(4, b.p, 0, 12, 0, 1, 1, 5, 0.6, 0.45, 0.32, 0.6); fim = true; } } if (!fim) this.ef.luz(b.p, b.d, 15, 0.11, 6.5 * b.c[0], 6.5 * b.c[1], 6.5 * b.c[2], 0.001); }
      if (!fim) this.balas[n++] = b;
    } this.balas.length = n;
  }
  andaMisseis(dt) {
    for (const q of this.misseis) {
      q.t += dt; const m = q.m; if (q.t < q.queda) { q.pos.addScaledVector(A.copy(q.dono.vel), dt); q.pos.y -= dt * 14; } else {
        if (!q.aceso) { q.aceso = true; this.ef.puf(3, q.pos, 0, 0, 0, 0.12, 9, 5, 5, 3, 1.4, 1); } q.v += (m.v - q.v) * Math.min(1, dt * 1.5); let al = q.alvo;
        if (al && !al.viva && !al.isca) al = q.alvo = null;
        if (al) { // iscas quentes perto do alvo enganam o buscador
          if (al.ar && q.tipo !== 'navio' && this.t - (al.isca || -9) < 1.3 && !q.testou && q.pos.distanceTo(al.pos) < 1900) { q.testou = this.t; if (Math.random() < (al === this.eu ? 0.92 : 0.8)) { q.perdido = true; q.alvo = null; al = null; } } else if (q.testou && this.t - q.testou > 2) q.testou = 0;
          if (al) { adianta(q.pos, al.pos, al.vel, Math.max(300, q.v), B).sub(q.pos); const d = q.pos.distanceTo(al.pos); B.normalize(); const an = B.angleTo(q.dir), cone = Math.cos(an) > m.cone || q.t < 1.2; if (!cone) { q.perdido = true; q.alvo = null; } else { const g = ((m.giro * (al === this.eu ? 0.62 : 1)) * Math.PI / 180) * dt; q.dir.lerp(B, Math.min(1, g / Math.max(an, 1e-4))).normalize(); }
            const r = al.raio + (al === this.eu ? 3 : 7); if (d < r || (d > q.da && q.da < r * 2.1)) { const p = al.ar ? clamp(1.25 - d / (r * 2.2), 0.35, 1) : 1; this.ef.explosao(q.pos, 0.6, al.vel); this.dano(al, m.dano * p, q.dono, 'missil'); q.fim = true; } q.da = d; }
        } else if (q.lado === 0 && q.t > 0.4) for (const e of this.naves) if (e.viva && e.lado === 1 && e.pos.distanceTo(q.pos) < e.raio + 6) { this.ef.explosao(q.pos, 0.6, e.vel); this.dano(e, m.dano, q.dono, 'missil'); q.fim = true; break; }
        q.vel.copy(q.dir).multiplyScalar(q.v); q.pos.addScaledVector(q.vel, dt); this.ef.luz(A.copy(q.pos).addScaledVector(q.dir, -3.4), q.dir, -4.5, 0.55, 12, 7, 3, 0.0022); this.ef.fita(q.f, A.copy(q.pos).addScaledVector(q.dir, -5), { passo: 13, w: 0.45, cresce: q.tipo === 'curto' ? 4.2 : 6, vida: q.tipo === 'navio' ? 2.6 : 4.6, a: 0.72 });
        const h = this.terra.chao(q.pos.x, q.pos.z); if (!q.fim && q.pos.y < Math.max(0, h) && q.t > 0.5) { this.ef.explosao(q.pos, 0.7); this.som?.explosao(q.pos.distanceTo(this.cam.position), 0.6); q.fim = true; } if (q.t > m.vida) { q.fim = true; this.ef.puf(0, q.pos, 0, 0, 0, 2, 2, 9, 0.5, 0.5, 0.5, 0.5); }
      }
      q.obj.position.copy(q.pos); q.obj.quaternion.setFromUnitVectors(Z, q.dir); if (q.fim) { q.obj.removeFromParent(); if (q.lado === 0 && q.dono === this.eu && q.alvo === null) this.aviso('errou'); }
    } this.misseis = this.misseis.filter((q) => !q.fim);
  }
  /** Mísseis atrás do jogador, do mais perto ao mais longe */
  ameacas() { return this.misseis.filter((q) => q.alvo === this.eu).map((q) => ({ q, d: q.pos.distanceTo(this.eu.pos) })).sort((a, b) => a.d - b.d); }
  /** Coloca os modelos no lugar e solta vapor, rastro e fumaça de quem está ferido */
  desenha(dt, cam, agora) {
    for (const e of this.naves) {
      if (e.sumiu) continue; const v = e.voo, d = e.pos.distanceTo(cam.position), g = clamp((v.g - 4.2) / 4, 0, 1), umido = v.v > 130 ? 1 : 0; e.vapor = (e.vapor || 0) + (g * umido - (e.vapor || 0)) * Math.min(1, dt * 5); const cone = Math.exp(-Math.pow((v.v - 342) / 13, 2)) * (v.queima > 0.5 ? 1 : 0.3) * clamp(1.4 - e.pos.y / 3500, 0.2, 1); e.sol += (this.ar.sombra(e.pos) - e.sol) * Math.min(1, dt * 4); e.jato.u.solK.value = e.sol; e.jato.u.sofre.value = clamp(1.15 - e.hp / e.hpMax, 0, 1);
      e.jato.poe(v.pos, v.q, { pitch: v.puxa, roll: v.rola, varre: v.varre, motor: v.motor, queima: v.queima, vapor: Math.max(e.vapor, e === this.eu ? this.nuvem || 0 : 0) * 0.9, cone }, cam, dt); if (d > 7000) continue;
      if (e.vapor > 0.25 || (e.pos.y > 5200 && e.jato.f.comp < 30)) for (let i = 0; i < 2; i++) this.ef.fita(e.rA[i], e.jato.asaFim(i ? -1 : 1, A), { passo: 9, w: 0.09, cresce: 0.65, vida: e.vapor > 0.25 ? 1.5 : 3, a: e.vapor > 0.25 ? 0.5 * e.vapor : 0.35 }); else for (const r of e.rA) r.p = null;
      const f = e.hp / e.hpMax; if (f < 0.55 || !e.viva) { const fogo = f < 0.28 || !e.viva; this.ef.fita(e.rF, A.set(0, 0.2, e.jato.f.comp * 0.36).applyQuaternion(v.q).add(e.pos), { passo: 11, w: 0.8, cresce: fogo ? 7 : 3.5, vida: fogo ? 4.2 : 2.4, cor: e.treino ? [0.95, 0.95, 0.95] : fogo ? [0.045, 0.042, 0.04] : [0.3, 0.3, 0.31], a: fogo ? 0.85 : 0.45 }); if (fogo && !e.treino && Math.random() < dt * 50) this.ef.puf(1, A, v.vel.x * 0.9, v.vel.y * 0.9, v.vel.z * 0.9, 0.35, 1.6, 4.4, 1, 1, 1, 0.9); }
      if (e.solo < 32 && v.v > 90 && e.viva && !e.preso && Math.random() < dt * 60) { const h = this.terra.chao(e.pos.x, e.pos.z), k = 1 - e.solo / 32; A.set(e.pos.x + (Math.random() - 0.5) * 9, Math.max(0, h) + 0.5, e.pos.z + (Math.random() - 0.5) * 9).addScaledVector(v.dir, -10); h < 0 ? this.ef.puf(4, A, v.vel.x * 0.12, 9 + 12 * k, v.vel.z * 0.12, 1.5, 2, 9, 0.9, 0.95, 1, 0.42 * k + 0.1) : this.ef.puf(4, A, v.vel.x * 0.1, 7 + 8 * k, v.vel.z * 0.1, 2, 2, 13, 0.55, 0.4, 0.28, 0.4 * k + 0.1); }
      // Luzes de navegação
      if (e.viva && d < 5000) { const n = this.ar.H.noite; const L = 0.6 + n * 1.6; this.ef.luz(e.jato.asaFim(1, A), null, 0, 0.13, 0.1 * L, 2.4 * L, 0.5 * L, 0.0009); this.ef.luz(e.jato.asaFim(-1, A), null, 0, 0.13, 3 * L, 0.12 * L, 0.08 * L, 0.0009); if ((agora * 1.1 + e.id * 0.37) % 1 < 0.06) this.ef.luz(A.set(0, e.jato.f.altura * 0.45, e.jato.f.comp * 0.3).applyQuaternion(v.q).add(e.pos), null, 0, 0.5, 5 * L, 4.8 * L, 4.4 * L, 0.0022); }
    }
  }
  limpa() { for (const e of this.naves) e.jato.dispose(); for (const q of this.misseis) q.obj.removeFromParent(); for (const a of this.alvos) a.sai?.(); this.cacos.removeFromParent(); this.cacos.geometry.dispose(); this.cacos.material.dispose(); this.cacos.dispose(); this.naves = []; this.alvos = []; this.misseis = []; this.balas = []; this.iscas = []; this.ef.zera(); }
}
const VOq = new THREE.Quaternion();
