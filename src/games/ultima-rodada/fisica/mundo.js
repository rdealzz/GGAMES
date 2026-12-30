import { Colisao, TMP } from './colisao.js';
import { caixa, prisma } from './convexo.js';
import { Corpos, Rigido, inerciaCaixa, inerciaTambor } from './corpos.js';
import { PASSO_CORPOS } from './materiais.js';
import { PORTA } from './planta.js';
import { Ragdoll } from './ragdoll.js';

// Tudo que a física move num mapa: caixas, portas, armas largadas e corpos caídos. Não sabe nada de tela; quem desenha lê a posição entre dois passos por `alfa`.
export const SOLTOS = {
  caixa: { feito: 'madeira', massa: 12, m: [0.6, 0.6, 0.6] },
  papelao: { feito: 'papelao', massa: 2.5, m: [0.5, 0.4, 0.4] },
  tambor: { feito: 'metal', massa: 18, r: 0.29, h: 0.88 },
  pneu: { feito: 'borracha', massa: 9, r: 0.33, h: 0.2 },
  arma: { feito: 'metal', massa: 3.4, m: [0.07, 0.2, 0.78] },
  arminha: { feito: 'metal', massa: 1, m: [0.04, 0.13, 0.24] }, // pistola e faca
};
for (const s of Object.values(SOLTOS)) { if (s.m) { const [w, h, d] = s.m; s.forma = caixa(-w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2); s.inercia = inerciaCaixa(s.massa, w, h, d); } else { s.forma = prisma(s.r, s.h); s.inercia = inerciaTambor(s.massa, s.r, s.h); } }
export const LIMITE = { bonecos: 8, armas: 10 }; // quantos corpos caem ao mesmo tempo; o celular usa menos
const SOPRO = 210; // N·s por m² de corpo virado para a explosão, a um metro

export class Mundo {
  constructor(col, planta) {
    this.C = col; this.corpos = new Corpos(col); this.sobra = 0; this.alfa = 1; this.soltos = []; this.portas = []; this.armas = []; this.bonecos = []; this.som = null; this.corpos.batida = (b, v, x, y, z, feito) => this.som?.(b, v, x, y, z, feito);
    for (const s of planta.soltos) { const T = SOLTOS[s.tipo], b = this.corpos.poe(new Rigido(T.forma, { ...T, ...s })); b.acorda(); this.soltos.push(b); }
    for (const p of planta.portas) for (const s of [-1, 1]) { // duas folhas, cada uma presa na sua ponta do vão
      const { larga: L, alta: H, grossa: e, vao: v } = PORTA, m = 24, eixo = p.deX ? 0 : -Math.PI / 2, x = (s * v) / 2;
      const b = new Rigido(s < 0 ? caixa(0.01, 0.03, -e / 2, L, H, e / 2) : caixa(-L, 0.03, -e / 2, -0.01, H, e / 2), { feito: 'madeira', massa: m, inercia: [1e9, (m * L * L) / 3, 1e9], x: p.deX ? p.x + x : p.x, y: 0, z: p.deX ? p.z : p.z + x, giro: eixo, tipo: 'porta' });
      b.porta = { a: 0, max: 1.9, mola: 7, freio: 2.6, zero: eixo }; b.coloca(); b.lado = s; this.portas.push(this.corpos.poe(b));
    }
    const som = this.som; this.som = null; for (let i = 0; i < 160; i++) this.corpos.passo(); this.som = som; // assenta as pilhas antes de alguém ver
    for (const b of this.soltos) { b.casa = { ...b.c, q: [...b.q] }; b.dorme = true; b.guarda(); }
  }
  /** Partida ou rodada nova: tudo volta ao lugar */
  arruma() { for (const b of this.armas) this.corpos.tira(b); this.armas = []; this.bonecos = []; for (const b of [...this.soltos, ...this.portas]) b.volta(); this.corpos.pares.clear(); this.sobra = 0; }

  /** Avança dt segundos em passos fixos. `gente`: quem está vivo e ocupa lugar */
  avanca(dt, gente) {
    this.sobra += dt; while (this.sobra >= PASSO_CORPOS - 1e-9) { this.sobra -= PASSO_CORPOS; this.passo(gente); }
  }
  passo(gente) {
    this.corpos.passo(); for (const f of gente) this.aparta(f); let n = 0; for (const r of this.bonecos) if (!r.parado) { r.passo(); n++; } this.mexendo = n;
  }
  // Caixa que veio para cima de alguém: os dois se afastam, cada um conforme o peso
  aparta(f) {
    const p = f.pos, h = f.height, R = f.raio; for (const b of this.corpos.lista) {
      if (b.dorme || b.max.x < p.x - R || b.min.x > p.x + R || b.max.z < p.z - R || b.min.z > p.z + R || b.max.y < p.y || b.min.y > p.y + h) continue; b.atualiza(); UM[0] = b; if (!this.C.dentro(UM, p.x, p.y, p.z, R, h, TMP) || TMP.t < 0.004) continue;
      const { x, y, z } = TMP, d = Math.min(TMP.t, 0.3), px = p.x - x * R, pz = p.z - z * R, py = Math.max(p.y + 0.1, Math.min(p.y + h - 0.1, (b.min.y + b.max.y) / 2)), vai = -(b.vx(px, py, pz) * x + b.vy(px, py, pz) * y + b.vz(px, py, pz) * z), quer = Math.min(2.2, d * 14); if (vai < quer) { const J = Math.min((quer - vai) / b.inerte(px, py, pz, x, y, z), 60); b.impulso(-x * J, -y * J, -z * J, px, py, pz); }
      const k = d * Math.min(0.6, 0.2 + b.massa / 80), L = this.C.perto(p.x - R - k, p.y, p.z - R - k, p.x + R + k, p.y + h, p.z + R + k, this.C.lista, false), { x: nx, z: nz } = { x, z }; this.C.varre(L, p.x, p.y + 0.01, p.z, nx * k, 0, nz * k, R, h - 0.02, TMP); p.x += nx * k * TMP.t; p.z += nz * k * TMP.t;
    }
  }

  /** Explosão em (x, y, z). O empurrão cai com o quadrado da distância e cresce com a área; parede no caminho abafa */
  explode(x, y, z, forca = 1, alcance = 9) {
    const abafa = (X, Y, Z) => { const dx = X - x, dy = Y - y - 0.15, dz = Z - z, l = Math.hypot(dx, dy, dz) || 1; O.x = x; O.y = y + 0.15; O.z = z; D.x = dx / l; D.y = dy / l; D.z = dz / l; return this.C.raio(O, D, l, TMP, false).s && TMP.t < l - 0.25 ? 0.15 : 1; };
    for (const b of this.corpos.lista) {
      const px = Math.max(b.min.x, Math.min(b.max.x, x)), py = Math.max(b.min.y, Math.min(b.max.y, y)), pz = Math.max(b.min.z, Math.min(b.max.z, z)), cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2, cz = (b.min.z + b.max.z) / 2, d2 = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2; if (d2 > alcance * alcance) continue;
      const dx = cx - x, dy = cy - y + 0.3, dz = cz - z, l = Math.hypot(dx, dy, dz) || 1, area = b.porta ? 1.4 : b.tipo === 'arma' ? 0.05 : b.raio * b.raio * 1.5, J = (forca * SOPRO * area * abafa(cx, cy, cz)) / (0.45 + d2); if (J < 0.15) continue;
      b.impulso((dx / l) * J, (dy / l) * J, (dz / l) * J, cx + (px - cx) * 0.35, cy + (py - cy) * 0.35, cz + (pz - cz) * 0.35);
    }
    for (const r of this.bonecos) { const p = r.p, d = Math.hypot(p[0] - x, p[1] - y, p[2] - z); if (d > alcance) continue; const k = forca * abafa(p[0], p[1], p[2]); r.explode(x, y, z, (l) => Math.min(11, (k * 13) / (0.8 + l * l))); }
  }
  /** Bala: empurra o que acertou, no ponto e na direção do tiro. J em N·s */
  tiro(b, p, d, J) { b.impulso(d.x * J, d.y * J, d.z * J, p.x, p.y, p.z); }

  /** Corpo de alguém que caiu. Devolve null quando já há gente demais caindo: aí vale a queda animada */
  derruba(boneco, vel) {
    let n = 0; for (const r of this.bonecos) if (!r.parado) n++; if (n >= LIMITE.bonecos) return null; const r = new Ragdoll(this.C, boneco, vel); this.bonecos.push(r); return r;
  }
  esquece(r) { const i = this.bonecos.indexOf(r); if (i >= 0) this.bonecos.splice(i, 1); }
  larga(p, q, v, curta = false) { // arma que escapa da mão
    if (this.armas.length >= LIMITE.armas) this.recolhe(this.armas[0]); const T = curta ? SOLTOS.arminha : SOLTOS.arma, b = new Rigido(T.forma, { ...T, x: p.x, y: p.y, z: p.z, tipo: 'arma' }); b.q[0] = q.x; b.q[1] = q.y; b.q[2] = q.z; b.q[3] = q.w; b.coloca(); b.guarda(); b.v.x = v.x; b.v.y = v.y; b.v.z = v.z; b.w.x = (Math.random() - 0.5) * 6; b.w.z = (Math.random() - 0.5) * 6; b.w.y = (Math.random() - 0.5) * 8; b.dorme = false; this.armas.push(this.corpos.poe(b)); return b;
  }
  recolhe(b) { const i = this.armas.indexOf(b); if (i < 0) return; this.armas.splice(i, 1); this.corpos.tira(b); b.some = true; }
}
const O = { x: 0, y: 0, z: 0 }, D = { x: 0, y: 0, z: 0 }, UM = [null];
export { Colisao };
