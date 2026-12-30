import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { agacha, cadencia, corre, desce, giro, parado, pouso, tiro } from './bancada.mjs';

// Linha de base: o que a arma faz hoje, defeitos incluídos. Quem muda o comportamento de propósito muda o número aqui, no mesmo commit.
const confere = (tem, quer, folga, oque) => { for (const k in quer) assert.ok(Math.abs(tem[k] - quer[k]) <= (folga[k] ?? 0.11), `${oque}, ${k}: ${tem[k]}, esperado ${quer[k]}`); };
const TIPOS = ['vento', 'marimbondo', 'falcao', 'muralha', 'arpao'], G = { atraso_graus: 0.011, sobe_graus: 0.011, giro_graus: 0.011, rola_graus: 0.011, pico_ms: 3, assenta_ms: 5 };

test('virar: a mesma resposta em todas as armas', () => { for (const id of TIPOS) { confere(giro(id, 180), { punho_mm: -10.3, atraso_graus: -1.57 }, G, id + ' para a direita'); confere(desce(id, 180), { punho_mm: 6.8, atraso_graus: 1.41 }, G, id + ' para baixo'); } });
test('virar: a resposta depende da sensibilidade do mouse', () => { for (const [sens, punho_mm] of [[0.4, -12.9], [1, -5.1], [2.5, -2.1]]) confere(giro('falcao', 90, { sens }), { punho_mm }, G, 'sensibilidade ' + sens); });
test('virar mirando não mexe a arma', () => { for (const id of TIPOS) confere(giro(id, 180, { mira: 1 }), { punho_mm: 0, atraso_graus: 0 }, G, id); });
test('recuo: tamanho por arma, ritmo igual em todas', () => {
  for (const [id, recuo_mm, sobe_graus] of [['vento', 12, 0.69], ['trovao', 33.4, 1.91], ['marimbondo', 9.7, 0.55], ['falcao', 10.7, 0.61], ['marreta', 15.3, 0.88], ['muralha', 11.6, 0.66]]) confere(tiro(id), { recuo_mm, sobe_graus, pico_ms: 56, assenta_ms: 302 }, G, id);
  confere(tiro('falcao', { mira: 1 }), { recuo_mm: 8.6, sobe_graus: 0.04 }, G, 'M4A4 mirando');
});
test('correr, respirar, pousar e agachar', () => {
  confere(corre('falcao'), { x_mm: 17, y_mm: 12.6 }, G, 'correndo'); confere(parado('falcao'), { x_mm: 0, y_mm: 4, giro_graus: 0.43 }, G, 'parado');
  confere(pouso('falcao'), { desce_mm: -20.5 }, G, 'pouso'); confere(agacha('falcao'), { desce_mm: -8, rola_graus: 0 }, G, 'agachado');
});
test('cadência: hoje fica abaixo da ficha e muda com o FPS', () => { for (const [fps, tpm] of [[60, 514], [144, 548], [240, 548]]) assert.ok(Math.abs(cadencia('marreta', fps) - tpm) <= 4, `${fps} FPS: ${cadencia('marreta', fps)}, esperado ${tpm}`); });

/** Tudo que um arquivo do jogo puxa, direto ou não */
const puxa = (url, visto = new Set()) => { if (visto.has(url.href)) return visto; visto.add(url.href); for (const [, de] of readFileSync(url, 'utf8').matchAll(/^(?:import|export)[^'"]*?from ['"](\.[^'"]+\.js)['"]/gm)) puxa(new URL(de, url), visto); return visto; };
const JOGO = new URL('../src/games/ultima-rodada/', import.meta.url), nomes = (arq) => [...puxa(new URL(arq, JOGO))].map((u) => u.split('/src/')[1]);
test('as regras não puxam nada que desenha a arma', () => { for (const arq of ['game.js', 'fighter.js', 'bot.js', 'weapons.js', 'medidas.js']) assert.deepEqual(nomes(arq).filter((n) => /models|visao|viewmodel|skins|corpo\.js/.test(n)), [], arq); });
