import * as THREE from 'three';
import { Sol } from '../../shared/sol.js';
import { PROFUNDIDADE } from '../../shared/shell.js';
import { rng } from '../../shared/util.js';
import { canvasTexture, speckle } from '../../shared/textures.js';
import { MAPS } from './maps.js';
import { abreSuperficies, material } from './superficies.js';
import { ADESIVO } from './letreiros.js';
import { montaCenario } from './cenario.js';
import { Pecas } from './pecas.js';
import { Soltos } from './soltos.js';
import { Rebate, vesteRebate } from './rebate.js';
import { DA_TEXTURA, MATERIAL } from './materiais.js';
import { Colisao } from './fisica/colisao.js';
import { Mundo } from './fisica/mundo.js';
import { ALTO, LAJE, ergue, lePlanta } from './fisica/planta.js';

export const CELL = 2;
const HEIGHT = { C: ALTO.C, E: ALTO.E, c: 1.1, w: 1.05 };
export const FEITOS = { porto: { tablado: 'concreto', escada: 'concreto', rampa: 'madeira' }, vila: { tablado: 'pedra', escada: 'pedra', rampa: 'pedra' }, estacao: { tablado: 'concreto', escada: 'concreto', rampa: 'concreto' }, quarentena: { tablado: 'concreto', escada: 'concreto', rampa: 'madeira' } };
const PISOS = { porto: 'concreto', vila: 'pedra', estacao: 'concreto', quarentena: 'concreto' }; // do que é o chão de cada mapa
const RD = new THREE.Vector3(), PERTO = [];
const VIZ = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]], CHAO = { t: 0, x: 0, y: 0, z: 0, s: null }; // VIZ: na ordem dos bits de `vai`
const MOLHA = { porto: 0.1, vila: 0.06, estacao: 0.62, quarentena: 0.34 }; // poças no chão

export class GameMap {
  constructor(id, renderer, lado = 1024) {
    this.id = id;
    this.def = MAPS[id];
    this.theme = this.def.theme;
    this.plan = this.def.plan.trim().split('\n');
    this.cols = this.plan[0].length; this.rows = this.plan.length;
    if (this.plan.some((r) => r.length !== this.cols)) throw new Error(`Mapa ${id} com linhas de tamanhos diferentes`);
    this.w2 = (this.cols * CELL) / 2; this.d2 = (this.rows * CELL) / 2;
    this.scene = new THREE.Scene();
    this.col = new Colisao(this.w2, this.d2); // toda a colisão do mapa mora aqui
    this.planta = lePlanta(this.plan, CELL, this.w2, this.d2);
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
    this.colide();
    if (renderer !== null) { this.build(renderer, lado); this.light(renderer); this.rebater(); } // sem tela (renderer nulo) sobra só o que as regras e os testes usam
    this.buildNav();
    this.mundo = new Mundo(this.col, this.planta); if (renderer !== null) this.vistos = new Soltos(this); // o que a física move, e o que se vê disso
  }
  get chao() { return PISOS[this.id]; }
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
  solid(x0, y0, z0, x1, y1, z1, vaza = false, feito = 'metal') { return this.col.caixa(x0, y0, z0, x1, y1, z1, vaza, feito); }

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
  montaHorda() { // só colisão; o que se vê sai de cenario.js e palco.js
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
    P.aberta = true; for (const s of P.solidos) this.col.tira(s); this.buildNav();
  }

  // Partida nova: portões fechados outra vez
  fechaPortas() {
    let mudou = false; for (const P of Object.values(this.portas)) if (P.aberta) { P.aberta = false; for (const s of P.solidos) this.col.poe(s); mudou = true; } if (mudou) this.buildNav();
  }


  // ── Colisão: caixas, rampas e degraus. O que se vê sai de cenario.js ──
  colide() {
    const T = this.theme, P = this.rects('p'), meio = (r) => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
    const PAREDE = T.wall === 'tijolo' ? 'tijolo' : 'reboco', BLOCO = { conteiner: 'metal', vagao: 'metal', barraca: 'madeira' }[T.tall] || 'metal', BAIXO = T.low === 'caixote' ? 'madeira' : 'concreto';
    for (const r of this.rects('#')) this.solid(r.x0, 0, r.z0, r.x1, 14, r.z1, false, PAREDE).parede = true;
    for (const r of this.rects('C')) this.solid(r.x0, 0, r.z0, r.x1, HEIGHT.C, r.z1, false, BLOCO);
    for (const r of this.rects('c')) for (let x = r.x0 + 1; x < r.x1; x += CELL) for (let z = r.z0 + 1; z < r.z1; z += CELL) this.solid(x - 0.72, 0, z - 0.72, x + 0.72, HEIGHT.c, z + 0.72, false, BAIXO);
    for (const r of this.rects('w')) this.solid(r.x0 + 0.6, 0, r.z0, r.x1 - 0.6, HEIGHT.w, r.z1, false, 'concreto');
    if (T.wall === 'casario') { const [x, z] = meio(P[0]); this.solid(x - 1.65, 0, z - 1.65, x + 1.65, 0.75, z + 1.65, false, 'concreto'); this.solid(x - 0.45, 0, z - 0.45, x + 0.45, 3.4, z + 0.45, false, 'concreto'); } else for (const r of P) { const [x, z] = meio(r); this.solid(x - 0.32, 0, z - 0.32, x + 0.32, 6, z + 0.32, false, T.wall === 'tijolo' ? 'metal' : 'concreto'); }
    const F = FEITOS[this.id]; for (const r of this.rects('E')) this.solid(r.x0, 0, r.z0, r.x1, HEIGHT.E, r.z1, false, F.tablado); for (const r of this.rects('_')) this.solid(r.x0, 0, r.z0, r.x1, LAJE, r.z1, false, F.tablado);
    ergue(this.col, this.planta, F);
    if (this.horda) this.montaHorda();
    for (const p of Object.values(this.sites)) this.solid(p.x - 0.55, 0, p.z - 0.4, p.x + 0.55, 1.35, p.z + 0.4); // terminais
    for (const [x, z] of T.lamps || []) this.solid(x - 0.14, 0, z - 0.14, x + 0.14, 7, z + 0.14); // postes
  }
  build(renderer, lado) {
    const sc = this.scene, T = this.theme, { w2, d2 } = this;
    abreSuperficies(renderer, lado);
    const op = { chave: this.id, molha: MOLHA[this.id], laje: this.id === 'porto' || this.horda ? 4 : 2, noite: T.night ? 1 : 0 }, c = (this.cenario = montaCenario(this, (n) => material(n, n.startsWith('piso_') || n === 'janelas' ? op : undefined), ADESIVO));
    sc.add(...c.malhas, ...c.longe); this.guardaParedes(c.paredes);
    // Só a profundidade, antes de tudo: parede atrás de parede não chega a ser pintada. Friso, grade e cano ficam de fora: são muitos triângulos e não tapam nada
    const tapam = (g) => { const a = g.attributes.position.array; let s = 0; for (let i = 0; i < a.length; i += 9) { const ux = a[i + 3] - a[i], uy = a[i + 4] - a[i + 1], uz = a[i + 5] - a[i + 2], vx = a[i + 6] - a[i], vy = a[i + 7] - a[i + 1], vz = a[i + 8] - a[i + 2]; s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; } return s / (a.length / 9) > 0.1; }; // metros quadrados por triângulo
    for (const m of c.malhas) if (m.material.isMeshStandardMaterial && !m.material.transparent && m.material.side === THREE.FrontSide && !m.userData.perto && m.name !== 'vidro' && m.name !== 'letra' && tapam(m.geometry)) { const q = new THREE.Mesh(m.geometry, PROFUNDIDADE); q.renderOrder = -10; q.matrixAutoUpdate = false; sc.add(q); }
    this.miudos = c.malhas.filter((m) => m.userData.perto);
    if (this.id !== 'vila') { const out = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2).translate(0, -0.06, 0), new THREE.MeshStandardMaterial({ color: T.ground, roughness: 1 })); sc.add(out); }
    // Sombra de contato: escurece o chão perto das paredes
    const ao = canvasTexture(this.cols * 16, this.rows * 16, (x, w, h) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d');
      this.plan.forEach((r, j) => [...r].forEach((ch, i) => { if ('#CcwPjE'.includes(ch)) { q.fillStyle = '#CE'.includes(ch) ? 'rgba(0,0,0,.95)' : 'rgba(0,0,0,.6)'; const m = ch === 'c' ? 2 : 0; q.fillRect(i * 16 + m, j * 16 + m, 16 - m * 2, 16 - m * 2); } }));
      x.filter = 'blur(6px)'; x.globalAlpha = 0.55; x.drawImage(c, 0, 0);
    }, false);
    const am = new THREE.Mesh(new THREE.PlaneGeometry(w2 * 2, d2 * 2).rotateX(-Math.PI / 2).translate(0, 0.03, 0), new THREE.MeshBasicMaterial({ map: ao, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    am.renderOrder = -2; sc.add(am); // pintura do chão antes de tudo que é transparente: a fumaça fica por cima
    this.buildSites(sc);
  }
  /** Conta ao Tapado (shared/tapado.js) quais prédios escondem o que está atrás deles e quais peças ele pode esconder */
  tapa(t) {
    const { malhas, H } = this.cenario; this.cenario = null;
    for (const r of this.rects('#')) { // o miolo de cada prédio, sem reboco nem beiral
      let topo = 99; for (let j = Math.round((r.z0 + this.d2) / CELL); j < Math.round((r.z1 + this.d2) / CELL); j++) for (let i = Math.round((r.x0 + this.w2) / CELL); i < Math.round((r.x1 + this.w2) / CELL); i++) topo = Math.min(topo, H[j * this.cols + i]);
      if (topo > 2) t.muro((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, (r.x1 - r.x0) / 2 - 0.17, (r.z1 - r.z0) / 2 - 0.17, 0, 1, topo - 0.05);
    }
    const suas = new Set(malhas.map((m) => m.geometry)); this.scene.traverse((o) => { if (!o.isMesh || !suas.has(o.geometry)) return; const g = o.geometry; g.boundingBox || g.computeBoundingBox(); t.peca(o, g.boundingBox); });
  }
  /** Detalhe pequeno demais para se ver de longe não é desenhado */
  poda(p, ate) { for (const m of this.miudos) { const b = m.geometry.boundingSphere; m.visible = p.distanceTo(b.center) - b.radius < ate; } }
  // Luz rebatida: céu, sol e postes, com a planta fazendo sombra
  rebater() {
    const T = this.theme, L = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; }, [a, b] = T.sky.map(L), sc = L(T.sunColor), g = L(T.ground), s = new THREE.Vector3(...T.sun).normalize(), nt = T.night ? 1 : 0, M = (x, y, t) => x + (y - x) * t, am = T.ambient;
    const ceu = (x, y, z) => { if (y < 0) return g.map((v) => v * M(0.7, 0.4, nt) * am); const k = Math.min(1, y / 0.8), q = (k * k * (3 - 2 * k)) ** 0.6, sd = Math.max(0, x * s.x + y * s.y + z * s.z), nv = 0.45 * T.cloud * Math.min(1, y / 0.24); return [0, 1, 2].map((i) => { const c = M(a[i], b[i], q) * M(1.35, 1, nt) + sc[i] * sd ** 6 * M(0.55, 0.05, nt) * (1 - y * 0.6), n = M(a[i] * 0.8 + b[i] * 0.25, sc[i] * M(1.5, 0.12, nt), 0.45 + sd * 0.3); return M(c, n, nv) * am; }); };
    const cor = this.cenario.cor.map((c) => (c ? c.map((v) => v * 0.72) : [0.2, 0.2, 0.2])), chao = { porto: [0.21, 0.195, 0.17], vila: [0.2, 0.175, 0.145], estacao: [0.11, 0.11, 0.115], quarentena: [0.13, 0.125, 0.115] }[this.id];
    this.rebate = new Rebate({ cols: this.cols, rows: this.rows, cel: CELL, altura: this.cenario.H, cor, chao, ceu, sol: s.toArray(), solCor: sc.map((v) => v * T.sunPower), lampadas: this.lampadas.map((l) => ({ x: l.position.x, y: l.position.y, z: l.position.z, cor: l.color.toArray(), forca: l.intensity, alcance: l.distance, queda: l.decay })) });
    this.rebate.liga(); vesteRebate(this.scene);
  }
  buildSites(sc) {
    this.terminals = {};
    for (const k in this.sites) {
      const p = this.sites[k];
      const scr = new THREE.MeshStandardMaterial({ color: 0x050a08, emissive: 0x4be08a, emissiveIntensity: 2, map: canvasTexture(256, 128, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 128); }, false), roughness: 0.2 });
      scr.emissiveMap = canvasTexture(256, 128, (x) => { x.fillStyle = '#122'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#fff'; const r = rng(k === 'A' ? 3 : 8); for (let i = 0; i < 9; i++) x.fillRect(14, 12 + i * 12, 40 + r() * 120, 5); x.font = '800 74px Archivo Variable, sans-serif'; x.fillText(k, 186, 92); }, false);
      for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.5), scr); m.position.set(p.x, 1.42, p.z + (s > 0 ? 0.023 : -0.073)); m.rotation.y = s > 0 ? 0 : Math.PI; sc.add(m); }
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10), new THREE.MeshStandardMaterial({ color: 0, emissive: 0x4be08a, emissiveIntensity: 6 }));
      bulb.position.set(p.x + 0.42, 3.65, p.z - 0.25); sc.add(bulb);
      this.terminals[k] = [scr, bulb.material];
      const paint = canvasTexture(512, 512, (x, w) => {
        x.strokeStyle = x.fillStyle = 'rgba(158,72,50,.82)'; x.lineWidth = 16; x.setLineDash([64, 30]); x.strokeRect(18, 18, w - 36, w - 36);
        x.font = '900 230px Archivo Variable, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(k, w / 2, w * 0.76);
        x.globalCompositeOperation = 'destination-out'; speckle(x, w, w, 9000, 0.9, 3, 5);
      }, false);
      const b = this.bounds[k], sq = new THREE.Mesh(new THREE.PlaneGeometry(b.max.x - b.min.x, b.max.z - b.min.z).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: paint, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.9 }));
      sq.position.set(p.x, 0.024, p.z); sq.receiveShadow = true; sq.renderOrder = -1; sc.add(sq);
    }
  }

  light(renderer) {
    const sc = this.scene, T = this.theme, dir = new THREE.Vector3(...T.sun);
    sc.fog = new THREE.Fog(T.fog[0], T.fog[1], T.fog[2]);
    const sun = (this.sun = new Sol(T.sunColor, T.sunPower)), S = Math.max(this.w2, this.d2) + 5;
    sun.position.copy(dir).normalize();
    Object.assign(sun.longe, { raio: S, alcance: 85, normal: 0.035, folga: 0.07 }); Object.assign(sun.perto, { raio: 13, alcance: 85, normal: 0.012, folga: 0.012 });
    sc.add(sun);
    this.lampadas = [];
    for (const [x, z, c] of T.lamps || []) { const l = new THREE.PointLight(c, 190, 30, 1.7); l.position.set(x, 6.4, z); sc.add(l); this.lampadas.push(l); this.luzes.push([l, this.lamp(x, z, c)]); }
    const U = { s: { value: dir.normalize() }, a: { value: new THREE.Color(T.sky[0]) }, b: { value: new THREE.Color(T.sky[1]) }, sc: { value: new THREE.Color(T.sunColor) }, g: { value: new THREE.Color(T.ground) }, cl: { value: T.cloud }, night: { value: T.night ? 1 : 0 }, disc: { value: 1 } };
    this.disco = U.disc; this.halos = this.lampadas.map((l) => ({ p: l.position, c: l.color, k: 0.012 })); // luz dos postes no ar da noite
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
  lamp(x, z, c) { // poste de ferro com dois refletores
    const p = new Pecas(), cor = new THREE.Color(c); p.em(7, x, 0.7); p.caixa('concreto', x - 0.24, 0, z - 0.24, x + 0.24, 0.22, z + 0.24, '#bdb7ab', { ch: 0.03 }); p.torno('metal', x, 0.22, z, [[0.15, 0], [0.15, 0.05], [0.12, 0.08], [0.11, 0.9], [0.13, 0.94], [0.13, 1], [0.085, 1.05], [0.06, 6.2], [0.08, 6.25], [0.05, 6.4], [0, 6.42]], '#3d4748', 14); p.caixa('metal', x + 0.085, 0.6, z - 0.06, x + 0.14, 1.0, z + 0.06, '#566062', { ch: 0.01 });
    p.cano('metal', [[x - 0.75, 6.42, z], [x + 0.75, 6.42, z]], 0.035, '#3d4748', 8); for (const s of [-1, 1]) { const X = x + s * 0.62; p.caixa('metal', X - 0.24, 6.46, z - 0.2, X + 0.24, 6.66, z + 0.2, '#2f3738', { ch: 0.03 }); for (let i = 0; i < 6; i++) p.caixa('metal', X - 0.2 + i * 0.075, 6.66, z - 0.16, X - 0.18 + i * 0.075, 6.74, z + 0.16, '#2f3738'); p.quad('luz', [X - 0.2, 6.455, z - 0.16], [X + 0.2, 6.455, z - 0.16], [X + 0.2, 6.455, z + 0.16], [X - 0.2, 6.455, z + 0.16], [0, -1, 0], cor.clone().multiplyScalar(16)); }
    let luz; for (const m of p.malhas(material)) { m.castShadow = false; if (m.name === 'luz') luz = m.material = m.material.clone(); this.scene.add(m); } // material só deste poste: o modo zumbis apaga e pisca cada um
    return luz;
  }
  dispose() { this.vistos?.dispose(); this.scene.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); this.sun.shadow.map?.dispose(); this.env?.dispose(); this.rebate?.solta(); }

  // ── Colisão e linha de visão ──
  // Devolve a distância até a primeira coisa (ou `max`), com a normal da face, o material e o corpo solto acertado, se for um
  ray(o, d, max = 200, soltos = true) { const r = this.col.raio(o, d, max, CHAO, soltos); return { dist: r.t, normal: r.s ? new THREE.Vector3(r.x, r.y, r.z) : null, feito: r.s?.feito, corpo: r.s?.corpo ?? null, parede: !!r.s?.parede }; }
  // Fachadas separadas pelo plano em que estão: achar a certa é olhar três ou quatro, não o mapa inteiro
  guardaParedes(l) {
    this.paredes = new Map();
    for (const { f, m, y0, y1 } of l) { const eixo = f.n[0] ? 0 : 2, o = f.P(0, 0, 0), k = `${eixo}|${o[eixo].toFixed(1)}`; if (!this.paredes.has(k)) this.paredes.set(k, []); this.paredes.get(k).push({ s: f.n[eixo], ini: o[2 - eixo], len: f.len, y0, y1, m: DA_TEXTURA[m] || m, vaos: f.vaos, relevos: f.relevos || [] }); }
  }
  feitoEm(p, h) { return this.pele(p, h)[0]; }
  /** O que se vê no ponto `p` da batida `h`: [material, quanto salta da parede]. Porta de aço, vidraça, coluna e batente contam, não só o prédio */
  pele(p, h) {
    if (h.feito === 'chao') return [this.chao, 0]; if (!h.parede || Math.abs(h.normal.y) > 0.5) return [DA_TEXTURA[h.feito] || h.feito, 0];
    const eixo = Math.abs(h.normal.x) > 0.5 ? 0 : 2, s = Math.sign(h.normal.getComponent(eixo)), l = this.paredes?.get(`${eixo}|${p.getComponent(eixo).toFixed(1)}`), a = p.getComponent(2 - eixo);
    if (l) for (const q of l) { const u = a - q.ini; if (q.s !== s || u < 0 || u > q.len || p.y < q.y0 || p.y > q.y1) continue; const v = q.vaos.find((v) => u > v[0] && u < v[1] && p.y > v[2] && p.y < v[3]); let feito = v?.[4] || q.m, sai = v ? -0.12 : 0;
      for (const r of q.relevos) if (r[4] > sai && u > r[0] && u < r[1] && p.y > r[2] && p.y < r[3]) { sai = r[4]; const m = DA_TEXTURA[r[5]] || r[5]; if (MATERIAL[m]) feito = m; } return [feito, sai]; }
    return [h.feito, 0];
  }
  /** O bloco em volta de um ponto, se houver. `soltos`: conta também caixas e portas */
  blocoEm(x, y, z, soltos = true) {
    const L = this.col.perto(x - 1e-3, y - 1e-3, z - 1e-3, x + 1e-3, y + 1e-3, z + 1e-3, PERTO, soltos);
    fora: for (const s of L) { if (s.vaza || s === this.col.terra) continue; const { WN, WD, forma } = s.p; for (let f = 0; f < forma.nf; f++) if (WN[f * 3] * x + WN[f * 3 + 1] * y + WN[f * 3 + 2] * z > WD[f]) continue fora; return s; }
    return null;
  }
  /** A bala está em `p`, na pele de um bloco. Diz por onde ela sai e a que distância, juntando blocos encostados; null se há mais de `max` metros de miolo */
  atravessa(p, v, max) {
    let t = 1e-3, ultimo = null; const n = new THREE.Vector3();
    for (let k = 0; k < 8; k++) {
      const x = p.x + v.x * t, y = p.y + v.y * t, z = p.z + v.z * t; if (t > max || y < 0) return null;
      const s = this.blocoEm(x, y, z); if (!s) return ultimo && { dist: t, normal: n, feito: ultimo.feito, parede: !!ultimo.parede, corpo: ultimo.corpo ?? null };
      const { WN, WD, forma } = s.p; let sai = 1e9; for (let f = 0; f < forma.nf; f++) { const a = WN[f * 3], b = WN[f * 3 + 1], c = WN[f * 3 + 2], d = a * v.x + b * v.y + c * v.z; if (d < 1e-9) continue; const q = (WD[f] - a * p.x - b * p.y - c * p.z) / d; if (q < sai) { sai = q; n.set(a, b, c); } }
      t = sai + 1e-3; ultimo = s;
    }
    return null;
  }
  /** `soltos`: caixas e portas também tapam a vista */
  clear(a, b, soltos = true) {
    RD.subVectors(b, a); const l = RD.length(); return this.col.raio(a, RD.divideScalar(l || 1), l, CHAO, soltos).t >= l - 0.01;
  }
  /** Altura do chão embaixo de um ponto */
  piso(x, y, z) { return this.col.piso(x, y, z, CHAO); }

  // ── Caminhos dos bots (A* numa grade de 1 m) ──
  // Cada casa guarda a altura do chão e para quais das oito vizinhas dá para andar: degrau e rampa ligam, beirada não
  buildNav() {
    const { col, w2, d2 } = this, nw = (this.nw = this.cols * CELL), nh = (this.nh = this.rows * CELL), alt = (this.alt = new Float32Array(nw * nh)), livre = new Uint8Array(nw * nh), vai = (this.vai = new Uint8Array(nw * nh));
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
      const n = j * nw + i, x = i + 0.5 - w2, z = j + 0.5 - d2, y = (alt[n] = col.piso(x, this.plan[j >> 1][i >> 1] === 'P' ? 2 : 3, z, CHAO));
      livre[n] = Colisao.pisavel(CHAO.s, CHAO.y) && col.cabe(x, y + 0.44, z, 0.42, 1.3) ? 1 : 0; // 0,44: um degrau ao lado não atrapalha
    }
    const liga = (a, b) => { // anda de uma casa à outra olhando o chão a cada 20 cm
      if (!livre[a] || !livre[b]) return false; let y = alt[a]; const ax = (a % nw) + 0.5 - w2, az = Math.floor(a / nw) + 0.5 - d2, bx = (b % nw) + 0.5 - w2, bz = Math.floor(b / nw) + 0.5 - d2, topo = Math.max(alt[a], alt[b]) + 0.9;
      for (let k = 1; k <= 5; k++) { const h = col.piso(ax + ((bx - ax) * k) / 5, topo, az + ((bz - az) * k) / 5, CHAO); if (Math.abs(h - y) > 0.46 || !Colisao.pisavel(CHAO.s, CHAO.y)) return false; y = h; } return true;
    };
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) { const n = j * nw + i; if (i < nw - 1 && liga(n, n + 1)) { vai[n] |= 2; vai[n + 1] |= 1; } if (j < nh - 1 && liga(n, n + nw)) { vai[n] |= 8; vai[n + nw] |= 4; } }
    for (let n = 0; n < vai.length; n++) for (let k = 4; k < 8; k++) { const [x, z] = VIZ[k], h = x < 0 ? 1 : 2, v = z < 0 ? 4 : 8; if (vai[n] & h && vai[n] & v && vai[n + x] & v && vai[n + z * nw] & h) vai[n] |= 1 << k; } // na diagonal só com os dois lados livres
    // Só vale o que dá para alcançar a partir da defesa (ou de onde a horda encontra você)
    this.free = livre; const a = this.nearestFree(this.zones.D[0] || this.zones.I[0]), seen = new Uint8Array(nw * nh), q = [a]; seen[a] = 1;
    while (q.length) { const n = q.pop(); for (let k = 0; k < 4; k++) { const m = n + VIZ[k][0] + VIZ[k][1] * nw; if (vai[n] & (1 << k) && !seen[m]) { seen[m] = 1; q.push(m); } } }
    this.free = seen;
    this.open = []; seen.forEach((v, n) => v && this.open.push(n));
  }
  point(n) { return new THREE.Vector3((n % this.nw) + 0.5 - this.w2, this.alt[n], Math.floor(n / this.nw) + 0.5 - this.d2); }
  anywhere() { return this.point(this.open[Math.floor(Math.random() * this.open.length)]); }
  nearestFree(p) {
    const ci = Math.floor(p.x + this.w2), cj = Math.floor(p.z + this.d2);
    let best = -1, bd = 1e9;
    for (let r = 0; r < 6 && best < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 0 || j < 0 || i >= this.nw || j >= this.nh || !this.free[j * this.nw + i]) continue;
      const n = j * this.nw + i, dy = Math.max(0, Math.abs(this.alt[n] - p.y) - 0.8), d = (i + 0.5 - this.w2 - p.x) ** 2 + (j + 0.5 - this.d2 - p.z) ** 2 + dy * dy * 3; // de cima do contêiner, o chão ao lado não é o mais perto
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  path(from, to) {
    const { nw, nh, vai, alt } = this, a = this.nearestFree(from), b = this.nearestFree(to);
    if (a < 0 || b < 0) return [];
    const g = new Float32Array(nw * nh).fill(1e9), prev = new Int32Array(nw * nh).fill(-1), bx = b % nw, by = Math.floor(b / nw);
    const heap = [[0, a]];
    const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
    g[a] = 0;
    while (heap.length) {
      const [, n] = pop();
      if (n === b) break;
      for (let k = 0; k < 8; k++) {
        if (!(vai[n] & (1 << k))) continue; const m = n + VIZ[k][0] + VIZ[k][1] * nw, c = g[n] + (k > 3 ? 1.414 : 1) + Math.abs(alt[m] - alt[n]) * 0.6;
        if (c < g[m]) { g[m] = c; prev[m] = n; push([c + Math.hypot((m % nw) - bx, Math.floor(m / nw) - by), m]); }
      }
    }
    if (b !== a && prev[b] < 0) return [];
    const out = [];
    for (let n = b; n >= 0; n = prev[n]) out.push(this.point(n));
    return out.reverse();
  }
  // ── Rota da horda ── uma conta só, a partir do jogador, serve para todos os zumbis: cada casa guarda a distância até ele
  miraEm(p) {
    const { nw, nh, vai } = this, a = this.nearestFree(p); if (a < 0) return;
    const D = (this.dist ??= new Uint16Array(nw * nh)), F = (this.fila ??= Array.from({ length: 16 }, () => [])); D.fill(65535); D[a] = 0; for (const l of F) l.length = 0; F[0].push(a);
    for (let d = 0, vazias = 0; vazias < 16; d++) { // filas por distância: 10 em linha reta, 14 na diagonal
      const l = F[d & 15]; if (!l.length) { vazias++; continue; } vazias = 0;
      for (const n of l) {
        if (D[n] !== d) continue; const v = vai[n];
        for (let k = 0; k < 8; k++) { if (!(v & (1 << k))) continue; const m = n + VIZ[k][0] + VIZ[k][1] * nw, c = d + (k > 3 ? 14 : 10); if (c < D[m]) { D[m] = c; F[c & 15].push(m); } }
      }
      l.length = 0;
    }
  }
  /** Distância andando até o jogador, em metros (Infinity se não há caminho) */
  longe(p) { const n = this.nearestFree(p), d = n < 0 || !this.dist ? 65535 : this.dist[n]; return d === 65535 ? Infinity : d / 10; }
  /** Próximo ponto para quem está em `p` seguir a rota */
  rumo(p, out) {
    let n = this.nearestFree(p); if (n < 0 || !this.dist) return null; const { nw, vai, dist: D } = this;
    for (let i = 0; i < 2; i++) { let m = n; for (let k = 0; k < 8; k++) { if (!(vai[n] & (1 << k))) continue; const q = n + VIZ[k][0] + VIZ[k][1] * nw; if (D[q] < D[m]) m = q; } n = m; }
    return out.set((n % nw) + 0.5 - this.w2, this.alt[n], Math.floor(n / nw) + 0.5 - this.d2);
  }
  // Ponto livre qualquer num raio em volta
  around(p, r) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.283, q = new THREE.Vector3(p.x + Math.cos(a) * r * Math.random(), 0, p.z + Math.sin(a) * r * Math.random());
      const n = Math.floor(q.z + this.d2) * this.nw + Math.floor(q.x + this.w2); if (this.free[n]) { q.y = this.alt[n]; return q; }
    }
    return p.clone();
  }
  radar(px) {
    const c = document.createElement('canvas');
    c.width = this.cols * px; c.height = this.rows * px;
    const x = c.getContext('2d'), col = { '#': '#1d1a2200', '.': '#8d8378', T: '#8d8378', D: '#8d8378', A: '#c9784f', B: '#c9784f', C: '#4d4a50', c: '#645d58', w: '#645d58', p: '#5a5554', E: '#7a7068', e: '#8a7f74', R: '#8a7f74', S: '#6b6a70', _: '#948a7e', P: '#a07a4e' };
    this.plan.forEach((r, j) => [...r].forEach((ch, i) => { x.fillStyle = col[ch] || (ch === 'j' ? '#c9784f' : ch === 'z' ? '#3a2526' : /\d/.test(ch) && !this.portas[ch]?.aberta ? '#b8902e' : col['.']); x.fillRect(i * px, j * px, px, px); }));
    x.fillStyle = '#fff4df'; x.font = `800 ${px * 3}px Archivo Variable, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const k in this.sites) x.fillText(k, ((this.sites[k].x + this.w2) / CELL) * px, ((this.sites[k].z + this.d2) / CELL) * px);
    return c;
  }
}
