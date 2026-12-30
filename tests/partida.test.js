import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/gameplay/game.js';
import { Horda } from '../src/gameplay/zumbis.js';
import { RADIUS } from '../src/player/fighter.js';
import { TICK } from '../src/engine/passos.js';
import { arena, semente } from './apoio.js';

// Partidas inteiras sem tela, com sorteio fixo. Não julgam se está divertido: pegam erro, gente dentro de parede e bot que não joga
const confere = (l, M) => { for (const f of l) { if (!f.alive) continue; assert.ok(Number.isFinite(f.pos.x + f.pos.y + f.pos.z + f.vel.x + f.vel.z), `${f.name} perdeu a posição`); assert.ok(Math.abs(f.pos.x) < M.w2 && Math.abs(f.pos.z) < M.d2 && f.pos.y >= 0, `${f.name} saiu do mapa`); const s = M.overlaps({ x: f.pos.x, y: f.pos.y + 1e-3, z: f.pos.z }, RADIUS - 1e-3, f.height - 2e-3); assert.ok(!s, `${f.name} dentro de ${s?.feito}`); } };

for (const id of ['porto', 'vila', 'estacao']) for (const modo of ['mata', 'rodadas']) test(`90 s de ${modo} em ${id}`, () => semente(11, () => {
  const M = arena(id); let quedas = 0; const g = new Game(M, (t) => { if (t === 'kill') quedas++; }, 'normal', modo), anda = new Map(); g.begin(); g.player.safe = 1e9;
  for (let i = 0; i < 128 * 90; i++) { g.step(TICK); if (i % 32 === 0) { confere(g.fighters, M); for (const f of g.fighters) if (!f.isPlayer) anda.set(f, Math.max(anda.get(f) || 0, f.step)); } }
  assert.ok(quedas > 2, `só ${quedas} quedas`); for (const [f, d] of anda) assert.ok(d > 15, `${f.name} andou ${d.toFixed(1)} m`);
}));
test('zumbis: 60 s com o jogador parado', () => semente(5, () => {
  const M = arena('quarentena'), g = new Horda(M, () => {}); g.begin(); g.player.hp = g.player.vidaMax = 1e9; let perto = 0;
  for (let i = 0; i < 128 * 60; i++) { g.step(TICK); if (g.zumbis.some((z) => z.alive && z.estado === 'caca')) perto++; } confere([g.player], M); assert.ok(g.round >= 1); assert.ok(perto > 0, 'nenhum zumbi entrou');
}));
