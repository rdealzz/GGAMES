import * as THREE from 'three';
import { clamp, lerp } from '../../shared/util.js';
import { adianta } from './voo.js';

// Cabeça dos outros pilotos. Cada um escolhe um alvo, tenta ficar atrás dele e foge quando alguém gruda na sua cauda.
// Só alguns podem atacar o jogador ao mesmo tempo; os outros abrem e esperam a vez.
const D = new THREE.Vector3(), T = new THREE.Vector3(), P = new THREE.Vector3(), F = new THREE.Vector3(), G = new THREE.Vector3(), R = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export const novaIA = (ini = 0.5, extra = {}) => ({ ini, modo: 'ataca', t: 0, cd: 3 + Math.random() * 5, rajada: 0, pausa: 1, colado: 0, mira: 0, troca: 0, fuga: new THREE.Vector3(), erro: new THREE.Vector3(), tErro: 0, giroR: Math.random() < 0.5 ? 1 : -1, c: { pitch: 0, yaw: 0, roll: 0, motor: 0.8 }, ...extra });

/** Altura livre à frente: se vai bater, devolve quanto precisa subir */
function chaoAdiante(a, J, folga) { let pior = 0; for (const t of [1.2, 2.6, 4.4]) { P.copy(a.pos).addScaledVector(a.vel, t); const h = Math.max(0, J.terra.chao(P.x, P.z)) + folga; if (P.y < h) pior = Math.max(pior, (h - P.y) / t); } return pior; }

export function pensa(a, J, dt) {
  const v = a.voo, m = a.ia, c = m.c, ini = m.ini; m.t -= dt; m.cd -= dt; m.troca -= dt; m.pausa -= dt; m.folego = (m.folego || 0) - dt; c.freio = c.ab = false; a.atira = false; v.frente(F);
  if (m.rota) return rota(a, J, dt);
  if (!m.alvo?.viva || m.troca < 0) { m.alvo = escolhe(a, J); m.troca = 6 + Math.random() * 6; }
  const al = m.alvo; let nivela = 0.5; if ((m.tErro -= dt) < 0) { m.tErro = 0.5 + Math.random() * 0.7; const e = lerp(0.05, 0.006, ini); m.erro.set((Math.random() - 0.5) * e, (Math.random() - 0.5) * e, (Math.random() - 0.5) * e); }
  const mis = J.misseis.find((q) => q.alvo === a && !q.perdido);
  if (!al) { D.set(Math.sin(J.t * 0.05 + a.id), 0.02, Math.cos(J.t * 0.05 + a.id)); c.motor = 0.5; } else {
    const d = T.copy(al.pos).sub(a.pos).length(); T.divideScalar(d || 1); const naFrente = T.dot(F), alF = al.voo ? al.voo.frente(G) : G.set(0, 0, 0), naMira = -T.dot(alF); // naMira: 1 se o alvo aponta para mim
    const colado = d < 1500 && naMira > 0.965 && naFrente < 0.3; m.colado = colado ? m.colado + dt : Math.max(0, m.colado - dt * 0.7);
    // Míssil vindo: iscas (se o piloto perceber a tempo) e curva forte
    if (mis) { const dm = mis.pos.distanceTo(a.pos); if (dm < 1400 && !mis.visto) { mis.visto = true; if (a.iscas > 0 && Math.random() < lerp(0.12, 0.5, ini)) { a.iscas--; J.soltaIscas(a); } } if (dm < 1700 && m.modo !== 'foge') { m.modo = 'foge'; m.t = 2 + ini; R.crossVectors(F, UP).normalize().multiplyScalar(m.giroR); m.fuga.copy(R).addScaledVector(UP, -0.25 + Math.random() * 0.5); } }
    if (m.modo === 'ataca' && m.folego < 0 && m.colado > lerp(1.5, 0.45, ini)) { m.modo = 'foge'; m.t = 3 + Math.random() * 3; m.giroR *= -1; m.colado = 0; R.crossVectors(T, UP).normalize().multiplyScalar(m.giroR); m.fuga.copy(R).addScaledVector(UP, (Math.random() - 0.35) * 0.9); m.cobra = v.f.furtivo && d < 520 && Math.random() < ini ? 1.5 : 0; }
    if (m.modo === 'foge') {
      if (m.t < 0) { m.modo = 'ataca'; m.folego = lerp(7, 2.4, ini); m.colado = 0; } R.crossVectors(T, UP).normalize().multiplyScalar(m.giroR); m.fuga.lerp(R, dt * 0.6); D.copy(m.fuga).addScaledVector(F, 0.25).normalize(); c.motor = 0.9; c.ab = ini > 0.35 && v.v < 330; nivela = 0;
      if (m.cobra > 0) { m.cobra -= dt; c.pitch = 1; c.roll = c.yaw = 0; c.motor = 0.1; c.freio = true; c.ab = false; v.passo(dt, c); return; }
    } else if (m.modo === 'abre') { if (m.t < 0 || d > 3800) m.modo = 'ataca'; D.copy(T).multiplyScalar(-1).addScaledVector(R.crossVectors(T, UP).normalize(), m.giroR * 0.6); D.y = 0.12; D.normalize(); c.motor = 1; c.ab = v.v < 380; } else {
      const vez = al !== J.eu || J.temVez(a); if (!vez) { m.modo = 'ronda'; m.t = 3; }
      if (naFrente < -0.2 && d < 700 && Math.random() < dt * 0.4) { m.modo = 'abre'; m.t = 4 + Math.random() * 3; }
      if (d < 1300) adianta(a.pos, al.pos, al.vel, 1250, D, a.vel).sub(a.pos).normalize().add(m.erro).normalize(); else { P.copy(al.pos).addScaledVector(alF, -260); D.copy(P).sub(a.pos).normalize(); }
      const quer = d > 2200 ? v.f.vel : al.voo ? al.voo.v + (d - 420) * 0.12 : 300; c.motor = clamp(0.55 + (quer - v.v) * 0.02, 0, 1); c.ab = quer - v.v > 60; c.freio = v.v - quer > 90 && d < 900 && ini > 0.3; nivela = d > 1500 ? 0.7 : 0.15;
      // Canhão em rajadas; míssil depois de segurar o alvo na mira
      const mira = F.dot(D); if (vez && d < 950 && mira > lerp(0.9975, 0.9992, ini)) { if (m.pausa < 0) { m.rajada = lerp(0.5, 1.1, ini); m.pausa = lerp(2.6, 1.1, ini) + m.rajada; } } if (m.rajada > 0) { m.rajada -= dt; a.atira = mira > 0.985; }
      const alc = al.furtivo ? 1500 : 2700, tr = vez && !J.soCanhao && d > 600 && d < alc && naFrente > 0.95 && m.cd < 0; m.mira = tr ? m.mira + dt : Math.max(0, m.mira - dt * 2); a.travando = m.mira > 0.2 ? al : null;
      if (m.mira > lerp(3, 1.4, ini) * (al.furtivo ? 1.5 : 1)) { m.mira = 0; m.cd = lerp(18, 8, ini) * J.dif.espera; J.lanca(a, al, 'curto'); }
    }
    if (m.modo === 'ronda') { if (m.t < 0) m.modo = 'ataca'; R.crossVectors(UP, T).normalize().multiplyScalar(m.giroR); D.copy(R).addScaledVector(T, clamp((d - 2300) / 1500, -0.8, 1)); D.y += clamp((al.pos.y + 300 - a.pos.y) / 1800, -0.3, 0.3); D.normalize(); c.motor = 0.75; }
    if (m.modo !== 'ataca') { a.travando = null; m.mira = 0; }
  }
  // Treino é briga de perto: o instrutor não foge na velocidade nem sobe até onde ninguém mais vira
  if (a.treino && al) { const d = al.pos.distanceTo(a.pos); c.ab = false; if (d > 480) { c.motor = Math.min(c.motor, 0.42); c.freio = c.freio || (v.v > 285 && m.modo === 'foge'); } else c.motor = Math.min(c.motor, 0.72); if (a.pos.y > 4600) D.y = Math.min(D.y, -0.18); D.normalize(); }
  termina(a, J, dt, nivela, 70);
}
function termina(a, J, dt, nivela, folga) {
  const v = a.voo, c = a.ia.c, s = chaoAdiante(a, J, folga); if (a.pos.y > 7600) D.y = Math.min(D.y, -0.1); if (a.pos.y < 420 + Math.max(0, J.terra.chao(a.pos.x, a.pos.z))) D.y = Math.max(D.y, 0.02);
  if (s > 0) { D.y = Math.max(D.y, 0) + clamp(s / Math.max(120, v.v), 0.15, 2.2); D.normalize(); nivela = 0; } if (v.v < 120) { c.ab = true; c.motor = 1; if (s <= 0) D.y = Math.min(D.y, 0); D.normalize(); }
  // Longe do mapa: volta
  const lim = 21500; if (Math.abs(a.pos.x) > lim || Math.abs(a.pos.z) > lim) { D.set(-a.pos.x, 0, -a.pos.z).normalize(); D.y = 0.05; }
  for (const o of J.naves) if (o !== a && o.viva) { const d = R.copy(a.pos).sub(o.pos).length(); if (d < 90) D.addScaledVector(R, (90 - d) / 90 / Math.max(d, 1) * 0.8); } D.normalize();
  v.guia(D, c, nivela); const m = a.ia;
  // Cansaço: curva apertada por muito tempo cobra o preço. No duelo longo o instrutor afrouxa, senão os dois giram para sempre
  m.fadiga = clamp((m.fadiga || 0) + (c.pitch > 0.55 ? dt / lerp(14, 30, clamp(m.ini, 0, 1)) : -dt / 9), 0, 1); const longo = a.treino ? clamp((J.naEtapa - 30) / 60, 0, 1) : 0;
  const k = lerp(0.5, 0.93, m.ini) * (1 - 0.35 * m.fadiga) * (1 - 0.35 * longo); if (s <= 0) c.pitch = clamp(c.pitch, -0.45, k); else c.freio = false; v.passo(dt, c);
}
function rota(a, J, dt) { const m = a.ia, c = m.c, p = m.rota[m.passo || 0]; if (!p) return; D.copy(p).sub(a.pos); const d = D.length(); D.normalize(); if (d < (m.perto || 500)) { if (m.passo + 1 < m.rota.length || m.passo === undefined) m.passo = (m.passo || 0) + 1; else m.chegou = true; } c.motor = m.motor ?? 0.6; c.ab = !!m.corre; m.anda?.(a, J, dt, d); termina(a, J, dt, 1, 110); }
function escolhe(a, J) { let melhor = null, n = Infinity; for (const o of J.naves) { if (!o.viva || o.lado === a.lado || o.fora) continue; let d = o.pos.distanceTo(a.pos); if (o === J.eu) d *= 0.55; if (a.lado === 0) { if (o.ia?.rota) d *= 1.3; for (const q of J.naves) if (q !== a && q.lado === 0 && (q === J.eu ? J.mira : q.ia?.alvo) === o) d *= 1.7; } if (d < n) { n = d; melhor = o; } } return melhor; }
