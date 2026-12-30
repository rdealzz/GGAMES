import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { Cena, GUN_INFO, WEAPONS, agacha, cadencia, corre, desce, giro, parado, pouso, tiro } from './bancada.mjs';
const { Camadas } = await import('../src/games/ultima-rodada/viewmodel/camadas.js'), { junta, perfil } = await import('../src/games/ultima-rodada/viewmodel/perfis.js');

// Linha de base: o que a arma faz hoje, defeitos incluídos. Quem muda o comportamento de propósito muda o número aqui, no mesmo commit.
const confere = (tem, quer, folga, oque) => { for (const k in quer) assert.ok(Math.abs(tem[k] - quer[k]) <= (folga[k] ?? 0.11), `${oque}, ${k}: ${tem[k]}, esperado ${quer[k]}`); };
const TIPOS = ['vento', 'marimbondo', 'falcao', 'muralha', 'arpao'], G = { atraso_graus: 0.011, sobe_graus: 0.011, giro_graus: 0.011, rola_graus: 0.011, pico_ms: 3, assenta_ms: 5 };

test('virar', () => { for (const [id, r, a, b, c] of [['vento', -10, -1.53, 6.7, 1.38], ['marimbondo', -11.3, -1.72, 7.5, 1.55], ['falcao', -12.9, -1.97, 8.5, 1.76], ['muralha', -15.7, -2.39, 10.2, 2.1], ['arpao', -15.3, -2.33, 9.9, 2.05]]) { confere(giro(id, 180), { punho_mm: r, atraso_graus: a }, G, id + ' para a direita'); confere(desce(id, 180), { punho_mm: b, atraso_graus: c }, G, id + ' para baixo'); } });
test('virar mirando não mexe a arma', () => { for (const id of TIPOS) confere(giro(id, 180, { mira: 1 }), { punho_mm: 0, atraso_graus: 0 }, G, id); });
test('recuo: tamanho e ritmo por arma', () => {
  for (const [id, recuo_mm, sobe_graus, pico_ms, assenta_ms] of [['vento', 14.4, 1.07, 33, 183], ['marimbondo', 11.6, 0.85, 42, 229], ['falcao', 12.8, 0.94, 50, 273], ['muralha', 13.9, 1.02, 63, 346]]) confere(tiro(id), { recuo_mm, sobe_graus, pico_ms, assenta_ms }, G, id);
  confere(tiro('falcao', { mira: 1 }), { recuo_mm: 10.3, sobe_graus: 0.06 }, G, 'M4A4 mirando');
});
test('correr, respirar, pousar e agachar', () => {
  confere(corre('falcao'), { x_mm: 17, y_mm: 12.5 }, G, 'correndo'); confere(parado('falcao'), { x_mm: 0, y_mm: 4.2, giro_graus: 0.48 }, G, 'parado');
  confere(pouso('falcao'), { desce_mm: -18.9 }, G, 'pouso'); confere(agacha('falcao'), { desce_mm: -8.1, rola_graus: -0.04 }, G, 'agachado');
});
test('cadência: hoje fica abaixo da ficha e muda com o FPS', () => { for (const [fps, tpm] of [[60, 514], [144, 548], [240, 548]]) assert.ok(Math.abs(cadencia('marreta', fps) - tpm) <= 4, `${fps} FPS: ${cadencia('marreta', fps)}, esperado ${tpm}`); });

/** Tudo que um arquivo do jogo puxa, direto ou não */
const puxa = (url, visto = new Set()) => { if (visto.has(url.href)) return visto; visto.add(url.href); for (const [, de] of readFileSync(url, 'utf8').matchAll(/^(?:import|export)[^'"]*?from ['"](\.[^'"]+\.js)['"]/gm)) puxa(new URL(de, url), visto); return visto; };
const JOGO = new URL('../src/games/ultima-rodada/', import.meta.url), nomes = (arq) => [...puxa(new URL(arq, JOGO))].map((u) => u.split('/src/')[1]);
test('as regras não puxam nada que desenha a arma', () => { for (const arq of ['game.js', 'fighter.js', 'bot.js', 'weapons.js', 'medidas.js']) assert.deepEqual(nomes(arq).filter((n) => /models|visao|viewmodel|skins|corpo\.js/.test(n)), [], arq); });

const PASTA = new URL('viewmodel/', JOGO), arquivos = readdirSync(PASTA), codigo = (n) => readFileSync(new URL(n, PASTA), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), importa = (n) => [...codigo(n).matchAll(/from '\.\/(\w+)\.js'/g)].map((m) => m[1]);
test('o movimento não conhece a câmera do jogo', () => { for (const n of arquivos) if (!['luz.js', 'lente.js', 'viewmodel.js'].includes(n)) assert.ok(!/\bcamera\b/.test(codigo(n)), n); }); // a luz precisa da direção dela, e a lente leva a boca do cano para o mundo
test('só o estado conversa com o jogador', () => { for (const n of arquivos) if (n !== 'estado.js') assert.ok(!/\bf\.(gun|vel|ads|yaw|pitch|reloading|weapon)\b|fighter\.js/.test(codigo(n)), n); });
test('o resto do jogo só conhece viewmodel.js', () => { for (const n of readdirSync(JOGO)) if (n.endsWith('.js')) for (const [, de] of readFileSync(new URL(n, JOGO), 'utf8').matchAll(/from '\.\/viewmodel\/(\w+)\.js'/g)) assert.equal(de, 'viewmodel', n); });
test('o movimento não conhece quem desenha', () => { for (const n of ['estado', 'perfis', 'camadas', 'recuo', 'controle', 'cartuchos', 'postura']) assert.deepEqual(importa(n + '.js').filter((d) => ['arma', 'bracos', 'luz', 'lente', 'desenho', 'faca', 'viewmodel'].includes(d)), [], n); });
test('perfis: toda arma tem os números de todas as camadas, e nome errado é recusado', () => {
  for (const [id, w] of Object.entries(WEAPONS)) { const c = new Camadas(); c.liga(perfil(id, w.scope ? 'sniper' : GUN_INFO[id].hold)); assert.equal(c.l.length, 9, id); }
  const ruim = (muda) => () => new Camadas().liga(junta(perfil('falcao', 'rifle'), muda)); assert.throws(ruim({ passo: { quadril: { ladu: { x: 1 } } } }), /não tem o sinal ladu/); assert.throws(ruim({ passo: { quadril: { lado: { w: 1 } } } }), /não tem o eixo w/);
});
test('gestos: a recarga vazia, a inspeção e o saque levam as peças e devolvem a arma ao repouso', () => {
  const c = new Cena('falcao'), E = c.f, antes = c.le, w = WEAPONS.falcao; E.gun.ammo = 0; E.rec = { t: w.reload }; E.reloading = w.reload; let pente = 0, ferrolho = 0;
  c.passa(w.reload, () => { E.reloading = Math.max(0, E.reloading - c.dt); const { mag, bolt } = c.vm.arma.pecas; pente = Math.min(pente, mag.position.y); ferrolho = Math.max(ferrolho, bolt.position.z); }); E.gun.ammo = 30; c.passa(1.5);
  assert.ok(pente < -0.3, 'o carregador sai do quadro: ' + pente); assert.ok(ferrolho > 0.042 && ferrolho < 0.05, 'o ferrolho anda o curso inteiro: ' + ferrolho);
  const depois = c.le; for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(depois[k] - antes[k]) < 5, `${k} volta ao repouso`);
  c.faz('inspect'); c.passa(0.5); assert.ok(c.vm.olhando); c.faz('fire', w); c.quadro(); assert.ok(!c.vm.olhando, 'atirar corta a inspeção');
});
