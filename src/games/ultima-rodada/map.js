import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROFUNDIDADE } from '../../shared/shell.js';
import { rng } from '../../shared/util.js';
import { canvasTexture, speckle } from '../../shared/textures.js';
import { MAPS } from './maps.js';
import { material } from './materiais.js';

export const CELL = 2;
// Folhagem dos canteiros: tufos de folhas dobradas no meio e flores de pétalas abertas. Quatro moldes de cada, reaproveitados
let moldes;
function planta(flor, i, s) {
  moldes ??= [0, 1, 2, 3, 4, 5, 6, 7].map((m) => {
    const r = rng(40 + m), P = [], N = [], T = [], f = m > 3, n = f ? 6 : 11, up = new THREE.Vector3(0, 1, 0), v = (a, t, o) => { P.push(a.x, a.y, a.z); N.push(o.x, o.y, o.z); T.push(t); };
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + r() * (f ? 0.15 : 0.9), e = f ? 0.35 + r() * 0.12 : 0.1 + r() * 1.15, L = f ? 0.85 : 1.15 + r() * 0.6, d = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), q = new THREE.Vector3().crossVectors(d, up).normalize(), o = new THREE.Vector3().crossVectors(q, d).normalize(), w = L * (f ? 0.42 : 0.24);
      const b = new THREE.Vector3().addScaledVector(up, f ? 0.25 : -0.3), c = b.clone().addScaledVector(d, L * 0.55).addScaledVector(o, -0.1), y = b.clone().addScaledVector(d, L * 0.6).addScaledVector(q, w), z = b.clone().addScaledVector(d, L * 0.6).addScaledVector(q, -w), t = b.clone().addScaledVector(d, L).addScaledVector(up, f ? 0.05 : -0.22), nn = o.lerp(d, 0.35).normalize();
      for (const [g, h] of [[b, 0.45], [c, 0.95], [y, 1.1], [b, 0.45], [z, 1.1], [c, 0.95], [y, 1.1], [c, 0.95], [t, 1.25], [c, 0.95], [z, 1.1], [t, 1.25]]) v(g, h, nn);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(T.length * 2), 2)); g.setAttribute('tom', new THREE.Float32BufferAttribute(T, 1)); return g;
  });
  return moldes[(flor ? 4 : 0) + (i & 3)].clone().rotateX(Math.sin(i * 2.1) * 0.35).rotateY(i * 2.4).scale(s * 1.3, s * 1.3, s * 1.3);
}
const HEIGHT = { '#': 5.2, C: 2.6, c: 1.1, w: 1.05, p: 5 };

export class GameMap {
  constructor(id, renderer) {
    this.id = id;
    this.def = MAPS[id];
    this.theme = this.def.theme;
    this.plan = this.def.plan.trim().split('\n');
    this.cols = this.plan[0].length; this.rows = this.plan.length;
    if (this.plan.some((r) => r.length !== this.cols)) throw new Error(`Mapa ${id} com linhas de tamanhos diferentes`);
    this.w2 = (this.cols * CELL) / 2; this.d2 = (this.rows * CELL) / 2;
    this.scene = new THREE.Scene();
    this.solids = [];
    this.random = rng(12);
    this.horda = this.def.horda; // mapa de zumbis: janelas, portas e máquinas
    this.zones = { A: [], B: [], T: [], D: [], I: [] };
    this.plan.forEach((row, j) => [...row].forEach((ch, i) => this.zones[ch]?.push(this.cell(i, j))));
    const mid = (l) => l.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(l.length);
    this.sites = {};
    for (const k of ['A', 'B']) if (this.zones[k].length) this.sites[k] = mid(this.zones[k]);
    this.center = mid([...this.zones.T, ...this.zones.D, ...this.zones.I]);
    this.janelas = []; this.portas = {}; this.itens = []; this.luzes = [];
    if (this.horda) this.leHorda();
    this.bounds = {};
    for (const k in this.sites) this.bounds[k] = new THREE.Box3().setFromPoints(this.zones[k]).expandByScalar(1);
    this.build();
    this.light(renderer);
    this.buildNav();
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
  // `vaza`: barra gente, mas tiro e visão passam (janela)
  solid(x0, y0, z0, x1, y1, z1, vaza = false) { const s = { min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1), vaza }; this.solids.push(s); return s; }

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
  montaHorda() {
    const T = this.theme;
    for (const J of this.janelas) {
      const { c, n } = J, t = new THREE.Vector3(Math.abs(n.z), 0, Math.abs(n.x)); // t: ao longo da parede
      const bloco = (f, a0, a1, y0, y1, p0, p1, ...r) => { const A = c.clone().addScaledVector(t, a0).addScaledVector(n, p0), B = c.clone().addScaledVector(t, a1).addScaledVector(n, p1); return f(Math.min(A.x, B.x), y0, Math.min(A.z, B.z), Math.max(A.x, B.x), y1, Math.max(A.z, B.z), ...r); };
      const S = (...a) => bloco((...q) => this.solid(...q), ...a), V = (m, cor, ...a) => bloco((x0, y0, z0, x1, y1, z1) => this.box(m, x0, y0, z0, x1, y1, z1, cor, 2, 1.35), ...a);
      S(-1, 1, 0, 0.95, 0.55, 1); S(-1, 1, 2.5, 14, -1, 1); J.solido = S(-1, 1, 0.95, 2.5, 0.6, 1, true);
      V(T.wall, '#4f4540', -1, 1, 0, 0.88, 0.6, 1); V('liso', '#77706a', -1, 1, 0.88, 0.96, 0.52, 1.06); V(T.wall, '#4f4540', -1, 1, 2.5, 5.2, -1, 1); V('liso', '#77706a', -1, 1, 2.42, 2.52, 0.52, 1.06);
      for (const s of [-1, 1]) V('liso', '#77706a', s > 0 ? 0.92 : -1, s > 0 ? 1 : -0.92, 0.96, 2.42, 0.52, 1.06);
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
    P.aberta = true; this.solids = this.solids.filter((s) => !P.solidos.includes(s)); this.buildNav();
  }

  // Partida nova: portões fechados outra vez
  fechaPortas() {
    let mudou = false; for (const P of Object.values(this.portas)) if (P.aberta) { P.aberta = false; this.solids.push(...P.solidos); mudou = true; } if (mudou) this.buildNav();
  }

  // ── Peças ──
  add(m, g, color) {
    g = g.index ? g.toNonIndexed() : g;
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3), t = g.attributes.tom; // tom: claro e escuro dentro da mesma peça
    for (let i = 0; i < n; i++) { const k = t ? t.getX(i) : 1; col.set([c.r * k, c.g * k, c.b * k], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k in g.attributes) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    (this.parts[m] ??= []).push(g);
  }
  // Caixa com textura em tamanho real; `lift` acende cores acima de 1 (luz HDR)
  box(m, x0, y0, z0, x1, y1, z1, color, us = 3, vs = 3) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, b = new THREE.BoxGeometry(w, h, d).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), uv = b.attributes.uv, n = b.attributes.normal;
    for (let i = 0; i < uv.count; i++) { const lx = Math.abs(n.getX(i)) > 0.5 ? d : w, ly = Math.abs(n.getY(i)) > 0.5 ? d : h; uv.setXY(i, (uv.getX(i) * lx) / us, vs > 9 ? uv.getY(i) : (uv.getY(i) * ly) / vs); }
    this.add(m, b, color);
  }
  cyl(m, x, y0, y1, z, r0, r1, color, seg = 18) { this.add(m, new THREE.CylinderGeometry(r1, r0, y1 - y0, seg).translate(x, (y0 + y1) / 2, z), color); }

  build() {
    const sc = this.scene, R = this.random, T = this.theme;
    this.parts = {};
    const pick = (a) => a[Math.floor(R() * a.length)];
    const { w2, d2 } = this;
    // Chão
    const fm = material(T.floor), rep = T.floor === 'pedra' ? 3.6 : 12, fg = new THREE.PlaneGeometry(w2 * 2, d2 * 2).rotateX(-Math.PI / 2), fu = fg.attributes.uv;
    for (let i = 0; i < fu.count; i++) fu.setXY(i, (fu.getX(i) * w2 * 2) / rep, (fu.getY(i) * d2 * 2) / rep);
    const floor = new THREE.Mesh(fg, fm);
    floor.receiveShadow = true;
    sc.add(floor);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2).translate(0, -0.06, 0), new THREE.MeshStandardMaterial({ color: T.ground, roughness: 1 }));
    sc.add(out);
    // Sombra de contato: escurece o chão perto das paredes
    const ao = canvasTexture(this.cols * 16, this.rows * 16, (x, w, h) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d');
      this.plan.forEach((r, j) => [...r].forEach((ch, i) => { if ('#CcwPj'.includes(ch)) { q.fillStyle = ch === '#' || ch === 'C' ? 'rgba(0,0,0,.95)' : 'rgba(0,0,0,.6)'; const m = ch === 'c' ? 2 : 0; q.fillRect(i * 16 + m, j * 16 + m, 16 - m * 2, 16 - m * 2); } }));
      x.filter = 'blur(9px)'; x.globalAlpha = 0.9; x.drawImage(c, 0, 0);
    }, false);
    const am = new THREE.Mesh(new THREE.PlaneGeometry(w2 * 2, d2 * 2).rotateX(-Math.PI / 2).translate(0, 0.006, 0), new THREE.MeshBasicMaterial({ map: ao, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    am.renderOrder = -2; // pintura do chão antes de tudo que é transparente: a fumaça fica por cima, e o resto segue por distância
    sc.add(am);

    this.rects('#').forEach((r, k) => this.building(r, k, T, pick, R));
    this.rects('C').forEach((r, k) => this.tall(r, k, T));
    this.rects('c').forEach((r) => { for (let x = r.x0; x < r.x1; x += CELL) for (let z = r.z0; z < r.z1; z += CELL) this.low(x + CELL / 2, z + CELL / 2, T, R); });
    this.rects('w').forEach((r) => { this.solid(r.x0 + 0.6, 0, r.z0, r.x1 - 0.6, HEIGHT.w, r.z1); this.box(T.wall, r.x0 + 0.6, 0, r.z0, r.x1 - 0.6, HEIGHT.w - 0.1, r.z1, '#d8ccb6', 4, 4); this.box('liso', r.x0 + 0.5, HEIGHT.w - 0.1, r.z0 - 0.05, r.x1 - 0.5, HEIGHT.w, r.z1 + 0.05, '#8d8272'); });
    if (T.wall === 'casario') this.fountain(); else this.rects('p').forEach((r) => {
      const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2;
      this.solid(x - 0.32, 0, z - 0.32, x + 0.32, 6, z + 0.32);
      this.cyl('liso', x, 0, 0.5, z, 0.36, 0.3, '#2c3a3c'); this.cyl('liso', x, 0.5, 4.6, z, 0.19, 0.16, '#3c4f50'); this.cyl('liso', x, 4.6, 4.9, z, 0.17, 0.42, '#2c3a3c');
      // Cobertura da plataforma com luminárias
      this.box('chapa', x - 5.2, 4.95, z - 3, x + 5.2, 5.08, z + 3, '#4c5a5c', 2.4, 2.4);
      this.box('liso', x - 5.2, 4.75, z - 0.08, x + 5.2, 4.95, z + 0.08, '#2c3a3c'); this.box('liso', x - 0.08, 4.75, z - 3, x + 0.08, 4.95, z + 3, '#2c3a3c');
      for (const s of [-1, 1]) { this.box('liso', x + s * 2.6 - 0.7, 4.66, z - 0.12, x + s * 2.6 + 0.7, 4.76, z + 0.12, '#1f2526'); this.box('luz', x + s * 2.6 - 0.62, 4.63, z - 0.06, x + s * 2.6 + 0.62, 4.67, z + 0.06, new THREE.Color(5, 5.6, 6)); }
    });
    if (T.tall === 'vagao') this.rails();
    if (T.cranes) this.cranes(sc);
    if (this.horda) this.montaHorda();
    this.buildSites(sc);
    for (const [m, l] of Object.entries(this.parts)) { const mesh = new THREE.Mesh(mergeGeometries(l), material(m)); mesh.castShadow = m !== 'luz' && m !== 'vidro'; mesh.receiveShadow = m !== 'luz'; sc.add(mesh);
      if (m !== 'luz' && m !== 'vidro' && m !== 'folha') { const p = new THREE.Mesh(mesh.geometry, PROFUNDIDADE); p.renderOrder = -10; sc.add(p); } }
    this.parts = null;
  }

  building(r, k, T, pick, R) {
    const { w2, d2 } = this, edge = r.x0 <= -w2 || r.x1 >= w2 || r.z0 <= -d2 || r.z1 >= d2, col = T.wall === 'casario';
    const y = HEIGHT['#'] + (edge ? 1.4 : (k % 3) * 0.6) + (col ? (k % 2) * 0.7 : 0), c = T.paints[(k * 3 + 1) % T.paints.length];
    this.solid(r.x0, 0, r.z0, r.x1, 14, r.z1);
    this.box(T.wall, r.x0, 0, r.z0, r.x1, y, r.z1, c, T.wall === 'tijolo' ? 2 : 4, T.wall === 'tijolo' ? 1.35 : 20);
    if (T.roof === 'telha') {
      const g = 0.45, X0 = r.x0 - g, X1 = r.x1 + g, Z0 = r.z0 - g, Z1 = r.z1 + g, w = X1 - X0, d = Z1 - Z0, h = Math.min(2.2, Math.min(w, d) * 0.28), along = w >= d;
      this.box('liso', r.x0 - 0.14, y - 0.28, r.z0 - 0.14, r.x1 + 0.14, y, r.z1 + 0.14, '#f1e8d8');
      const q = [], uv = [], L = along ? w : d, S = (along ? d : w) / 2, sl = Math.hypot(S, h), P = (u, v, yy) => (along ? [X0 + u, yy, Z0 + v] : [X1 - v, yy, Z0 + u]);
      const quad = (a, b, cc, dd, lu, lv) => { q.push(...a, ...b, ...cc, ...a, ...cc, ...dd); uv.push(0, 0, lu / 2.4, 0, lu / 2.4, lv / 1.8, 0, 0, lu / 2.4, lv / 1.8, 0, lv / 1.8); };
      quad(P(0, 2 * S, y), P(L, 2 * S, y), P(L, S, y + h), P(0, S, y + h), L, sl); quad(P(L, 0, y), P(0, 0, y), P(0, S, y + h), P(L, S, y + h), L, sl);
      for (const [a, b, u] of [[P(0, 0, y), P(0, 2 * S, y), 0], [P(L, 2 * S, y), P(L, 0, y), L]]) { q.push(...a, ...b, ...P(u, S, y + h)); uv.push(0, 0, 1, 0, 0.5, 0.5); }
      const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); gm.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gm.computeVertexNormals();
      this.add('telha', gm, ['#c46a44', '#b45a3a', '#cc7750'][k % 3]);
      this.box('liso', X0, y - 0.02, Z0, X1, y, Z1, '#6b4a34');
    } else {
      this.box('liso', r.x0 - 0.12, y - 0.05, r.z0 - 0.12, r.x1 + 0.12, y + 0.22, r.z1 + 0.12, '#6a5f55');
      if (r.x1 - r.x0 > 5 && r.z1 - r.z0 > 4 && !edge) { const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2; this.box('chapa', x - 1, y, z - 0.8, x + 1, y + 1.1, z + 0.8, '#8d9391'); this.cyl('liso', x + 1.8, y, y + 2.4, z, 0.05, 0.03, '#333'); }
    }
    this.box('liso', r.x0 - 0.05, 0, r.z0 - 0.05, r.x1 + 0.05, col ? 0.75 : 0.5, r.z1 + 0.05, col ? ['#4d7a94', '#a8573d', '#58706a', '#c08d3e'][k % 4] : '#6f655b');
    // Fachadas
    for (const [fx, fz, len] of [[0, 1, r.x1 - r.x0], [0, -1, r.x1 - r.x0], [1, 0, r.z1 - r.z0], [-1, 0, r.z1 - r.z0]]) {
      const bx = fx ? (fx > 0 ? r.x1 : r.x0) : 0, bz = fz ? (fz > 0 ? r.z1 : r.z0) : 0;
      if (Math.abs(bx) >= w2 || Math.abs(bz) >= d2) continue;
      for (let s = 1.8; s < len - 1.3; s += (col ? 2.7 : 4.2) + R() * 2) {
        const roll = R(); if (roll < 0.22) continue;
        const px = fx ? bx : r.x0 + s, pz = fz ? bz : r.z0 + s;
        if (this.itens.some((q) => Math.hypot(q.parede.x - px, q.parede.z - pz) < 2.1)) continue; // parede ocupada por arma ou máquina
        // p: posição ao longo da parede, profundidade e altura
        const put = (m, a0, a1, y0, y1, t0, t1, c2) => { const A = (a, t) => [px + (fx ? fx * t : a), pz + (fz ? fz * t : a)], [x0, z0] = A(a0, t0), [x1, z1] = A(a1, t1); this.box(m, Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1), c2, 1.6, 1.6); };
        const trim = col ? '#f4ecdd' : '#cbbfae', door = roll < 0.42, lit = T.night && R() < (T.acesas ?? 0.45), w = door ? 0.62 : 0.55, y0 = door ? 0 : col ? 1.3 : 2.4, y1 = door ? 2.35 : col ? 2.75 : 3.7;
        for (const e of [-1, 1]) put('liso', e * w - 0.09, e * w + 0.09, y0, y1 + 0.16, -0.05, 0.1, trim);
        put('liso', -w - 0.16, w + 0.16, y1, y1 + 0.18, -0.05, 0.15, trim);
        if (door) { put('madeira', -w, w, y0, y1, -0.05, 0.035, col ? pick(['#5f8f9b', '#93503a', '#5d7d58', '#8b6a48']) : pick(['#5d7072', '#7d5544'])); put('liso', w - 0.2, w - 0.14, 1, 1.12, 0.03, 0.09, '#c9a552'); put('liso', -w - 0.2, w + 0.2, 0, 0.1, 0, 0.3, '#8d8476'); }
        else {
          put(lit ? 'luz' : 'vidro', -w, w, y0, y1, -0.05, 0.02, lit ? new THREE.Color(2.6, 1.7, 0.8) : '#16242b');
          put('liso', -0.025, 0.025, y0, y1, 0, 0.06, trim); put('liso', -w, w, (y0 + y1) / 2 - 0.025, (y0 + y1) / 2 + 0.025, 0, 0.06, trim);
          put('liso', -w - 0.2, w + 0.2, y0 - 0.12, y0, -0.05, 0.22, trim);
          if (col) { const sh = pick(['#3f7d8c', '#8f4a35', '#4f7750', '#c08a35']); for (const e of [-1, 1]) put('madeira', e > 0 ? w + 0.08 : -w - 0.62, e > 0 ? w + 0.62 : -w - 0.08, y0, y1, 0, 0.06, sh); if (R() < 0.3) this.flowers(px + fx * 0.28, y0 + 0.02, pz + fz * 0.28, fx ? 0.12 : w, fz ? 0.12 : w, R); }
        }
        if (T.lanterns && R() < 0.3) { put('liso', w + 0.72, w + 0.78, 2.85, 2.9, 0, 0.42, '#1d1b1a'); put('luz', w + 0.67, w + 0.83, 2.5, 2.78, 0.3, 0.46, new THREE.Color(5, 2.9, 1.1)); put('liso', w + 0.64, w + 0.86, 2.78, 2.85, 0.27, 0.49, '#1d1b1a'); }
        if (!col && R() < 0.35) { const e = w + 0.7; put('liso', e, e + 0.09, 0, y, 0.02, 0.11, '#57504a'); if (R() < 0.6) put('chapa', e + 0.3, e + 1.2, 2.9, 3.5, 0, 0.42, '#b9bdb9'); }
      }
    }
  }
  flowers(x, y, z, hx, hz, R) {
    this.box('liso', x - hx, y - 0.02, z - hz, x + hx, y + 0.16, z + hz, '#8a5236');
    for (let i = 0; i < 26; i++) { const s = 0.05 + R() * 0.07, p = [x + (R() * 2 - 1) * (hx + 0.05), y + 0.16 + R() * 0.24, z + (R() * 2 - 1) * (hz + 0.05)], f = R() < 0.45; this.add('folha', planta(f, i, s).translate(...p), f ? ['#c92f6a', '#e2578c', '#e8b13a'][i % 3] : ['#3f6b33', '#527f3b'][i % 2]); }
  }
  tall(r, k, T) {
    const { x0, z0, x1, z1 } = r, H = HEIGHT.C;
    this.solid(x0, 0, z0, x1, H, z1);
    if (T.tall === 'conteiner') {
      const c = ['#a8432a', '#2a6b72', '#b98625', '#365181', '#6b833f'][k % 5];
      this.box('chapa', x0 + 0.05, 0.14, z0 + 0.05, x1 - 0.05, H - 0.1, z1 - 0.05, c, 2.6, 2.6);
      for (const x of [x0, x1 - 0.16]) for (const z of [z0, z1 - 0.16]) this.box('liso', x, 0, z, x + 0.16, H, z + 0.16, c);
      for (const y of [0, H - 0.16]) { for (const z of [z0, z1 - 0.12]) this.box('liso', x0, y, z, x1, y + 0.16, z + 0.12, c); for (const x of [x0, x1 - 0.12]) this.box('liso', x, y, z0, x + 0.12, y + 0.16, z1, c); }
      const alongZ = z1 - z0 > x1 - x0;
      for (const f of [0.18, 0.4, 0.6, 0.82]) alongZ ? this.cyl('liso', x0 + (x1 - x0) * f, 0.2, H - 0.2, z1 + 0.05, 0.025, 0.025, '#cfcfca', 8) : this.add('liso', new THREE.CylinderGeometry(0.025, 0.025, H - 0.4, 8).translate(x1 + 0.05, H / 2, z0 + (z1 - z0) * f), '#cfcfca');
    } else if (T.tall === 'vagao') {
      const c = ['#7e2f28', '#2d5560', '#4b5d3a'][k % 3], n = Math.max(2, Math.round((x1 - x0) / 1.7));
      this.box('liso', x0 + 0.1, 0.55, z0 + 0.12, x1 - 0.1, 1.25, z1 - 0.12, c); this.box('liso', x0 + 0.1, 1.25, z0 + 0.12, x1 - 0.1, 1.33, z1 - 0.12, '#d9c79a'); this.box('liso', x0 + 0.12, 1.33, z0 + 0.14, x1 - 0.12, 2.2, z1 - 0.14, '#cfc6ae'); this.box('liso', x0 + 0.1, 2.2, z0 + 0.12, x1 - 0.1, 2.36, z1 - 0.12, c);
      const rf = new THREE.CylinderGeometry((z1 - z0) / 2 - 0.05, (z1 - z0) / 2 - 0.05, x1 - x0 - 0.1, 28, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.26 / 1.6, 1).translate((x0 + x1) / 2, 2.34, (z0 + z1) / 2);
      this.add('liso', rf, '#6d7272');
      this.box('liso', x0 + 0.3, 0.12, z0 + 0.35, x1 - 0.3, 0.55, z1 - 0.35, '#1b1c1e');
      for (let i = 0; i < n; i++) for (const s of [0, 1]) { const a = x0 + 0.5 + ((x1 - x0 - 1) * i) / n, b = a + (x1 - x0 - 1) / n - 0.32, z = s ? z1 - 0.13 : z0 + 0.13, on = (i * 7 + k * 3 + s) % 5 < 3; this.box(on ? 'luz' : 'vidro', a, 1.45, z - 0.02, b, 2.06, z + 0.02, on ? new THREE.Color(1.9, 1.35, 0.72) : '#0f171c'); }
      for (let x = x0 + 0.8; x < x1 - 0.6; x += 1.15) for (const z of [z0 + 0.3, z1 - 0.3]) this.add('liso', new THREE.CylinderGeometry(0.4, 0.4, 0.12, 24).rotateX(Math.PI / 2).translate(x, 0.4, z), '#3a3c3f');
    } else { // barraca de feira
      const c = [['#c8452f', '#f3ead8'], ['#2f7d86', '#f3ead8'], ['#d99a2b', '#f3ead8']][k % 3];
      this.box('madeira', x0 + 0.1, 0, z0 + 0.1, x1 - 0.1, 1.05, z1 - 0.1, '#a8845a', 1.6, 1.6); this.box('madeira', x0, 1.05, z0, x1, 1.13, z1, '#c9a274', 1.6, 1.6); this.box('madeira', x0 + 0.2, 1.13, z0 + 0.2, x1 - 0.2, 2.1, z1 - 0.2, '#8f6b45', 1.6, 1.6);
      const N = 8, w = (x1 - x0 + 0.7) / N; for (let i = 0; i < N; i++) { const g = new THREE.BoxGeometry(w, 0.05, z1 - z0 + 1.1).rotateX(0.12).translate(x0 - 0.35 + w * (i + 0.5), 2.45, (z0 + z1) / 2); this.add('liso', g, c[i % 2]); }
      const F = ['#d9662b', '#d9b13a', '#7fa33c', '#b8372c']; for (let i = 0; i < 60; i++) this.add('liso', new THREE.IcosahedronGeometry(0.085, 1).translate(x0 + 0.12 + ((i % 15) / 14) * (x1 - x0 - 0.24), 1.2 + (Math.floor(i / 30) * 0.02), Math.floor(i / 15) % 2 ? z1 - 0.09 : z0 + 0.09), F[Math.floor((i % 15) / 4)]);
    }
  }
  low(x, z, T, R) {
    const e = 0.72, H = HEIGHT.c;
    this.solid(x - e, 0, z - e, x + e, H, z + e);
    if (T.low === 'caixote') {
      const c = T.night ? '#8d8a7c' : '#d6bd97', b = (x0, y0, z0, x1, y1, z1, k = c) => this.box('madeira', x + x0, y0, z + z0, x + x1, y1, z + z1, k, 1.4, 1.4);
      b(-e + 0.05, 0.05, -e + 0.05, e - 0.05, H - 0.05, e - 0.05);
      for (const s of [-1, 1]) for (const t of [-1, 1]) { const q = (v) => [v * e - (v > 0 ? 0.14 : 0), v * e + (v > 0 ? 0 : 0.14)], [a0, a1] = q(s), [b0, b1] = q(t); b(a0, 0, b0, a1, H, b1, '#b08e62'); }
      for (const y of [0, H - 0.13]) for (const s of [-1, 1]) { b(-e, y, s > 0 ? e - 0.06 : -e, e, y + 0.13, s > 0 ? e : -e + 0.06, '#b08e62'); b(s > 0 ? e - 0.06 : -e, y, -e, s > 0 ? e : -e + 0.06, y + 0.13, e, '#b08e62'); }
    } else {
      this.box('casario', x - e, 0, z - e, x + e, 0.82, z + e, '#d9cdb6', 3, 3); this.box('liso', x - e - 0.05, 0.82, z - e - 0.05, x + e + 0.05, 0.92, z + e + 0.05, '#9d9180'); this.box('liso', x - e + 0.08, 0.9, z - e + 0.08, x + e - 0.08, 0.95, z + e - 0.08, '#3c2b1e');
      for (let i = 0; i < 70; i++) { const s = 0.06 + R() * 0.09, p = [x + (R() * 2 - 1) * e * 0.85, 0.96 + R() * 0.2, z + (R() * 2 - 1) * e * 0.85], f = R() < 0.3; this.add('folha', planta(f, i, s).translate(...p), f ? ['#d23f79', '#f0c04a', '#f2f0e8'][i % 3] : ['#355c2b', '#4a7a38', '#5c8f45'][i % 3]); }
    }
  }
  fountain() { // chafariz no largo da Vila
    const [r] = this.rects('p'), x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2;
    this.solid(x - 1.65, 0, z - 1.65, x + 1.65, 0.75, z + 1.65); this.solid(x - 0.45, 0, z - 0.45, x + 0.45, 3.4, z + 0.45);
    const L = (pts, c, m = 'casario') => this.add(m, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 32).translate(x, 0, z), c);
    L([[1.95, 0], [1.95, 0.1], [1.78, 0.14], [1.74, 0.6], [1.86, 0.66], [1.86, 0.75], [1.56, 0.75], [1.54, 0.4], [0, 0.4]], '#cfc2aa'); L([[0.5, 0.4], [0.38, 0.7], [0.24, 1.0], [0.24, 1.7], [0.4, 1.8], [0.95, 2.02], [0.98, 2.12], [0.86, 2.1], [0.3, 1.96], [0.2, 2.2], [0.16, 2.9], [0.28, 3.05], [0.2, 3.25], [0, 3.45]], '#d8ccb6');
    this.add('vidro', new THREE.CircleGeometry(1.55, 32).rotateX(-Math.PI / 2).translate(x, 0.6, z), '#2f5f66'); this.add('vidro', new THREE.CircleGeometry(0.88, 32).rotateX(-Math.PI / 2).translate(x, 2.06, z), '#2f5f66');
  }
  rails() {
    for (const z of [...new Set(this.rects('C').map((r) => (r.z0 + r.z1) / 2))]) {
      for (const s of [-0.72, 0.72]) this.box('liso', -this.w2 + 2, 0, z + s - 0.035, this.w2 - 2, 0.07, z + s + 0.035, '#8b8f94');
      for (const s of [-2.2, 2.2]) this.box('liso', -this.w2 + 2, 0, z + s - 0.14, this.w2 - 2, 0.012, z + s + 0.14, '#c79a2c');
    }
  }
  cranes(sc) {
    const steel = new THREE.MeshStandardMaterial({ color: 0xa8432a, roughness: 0.7 });
    for (const [x, z, a] of [[-58, -30, 0.5], [62, 8, -0.6], [20, -64, 0.2]]) {
      const l = [], b = (w, h, d, px, py, pz, rx = 0) => l.push(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(px, py, pz));
      for (const sx of [-5, 5]) for (const sz of [-4, 4]) b(0.9, 26, 0.9, sx, 13, sz);
      b(12, 1, 1, 0, 14, 4); b(12, 1, 1, 0, 14, -4); b(11, 2, 9, 0, 26, 0); b(2.2, 1.6, 48, 0, 28.5, 9); b(1, 11, 1, 0, 33, -2); b(0.3, 0.3, 33, 0, 33.5, 14, 0.3);
      const m = new THREE.Mesh(mergeGeometries(l), steel); m.position.set(x, 0, z); m.rotation.y = a; sc.add(m);
    }
  }
  buildSites(sc) {
    this.terminals = {};
    for (const k in this.sites) {
      const p = this.sites[k];
      this.solid(p.x - 0.55, 0, p.z - 0.4, p.x + 0.55, 1.35, p.z + 0.4);
      this.box('liso', p.x - 0.55, 0, p.z - 0.4, p.x + 0.55, 1.0, p.z + 0.4, '#30383f'); this.box('liso', p.x - 0.62, 1.0, p.z - 0.47, p.x + 0.62, 1.09, p.z + 0.47, '#b8442a');
      for (let i = 0; i < 5; i++) this.box('liso', p.x - 0.36, 0.2 + i * 0.09, p.z + 0.39, p.x + 0.36, 0.24 + i * 0.09, p.z + 0.415, '#14181b');
      this.box('liso', p.x - 0.5, 1.12, p.z - 0.07, p.x + 0.5, 1.72, p.z + 0.02, '#1d2226'); this.box('liso', p.x - 0.4, 1.09, p.z + 0.12, p.x + 0.4, 1.12, p.z + 0.4, '#15191c');
      this.cyl('liso', p.x + 0.42, 1.0, 3.6, p.z - 0.25, 0.05, 0.025, '#59636b', 10);
      const scr = new THREE.MeshStandardMaterial({ color: 0x050a08, emissive: 0x4be08a, emissiveIntensity: 2, map: canvasTexture(256, 128, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 128); }, false), roughness: 0.2 });
      scr.emissiveMap = canvasTexture(256, 128, (x) => { x.fillStyle = '#122'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#fff'; const r = rng(k === 'A' ? 3 : 8); for (let i = 0; i < 9; i++) x.fillRect(14, 12 + i * 12, 40 + r() * 120, 5); x.font = '800 74px Archivo Variable, sans-serif'; x.fillText(k, 186, 92); }, false);
      for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.5), scr); m.position.set(p.x, 1.42, p.z + (s > 0 ? 0.023 : -0.073)); m.rotation.y = s > 0 ? 0 : Math.PI; sc.add(m); }
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10), new THREE.MeshStandardMaterial({ color: 0, emissive: 0x4be08a, emissiveIntensity: 6 }));
      bulb.position.set(p.x + 0.42, 3.65, p.z - 0.25); sc.add(bulb);
      this.terminals[k] = [scr, bulb.material];
      const paint = canvasTexture(512, 512, (x, w) => {
        x.strokeStyle = x.fillStyle = 'rgba(206,70,38,.9)'; x.lineWidth = 16; x.setLineDash([64, 30]); x.strokeRect(18, 18, w - 36, w - 36);
        x.font = '900 230px Archivo Variable, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(k, w / 2, w * 0.76);
        x.globalCompositeOperation = 'destination-out'; speckle(x, w, w, 9000, 0.9, 3, 5);
      }, false);
      const b = this.bounds[k], sq = new THREE.Mesh(new THREE.PlaneGeometry(b.max.x - b.min.x, b.max.z - b.min.z).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: paint, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.9 }));
      sq.position.set(p.x, 0.008, p.z); sq.receiveShadow = true; sq.renderOrder = -1; sc.add(sq);
    }
  }

  light(renderer) {
    const sc = this.scene, T = this.theme, dir = new THREE.Vector3(...T.sun);
    sc.fog = new THREE.Fog(T.fog[0], T.fog[1], T.fog[2]);
    const sun = (this.sun = new THREE.DirectionalLight(T.sunColor, T.sunPower)), S = Math.max(this.w2, this.d2) + 5;
    sun.position.copy(dir).normalize().multiplyScalar(85);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 175 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
    sc.add(sun);
    if (T.sombra) sc.add(new THREE.HemisphereLight(...T.sombra)); // clareia o lado que as lâmpadas não alcançam
    for (const [x, z, c] of T.lamps || []) { const l = new THREE.PointLight(c, 190, 30, 1.7); l.position.set(x, 6.4, z); sc.add(l); this.luzes.push([l, this.lamp(x, z, c)]); }
    const U = { s: { value: dir.normalize() }, a: { value: new THREE.Color(T.sky[0]) }, b: { value: new THREE.Color(T.sky[1]) }, sc: { value: new THREE.Color(T.sunColor) }, g: { value: new THREE.Color(T.ground) }, cl: { value: T.cloud }, night: { value: T.night ? 1 : 0 }, disc: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 s,a,b,sc,g;uniform float cl,night,disc;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){float v=0.,k=.5;for(int i=0;i<5;i++){v+=k*n(p);p=p*2.07+3.7;k*=.5;}return v;}
        void main(){vec3 v=normalize(d);float y=max(v.y,0.),sd=max(dot(v,s),0.);
          vec3 c=mix(a,b,pow(smoothstep(0.,.8,y),.6))*mix(1.35,1.,night);
          c+=sc*pow(sd,6.)*mix(.55,.05,night)*(1.-y*.6);
          vec2 q=v.xz/(y+.16);float k=fb(q*1.2+2.),k2=fb((q+s.xz*.25)*1.2+2.);
          float m=smoothstep(.45,.75,k)*smoothstep(.02,.24,y)*cl;
          c=mix(c,mix(a*.8+b*.25,sc*mix(1.5,.12,night),clamp(.45+(k-k2)*3.2+sd*.3,0.,1.)),m);
          if(night>.5){vec2 e=v.xz/(y+.2)*170.,z=floor(e);float t=h(z+7.3);c+=mix(vec3(1.,.86,.7),vec3(.8,.9,1.),h(z+3.1))*step(.9965,h(z))*(1.-smoothstep(.06,.24+t*.2,length(e-z-.5)))*(1.-m)*smoothstep(.05,.3,y)*(.5+t*t*3.2);c+=vec3(.75,.85,1.)*smoothstep(.99935,.9996,dot(v,s))*7.*disc;}
          else c+=sc*disc*(smoothstep(.9994,.9998,dot(v,s))*60.+pow(sd,350.)*3.);
          c=mix(g*mix(.7,.4,night),c,smoothstep(-.06,.02,v.y));
          gl_FragColor=vec4(c,1.);}`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat);
    const es = new THREE.Scene(); es.add(sky);
    if (renderer) { U.disc.value = 0; const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(es, 0.02, 1, 900); sc.environment = rt.texture; sc.environmentIntensity = T.ambient; pm.dispose(); this.env = rt; U.disc.value = 1; }
    sky.renderOrder = 10; sc.add(sky); // por último: só onde sobrou céu à vista
  }
  lamp(x, z, c) {
    const l = [new THREE.CylinderGeometry(0.06, 0.1, 6.6, 10).translate(0, 3.3, 0), new THREE.BoxGeometry(0.9, 0.1, 0.4).translate(0, 6.65, 0)].map((g) => g.toNonIndexed()), m = new THREE.Mesh(mergeGeometries(l), new THREE.MeshStandardMaterial({ color: 0x2a3034, roughness: 0.6 }));
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.32), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(14) }));
    m.position.set(x, 0, z); e.position.set(x, 6.58, z); this.scene.add(m, e);
    this.solid(x - 0.14, 0, z - 0.14, x + 0.14, 7, z + 0.14);
    return e.material;
  }
  dispose() { this.scene.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); this.sun.shadow.map?.dispose(); this.env?.dispose(); }

  // ── Colisão e linha de visão ──
  // Devolve a distância até a primeira parede (ou `max`), com a normal da face.
  ray(o, d, max = 200) {
    // Conta tudo com números soltos: isto roda centenas de vezes por quadro e não pode deixar lixo na memória
    const ox = o.x, oy = o.y, oz = o.z, ix = Math.abs(d.x) < 1e-9 ? 0 : 1 / d.x, iy = Math.abs(d.y) < 1e-9 ? 0 : 1 / d.y, iz = Math.abs(d.z) < 1e-9 ? 0 : 1 / d.z, S = this.solids; let best = max, eixo = -1;
    for (let n = 0; n < S.length; n++) {
      const s = S[n], A = s.min, B = s.max; if (s.vaza) continue; let t0 = 0, t1 = best, ax = -1, a, b;
      if (ix) { a = (A.x - ox) * ix; b = (B.x - ox) * ix; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; ax = 0; } if (b < t1) t1 = b; if (t0 > t1) continue; } else if (ox < A.x || ox > B.x) continue;
      if (iy) { a = (A.y - oy) * iy; b = (B.y - oy) * iy; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; ax = 1; } if (b < t1) t1 = b; if (t0 > t1) continue; } else if (oy < A.y || oy > B.y) continue;
      if (iz) { a = (A.z - oz) * iz; b = (B.z - oz) * iz; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; ax = 2; } if (b < t1) t1 = b; if (t0 > t1) continue; } else if (oz < A.z || oz > B.z) continue;
      if (ax >= 0 && t0 < best) { best = t0; eixo = ax; }
    }
    if (d.y < 0 && -oy / d.y < best) return { dist: -oy / d.y, normal: [1, 1] };
    return { dist: best, normal: eixo < 0 ? null : [eixo, -Math.sign(d.getComponent(eixo))] };
  }
  clear(a, b) {
    const d = new THREE.Vector3().subVectors(b, a), l = d.length();
    return this.ray(a, d.divideScalar(l || 1), l).dist >= l - 0.01;
  }
  overlaps(p, r, hh) {
    for (const s of this.solids) if (p.x + r > s.min.x && p.x - r < s.max.x && p.z + r > s.min.z && p.z - r < s.max.z && p.y + hh > s.min.y && p.y < s.max.y) return s;
    return null;
  }

  // ── Caminhos dos bots (A* numa grade de 1 m) ──
  buildNav() {
    this.nw = this.cols * CELL; this.nh = this.rows * CELL;
    this.free = new Uint8Array(this.nw * this.nh);
    const p = new THREE.Vector3();
    for (let j = 0; j < this.nh; j++) for (let i = 0; i < this.nw; i++) { p.set(i + 0.5 - this.w2, 0.05, j + 0.5 - this.d2); this.free[j * this.nw + i] = this.overlaps(p, 0.42, 1.7) ? 0 : 1; }
    // Só vale o que dá para alcançar a partir da defesa (ou de onde a horda encontra você)
    const a = this.nearestFree(this.zones.D[0] || this.zones.I[0]), seen = new Uint8Array(this.free.length), q = [a]; seen[a] = 1;
    while (q.length) { const n = q.pop(); for (const m of [n - 1, n + 1, n - this.nw, n + this.nw]) if (this.free[m] && !seen[m]) { seen[m] = 1; q.push(m); } }
    this.free = seen;
    this.open = []; seen.forEach((v, n) => v && this.open.push(n));
  }
  point(n) { return new THREE.Vector3((n % this.nw) + 0.5 - this.w2, 0, Math.floor(n / this.nw) + 0.5 - this.d2); }
  anywhere() { return this.point(this.open[Math.floor(Math.random() * this.open.length)]); }
  nearestFree(p) {
    const ci = Math.floor(p.x + this.w2), cj = Math.floor(p.z + this.d2);
    let best = -1, bd = 1e9;
    for (let r = 0; r < 6 && best < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 0 || j < 0 || i >= this.nw || j >= this.nh || !this.free[j * this.nw + i]) continue;
      const d = (i + 0.5 - this.w2 - p.x) ** 2 + (j + 0.5 - this.d2 - p.z) ** 2;
      if (d < bd) { bd = d; best = j * this.nw + i; }
    }
    return best;
  }
  path(from, to) {
    const { nw, nh, free } = this, a = this.nearestFree(from), b = this.nearestFree(to);
    if (a < 0 || b < 0) return [];
    const g = new Float32Array(nw * nh).fill(1e9), prev = new Int32Array(nw * nh).fill(-1), bx = b % nw, by = Math.floor(b / nw);
    const heap = [[0, a]];
    const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
    g[a] = 0;
    while (heap.length) {
      const [, n] = pop();
      if (n === b) break;
      const x = n % nw, y = Math.floor(n / nw);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy, m = Y * nw + X;
        if (X < 0 || Y < 0 || X >= nw || Y >= nh || !free[m] || !free[y * nw + X] || !free[Y * nw + x]) continue;
        const c = g[n] + (dx && dy ? 1.414 : 1);
        if (c < g[m]) { g[m] = c; prev[m] = n; push([c + Math.hypot(X - bx, Y - by), m]); }
      }
    }
    if (b !== a && prev[b] < 0) return [];
    const out = [];
    for (let n = b; n >= 0; n = prev[n]) out.push(this.point(n));
    return out.reverse();
  }
  // ── Rota da horda ── uma conta só, a partir do jogador, serve para todos os zumbis: cada casa guarda a distância até ele
  miraEm(p) {
    const { nw, nh, free } = this, a = this.nearestFree(p); if (a < 0) return;
    const D = (this.dist ??= new Uint16Array(nw * nh)), F = (this.fila ??= Array.from({ length: 16 }, () => [])); D.fill(65535); D[a] = 0; for (const l of F) l.length = 0; F[0].push(a);
    for (let d = 0, vazias = 0; vazias < 16; d++) { // filas por distância: 10 em linha reta, 14 na diagonal
      const l = F[d & 15]; if (!l.length) { vazias++; continue; } vazias = 0;
      for (const n of l) {
        if (D[n] !== d) continue; const x = n % nw, l1 = x > 0 && free[n - 1], r1 = x < nw - 1 && free[n + 1], u1 = n >= nw && free[n - nw], b1 = n < nw * (nh - 1) && free[n + nw], vai = (m, c) => { if (d + c < D[m]) { D[m] = d + c; F[(d + c) & 15].push(m); } };
        if (l1) vai(n - 1, 10); if (r1) vai(n + 1, 10); if (u1) vai(n - nw, 10); if (b1) vai(n + nw, 10);
        if (l1 && u1 && free[n - nw - 1]) vai(n - nw - 1, 14); if (r1 && u1 && free[n - nw + 1]) vai(n - nw + 1, 14); if (l1 && b1 && free[n + nw - 1]) vai(n + nw - 1, 14); if (r1 && b1 && free[n + nw + 1]) vai(n + nw + 1, 14);
      }
      l.length = 0;
    }
  }
  /** Distância andando até o jogador, em metros (Infinity se não há caminho) */
  longe(p) { const n = this.nearestFree(p), d = n < 0 || !this.dist ? 65535 : this.dist[n]; return d === 65535 ? Infinity : d / 10; }
  /** Próximo ponto para quem está em `p` seguir a rota */
  rumo(p, out) {
    let n = this.nearestFree(p); if (n < 0 || !this.dist) return null; const { nw, free, dist: D } = this;
    for (let k = 0; k < 2; k++) { let m = n; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = n + dy * nw + dx; if (!free[q] || D[q] >= D[m]) continue; if (dx && dy && (!free[n + dx] || !free[n + dy * nw])) continue; m = q; } n = m; }
    return out.set((n % nw) + 0.5 - this.w2, 0, Math.floor(n / nw) + 0.5 - this.d2);
  }
  // Ponto livre qualquer num raio em volta
  around(p, r) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.283, q = new THREE.Vector3(p.x + Math.cos(a) * r * Math.random(), 0, p.z + Math.sin(a) * r * Math.random());
      if (this.free[Math.floor(q.z + this.d2) * this.nw + Math.floor(q.x + this.w2)]) return q;
    }
    return p.clone();
  }
  radar(px) {
    const c = document.createElement('canvas');
    c.width = this.cols * px; c.height = this.rows * px;
    const x = c.getContext('2d'), col = { '#': '#1d1a2200', '.': '#8d8378', T: '#8d8378', D: '#8d8378', A: '#c9784f', B: '#c9784f', C: '#4d4a50', c: '#645d58', w: '#645d58', p: '#5a5554' };
    this.plan.forEach((r, j) => [...r].forEach((ch, i) => { x.fillStyle = col[ch] || (ch === 'j' ? '#c9784f' : ch === 'z' ? '#3a2526' : /\d/.test(ch) && !this.portas[ch]?.aberta ? '#b8902e' : col['.']); x.fillRect(i * px, j * px, px, px); }));
    x.fillStyle = '#fff4df'; x.font = `800 ${px * 3}px Archivo Variable, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const k in this.sites) x.fillText(k, ((this.sites[k].x + this.w2) / CELL) * px, ((this.sites[k].z + this.d2) / CELL) * px);
    return c;
  }
}
