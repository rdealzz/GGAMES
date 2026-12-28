import * as THREE from 'three';
import { rng } from './util.js';

export function canvasTexture(w, hh, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = hh;
  draw(c.getContext('2d'), w, hh);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function speckle(ctx, w, hh, count, alpha, seed = 1, size = 2) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = r() > 0.5 ? `rgba(255,255,255,${alpha * r()})` : `rgba(0,0,0,${alpha * r()})`;
    const s = 1 + r() * size;
    ctx.fillRect(r() * w, r() * hh, s, s);
  }
}

// Relevo a partir de um desenho em tons de cinza (claro = alto)
export function reliefTexture(w, hh, draw, strength = 2) {
  const c = document.createElement('canvas');
  c.width = w; c.height = hh;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#808080'; x.fillRect(0, 0, w, hh);
  draw(x, w, hh);
  const s = x.getImageData(0, 0, w, hh).data, out = new Uint8Array(w * hh * 4), H = (i, j) => s[(((j + hh) % hh) * w + ((i + w) % w)) * 4] / 255;
  for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
    const dx = (H(i - 1, j) - H(i + 1, j)) * strength, dy = (H(i, j + 1) - H(i, j - 1)) * strength, l = Math.hypot(dx, dy, 1), k = ((hh - 1 - j) * w + i) * 4;
    out[k] = (dx / l * 0.5 + 0.5) * 255; out[k + 1] = (-dy / l * -0.5 + 0.5) * 255; out[k + 2] = (1 / l * 0.5 + 0.5) * 255; out[k + 3] = 255;
  }
  const t = new THREE.DataTexture(out, w, hh);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
