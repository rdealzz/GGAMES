import * as THREE from 'three';
import { buildGun } from '../weapons/models.js';
import { KNIVES } from '../weapons/skins.js';
import { WEAPONS } from '../weapons/weapons.js';

// Silhuetas do menu de compra e da lista de abates: cada arma fotografada de lado, uma vez só, e reduzida ao contorno.
// Finos riscos vazados marcam as peças, para dar para reconhecer qual é. Viram máscara de CSS: a cor é a do texto.
const W = 640, H = 220, FORA = new Set(['gravura', 'lente', 'ponto', 'glow', 'glass']);
const EQUIPA = { // desenhos de 64 × 44
  colete: 'M20 3c1 5 4 8 12 8s11-3 12-8l7 2c0 6 1 11 4 14v21a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V19c3-3 4-8 4-14Zm-6 21v8h16v-8Zm20 0v8h16v-8ZM14 34.500v5h16v-5Zm20 0v5h16v-5Z',
  capacete: 'M10 6c.7 4 3 6 8.500 6S26 10 27 6l5 1.500c0 4.500 1 8.500 3 10.500v21a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V18c2-2 3-6 3-10.500ZM6 24v6h11v-6Zm14 0v6h11v-6ZM6 33v4.500h11V33Zm14 0v4.500h11V33ZM37 22C36 11 41 5 49 5s13 6 13 17l2 4-6 1c-1-3-2.500-4.500-5-4.500h-7c-3 0-4.500 2-5 6.500l-5-1Zm5 8h1.800c0 5 2 8 5.700 8s6-3 6.200-8h1.800c-.2 6.500-3 10-8 10s-7.500-3.500-7.500-10Z',
  granada: 'M27 3h11v3h6l4 14-3 1-4-11h-3v3c7 2 11 7 11 13 0 9-7 15-16 15s-16-6-16-15c0-6 4-11 10-13Zm-7 19h7v-5c-4 1-6 3-7 5Zm9-5v5h7v-5Zm9 0v5h7c-1-2-3-4-7-5ZM19 24v6h8v-6Zm10 0v6h7v-6Zm9 0v6h8v-6ZM20 32c1 3 4 5 7 6v-6Zm9 0v6.500h7V32Zm9 0v6c3-1 6-3 7-6Z',
  cabeca: 'M32 3c10 0 16 7 16 17 0 6-2 9-2 13l-7 1v6H25v-6l-7-1c0-4-2-7-2-13C16 10 22 3 32 3Zm-7 15a4 4 0 1 0 .01 0Zm14 0a4 4 0 1 0 .01 0Z',
  fumaca: 'M26 3h11v3h7l3 15-3 .6-3-11.600h-4v3h4v28a2 2 0 0 1-2 2H25a2 2 0 0 1-2-2V13h3Zm-1 15v2.500h14V18Zm0 5v9h14v-9Zm0 11.500V37h14v-2.500Z',
};
const pronta = {}; let folha = null;
const guarda = (id, url) => { if (pronta[id]) return; pronta[id] = 1; folha ??= document.head.appendChild(document.createElement('style')); folha.append(`.sil-${id}{--s:url("${url}")}`); };

export function silhuetas(r) {
  for (const [id, d] of Object.entries(EQUIPA)) guarda(id, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 44"><path fill-rule="evenodd" d="${d}"/></svg>`)}`);
  const lista = [...Object.keys(WEAPONS).filter((id) => id !== 'faca').map((id) => [id]), ...Object.keys(KNIVES).map((k) => ['faca', k])].filter(([id, k]) => !pronta[k || id]); if (!lista.length) return;
  const alvo = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), cena = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 4), px = new Uint8Array(W * H * 4), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H;
  // Cor = direção da superfície e distância: onde uma das duas salta, há uma quina
  cena.overrideMaterial = new THREE.ShaderMaterial({ side: 2, vertexShader: 'varying vec3 n;varying float d;void main(){n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);d=-p.z;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n;varying float d;void main(){vec3 m=normalize(n);gl_FragColor=vec4(m.x*.5+.5,m.y*.5+.5,fract((d-1.9)*4.),1.);}' });
  const antes = r.getRenderTarget(), cor = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(), v = new THREE.Vector3(), t = new THREE.Vector3(); r.setClearColor(0, 0);
  for (const [id, k] of lista) {
    const g = buildGun(id, false, { knife: k }); g.traverse((o) => { if (o.isMesh && FORA.has(o.userData.tipo)) o.visible = false; });
    if (k) g.rotation.x = -Math.PI / 2 + (k === 'garra' ? -0.5 : 0.42); cena.add(g); g.updateMatrixWorld(true); const b = new THREE.Box3(); g.traverse((o) => { if (o.isMesh && o.visible) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } }); b.getCenter(v); b.getSize(t);
    const e = Math.max(t.z / W, t.y / H) * 0.515; Object.assign(cam, { left: -W * e, right: W * e, top: H * e, bottom: -H * e }); cam.position.set(v.x - 2, v.y, v.z); cam.lookAt(v); cam.updateProjectionMatrix(); // cano para a esquerda
    r.setRenderTarget(alvo); r.clear(); r.render(cena, cam); r.readRenderTargetPixels(alvo, 0, 0, W, H, px); cena.remove(g);
    const im = x.createImageData(W, H), o = im.data;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const p = ((H - 1 - j) * W + i) * 4, q = (j * W + i) * 4 + 3; o[q] = px[p + 3]; if (px[p + 3] < 250 || i > W - 2 || j < 1) continue;
      let m = 0; for (const s of [4, W * 4]) if (px[p + s + 3] > 250) { const z = Math.abs(px[p + s + 2] - px[p + 2]); m = Math.max(m, (Math.abs(px[p + s] - px[p]) + Math.abs(px[p + s + 1] - px[p + 1])) / 150, Math.min(z, 255 - z) / 9); }
      o[q] = 255 * (1 - 0.5 * Math.min(1, Math.max(0, m - 0.35) * 1.4));
    }
    // Corta a sobra em volta do contorno, para o ícone encostar certinho onde for posto
    let i0 = W, i1 = 0, j0 = H, j1 = 0; for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) if (o[(j * W + i) * 4 + 3]) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    c.width = i1 - i0 + 6; c.height = j1 - j0 + 6; x.putImageData(im, 3 - i0, 3 - j0); guarda(k || id, c.toDataURL());
  }
  r.setRenderTarget(antes); r.setClearColor(cor, a); alvo.dispose(); cena.overrideMaterial.dispose();
}
/** Um ícone na cor do texto. A faca muda conforme o modelo */
export const icone = (id, faca) => `<i class="u-sil sil-${id === 'faca' ? faca || 'tatica' : id}"></i>`;
