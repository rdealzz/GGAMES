import test from 'node:test';
import assert from 'node:assert/strict';
import { Passos, TICK } from '../src/engine/passos.js';
import { Suave } from '../src/engine/suave.js';
import { WEAPONS } from '../src/weapons/weapons.js';
import { V, sozinho } from './apoio.js';

// Um laço como o do jogo: quadros de 1/fps, regras em passos fixos
function joga(fps, segundos, g, noQuadro = () => {}) {
  const r = new Passos(), p = g.player;
  for (let t = 0, n = 0; t < segundos; t += 1 / fps, n++) { noQuadro(n); r.avanca(1 / fps, (h) => { p.move(h, 0, 0); g.step(h); g.puxaGatilho(p, h); }); }
  return r.n;
}
const FPS = [30, 60, 75, 144, 240, 500];

test('a mesma quantidade de passos em qualquer taxa de quadros', () => {
  for (const fps of FPS) { const r = new Passos(); let n = 0; for (let i = 0; i < fps * 10; i++) n += r.avanca(1 / fps, () => {}); assert.ok(Math.abs(n - 1280) <= 1, `${fps}: ${n}`); }
});
test('engasgo não vira avalanche, e parar no meio para', () => {
  const r = new Passos(TICK, 8); assert.ok(r.avanca(5, () => {}) <= 8); r.zera(); assert.equal(r.avanca(1, () => false), 1);
});
for (const id of ['marreta', 'marimbondo', 'falcao', 'muralha']) test(`cadência não depende do FPS: ${WEAPONS[id].name}`, () => {
  for (const fps of FPS) {
    let tiros = 0; const { g, p } = sozinho({ arma: id, emit: (t) => { if (t === 'shot') tiros++; } });
    p.gun.ammo = 9999; p.segura = true; p.cool = 0; joga(fps, 10, g);
    const rpm = (tiros - 1) * 6; assert.ok(Math.abs(rpm - WEAPONS[id].rpm) <= WEAPONS[id].rpm * 0.015, `${fps} FPS: ${rpm} de ${WEAPONS[id].rpm}`);
  }
});
test('clique um pouco adiantado na pistola não se perde; muito adiantado não vale', () => {
  for (const [cedo, vale] of [[0.05, 2], [0.13, 1]]) {
    let tiros = 0; const { g, p } = sozinho({ arma: 'vento', emit: (t) => { if (t === 'shot') tiros++; } }), dt = 60 / WEAPONS.vento.rpm;
    p.cool = 0; const quando = Math.round((dt - cedo) * 240); joga(240, 0.4, g, (n) => { if (n === 0 || n === quando) p.pedeTiro(); }); assert.equal(tiros, vale, `${cedo}s antes`);
  }
});
test('a imagem fica entre os dois passos e as regras nunca veem isso', () => {
  const s = new Suave(), o = { pos: V(0, 0, 0), yaw: 3.1, crouch: 0, ads: 0, punch: { x: 0, y: 0 } }, l = (f) => f(o);
  s.guarda(l); o.pos.set(0.1, 0, 0); o.yaw = -3.1; o.crouch = 1; o.punch.y = 0.2; s.aplica(l, 0.25);
  assert.ok(Math.abs(o.pos.x - 0.025) < 1e-9 && Math.abs(o.crouch - 0.25) < 1e-9 && Math.abs(o.punch.y - 0.05) < 1e-9); assert.ok(o.yaw > 3.1, 'gira pelo lado curto');
  s.desfaz(); assert.deepEqual([o.pos.x, o.yaw, o.crouch, o.punch.y], [0.1, -3.1, 1, 0.2]);
  s.guarda(l); o.pos.set(30, 0, 0); s.aplica(l, 0.5); assert.equal(o.pos.x, 30, 'quem renasce não desliza pelo mapa');
});
