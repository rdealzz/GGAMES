import * as THREE from 'three';

// Mundo sólido: caixas alinhadas aos eixos, guardadas numa grade de casas de 2 m.
// Cada pergunta só olha as caixas das casas por onde passa, então o custo não cresce com o tamanho do mapa.
// Não sabe nada de tela, de jogador nem de regra. Serve ao jogo, aos testes e, um dia, ao servidor.
const CASA = 2;

export class Mundo {
  /** w2, d2: meias medidas do mapa. Fora delas a conta é feita caixa a caixa */
  constructor(w2, d2) {
    this.w2 = w2; this.d2 = d2;
    this.nx = Math.ceil((w2 * 2) / CASA); this.nz = Math.ceil((d2 * 2) / CASA);
    this.casas = Array.from({ length: this.nx * this.nz }, () => []);
    this.solidos = [];
    this.vez = 0; // marca de visita: uma caixa que ocupa várias casas é testada uma vez por raio
    this.eixo = -1; this.qual = null; // face e caixa do último raio (ver `alcance`)
  }

  /** Caixa sólida. `vaza`: barra gente, mas tiro e visão passam. `feito`: material, para furo e som */
  poe(x0, y0, z0, x1, y1, z1, vaza = false, feito = 'metal') {
    const s = { min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1), vaza, feito, ord: 0, vez: 0 };
    this.devolve(s);
    return s;
  }
  /** Coloca de volta uma caixa tirada antes (porta que fecha) */
  devolve(s) {
    s.ord = this.solidos.length ? this.solidos[this.solidos.length - 1].ord + 1 : 0;
    this.solidos.push(s);
    this.casasDe(s, (casa) => casa.push(s));
  }
  tira(s) {
    this.solidos.splice(this.solidos.indexOf(s), 1);
    this.casasDe(s, (casa) => casa.splice(casa.indexOf(s), 1));
  }
  casasDe(s, faz) {
    const [i0, i1] = [this.casaX(s.min.x), this.casaX(s.max.x)], [j0, j1] = [this.casaZ(s.min.z), this.casaZ(s.max.z)];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) faz(this.casas[j * this.nx + i]);
  }
  casaX(x) { return Math.max(0, Math.min(this.nx - 1, Math.floor((x + this.w2) / CASA))); }
  casaZ(z) { return Math.max(0, Math.min(this.nz - 1, Math.floor((z + this.d2) / CASA))); }

  /** Primeira caixa que encosta num corpo de raio `r` e altura `h` com os pés em (x, y, z), ou null */
  toca(x, y, z, r, h) {
    const i0 = this.casaX(x - r), i1 = this.casaX(x + r), j0 = this.casaZ(z - r), j1 = this.casaZ(z + r);
    let achou = null;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const casa = this.casas[j * this.nx + i];
      for (let k = 0; k < casa.length; k++) {
        const s = casa[k], a = s.min, b = s.max;
        if (achou && s.ord >= achou.ord) continue;
        if (x + r > a.x && x - r < b.x && z + r > a.z && z - r < b.z && y + h > a.y && y < b.y) achou = s;
      }
    }
    return achou;
  }
  /** Altura do que há debaixo dos pés: o topo de caixa mais alto até `y`, ou 0, o chão */
  apoio(x, y, z, r) {
    const i0 = this.casaX(x - r), i1 = this.casaX(x + r), j0 = this.casaZ(z - r), j1 = this.casaZ(z + r); let topo = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const casa = this.casas[j * this.nx + i]; for (let k = 0; k < casa.length; k++) { const a = casa[k].min, b = casa[k].max; if (b.y <= y + 1e-6 && b.y > topo && x + r > a.x && x - r < b.x && z + r > a.z && z - r < b.z) topo = b.y; } }
    return topo;
  }
  /** Caixa que contém o ponto, sem contar as que deixam tiro passar, ou null */
  contem(x, y, z) {
    const casa = this.casas[this.casaZ(z) * this.nx + this.casaX(x)];
    for (let k = 0; k < casa.length; k++) { const s = casa[k], a = s.min, b = s.max; if (!s.vaza && x > a.x && x < b.x && y > a.y && y < b.y && z > a.z && z < b.z) return s; }
    return null;
  }
  /** De dentro da caixa `s`, quanto falta até sair dela no rumo `d`. A face da saída fica em `eixo` */
  saida(s, o, d) {
    let t = Infinity; this.eixo = -1;
    for (let e = 0; e < 3; e++) { const v = d.getComponent(e); if (Math.abs(v) < 1e-9) continue; const q = ((v > 0 ? s.max : s.min).getComponent(e) - o.getComponent(e)) / v; if (q < t) { t = q; this.eixo = e; } }
    return Math.max(0, t);
  }
  overlaps(p, r, h) { return this.toca(p.x, p.y, p.z, r, h); }

  /** Distância do ponto até a primeira caixa ou o chão, no rumo `d` (tamanho 1), até `max`. Não cria objeto nenhum: roda centenas de vezes por quadro */
  alcance(o, d, max = 200) {
    const ox = o.x, oy = o.y, oz = o.z, dx = d.x, dy = d.y, dz = d.z;
    this.eixo = -1; this.qual = null; this.melhor = max; this.vez++;
    const ix = Math.abs(dx) < 1e-9 ? 0 : 1 / dx, iy = Math.abs(dy) < 1e-9 ? 0 : 1 / dy, iz = Math.abs(dz) < 1e-9 ? 0 : 1 / dz;
    if (Math.abs(ox) >= this.w2 || Math.abs(oz) >= this.d2) this.testa(this.solidos, ox, oy, oz, ix, iy, iz);
    else {
      // Anda de casa em casa na planta. Para quando a próxima casa já fica além do que foi achado
      let i = this.casaX(ox), j = this.casaZ(oz);
      const si = ix > 0 ? 1 : -1, sj = iz > 0 ? 1 : -1, passoX = ix ? Math.abs(ix) * CASA : Infinity, passoZ = iz ? Math.abs(iz) * CASA : Infinity;
      let tx = ix ? ((i + (ix > 0 ? 1 : 0)) * CASA - this.w2 - ox) * ix : Infinity, tz = iz ? ((j + (iz > 0 ? 1 : 0)) * CASA - this.d2 - oz) * iz : Infinity;
      for (;;) {
        this.testa(this.casas[j * this.nx + i], ox, oy, oz, ix, iy, iz);
        const t = tx < tz ? tx : tz;
        if (t > this.melhor) break;
        if (tx < tz) { i += si; tx += passoX; if (i < 0 || i >= this.nx) break; } else { j += sj; tz += passoZ; if (j < 0 || j >= this.nz) break; }
      }
    }
    if (dy < 0 && -oy / dy < this.melhor) { this.eixo = 3; return -oy / dy; }
    return this.melhor;
  }
  testa(lista, ox, oy, oz, ix, iy, iz) {
    const vez = this.vez;
    for (let n = 0; n < lista.length; n++) {
      const s = lista[n]; if (s.vez === vez) continue; s.vez = vez; if (s.vaza) continue;
      const A = s.min, B = s.max; let t0 = 0, t1 = this.melhor, ax = -1, a, b;
      if (ix) { a = (A.x - ox) * ix; b = (B.x - ox) * ix; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; ax = 0; } if (b < t1) t1 = b; if (t0 > t1) continue; } else if (ox < A.x || ox > B.x) continue;
      if (iy) { a = (A.y - oy) * iy; b = (B.y - oy) * iy; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; ax = 1; } if (b < t1) t1 = b; if (t0 > t1) continue; } else if (oy < A.y || oy > B.y) continue;
      if (iz) { a = (A.z - oz) * iz; b = (B.z - oz) * iz; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; ax = 2; } if (b < t1) t1 = b; if (t0 > t1) continue; } else if (oz < A.z || oz > B.z) continue;
      // Duas caixas com a face no mesmo plano: vale a que foi posta antes, em qualquer ordem de visita
      if (ax >= 0 && (t0 < this.melhor || (t0 === this.melhor && this.qual && s.ord < this.qual.ord))) { this.melhor = t0; this.eixo = ax; this.qual = s; }
    }
  }
  /** Como `alcance`, com a face atingida: { dist, normal: [eixo, sentido] ou null, feito } */
  ray(o, d, max = 200) {
    const dist = this.alcance(o, d, max), e = this.eixo;
    if (e === 3) return { dist, normal: [1, 1], feito: 'chao' };
    return { dist, normal: e < 0 ? null : [e, -Math.sign(d.getComponent(e))], feito: this.qual?.feito };
  }
  /** Dá para ver de `a` até `b`? */
  clear(a, b) {
    const l = D.subVectors(b, a).length();
    return this.alcance(a, D.divideScalar(l || 1), l) >= l - 0.01;
  }
}
const D = new THREE.Vector3();
