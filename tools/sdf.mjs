// Ferramentas de escultura: formas descritas por distância (SDF) viram malha lisa.
export const V = (x, y, z) => [x, y, z];
const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
// Cápsula que afina de r1 para r2
export const cone = (a, b, r1, r2 = r1) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = cl((px * dx + py * dy + pz * dz) / L, 0, 1); return len(px - dx * t, py - dy * t, pz - dz * t) - (r1 + (r2 - r1) * t); };
};
export const ell = (c, r) => (x, y, z) => { const px = x - c[0], py = y - c[1], pz = z - c[2], k0 = len(px / r[0], py / r[1], pz / r[2]), k1 = len(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2])); return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1; };
// Caixa arredondada, com rotação opcional [rx, ry, rz]
export const box = (c, h, r, rot) => {
  let m = null;
  if (rot) { const [a, b, g] = rot, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g); m = [cb * cg, -cb * sg, sb, sa * sb * cg + ca * sg, -sa * sb * sg + ca * cg, -sa * cb, -ca * sb * cg + sa * sg, ca * sb * sg + sa * cg, ca * cb]; }
  return (x, y, z) => {
    let px = x - c[0], py = y - c[1], pz = z - c[2];
    if (m) [px, py, pz] = [m[0] * px + m[3] * py + m[6] * pz, m[1] * px + m[4] * py + m[7] * pz, m[2] * px + m[5] * py + m[8] * pz];
    const qx = Math.abs(px) - h[0] + r, qy = Math.abs(py) - h[1] + r, qz = Math.abs(pz) - h[2] + r;
    return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
};
export const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
export const shell = (f, t) => (x, y, z) => Math.abs(f(x, y, z)) - t;
export const cut = (f, g, k = 0.004) => (x, y, z) => -smin(-f(x, y, z), g(x, y, z), k); // f menos g
export const both = (f, g, k = 0.004) => (x, y, z) => -smin(-f(x, y, z), -g(x, y, z), k);
export const plane = (n, d) => { const l = len(...n); return (x, y, z) => (x * n[0] + y * n[1] + z * n[2]) / l - d; };
export const mirror = (p) => ({ ...p, f: (x, y, z) => p.f(-x, y, z), bone: p.bone?.replace('L', 'R') });

const hs = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hs(i, j, k), hs(i + 1, j, k), u), l(hs(i, j + 1, k), hs(i + 1, j + 1, k), u), v), l(l(hs(i, j, k + 1), hs(i + 1, j, k + 1), u), l(hs(i, j + 1, k + 1), hs(i + 1, j + 1, k + 1), u), v), w);
}
export const fold = (n) => 1 - Math.abs(n * 2 - 1); // vinco de tecido

export function field(layer) {
  const { prims, disp } = layer;
  return (x, y, z) => { let d = 1e9; for (const p of prims) d = smin(d, p.f(x, y, z), p.k ?? layer.k ?? 0); return disp ? d + disp(x, y, z) : d; };
}

// Surface nets: um vértice por célula cruzada, puxado para a superfície exata.
export function polygonize(layer, cell, lo, hi) {
  const f = field(layer), n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = n;
  const g = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k), B = 4;
  // Pula blocos longe da superfície
  g.fill(1);
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + B / 2) * cell, lo[1] + (j + B / 2) * cell, lo[2] + (k + B / 2) * cell);
    const far = Math.abs(c) > cell * B * 1.6 + 0.012;
    for (let c2 = k; c2 < Math.min(nz, k + B); c2++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) g[id(a, b, c2)] = far ? c : f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c2 * cell);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const nrm = (x, y, z) => { const e = cell * 0.35, a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = len(a, b, c) || 1; return [a / l, b / l, c / l]; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = []; let m = 0;
    for (let q = 0; q < 8; q++) { c[q] = g[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m++; }
    if (!m || m === 8) continue;
    let sx = 0, sy = 0, sz = 0, s = 0;
    for (let q = 0; q < 8; q++) for (const b of [1, 2, 4]) { if (q & b) continue; const r = q | b; if (c[q] < 0 === c[r] < 0) continue; const t = c[q] / (c[q] - c[r]); sx += (q & 1) + (b === 1 ? t : 0); sy += ((q >> 1) & 1) + (b === 2 ? t : 0); sz += (q >> 2) + (b === 4 ? t : 0); s++; }
    let x = lo[0] + (i + sx / s) * cell, y = lo[1] + (j + sy / s) * cell, z = lo[2] + (k + sz / s) * cell;
    for (let it = 0; it < 2; it++) { const d = cl(f(x, y, z), -cell * 0.5, cell * 0.5), v = nrm(x, y, z); x -= v[0] * d; y -= v[1] * d; z -= v[2] * d; }
    vid[id(i, j, k)] = pos.length / 3; pos.push(x, y, z);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = g[id(i, j, k)] < 0;
    if (a !== g[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !a);
    if (a !== g[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !a);
    if (a !== g[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !a);
  }
  const normal = []; for (let i = 0; i < pos.length; i += 3) normal.push(...nrm(pos[i], pos[i + 1], pos[i + 2]));
  return { pos, normal, idx };
}

// Material e osso de cada vértice vêm da forma mais próxima.
export function build(layers, bones) {
  const all = layers.map(field), out = { pos: [], normal: [], idx: [], mat: [], ao: [], si: [], sw: [], cor: [] };
  const names = bones ? Object.keys(bones) : [];
  const segs = names.map((n) => cone(bones[n].a, bones[n].b, 0));
  for (const L of layers) {
    const m = polygonize(L, L.cell, L.lo, L.hi), base = out.pos.length / 3;
    for (let i = 0; i < m.pos.length; i += 3) {
      const [x, y, z] = m.pos.slice(i, i + 3), [a, b, c] = m.normal.slice(i, i + 3);
      let best = null, bd = 1e9;
      for (const p of L.prims) { const d = p.f(x, y, z); if (d < bd) { bd = d; best = p; } }
      let occ = 0; const S = L.ao ?? 0.09;
      for (let s = 1; s <= 5; s++) { const h = (s / 5) * S; let d = 1e9; for (const f of all) d = Math.min(d, f(x + a * h, y + b * h, z + c * h)); occ += Math.max(0, h - d) / h / 5; }
      out.ao.push(Math.max(0.12, 1 - occ * 1.05));
      out.mat.push(L.paint?.(x, y, z, best.mat ?? L.mat) ?? best.mat ?? L.mat);
      if (L.cor) out.cor.push(...L.cor(x, y, z, [a, b, c]));
      if (bones) {
        let w = L.pesos?.(x, y, z, best);
        if (w) w = w.sort((p, q) => q[1] - p[1]).slice(0, 4);
        else if (best.bone) w = [[names.indexOf(best.bone), 1]];
        else { w = (best.bones || names).map((n) => { const q = names.indexOf(n); return [q, 1 / Math.pow(segs[q](x, y, z) + 0.012, best.sharp ?? 5)]; }).sort((p, q) => q[1] - p[1]).slice(0, 4); }
        const t = w.reduce((s, e) => s + e[1], 0); while (w.length < 4) w.push([0, 0]);
        for (const e of w) { out.si.push(e[0]); out.sw.push(e[1] / t); }
      }
    }
    for (const v of m.pos) out.pos.push(v);
    for (const v of m.normal) out.normal.push(v);
    for (const v of m.idx) out.idx.push(v + base);
  }
  return out;
}

// Grava compactado: posição em 16 bits, o resto em 8.
export function pack(meshes, fino = false) { // fino: normais em 16 bits, para lataria que reflete

  const parts = [], head = {}; let off = 0;
  const add = (t) => { const b = Buffer.from(t.buffer, t.byteOffset, t.byteLength), pad = (4 - (b.length % 4)) % 4, o = off; parts.push(b, Buffer.alloc(pad)); off += b.length + pad; return o; };
  for (const [name, m] of Object.entries(meshes)) {
    const n = m.pos.length / 3; let R = 0; for (const v of m.pos) R = Math.max(R, Math.abs(v));
    head[name] = { n, tri: m.idx.length, R, pos: add(Int16Array.from(m.pos, (v) => (fino ? Math.round((v / R) * 8191) * 4 : Math.round((v / R) * 32767)))), fino, nrm: add(fino ? Int16Array.from(m.normal, (v) => Math.round(v * 2047) * 16) : Int8Array.from(m.normal, (v) => Math.round(v * 127))), mat: add(Uint8Array.from(m.mat)), ao: add(Uint8Array.from(m.ao, (v) => v * 255)), idx: add(n > 65535 ? Uint32Array.from(m.idx) : Uint16Array.from(m.idx)) };
    if (m.si.length) { head[name].si = add(Uint8Array.from(m.si)); head[name].sw = add(Uint8Array.from(m.sw, (v) => Math.round(v * 255))); }
  }
  let j = Buffer.from(JSON.stringify(head)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
  const h = Buffer.alloc(4); h.writeUInt32LE(j.length);
  return Buffer.concat([h, j, ...parts]);
}
