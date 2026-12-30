import * as THREE from 'three';
import { PROFUNDIDADE, SO_SOMBRA, SO_SOMBRA_DUPLA } from '../../shared/shell.js';
import { fazSombra, geometria, solta } from './pecas.js';

// O que se vê do cenário. O mapa é dividido em casas de 6 m. Cada material continua sendo uma malha só, com os triângulos
// guardados casa por casa, e um único pedido desenha as casas que estão à vista. Uma casa fica de fora quando:
//   · está fora do quadro da câmera;
//   · está atrás de prédio. Em cada um dos 512 rumos em volta do olho fica anotado até que altura os prédios da frente
//     tapam a vista, e a que distância eles estão. É conta exata, na hora: nada pisca ao virar a câmera.
// Para as sombras vale outra pergunta: não basta a casa estar escondida, o volume da sombra dela também tem de estar.
const CASA = 6, RUMOS = 512, PASSO = (Math.PI * 2) / RUMOS, CAMADAS = 4, SENO = new Float64Array(RUMOS), COSS = new Float64Array(RUMOS);
for (let i = 0; i < RUMOS; i++) { SENO[i] = Math.sin(i * PASSO); COSS[i] = Math.cos(i * PASSO); }
const DUAS = Math.PI * 2, volta = (a) => a - DUAS * Math.round(a / DUAS), M = new THREE.Matrix4(), F = new THREE.Frustum(), E = new THREE.Vector3(), G6 = new Float64Array(6);
const morton = (x, y) => { let r = 0; for (let b = 0; b < 8; b++) r |= (((x >> b) & 1) << (2 * b)) | (((y >> b) & 1) << (2 * b + 1)); return r; };

export class Vista {
  /** `muros`: caixas maciças que tapam a vista, [x0, z0, x1, z1, topo]. `sol`: direção de onde vem a luz */
  constructor(muros, sol, renderer) {
    this.muros = Float64Array.from(muros.flat()); this.sol = sol; this.gl = renderer.getContext(); this.varios = renderer.extensions.get('WEBGL_multi_draw');
    this.T = new Float64Array(RUMOS * CAMADAS); this.H = new Float64Array(RUMOS * CAMADAS); this.n = new Uint8Array(RUMOS); this.olho = new THREE.Vector3(1e9, 0, 0); this.ate = 30; this.malhas = [];
  }

  // ── Montagem ──
  /** Transforma as peças (ver pecas.js) em malhas recortadas por casa */
  *monta(P, material) {
    const listas = Object.entries(P.m), casas = new Map(), G = 1.5 * CASA;
    for (const [, L] of listas) { // em que casa cai cada triângulo. O que é grande demais para uma casa (chão, parede inteira) fica fora do recorte: é pouco e quase sempre aparece
      const n = L.p.length / 9, C = (L.casa = new Int32Array(n)), p = L.p; for (let t = 0; t < n; t++) {
        const o = t * 9, x0 = Math.min(p[o], p[o + 3], p[o + 6]), x1 = Math.max(p[o], p[o + 3], p[o + 6]), z0 = Math.min(p[o + 2], p[o + 5], p[o + 8]), z1 = Math.max(p[o + 2], p[o + 5], p[o + 8]); if (x1 - x0 > G || z1 - z0 > G) { C[t] = 0; continue; }
        const k = 1 + morton(Math.floor((x0 + x1) / 2 / CASA) + 128, Math.floor((z0 + z1) / 2 / CASA) + 128), y1 = Math.max(p[o + 1], p[o + 4], p[o + 7]), y0 = Math.min(p[o + 1], p[o + 4], p[o + 7]); C[t] = k;
        const c = casas.get(k); if (!c) casas.set(k, [x0, y0, z0, x1, y1, z1]); else { c[0] = Math.min(c[0], x0); c[1] = Math.min(c[1], y0); c[2] = Math.min(c[2], z0); c[3] = Math.max(c[3], x1); c[4] = Math.max(c[4], y1); c[5] = Math.max(c[5], z1); }
      }
      yield;
    }
    // Casa 0 é a dos grandes. As outras vão em ordem de vizinhança: as que se veem juntas ficam juntas na lista
    const ordem = [0, ...[...casas.keys()].sort((a, b) => a - b)], num = new Map(ordem.map((k, i) => [k, i])), n = (this.casas = ordem.length); this.cx = new Float64Array(n * 6); ordem.forEach((k, i) => i && this.cx.set(casas.get(k), i * 6));
    this.ve = new Uint8Array(n); this.pe = new Uint8Array(n); this.tapa = new Uint8Array(n); this.tapaS = new Uint8Array(n); this.so = new Uint8Array(n); this.ini = new Int32Array(n + 1); this.qtd = new Int32Array(n + 1);
    const out = [], prof = [], dupla = []; for (const [nome, L] of listas) {
      const m = nome.split('|')[0], mat = material(m), T = Float64Array.from(L.casa, (c, t) => num.get(c) * 1048576 + t).sort().map((v) => v % 1048576), perto = nome.endsWith('~'), som = fazSombra(nome);
      const o = this.malha(yield* geometria(L, T, m === 'luz'), mat, [this.trechos(T, (t) => num.get(L.casa[t]))], perto ? 'pe' : 've'); o.receiveShadow = m !== 'luz'; o.name = m; if (perto) o.userData.perto = true; out.push(o);
      const antes = mat.isMeshStandardMaterial && !mat.transparent && mat.side === THREE.FrontSide && !perto && m !== 'vidro' && m !== 'letra'; // só a profundidade, antes de tudo: parede atrás de parede não chega a ser pintada
      if (mat.side === THREE.DoubleSide) { if (som) dupla.push([L, 2]); if (antes) prof.push([L, 0]); } else if (som || antes) prof.push([L, som && antes ? 1 : som ? 2 : 0]);
      yield;
    }
    // Profundidade e sombra só precisam do lugar dos cantos: todos os materiais numa malha só. 0 = só profundidade, 1 = as duas, 2 = só sombra
    const A = yield* this.pontos(prof, num), p = this.malha(A.g, PROFUNDIDADE, [A.t[0], A.t[1]], 've'), s = this.malha(A.g, SO_SOMBRA, [A.t[1], A.t[2]], 'so'); p.renderOrder = -10; s.castShadow = true; out.push(p, s);
    if (dupla.length) { const B = yield* this.pontos(dupla, num), d = this.malha(B.g, SO_SOMBRA_DUPLA, [B.t[2]], 'so'); d.castShadow = true; out.push(d); }
    for (const [, L] of listas) L.casa = null; return (this.malhas = out);
  }
  trechos(T, casa) { const ini = new Uint32Array(this.casas), qtd = new Uint32Array(this.casas); T.forEach((t, i) => { const c = casa(t); if (!qtd[c]++) ini[c] = i; }); return { ini: ini.map((v) => v * 3), qtd: qtd.map((v) => v * 3) }; }
  *pontos(lista, num) {
    // Cada triângulo vira um número só: serventia, casa, lista e posição nela, do que mais pesa na ordem para o que menos pesa
    let soma = 0, i = 0; for (const [L] of lista) soma += L.casa.length; const T = new Float64Array(soma), B = 1048576, Q = B * 64, D = Q * 65536; lista.forEach(([L, q], l) => { for (let t = 0; t < L.casa.length; t++) T[i++] = q * D + num.get(L.casa[t]) * Q + l * B + t; }); T.sort();
    const N = T.length * 3, P = new Float32Array(N * 3), K = new Uint32Array(P.buffer), idx = new Uint32Array(N), tab = new Int32Array(1 << Math.ceil(Math.log2(N * 1.6 + 2))).fill(-1), masc = tab.length - 1; let n = 0, k = 0, vez = 0;
    for (const x of T) { if (!(++vez & 4095)) yield; for (let t = x % B, p = lista[Math.floor(x / B) % 64][0].p, v = t * 9; v < t * 9 + 9; v += 3) {
      const o = n * 3; for (let q = 0; q < 3; q++) P[o + q] = p[v + q] || 0; let h = Math.imul(K[o] ^ 2166136261, 16777619); h = Math.imul(h ^ K[o + 1], 16777619); h = Math.imul(h ^ K[o + 2], 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h = (h ^ (h >>> 13)) & masc;
      for (;;) { const j = tab[h]; if (j < 0) { tab[h] = n; idx[k++] = n++; break; } if (K[j * 3] === K[o] && K[j * 3 + 1] === K[o + 1] && K[j * 3 + 2] === K[o + 2]) { idx[k++] = j; break; } h = (h + 1) & masc; }
    } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', solta(new THREE.BufferAttribute(P.slice(0, n * 3), 3))); g.setIndex(solta(new THREE.BufferAttribute(n > 65535 ? idx : Uint16Array.from(idx), 1))); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    const t = [0, 1, 2].map(() => ({ ini: new Uint32Array(this.casas), qtd: new Uint32Array(this.casas) })); T.forEach((x, i) => { const q = Math.floor(x / D), c = Math.floor((x % D) / Q); if (!t[q].qtd[c]) t[q].ini[c] = i * 3; t[q].qtd[c] += 3; }); return { g, t };
  }
  malha(g, mat, trechos, quais) {
    const o = new THREE.Mesh(g, mat), V = this, max = trechos.length * this.casas + 1, ini = new Int32Array(max), qtd = new Int32Array(max), byte = g.index.count && g.attributes.position.count > 65535 ? 4 : 2; o.matrixAutoUpdate = false; let n = 0;
    // Junta casas vizinhas num trecho só. O three desenha o primeiro; os outros vão todos num pedido, com tudo já ligado
    const escolhe = (S) => { n = 0; let fim = -1; for (const { ini: I, qtd: Q } of trechos) for (let c = 0; c < S.length; c++) { if (!Q[c] || !S[c]) continue; if (I[c] === fim) qtd[n - 1] += Q[c]; else { ini[n] = I[c] * byte; qtd[n++] = Q[c]; } fim = I[c] + Q[c]; } return n > 0; };
    const primeiro = () => g.setDrawRange(ini[0] / byte, qtd[0]);
    const resto = () => { g.setDrawRange(0, Infinity); if (n < 2) return; const gl = V.gl, tipo = byte === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; if (V.varios) V.varios.multiDrawElementsWEBGL(gl.TRIANGLES, qtd, 1, tipo, ini, 1, n - 1); else for (let i = 1; i < n; i++) gl.drawElements(gl.TRIANGLES, qtd[i], tipo, ini[i]); };
    // O three pergunta se a malha está no quadro logo antes de pôr na fila: é a hora de escolher as casas. Sem nenhuma, ela nem é pedida
    if (quais === 'so') { o.intersectsFrustum = (f) => mat.visible && (V.sombra(f), escolhe(V.so)); o.onBeforeShadow = primeiro; o.onAfterShadow = resto; } else { o.intersectsFrustum = () => escolhe(V[quais]); o.onBeforeRender = primeiro; o.onAfterRender = resto; }
    return o;
  }

  // ── A cada quadro ──
  /** O que os prédios tapam, visto de `p`. Não depende de para onde se olha: parado, não refaz nada */
  olha(p) {
    if (this.olho.equals(p)) return; this.olho.copy(p); const { muros: W, cx, tapa, tapaS, sol } = this; this.n.fill(0); for (let i = 0; i < W.length; i += 5) this.levanta(W[i], W[i + 1], W[i + 2], W[i + 3], W[i + 4]);
    for (let c = 1; c < this.casas; c++) { const o = c * 6; tapa[c] = this.tapado(cx[o], cx[o + 2], cx[o + 3], cx[o + 5], cx[o + 4]) ? 1 : 0; tapaS[c] = tapa[c] && this.sombraTapada(cx[o], cx[o + 2], cx[o + 3], cx[o + 5], cx[o + 4]) ? 1 : 0; }
  }
  levanta(x0, z0, x1, z1, topo) {
    const { x: ex, y: ey, z: ez } = this.olho, { T, H, n } = this, alto = topo - ey; if (alto <= 0 || (ex > x0 - 0.1 && ex < x1 + 0.1 && ez > z0 - 0.1 && ez < z1 + 0.1)) return;
    const meio = Math.atan2((x0 + x1) / 2 - ex, (z0 + z1) / 2 - ez), a = volta(Math.atan2(x0 - ex, z0 - ez) - meio), b = volta(Math.atan2(x1 - ex, z0 - ez) - meio), c = volta(Math.atan2(x0 - ex, z1 - ez) - meio), d = volta(Math.atan2(x1 - ex, z1 - ez) - meio), i1 = Math.floor((meio + Math.max(a, b, c, d)) / PASSO); let ant = -1;
    for (let i = Math.ceil((meio + Math.min(a, b, c, d)) / PASSO); i <= i1; i++) { // cada rumo só conta se os dois lados dele batem na parede
      const q = ((i % RUMOS) + RUMOS) % RUMOS, s = SENO[q], k = COSS[q]; let t0 = 0, t1 = 1e9; if (Math.abs(s) < 1e-9) { if (ex < x0 || ex > x1) t1 = -1; } else { const u = (x0 - ex) / s, v = (x1 - ex) / s; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } if (Math.abs(k) < 1e-9) { if (ez < z0 || ez > z1) t1 = -1; } else { const u = (z0 - ez) / k, v = (z1 - ez) / k; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
      const t = t1 > t0 && t0 > 0 ? t0 : -1; if (t > 0 && ant > 0) { const r = (q + RUMOS - 1) % RUMOS, longe = Math.max(t, ant), h = alto / longe; let j = r * CAMADAS; const f = j + n[r]; while (j < f && !(T[j] <= longe && H[j] >= h) && !(longe <= T[j] && h >= H[j])) j++; if (j === f) { if (n[r] < CAMADAS) { T[j] = longe; H[j] = h; n[r]++; } } else if (longe <= T[j]) { T[j] = longe; H[j] = h; } }
      ant = t;
    }
  }
  /** A caixa (até a altura `y1`) está inteira atrás de prédio? Vale para casa, gente e o que mais andar */
  tapado(x0, z0, x1, z1, y1) {
    const { x: ex, y: ey, z: ez } = this.olho, { T, H, n } = this, dx = Math.max(x0 - ex, 0, ex - x1), dz = Math.max(z0 - ez, 0, ez - z1), perto = Math.sqrt(dx * dx + dz * dz); if (perto < 1) return false;
    const meio = Math.atan2((x0 + x1) / 2 - ex, (z0 + z1) / 2 - ez), a = volta(Math.atan2(x0 - ex, z0 - ez) - meio), b = volta(Math.atan2(x1 - ex, z0 - ez) - meio), c = volta(Math.atan2(x0 - ex, z1 - ez) - meio), d = volta(Math.atan2(x1 - ex, z1 - ez) - meio), alto = y1 - ey, lx = Math.max(ex - x0, x1 - ex), lz = Math.max(ez - z0, z1 - ez), sobe = alto / (alto > 0 ? perto : Math.sqrt(lx * lx + lz * lz)) + 0.002, i1 = Math.floor((meio + Math.max(a, b, c, d)) / PASSO);
    for (let i = Math.floor((meio + Math.min(a, b, c, d)) / PASSO); i <= i1; i++) { const r = ((i % RUMOS) + RUMOS) % RUMOS; let j = r * CAMADAS; const f = j + n[r]; while (j < f && !(T[j] <= perto && H[j] >= sobe)) j++; if (j === f) return false; }
    return true;
  }
  /** E o volume da sombra que ela faz até o chão? Se der para ver qualquer pedaço dele, a sombra tem de ser desenhada. A folga de 0,7 m é a da borda macia (ver sol.js) */
  sombraTapada(x0, z0, x1, z1, y1) { const s = this.sol, k = y1 / Math.max(0.05, s.y), sx = -s.x * k, sz = -s.z * k; return this.tapado(Math.min(x0, x0 + sx) - 0.7, Math.min(z0, z0 + sz) - 0.7, Math.max(x1, x1 + sx) + 0.7, Math.max(z1, z1 + sz) + 0.7, y1); }
  /** Antes de desenhar com `cam`: marca as casas à vista. Ligado em scene.onBeforeRender (ver map.js), então vale também para as fotos do reflexo */
  quadro(cam) {
    this.olha(E.setFromMatrixPosition(cam.matrixWorld)); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth); const { cx, ve, pe, tapa, olho: e } = this, lim = this.ate > 0 ? this.ate * this.ate : -1; ve[0] = 1; pe[0] = lim > 0 ? 1 : 0;
    for (let c = 1; c < this.casas; c++) { const v = !tapa[c] && noQuadro(F, cx, c * 6); ve[c] = v ? 1 : 0; if (!v) { pe[c] = 0; continue; } const o = c * 6, x = Math.max(cx[o] - e.x, 0, e.x - cx[o + 3]), z = Math.max(cx[o + 2] - e.z, 0, e.z - cx[o + 5]); pe[c] = x * x + z * z < lim ? 1 : 0; }
  }
  /** Quem anda: 0 não aparece nem a sombra, 1 só a sombra pode aparecer, 2 fora do quadro (mas o reflexo e a sombra alcançam), 3 à vista. `r`: meia largura; `h`: altura. Vale para a última câmera passada em `quadro` */
  gente(p, r, h, sombra = true) {
    const x0 = p.x - r, x1 = p.x + r, z0 = p.z - r, z1 = p.z + r, y1 = p.y + h; if (this.tapado(x0, z0, x1, z1, y1)) return sombra && !this.sombraTapada(x0, z0, x1, z1, y1) ? 1 : 0;
    G6[0] = x0; G6[1] = p.y - 0.2; G6[2] = z0; G6[3] = x1; G6[4] = y1; G6[5] = z1; return noQuadro(F, G6, 0) ? 3 : 2;
  }
  /** Casas que entram num dos mapas de sombra: o de longe pega o mapa inteiro, o de perto só a volta do jogador */
  sombra(F) {
    const { cx, so, tapaS } = this; so[0] = 1; for (let c = 1; c < this.casas; c++) so[c] = !tapaS[c] && noQuadro(F, cx, c * 6) ? 1 : 0;
  }
  /** Quantas casas há e quantas estão à vista agora */
  get conta() { let v = 0, t = 0; for (let c = 1; c < this.casas; c++) { v += this.ve[c]; t += this.tapa[c]; } return { casas: this.casas - 1, vistas: v, tapadas: t }; }
}
function noQuadro(F, C, o) {
  for (let i = 0; i < 6; i++) { const p = F.planes[i], n = p.normal; if (n.x * C[n.x > 0 ? o + 3 : o] + n.y * C[n.y > 0 ? o + 4 : o + 1] + n.z * C[n.z > 0 ? o + 5 : o + 2] + p.constant < 0) return false; }
  return true;
}
