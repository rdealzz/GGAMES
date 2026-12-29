// Esculpe as armas: `npm run armas [nome]`. Cada uma vira src/assets/malhas/arma-<nome>.bin, com versão de perto e de longe.
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { empacota, simplificaArma } from './compacta.mjs';
import { malha } from './solido.mjs';
import { DESENHO } from './armas/desenhos.mjs';

if (isMainThread) {
  const fila = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(DESENHO);
  const um = () => new Promise((ok, erro) => { const id = fila.shift(); if (!id) return ok(); new Worker(new URL(import.meta.url), { workerData: id }).on('error', erro).on('exit', () => um().then(ok, erro)); });
  await Promise.all([um(), um(), um()]);
} else {
  const id = workerData, t0 = Date.now(), D = DESENHO[id](), out = {}; let n = 0, m = 0;
  const pecas = []; for (const parte of ['base', 'mag', 'bolt']) for (const [mat, f] of Object.entries(D[parte] || {})) pecas.push([parte, mat, f]);
  for (const [parte, mat, f] of pecas) {
    // Peça que sai da arma (pente, cartucho, ferrolho) guarda o pedaço que fica escondido nela; cartucho solto nem pega a sombra de dentro
    const suas = pecas.filter(([p]) => p === parte).map((p) => p[2]), g = malha(f, D.cel || 1.1, parte === 'base' || (parte === 'mag' && D.solto) ? suas : pecas.map((p) => p[2]), suas);
    const perto = simplificaArma(g, D.alvo || 0.15, 0.0002), longe = simplificaArma(g, 0.01, 0.0012);
    out[`${parte}.${mat}`] = perto; out[`${parte}.${mat}~`] = longe; n += perto.idx.length / 3; m += longe.idx.length / 3;
  }
  const bin = empacota(out, true, 128); writeFileSync(new URL(`../src/assets/malhas/arma-${id}.bin`, import.meta.url), bin);
  console.log(id, n | 0, 'triângulos de perto,', m | 0, 'de longe,', (bin.length / 1024) | 0, 'KB', ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
