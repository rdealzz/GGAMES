import * as THREE from 'three';
import { canvasTexture, reliefTexture, speckle } from '../../shared/textures.js';
import { rng } from '../../shared/util.js';

// Superfícies do cenário: cada uma tem cor e relevo. Criadas só quando um mapa pede.
const grime = (x, w, h, seed, top = 0.25, base = 0.5) => {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, `rgba(50,42,36,${top})`); g.addColorStop(0.14, 'rgba(50,42,36,0)'); g.addColorStop(0.78, 'rgba(50,42,36,0)'); g.addColorStop(1, `rgba(44,36,30,${base})`);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < 34; i++) { const a = r() * w, l = 40 + r() * 300, k = x.createLinearGradient(0, 0, 0, l); k.addColorStop(0, `rgba(58,48,40,${0.08 + r() * 0.16})`); k.addColorStop(1, 'rgba(58,48,40,0)'); x.fillStyle = k; x.fillRect(a, 0, 1 + r() * 8, l); }
};
const blotch = (x, w, h, seed, n, c, a) => { const r = rng(seed); for (let i = 0; i < n; i++) { const p = r() * w, q = r() * h, s = 20 + r() * 110, g = x.createRadialGradient(p, q, 0, p, q, s); g.addColorStop(0, `rgba(${c},${a * r()})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(p - s, q - s, s * 2, s * 2); } };
const bricks = (x, w, h, fn) => { const r = rng(5), rows = 16, bw = w / 8, bh = h / rows; for (let j = 0; j < rows; j++) for (let i = -1; i < 8; i++) fn(i * bw + (j % 2 ? bw / 2 : 0), j * bh, bw, bh, r()); };
const stones = (() => { let l; return (S) => { if (l) return l; const r = rng(17); l = []; const n = 14; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) l.push([((i + 0.5 + (r() - 0.5) * 0.42 + (j % 2) * 0.5) / n) * S, ((j + 0.5 + (r() - 0.5) * 0.42) / n) * S, (S / n) * (0.47 + r() * 0.07), (S / n) * (0.45 + r() * 0.07), r() * 0.8 - 0.4, r()]); return l; }; })();
const eachStone = (x, S, f) => { for (const [a, b, rx, ry, t, k] of stones(S)) for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (a + ox < -60 || a + ox > S + 60 || b + oy < -60 || b + oy > S + 60) continue; x.beginPath(); x.ellipse(a + ox, b + oy, rx, ry, t, 0, 7); f(k, a + ox, b + oy, rx); } };

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true, ...o });
const plaster = (seed) => () => std({
  map: canvasTexture(1024, 1024, (x, w, h) => { x.fillStyle = '#ececec'; x.fillRect(0, 0, w, h); blotch(x, w, h, seed, 60, '120,110,100', 0.18); blotch(x, w, h, seed + 1, 40, '255,255,255', 0.3); speckle(x, w, h, 24000, 0.08, seed, 2); grime(x, w, h, seed); }),
  normalMap: reliefTexture(512, 512, (x, w, h) => { blotch(x, w, h, seed, 90, '255,255,255', 0.25); blotch(x, w, h, seed + 4, 90, '0,0,0', 0.25); speckle(x, w, h, 26000, 0.2, seed + 2, 2); const r = rng(seed); x.strokeStyle = 'rgba(0,0,0,.5)'; for (let i = 0; i < 7; i++) { let a = r() * w, b = r() * h; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 9; k++) x.lineTo((a += r() * 40 - 20), (b += r() * 34)); x.stroke(); } }, 2.2),
});
const MAKE = {
  reboco: plaster(2), casario: plaster(9),
  tijolo: () => std({
    map: canvasTexture(1024, 1024, (x, w, h) => { x.fillStyle = '#8b8580'; x.fillRect(0, 0, w, h); bricks(x, w, h, (a, b, bw, bh, k) => { const v = 175 + k * 80; x.fillStyle = `rgb(${v},${v * 0.96},${v * 0.93})`; x.fillRect(a + 3, b + 3, bw - 6, bh - 6); }); speckle(x, w, h, 30000, 0.16, 3, 2); grime(x, w, h, 6, 0.3, 0.6); }),
    normalMap: reliefTexture(1024, 1024, (x, w, h) => { x.fillStyle = '#404040'; x.fillRect(0, 0, w, h); bricks(x, w, h, (a, b, bw, bh, k) => { const v = 170 + k * 50; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(a + 4, b + 4, bw - 8, bh - 8); }); speckle(x, w, h, 40000, 0.3, 4, 2); }, 2.4), roughness: 0.92,
  }),
  concreto: () => std({
    vertexColors: false,
    map: canvasTexture(1024, 1024, (x, w, h) => { x.fillStyle = '#9b9286'; x.fillRect(0, 0, w, h); const r = rng(9); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(${r() > 0.5 ? '255,250,235' : '50,45,40'},${r() * 0.12})`; x.fillRect(i * 256, j * 256, 256, 256); } blotch(x, w, h, 4, 40, '40,34,30', 0.34); speckle(x, w, h, 70000, 0.16, 6, 2); x.strokeStyle = 'rgba(44,40,36,.75)'; x.lineWidth = 5; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, h); x.moveTo(0, i * 256); x.lineTo(w, i * 256); x.stroke(); } }),
    normalMap: reliefTexture(1024, 1024, (x, w, h) => { speckle(x, w, h, 90000, 0.32, 6, 2); x.strokeStyle = '#202020'; x.lineWidth = 6; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, h); x.moveTo(0, i * 256); x.lineTo(w, i * 256); x.stroke(); } const r = rng(2); x.lineWidth = 2; for (let i = 0; i < 9; i++) { let a = r() * w, b = r() * h; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 14; k++) x.lineTo((a += r() * 50 - 25), (b += r() * 40 - 12)); x.stroke(); } }, 2.2),
  }),
  pedra: () => std({
    vertexColors: false, roughness: 0.78,
    map: canvasTexture(1024, 1024, (x, S) => { x.fillStyle = '#6a5d4f'; x.fillRect(0, 0, S, S); speckle(x, S, S, 30000, 0.3, 3, 2); eachStone(x, S, (k) => { const v = 150 + k * 70; x.fillStyle = `rgb(${v},${v * 0.94},${v * 0.85})`; x.fill(); }); blotch(x, S, S, 8, 40, '40,34,28', 0.3); speckle(x, S, S, 60000, 0.16, 5, 2); }),
    normalMap: reliefTexture(1024, 1024, (x, S) => { x.fillStyle = '#181818'; x.fillRect(0, 0, S, S); eachStone(x, S, (k, a, b, r) => { const g = x.createRadialGradient(a, b, r * 0.2, a, b, r * 1.05); g.addColorStop(0, '#e8e8e8'); g.addColorStop(0.6, '#cfcfcf'); g.addColorStop(1, '#3a3a3a'); x.fillStyle = g; x.fill(); }); speckle(x, S, S, 50000, 0.12, 5, 2); }, 3.4),
  }),
  patio: () => std({
    vertexColors: false, roughness: 0.55,
    map: canvasTexture(1024, 1024, (x, w, h) => { x.fillStyle = '#5c5d61'; x.fillRect(0, 0, w, h); blotch(x, w, h, 14, 50, '20,20,24', 0.5); speckle(x, w, h, 80000, 0.2, 6, 2); x.strokeStyle = 'rgba(20,20,22,.8)'; x.lineWidth = 4; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo((i * w) / 6, 0); x.lineTo((i * w) / 6, h); x.moveTo(0, (i * h) / 6); x.lineTo(w, (i * h) / 6); x.stroke(); } }),
    roughnessMap: (() => { const t = canvasTexture(512, 512, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); blotch(x, w, h, 21, 26, '0,60,0', 1); blotch(x, w, h, 22, 16, '0,30,0', 1); }); t.colorSpace = THREE.NoColorSpace; return t; })(), // poças: brilham sob os holofotes
    normalMap: reliefTexture(1024, 1024, (x, w, h) => { speckle(x, w, h, 90000, 0.26, 6, 2); x.strokeStyle = '#202020'; x.lineWidth = 5; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo((i * w) / 6, 0); x.lineTo((i * w) / 6, h); x.moveTo(0, (i * h) / 6); x.lineTo(w, (i * h) / 6); x.stroke(); } }, 1.5),
  }),
  telha: () => std({
    roughness: 0.85,
    map: canvasTexture(512, 512, (x, w, h) => { const r = rng(6); for (let j = 0; j < 8; j++) for (let i = 0; i < 12; i++) { const v = 150 + r() * 90, a = (i * w) / 12, b = (j * h) / 8, g = x.createLinearGradient(a, 0, a + w / 12, 0); g.addColorStop(0, `rgb(${v * 0.35},${v * 0.3},${v * 0.28})`); g.addColorStop(0.5, `rgb(${v},${v * 0.95},${v * 0.9})`); g.addColorStop(1, `rgb(${v * 0.35},${v * 0.3},${v * 0.28})`); x.fillStyle = g; x.fillRect(a, b, w / 12 + 1, h / 8 + 1); x.fillStyle = 'rgba(20,10,6,.5)'; x.fillRect(a, b, w / 12 + 1, 6); } speckle(x, w, h, 9000, 0.2, 4, 2); }),
    normalMap: reliefTexture(512, 512, (x, w, h) => { for (let i = 0; i < 12; i++) { const a = (i * w) / 12, g = x.createLinearGradient(a, 0, a + w / 12, 0); g.addColorStop(0, '#111'); g.addColorStop(0.5, '#eee'); g.addColorStop(1, '#111'); x.fillStyle = g; x.fillRect(a, 0, w / 12 + 1, h); } for (let j = 0; j < 8; j++) { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, (j * h) / 8, w, 7); } }, 4),
  }),
  chapa: () => std({
    roughness: 0.55, metalness: 0.35,
    map: canvasTexture(512, 512, (x, w, h) => { x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, w, h); blotch(x, w, h, 5, 26, '90,50,26', 0.7); speckle(x, w, h, 9000, 0.22, 8, 3); const r = rng(12); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(110,62,32,${r() * 0.6})`; x.fillRect(r() * w, r() * h, 1 + r() * 5, 6 + r() * 60); } }),
    normalMap: reliefTexture(512, 512, (x, w, h) => { for (let i = 0; i < 16; i++) { const a = (i * w) / 16, g = x.createLinearGradient(a, 0, a + w / 16, 0); g.addColorStop(0, '#222'); g.addColorStop(0.25, '#222'); g.addColorStop(0.4, '#ddd'); g.addColorStop(0.85, '#ddd'); g.addColorStop(1, '#222'); x.fillStyle = g; x.fillRect(a, 0, w / 16 + 1, h); } }, 5),
  }),
  madeira: () => std({
    roughness: 0.82,
    map: canvasTexture(512, 512, (x, w, h) => { const r = rng(8); for (let i = 0; i < 6; i++) { const y = (i * h) / 6, v = 165 + r() * 40; x.fillStyle = `rgb(${v},${v * 0.76},${v * 0.5})`; x.fillRect(0, y, w, h / 6); for (let k = 0; k < 26; k++) { x.strokeStyle = `rgba(70,40,18,${r() * 0.35})`; const q = y + r() * (h / 6); x.beginPath(); x.moveTo(0, q); x.bezierCurveTo(w * 0.3, q + r() * 14 - 7, w * 0.6, q + r() * 14 - 7, w, q); x.stroke(); } x.fillStyle = 'rgba(30,16,8,.85)'; x.fillRect(0, y, w, 5); } speckle(x, w, h, 9000, 0.16, 5); }),
    normalMap: reliefTexture(512, 512, (x, w, h) => { const r = rng(8); for (let i = 0; i < 6; i++) { x.fillStyle = '#b0b0b0'; x.fillRect(0, (i * h) / 6, w, h / 6); x.fillStyle = '#101010'; x.fillRect(0, (i * h) / 6, w, 6); } for (let k = 0; k < 200; k++) { x.strokeStyle = `rgba(0,0,0,${r() * 0.4})`; const q = r() * h; x.beginPath(); x.moveTo(0, q); x.lineTo(w, q + r() * 10 - 5); x.stroke(); } }, 2.2),
  }),
  liso: () => std({ roughness: 0.7, normalMap: reliefTexture(256, 256, (x, w, h) => { speckle(x, w, h, 9000, 0.25, 7, 2); }, 1) }),
  vidro: () => std({ roughness: 0.08, metalness: 0.2 }),
  folha: () => std({ roughness: 0.7, side: THREE.DoubleSide }),
  luz: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
};
const made = {};
export const material = (n) => (made[n] ??= MAKE[n]());
