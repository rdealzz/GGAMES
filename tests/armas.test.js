import test from 'node:test';
import assert from 'node:assert/strict';
import { COICE, ETAPAS, WEAPONS, enche, newGun, recoilStep } from '../src/weapons/weapons.js';
import { LIMITE, trajeto } from '../src/weapons/balistica.js';
import { Mundo } from '../src/physics/mundo.js';
import { Horda, arma } from '../src/gameplay/zumbis.js';
import { TICK } from '../src/engine/passos.js';
import { MAPAS, V, arena, passos, semente, sozinho } from './apoio.js';

const FOGO = Object.keys(WEAPONS).filter((k) => !WEAPONS[k].melee), PENTE = FOGO.filter((k) => !WEAPONS[k].bomba);

test('cada arma tem coice próprio, repetível e parecido em tamanho com o de antes', () => {
  const vistos = new Set();
  for (const id of FOGO) {
    const w = WEAPONS[id], n = Math.min(w.mag, 30), l = Array.from({ length: n }, (_, i) => recoilStep(w, i)), so = l.reduce((s, r) => s + r.up, 0) / w.kick, era = Array.from({ length: n }, (_, i) => (i < 1 ? 0.7 : i < 9 ? 1.25 : 0.28)).reduce((a, b) => a + b);
    assert.deepEqual(l, Array.from({ length: n }, (_, i) => recoilStep(w, i)));
    for (const r of l) assert.ok(Number.isFinite(r.up + r.side) && r.up > 0 && Math.abs(r.side) <= w.sway * 1.71, id);
    if (w.auto) assert.ok(Math.abs(so / era - 1) < 0.15, `${id} sobe ${(so / era).toFixed(2)} do que subia`);
    vistos.add(JSON.stringify([COICE[id].mira, COICE[id].lado]));
  }
  assert.ok(vistos.size >= FOGO.length - 1);
});
test('trocar de arma leva o tempo da arma que chega', () => {
  const { g, p } = sozinho({ arma: 'muralha' });
  g.equip(p, 2); assert.equal(p.cool, COICE.vento.saca); g.equip(p, 1); assert.equal(p.cool, COICE.muralha.saca); assert.ok(COICE.muralha.saca > COICE.vento.saca * 2);
  p.mira = true; let t = 0; while (p.ads < 1 && t < 3) { p.move(TICK, 0, 0); t += TICK; } assert.ok(t > COICE.muralha.saca * 0.58, `mirou em ${t}`);
});
const conta = (g) => g.ammo + g.reserve;
for (const id of PENTE) test(`recarga de ${id}: mesmas balas, mesmo tempo, etapas na ordem`, () => {
  for (const [ammo, etapas] of [[3, ['sai', 'entra']], [0, WEAPONS[id].scope ? ['sai', 'entra'] : ['sai', 'entra', 'ferrolho']]]) {
    const vistas = [], { g, p } = sozinho({ emit: (t, f, e) => t === 'peca' && vistas.push(e) }), w = WEAPONS[id];
    p.guns[w.slot] = newGun(id); p.slot = w.slot; p.cool = 0; p.gun.ammo = ammo; const era = conta(p.gun); g.reload(p); let t = 0;
    while (p.reloading && t < 9) { g.stepArmas(TICK); t += TICK; assert.equal(conta(p.gun), era); }
    assert.ok(Math.abs(t - w.reload) < TICK * 2, `${t} s`); assert.deepEqual(vistas, etapas); assert.equal(p.gun.ammo, Math.min(w.mag, era)); assert.equal(p.gun.etapa, 0);
  }
});
test('recarga interrompida em qualquer instante continua de onde parou, sem perder nem ganhar bala', () => {
  const w = WEAPONS.marreta;
  for (let corta = 0.05; corta < 1; corta += 0.05) for (const ammo of [0, 5]) {
    const { g, p } = sozinho({ arma: 'marreta' }); p.cool = 0; p.gun.ammo = ammo; p.gun.reserve = 60; const era = conta(p.gun), rifle = p.gun; g.reload(p);
    passos(w.reload * corta, (dt) => g.stepArmas(dt)); g.equip(p, 2); assert.equal(p.reloading, 0); passos(1, (dt) => g.stepArmas(dt)); assert.equal(conta(rifle), era);
    const passou = corta > ETAPAS.entra + 0.01; if (passou) assert.equal(rifle.ammo, w.mag);
    g.equip(p, 1); let t = 0; while ((p.cool > 0 || p.reloading || rifle.etapa) && t < 9) { g.stepArmas(TICK); t += TICK; }
    if (corta < ETAPAS.sai) assert.equal(rifle.ammo, ammo); // nem tirou o pente: volta como estava, sem recarregar sozinha
    else { assert.equal(rifle.ammo, w.mag); assert.ok(t < COICE.marreta.saca + w.reload * (1 - ETAPAS.volta[passou ? 2 : 1]) + 0.05, `cortada em ${corta.toFixed(2)}: mais ${t.toFixed(2)} s`); }
    assert.equal(conta(rifle), era); p.cool = 0; assert.ok(rifle.ammo ? g.fire(p) : true);
  }
});
test('sem pente não atira, e encher zera a etapa', () => {
  const { g, p } = sozinho({ arma: 'falcao' }); p.cool = 0; p.gun.ammo = 4; g.reload(p); passos(1, (dt) => g.stepArmas(dt)); assert.equal(p.gun.etapa, 1); p.reloading = 0; assert.equal(g.fire(p), false); assert.ok(p.reloading > 0);
  enche(p.gun); p.reloading = 0; p.cool = 0; assert.equal(g.fire(p), true);
});

// ── Balística: parede fina, oca, maciça e chapa em ângulo raso ──
const sala = (faz) => { const m = new Mundo(30, 30); faz(m); return { mundo: m, ray: (...a) => m.ray(...a) }; }, tiro = (mapa, id, d = V(1, 0, 0), o = V(-10, 1, 0)) => { const T = trajeto(mapa, o, d.normalize(), WEAPONS[id]); return T.slice(0, T.n).map((t) => ({ ...t, o: t.o.clone(), d: t.d.clone() })); };
test('caixote: fuzil passa mais fraco, pistola para', () => {
  const m = sala((w) => w.poe(0, 0, -1, 1.44, 2, 1, false, 'madeira')), ak = tiro(m, 'marreta'), awp = tiro(m, 'arpao');
  assert.equal(tiro(m, 'vento').length, 1); assert.equal(ak.length, 2); assert.equal(ak[1].como, 'fura'); assert.ok(Math.abs(ak[1].o.x - 1.44) < 0.01); assert.deepEqual(ak[1].sai, [0, 1, 'madeira']); assert.ok(ak[1].forca > 0.4 && ak[1].forca < 0.8); assert.ok(awp[1].forca > ak[1].forca);
  assert.ok(Math.abs(ak[1].antes - 11.44) < 0.01);
});
test('alvenaria grossa para tudo; chão também', () => {
  const m = sala((w) => w.poe(0, 0, -2, 2, 4, 2, false, 'tijolo')); for (const id of FOGO) { assert.equal(tiro(m, id).length, 1, id); assert.equal(tiro(m, id, V(0.3, -1, 0)).length, 1, id); }
});
test('caixas encostadas contam como uma parede só', () => {
  const m = sala((w) => { w.poe(0, 0, -1, 1, 2, 1, false, 'madeira'); w.poe(1, 0, -1, 2, 2, 1, false, 'tijolo'); }); assert.equal(tiro(m, 'marreta').length, 1);
  const l = sala((w) => { w.poe(0, 0, -1, 0.7, 2, 1, false, 'madeira'); w.poe(0.7, 0, -1, 1.4, 2, 1, false, 'madeira'); }), ak = tiro(l, 'marreta'); assert.equal(ak.length, 2); assert.ok(Math.abs(ak[1].o.x - 1.4) < 0.01);
});
test('chapa em ângulo raso ricocheteia uma vez; de frente, não', () => {
  const m = sala((w) => { w.poe(-20, 0, 1, 20, 3, 3, false, 'metal'); w.poe(-20, 0, -3, 20, 3, -1, false, 'metal'); }), r = tiro(m, 'marreta', V(1, 0, 0.12)); assert.ok(r.length >= 2); assert.equal(r[1].como, 'raspa'); assert.ok(r[1].d.z < 0); assert.ok(r[1].forca < 0.5); assert.equal(r.filter((t) => t.como === 'raspa').length, 1);
  assert.ok(tiro(m, 'marreta', V(0.3, 0, 1)).every((t) => t.como !== 'raspa'));
});
test('dano atravessa caixote e cai; atrás de muro, nada', () => semente(3, () => {
  const { g, p } = sozinho({ arma: 'marreta' }), alvo = { alive: true, team: 'x', pos: V(0, 0, 0), yaw: 0, hit: (o, d, max) => { const t = (3 - o.x) / d.x; return t > 0 && t < max ? { dist: t, part: 'body' } : null; } }; let dano = 0;
  const mapa = g.map; g.enemy = () => true; g.damage = (t, v) => (dano = v); p.pos.set(-10, 0, 0); p.yaw = -Math.PI / 2; p.pitch = 0; g.fighters = [p, alvo];
  const da = (feito) => { g.map = sala((w) => feito && w.poe(0, 0, -2, 1.4, 3, 2, false, feito)); g.map.nav = mapa.nav; p.cool = 0; p.punch.x = p.punch.y = 0; p.shots = 0; dano = 0; assert.ok(g.fire(p)); return dano; };
  const livre = da(null), caixote = da('madeira'), muro = da('tijolo'); assert.ok(livre > 30); assert.ok(caixote > livre * 0.4 && caixote < livre * 0.8, `${caixote} de ${livre}`); assert.equal(muro, 0);
}));
test('2 mil tiros por mapa: sempre acabam, nunca ganham força e nunca começam dentro de parede', () => semente(9, () => {
  for (const id of MAPAS) {
    const M = arena(id); let furou = 0, raspou = 0;
    for (let i = 0; i < 2000; i++) {
      const c = M.nav.point(M.nav.nearestFree(V((Math.random() - 0.5) * M.w2 * 1.6, 0, (Math.random() - 0.5) * M.d2 * 1.6))), a = Math.random() * 6.283, p = (Math.random() - 0.5) * 0.4, T = trajeto(M, V(c.x, 1.6, c.z), V(Math.cos(a) * Math.cos(p), Math.sin(p), Math.sin(a) * Math.cos(p)), WEAPONS[FOGO[i % FOGO.length]]);
      assert.ok(T.n >= 1 && T.n <= LIMITE.trechos); for (let k = 1; k < T.n; k++) { const t = T[k]; assert.ok(t.forca < T[k - 1].forca && t.forca >= LIMITE.menor && t.antes >= T[k - 1].antes && Number.isFinite(t.l + t.o.x)); assert.equal(M.mundo.contem(t.o.x, t.o.y, t.o.z), null); t.como === 'fura' ? furou++ : raspou++; }
    }
    assert.ok(furou > 5 && raspou > 0, `${id}: ${furou} furaram, ${raspou} rasparam`);
  }
}));
test('zumbis: atira, atravessa e recarrega com os números da horda', () => semente(4, () => {
  const g = new Horda(arena('quarentena'), () => {}); g.begin(); g.phase = 'live'; const p = g.player; p.hp = p.vidaMax = 1e9; g.recebe(arma('falcao', 1, p.bebidas)); const w = p.weapon, era = conta(p.gun);
  let t = 0, tiros = 0; while (t < 12) { p.yaw += TICK; if (g.fire(p)) tiros++; g.stepArmas(TICK); t += TICK; assert.equal(conta(p.gun), era - tiros); } assert.ok(tiros > w.mag);
}));
