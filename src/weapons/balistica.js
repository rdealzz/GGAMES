import * as THREE from 'three';

// Caminho de uma bala: atravessa o que é fino ou oco e raspa no que é duro. Só regra, sem tela: serve ao jogo, aos testes e, um dia, ao servidor.
// Não sorteia nada: o mesmo tiro no mesmo lugar faz sempre a mesma coisa, e dá para aprender os cantos do mapa.

// Custo de atravessar, na mesma unidade de `atravessa` em weapons.js: `casca` por parede vencida mais `metro` por metro andado lá dentro.
// Caixote e contêiner são ocos: custa a casca, quase nada o recheio. Alvenaria é maciça: custa o metro.
export const PAREDE = {
  madeira: { casca: 0.3, metro: 0.16 }, metal: { casca: 0.82, metro: 0.05 }, pano: { casca: 0.02, metro: 0.05 },
  concreto: { casca: 0.1, metro: 1.9 }, tijolo: { casca: 0.1, metro: 1.6 }, reboco: { casca: 0.1, metro: 1.5 }, pedra: { casca: 0.1, metro: 2 },
};
const MACICO = { casca: 0.1, metro: 1.9 };
// Ricochete: até que ângulo com a face (seno) a bala raspa em vez de entrar, e quanto da força sobra
export const RASPA = { metal: { seno: 0.2, sobra: 0.45 }, chao: { seno: 0.07, sobra: 0.3 }, concreto: { seno: 0.09, sobra: 0.3 }, pedra: { seno: 0.09, sobra: 0.3 } };
export const LIMITE = { trechos: 4, menor: 0.12, passo: 1e-3, ricochete: 30 };

const trecho = () => ({ o: new THREE.Vector3(), d: new THREE.Vector3(), l: 0, antes: 0, forca: 1, normal: null, feito: undefined, como: '', sai: null });
const T = Array.from({ length: LIMITE.trechos }, trecho), P = new THREE.Vector3();
T.n = 0;

/**
 * Trechos retos da bala, na ordem. Devolve sempre a mesma lista, com `n` trechos válidos: use antes de pedir outra.
 * Cada trecho: origem `o`, rumo `d`, tamanho `l`, metros andados `antes`, `forca` (1 a 0, multiplica o dano),
 * face onde termina (`normal`, `feito`), `como` começou ('' | 'fura' | 'raspa') e, se furou, a face de saída `sai` = [eixo, sentido, material].
 */
export function trajeto(mapa, o, d, w, max = 150) {
  const mundo = mapa.mundo, poder = w.atravessa || 0; let forca = 1, antes = 0, raspou = false;
  T.n = 0; let t = T[0]; t.o.copy(o); t.d.copy(d); t.como = ''; t.sai = null;
  for (;;) {
    const r = mapa.ray(t.o, t.d, max - antes); Object.assign(t, { l: r.dist, antes, forca, normal: r.normal, feito: r.feito }); T.n++;
    if (!r.normal || T.n === LIMITE.trechos || !poder) return T;
    const caixa = mundo.qual, p = T[T.n], ch = r.feito === 'chao', e = r.normal[0], R = RASPA[r.feito]; antes += r.dist;
    p.o.copy(t.o).addScaledVector(t.d, r.dist); p.d.copy(t.d);
    if (R && !raspou && Math.abs(t.d.getComponent(e)) < R.seno) { // raspa: espelha na face, uma vez só
      p.d.setComponent(e, -p.d.getComponent(e)); p.o.setComponent(e, p.o.getComponent(e) + r.normal[1] * LIMITE.passo);
      forca *= R.sobra; raspou = true; p.como = 'raspa'; p.sai = null; if (forca < LIMITE.menor) return T; max = Math.min(max, antes + LIMITE.ricochete); t = p; continue;
    }
    if (ch) return T;
    // Fura: soma tudo que estiver encostado, caixa depois de caixa, até sair no ar
    let s = caixa, custo = 0, dentro = 0, eixo = e, feito = s.feito;
    for (let v = 0; s && v < 8; v++) {
      const q = mundo.saida(s, p.o, p.d), m = PAREDE[s.feito] || MACICO; eixo = mundo.eixo; feito = s.feito;
      custo += m.casca + m.metro * q; dentro += q; if (custo >= poder) return T;
      p.o.addScaledVector(p.d, q); P.copy(p.o).addScaledVector(p.d, LIMITE.passo); if (P.y <= 0) return T;
      s = mundo.contem(P.x, P.y, P.z);
    }
    forca *= 1 - custo / poder; antes += dentro; if (s || forca < LIMITE.menor || antes >= max || Math.abs(P.x) >= mundo.w2 || Math.abs(P.z) >= mundo.d2) return T;
    p.sai = [eixo, Math.sign(p.d.getComponent(eixo)), feito]; p.como = 'fura'; p.o.copy(P); t = p;
  }
}
