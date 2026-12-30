import * as THREE from 'three';
import { material } from './materiais.js';

// O caminho de uma bala: anda, atravessa o que for fino, ricocheteia no que pegar de raspão e para quando a força acaba.
// Não sabe quem está no mapa: `acerta` procura gente em cada trecho.
const VOLTAS = 7, FIM = 0.12; // abaixo disso ela fica na parede
const RASO = 0.3;             // seno do ângulo: até uns 17 graus da parede ela pode espirrar
const N = new THREE.Vector3();
export const normalDe = ([eixo, s], out) => out.set(0, 0, 0).setComponent(eixo, s);
const treme = (v, k) => v.set(v.x + (Math.random() - 0.5) * k, v.y + (Math.random() - 0.5) * k, v.z + (Math.random() - 0.5) * k).normalize();

/**
 * acerta(bala, max): recebe { p, v, forca, andou, marcas } e a distância até a parede. Devolve onde a bala parou, ou nada se ela segue.
 * Devolve { trechos: [{ a, b, forca }], marcas: [{ p, n, v, feito, tipo, forca }] }. tipo: 'para', 'entra', 'sai', 'rico' ou 'corpo'
 */
export function percorre(map, o, d, w, acerta, max = 150) {
  const b = { p: o.clone(), v: d.clone(), forca: 1, andou: 0, marcas: [] }, trechos = []; let ricos = 0;
  for (let k = 0; k < VOLTAS && b.forca > FIM && b.andou < max; k++) {
    const antes = b.forca, h = map.ray(b.p, b.v, max - b.andou), parou = acerta?.(b, h.dist), fim = b.p.clone().addScaledVector(b.v, parou ?? h.dist);
    trechos.push({ a: b.p, b: fim, forca: antes }); b.andou += parou ?? h.dist;
    if (parou !== undefined || !h.normal) break; // ficou em alguém, ou foi embora pelo céu
    normalDe(h.normal, N); const [feito, sai] = map.pele(fim, h), M = material(feito), raspa = Math.abs(b.v.dot(N)), marca = { p: fim.clone().addScaledVector(N, sai), n: N.clone(), v: b.v.clone(), feito, tipo: 'para', forca: b.forca }; b.marcas.push(marca);
    if (ricos < 2 && raspa < RASO && Math.random() < M.rico * Math.sqrt(1 - raspa / RASO)) {
      marca.tipo = 'rico'; ricos++; b.v = treme(b.v.clone().addScaledVector(N, raspa * 1.6), 0.05); if (b.v.dot(N) < 0.02) b.v.addScaledVector(N, 0.04).normalize();
      b.forca *= 0.45; b.p = fim.clone().addScaledVector(N, 0.004); continue;
    }
    // Quem segura a bala é o miolo do bloco, não o que está pintado por fora: prédio com chapa na frente continua sendo prédio
    const miolo = material(h.feito), passa = w.passa || 0.5, resta = b.forca - FIM - miolo.casca / passa; if (h.feito === 'chao' || resta <= 0) break;
    const s = map.atravessa(fim, b.v, (resta * passa) / miolo.metro); if (!s) break;
    marca.tipo = 'entra'; b.forca -= (miolo.casca + miolo.metro * s.dist) / passa; b.andou += s.dist; b.p = fim.clone().addScaledVector(b.v, s.dist + 0.002);
    normalDe(s.normal, N); const [atras, sobra] = map.pele(b.p, s); b.marcas.push({ p: b.p.clone().addScaledVector(N, sobra), n: N.clone(), v: b.v.clone(), feito: atras, tipo: 'sai', forca: b.forca }); b.v = treme(b.v.clone(), 0.03);
  }
  return { trechos, marcas: b.marcas };
}

/** Gente no caminho, do mais perto ao mais longe. `pega(quem, h, bala)` conta o dano; `segura(quem)` diz quanta força cada corpo tira */
export function atingidos(b, max, lista, vale, pega, segura) {
  const l = []; for (const t of lista) { if (!vale(t)) continue; const h = t.hit(b.p, b.v, max); if (h) l.push([h, t]); }
  if (!l.length) return; l.sort((x, y) => x[0].dist - y[0].dist);
  for (const [h, t] of l) {
    pega(t, h, b); b.marcas.push({ p: b.p.clone().addScaledVector(b.v, h.dist), n: b.v.clone().negate(), v: b.v.clone(), feito: 'carne', tipo: 'corpo', parte: h.part, quem: t, forca: b.forca });
    if ((b.forca -= segura(t)) <= FIM) return h.dist;
  }
}
