import * as THREE from 'three';
import { MAPS } from './maps.js';
import { Mundo } from '../physics/mundo.js';
import { Navegacao } from '../ai/navegacao.js';

export const CELL = 2; // cada letra da planta vale 2 x 2 metros
const HEIGHT = { C: 2.6, c: 1.1, w: 1.05 };

// O mapa sem nada de tela: planta, zonas, terminais, caixas sólidas, portas e caminhos.
// É tudo que as regras precisam para uma partida acontecer. O que se vê fica em rendering/cenario/map.js.
export class Arena {
  constructor(id) {
    this.id = id;
    this.def = MAPS[id];
    this.theme = this.def.theme;
    this.plan = this.def.plan.trim().split('\n');
    this.cols = this.plan[0].length; this.rows = this.plan.length;
    if (this.plan.some((r) => r.length !== this.cols)) throw new Error(`Mapa ${id} com linhas de tamanhos diferentes`);
    this.w2 = (this.cols * CELL) / 2; this.d2 = (this.rows * CELL) / 2;
    this.mundo = new Mundo(this.w2, this.d2);
    this.horda = this.def.horda; // mapa de zumbis: janelas, portas e máquinas
    this.zones = { A: [], B: [], T: [], D: [], I: [] };
    this.plan.forEach((row, j) => [...row].forEach((ch, i) => this.zones[ch]?.push(this.cell(i, j))));
    const mid = (l) => l.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(l.length);
    this.sites = {};
    for (const k of ['A', 'B']) if (this.zones[k].length) this.sites[k] = mid(this.zones[k]);
    this.center = mid([...this.zones.T, ...this.zones.D, ...this.zones.I]);
    this.janelas = []; this.portas = {}; this.itens = [];
    if (this.horda) this.leHorda();
    this.bounds = {};
    for (const k in this.sites) this.bounds[k] = new THREE.Box3().setFromPoints(this.zones[k]).expandByScalar(1);
    this.solidos();
    this.nav = new Navegacao(this.mundo, this.zones.D[0] || this.zones.I[0]);
  }
  cell(i, j) { return new THREE.Vector3((i + 0.5) * CELL - this.w2, 0, (j + 0.5) * CELL - this.d2); }
  inSite(p) {
    for (const k in this.bounds) { const b = this.bounds[k]; if (p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z) return k; }
    return null;
  }
  // Ataque e defesa começam olhando para o meio do mapa
  spawnYaw(p) { return Math.atan2(p.x, p.z); }

  // Junta letras vizinhas iguais em blocos grandes.
  rects(ch) {
    const { rows, cols, plan, w2, d2 } = this, used = plan.map((r) => [...r].map((c) => c !== ch)), out = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (used[j][i]) continue;
      let w = 1, d = 1;
      while (i + w < cols && !used[j][i + w]) w++;
      while (j + d < rows && used[j + d].slice(i, i + w).every((u) => !u)) d++;
      for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) used[j + b][i + a] = true;
      out.push({ x0: i * CELL - w2, z0: j * CELL - d2, x1: (i + w) * CELL - w2, z1: (j + d) * CELL - d2 });
    }
    return out;
  }

  solid(...a) { return this.mundo.poe(...a); }
  // ── Colisão: só caixas simples, na ordem em que valem quando duas faces coincidem ──
  solidos() {
    const T = this.theme, P = this.rects('p'), meio = (r) => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
    const PAREDE = T.wall === 'tijolo' ? 'tijolo' : 'reboco', ALTO = { conteiner: 'metal', vagao: 'metal', barraca: 'madeira' }[T.tall] || 'metal', BAIXO = T.low === 'caixote' ? 'madeira' : 'concreto';
    for (const r of this.rects('#')) this.solid(r.x0, 0, r.z0, r.x1, 14, r.z1, false, PAREDE);
    for (const r of this.rects('C')) this.solid(r.x0, 0, r.z0, r.x1, HEIGHT.C, r.z1, false, ALTO);
    for (const r of this.rects('c')) for (let x = r.x0 + 1; x < r.x1; x += CELL) for (let z = r.z0 + 1; z < r.z1; z += CELL) this.solid(x - 0.72, 0, z - 0.72, x + 0.72, HEIGHT.c, z + 0.72, false, BAIXO);
    for (const r of this.rects('w')) this.solid(r.x0 + 0.6, 0, r.z0, r.x1 - 0.6, HEIGHT.w, r.z1, false, 'concreto');
    if (T.wall === 'casario') { const [x, z] = meio(P[0]); this.solid(x - 1.65, 0, z - 1.65, x + 1.65, 0.75, z + 1.65, false, 'concreto'); this.solid(x - 0.45, 0, z - 0.45, x + 0.45, 3.4, z + 0.45, false, 'concreto'); }
    else for (const r of P) { const [x, z] = meio(r); this.solid(x - 0.32, 0, z - 0.32, x + 0.32, 6, z + 0.32, false, T.wall === 'tijolo' ? 'metal' : 'concreto'); }
    if (this.horda) this.solidosHorda();
    for (const k in this.sites) { const p = this.sites[k]; this.solid(p.x - 0.55, 0, p.z - 0.4, p.x + 0.55, 1.35, p.z + 0.4); }
    for (const [x, z] of T.lamps || []) this.solid(x - 0.14, 0, z - 0.14, x + 0.14, 7, z + 0.14); // postes
  }

  // ── Zumbis: acha janelas, portas e máquinas na planta ──
  leHorda() {
    const { legenda, portas } = this.horda, em = (i, j) => this.plan[j]?.[i] ?? '#', L4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    this.plan.forEach((row, j) => [...row].forEach((ch, i) => {
      const c = this.cell(i, j), acha = (f) => L4.find(([x, z]) => f(em(i + x, j + z)));
      if (ch === 'j') { // n aponta para dentro
        const d = acha((q) => q === 'z'), n = new THREE.Vector3(-d[0], 0, -d[1]);
        this.janelas.push({ c, n, fora: c.clone().addScaledVector(n, 0.05), dentro: c.clone().addScaledVector(n, 1.75), plano: c.clone().addScaledVector(n, 0.8), toca: this.cell(i + d[0], j + d[1]) });
      } else if (portas[ch]) {
        const P = (this.portas[ch] ??= { id: ch, preco: portas[ch], celulas: [], solidos: [], aberta: false }); P.celulas.push(c);
      } else if (legenda[ch]) {
        const d = acha((q) => q === '#'); if (!d) throw new Error(`Item ${ch} sem parede ao lado em ${i},${j}`);
        const n = new THREE.Vector3(-d[0], 0, -d[1]); this.itens.push({ ...legenda[ch], n, parede: c.clone().addScaledVector(n, -1), c });
      }
    }));
    for (const P of Object.values(this.portas)) {
      const b = new THREE.Box3().setFromPoints(P.celulas); P.pos = b.getCenter(new THREE.Vector3()); P.caixa = b.expandByVector(new THREE.Vector3(1, 0, 1));
      // passagem ao longo de X quando há parede em cima e embaixo
      const i = Math.floor((P.celulas[0].x + this.w2) / CELL), j = Math.floor((P.celulas[0].z + this.d2) / CELL); P.eixo = em(i, j - 1) === '#' || em(i, j + 1) === '#' ? 'x' : 'z';
    }
  }
  solidosHorda() {
    for (const { c, n } of this.janelas) {
      const S = (y0, y1, p0, p1, vaza) => { const a = c.x + n.x * p0 - Math.abs(n.z), b = c.x + n.x * p1 + Math.abs(n.z), e = c.z + n.z * p0 - Math.abs(n.x), f = c.z + n.z * p1 + Math.abs(n.x); return this.solid(Math.min(a, b), y0, Math.min(e, f), Math.max(a, b), y1, Math.max(e, f), vaza, 'tijolo'); };
      S(0, 0.95, 0.55, 1); S(2.5, 14, -1, 1); S(0.95, 2.5, 0.6, 1, true);
    }
    for (const P of Object.values(this.portas)) { const b = P.caixa; P.solidos.push(this.solid(b.min.x, 0, b.min.z, b.max.x, 14, b.max.z)); }
    const F = { gerador: [2.2, 1.1, 1.5], forja: [2.4, 1.2, 2.1], bebida: [1.1, 0.8, 2.15], caixa: [1.7, 0.8, 0.85] };
    for (const it of this.itens) { // o que fica de pé no chão ocupa lugar; arma na parede não
      const f = F[it.tipo], w = f ? f[0] / 2 : 0, d = f ? f[1] : 0; it.pos = it.parede.clone().addScaledVector(it.n, d / 2); it.uso = it.parede.clone().addScaledVector(it.n, d + 0.45); it.giro = Math.atan2(it.n.x, it.n.z);
      if (!f) continue; const hx = it.n.x ? d / 2 : w, hz = it.n.x ? w : d / 2; this.solid(it.pos.x - hx, 0, it.pos.z - hz, it.pos.x + hx, f[2], it.pos.z + hz);
    }
  }
  abrePorta(id) {
    const P = this.portas[id]; if (!P || P.aberta) return;
    P.aberta = true; for (const s of P.solidos) this.mundo.tira(s); this.nav.refaz();
  }

  // Partida nova: portões fechados outra vez
  fechaPortas() {
    let mudou = false; for (const P of Object.values(this.portas)) if (P.aberta) { P.aberta = false; for (const s of P.solidos) this.mundo.devolve(s); mudou = true; } if (mudou) this.nav.refaz();
  }

  // ── Atalhos para o mundo sólido ──
  ray(o, d, max) { return this.mundo.ray(o, d, max); }
  alcance(o, d, max) { return this.mundo.alcance(o, d, max); }
  clear(a, b) { return this.mundo.clear(a, b); }
  overlaps(p, r, h) { return this.mundo.toca(p.x, p.y, p.z, r, h); }
}
