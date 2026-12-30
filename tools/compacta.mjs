// Grava malhas simplificadas e comprimidas com meshopt; `loadMeshes` em src/assets/malha.js abre.
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;

// alvo = fração de triângulos que sobra; erro = desvio máximo relativo ao tamanho
export function simplifica(m, alvo, erro = 0.002) {
  const pos = Float32Array.from(m.pos), nrm = Float32Array.from(m.normal), idx = Uint32Array.from(m.idx), mat = new Float32Array(m.mat.length);
  for (let i = 0; i < mat.length; i++) mat[i] = m.mat[i];
  const at = new Float32Array(mat.length * 4); for (let i = 0; i < mat.length; i++) at.set([nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2], mat[i]], i * 4);
  const [q] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, at, 4, [0.3, 0.3, 0.3, 2], null, Math.floor((idx.length * alvo) / 3) * 3, erro, []);
  return { ...m, idx: q };
}
// Armas: erro em metros; quina gasta e canto sujo contam como detalhe
export function simplificaArma(m, alvo, erro) {
  const pos = Float32Array.from(m.pos), n = pos.length / 3, at = new Float32Array(n * 5); for (let i = 0; i < n; i++) at.set([m.normal[i * 3], m.normal[i * 3 + 1], m.normal[i * 3 + 2], m.mat[i], m.ao[i]], i * 5);
  const idx = Uint32Array.from(m.idx), k = MeshoptSimplifier.getScale(pos, 3), fino = alvo > 0.1, w = fino ? [0.012, 0.012, 0.012, 0.006, 0.004] : [0.004, 0.004, 0.004, 0, 0.001], [q] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, at, 5, w, null, Math.floor((idx.length * alvo) / 3) * 3, erro / k, []);
  return { ...m, mat: m.mat.map((v) => v * 255), idx: q };
}
export function empacota(meshes, fino = false, passo = 16) {
  const head = {}, parts = []; let off = 0;
  const add = (u) => { const o = off, pad = (4 - (u.length % 4)) % 4; parts.push(Buffer.from(u), Buffer.alloc(pad)); off += u.length + pad; return [o, u.length]; };
  for (const [name, m] of Object.entries(meshes)) {
    const idx = Uint32Array.from(m.idx), [remap, n] = MeshoptEncoder.reorderMesh(idx, true, true); let R = 0; for (const v of m.pos) R = Math.max(R, Math.abs(v));
    const A = new Uint8Array(n * 8), a16 = new Int16Array(A.buffer), B = fino ? new Int16Array(n * 4) : new Int8Array(n * 4), C = m.si?.length ? new Uint8Array(n * 4) : null, D = C ? new Uint8Array(n * 4) : null, E = m.cor?.length ? new Uint8Array(n * 4) : null;
    remap.forEach((t, i) => {
      if (t === 0xffffffff) return;
      for (let k = 0; k < 3; k++) { a16[t * 4 + k] = Math.round((m.pos[i * 3 + k] / R) * 32767); B[t * 4 + k] = Math.round(m.normal[i * 3 + k] * (fino ? Math.floor(32752 / passo) : 127)) * (fino ? passo : 1); }
      A[t * 8 + 6] = m.mat[i]; A[t * 8 + 7] = m.ao[i] * 255;
      if (E) for (let k = 0; k < 4; k++) E[t * 4 + k] = m.cor[i * 4 + k];
      if (C) for (let k = 0; k < 4; k++) { D[t * 4 + k] = Math.round(m.sw[i * 4 + k] * 31) * 8.2; C[t * 4 + k] = D[t * 4 + k] ? m.si[i * 4 + k] : 0; }
    });
    const V = (x, s) => add(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(x.buffer), n, s)), h = (head[name] = { v2: 1, n, tri: idx.length, R, fino, a: V(A, 8), b: V(B, fino ? 8 : 4) });
    if (C) { h.c = V(C, 4); h.d = V(D, 4); }
    if (E) h.e = V(E, 4);
    h.i = add(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), idx.length, 4));
  }
  let j = Buffer.from(JSON.stringify(head)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
  const h = Buffer.alloc(4); h.writeUInt32LE(j.length);
  return gzipSync(Buffer.concat([h, j, ...parts]), { level: 9 });
}
