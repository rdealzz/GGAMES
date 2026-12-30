import './ambiente.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
const D = '../src/games/ultima-rodada/', { GameMap } = await import(D + 'map.js'), { Fighter } = await import(D + 'fighter.js'), { Colisao } = await import(D + 'fisica/colisao.js'), { Mundo } = await import(D + 'fisica/mundo.js'), { lePlanta } = await import(D + 'fisica/planta.js'), { voa } = await import(D + 'fisica/arremesso.js'), { G, PASSO } = await import(D + 'fisica/materiais.js'), { Game } = await import(D + 'game.js'), { Horda } = await import(D + 'zumbis.js'), THREE = await import('three');

const VAZIO = { pecas: [], portas: [], soltos: [] }, perto = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a.toFixed(4)}, esperado ${b.toFixed(4)} ± ${e}`);
/** Um campo de 40 x 40 m com o que `monta` puser, e alguém no meio */
function campo(monta, planta = VAZIO, x = 0, z = 0, y = 0) {
  const col = new Colisao(20, 20); monta?.(col); const mundo = new Mundo(col, planta), f = new Fighter('eu', 'mare', true, { col, mundo }); f.respawn(new THREE.Vector3(x, y, z), 0);
  const anda = (t, wx = 0, wz = 0, op = {}, cada) => { for (let i = 0; i < t / PASSO; i++) { f.marca(); f.move(PASSO, wx, wz, op); mundo.avanca(PASSO, [f]); cada?.(i); } }; return { col, mundo, f, anda };
}
const granada = (vel, y = 1.5) => ({ pos: new THREE.Vector3(0, y, 0), vel: new THREE.Vector3(...vel), apos: new THREE.Vector3(), q: new THREE.Quaternion(), aq: new THREE.Quaternion(), giro: new THREE.Vector3() });

test('gravidade: a queda livre segue g·t²/2 para gente, caixa e granada', () => {
  const { f, anda, mundo } = campo(null, { ...VAZIO, soltos: [{ tipo: 'caixa', x: 5, y: 0.3, z: 5, giro: 0 }] }); const b = mundo.soltos[0]; f.pos.y = 9; f.ground = false; b.c.y = 9; b.acorda(); const n = granada([0, 0, 0], 9);
  anda(1, 0, 0, {}, () => voa(mundo.C, n, PASSO)); for (const [q, y] of [['gente', f.pos.y], ['caixa', b.c.y], ['granada', n.pos.y]]) perto(9 - y, G / 2, 0.2, q); // a caixa perde um pouco para o ar
});
test('pulo: 66 cm de altura e o tempo de voo que isso pede', () => {
  const { f, anda } = campo(); anda(0.3); f.askJump(); let alto = 0, ar = 0; anda(1.2, 0, 0, {}, () => { alto = Math.max(alto, f.pos.y); if (!f.ground) ar += PASSO; }); perto(alto, 3.6 ** 2 / (2 * G), 0.02, 'altura'); perto(ar, (2 * 3.6) / G, 0.03, 'tempo no ar');
});
test('aceleração: leva um tempo para correr e para frear', () => {
  const { f, anda } = campo(); anda(0.2); anda(0.05, 1); const cedo = f.vel.x; anda(1, 1); const cheio = f.vel.x; anda(0.05); const freando = f.vel.x; anda(1); assert.ok(cedo > 0.3 && cedo < cheio * 0.6, `arranque ${cedo} de ${cheio}`); assert.ok(freando > cheio * 0.4, 'não para de repente'); perto(f.vel.x, 0, 0.01, 'parou');
});
test('degraus e escada: sobe andando, sem pular, e a vista sobe lisa', () => {
  const { f, anda } = campo((c) => { for (let i = 0; i < 8; i++) c.caixa(2 + i * 0.33, 0, -2, 12, 0.2 * (i + 1), 2, false, 'concreto'); }); let salto = 0, y = 0; anda(2.5, 1, 0, {}, () => { f.mostra(1); salto = Math.max(salto, Math.abs(f.vis.y - y)); y = f.vis.y; });
  perto(f.pos.y, 1.6, 0.01, 'altura no fim'); assert.ok(salto < 0.06, `a vista pulou ${salto} m num passo`);
});
test('obstáculo mais alto que o degrau barra', () => { const { f, anda } = campo((c) => c.caixa(2, 0, -2, 6, 0.7, 2)); anda(2, 1); assert.ok(f.pos.y < 0.01 && f.pos.x < 1.67); });
test('rampa: sobe sem tremer; inclinada demais, escorrega', () => {
  const a = campo((c) => c.cunha(2, -2, 6, 2, 1.2, 1, 0, 'concreto')); let fora = 0; a.anda(1.05, 1, 0, {}, () => { if (!a.f.ground) fora++; }); assert.ok(a.f.pos.y > 0.4, `subiu ${a.f.pos.y}`); assert.ok(fora < 3, 'os pés não descolam'); a.anda(1); const x = a.f.pos.x; a.anda(2); perto(a.f.pos.x, x, 0.001, 'parado na rampa suave');
  const b = campo((c) => c.cunha(2, -2, 4, 2, 2.6, 1, 0, 'chapa'), VAZIO, 3.4, 0, 1.9); b.anda(1.6); assert.ok(b.f.pos.y < 0.3, `desceu a chapa até ${b.f.pos.y}`);
});
test('ninguém atravessa parede fina, por mais rápido que venha', () => { const { f, anda } = campo((c) => c.caixa(4, 0, -5, 4.05, 3, 5)); f.vel.set(60, 0, 0); f.ground = false; f.pos.y = 0.5; anda(0.5); assert.ok(f.pos.x < 3.67, `parou em ${f.pos.x}`); });
test('empurrar: a caixa anda, e a de papelão anda mais que a de madeira', () => {
  const vai = (tipo) => { const { f, anda, mundo } = campo(null, { ...VAZIO, soltos: [{ tipo, x: 1, y: tipo === 'caixa' ? 0.3 : 0.2, z: 0, giro: 0 }] }); anda(1.2, 1); return mundo.soltos[0].c.x - 1; }, m = vai('caixa'), p = vai('papelao'); assert.ok(m > 0.5, `madeira andou ${m}`); assert.ok(p > m, `papelão ${p}, madeira ${m}`);
});
test('pilha de quatro caixas fica de pé e dorme', () => { const { mundo } = campo(null, { ...VAZIO, soltos: [0, 1, 2, 3].map((i) => ({ tipo: 'caixa', x: 5, y: 0.3 + i * 0.6, z: 5, giro: i * 0.1 })) }); for (const b of mundo.soltos) b.acorda(); for (let i = 0; i < 640; i++) mundo.avanca(PASSO, []); for (const [i, b] of mundo.soltos.entries()) { perto(b.c.y, 0.3 + i * 0.6, 0.03, `caixa ${i}`); assert.ok(b.dorme, `caixa ${i} dorme`); } });
for (const x of [0, -0.45, 0.7]) test(`porta: abre com o corpo de quem passa em ${x} e volta sozinha`, () => {
  const { f, anda, mundo } = campo(null, { ...VAZIO, portas: [{ x: 0, z: 2, meia: 1, deX: true }] }, x, 0); let abriu = 0; anda(1.8, 0, 1, {}, () => { for (const b of mundo.portas) abriu = Math.max(abriu, Math.abs(b.q[1])); }); assert.ok(f.pos.z > 3, `passou até ${f.pos.z}`); assert.ok(abriu > 0.3); anda(7); for (const b of mundo.portas) perto(b.q[1], 0, 0.03, 'folha fechada');
});
test('granada: quica conforme o material, perde energia e para no chão', () => {
  const pulo = (feito) => { const col = new Colisao(20, 20); col.caixa(-5, 0, -5, 5, 1, 5, false, feito); const n = granada([0, 0, 0], 3); let alto = 0, bateu = false; for (let i = 0; i < 256; i++) { voa(col, n, PASSO, () => { bateu = true; }); if (bateu) alto = Math.max(alto, n.pos.y - 1); if (bateu && n.vel.y < 0) break; } return alto; }; assert.ok(pulo('metal') > pulo('madeira') * 1.5);
  const col = new Colisao(20, 20); col.caixa(4, 0, -5, 5, 5, 5, false, 'concreto'); const n = granada([12, 3, 0]); let menor = 9; for (let i = 0; i < 128 * 6; i++) { voa(col, n, PASSO); menor = Math.min(menor, n.pos.y); assert.ok(n.pos.x < 3.96, 'não entra na parede'); } assert.ok(n.pos.x < 3.5, `voltou da parede: ${n.pos.x}`); assert.ok(n.vel.length() < 0.05); assert.ok(menor > 0.04);
});
test('explosão: joga longe o leve, menos o pesado, e a parede protege', () => {
  const col = new Colisao(20, 20); col.caixa(-3, 0, -3, -2.8, 4, 3); const m = new Mundo(col, { ...VAZIO, soltos: [{ tipo: 'papelao', x: 2, y: 0.2, z: 0, giro: 0 }, { tipo: 'tambor', x: 0, y: 0.44, z: 2, giro: 0 }, { tipo: 'papelao', x: -4, y: 0.2, z: 0, giro: 0 }] }), v = m.soltos.map((b) => { b.v.x = b.v.y = b.v.z = 0; return b; }); m.explode(0, 0.1, 0); const [leve, pesado, atras] = v.map((b) => Math.hypot(b.v.x, b.v.y, b.v.z)); assert.ok(leve > pesado && pesado > 0.5, `leve ${leve}, pesado ${pesado}`); assert.ok(atras < leve * 0.2, `atrás da parede ${atras}`);
});
for (const id of ['porto', 'vila', 'estacao', 'quarentena']) test(`mapa ${id}: tudo se alcança a pé`, () => {
  const m = new GameMap(id, null), de = (m.zones.T?.[0] ?? m.zones.I[0]), S = Object.values(m.sites); for (const s of S) assert.ok(m.path(de, s).length > 3, 'terminal');
  for (const b of m.mundo.soltos) assert.ok(b.c.y > 0.05 && b.c.y < 3 && Number.isFinite(b.c.x));
  if (m.horda) return; for (const p of m.planta.pecas) { const k = 1, X = (p.x0 + p.x1) / 2 + p.dx * ((p.x1 - p.x0) / 2 + k), Z = (p.z0 + p.z1) / 2 + p.dz * ((p.z1 - p.z0) / 2 + k), n = m.nearestFree({ x: X, y: p.alt, z: Z }); perto(m.alt[n], p.alt, 0.05, `topo da ${p.tipo}`); assert.ok(m.path(de, m.point(n)).length > 3, `caminho até o alto da ${p.tipo}`); }
});
// Partida de verdade, com bots, tiros e granadas: ninguém some no chão, voa sem motivo nem fica com posição inválida
for (const [id, modo] of [['porto', 'mata'], ['vila', 'mata'], ['estacao', 'mata'], ['quarentena', 'zumbis']]) test(`um minuto de partida em ${id}`, () => {
  const m = new GameMap(id, null), g = modo === 'zumbis' ? new Horda(m, () => {}, 'normal') : new Game(m, () => {}, 'normal', modo), p = g.player; g.begin(); let maior = 0, alto = 0, baixo = 9;
  for (let i = 0; i < 128 * 60; i++) {
    if (modo === 'zumbis') p.hp = 1e9; p.move(PASSO, Math.sin(i / 300), Math.cos(i / 300)); if (i % 500 === 0) { p.granada = 1; p.pitch = 0.2; g.throwNade(p, 'granada'); } g.marca(); g.step(PASSO); g.mostra(0.5);
    for (const f of [...g.fighters, ...(g.zumbis || [])]) { assert.ok(Number.isFinite(f.pos.x + f.pos.y + f.pos.z + f.vel.x + f.vel.y + f.vel.z), f.name); maior = Math.max(maior, Math.hypot(f.vel.x, f.vel.z)); alto = Math.max(alto, f.pos.y); if (f.estado !== 'brota') baixo = Math.min(baixo, f.pos.y); }
  }
  assert.ok(maior < 20, `velocidade máxima ${maior}`); assert.ok(alto < 5.5, `altura máxima ${alto}`); assert.ok(baixo > -0.2, `altura mínima ${baixo}`);
});
