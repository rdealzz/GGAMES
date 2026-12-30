// Bancada da arma em primeira pessoa: põe a arma na mão de alguém, provoca uma coisa por vez e mede em milímetros, graus,
// milissegundos e pixels. Roda no Node, sem placa de vídeo: as mãos têm só os ossos e a arma só as peças que se mexem.
// Usada por viewmodel.test.mjs (confere) e por `npm run regua` (mostra a tabela).
import './ambiente.mjs';
import * as THREE from 'three';
const D = '../src/games/ultima-rodada/', { Fighter } = await import(D + 'fighter.js'), { newGun, WEAPONS } = await import(D + 'weapons.js'), { GUN_INFO } = await import(D + 'medidas.js'), { MOV } = await import(D + 'movimento.js'), { Mao } = await import(D + 'maos.js'), { rng } = await import('../src/shared/util.js'), { Game } = await import(D + 'game.js'), { GameMap } = await import(D + 'map.js'), { PASSO } = await import(D + 'fisica/materiais.js');
const { ViewModel } = await import(D + 'viewmodel/viewmodel.js');

export const GRAU = 180 / Math.PI;
const TELA = [1920, 1080], r1 = (v, n = 1) => { const x = +v.toFixed(n); return x === 0 ? 0 : x; };
/** Um mapa de mentira, com só o que a luz da arma pergunta */
export const mapaFalso = () => ({ scene: { environment: null }, theme: { ambient: 1, night: false, sunColor: '#ffffff', sun: [0.4, 0.8, 0.3], sunPower: 3 }, lampadas: [], rebate: null });
const oca = () => { const root = new THREE.Group(), gun = new THREE.Group(), mag = new THREE.Group(), bolt = new THREE.Group(); gun.add(mag, bolt); root.add(gun); root.userData = { gun, mag, bolt }; return root; };
const osso = () => ({ d: new Mao([]), e: new Mao([], true) });
export function criaVisao(aspecto = TELA[0] / TELA[1]) { const vm = new ViewModel({ constroi: oca, veste: osso }); vm.vesteMaos(); vm.proporcao(aspecto); vm.use(mapaFalso()); return vm; }

/** Alguém com a arma `id` na mão, parado há tempo bastante para tudo assentar */
export class Cena {
  constructor(id, { mira = 0, hz = 144, semente = 7, aspecto, vm = criaVisao(aspecto) } = {}) {
    const f = (this.f = new Fighter('Prova', 'mare', true, null)); Object.assign(this, { id, hz, dt: 1 / hz, vm, sorte: rng(semente), camera: new THREE.PerspectiveCamera(74, 1) });
    const w = WEAPONS[id]; f.guns = { 1: null, 2: null, 3: null, [w.slot]: newGun(id) }; f.slot = w.slot; f.alive = f.ground = true; f.crouch = 0; f.ads = mira; f.passada = 0.5; f.vel.set(0, 0, 0); f.yaw = f.pitch = 0; f.rastro.x = f.rastro.z = 0;
    this.passa(1.5);
  }
  /** Um quadro. dx, dy: quantos radianos a vista vira para a direita e para baixo */
  quadro(dx = 0, dy = 0) { this.f.yaw -= dx; this.f.pitch -= dy; const R = Math.random; Math.random = this.sorte; try { this.vm.update(this.dt, this.f, this.camera, 1); } finally { Math.random = R; } return this; }
  passa(s, cada) { for (let i = 0, n = Math.round(s * this.hz); i < n; i++) { cada?.(i * this.dt, i); this.quadro(); } return this; }
  faz(nome, ...a) { const R = Math.random; Math.random = this.sorte; try { this.vm[nome](...a); } finally { Math.random = R; } return this; }
  /** Onde estão o punho (mm, graus) e a boca do cano (px numa tela de 1080p) */
  get le() {
    const { arma: { raiz: root }, cam } = this.vm; root.updateMatrixWorld(true); cam.updateMatrixWorld(true);
    const p = root.position, q = root.rotation, b = new THREE.Vector3(0, 0.06, GUN_INFO[this.id].muzzle).applyMatrix4(root.matrixWorld).project(cam);
    return { x: p.x * 1e3, y: p.y * 1e3, z: p.z * 1e3, gx: q.x * GRAU, gy: q.y * GRAU, gz: q.z * GRAU, bx: (b.x * TELA[0]) / 2, by: (b.y * TELA[1]) / 2 };
  }
}
/** O efeito de uma coisa só: duas cenas iguais, uma mexida e outra não, e a diferença entre elas a cada quadro */
export function efeito(id, op, s, inicio, cada) {
  const a = new Cena(id, op), b = new Cena(id, op), out = []; inicio?.(a);
  for (let i = 0, n = Math.round(s * a.hz); i < n; i++) { const [dx, dy] = cada?.(a, i * a.dt) || [0, 0]; a.quadro(dx, dy); b.quadro(); const A = a.le, B = b.le, o = { t: (i + 1) * a.dt }; for (const k in A) o[k] = A[k] - B[k]; out.push(o); }
  return out;
}
const fim = (l) => l.at(-1), pico = (l, k, s = 1) => l.reduce((m, o) => (o[k] * s > m[k] * s ? o : m));

/** Virando sem parar para a direita, a `graus` por segundo. atraso > 0: a boca do cano fica para trás do giro. meio_ms: quanto ela leva para chegar à metade do atraso */
export function giro(id, graus, op = {}) { const l = efeito(id, op, 0.6, null, (c) => [(graus / GRAU) * c.dt, 0]), o = fim(l); return { punho_mm: r1(o.x), atraso_graus: r1(o.gy, 2), boca_px: r1(o.bx, 0), meio_ms: Math.round((l.find((q) => Math.abs(q.gy) >= Math.abs(o.gy) / 2)?.t || 0) * 1000) }; }
/** Virando para baixo. atraso > 0: o cano fica para cima */
export function desce(id, graus, op = {}) { const o = fim(efeito(id, op, 0.6, null, (c) => [0, (graus / GRAU) * c.dt])); return { punho_mm: r1(o.y), atraso_graus: r1(o.gx, 2) }; }
const PASSO_CURVA = 32 / 960;
/** Uma virada de 120° em 0,2 s, medida a cada 1/30 s. mouse: quantas vezes por segundo ele avisa que andou (0 = sempre); conta: o menor giro que ele sabe dar, em radianos */
export function virada(id, { hz, mouse = 0, conta = 0 }) {
  const ang = (t) => { if (mouse) t = Math.floor(t * mouse + 1e-9) / mouse; t = Math.min(1, t / 0.2); const a = (120 / GRAU) * t * t * (3 - 2 * t); return conta ? Math.round(a / conta) * conta : a; };
  return efeito(id, { hz }, 0.9, null, (c, t) => [ang(t + c.dt) - ang(t), 0]).filter((o) => { const k = o.t / PASSO_CURVA; return Math.abs(k - Math.round(k)) < 1e-6; });
}
/** A maior distância entre duas curvas medidas nos mesmos instantes */
export function distancia(a, b) { const m = { mm: 0, graus: 0 }; a.forEach((o, i) => { for (const [n, ks] of [['mm', 'xyz'], ['graus', ['gx', 'gy', 'gz']]]) for (const k of ks) m[n] = Math.max(m[n], Math.abs(o[k] - b[i][k])); }); return m; }
export function tiro(id, op = {}) {
  const l = efeito(id, { hz: 480, ...op }, 1, (c) => c.faz('fire', WEAPONS[id])), z = pico(l, 'z'), depois = l.filter((o) => o.t > z.t && Math.abs(o.z) > z.z * 0.05);
  return { recuo_mm: r1(z.z), sobe_graus: r1(pico(l, 'gx').gx, 2), pico_ms: Math.round(z.t * 1000), assenta_ms: Math.round((depois.length ? fim(depois).t : z.t) * 1000) };
}
export function pouso(id, v = 6.5) { const l = efeito(id, {}, 1, (c) => c.faz('land', v)); return { desce_mm: r1(pico(l, 'y', -1).y) }; }
export function agacha(id) { const o = fim(efeito(id, {}, 0.5, (c) => (c.f.crouch = 1))); return { desce_mm: r1(o.y), rola_graus: r1(o.gz, 2) }; }
const curso = (l, k) => r1(Math.max(...l.map((o) => o[k])) - Math.min(...l.map((o) => o[k])));
/** Correndo reto na velocidade cheia do jogo */
export function corre(id, op) { const c = new Cena(id, op), v = MOV.corrida, l = []; c.f.vel.set(0, 0, -v); c.f.rastro.z = -v; c.passa(3, (t) => { c.f.passada += v / 1.5 / c.hz; if (t > 1) l.push(c.le); }); return { x_mm: curso(l, 'x'), y_mm: curso(l, 'y') }; }
export function parado(id, op) { const c = new Cena(id, op), l = []; c.passa(10, () => l.push(c.le)); return { x_mm: curso(l, 'x'), y_mm: curso(l, 'y'), giro_graus: r1(Math.max(...l.map((o) => o.gy)) - Math.min(...l.map((o) => o.gy)), 2) }; }

let mapa = null;
/** Tiros por minuto segurando o gatilho, na mesma ordem do laço de index.js: uma tentativa por quadro e a física em passos fixos */
export function cadencia(id, fps, segundos = 12) {
  mapa ??= new GameMap('porto', null); const g = new Game(mapa, () => {}, 'normal'); g.begin(); g.phase = 'live'; const f = g.player, w = WEAPONS[id], dt = 1 / fps; f.guns[w.slot] = newGun(id); f.slot = w.slot; f.cool = 0; let n = 0, ini = 0, ult = 0, sobra = 0;
  for (let q = 0; q < segundos * fps; q++) { f.gun.ammo = 50; f.reloading = 0; f.alive = true; if (g.fire(f)) { if (!n++) ini = q; ult = q; } sobra = Math.min(sobra + dt, 0.1); while (sobra >= PASSO) { sobra -= PASSO; g.stepArmas(PASSO); } }
  return Math.round(((n - 1) / ((ult - ini) * dt)) * 60);
}
export { GUN_INFO, WEAPONS, oca, osso };
