import * as THREE from 'three';
import { Pecas } from './pecas.js';
import { Fachada } from './fachadas.js';
import { fundo } from './fundo.js';
import { ALTO, LAJE, PORTA } from './fisica/planta.js';

// Monta o que se vê de cada mapa. A colisão continua em map.js: aqui nada muda onde se anda nem onde a bala para.
const C = 2, HDR = (r, g, b) => new THREE.Color(r, g, b), escolhe = (R, a) => a[Math.floor(R() * a.length)];
const PALETA = {
  porto: ['#d3c6ab', '#b39c80', '#b9c0bb', '#cdbf9f', '#8a9ea2', '#ab8068', '#c6b894'],
  vila: ['#ece2cd', '#d8b06a', '#e6dccb', '#7fa0ac', '#e8d9bf', '#c48a6c', '#e2d3b4', '#93a883', '#d9a58a'],
  estacao: ['#ffffff', '#e2d4cc', '#fff0e4', '#cfc6c4'],
  quarentena: ['#d8c8c0', '#b9b4ae', '#cdb8a8', '#a9adb0'],
};
const VIVO = ['#3f6f7a', '#7d3f30', '#47663f', '#a9782f', '#2f4a63'], CONT = ['#8f3626', '#235a63', '#a3762a', '#2c4570', '#566b36', '#8b8f8d', '#6d2c33'], MARCA = ['MARUJO', 'ATLÂNTICA', 'SUL CARGO', 'ONDA LOG'];

class Cenario {
  constructor(map) { this.map = map; this.R = map.random; this.id = map.id; this.p = new Pecas(); this.cor = new Array(map.cols * map.rows).fill(null); this.H = new Float32Array(map.cols * map.rows); }
  livre(i, j) { const { cols, rows, plan } = this.map; return i >= 0 && j >= 0 && i < cols && j < rows && plan[j][i] !== '#'; }
  marca(r, h, c) { const { cols, w2, d2 } = this.map, k = new THREE.Color(c), v = [k.r, k.g, k.b]; for (let j = Math.round((r.z0 + d2) / C); j < Math.round((r.z1 + d2) / C); j++) for (let i = Math.round((r.x0 + w2) / C); i < Math.round((r.x1 + w2) / C); i++) { this.H[j * cols + i] = h; this.cor[j * cols + i] = v; } }

  // ── Prédios ──
  predio(r, k) {
    const { map, p, R, id } = this, { w2, d2 } = map, edge = r.x0 <= -w2 || r.x1 >= w2 || r.z0 <= -d2 || r.z1 >= d2, H = 5.2 + (edge ? 1.4 : (k % 3) * 0.6) + (id === 'vila' ? (k % 2) * 0.7 : 0), P = PALETA[id], c0 = P[(k * 3 + 1) % P.length];
    this.marca(r, H, this.mat() === 'tijolo' ? '#7d4a3a' : c0); p.em(H, k * 7.3, id === 'vila' ? 0.6 : 0.85);
    p.caixa('miolo', r.x0 + 0.17, 0, r.z0 + 0.17, r.x1 - 0.17, H - 0.03, r.z1 - 0.17, '#000000');
    for (const [fx, fz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const base = fx ? (fx > 0 ? r.x1 : r.x0) : fz > 0 ? r.z1 : r.z0, ini = fx ? r.z0 : r.x0, n = Math.round((fx ? r.z1 - r.z0 : r.x1 - r.x0) / C); if (Math.abs(base) >= (fx ? w2 : d2) - 0.01) { new Fachada(p, R, fx, fz, base, ini, n * C).parede(this.mat(k), c0, H); continue; } // só a maquete do lobby vê por fora
      const fora = (q) => { const i = Math.floor(((fx ? base + fx : ini + q * C + 1) + w2) / C), j = Math.floor(((fx ? ini + q * C + 1 : base + fz) + d2) / C); return !this.livre(i, j) ? 0 : map.horda && /[jz\d]/.test(map.plan[j][i]) ? 2 : 1; }; // 2: vão de janela, porta ou toca, onde só cabe parede lisa
      for (let a = 0; a < n;) {
        const l = fora(a); let b = a + 1; while (b < n && fora(b) === l) b++;
        if (l !== 1) { new Fachada(p, R, fx, fz, base, ini + a * C, (b - a) * C).parede(this.mat(k), c0, H); a = b; continue; }
        // Muro comprido vira uma fila de prédios vizinhos, cada um com a sua cor
        const L = (b - a) * C, alvo = id === 'vila' ? 7 : map.horda ? 1e9 : 13, m = Math.max(1, Math.round(L / alvo)); let s = 0;
        for (let q = 0; q < m; q++) { const e = q === m - 1 ? L : ((q + 1) * L) / m + (R() - 0.5) * alvo * 0.3, c = m > 1 ? P[(k * 3 + q * 2 + fx + fz + 5) % P.length] : c0; p.em(H, k * 7.3 + q * 3.1 + fx * 2 + fz, (id === 'vila' ? 0.35 : 0.6) + R() * 0.5); const F = new Fachada(p, R, fx, fz, base, ini + a * C + s, e - s); F.noite = !!map.theme.night; this[id](F, H, k + q * 5 + fx + 2 * fz + 3, c); s = e; }
        a = b;
      }
    }
    p.em(H + 1, k, 0.5); if (id === 'vila') this.telhado(r, H, k); else this.laje(r, H, k, edge);
  }
  mat(k) { return this.id === 'estacao' || this.id === 'quarentena' ? 'tijolo' : 'reboco'; }
  rodape(F, m, c, h, t) { const g = F.vaos.filter((v) => v[2] < h).sort((a, b) => a[0] - b[0]); let s = -t; for (const v of [...g, [F.len + t, 0]]) { if (v[0] - s > 0.05) F.cx(m, s, v[0] - (v[0] > F.len ? 0 : 0.0), 0, h, -0.02, t, c, { ch: 0.012 }); s = v[1]; } }
  extras(F, a, w, H) { // o que gruda num pedaço de parede cega
    const R = F.R, v = R(), id = this.id;
    if (v < 0.26 && w > 1.6) F.cola(R() < 0.5 ? 'picho1' : 'picho2', a, 0.75, Math.min(w, 2.1), Math.min(w, 2.1) * 0.37); else if (v < 0.52) { const n = 1 + Math.floor(R() * Math.min(3, w / 0.62)); for (let i = 0; i < n; i++) F.cola('cartaz' + (1 + Math.floor(R() * 4)), a + (i - (n - 1) / 2) * 0.6, 1.02 + (R() - 0.5) * 0.08, 0.55, 0.8, 0.008 + i * 0.002); } else if (v < 0.8) F.quadro(a, 1.15); else if (id === 'porto') F.cola('carga', a, 1.6, 0.8, 0.35);
    if (R() < 0.55 && w > 1.2) F.ar(a + (R() - 0.5) * 0.3, Math.min(H - 1.9, 3.05));
  }
  porto(F, H, k, c) {
    const R = F.R, L = F.len, metal = k % 3 === 1; let s = 0.55, porta = false;
    while (s < L - 1.3) {
      const v = R(), t = L - s;
      if (v < 0.24 && t > 4.6) { F.portao(s + 1.95, 1.5, 3.05, escolhe(R, ['#4d6a72', '#7c8583', '#8a4a35', '#9a8a5c']), Math.floor(R() * 8)); s += 4.1 + R(); } else if ((v < 0.4 || !porta) && t > 2.2) { F.portaAco(s + 0.85, 2.12, escolhe(R, ['#4d6a72', '#7d3f30', '#6f7a78']), R() < 0.6 ? escolhe(R, ['DOCAS 1 A 8', 'ALMOXARIFADO', 'OFICINA']) : null); porta = true; s += 2 + R() * 0.8; } else if (v < 0.66 && t > 2.6) { F.janelaPorto(s + 1.15, 0.06); if (R() < 0.4) F.ar(s + 1.15, 2.95); s += 2.6 + R() * 0.6; } else if (v < 0.84 && t > 3) { F.basculante(s + 1.4, 1.05, H > 5.6 ? 3.7 : 3.4, H > 5.6 ? 4.5 : 4.1, 0.05); this.extras(F, s + 1.4, 2.4, 3.2); s += 3.1; } else { const w = Math.min(t - 0.4, 1.5 + R() * 1.4); this.extras(F, s + w / 2, w, H); s += w; if (R() < 0.45 && s < L - 0.5) { F.desce(s, H - 0.1); s += 0.35; } }
    }
    if (metal) { F.parede('chapa', c, H, 1.05); F.parede('concreto', '#e8e2d6', 1.05, 0); } else F.parede('reboco', c, H);
    for (const e of [0, L]) F.cx('concreto', e - (e ? 0.3 : 0.05), e + (e ? 0.05 : 0.3), 0, H, -0.02, 0.07, '#e4ddcf', { ch: 0.02 });
    if (!metal) this.rodape(F, 'reboco', escolhe(R, ['#5f6f72', '#6d5c4c', '#74706a']), 0.62, 0.018); F.cx('concreto', 0, L, H - 0.62, H - 0.5, 0, 0.06, '#e4ddcf', { ch: 0.015 });
    if (R() < 0.7) { const y = H - 0.85; F.cano([[0.3, y, 0.08], [L - 0.4, y, 0.08]], 0.03, '#868b88'); F.cano([[0.3, y - 0.12, 0.07], [L - 0.4, y - 0.12, 0.07]], 0.016, '#59605f'); for (let a = 0.6; a < L; a += 1.9) F.cx('metal', a - 0.03, a + 0.03, y - 0.16, y + 0.05, 0, 0.05, '#4b4f4e'); }
  }
  vila(F, H, k, c) {
    const R = F.R, L = F.len, n = Math.max(1, Math.floor(L / 2.55)), w = L / n, cv = escolhe(R, ['#3f6f7a', '#7d3f30', '#47663f', '#a9782f', '#e4dcc8']), cp = escolhe(R, ['#5a3a26', '#3d5c66', '#6b2f26', '#3f5a3c']), topo = Math.min(4.75, H - 0.85), porta = Math.floor(R() * n), sac = H > 5.75 ? Math.floor(R() * n) : -1; let loja = -1;
    if (n >= 3 && R() < 0.42) { loja = Math.floor(R() * (n - 1)); if (loja === porta || loja + 1 === porta) loja = porta > 1 ? 0 : Math.min(n - 2, porta + 1); if (loja === porta || loja + 1 === porta) loja = -1; }
    if (L > 1.7) for (let i = 0; i < n; i++) {
      const a = (i + 0.5) * w; if (i === loja) F.loja(a + w / 2, cp, escolhe(R, ['PADARIA DO LARGO', 'EMPÓRIO SÃO BENTO', 'BAR DA LADEIRA', 'LIVRARIA']), k); else if (i !== loja + 1 || loja < 0) { if (i === porta) F.portaVila(a, cp); else F.janelaVila(a, 1.12, 2.5, '#efe8d8', cv, R() < 0.35 ? 0.55 : 0); }
      if (w >= 2.0) { if (i === sac && (loja < 0 || (i !== loja && i !== loja + 1))) F.sacada(a, '#efe8d8', cv, R() < 0.5 ? 0.6 : 0); else if (!(loja >= 0 && (i === loja || i === loja + 1)) || topo > 4.7) F.janelaVila(a, 3.62, topo, '#efe8d8', cv, R() < 0.4 ? 0.6 : 0); }
      if (R() < 0.34) F.lanterna(a + w * 0.48, 2.95);
    }
    F.parede('reboco', c, H); this.rodape(F, 'reboco', escolhe(R, ['#4c7189', '#96503a', '#58685c', '#b3854a', '#7d7263']), 0.72, 0.022); if (loja < 0 && sac < 0 && L > 3) F.cx('cantaria', 0, L, 3.02, 3.13, -0.02, 0.055, '#efe6d2', { ch: 0.02 });
    for (const e of [0, L]) F.cx('cantaria', e - (e ? 0.24 : 0.045), e + (e ? 0.045 : 0.24), 0, H - 0.3, -0.02, 0.045, '#efe6d2', { ch: 0.016 });
    for (const [y0, y1, t] of [[H - 0.42, H - 0.3, 0.07], [H - 0.3, H - 0.15, 0.13], [H - 0.15, H - 0.02, 0.21]]) F.cx('cantaria', -t, L + t, y0, y1, -0.02, t, '#efe6d2', { ch: 0.02 });
    if (R() < 0.5) F.desce(L - 0.42, H - 0.42, '#8a8171'); if (R() < 0.6) F.cano([[0, 3.2, 0.03], [L * 0.5, 3.17, 0.04], [L, 3.2, 0.03]], 0.011, '#23211f', 'metal', 5);
  }
  estacao(F, H, k, c) {
    const R = F.R, L = F.len, n = Math.max(1, Math.round(L / 3.5)), w = L / n;
    for (let i = 0; i < n; i++) { const a = (i + 0.5) * w, v = R(); if (w < 2.6) { if (v < 0.7) this.extras(F, a, w - 0.6, H); continue; } if (v < 0.46) F.janelao(a, R() < 0.45 ? 0.75 : 0.04); else if (v < 0.6) { F.portaDupla(a, escolhe(R, ['#33505a', '#5f3129', '#3f4b40'])); F.cola(escolhe(R, ['SAÍDA', 'OFICINA', 'ALMOXARIFADO']), a, 2.62, 1.05, 0.34); } else if (v < 0.7) { F.portao(a, Math.min(1.35, w / 2 - 0.35), 3, '#56676b', i); } else this.extras(F, a, w - 0.9, H); }
    F.parede('tijolo', c, H); this.rodape(F, 'concreto', '#cfc9bd', 0.46, 0.05);
    for (let i = 0; i <= n; i++) { const a = i * w; F.cx('tijolo', a - (i ? 0.2 : 0.08), a + (i < n ? 0.2 : 0.08), 0.46, H - 0.35, -0.02, 0.1, c, { ch: 0.008 }); F.cx('concreto', a - (i ? 0.24 : 0.12), a + (i < n ? 0.24 : 0.12), 0, 0.5, -0.02, 0.14, '#cfc9bd', { ch: 0.02 }); }
    for (const [y0, y1, t] of [[H - 0.5, H - 0.36, 0.06], [H - 0.36, H - 0.22, 0.11], [H - 0.22, H - 0.04, 0.17]]) F.cx('tijolo', -t, L + t, y0, y1, -0.02, t, c, { ch: 0.008 });
    F.cx('concreto', 0, L, 3.78, 3.9, 0, 0.05, '#cfc9bd', { ch: 0.015 }); if (R() < 0.6) F.desce(L - 0.45, H - 0.5, '#4f5654'); if (R() < 0.7) { F.cano([[0, 4.25, 0.12], [L, 4.25, 0.12]], 0.035, '#5a6462'); F.cano([[0, 4.12, 0.11], [L, 4.12, 0.11]], 0.018, '#383e3e'); }
  }
  // Armazém interditado: janela pregada com tábuas, porta lacrada e cano enferrujado. Trabalha de 2 em 2 metros para não cobrir arma nem máquina
  quarentena(F, H, k, c) {
    const R = F.R, n = Math.round(F.len / C), cheio = new Array(n).fill(false); for (const it of this.map.itens) { const d = (it.parede.x - F.P(0, 0, 0)[0]) * F.lado[0] + (it.parede.z - F.P(0, 0, 0)[2]) * F.lado[2], t = (it.parede.x - F.P(0, 0, 0)[0]) * F.n[0] + (it.parede.z - F.P(0, 0, 0)[2]) * F.n[2]; if (Math.abs(t) < 0.2 && d > 0 && d < F.len) for (const q of [-0.6, 0.6]) cheio[Math.min(n - 1, Math.max(0, Math.floor((d + q) / C)))] = true; }
    const pinta = (nome, a, y, w, h) => F.cola(nome, a, y, w, h);
    for (let i = 0; i < n; i++) {
      if (cheio[i]) continue; const a = (i + 0.5) * C, v = R(), par = i + 1 < n && !cheio[i + 1];
      if (v < 0.2 && par) { F.portao(a + 1, 1.35, 3, escolhe(R, ['#5a4a42', '#47524f', '#6b3f30']), Math.floor(R() * 8)); if (R() < 0.6) pinta('INTERDITADO', a + 1, 1.2, 2.1, 0.5); i++; } else if (v < 0.5) {
        const w = 0.72, y0 = 1.3, y1 = 2.75; F.vaos.push([a - w, a + w, y0, y1, 'vidro']); F.vidraca(a, w, y0, y1, 3, 3, '#33393a', { luz: 0, e: 0.045 }); F.cx('concreto', a - w - 0.12, a + w + 0.12, y0 - 0.12, y0, -0.12, 0.1, '#c9c2b6', { ch: 0.02 }); F.cx('concreto', a - w - 0.16, a + w + 0.16, y1, y1 + 0.2, -0.02, 0.05, '#c9c2b6', { ch: 0.02 });
        for (let q = 0; q < 4; q++) { const y = y0 + 0.17 + q * 0.36 + (R() - 0.5) * 0.08, t = (R() - 0.5) * 0.22, L = w + 0.12 + R() * 0.1, e = 0.085, A = (s, u, z) => F.P(a + s * L, y + s * t + u * e, z), z = 0.03 + (q % 2) * 0.022; this.p.quad('madeira', A(-1, -1, z), A(1, -1, z), A(1, 1, z), A(-1, 1, z), F.n, ['#8d755a', '#a08a6c', '#7a6852'][q % 3], 1); this.p.quad('madeira', A(-1, -1, z), A(1, -1, z), A(1, -1, z - 0.024), A(-1, -1, z - 0.024), [0, -1, 0], '#5c4c3a', 1); this.p.quad('madeira', A(-1, 1, z), A(1, 1, z), A(1, 1, z - 0.024), A(-1, 1, z - 0.024), [0, 1, 0], '#a08a6c', 1); }
      } else if (v < 0.62) { F.portaAco(a, 2.12, escolhe(R, ['#4d5a5c', '#6b3f30', '#5f5a50']), R() < 0.5 ? 'ALMOXARIFADO' : null); if (R() < 0.7) pinta('QUARENTENA', a, 1.25, 0.86, 0.43); } else if (v < 0.86) this.extras(F, a, 1.7, H); else if (R() < 0.5) pinta(R() < 0.5 ? 'QUARENTENA' : 'INTERDITADO', a, 1.35, 1.3, 0.62);
    }
    F.parede('tijolo', c, H); this.rodape(F, 'concreto', '#a8a298', 0.4, 0.045); const L = F.len;
    for (const e of [0, L]) F.cx('concreto', e - (e ? 0.26 : 0.05), e + (e ? 0.05 : 0.26), 0, H, -0.02, 0.06, '#aaa49a', { ch: 0.02 });
    F.cx('concreto', 0, L, H - 0.55, H - 0.4, 0, 0.07, '#aaa49a', { ch: 0.015 }); F.cx('concreto', 0, L, 3.62, 3.74, 0, 0.045, '#aaa49a', { ch: 0.012 });
    if (L > 3 && R() < 0.6) F.desce(L - 0.42, H - 0.45, '#5b4a40'); if (L > 3 && R() < 0.6) { F.cano([[0.2, 4.1, 0.11], [L - 0.2, 4.1, 0.11]], 0.034, '#6a5548'); F.cano([[0.2, 3.98, 0.1], [L - 0.2, 3.98, 0.1]], 0.016, '#2f3434'); }
  }
  // Vão por onde eles entram: parapeito, verga e batente; as tábuas são do palco, porque caem e voltam
  janela({ c, n }, k) {
    const { p } = this, B = (m, a0, a1, y0, y1, q0, q1, cor, o) => { const t = [Math.abs(n.z), Math.abs(n.x)], X = [c.x + t[0] * a0 + n.x * q0, c.x + t[0] * a1 + n.x * q1], Z = [c.z + t[1] * a0 + n.z * q0, c.z + t[1] * a1 + n.z * q1]; p.caixa(m, X[0], y0, Z[0], X[1], y1, Z[1], cor, o); }, tj = '#c4b2a6', cc = '#a39c92';
    p.em(5.3, k * 4.1, 0.95); B('tijolo', -1, 1, 0, 0.88, 0.6, 1, tj); B('concreto', -1, 1, 0.88, 0.96, 0.52, 1.07, cc, { ch: 0.018 }); B('tijolo', -1, 1, 2.52, 5.2, -1, 1, tj); B('concreto', -1.06, 1.06, 5.2, 5.4, -1.04, 1.06, cc, { ch: 0.02 }); B('concreto', -1, 1, 2.42, 2.54, 0.5, 1.07, cc, { ch: 0.018 });
    for (const s of [-1, 1]) B('concreto', s, s * 0.9, 0.96, 2.42, 0.52, 1.07, cc, { ch: 0.015 });
  }
  poste(r, k) { // coluna de concreto com proteção zebrada
    const { p } = this, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2; p.em(6, k * 3, 0.9); p.caixa('concreto', x - 0.3, 0, z - 0.3, x + 0.3, 5.9, z + 0.3, '#a7a197', { ch: 0.05 }); p.caixa('concreto', x - 0.42, 5.7, z - 0.42, x + 0.42, 6.05, z + 0.42, '#a7a197', { ch: 0.03 });
    for (let i = 0; i < 6; i++) p.caixa('metal', x - 0.325, 0.08 + i * 0.18, z - 0.325, x + 0.325, 0.255 + i * 0.18, z + 0.325, i % 2 ? '#26272a' : '#b98f24', { ch: 0.012 });
  }
  telhado(r, H, k) {
    const { p, R } = this, g = 0.42, X0 = r.x0 - g, X1 = r.x1 + g, Z0 = r.z0 - g, Z1 = r.z1 + g, w = X1 - X0, d = Z1 - Z0, h = Math.min(2.2, Math.min(w, d) * 0.29), ao = w >= d, L = ao ? w : d, S = (ao ? d : w) / 2, y = H, P = (u, v, yy) => (ao ? [X0 + u, yy, Z0 + v] : [X0 + v, yy, Z0 + u]), t = ['#d9cbb8', '#ecdcc8', '#e0cdb8'][k % 3], sl = Math.hypot(S, h), c = PALETA.vila[(k * 3 + 1) % 9];
    for (const s of [0, 1]) { const v0 = s ? 2 * S : 0, q = s ? 1 : -1, n = ao ? [0, S / sl, (q * h) / sl] : [(q * h) / sl, S / sl, 0]; p.quad('telha', P(0, v0, y), P(L, v0, y), P(L, S, y + h), P(0, S, y + h), n, t, ao ? 0 : 1); p.quad('madeira', P(0, v0, y - 0.03), P(L, v0, y - 0.03), P(L, S, y + h - 0.03), P(0, S, y + h - 0.03), n.map((e) => -e), '#8a6a50'); // boca das telhas no beiral
      for (let u = 0.12; u < L; u += 0.235) { const a = P(u, v0 + q * 0.035, y + 0.005), b = P(u, v0 - q * 0.36, y + 0.005 + (0.395 * h) / S), cf = 0.75 + R() * 0.4, cc = new THREE.Color('#94604a').multiplyScalar(cf); this.meiaTelha(a, b, 0.088, cc, ao); }
      for (let u = 0.35; u < L; u += 0.62) { const a = P(u - 0.035, v0 - q * 0.05, 0), b = P(u + 0.035, v0 - q * 0.6, 0); p.caixa('madeira', a[0], y - 0.13, a[2], b[0], y - 0.02, b[2], '#7a5a42'); } }
    for (const u of [g, L - g]) { const n = ao ? [u > g ? 1 : -1, 0, 0] : [0, 0, u > g ? 1 : -1], a = P(u, g, y - 0.02), b = P(u, 2 * S - g, y - 0.02), t2 = P(u, S, y + h - (g * h) / S), Lm = p.lista('reboco'), kc = new THREE.Color(c); p.tri(Lm, a, n, b, n, t2, n, [kc.r, kc.g, kc.b], [y + h, k, 0, 0.5]); }
    p.cano('tijoloLiso', [P(-0.02, S, y + h + 0.02), P(L + 0.02, S, y + h + 0.02)], 0.13, '#94604a', 8); for (let u = 0; u < L; u += 0.42) p.cano('tijoloLiso', [P(u, S, y + h + 0.02), P(u + 0.06, S, y + h + 0.02)], 0.145, '#83523e', 8);
    if (k % 3 === 0 && L > 5) { const q = P(L * 0.3, S * 0.6, 0); p.caixa('reboco', q[0] - 0.32, y, q[2] - 0.32, q[0] + 0.32, y + h + 0.75, q[2] + 0.32, '#d9cdb8', { ch: 0.02 }); p.caixa('cantaria', q[0] - 0.4, y + h + 0.75, q[2] - 0.4, q[0] + 0.4, y + h + 0.86, q[2] + 0.4, '#c9bda6', { ch: 0.02 }); }
  }
  meiaTelha(a, b, r, c, ao) { const { p } = this; p.fino++; p.perto++; const L = p.lista('tijoloLiso'); p.fino--; p.perto--; const k = [c.r, c.g, c.b], N = 4, A = []; for (let i = 0; i <= N; i++) { const t = (i / N) * Math.PI, u = Math.cos(t), v = Math.sin(t), q = ao ? [u * r, v * r * 0.9, 0] : [0, v * r * 0.9, u * r]; A.push([[a[0] + q[0], a[1] + q[1], a[2] + q[2]], [b[0] + q[0], b[1] + q[1], b[2] + q[2]], ao ? [u, v, 0] : [0, v, u]]); } const f = ao ? [0, 0, Math.sign(a[2] - b[2])] : [Math.sign(a[0] - b[0]), 0, 0], dk = k.map((e) => e * 0.12); for (let i = 0; i < N; i++) { const [x, y] = [A[i], A[i + 1]]; p.tri(L, x[0], x[2], y[0], y[2], y[1], y[2], k, p.aux); p.tri(L, x[0], x[2], y[1], y[2], x[1], x[2], k, p.aux); if (i) p.tri(L, A[0][0], f, x[0], f, y[0], f, dk, p.aux); } }
  laje(r, H, k, edge) {
    const { p, R } = this, t = 0.12, c = this.id === 'porto' ? '#dcd4c4' : '#bdb7ad'; p.caixa('concreto', r.x0 - t, H - 0.04, r.z0 - t, r.x1 + t, H + 0.2, r.z1 + t, c, { ch: 0.025 }); p.caixa('concreto', r.x0 - 0.02, H + 0.2, r.z0 - 0.02, r.x1 + 0.02, H + 0.34, r.z1 + 0.02, c, { ch: 0.02 });
    if (edge || r.x1 - r.x0 < 3.5 || r.z1 - r.z0 < 3.5) return; const x = r.x0 + 1.1, z = r.z1 - 1.1, y = H + 0.3;
    if (k % 2) { p.torno('concreto', x, y, z, [[0.62, 0], [0.62, 0.5], [0.72, 0.5], [0.76, 1.35], [0.6, 1.5], [0.12, 1.56], [0, 1.56]], this.id === 'porto' ? '#5f86a0' : '#8d9391', 22); } else { p.caixa('metal', x - 0.7, y, z - 0.5, x + 0.7, y + 0.95, z + 0.5, '#b9bdb9', { ch: 0.03 }); for (let i = 0; i < 7; i++) p.caixa('metal', x - 0.6, y + 0.14 + i * 0.1, z + 0.49, x + 0.6, y + 0.17 + i * 0.1, z + 0.52, '#6b706e'); }
    const X = r.x1 - 0.9, Z = r.z0 + 0.9; p.cano('metal', [[X, y, Z], [X, y + 2.6, Z]], 0.022, '#565b5a'); for (let i = 0; i < 5; i++) p.cano('metal', [[X - 0.42 + i * 0.05, y + 1.7 + i * 0.18, Z], [X + 0.42 - i * 0.05, y + 1.7 + i * 0.18, Z]], 0.008, '#8b908e', 5);
    p.cano('metal', [[r.x0 + 0.05, y, (r.z0 + r.z1) / 2], [r.x0 + 0.05, y + 0.9, (r.z0 + r.z1) / 2], [r.x0 + 0.05, y + 0.9, r.z1 - 0.1]], 0.02, '#8d918e');
  }

  // ── Blocos altos ──
  conteiner(x0, z0, x1, z1, k) {
    const { p, R } = this, H = 2.6, c = CONT[k % CONT.length], aoZ = z1 - z0 >= x1 - x0, L = aoZ ? z1 - z0 : x1 - x0, m = 0.03, V = (a, y, t) => (aoZ ? [t, y, z0 + a] : [x0 + a, y, t]); p.em(H, k * 5.7, 0.55 + R() * 0.5);
    p.caixa('metal', x0 + 0.09, 0.12, z0 + 0.09, x1 - 0.09, H - 0.1, z1 - 0.09, c); const B = (...a) => p.caixa('metal', ...a, c, { ch: 0.014 });
    for (const x of [x0 + m, x1 - m - 0.15]) for (const z of [z0 + m, z1 - m - 0.15]) { B(x, 0.1, z, x + 0.15, H - 0.1, z + 0.15); for (const y of [0, H - 0.13]) p.caixa('metal', x - 0.015, y, z - 0.015, x + 0.165, y + 0.13, z + 0.165, new THREE.Color(c).multiplyScalar(0.62), { ch: 0.02 }); }
    for (const y of [0.02, H - 0.13]) { for (const z of [z0 + m, z1 - m - 0.09]) B(x0 + 0.1, y, z, x1 - 0.1, y + 0.12, z + 0.09); for (const x of [x0 + m, x1 - m - 0.09]) B(x, y, z0 + 0.1, x + 0.09, y + 0.12, z1 - 0.1); }
    // Chapa dobrada de verdade nas laterais
    const onda = (V2, a0, a1, t, s, nn) => { const per = 0.27, N = Math.round((a1 - a0) / per), q = (a1 - a0) / N, y0 = 0.13, y1 = H - 0.12, pf = [[0, 0], [0.32, 0], [0.5, 1], [0.82, 1], [1, 0]], e = 0.034; for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const [u0, d0] = pf[j], [u1, d1] = pf[j + 1], A = a0 + (i + u0) * q, D = a0 + (i + u1) * q, T0 = t - s * d0 * e, T1 = t - s * d1 * e, k2 = (d1 - d0) * e, l = Math.hypot(k2, (u1 - u0) * q), nl = (k2 / l), n = nn(nl, ((u1 - u0) * q) / l); p.quad('metal', V2(A, y0, T0), V2(D, y0, T1), V2(D, y1, T1), V2(A, y1, T0), n, c); } };
    const [ta, tb] = aoZ ? [x0, x1] : [z0, z1]; for (const [t, s] of [[ta + 0.045, -1], [tb - 0.045, 1]]) onda(V, 0.15, L - 0.15, t, s, (a, b) => (aoZ ? [s * b, 0, a] : [a, 0, s * b]));
    const V3 = (a, y, t) => (aoZ ? [a, y, t] : [t, y, a]), W0 = aoZ ? x0 : z0, W1 = aoZ ? x1 : z1, E0 = aoZ ? z0 : x0, E1 = aoZ ? z1 : x1, ds = k % 2 ? 1 : -1; onda(V3, W0 + 0.15, W1 - 0.15, ds > 0 ? E0 + 0.045 : E1 - 0.045, -ds, (a, b) => (aoZ ? [a, 0, -ds * b] : [-ds * b, 0, a]));
    // Portas com varões de trava
    const F = new Fachada(p, R, aoZ ? 0 : ds, aoZ ? ds : 0, ds > 0 ? E1 : E0, W0, W1 - W0), W = W1 - W0; for (const [a0, a1] of [[0.17, W / 2 - 0.012], [W / 2 + 0.012, W - 0.17]]) { F.cx('metal', a0, a1, 0.14, H - 0.13, -0.09, -0.045, c, { ch: 0.01 }); for (let i = 0; i < 4; i++) F.cx('metal', a0 + 0.07, a1 - 0.07, 0.24 + i * 0.56, 0.7 + i * 0.56, -0.05, -0.034, c, { ch: 0.013 }); for (const u of [0.27, 0.73]) { const a = a0 + (a1 - a0) * u; F.cano([[a, 0.08, -0.012], [a, H - 0.07, -0.012]], 0.016, '#a9aca8'); for (const y of [0.16, 0.95, 1.7, H - 0.17]) F.cx('metal', a - 0.045, a + 0.045, y - 0.03, y + 0.03, -0.045, 0.006, '#7f8481', { ch: 0.006 }); F.cx('metal', a - 0.012, a + (u < 0.5 ? 0.26 : -0.26), 0.98, 1.02, -0.004, 0.012, '#a9aca8', { ch: 0.004 }); } for (const y of [0.35, 1.0, 1.65, 2.25]) F.cx('metal', a0 < 0.3 ? a0 - 0.05 : a1 - 0.03, a0 < 0.3 ? a0 + 0.03 : a1 + 0.05, y - 0.05, y + 0.05, -0.06, -0.01, c, { ch: 0.01 }); } F.cola('num' + (1 + (k % 8)), W * 0.8, 1.75, 0.22, 0.22, -0.03, '#e8e6df'); F.cola('fragil', W * 0.24, 1.95, 0.34, 0.17, -0.03, '#e8e6df');
    const nome = MARCA[(k * 7 + 3) % 4]; for (const s of [-1, 1]) { const S = new Fachada(p, R, aoZ ? s : 0, aoZ ? 0 : s, s > 0 ? tb : ta, aoZ ? z0 : x0, L); if (L > 5) S.cola(nome, L * 0.5, 1.2, 3.7, 0.92, -0.037, '#e9e5da'); else S.cola(nome, L * 0.5, 1.35, 2.6, 0.65, -0.037, '#e9e5da'); S.cola('num' + (1 + (k % 8)), 0.42, 2.12, 0.2, 0.2, -0.037, '#e9e5da'); if (R() < 0.5) S.cola(R() < 0.5 ? 'picho1' : 'picho2', L * (0.3 + R() * 0.4), 0.28, 2, 0.74, -0.035); }
  }
  vagao(r, k) {
    const { p, R } = this, { x0, z0, x1, z1 } = r, c = ['#6b2a25', '#28505b', '#445a36'][k % 3], cl = '#cbbf9e', L = x1 - x0, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, rz = (z1 - z0) / 2 - 0.12; p.em(2.6, k * 9.1, 0);
    p.caixa('metal', x0 + 0.2, 0.42, z0 + 0.3, x1 - 0.2, 0.58, z1 - 0.3, '#26282a'); p.caixa('metal', x0 + L * 0.36, 0.14, z0 + 0.42, x0 + L * 0.64, 0.42, z1 - 0.42, '#1e2022', { ch: 0.03 }); p.caixa('miolo', x0 + 0.3, 0.6, z0 + 0.35, x1 - 0.3, 2.3, z1 - 0.35, '#000000');
    const n = Math.max(3, Math.round(L / 1.35)), w = (L - 1.9) / n;
    for (const s of [-1, 1]) {
      const F = new Fachada(p, R, 0, s, s > 0 ? z1 - 0.12 : z0 + 0.12, x0 + 0.1, L - 0.2), l = L - 0.2; F.vaos.push([0.12, 0.8, 0.62, 2.2], [l - 0.8, l - 0.12, 0.62, 2.2]);
      for (let i = 0; i < n; i++) { const a = 0.85 + (i + 0.5) * w; F.vaos.push([a - w / 2 + 0.14, a + w / 2 - 0.14, 1.36, 2.02]); F.vidraca(a, w / 2 - 0.14, 1.36, 2.02, 1, 1, '#b9ab86', { luz: (i * 7 + k * 3 + (s > 0 ? 1 : 0)) % 5 < 3 ? 0.38 : 0.02, t: -0.06, e: 0.04 }); F.cx('metal', a - w / 2 + 0.1, a + w / 2 - 0.1, 1.3, 1.35, -0.02, 0.035, '#8f8468', { ch: 0.01 }); }
      F.parede('metal', c, 1.2, 0.55, 0.08); F.parede('metal', cl, 2.18, 1.2, 0.08); F.cx('metal', 0, l, 1.17, 1.23, 0, 0.018, '#d8cfb2', { ch: 0.006 }); F.cx('metal', 0, l, 2.14, 2.3, -0.04, 0.03, c, { ch: 0.014 }); F.cx('metal', 0, l, 0.5, 0.57, -0.04, 0.03, '#2a2c2e', { ch: 0.012 });
      for (const a of [0.46, l - 0.46]) { F.cx('metal', a - 0.33, a + 0.33, 0.63, 2.19, -0.09, -0.05, new THREE.Color(c).multiplyScalar(0.8), { ch: 0.012 }); F.plano('vidro', a - 0.2, a + 0.2, 1.4, 2.0, -0.048, '#ffffff', 0, [0, k + a, 0, 0.4]); F.cano([[a + 0.38, 0.75, 0], [a + 0.38, 0.75, 0.055], [a + 0.38, 1.75, 0.055], [a + 0.38, 1.75, 0]], 0.012, '#c9b98a'); for (const y of [0.18, 0.4]) F.cx('metal', a - 0.3, a + 0.3, y, y + 0.035, -0.05, 0.1, '#3a3d3f', { ch: 0.008 }); }
      for (let a = 0.95; a < l - 0.9; a += 0.62) { F.cx('metal', a - 0.012, a + 0.012, 0.58, 1.17, 0, 0.012, c, { ch: 0.004 }); } F.cola('num' + (1 + (k % 8)), l / 2, 0.68, 0.36, 0.36, 0.006, '#d8c78f');
      const bogie = (x) => { for (const q of [-0.62, 0.62]) { p.geo('metal', new THREE.CylinderGeometry(0.4, 0.4, 0.07, 28).rotateX(Math.PI / 2).translate(x + q, 0.41, zm + s * (rz - 0.34)), '#3a3634'); p.geo('metal', new THREE.TorusGeometry(0.375, 0.035, 8, 28).translate(x + q, 0.41, zm + s * (rz - 0.29)), '#7d7f80'); p.geo('metal', new THREE.CylinderGeometry(0.11, 0.11, 0.16, 14).rotateX(Math.PI / 2).translate(x + q, 0.41, zm + s * (rz - 0.22)), '#2b2c2d'); } p.caixa('metal', x - 0.95, 0.33, zm + s * (rz - 0.24), x + 0.95, 0.47, zm + s * (rz - 0.14), '#2a2b2c', { ch: 0.02 }); for (const q of [-0.16, 0, 0.16]) p.torno('metal', x + q, 0.18, zm + s * (rz - 0.19), [[0.05, 0], [0.065, 0.04], [0.05, 0.08], [0.065, 0.12], [0.05, 0.15]], '#4a4c4d', 10); }; bogie(x0 + 1.75); if (L > 9) bogie(x1 - 1.75);
    }
    for (const s of [-1, 1]) { const F = new Fachada(p, R, s, 0, s > 0 ? x1 - 0.1 : x0 + 0.1, z0 + 0.12, z1 - z0 - 0.24), l = z1 - z0 - 0.24, m = l / 2; F.vaos.push([m - 0.42, m + 0.42, 0.62, 2.15]); F.parede('metal', c, 2.3, 0.5, 0.08); F.cx('metal', m - 0.4, m + 0.4, 0.62, 2.14, -0.09, -0.05, '#3a4043', { ch: 0.012 }); for (const q of [-1, 1]) F.cx('metal', m + q * 0.42, m + q * 0.52, 0.6, 2.2, 0, 0.06, '#1d1e20', { ch: 0.02 }); for (const q of [-1.1, 1.1]) { p.geo('metal', new THREE.CylinderGeometry(0.17, 0.17, 0.05, 18).rotateZ(Math.PI / 2).translate(...F.P(m + q, 0.62, 0.08)), '#3b3d3e'); p.geo('luz', new THREE.SphereGeometry(0.05, 10, 6).translate(...F.P(m + q, 1.02, 0.01)), s > 0 ? HDR(4, 0.3, 0.12) : HDR(0.6, 0.55, 0.42)); } }
    const rf = new THREE.CylinderGeometry(rz + 0.06, rz + 0.06, L - 0.12, 32, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.3 / 1.9, 1).translate(xm, 2.28, zm); rf.computeVertexNormals(); p.geo('metal', rf, '#777b79'); for (let x = x0 + 1.2; x < x1 - 0.8; x += 2.1) p.torno('metal', x, 2.55, zm, [[0.16, 0], [0.16, 0.07], [0.24, 0.09], [0.2, 0.15], [0, 0.18]], '#6a6e6c', 14);
  }
  barraca(r, k) {
    const { p, R } = this, { x0, z0, x1, z1 } = r, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, L = [['#b8412c', '#efe5d2'], ['#2f6d62', '#efe5d2'], ['#c98a28', '#f1e8d6']][k % 3], w = x1 - x0, d = z1 - z0; p.em(2.2, k * 3, 0.5);
    p.caixa('madeira', x0 + 0.32, 0, z0 + 0.32, x1 - 0.32, 2.12, z1 - 0.32, '#c9a47a', { ch: 0.01 }); for (const x of [x0 + 0.06, x1 - 0.13]) for (const z of [z0 + 0.06, z1 - 0.13]) p.caixa('madeira', x, 0, z, x + 0.07, 2.5, z + 0.07, '#a9815a', { ch: 0.008 });
    for (const [fx, fz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const F = new Fachada(p, R, fx, fz, fx ? (fx > 0 ? x1 : x0) : fz > 0 ? z1 : z0, fx ? z0 : x0, fx ? d : w), l = F.len; F.cx('madeira', 0.02, l - 0.02, 0.86, 0.9, -0.34, -0.02, '#d9b58a', { ch: 0.006 }); F.cx('madeira', 0.04, l - 0.04, 0.02, 0.86, -0.32, -0.1, '#b48b61', { ch: 0.008 }); for (const y of [1.36, 1.74]) F.cx('madeira', 0.3, l - 0.3, y, y + 0.025, -0.34, -0.12, '#a9815a');
      const n = Math.max(1, Math.floor(l / 0.62)), q = (l - 0.12) / n; for (let i = 0; i < n; i++) { const a = 0.06 + (i + 0.5) * q, h = q / 2 - 0.02, cf = [['#c9562a', '#d9702f'], ['#cfa42c', '#d8b840'], ['#6f8f35', '#88a544'], ['#a8302a', '#8f2525'], ['#5a2f45', '#6f3a55'], ['#7a9a3a', '#c9b23a']][Math.floor(R() * 6)]; for (const s of [-1, 1]) F.cx('madeira', a + s * h, a + s * (h - 0.015), 0.9, 1.04, -0.33, -0.03, '#d2ab80'); F.cx('madeira', a - h, a + h, 0.9, 1.03, -0.045, -0.03, '#d2ab80'); for (let j = 0; j < 17; j++) { const u = a + (R() * 2 - 1) * (h - 0.06), t = -0.07 - R() * 0.23, e = 0.04 + R() * 0.012; p.fino++; p.perto++; p.geo('fruta', new THREE.IcosahedronGeometry(e, 1).translate(...F.P(u, 0.99 + R() * 0.075, t)), escolhe(R, cf)); p.fino--; p.perto--; } }
      for (const y of [1.385, 1.765]) for (let a = 0.42; a < l - 0.4; a += 0.17 + R() * 0.08) { const q2 = F.P(a, y, -0.22), t = 0.05 + R() * 0.025, hh = 0.13 + R() * 0.12; p.torno('metal', q2[0], y, q2[2], [[t, 0], [t, hh], [t * 0.6, hh + 0.03], [0, hh + 0.03]], escolhe(R, ['#b8412c', '#d9b65a', '#5f7d4f', '#d8d2c2', '#7a4a2f']), 9); }
    }
    const N = Math.round((w + 0.8) / 0.34), D = (d + 1) / 2, q = (w + 0.8) / N, X = x0 - 0.4; for (let i = 0; i < N; i++) for (const s of [-1, 1]) { const a = X + i * q, b = a + q, c = L[i % 2], y1 = 2.85, y0 = 2.42, zf = zm + s * D, n = [0, 0.93, s * 0.36], am = (a + b) / 2; p.quad('pano', [a, y1, zm], [b, y1, zm], [b, y0, zf], [a, y0, zf], n, c); p.quad('pano', [a, y0, zf], [b, y0, zf], [b, y0 - 0.13, zf], [a, y0 - 0.13, zf], [0, 0, s], c); const Lp = p.lista('pano'), kc = new THREE.Color(c); p.tri(Lp, [a, y0 - 0.13, zf], [0, 0, s], [b, y0 - 0.13, zf], [0, 0, s], [am, y0 - 0.22, zf], [0, 0, s], [kc.r, kc.g, kc.b], p.aux); }
    for (const s of [-1, 1]) p.cano('madeira', [[X, 2.42, zm + s * D], [X + w + 0.8, 2.42, zm + s * D]], 0.02, '#8a6a4a', 6); p.cano('madeira', [[X, 2.84, zm], [X + w + 0.8, 2.84, zm]], 0.025, '#8a6a4a', 6);
    p.cano('metal', [[xm, 2.84, zm + 0.2], [xm, 2.5, zm + 0.2]], 0.006, '#222', 4); p.geo('luz', new THREE.SphereGeometry(0.05, 10, 8).translate(xm, 2.46, zm + 0.2), HDR(7, 4.6, 2));
  }

  // ── Baixos ──
  caixote(x, z) {
    const { p, R } = this, e = 0.72, H = 1.1, v = R(), nt = this.id === 'estacao', c = nt ? '#c9bda6' : '#e6cda6', r2 = '#c39a6c'; p.em(1.1, R() * 40, 0.75);
    if (v < 0.2) { this.palete(x, 0, z, 0.7); const s = this.map.col.solidos.find((s) => Math.abs(s.max.y - 1.1) < 1e-3 && Math.abs(s.min.x + 0.72 - x) < 0.01 && Math.abs(s.min.z + 0.72 - z) < 0.01); if (s) s.feito = 'metal'; /* quatro tambores no lugar do caixote */ const cc = escolhe(R, ['#2f5c74', '#8f3a2a', '#a07a2a', '#4a4f4e']); for (const a of [-0.35, 0.35]) for (const b of [-0.35, 0.35]) this.tambor(x + a, 0.14, z + b, cc); return; }
    if (v < 0.36) { // sacos no palete, com lona
      this.palete(x, 0, z, 0.7); for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) for (let q = 0; q < 3; q++) { const vira = i % 2, a = (j - 0.5) * 0.69, b = (q - 1) * 0.46; p.caixa('pano', x + (vira ? b - 0.215 : a - 0.33), 0.145 + i * 0.158, z + (vira ? a - 0.33 : b - 0.215), x + (vira ? b + 0.215 : a + 0.33), 0.298 + i * 0.158, z + (vira ? a + 0.33 : b + 0.215), escolhe(R, ['#c9bfa8', '#beb298', '#d3cab6']), { ch: 0.05 }); } return;
    }
    p.caixa('madeira', x - e + 0.05, 0.05, z - e + 0.05, x + e - 0.05, H - 0.04, z + e - 0.05, c);
    for (const s of [-1, 1]) for (const t of [-1, 1]) p.caixa('madeira', x + s * e, 0, z + t * e, x + s * (e - 0.13), H, z + t * (e - 0.13), r2, { ch: 0.01, deita: 0 });
    for (const y of [0, H - 0.12]) for (const s of [-1, 1]) { p.caixa('madeira', x - e + 0.13, y, z + s * e, x + e - 0.13, y + 0.12, z + s * (e - 0.045), r2, { ch: 0.01, deita: 1 }); p.caixa('madeira', x + s * e, y, z - e + 0.13, x + s * (e - 0.045), y + 0.12, z + e - 0.13, r2, { ch: 0.01, deita: 1 }); }
    for (const [fx, fz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const F = new Fachada(p, R, fx, fz, (fx ? x : z) + (fx + fz) * e, (fx ? z : x) - e, 2 * e), g = (a0, y0, a1, y1) => { const l = Math.hypot(a1 - a0, y1 - y0), q = 0.055, u = (-(y1 - y0) / l) * q, w = ((a1 - a0) / l) * q, P = [F.P(a0 + u, y0 + w, -0.016), F.P(a1 + u, y1 + w, -0.016), F.P(a1 - u, y1 - w, -0.016), F.P(a0 - u, y0 - w, -0.016)]; p.quad('madeira', ...P, F.n, r2, 1); }; g(0.16, 0.16, 2 * e - 0.16, H - 0.16); for (const a of [0.065, 2 * e - 0.065]) for (const y of [0.04, 0.085, H - 0.085, H - 0.04]) F.cx('metal', a - 0.009, a + 0.009, y - 0.009, y + 0.009, -0.002, 0.004, '#4a4540'); if (R() < 0.5) F.cola('fragil', e, 0.62, 0.42, 0.21, -0.012, '#6b5c49'); }
  }
  tambor(x, y, z, c) { this.p.torno('metal', x, y, z, [[0.27, 0], [0.29, 0.02], [0.29, 0.27], [0.302, 0.285], [0.302, 0.3], [0.29, 0.315], [0.29, 0.57], [0.302, 0.585], [0.302, 0.6], [0.29, 0.615], [0.29, 0.86], [0.3, 0.87], [0.3, 0.89], [0.275, 0.89], [0.27, 0.865], [0, 0.865]], c, 22); this.p.torno('metal', x + 0.15, y + 0.865, z + 0.08, [[0.035, 0], [0.035, 0.02], [0, 0.02]], '#8d908c', 8); }
  palete(x, y, z, e) { const { p } = this; for (const s of [-1, 0, 1]) p.caixa('madeira', x - e, y + 0.02, z + s * (e - 0.06) - 0.05, x + e, y + 0.115, z + s * (e - 0.06) + 0.05, '#b89a74', { deita: 1 }); for (let i = 0; i < 7; i++) { const a = x - e + 0.05 + (i * (2 * e - 0.1)) / 6; p.caixa('madeira', a - 0.05, y + 0.115, z - e, a + 0.05, y + 0.138, z + e, '#c9ab82', { ch: 0.004 }); } }
  canteiro(x, z) {
    const { p, R } = this, e = 0.72; p.em(1, R() * 30, 0.7); p.caixa('cantaria', x - e, 0, z - e, x + e, 0.12, z + e, '#d6cab2', { ch: 0.03 }); p.caixa('reboco', x - e + 0.04, 0.1, z - e + 0.04, x + e - 0.04, 0.8, z + e - 0.04, '#e4d8c0'); for (const s of [-1, 1]) { p.caixa('cantaria', x - e, 0.78, z + s * e, x + e, 0.92, z + s * (e - 0.2), '#e0d5be', { ch: 0.03 }); p.caixa('cantaria', x + s * e, 0.78, z - e + 0.2, x + s * (e - 0.2), 0.92, z + e - 0.2, '#e0d5be', { ch: 0.03 }); }
    p.caixa('brita', x - e + 0.15, 0.5, z - e + 0.15, x + e - 0.15, 0.86, z + e - 0.15, '#7a5236'); p.folhas(R, x, 0.98, z, 0.6, 0.2, 0.6, 620, ['#2f5226', '#3f6b33', '#527f3b', '#466f2e'], 0.075); p.folhas(R, x, 1.06, z, 0.56, 0.15, 0.56, 200, escolhe(R, [['#c92f5a', '#e2577c'], ['#d9622a', '#e8a13a', '#e8c23a'], ['#ece6da', '#d85a8a', '#b03a6a']]), 0.05);
  }
  mureta(r) { const { p } = this; p.em(1, 4, 0.8); const x0 = r.x0 + 0.6, x1 = r.x1 - 0.6; p.caixa('reboco', x0 + 0.03, 0, r.z0, x1 - 0.03, 0.96, r.z1, '#e2d5bb'); for (let z = r.z0; z < r.z1 - 0.1; z += 1) p.caixa('cantaria', x0 - 0.06, 0.95, z + 0.006, x1 + 0.06, 1.05, z + 0.994, '#d9cdb5', { ch: 0.022 }); p.caixa('cantaria', x0 - 0.02, 0, r.z0, x1 + 0.02, 0.2, r.z1, '#cfc3aa', { ch: 0.02 }); }
  chafariz(r) {
    const { p, R } = this, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2; p.em(3.4, 2, 0.9); const g = (pts, c, s = 40) => p.torno('cantaria', x, 0, z, pts, c, s);
    g([[2.05, 0], [2.05, 0.08], [1.98, 0.1], [1.85, 0.11], [1.8, 0.16], [1.74, 0.2], [1.72, 0.52], [1.78, 0.58], [1.88, 0.62], [1.9, 0.7], [1.87, 0.75], [1.58, 0.75], [1.55, 0.72], [1.54, 0.35], [0, 0.35]], '#ddd2ba', 48); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, s = Math.sin(a), c = Math.cos(a); p.geo('cantaria', new THREE.BoxGeometry(0.2, 0.4, 0.06).rotateY(a).translate(x + s * 1.745, 0.37, z + c * 1.745), '#e8decb'); }
    g([[0.52, 0.35], [0.5, 0.62], [0.36, 0.7], [0.3, 0.8], [0.22, 1], [0.2, 1.3], [0.24, 1.6], [0.34, 1.7], [0.5, 1.76], [0.85, 1.92], [1, 2.06], [1.01, 2.13], [0.95, 2.14], [0.9, 2.08], [0.3, 1.97], [0.2, 2.04], [0.15, 2.25], [0.13, 2.55], [0.2, 2.68], [0.4, 2.78], [0.46, 2.86], [0.42, 2.87], [0.14, 2.8], [0.1, 2.95], [0.17, 3.06], [0.19, 3.16], [0.12, 3.3], [0.04, 3.42], [0, 3.45]], '#e3d8c2', 36);
    p.torno('agua', x, 0.6, z, [[1.56, 0], [0, 0.001]], '#6f9a98', 40); p.torno('agua', x, 2.09, z, [[0.92, 0], [0, 0.001]], '#7fa8a4', 30); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + 0.1, s = Math.sin(a), c = Math.cos(a), q = []; for (let t = 0; t <= 1.001; t += 0.125) q.push([x + s * (0.97 + t * 0.34), 2.11 - t * t * 1.5, z + c * (0.97 + t * 0.34)]); p.cano('jato', q, 0.012 + R() * 0.006, '#dfeef0', 5); }
  }
  coluna(r, i) {
    const { p } = this, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2, c = '#35504f'; p.em(5, i, 0.7);
    p.caixa('concreto', x - 0.32, 0, z - 0.32, x + 0.32, 0.16, z + 0.32, '#cfc9bd', { ch: 0.03 }); p.torno('metal', x, 0.16, z, [[0.29, 0], [0.29, 0.1], [0.24, 0.14], [0.24, 0.72], [0.27, 0.76], [0.27, 0.82], [0.19, 0.88], [0.165, 1.1], [0.15, 3.5], [0.18, 3.56], [0.18, 3.62], [0.15, 3.66], [0.16, 3.9], [0.26, 4.1], [0.28, 4.18]], c, 22); p.caixa('metal', x - 0.3, 4.33, z - 0.3, x + 0.3, 4.42, z + 0.3, c, { ch: 0.02 });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const l = dx ? 1.9 : 1.6, q = []; for (let t = 0; t <= 1.001; t += 0.1) q.push([x + dx * (0.17 + l * (1 - Math.cos(t * 1.57))), 3.35 + 1.25 * Math.sin(t * 1.57), z + dz * (0.17 + l * (1 - Math.cos(t * 1.57)))]); p.cano('metal', q, 0.035, c, 7); p.geo('metal', new THREE.TorusGeometry(0.24, 0.022, 7, 20).rotateY(dx ? 0 : Math.PI / 2).translate(x + dx * 0.5, 4.22, z + dz * 0.5), c); }
    const V = (x0, y0, z0, x1, y1, z1, k = c) => p.caixa('metal', x0, y0, z0, x1, y1, z1, k, { ch: 0.008 }); V(x - 5, 4.6, z - 0.06, x + 5, 4.64, z + 0.06); V(x - 5, 4.84, z - 0.06, x + 5, 4.88, z + 0.06); V(x - 5, 4.62, z - 0.012, x + 5, 4.86, z + 0.012); for (let q = -4.5; q <= 4.6; q += 1.5) { V(x + q - 0.03, 4.72, z - 2.9, x + q + 0.03, 4.9, z + 2.9); }
    p.caixa('chapa', x - 5, 4.92, z - 3.05, x + 5, 4.97, z + 3.05, '#8f9a97', { deita: 1 }); for (const s of [-1, 1]) { V(x - 5, 4.78, z + s * 3.02, x + 5, 5.02, z + s * 3.1); for (let q = -4.9; q < 5; q += 0.2) p.caixa('madeira', x + q - 0.085, 4.52, z + s * 3.06, x + q + 0.085, 4.8, z + s * 3.085, '#8fa39b', { ch: 0.004 }); }
    for (const s of [-1, 1]) { V(x + s * 2.6 - 0.75, 4.5, z - 0.13, x + s * 2.6 + 0.75, 4.6, z + 0.13, '#c9ccc8'); for (const t of [-0.055, 0.055]) p.cano('luz', [[x + s * 2.6 - 0.66, 4.475, z + t], [x + s * 2.6 + 0.66, 4.475, z + t]], 0.019, HDR(7, 7.8, 8.4), 8); }
    if (i % 2 === 0) { for (const s of [-1, 1]) { const F = new Fachada(p, this.R, 0, s, z + 1.4 + s * 0.05, x - 1.2, 2.4); F.cx('metal', 0, 2.4, 3.55, 4.03, -0.05, 0, '#16304d', { ch: 0.012 }); F.cola(i % 4 ? 'PLATAFORMA 2' : 'PLATAFORMA 1', 1.2, 3.56, 2.3, 0.46, 0.006); } for (const s of [-1, 1]) p.cano('metal', [[x + s, 4.03, z + 1.4], [x + s, 4.75, z + 1.4]], 0.012, '#9da19e', 6); } else { for (const s of [-1, 1]) { const F = new Fachada(p, this.R, s, 0, x + s * 0.09, z + 1, 1); p.geo('metal', new THREE.CylinderGeometry(0.4, 0.4, 0.17, 30).rotateZ(Math.PI / 2).translate(x, 3.75, z + 1.5), '#20302f'); F.cola('relogio', 0.5, 3.39, 0.72, 0.72, 0.004, '#ffffff'); } p.cano('metal', [[x, 4.15, z + 1.5], [x, 4.75, z + 1.5]], 0.02, '#20302f', 8); }
  }

  // ── Peças em que se sobe: as medidas são as mesmas da colisão (fisica/planta.js) ──
  estilo() { return { porto: ['concreto', '#cfc7b8', 'concreto', '#c2b8a6'], vila: ['cantaria', '#e0d5be', 'reboco', '#e4d8c0'], estacao: ['concreto', '#bdb8ae', 'tijolo', '#c9a99c'], quarentena: ['concreto', '#a9a398', 'concreto', '#97918a'] }[this.id]; }
  tablado(r) {
    const { p } = this, [mt, ct, mb, cb] = this.estilo(), H = ALTO.E, a = 0.05; p.em(H, r.x0, 0.8); p.caixa(mb, r.x0 + a, 0, r.z0 + a, r.x1 - a, H - 0.14, r.z1 - a, cb); this.lajota(r, H - 0.14, H, mt, ct, 0.02);
    if (this.id !== 'vila') for (const [x0, z0, x1, z1] of [[r.x0 + 0.06, r.z0 + 0.06, r.x1 - 0.06, r.z0 + 0.16], [r.x0 + 0.06, r.z1 - 0.16, r.x1 - 0.06, r.z1 - 0.06]]) this.p.quad('pintura', [x0, H + 0.003, z0], [x1, H + 0.003, z0], [x1, H + 0.003, z1], [x0, H + 0.003, z1], [0, 1, 0], '#cfa52e');
  }
  lajota(r, y0, y1, m, c, ch) { const nx = Math.round((r.x1 - r.x0) / 1), nz = Math.round((r.z1 - r.z0) / 1); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.p.caixa(m, r.x0 + i + (i ? 0.003 : 0), y0, r.z0 + j + (j ? 0.003 : 0), r.x0 + i + 1 - 0.003, y1, r.z0 + j + 1 - 0.003, c, { ch }); }
  escada(q) {
    const { p } = this, ferro = q.ate === 'C', [mt, ct, mb, cb] = this.estilo(), L = q.dx ? q.x1 - q.x0 : q.z1 - q.z0, F = L / q.n, h = q.alt / q.n; p.em(q.alt, q.x0, 0.75);
    const B = (m, u0, u1, y0, y1, l0, l1, c, o) => { const s = q.dx + q.dz, a = q.dx ? (s > 0 ? q.x0 : q.x1) : s > 0 ? q.z0 : q.z1, A = a + s * u0, E = a + s * u1; q.dx ? p.caixa(m, A, y0, q.z0 + l0, E, y1, q.z1 - l1, c, o) : p.caixa(m, q.x0 + l0, y0, A, q.x1 - l1, y1, E, c, o); };
    for (let k = 0; k < q.n; k++) { const y = h * (k + 1), u = k * F; if (ferro) { B('chapa', u - 0.012, u + F, y - 0.035, y, 0.05, 0.05, '#aeb2ae', { ch: 0.01, deita: 1 }); B('metal', u + 0.012, u + 0.024, y - h, y - 0.035, 0.06, 0.06, '#4b5150'); } else { B(mb, u + 0.015, k === q.n - 1 ? u + F : u + F + 0.02, 0, y - 0.05, 0.03, 0.03, cb); B(mt, u, u + F + 0.015, y - 0.05, y, 0, 0, ct, { ch: 0.014 }); } }
    if (ferro) for (const l of [0, 1]) { this.lateral(q, l, 0.05, '#c79a2f', 0.03); for (let k = 0; k < q.n; k += 3) { const u = (k + 0.5) * F; B('metal', u - 0.03, u + 0.03, 0, h * (k + 1) - 0.04, l ? 1.94 : 0.01, l ? 0.01 : 1.94, '#4b5150'); } }
  }
  // Chapa fechando o lado de uma escada ou rampa. sobra: quanto passa da linha dos degraus
  lateral(q, l, e, c, sobra = 0, m = 'metal') {
    const { p } = this, s = q.dx + q.dz, a = q.dx ? (s > 0 ? q.x0 : q.x1) : s > 0 ? q.z0 : q.z1, b = a + s * (q.dx ? q.x1 - q.x0 : q.z1 - q.z0), lado = q.dx ? (l ? q.z1 : q.z0) : l ? q.x1 : q.x0, d = l ? 1 : -1, P = (u, y, k) => (q.dx ? [u, y, lado - d * k] : [lado - d * k, y, u]), n = q.dx ? [0, 0, d] : [d, 0, 0], T = q.alt + sobra;
    p.quad(m, P(a, 0, 0), P(b, 0, 0), P(b, T, 0), P(a, sobra, 0), n, c); if (e) { p.quad(m, P(a, 0, e), P(b, 0, e), P(b, T, e), P(a, sobra, e), n.map((v) => -v), c); const L = Math.abs(b - a), g = Math.hypot(L, q.alt); p.quad(m, P(a, sobra, 0), P(b, T, 0), P(b, T, e), P(a, sobra, e), q.dx ? [(-q.alt / g) * s, L / g, 0] : [0, L / g, (-q.alt / g) * s], c); }
  }
  rampa(q) {
    const { p, id } = this, chapa = q.tipo === 'chapa', s = q.dx + q.dz, L = q.dx ? q.x1 - q.x0 : q.z1 - q.z0, g = Math.hypot(L, q.alt), n = q.dx ? [(-q.alt / g) * s, L / g, 0] : [0, L / g, (-q.alt / g) * s], [mt, ct, mb, cb] = this.estilo(), pau = !chapa && (id === 'porto' || id === 'quarentena'), a = q.dx ? (s > 0 ? q.x0 : q.x1) : s > 0 ? q.z0 : q.z1;
    const P = (u, w, y = 0) => { const U = a + s * u * L, Y = u * q.alt + y; return q.dx ? [U, Y, q.z0 + w * (q.z1 - q.z0)] : [q.x0 + w * (q.x1 - q.x0), Y, U]; }, m = chapa ? 'chapa' : pau ? 'madeira' : mt, c = chapa ? '#c4c9c8' : pau ? '#c9ab82' : ct; p.em(q.alt, q.x0, chapa ? 0.35 : 0.8);
    const N = pau ? 6 : 1; for (let i = 0; i < N; i++) { const w0 = i / N + (i ? 0.002 : 0), w1 = (i + 1) / N - (i < N - 1 ? 0.002 : 0); p.quad(m, P(0, w0), P(1, w0), P(1, w1), P(0, w1), n, c, pau && q.dx ? 1 : 0); }
    for (const l of [0, 1]) this.lateral(q, l, 0, chapa ? '#5a6462' : pau ? '#a8865c' : cb, 0, chapa ? 'metal' : pau ? 'madeira' : mb);
    if (pau) for (let u = 0.06; u < 1; u += 0.45 / L) { const v = u + 0.05 / L; p.quad('madeira', P(u, 0.04, 0.014), P(v, 0.04, 0.014), P(v, 0.96, 0.014), P(u, 0.96, 0.014), n, '#a8865c', 1); }
    if (chapa) for (const w of [0.02, 0.96]) p.quad('metal', P(0, w, 0.006), P(1, w, 0.006), P(1, w + 0.02, 0.006), P(0, w + 0.02, 0.006), n, '#c79a2f');
    if (!chapa && !pau) for (let u = 0.12; u < 0.98; u += 0.3 / L) p.quad(mt, P(u, 0.03, 0.003), P(u + 0.03 / L, 0.03, 0.003), P(u + 0.03 / L, 0.97, 0.003), P(u, 0.97, 0.003), n, '#8d867a');
  }
  batente(q) { // o vão da porta; as folhas são de soltos.js
    const { p, id } = this, m = id === 'vila' ? 'madeira' : 'metal', c = id === 'vila' ? '#7a4f30' : '#3b4a4c', v = PORTA.vao / 2, H = PORTA.alta + 0.05, B = (M, a, b, y0, y1, e, k, o) => (q.deX ? p.caixa(M, q.x + a, y0, q.z - e, q.x + b, y1, q.z + e, k, o) : p.caixa(M, q.x - e, y0, q.z + a, q.x + e, y1, q.z + b, k, o)); p.em(PORTA.topo, q.x, 0.7);
    B(m, -q.meia, q.meia, H, H + 0.12, 0.13, c, { ch: 0.012 }); B(id === 'vila' ? 'reboco' : 'chapa', -q.meia, q.meia, H + 0.12, PORTA.topo - 0.08, 0.1, id === 'vila' ? '#e2d5bb' : '#6f7f80'); B(m, -q.meia, q.meia, PORTA.topo - 0.08, PORTA.topo, 0.13, c, { ch: 0.012 });
    for (const s of [-1, 1]) { B(m, s * v, s * (v - 0.012), 0, H, 0.13, c); if (q.meia > v + 0.1) { B(id === 'vila' ? 'reboco' : 'chapa', s * (v + 0.1), s * q.meia, 0, H, 0.1, id === 'vila' ? '#e2d5bb' : '#6f7f80'); B(m, s * v, s * (v + 0.1), 0, H, 0.13, c, { ch: 0.012 }); } }
  }

  // ── Chão ──
  piso() {
    const { map, p, id, R } = this, { cols, rows, plan, w2, d2 } = map, T = { porto: ['laje', '#d9cfbf'], vila: ['pedra', '#ffffff'], estacao: ['laje', '#85868a'], quarentena: ['laje', '#9a958b'] }[id]; p.em(9, 0, 0.6); const Q = (m, x0, z0, x1, z1, y, c, dt = 0) => p.quad(m, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], c, dt); this.Q = Q;
    Q('piso_' + T[0], -w2, -d2, w2, d2, 0, T[1]);
    // Calçada na frente das fachadas
    const beira = (m, w, y, c, passo) => { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { if (plan[j][i] === '#') continue; const x = i * C - w2, z = j * C - d2, a = !this.livre(i - 1, j), b = !this.livre(i + 1, j), e = !this.livre(i, j - 1), f = !this.livre(i, j + 1), B = (x0, z0, x1, z1) => { const ao = x1 - x0 > z1 - z0, L = ao ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(L / passo)); for (let q = 0; q < n; q++) { const s = (q / n) * L + 0.004, t = ((q + 1) / n) * L - 0.004; p.caixa(m, ao ? x0 + s : x0, -0.03, ao ? z0 : z0 + s, ao ? x0 + t : x1, y, ao ? z1 : z0 + t, c, { ch: 0.008 }); } }; if (e) B(x, z, x + C, z + w); if (f) B(x, z + C - w, x + C, z + C); if (a) B(x, z + (e ? w : 0), x + w, z + C - (f ? w : 0)); if (b) B(x + C - w, z + (e ? w : 0), x + C, z + C - (f ? w : 0)); } };
    if (id === 'vila') beira('cantaria', 0.72, 0.022, '#c9bda6', 1); if (id === 'porto') beira('concreto', 0.34, 0.016, '#cfc7b8', 2); if (id === 'estacao') beira('concreto', 0.4, 0.016, '#b5b1a8', 2); if (id === 'quarentena') beira('concreto', 0.36, 0.016, '#9f998e', 2);
    if (id === 'estacao') for (const z of [...new Set(map.rects('C').map((r) => (r.z0 + r.z1) / 2))]) {
      const j = Math.floor((z + d2) / C); for (let i = 0; i < cols;) { if (!this.livre(i, j) || !this.livre(i, j - 1)) { i++; continue; } let e = i; while (e < cols && this.livre(e, j) && this.livre(e, j - 1)) e++; const x0 = i * C - w2, x1 = e * C - w2; Q('brita', x0, z - 1.42, x1, z + 1.42, 0.006, '#c9c5be');
        for (const s of [-1, 1]) { p.caixa('concreto', x0, -0.02, z + s * 1.42, x1, 0.02, z + s * 1.6, '#c2beb4', { ch: 0.012 }); Q('pintura', x0, z + s * 1.86 - 0.09, x1, z + s * 1.86 + 0.09, 0.012, '#c79a2c'); }
        for (let x = x0 + 0.3; x < x1; x += 0.62) p.caixa('madeira', x - 0.115, -0.04, z - 1.18, x + 0.115, 0.022, z + 1.18, '#8a7462', { ch: 0.012 });
        for (const s of [-0.72, 0.72]) { p.caixa('metal', x0, 0, z + s - 0.06, x1, 0.026, z + s + 0.06, '#6b4a38'); p.caixa('trilho', x0, 0.026, z + s - 0.032, x1, 0.075, z + s + 0.032, '#b4b8bc', { ch: 0.012 }); for (let x = x0 + 0.3; x < x1; x += 0.62) for (const t of [-1, 1]) p.caixa('metal', x - 0.05, 0.02, z + s + t * 0.05, x + 0.05, 0.042, z + s + t * 0.105, '#4a3a30'); }
        i = e; } }
    // Marcas soltas: tampa, grelha, mancha de óleo, faixa
    const chapa = (nome, x, z, w, h, y = 0.01, c = '#ffffff') => { const g = R() * 4 | 0, s = g % 2 ? [h, w] : [w, h]; p.adesivo([x - s[0] / 2, y, z + s[1] / 2], [x + s[0] / 2, y, z + s[1] / 2], [x + s[0] / 2, y, z - s[1] / 2], [x - s[0] / 2, y, z - s[1] / 2], [0, 1, 0], nome, c); }, A = this.adesivos;
    for (let n = 0; n < (id === 'vila' ? 8 : 34); n++) { const i = 1 + Math.floor(R() * (cols - 2)), j = 1 + Math.floor(R() * (rows - 2)); if (plan[j][i] !== '.') continue; const x = (i + 0.5) * C - w2, z = (j + 0.5) * C - d2, v = R(); if (v < 0.2) chapa(A.tampa, x, z, 0.75, 0.75, 0.011); else if (v < 0.35 && id !== 'vila') chapa(A.grelha, x, z, 1.3, 0.45, 0.011); else if (id !== 'vila') { const t = 0.9 + R() * 1.9; chapa(A.mancha, x, z, t, t, 0.009); } }
    if (id === 'porto') { const L = (x0, z0, x1, z1, c = '#cfa52e') => Q('pintura', x0, z0, x1, z1, 0.008, c); for (const r of map.rects('C')) { const e = 0.35; L(r.x0 - e - 0.1, r.z0 - e, r.x0 - e, r.z1 + e); L(r.x1 + e, r.z0 - e, r.x1 + e + 0.1, r.z1 + e); L(r.x0 - e, r.z0 - e - 0.1, r.x1 + e, r.z0 - e); L(r.x0 - e, r.z1 + e, r.x1 + e, r.z1 + e + 0.1); } for (let x = -15.4; x < 15; x += 1.5) L(x, 14.9, x + 0.75, 15.02, '#d9d5c9'); for (let x = -15.4; x < 15; x += 1.5) L(x, -11.1, x + 0.75, -10.98, '#d9d5c9'); for (let i = 0; i < 8; i++) L(-10 + i * 0.9, 18.2, -9.55 + i * 0.9, 21.4, '#d9d5c9'); }
  }

  // ── No alto: fios e bandeirinhas entre um prédio e outro ──
  travessas(min, max) {
    const { cols, rows, w2, d2 } = this.map, out = []; for (let j = 1; j < rows - 1; j++) { let s = -1; for (let i = 0; i < cols; i++) { if (this.livre(i, j)) { if (s < 0) s = i; } else { if (s > 0 && i - s >= min && i - s <= max) out.push([[s * C - w2, (j + 0.5) * C - d2], [i * C - w2, (j + 0.5) * C - d2]]); s = -1; } } }
    for (let i = 1; i < cols - 1; i++) { let s = -1; for (let j = 0; j < rows; j++) { if (this.livre(i, j)) { if (s < 0) s = j; } else { if (s > 0 && j - s >= min && j - s <= max) out.push([[(i + 0.5) * C - w2, s * C - d2], [(i + 0.5) * C - w2, j * C - d2]]); s = -1; } } } return out;
  }
  fio(a, b, ya, yb, f, r, c, n = 10) { const q = []; for (let i = 0; i <= n; i++) { const t = i / n; q.push([a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t - f * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t]); } this.p.cano('metal', q, r, c, 4); return q; }
  alto() {
    const { p, R, id } = this, T = this.travessas(2, id === 'vila' ? 6 : 9), usa = []; p.em(9, 0, 0.3); for (const t of T.sort(() => R() - 0.5)) { const m = [(t[0][0] + t[1][0]) / 2, (t[0][1] + t[1][1]) / 2]; if (usa.some((u) => Math.hypot(u[0] - m[0], u[1] - m[1]) < (id === 'vila' ? 3.4 : 6))) continue; usa.push(m); if (usa.length > (id === 'vila' ? 26 : 14)) break; const [a, b] = t, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (id === 'vila' && R() < 0.72) { const y = 4.45 + R() * 0.4, f = 0.05 * L, n = Math.round(L / 0.3), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; this.fio(a, b, y, y + 0.2, f, 0.006, '#d8d0bf', 14); for (let i = 1; i < n; i++) { const s = i / n, x = a[0] + d[0] * L * s, z = a[1] + d[1] * L * s, yy = y + 0.2 * s - f * 4 * s * (1 - s), c = new THREE.Color(['#b8382c', '#d9a22e', '#2f6f86', '#e9e2d0', '#4f7d45', '#c96a2c'][Math.floor(R() * 6)]), h = 0.085, tz = (R() - 0.5) * 0.1, P = (u, v) => [x + d[0] * u - d[1] * tz * v * 4, yy - v, z + d[1] * u + d[0] * tz * v * 4], N = [-d[1], 0, d[0]], q = p.lista('pano'), k = [c.r, c.g, c.b]; p.tri(q, P(-h, 0), N, P(h, 0), N, P(h, 0.21), N, k, p.aux); p.tri(q, P(-h, 0), N, P(h, 0.21), N, P(0, 0.14), N, k, p.aux); p.tri(q, P(-h, 0), N, P(0, 0.14), N, P(-h, 0.21), N, k, p.aux); } } else { const y = 4.7 + R() * 0.3; for (let i = 0; i < 2 + R() * 2; i++) this.fio(a, b, y + i * 0.09, y + i * 0.07, 0.02 * L + R() * 0.12, 0.009 + R() * 0.006, '#191a1b'); if (id !== 'porto' && R() < 0.5) { const m2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], yy = y - 0.35; p.torno('metal', m2[0], yy - 0.1, m2[1], [[0.2, 0], [0.17, 0.05], [0.05, 0.13], [0.02, 0.2], [0, 0.4]], '#39413f', 14); p.geo('luz', new THREE.SphereGeometry(0.06, 10, 6).translate(m2[0], yy - 0.08, m2[1]), HDR(8, 5, 2.2)); } } }
    if (id === 'estacao') { const { w2 } = this.map; for (const z of [...new Set(this.map.rects('C').map((r) => (r.z0 + r.z1) / 2))]) { p.cano('metal', [[-w2 + 2, 6.2, z], [w2 - 2, 6.2, z]], 0.012, '#1a1c1e', 4); p.cano('metal', [[-w2 + 2, 5.5, z], [w2 - 2, 5.5, z]], 0.012, '#2a2320', 4); for (let x = -w2 + 4; x < w2 - 2; x += 4) p.cano('metal', [[x, 5.5, z], [x, 6.2, z]], 0.006, '#1a1c1e', 3); } }
  }
  terminal(q) {
    const { p } = this, { x, z } = q; p.em(1.4, 3, 0.5); const V = (a, y0, b, c, y1, d, k, ch = 0.012) => p.caixa('metal', x + a, y0, z + b, x + c, y1, z + d, k, { ch }); V(-0.55, 0, -0.4, 0.55, 0.09, 0.4, '#1b1f22'); V(-0.53, 0.09, -0.38, 0.53, 1, 0.38, '#4a555c', 0.02); V(-0.6, 1, -0.45, 0.6, 1.08, 0.45, '#a8432a', 0.02); for (const s of [-1, 1]) { V(s > 0 ? 0.03 : -0.5, 0.14, 0.37, s > 0 ? 0.5 : -0.03, 0.95, 0.395, '#56626a', 0.01); V(s * 0.1 - 0.012, 0.5, 0.39, s * 0.1 + 0.012, 0.66, 0.425, '#c7c9c6', 0.005); for (let i = 0; i < 6; i++) V(s * 0.27 - 0.17, 0.2 + i * 0.04, 0.393, s * 0.27 + 0.17, 0.215 + i * 0.04, 0.402, '#14181b', 0.002); }
    V(-0.5, 1.13, -0.07, 0.5, 1.71, 0.02, '#1d2226', 0.018); V(-0.08, 1.06, -0.06, 0.08, 1.2, 0.0, '#14181b'); V(-0.38, 1.08, 0.12, 0.38, 1.105, 0.38, '#15191c', 0.008); for (let i = 0; i < 4; i++) for (let j = 0; j < 12; j++) p.fino++, p.perto++, V(-0.35 + j * 0.0585, 1.103, 0.145 + i * 0.055, -0.302 + j * 0.0585, 1.116, 0.19 + i * 0.055, i === 3 && j > 9 ? '#a8432a' : '#33393d', 0.003), p.fino--, p.perto--; p.torno('metal', x + 0.42, 1.08, z - 0.25, [[0.05, 0], [0.05, 0.05], [0.026, 0.07], [0.022, 2.5], [0, 2.5]], '#7d878d', 10);
    p.cano('metal', [[x - 0.3, 1.2, z - 0.07], [x - 0.3, 1.12, z - 0.2], [x - 0.2, 1.09, z - 0.36], [x - 0.2, 0.6, z - 0.42], [x - 0.2, 0.02, z - 0.44]], 0.014, '#101214', 6);
  }
}

export function montaCenario(map, material, adesivos) {
  const c = new Cenario(map), { p } = c, T = map.theme; c.adesivos = adesivos; p.semSombra(() => c.piso());
  map.rects('#').forEach((r, k) => c.predio(r, k));
  map.rects('C').forEach((r, k) => { c.marca(r, 2.6, T.tall === 'conteiner' ? CONT[k % CONT.length] : T.tall === 'vagao' ? '#6b5a48' : '#a08058'); if (T.tall === 'vagao') return c.vagao(r, k); if (T.tall === 'barraca') return c.barraca(r, k); const w = r.x1 - r.x0, d = r.z1 - r.z0, n = Math.round(Math.min(w, d) / 2); for (let i = 0; i < n; i++) if (w >= d) c.conteiner(r.x0, r.z0 + (d * i) / n, r.x1, r.z0 + (d * (i + 1)) / n, k * 2 + i); else c.conteiner(r.x0 + (w * i) / n, r.z0, r.x0 + (w * (i + 1)) / n, r.z1, k * 2 + i); });
  map.rects('c').forEach((r) => { c.marca(r, 0.8, T.low === 'caixote' ? '#a58358' : '#58703f'); for (let x = r.x0; x < r.x1; x += C) for (let z = r.z0; z < r.z1; z += C) T.low === 'caixote' ? c.caixote(x + 1, z + 1) : c.canteiro(x + 1, z + 1); });
  map.rects('w').forEach((r) => { c.marca(r, 1.05, '#d8ccb6'); c.mureta(r); });
  map.rects('E').forEach((r) => { c.marca(r, ALTO.E, '#a49c8e'); c.tablado(r); }); map.rects('_').forEach((r) => { const [mt, ct] = c.estilo(); p.em(1, r.x0, 0.8); c.lajota(r, 0, LAJE, mt, ct, 0.018); });
  for (const q of map.planta.pecas) { c.marca(q, q.alt * 0.45, '#9a9488'); q.tipo === 'escada' ? c.escada(q) : c.rampa(q); } for (const q of map.planta.portas) c.batente(q);
  if (T.wall === 'casario') c.chafariz(map.rects('p')[0]); else map.rects('p').forEach((r, i) => (map.horda ? c.poste(r, i) : c.coluna(r, i))); map.janelas.forEach((J, i) => c.janela(J, i));
  c.alto(); for (const k in map.sites) c.terminal(map.sites[k]);
  const f = new Pecas(); fundo[map.id](f, map, map.random);
  return { malhas: p.malhas(material), longe: f.malhas(material, 1e6).map((m) => { m.castShadow = false; m.userData.fundo = true; return m; }), H: c.H, cor: c.cor, paredes: p.paredes || [] };
}
