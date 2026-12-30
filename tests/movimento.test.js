import test from 'node:test';
import assert from 'node:assert/strict';
import { Mundo } from '../src/physics/mundo.js';
import { CORPO as C, altura, mover } from '../src/physics/movimento.js';
import { V, passos } from './apoio.js';

const corpo = (x = 0, y = 0, z = 0) => ({ pos: V(x, y, z), vel: V(0, 0, 0), crouch: 0, agacha: 0, ground: true, air: 0, jumpAsk: 0, slow: 0, step: 0 });
const mundo = (...caixas) => { const m = new Mundo(40, 40); for (const c of caixas) m.poe(...c); return m; };
const vh = (c) => Math.hypot(c.vel.x, c.vel.z);
const anda = (c, m, s, x, z, o = {}) => passos(s, (h, i) => { o.antes?.(i); mover(c, m, h, x, z, o.vel ?? C.correr, o.walk, o.duck); o.depois?.(i); });
const quando = (c, m, x, ate, max = 2) => { let t = null; passos(max, (h, i) => { if (t !== null) return; mover(c, m, h, x, 0, C.correr); if (ate()) t = (i + 1) * h; }); return t; };

test('arranca progressivo, assenta na corrida e para sem escorregar', () => {
  const m = mundo(), c = corpo(); let antes = 0, ganho = Infinity;
  anda(c, m, 0.2, 1, 0, { depois: () => { const g = c.vel.x - antes; assert.ok(g > 0 && g <= ganho + 1e-9, 'ganha cada vez menos'); antes = c.vel.x; ganho = g; } });
  const t = quando(corpo(), m, 1, () => false, 0.01); assert.equal(t, null);
  const d = corpo(), sobe = quando(d, m, 1, () => vh(d) >= C.correr * 0.95); assert.ok(sobe > 0.18 && sobe < 0.32, `95% em ${sobe}`);
  anda(d, m, 1, 1, 0); assert.ok(Math.abs(vh(d) - C.correr) < 0.06, `${vh(d)}`);
  const x = d.pos.x, para = quando(d, m, 0, () => vh(d) === 0); assert.ok(para > 0.25 && para < 0.4, `parou em ${para}`); assert.ok(d.pos.x - x < 0.85, `${d.pos.x - x} m`);
});
test('inverter a direção troca de lado depressa: atirar parado depois de um passo lateral funciona', () => {
  const m = mundo(), c = corpo(); anda(c, m, 1, 1, 0); const t = quando(c, m, -1, () => c.vel.x <= 0); assert.ok(t < 0.12, `${t}`);
});
test('diagonal não corre mais', () => { const c = corpo(); anda(c, mundo(), 1, 1, 1); assert.ok(vh(c) <= C.correr + 1e-6); });
test('pulo sobe a mesma altura em qualquer tamanho de passo, e alcança o caixote', () => {
  for (const h of [1 / 60, 1 / 128, 1 / 500]) { const c = corpo(), m = mundo(); c.jumpAsk = 1; let topo = 0; for (let t = 0; t < 1; t += h) { mover(c, m, h, 0, 0, C.correr); c.jumpAsk = 0; topo = Math.max(topo, c.pos.y); } assert.ok(topo > 1.12 && topo < 1.182, `${h}: ${topo}`); }
  // Correndo, e também parado com o corpo encostado no caixote
  for (const [x, corre] of [[-1.2, 0.4], [1.15, 0.1]]) { const c = corpo(x), m = mundo([1.5, 0, -2, 6, 1.1, 2]); anda(c, m, corre, 1, 0); c.jumpAsk = C.adiantado; anda(c, m, 0.75, 1, 0); assert.equal(c.pos.y, 1.1, `de ${x}`); assert.ok(c.ground); }
});
test('pular sem parar não ganha velocidade, nem com curva no ar', () => {
  for (const curva of [0, 1]) {
    const c = corpo(), m = mundo(); let topo = 0, y = 0; anda(c, m, 0.6, 1, 0);
    passos(6, (h, i) => { c.pos.x = c.pos.z = 0; if (c.ground) c.jumpAsk = C.adiantado; const a = Math.atan2(c.vel.z, c.vel.x) + (curva ? Math.sin(i / 20) * 1.55 : 0); mover(c, m, h, Math.cos(a), Math.sin(a), C.correr); topo = Math.max(topo, vh(c)); if (i > 384) y = Math.max(y, c.pos.y); });
    assert.ok(topo <= C.correr * C.arMax + 0.02, `chegou a ${topo}`); assert.ok(y < 1.1, `pulo cansado ainda sobe ${y}`);
  }
});
test('no ar dá para corrigir, não para voar', () => {
  const c = corpo(), m = mundo(); c.jumpAsk = C.adiantado; anda(c, m, 0.6, 0, 1); assert.ok(c.vel.z > 0.5 && c.vel.z <= C.arTeto + 1e-6, `${c.vel.z}`);
});
test('pulo apertado um pouco antes de pousar, ou logo depois da beirada, vale', () => {
  const c = corpo(0, 0.25), m = mundo(); c.ground = false; c.air = 1; c.vel.y = -3; c.jumpAsk = C.adiantado; anda(c, m, 0.2, 0, 0); assert.ok(c.vel.y > 0);
  const d = corpo(0, 2), n = mundo([-3, 0, -1, 0.1, 2, 1]); d.vel.x = 5; let foi = false; anda(d, n, 0.3, 1, 0, { antes: () => { if (!d.ground && !foi && d.air > 0.03) { foi = true; d.jumpAsk = C.adiantado; } } }); assert.ok(foi && d.hopped);
});
test('sobe e desce escada sem pular, sem perder o chão e quase sem perder velocidade', () => {
  const escada = Array.from({ length: 8 }, (_, i) => [2 + i * 0.32, 0, -2, 12, (i + 1) * 0.18, 2]), m = mundo(...escada), c = corpo(); let min = 9;
  anda(c, m, 1.4, 1, 0, { depois: (i) => { assert.ok(c.ground, `saiu do chão em ${c.pos.x}`); if (i > 60) min = Math.min(min, vh(c)); } }); assert.ok(Math.abs(c.pos.y - 1.44) < 1e-9, `${c.pos.y}`); assert.ok(min > C.correr * 0.93, `${min}`);
  anda(c, m, 1.5, -1, 0, { depois: () => assert.ok(c.ground, `voou em ${c.pos.x}`) }); assert.equal(c.pos.y, 0);
});
test('degrau alto demais, ou sem espaço em cima, é parede', () => {
  const c = corpo(), m = mundo([1, 0, -2, 4, 0.4, 2]); anda(c, m, 1, 1, 0); assert.equal(c.pos.y, 0); assert.ok(Math.abs(c.pos.x - (1 - C.raio)) < 1e-3); assert.equal(c.vel.x, 0);
  const d = corpo(), n = mundo([1, 0, -2, 4, 0.3, 2], [1, 1.7, -2, 4, 3, 2]); anda(d, n, 1, 1, 0); assert.equal(d.pos.y, 0);
});
test('desliza na parede em vez de grudar', () => { const c = corpo(), m = mundo([1, 0, -20, 2, 3, 20]); anda(c, m, 1, 1, 1); assert.ok(c.pos.z > 2.2); assert.equal(c.vel.x, 0); });
test('agacha e levanta aos poucos, e não levanta debaixo de teto baixo', () => {
  const m = mundo([1, 1.4, -2, 4, 3, 2]), c = corpo(); let antes = 0; anda(c, m, 0.3, 0, 0, { duck: true, depois: () => { assert.ok(c.crouch - antes < 0.12); antes = c.crouch; } }); assert.equal(c.crouch, 1);
  anda(c, m, 1.4, 1, 0, { duck: true }); assert.ok(c.pos.x > 1.5 && c.pos.x < 4, `${c.pos.x}`); assert.ok(Math.abs(vh(c) - C.correr * C.agachado) < 0.05);
  anda(c, m, 0.5, 0, 0); assert.ok(altura(c) <= 1.4 + 1e-9 && c.crouch > 0.7, `levantou para ${altura(c)}`); assert.equal(c.pos.y, 0);
  c.pos.x = -2; anda(c, m, 0.5, 0, 0); assert.equal(c.crouch, 0);
});
test('queda alta freia a corrida por um instante', () => { const c = corpo(0, 5); c.ground = false; c.air = 1; anda(c, mundo(), 1, 0, 0); assert.ok(c.landed > 9 && c.slow === C.pousoMax); });
