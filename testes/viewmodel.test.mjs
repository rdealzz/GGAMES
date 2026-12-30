import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { Cena, GUN_INFO, WEAPONS, agacha, cadencia, corre, desce, distancia, giro, parado, pouso, tiro, virada } from './bancada.mjs';
const { Mola } = await import('../src/games/ultima-rodada/mola.js');
const { Camadas } = await import('../src/games/ultima-rodada/viewmodel/camadas.js'), { junta, perfil } = await import('../src/games/ultima-rodada/viewmodel/perfis.js');

// Linha de base: o que a arma faz hoje, defeitos incluídos. Quem muda o comportamento de propósito muda o número aqui, no mesmo commit.
const confere = (tem, quer, folga, oque) => { for (const k in quer) assert.ok(Math.abs(tem[k] - quer[k]) <= (folga[k] ?? 0.11), `${oque}, ${k}: ${tem[k]}, esperado ${quer[k]}`); };
const TIPOS = ['vento', 'marimbondo', 'falcao', 'muralha', 'arpao'], G = { atraso_graus: 0.011, sobe_graus: 0.011, giro_graus: 0.011, rola_graus: 0.011, pico_ms: 3, assenta_ms: 5 };

test('virar', () => { for (const [id, r, a, t, b, c] of [['vento', -7.5, 1.14, 63, 4.9, 1.02], ['marimbondo', -9.3, 1.42, 83, 6.1, 1.26], ['falcao', -11, 1.67, 97, 7.2, 1.48], ['muralha', -13.9, 2.11, 118, 9.1, 1.88], ['arpao', -13.4, 2.04, 118, 8.8, 1.81]]) { confere(giro(id, 180), { punho_mm: r, atraso_graus: a, meio_ms: t }, { ...G, meio_ms: 7.1 }, id + ' para a direita'); confere(desce(id, 180), { punho_mm: b, atraso_graus: c }, G, id + ' para baixo'); } });
test('virar mirando não mexe a arma', () => { for (const id of TIPOS) confere(giro(id, 180, { mira: 1 }), { punho_mm: 0, atraso_graus: 0 }, G, id); });
test('peso: o cano de toda arma fica para trás, nos dois eixos e para os dois lados', () => { for (const id of Object.keys(WEAPONS)) for (const v of [90, 720]) { assert.ok(giro(id, v).atraso_graus > 0.4 && giro(id, -v).atraso_graus < -0.4, `${id} de lado`); assert.ok(desce(id, v).atraso_graus > 0.4 && desce(id, -v).atraso_graus < -0.4, `${id} de cima a baixo`); } });
test('peso: M249 e Glock não se confundem', () => {
  const g = giro('vento', 180), m = giro('muralha', 180), vezes = (a, b, k, oque) => assert.ok(Math.abs(a) >= Math.abs(b) * k, `${oque}: ${a} e ${b}`);
  vezes(m.atraso_graus, g.atraso_graus, 1.7, 'atraso'); vezes(m.meio_ms, g.meio_ms, 1.7, 'demora'); vezes(pouso('muralha').desce_mm, pouso('vento').desce_mm, 1.7, 'pouso'); vezes(corre('muralha').y_mm, corre('vento').y_mm, 1.4, 'corrida'); vezes(parado('muralha').y_mm, parado('vento').y_mm, 1.4, 'respiração');
});
test('peso: quanto mais depressa se vira, mais a arma atrasa, sem bater num limite', () => { for (const id of ['vento', 'muralha']) { let antes = 0, ganho = Infinity; for (const v of [90, 180, 360, 720]) { const a = giro(id, v).atraso_graus; assert.ok(a > antes * 1.05, `${id} a ${v}°/s: ${a}`); assert.ok(a / v < ganho, 'cada vez menos'); ganho = a / v; antes = a; } assert.ok(antes < 5, `${id}: ${antes}°`); } });
test('peso: a mesma virada com qualquer FPS, mouse e sensibilidade', () => {
  for (const id of ['vento', 'muralha']) { const certa = virada(id, { hz: 960 }), perto = (op, mm, graus) => { const d = distancia(certa, virada(id, op)); assert.ok(d.mm < mm && d.graus < graus, `${id} ${JSON.stringify(op)}: ${d.mm.toFixed(2)} mm, ${d.graus.toFixed(2)}°`); };
    for (const hz of [60, 120, 240]) perto({ hz }, 0.3, 0.05); for (const conta of [0.00044, 0.0022, 0.0066]) perto({ hz: 240, mouse: 1000, conta }, 0.3, 0.05); perto({ hz: 240, mouse: 125, conta: 0.0022 }, 1.6, 0.25); } // a 125 Hz sobra só o atraso do próprio mouse
});
test('nascer virado para outro lado não joga a arma', () => { const d = new Cena('muralha'), antes = d.le; d.f.yaw += 2.5; d.passa(0.05); assert.ok(Math.abs(d.le.gy - antes.gy) > 1, 'sem avisar, joga'); const e = new Cena('muralha'); e.f.yaw += 2.5; e.faz('nasce'); e.vm.controle.saque = 9; e.passa(0.05); assert.ok(Math.abs(e.le.gy - antes.gy) < 0.1, 'avisando, não: ' + (e.le.gy - antes.gy)); });
test('recuo: tamanho e ritmo por arma', () => {
  for (const [id, recuo_mm, sobe_graus, pico_ms, assenta_ms] of [['vento', 14.4, 1.07, 33, 183], ['marimbondo', 11.6, 0.85, 42, 229], ['falcao', 12.8, 0.94, 50, 273], ['muralha', 13.9, 1.02, 63, 346]]) confere(tiro(id), { recuo_mm, sobe_graus, pico_ms, assenta_ms }, G, id);
  confere(tiro('falcao', { mira: 1 }), { recuo_mm: 10.3, sobe_graus: 0.06 }, G, 'M4A4 mirando');
});
test('correr, respirar, pousar e agachar', () => {
  confere(corre('falcao'), { x_mm: 17, y_mm: 12.5 }, G, 'correndo'); confere(parado('falcao'), { x_mm: 0, y_mm: 4.2, giro_graus: 0.48 }, G, 'parado');
  confere(pouso('falcao'), { desce_mm: -18.9 }, G, 'pouso'); confere(agacha('falcao'), { desce_mm: -8.1, rola_graus: -0.04 }, G, 'agachado');
});
test('mola: exata com qualquer freio, em um passo ou em mil', () => { for (const z of [0.3, 0.62, 1, 1.6]) { const a = new Mola(14, z), b = new Mola(14, z), c = new Mola(14, z); for (const m of [a, b, c]) m.bate(2); a.passo(0.2, 0.3); for (let i = 0; i < 1000; i++) b.passo(0.0002, 0.3); for (let i = 0; i < 2e5; i++) { c.v += (-196 * (c.x - 0.3) - 28 * z * c.v) * 1e-6; c.x += c.v * 1e-6; } assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.x - c.x) < 1e-4, `freio ${z}: ${a.x} ${b.x} ${c.x}`); } });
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
  for (const [id, w] of Object.entries(WEAPONS)) { const c = new Camadas(), p = perfil(id, w.scope ? 'sniper' : GUN_INFO[id].hold); c.liga(p); JSON.stringify(p, (k, v) => { assert.ok(typeof v !== 'number' || Number.isFinite(v), `${id}: ${k}`); return v; }); assert.equal(c.l.length, 9, id); }
  const ruim = (muda) => () => new Camadas().liga(junta(perfil('falcao', 'rifle'), muda)); assert.throws(ruim({ passo: { quadril: { ladu: { x: 1 } } } }), /não tem o sinal ladu/); assert.throws(ruim({ passo: { quadril: { lado: { w: 1 } } } }), /não tem o eixo w/);
});
test('gestos: a recarga vazia, a inspeção e o saque levam as peças e devolvem a arma ao repouso', () => {
  const c = new Cena('falcao'), E = c.f, antes = c.le, w = WEAPONS.falcao; E.gun.ammo = 0; E.rec = { t: w.reload }; E.reloading = w.reload; let pente = 0, ferrolho = 0;
  c.passa(w.reload, () => { E.reloading = Math.max(0, E.reloading - c.dt); const { mag, bolt } = c.vm.arma.pecas; pente = Math.min(pente, mag.position.y); ferrolho = Math.max(ferrolho, bolt.position.z); }); E.gun.ammo = 30; c.passa(1.5);
  assert.ok(pente < -0.3, 'o carregador sai do quadro: ' + pente); assert.ok(ferrolho > 0.042 && ferrolho < 0.05, 'o ferrolho anda o curso inteiro: ' + ferrolho);
  const depois = c.le; for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(depois[k] - antes[k]) < 5, `${k} volta ao repouso`);
  c.faz('inspect'); c.passa(0.5); assert.ok(c.vm.olhando); c.faz('fire', w); c.quadro(); assert.ok(!c.vm.olhando, 'atirar corta a inspeção');
});
