import * as THREE from 'three';
import { rng } from '../../shared/util.js';
import { FORMAS, curva } from './formas.js';
import { U } from './ceu.js';

// Pele dos aviões: chapas, rebites e tampas desenhados por cima da forma, camuflagem, números e desgaste.
// O desenho das chapas é visto de cima (asas e dorso) e de lado (nariz e caudas); o shader escolhe pela direção da pele.

/** modo: 0 dois tons, 1 manchas macias, 2 lascas retas, 3 faixas. det: cor da faixa da cauda */
export const PINTURAS = [
  { id: 'padrao', nome: 'Cinza de convés', cor: ['#8d979f', '#79848d', '#b4bcc1'], det: '#1f3a5c', modo: 0, preco: 0 },
  { id: 'veterano', nome: 'Veterano', cor: ['#7e8a93', '#69757e', '#aab3b8'], det: '#b3271e', modo: 0, cauda: 1, preco: 0 },
  { id: 'cerrado', nome: 'Cerrado', cor: ['#5d6b45', '#8a7650', '#9aa3a3'], det: '#e0b23a', modo: 1, preco: 10 },
  { id: 'agulha', nome: 'Azul de escola', cor: ['#38577a', '#8fa9bd', '#a9b8c2'], det: '#f0efe6', modo: 2, preco: 25 },
  { id: 'duna', nome: 'Duna', cor: ['#b48c5e', '#8a6242', '#c5b69c'], det: '#2b2a28', modo: 2, preco: 40 },
  { id: 'noturno', nome: 'Meia-noite', cor: ['#1d2126', '#262c33', '#1a1d21'], det: '#e23b2a', modo: 0, cauda: 1, preco: 60 },
  { id: 'esquadrilha', nome: 'Esquadrilha', cor: ['#0f5b38', '#0f5b38', '#f1efe4'], det: '#f3c515', modo: 3, brilho: 1, preco: 90 },
  { id: 'ouro', nome: 'Ás dos ases', cor: ['#c79a3b', '#a87a24', '#d9bd72'], det: '#17181a', modo: 3, brilho: 1, metal: 1, preco: 150 },
];
export const INIMIGOS = {
  abutre: { cor: ['#51697f', '#2f4558', '#8ea1ae'], det: '#c8281e', modo: 1, inimigo: 1 }, abutre2: { cor: ['#6e6a58', '#3f4136', '#90918a'], det: '#c8281e', modo: 2, inimigo: 1 },
  sombra: { cor: ['#23262b', '#2f343b', '#1c1f23'], det: '#d4261b', modo: 2, inimigo: 1 }, baleia: { cor: ['#7f8b8f', '#6b777c', '#a5aeb0'], det: '#c8281e', modo: 0, inimigo: 1 }, instrutor: { cor: ['#3f5f86', '#90acc4', '#9fb3c2'], det: '#f2f0e6', modo: 2 }, ala: { cor: ['#87929b', '#737e87', '#b0b8bd'], det: '#e0a32a', modo: 0, cauda: 1 },
};

const chapas = {};
/** Chapas de um avião: R = junta, G = relevo e sujeira, B = preto fosco, A = 1 */
export function chapaDe(id) {
  if (chapas[id]) return chapas[id]; const c = FORMAS[id], W = 2048, z0 = -c.comp / 2 - 1.2, S = W / (c.comp + 2.4), ht = Math.ceil((c.meia + 0.2) * S), hs = Math.ceil((c.altura - c.baixo + 0.4) * S), H = ht + hs, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d', { willReadFrequently: true }), r = rng(id.length * 977 + c.comp * 31), X = (z) => (z - z0) * S, Y = (v) => v * S, Q = (y) => ht + (y - c.baixo + 0.2) * S, corpo = curva(c.corpo), e = c.comp > 30 ? 2.4 : 1;
  x.fillStyle = 'rgb(255,128,0)'; x.fillRect(0, 0, W, H); x.lineCap = 'butt';
  const linha = (pts, w = 1.6, cor = 'rgb(60,96,0)') => { x.strokeStyle = cor; x.lineWidth = w; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
  const rebites = (a, b, d = 0.085) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / (d * S)); x.fillStyle = 'rgb(214,164,0)'; for (let i = 1; i < n; i++) { const t = i / n; x.fillRect(a[0] + (b[0] - a[0]) * t - 0.9, a[1] + (b[1] - a[1]) * t - 0.9, 1.8, 1.8); } };
  const tampa = (u, v, w, h) => { x.strokeStyle = 'rgb(80,104,0)'; x.lineWidth = 1.3; x.beginPath(); x.roundRect(u, v, w, h, Math.min(w, h) * 0.22); x.stroke(); x.fillStyle = `rgba(255,${(118 + r() * 24) | 0},0,.6)`; x.fill(); x.fillStyle = 'rgb(190,90,0)'; for (const [a, b] of [[0.1, 0.12], [0.9, 0.12], [0.1, 0.88], [0.9, 0.88], [0.5, 0.1], [0.5, 0.9]]) x.fillRect(u + w * a - 1, v + h * b - 1, 2, 2); };
  // Chapas do corpo, com tom levemente diferente entre elas
  const cortes = []; for (let z = c.corpo[0][0] + c.comp * 0.105; z < c.corpo.at(-1)[0]; z += (0.55 + r() * 0.75) * e) cortes.push(z);
  for (let i = 0; i < cortes.length - 1; i++) for (const [a, b] of [[0, 0.35], [0.35, 0.8], [0.8, 1.5], [1.5, 2.2]]) { x.fillStyle = `rgba(255,${(112 + r() * 32) | 0},0,1)`; x.fillRect(X(cortes[i]), Y(a * e), X(cortes[i + 1]) - X(cortes[i]), Y((b - a) * e)); x.fillStyle = `rgba(255,${(112 + r() * 32) | 0},0,1)`; x.fillRect(X(cortes[i]), Q(a * 1.1 - 0.9), X(cortes[i + 1]) - X(cortes[i]), 0.5 * S * e); }
  for (const z of cortes) { linha([[X(z), 0], [X(z), Y(2.3 * e)]]); linha([[X(z), ht], [X(z), H]]); rebites([X(z) + 4, 0], [X(z) + 4, Y(2.3 * e)]); rebites([X(z) + 4, ht], [X(z) + 4, H]); }
  for (const f of [0.35, 0.8, 1.5]) { linha([[X(cortes[1]), Y(f * e)], [X(cortes.at(-1)), Y(f * e * 1.05)]]); rebites([X(cortes[1]), Y(f * e) + 4], [X(cortes.at(-1)), Y(f * e * 1.05) + 4]); } for (const y of [-0.55, -0.12, 0.3, 0.62]) { linha([[X(cortes[0]), Q(y * e)], [X(cortes.at(-1)), Q((y + 0.06) * e)]]); rebites([X(cortes[0]), Q(y * e) + 4], [X(cortes.at(-1)), Q((y + 0.06) * e) + 4]); }
  for (let i = 0; i < 46; i++) { const z = c.corpo[0][0] + c.comp * (0.14 + r() * 0.78), w = (0.18 + r() * 0.45) * S, h = (0.12 + r() * 0.24) * S; r() < 0.45 ? tampa(X(z), Y(r() * 1.7 * e), w, h) : tampa(X(z), Q((-0.8 + r() * 1.4) * e), w, h); }
  // Superfícies: contorno, dobradiças, longarinas e nervuras
  for (const a of [...c.asas, ...c.moveis]) {
    const emPe = Math.abs(a.giro) > 45, g = (a.giro * Math.PI) / 180, est = a.est, V = (s) => (emPe ? Q(a.y + Math.sin(g) * s) : Y(a.x + Math.cos(g) * s)), em = (s) => { let i = 0; while (i < est.length - 2 && s > est[i + 1][0]) i++; const p = est[i], q = est[i + 1], t = Math.max(0, Math.min(1, (s - p[0]) / (q[0] - p[0]))); return [p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; }, fim = est.at(-1)[0], P = (s, f) => { const [l, t] = em(s); return [X(l + (t - l) * f), V(s)]; };
    if (a.id === 'raiz') continue; x.save(); x.beginPath(); est.forEach((p, i) => (i ? x.lineTo(X(p[1]), V(p[0])) : x.moveTo(X(p[1]), V(p[0])))); [...est].reverse().forEach((p) => x.lineTo(X(p[2]), V(p[0]))); x.closePath(); x.fillStyle = 'rgb(255,128,0)'; x.fill(); x.clip();
    const ini = a.id === 'asa' ? 0.12 * e : 0.04; for (let s = ini, n = 0; s < fim; n++) { const d = (0.5 + r() * 0.35) * e; for (const [f0, f1] of [[0.14, 0.4], [0.4, 0.7]]) { x.fillStyle = `rgba(255,${(114 + r() * 28) | 0},0,1)`; const A = P(s, f0), B = P(s, f1), C = P(Math.min(fim, s + d), f1), E = P(Math.min(fim, s + d), f0); x.beginPath(); x.moveTo(...A); x.lineTo(...B); x.lineTo(...C); x.lineTo(...E); x.fill(); } linha([P(s, 0.14), P(s, 0.7)]); rebites(P(s, 0.14), P(s, 0.7), 0.1); s += d; }
    const L = (f, w, s0 = ini, s1 = fim) => { const p = []; for (let i = 0; i <= 16; i++) p.push(P(s0 + ((s1 - s0) * i) / 16, f)); linha(p, w); if (w < 3) rebites(p[0], p[16], 0.1); };
    if (a.id === 'asa' || a.id === 'varre') { L(0.13, 2); L(0.4, 1.4); L(0.71, 4.2); const m = fim * 0.52; linha([P(m, 0.71), P(m, 1)], 4); linha([P(fim * 0.93, 0.71), P(fim * 0.93, 1)], 3.4); linha([P(ini + 0.1, 0.71), P(ini + 0.1, 1)], 3.4); tampa(...P(fim * 0.3, 0.45), 0.35 * S * e, 0.2 * S * e); }
    else if (a.id === 'cauda') { L(0.12, 1.6); L(0.7, 4, fim * 0.12, fim * 0.8); linha([P(fim * 0.12, 0.7), P(fim * 0.12, 1)], 3.4); linha([P(fim * 0.8, 0.7), P(fim * 0.8, 1)], 3.4); L(0.4, 1.4); } else { L(0.1, 1.6); L(0.55, 1.4); }
    // borda gasta: tinta comida na frente
    x.globalCompositeOperation = 'lighter'; const p = []; for (let i = 0; i <= 20; i++) p.push(P((fim * i) / 20, 0.004)); linha(p, 5, 'rgb(0,70,0)'); x.globalCompositeOperation = 'source-over'; x.restore();
  }
  if (c.piloto) { // antirreflexo na frente do vidro
    const zv = c.vidro[0][0], zn = c.corpo[0][0] + c.comp * 0.105; x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgb(0,0,255)'; x.beginPath(); x.moveTo(X(zn), 0); x.lineTo(X(zn), Y(0.17)); x.quadraticCurveTo(X((zn + zv) / 2), Y(0.3), X(zv + 0.4), Y(0.34)); x.lineTo(X(c.vidro.at(-3)[0]), Y(0.42)); x.lineTo(X(c.vidro.at(-1)[0]), 0); x.fill(); x.globalCompositeOperation = 'source-over';
    if (c.arma) { x.fillStyle = 'rgb(20,60,0)'; for (let i = 0; i < 4; i++) x.fillRect(X(c.arma[2] + 1.4 + i * 0.12), Math.abs(c.arma[0]) < 0.3 ? Y(0.05) : Q(c.arma[1]), 0.05 * S, 0.12 * S); }
    x.fillStyle = 'rgb(90,110,0)'; x.font = '600 9px sans-serif'; for (let i = 0; i < 26; i++) x.fillText(['PERIGO', 'NÃO PISE', 'RESGATE', 'AR 5000', 'TERRA'][(r() * 5) | 0], X(c.corpo[0][0] + c.comp * (0.18 + r() * 0.7)), r() < 0.5 ? Y(0.1 + r() * 1.5) : Q(-0.5 + r() * 1));
  }
  const im = x.getImageData(0, 0, W, H).data, d = new Uint8Array(W * H * 4); d.set(im); const t = new THREE.DataTexture(d, W, H); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return (chapas[id] = { t, k: new THREE.Vector4(z0, S / W, S / H, ht / H), y: c.baixo - 0.2, z: [W, H] });
}

// Marcas: círculo da força, número, emblema da cauda e abates. Uma folha por pintura
function folha(p, num, abates) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), det = p.det;
  x.save(); x.translate(128, 128); // círculo
  if (p.inimigo) { x.fillStyle = '#eee9dd'; x.rotate(Math.PI / 4); x.fillRect(-78, -78, 156, 156); x.fillStyle = det; x.fillRect(-64, -64, 128, 128); x.fillStyle = '#eee9dd'; x.fillRect(-20, -20, 40, 40); } else { for (const [r, k] of [[116, '#f0ede2'], [104, '#1d5b3a'], [74, '#e8b923'], [44, '#20456e']]) { x.fillStyle = p.id === 'noturno' ? { 116: '#3a4048', 104: '#23282e', 74: '#5a626b', 44: '#23282e' }[r] : k; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); } }
  x.restore(); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = "italic 880 190px 'Archivo Variable', sans-serif"; x.lineWidth = 14; x.strokeStyle = '#0009'; x.fillStyle = p.inimigo ? '#eae4d6' : p.modo === 3 ? '#17181a' : p.id === 'noturno' ? '#99a2ab' : '#2a3037'; if (p.inimigo) x.strokeText(num, 400, 136); x.fillText(num, 400, 136);
  // emblema: ave de rapina em mergulho, em três traços
  x.save(); x.translate(720, 128); x.fillStyle = p.cauda ? '#f2eee2' : det; x.beginPath(); x.moveTo(-116, -70); x.quadraticCurveTo(-20, -78, 14, -8); x.quadraticCurveTo(40, -62, 118, -96); x.quadraticCurveTo(86, 4, 34, 34); x.lineTo(58, 104); x.lineTo(8, 62); x.lineTo(-38, 96); x.lineTo(-22, 34); x.quadraticCurveTo(-84, 6, -116, -70); x.fill(); x.fillStyle = p.cauda ? det : '#f2eee2'; x.beginPath(); x.moveTo(-6, 20); x.quadraticCurveTo(14, 4, 26, 24); x.lineTo(12, 48); x.closePath(); x.fill(); x.restore();
  for (let i = 0; i < Math.min(abates, 30); i++) { const X = 40 + (i % 10) * 50, Y = 300 + ((i / 10) | 0) * 62; x.save(); x.translate(X, Y); x.rotate(Math.PI / 4); x.fillStyle = '#eee9dd'; x.fillRect(-15, -15, 30, 30); x.fillStyle = '#c8281e'; x.fillRect(-11, -11, 22, 22); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Sol que chega neste avião (nuvem no caminho): um número por material */
export function pele(id, p, { num = '07', abates = 0 } = {}) {
  const f = FORMAS[id], ch = chapaDe(id), cores = p.cor.map((c) => new THREE.Color(c)), ca = f.asas.find((a) => a.id === 'cauda'), asa = f.asas.find((a) => a.id === 'asa') || f.moveis.find((a) => a.id === 'varre'), sm = f.comp > 30 ? 2.2 : 1;
  const noP = (a, s, k) => { const E = a.est; let i = 0; while (i < E.length - 2 && s > E[i + 1][0]) i++; const t = (s - E[i][0]) / (E[i + 1][0] - E[i][0]), l = E[i][1] + (E[i + 1][1] - E[i][1]) * t, q = E[i][2] + (E[i + 1][2] - E[i][2]) * t; return [l + (q - l) * k, s]; };
  const g = (ca.giro * Math.PI) / 180, h = ca.est.at(-1)[0], [ze, se] = noP(ca, h * 0.62, 0.42), [zn, sn] = noP(ca, h * 0.27, 0.5), [za, sa] = noP(asa, asa.est.at(-1)[0] * 0.6, 0.46), zc = f.vidro.at(-1)[0];
  // cada marca: centro (z, y ou |x|), meia largura e altura, pedaço da folha, 0 lado / 1 cima
  const D = [[ze, ca.y + Math.sin(g) * se, 0.55 * sm, 0.55 * sm, 0.578, 0, 0.25, 0.5, 0], [zn, ca.y + Math.sin(g) * sn, 0.62 * sm, 0.31 * sm, 0.255, 0, 0.27, 0.5, 0], [za, asa.x + sa, 0.52 * sm * 1.2, 0.52 * sm * 1.2, 0, 0, 0.25, 0.5, 1], [zc + (id === 'gaviao' ? 2.9 : 1.1) * sm, f.corpo[5][2] + 0.18, 0.3 * sm, 0.3 * sm, 0, 0, 0.25, 0.5, 0], [f.vidro[0][0] - 0.55 * sm, f.corpo[3][2] - 0.02, 0.46 * sm, 0.23 * sm, 0.255, 0, 0.27, 0.5, 0], [(f.piloto || [f.vidro[2][0]])[0] + 0.1, f.peitoril - 0.24, 0.62, 0.23, 0, 0.5, 0.5, 0.4, 0]];
  const u = { ...U, chT: { value: ch.t }, chK: { value: ch.k }, chY: { value: ch.y }, chZ: { value: new THREE.Vector2(...ch.z) }, c1: { value: cores[0] }, c2: { value: cores[1] }, c3: { value: cores[2] }, cd: { value: new THREE.Color(p.det) }, modo: { value: p.modo }, bri: { value: new THREE.Vector2(p.brilho || 0, p.metal || 0) }, maT: { value: folha(p, num, abates) }, mA: { value: D.map((d) => new THREE.Vector4(...d.slice(0, 4))) }, mB: { value: D.map((d) => new THREE.Vector4(d[4], 1 - d[5] - d[7], d[6], d[7])) }, mC: { value: D.map((d) => d[8]) }, cau: { value: new THREE.Vector4(ca.y + Math.sin(g) * h * 0.86, ca.y + Math.sin(g) * h * 0.98, p.cauda || p.modo === 3 ? 1 : 0, ca.est[1][1]) }, bocZ: { value: f.bocal.z }, bocL: { value: f.bocal.comp }, bocY: { value: f.bocal.y }, bocR: { value: f.bocal.r }, queima: { value: 0 }, sofre: { value: 0 }, solK: { value: 1 } };
  const m = new THREE.MeshPhysicalMaterial({ roughness: 1, metalness: 1, clearcoat: p.brilho ? 0.7 : 0.0, clearcoatRoughness: 0.12 }); m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 mt;varying vec2 vM;varying vec3 vO,vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=mt;vO=position;vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vM;varying vec3 vO,vON;uniform sampler2D chT,maT,nuvW;uniform vec4 chK,mA[6],mB[6],cau;uniform float bocL,bocY,bocR,chY,mC[6],modo,bocZ,queima,sofre,solK;uniform vec2 bri,chZ;uniform vec3 c1,c2,c3,cd;float gR,gM,gJ;vec2 gUV;
      float nz(vec2 p){return texture2D(nuvW,p*.013+.37).b*2.4-.7;}`)
      .replace('#include <color_fragment>', `
      { vec3 n=normalize(vON),o=vO;float id=floor(vM.x+.5),lat=1.-step(.55,abs(n.y));vec2 uv=vec2((o.z-chK.x)*chK.y,lat>.5?chK.w+(o.y-chY)*chK.z:abs(o.x)*chK.z);gUV=uv;vec4 q=texture2D(chT,uv);
        vec3 w=vec3(o.x,o.y*1.3,o.z);float b=nz(vec2(w.z*1.1+w.y*.7,w.x*1.1-w.y*.5));
        float mis=modo<.5?smoothstep(-.35,.5,b*.5+n.y*.4):modo<1.5?smoothstep(.44,.56,b+nz(w.zx*3.)*.18):modo<2.5?0.:step(abs(o.x),-1.);
        if(modo>1.5&&modo<2.5){vec2 a=vec2(w.z+w.y*.8,w.x+w.y*.35),c=floor(vec2(dot(a,vec2(.36,.17)),dot(a,vec2(-.13,.44)))+vec2(.0,.0)+.35*sin(a.yx*.9));mis=step(.5,fract(sin(dot(c,vec2(12.98,78.23)))*437.5));}
        vec3 k=mix(c1,c2,mis);float ba=modo>2.5?smoothstep(.02,-.02,n.y+.1):smoothstep(.12,-.22,n.y+(b-.5)*.12);k=mix(k,c3,ba);
        if(cau.z>.5){float f=step(cau.x,o.y+(o.z-cau.w)*.0);k=mix(k,cd,f);}else k=mix(k,cd,step(cau.x,o.y)*step(o.y,cau.y)*step(.0,o.z));
        if(modo>2.5){float f=abs(o.x)-.5-(o.z+6.)*.21;k=mix(k,cd,smoothstep(.02,.0,abs(f)-.14)*step(0.,n.y+.1));}
        gR=.50;gM=0.;gJ=1.-q.r;
        if(id<.5||id>2.5&&id<3.5){ // tinta: chapas, marcas, sujeira que escorre para trás
          if(id>2.5)k=mix(k,k*.72+vec3(.02),.6);
          for(int i=0;i<6;i++){vec4 a=mA[i];if((mC[i]>.5)!=(lat<.5))continue;if(mC[i]>.5&&n.y<0.)continue;vec2 r=lat>.5?vec2((o.z-a.x)*(n.x>0.?-1.:1.),o.y-a.y):vec2((o.z-a.x)*-1.,abs(o.x)-a.y);r/=a.zw;if(max(abs(r.x),abs(r.y))<1.){vec4 t=texture2D(maT,mB[i].xy+(r*.5+.5)*mB[i].zw);k=mix(k,t.rgb,t.a*.93);}}
          k=mix(k,vec3(.022),q.b*step(0.,n.y));gR=mix(gR,.9,q.b);
          k*=.80+.40*q.g;float su=nz(vec2(o.z*.35,(lat>.5?o.y:o.x)*5.)),g2=nz(o.zx*7.+o.y*3.);k*=1.-.22*smoothstep(.45,.95,su)*(1.-bri.x)-.10*(1.-ba)*smoothstep(.5,.9,g2)*(1.-bri.x);k*=mix(1.,.34,gJ*.9);
          k=mix(k,vec3(.03,.028,.026),smoothstep(bocZ-2.6,bocZ,o.z)*.55*step(abs(o.y),1.1)*(.6+.4*su));float ga=smoothstep(.70,.86,q.g)*(1.-bri.x);k=mix(k,vec3(.42,.43,.44),ga*.6);gM=ga*.6;
          gR=mix(gR+.12*(g2-.5)-.06*su,.28,bri.x);gM=max(gM,bri.y*.9);gR+=gJ*.25;
          float am=smoothstep(.62,.8,nz(o.zy*2.3+o.x)+sofre*.55-.28)*sofre;k=mix(k,vec3(.012),am);gR=mix(gR,.95,am);
        }else if(id<1.5){k=vec3(.016);gR=.8;}else if(id<2.5){float t=clamp((o.z-bocZ+.6)*1.2,0.,1.);k=mix(vec3(.20,.18,.165),vec3(.16,.12,.13),t)*(.8+.4*q.g);gM=.85;gR=.42+.2*nz(o.zx*9.);}
        else if(id<4.5){k=vec3(.035,.037,.04);gR=.55;}else if(id<5.5){k=mix(vec3(.75),cd,step(.4,fract(o.x*3.7+.5))*.0+step(abs(o.x),.03));gR=.22;}else if(id<6.5){k=vec3(.01);gR=.06;gM=.4;}else if(id<7.5){k=vec3(.075,.095,.055);gR=.95;}else if(id<8.5){k=vec3(.05,.052,.055);gR=.8;}else if(id<9.5){k=vec3(.72,.73,.73);gR=.35;}else if(id<10.5){k=vec3(.018);gR=.92;}else{k=vec3(1.);gR=.2;}
        diffuseColor.rgb=k; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 e=1./chZ;float a=texture2D(chT,gUV+vec2(e.x,0.)).r-texture2D(chT,gUV-vec2(e.x,0.)).r,b=texture2D(chT,gUV+vec2(0.,e.y)).r-texture2D(chT,gUV-vec2(0.,e.y)).r;float fw=length(fwidth(gUV)*chZ);vec3 q=-vViewPosition,dx=dFdx(q),dy=dFdy(q);vec2 ux=dFdx(gUV)*chZ,uy=dFdy(gUV)*chZ;float de=ux.x*uy.y-ux.y*uy.x;
        if(vM.x<3.5&&abs(de)>1e-9&&fw<5.){vec3 Tz=(dx*uy.y-dy*ux.y)/de,Tv=(dy*ux.x-dx*uy.x)/de;normal=normalize(normal-(normalize(Tz)*a+normalize(Tv)*b)*.34*smoothstep(5.,1.,fw));} }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=solK;reflectedLight.directSpecular*=solK;')
      .replace('#include <aomap_fragment>', '{float ao=vM.y;reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=mix(ao,1.,.25);reflectedLight.directSpecular*=smoothstep(0.,.4,ao);}')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(vM.x>10.5)totalEmissiveRadiance+=vec3(6.,5.4,4.4);if(vM.x>1.5&&vM.x<2.5){float t=smoothstep(bocZ+.15,bocZ+bocL,vO.z)*step(abs(vO.y-bocY),bocR*1.15);totalEmissiveRadiance+=vec3(.55,.11,.015)*queima*t*t;}if(vM.x>.5&&vM.x<1.5&&vM.y<.5&&vO.z>bocZ)totalEmissiveRadiance+=vec3(2.6,1.1,.4)*queima;');
  };
  m.customProgramCacheKey = () => 'pele'; return m;
}
export function soltarChapas() { for (const k in chapas) { chapas[k].t.dispose(); delete chapas[k]; } }
