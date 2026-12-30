// Mede o Última Rodada sempre do mesmo jeito, para comparar antes e depois de uma mudança.
//   npm run medir                          mede esta pasta e mostra a tabela
//   npm run medir -- --saida antes.json    guarda os números
//   npm run medir -- --raiz ../outra       mede outra cópia do projeto (um `git worktree` da versão antiga, por exemplo)
//   npm run medir -- --compara antes.json depois.json
// Precisa do Playwright (`npm i -g playwright`). Roda até sem placa de vídeo: chamadas de desenho, triângulos, lixo e memória
// não dependem da placa. O tempo de GPU depende, e por isso NÃO sai daqui: veja em Ajustes, dentro do jogo.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { CASOS, noNavegador } from './medir/pagina.mjs';

const args = process.argv.slice(2), op = (n, p) => { const i = args.indexOf('--' + n); return i < 0 ? p : args[i + 1]; };
const NOME = { ray_ns: 'Raio contra o mapa (ns)', overlaps_ns: 'Corpo contra o mapa (ns)', path_us: 'Achar caminho (µs)', passo_us: 'Um passo das regras (µs)', passo_lixo: 'Lixo por passo das regras (bytes)', cpu_ms: 'JavaScript por quadro (ms)', cpu_p95: 'JavaScript por quadro, pior 5% (ms)', lixo_kb: 'Lixo por quadro (KB)', cena: 'Desenhos da cena', cena_tri: 'Triângulos da cena (mil)', sombra: 'Desenhos da sombra', sombra_tri: 'Triângulos da sombra (mil)', sonda: 'Desenhos do reflexo', total: 'Desenhos por quadro', total_tri: 'Triângulos por quadro (mil)', tex_mb: 'Texturas e alvos na placa (MB)', buf_mb: 'Malhas na placa (MB)', heap_mb: 'Memória do JavaScript (MB)', menu_s: 'Até o lobby (s)', partida_s: 'Do lobby à partida (s)' };
const n = (v) => (v === undefined ? '-' : Math.abs(v) >= 100 ? Math.round(v).toLocaleString('pt-BR') : v.toLocaleString('pt-BR', { maximumFractionDigits: Math.abs(v) >= 10 ? 1 : 2 }));

if (args.includes('--compara')) {
  const [a, b] = args.slice(args.indexOf('--compara') + 1).map((f) => JSON.parse(readFileSync(f)));
  for (const c in b) { if (!a[c]) continue; console.log(`\n### ${CASOS[c]?.nome || c}\n\n| | Antes | Depois | Mudança |\n| --- | ---: | ---: | ---: |`); for (const k in NOME) if (b[c][k] !== undefined && a[c][k] !== undefined) console.log(`| ${NOME[k]} | ${n(a[c][k])} | ${n(b[c][k])} | ${a[c][k] ? `${b[c][k] > a[c][k] ? '+' : ''}${Math.round((b[c][k] / a[c][k] - 1) * 100)}%` : ''} |`); }
  process.exit(0);
}

const require = createRequire(import.meta.url); let pw;
try { pw = require('playwright'); } catch { pw = createRequire(execSync('npm root -g').toString().trim() + '/x.js')('playwright'); }
const raiz = resolve(op('raiz', '.')), qualidade = op('qualidade', 'media'), so = op('so', '').split(',').filter(Boolean);
const vite = await createServer({ root: raiz, configFile: false, logLevel: 'error', cacheDir: resolve(raiz, 'node_modules/.vite-medir'), server: { port: 0, hmr: false, watch: null } }); await vite.listen();
const url = vite.resolvedUrls.local[0], nav = await pw.chromium.launch({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc --min-semi-space-size=64 --max-semi-space-size=64', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const saida = {};
for (const caso in CASOS) {
  if (so.length && !so.includes(caso)) continue;
  const pag = await nav.newPage({ viewport: { width: 640, height: 360 } }); pag.on('pageerror', (e) => console.error(`[${caso}]`, e.message)); pag.on('console', (m) => m.type() === 'error' && console.error(`[${caso}]`, m.text().slice(0, 300)));
  await pag.addInitScript(noNavegador, { qualidade, ...CASOS[caso] });
  const t0 = Date.now(); await pag.goto(url + '#ultima-rodada'); await pag.waitForFunction(() => window.__game, null, { timeout: 120000 }); const menu_s = (Date.now() - t0) / 1000;
  saida[caso] = { menu_s, ...(await pag.evaluate(() => window.__medir())) }; await pag.close();
  if (!args.includes('--quieto')) { console.log(`\n${CASOS[caso].nome}`); for (const k in NOME) if (saida[caso][k] !== undefined) console.log(`  ${NOME[k].padEnd(40)} ${n(saida[caso][k])}`); }
}
await nav.close(); await vite.close();
if (op('saida')) writeFileSync(op('saida'), JSON.stringify(saida, null, 1));
