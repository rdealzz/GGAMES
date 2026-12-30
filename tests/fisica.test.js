import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPAS, V, arena, semente } from './apoio.js';

// Referência: a conta antiga, caixa a caixa. A grade tem de responder exatamente a mesma coisa
function raioLento(S, o, d, max) {
  let best = max, eixo = -1, qual = null;
  for (const s of S) {
    if (s.vaza) continue; let t0 = 0, t1 = best, ax = -1, fora = false;
    ['x', 'y', 'z'].forEach((k, n) => {
      if (fora) return; const i = Math.abs(d[k]) < 1e-9 ? 0 : 1 / d[k];
      if (!i) { fora = o[k] < s.min[k] || o[k] > s.max[k]; return; }
      let a = (s.min[k] - o[k]) * i, b = (s.max[k] - o[k]) * i; if (a > b) [a, b] = [b, a];
      if (a > t0) { t0 = a; ax = n; } if (b < t1) t1 = b; if (t0 > t1) fora = true;
    });
    if (!fora && ax >= 0 && t0 < best) { best = t0; eixo = ax; qual = s; }
  }
  if (d.y < 0 && -o.y / d.y < best) return { dist: -o.y / d.y, normal: [1, 1], feito: 'chao' };
  return { dist: best, normal: eixo < 0 ? null : [eixo, -Math.sign(d.getComponent(eixo))], feito: qual?.feito };
}
const caixaLenta = (S, p, r, h) => S.find((s) => p.x + r > s.min.x && p.x - r < s.max.x && p.z + r > s.min.z && p.z - r < s.max.z && p.y + h > s.min.y && p.y < s.max.y) || null;

for (const id of MAPAS) test(`grade espacial responde como a busca completa: ${id}`, () => semente(7, () => {
  const M = arena(id), S = M.mundo.solidos;
  for (let i = 0; i < 4000; i++) {
    const fora = i % 10 ? 1 : 1.3; // de vez em quando sai de fora do mapa
    const o = V((Math.random() - 0.5) * M.w2 * 2 * fora, Math.random() * 3, (Math.random() - 0.5) * M.d2 * 2 * fora), d = V(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5);
    if (i % 7 === 0) d.x = 0; if (i % 11 === 0) d.z = 0; if (i % 13 === 0) { o.x = Math.round(o.x); o.z = Math.round(o.z); } // raios retos e em cima da linha da grade
    d.normalize();
    assert.deepEqual(M.ray(o, d, 80), raioLento(S, o, d, 80));
    assert.equal(M.overlaps(o, 0.34, 1.8), caixaLenta(S, o, 0.34, 1.8));
  }
}));

test('porta que abre some da colisão e volta ao fechar', () => {
  const M = arena('quarentena'), P = Object.values(M.portas)[0], n = M.mundo.solidos.length, livres = M.nav.open.length, meio = V(P.pos.x, 0, P.pos.z);
  assert.ok(M.overlaps(meio, 0.34, 1.8));
  M.abrePorta(P.id); assert.equal(M.overlaps(meio, 0.34, 1.8), null); assert.ok(M.nav.open.length > livres);
  M.fechaPortas(); assert.ok(M.overlaps(meio, 0.34, 1.8)); assert.equal(M.mundo.solidos.length, n); assert.equal(M.nav.open.length, livres);
});

test('rotas ligam as zonas e nunca passam por dentro de parede', () => {
  for (const id of ['porto', 'vila', 'estacao']) {
    const M = arena(id);
    for (const z of ['A', 'B', 'D']) {
      const c = M.nav.path(M.zones.T[0], M.zones[z][0]); assert.ok(c.length > 3, `${id}: T até ${z}`);
      for (const q of c) assert.equal(M.overlaps(q, 0.3, 1.7), null);
    }
  }
});
