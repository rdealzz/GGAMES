import { CARS } from './cars.js';
import { buildCar } from './carModel.js';
import { modsDe } from './oficina.js';
import { corpoDe, encosta } from './physics.js';
import { casaDe, guardados, guardar, save } from './save.js';
import { caixaDe } from './transito.js';

// ─────────────────────────────────────────────────────────────
//  GARAGEM: todo veículo seu existe na cidade. Fica onde foi deixado, ou na vaga da casa onde mora.
//  Em save.frota cada um guarda `casa` (onde mora) e `pos` (onde está parado: x, z, h).
// ─────────────────────────────────────────────────────────────
const VE = 130; // metros: mais longe que isso, o veículo parado sai da cena
const specDe = (id) => CARS.find((c) => c.id === id), medidas = new Map();
const medida = (id) => { if (!medidas.has(id)) { const b = corpoDe(specDe(id), null, null); medidas.set(id, [b.meiaW, b.meiaL]); } return medidas.get(id); };
const area = (id, p) => { const [w, l] = medida(id); return { x: p.x, z: p.z, s: Math.sin(p.h), c: Math.cos(p.h), w: w + 0.05, l }; };
const longe = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const daFrota = (id) => save.frota.find((f) => f.id === id);

export class Garagem {
  /** `jogador` devolve o corpo do veículo em uso */
  constructor(scene, world, jogador) { Object.assign(this, { scene, world, jogador, carros: new Map() }); }

  vagas(casa) { return this.world.lugares.casas[casa].vagas; }
  /** Casa sua com alguma vaga a menos de `r` metros de `p` */
  casaEm(p, r = 5) { let m = null, d = r; for (const c of save.casas) for (const v of this.vagas(c)) { const e = longe(v, p); if (e < d) { d = e; m = c; } } return m; }
  cabeMais(casa, id) { return guardados(casa).filter((f) => f.id !== id).length < casaDe(casa).vagas; }
  /** Primeira vaga onde o veículo `id` cabe sem encostar em ninguém */
  vagaPara(casa, id) {
    const j = this.jogador(), outros = save.frota.filter((f) => f.id !== id && f.id !== save.ativo && f.pos).map((f) => area(f.id, f.pos));
    if (id !== save.ativo) outros.push(area(save.ativo, { x: j.pos.x, z: j.pos.z, h: j.heading }));
    return this.vagas(casa).find((v) => { const a = area(id, v); return !outros.some((o) => encosta(a, o)); }) || null;
  }

  /** O veículo em uso vai ficar para trás. Fora do caminho, fica onde está; no meio da rua, volta para a garagem */
  deixar(fica) {
    const f = daFrota(save.ativo), b = this.jogador(); if (!f) return;
    const casa = this.casaEm(b.pos), solto = casa || this.world.roadDist(b.pos.x, b.pos.z) > 0.8;
    f.pos = fica && solto ? { x: b.pos.x, z: b.pos.z, h: b.heading } : null; if (f.pos && casa && this.cabeMais(casa, f.id)) f.casa = casa;
  }
  /** Põe o veículo em uso na próxima vaga da casa. Devolve por que não deu, ou null */
  estacionar(casa) {
    const f = daFrota(save.ativo), c = casaDe(casa); if (!this.cabeMais(casa, f.id)) return `Garagem cheia: ${c.vagas} de ${c.vagas}.`;
    const v = this.vagaPara(casa, f.id); if (!v) return 'Tem veículo no caminho das vagas.';
    f.casa = casa; this.jogador().place(v.x, v.z, v.h); guardar(); return null;
  }
  /** Seu veículo parado mais perto de `p`, até `r` metros */
  perto(p, r = 3.4) { let m = null, d = r; for (const c of this.carros.values()) { const e = longe(c.b.pos, p); if (e < d) { d = e; m = c; } } return m; }
  livre(p) { const a = area(save.ativo, p); return ![...this.carros.values()].some((c) => encosta(a, area(c.id, { x: c.b.pos.x, z: c.b.pos.z, h: c.b.heading }))); }

  tira(id) { const c = this.carros.get(id); if (!c) return; this.carros.delete(id); this.scene.remove(c.m.group); c.m.dispose(); const k = this.world.soltos.indexOf(c.box); if (k >= 0) this.world.soltos.splice(k, 1); }
  /** Mostra quem está perto. Monta um por vez, do mais perto ao mais longe, para não travar; `todos` monta na hora */
  passo(foco, some, todos) {
    const quer = [];
    if (!some) for (const f of save.frota) {
      if (f.id === save.ativo) continue;
      if (!f.pos && f.casa) { const v = this.vagaPara(f.casa, f.id); if (v) { f.pos = { x: v.x, z: v.z, h: v.h }; guardar(); } }
      if (f.pos && longe(f.pos, foco) < VE) quer.push(f);
    }
    const chave = (f) => [f.pos.x, f.pos.z, f.pos.h, JSON.stringify(modsDe(specDe(f.id)).visual)].join();
    for (const [id, c] of this.carros) { const f = quer.find((q) => q.id === id); if (!f || chave(f) !== c.k) this.tira(id); }
    quer.sort((a, b) => longe(a.pos, foco) - longe(b.pos, foco));
    for (const f of quer) {
      if (this.carros.has(f.id)) continue; const spec = specDe(f.id), m = buildCar(spec, modsDe(spec).visual), b = corpoDe(spec, m, this.world); this.scene.add(m.group); b.place(f.pos.x, f.pos.z, f.pos.h);
      const box = caixaDe({}, b); this.world.soltos.push(box); this.carros.set(f.id, { id: f.id, k: chave(f), m, b, box }); if (!todos) break;
    }
  }
}
