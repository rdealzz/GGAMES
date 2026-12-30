import * as THREE from 'three';

// Luz rebatida: uma grade de pontos, um por quadrado da planta, guarda quanta luz chega de cada lado: céu, chão ao sol, parede colorida ao lado.
// Calculada ao abrir o mapa, lançando raios pela planta (cada quadrado de 2 m tem uma altura e uma cor). Beco fica escuro, e a
// parede amarela ao sol pinta de amarelo a sombra em frente.
const U = { rbR: { value: null }, rbG: { value: null }, rbB: { value: null }, rbMin: { value: new THREE.Vector3() }, rbInv: { value: new THREE.Vector3() }, rbCeu: { value: new THREE.Vector2(1, 0) }, rbK: { value: 0 } };
const CAMADAS = 8, PASSO_Y = 0.95, Y0 = 0.35, RAIOS = 64;

/** Faz um material receber a luz rebatida. Vale para cenário, gente e arma largada. `brilho` = quanto o reflexo do céu some na sombra */
export function comRebate(m, brilho = 1) {
  if (m.userData.rebate || !m.isMeshStandardMaterial) return m; m.userData.rebate = true;
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey;
  m.onBeforeCompile = function (s, r) {
    antes?.call(this, s, r); Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform highp sampler3D rbR,rbG,rbB;uniform vec3 rbMin,rbInv;uniform vec2 rbCeu;uniform float rbK;float rbO;`)
      .replace('#include <lights_fragment_maps>', `rbO=1.;
      #if defined(LEVE) && defined(RE_IndirectDiffuse) && defined(USE_ENVMAP)
      {vec3 wN=inverseTransformDirection(geometryNormal,viewMatrix),E;
      if(rbK>0.){vec3 t=(cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz+wN*.8-rbMin)*rbInv;vec4 a=vec4(1.,wN);E=max(vec3(dot(texture(rbR,t),a),dot(texture(rbG,t),a),dot(texture(rbB,t),a)),vec3(0.));rbO=clamp(dot(E,vec3(.2126,.7152,.0722))/max(rbCeu.x+rbCeu.y*wN.y,.02),0.,1.25);E*=rbK;}else E=getIBLIrradiance(geometryNormal);
      irradiance+=E;radiance+=material.roughness>.72?E*RECIPROCAL_PI:getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*mix(1.,rbO*rbO*.7+rbO*.3,${brilho.toFixed(2)});}
      #else
      #if defined(RE_IndirectDiffuse) && defined(USE_ENVMAP)
      if(rbK>0.){vec3 wN=inverseTransformDirection(geometryNormal,viewMatrix),wP=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;vec3 gm=cross(dFdx(vViewPosition),dFdy(vViewPosition));float gl=dot(gm,gm);gm=gl>1e-30&&gl<1e30?inverseTransformDirection(gm/sqrt(gl),viewMatrix):wN;if(dot(gm,wN)<0.)gm=-gm; // de quina a face fica sem direção: vale a da superfície
       
        vec3 t=(wP+gm*.8-rbMin)*rbInv;vec4 a=vec4(1.,wN);vec3 E=max(vec3(dot(texture(rbR,t),a),dot(texture(rbG,t),a),dot(texture(rbB,t),a)),vec3(0.));
        rbO=clamp(dot(E,vec3(.2126,.7152,.0722))/max(rbCeu.x+rbCeu.y*wN.y,.02),0.,1.25);irradiance+=E*rbK-getIBLIrradiance(geometryNormal);}
      #endif
      #include <lights_fragment_maps>
      #if defined(RE_IndirectSpecular) && defined(USE_ENVMAP)
      radiance*=mix(1.,rbO*rbO*.7+rbO*.3,${brilho.toFixed(2)});
      #endif
      #endif`);
  };
  m.customProgramCacheKey = function () { return (chave ? chave.call(this) : '') + 'rb' + brilho; };
  return m;
}
/** Prepara tudo que está pendurado em `raiz` */
export const vesteRebate = (raiz) => raiz.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (m.isMeshStandardMaterial && !m.userData.rebate) { comRebate(m); m.needsUpdate = true; } });

/** Planta para os raios: alturas e cores por quadrado de `cel` metros */
export class Rebate {
  constructor({ cols, rows, cel, altura, cor, chao, ceu, sol, solCor, lampadas = [] }) {
    Object.assign(this, { cols, rows, cel, H: altura, cor, chao, ceu, sol, solCor, lampadas });
    this.w2 = (cols * cel) / 2; this.d2 = (rows * cel) / 2; this.nx = cols; this.nz = rows;
    this.calcula(); const T = (d) => { const t = new THREE.Data3DTexture(d, this.nx, CAMADAS, this.nz); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    this.tex = [0, 1, 2].map((c) => { const d = new Uint16Array(this.nx * this.nz * CAMADAS * 4); for (let i = 0; i < d.length / 4; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = THREE.DataUtils.toHalfFloat(this.E[i * 12 + c * 4 + k]); return T(d); });
  }
  // Primeiro encontro do raio: devolve distância e grava quadrado e normal. -1 = céu
  traca(ox, oy, oz, dx, dy, dz, max = 1e9) {
    const { cel, cols, rows, H, w2, d2 } = this; let i = Math.floor((ox + w2) / cel), j = Math.floor((oz + d2) / cel); const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ix = dx ? 1 / dx : 1e9, iz = dz ? 1 / dz : 1e9;
    let tx = dx ? ((i + (dx > 0 ? 1 : 0)) * cel - w2 - ox) * ix : 1e9, tz = dz ? ((j + (dz > 0 ? 1 : 0)) * cel - d2 - oz) * iz : 1e9, t = 0, lado = 0; const ax = Math.abs(cel * ix), az = Math.abs(cel * iz), tc = dy < 0 ? -oy / dy : 1e9;
    for (let n = 0; n < 90; n++) {
      if (i < 0 || j < 0 || i >= cols || j >= rows) { if (tc < 1e8) { this.q = -1; this.n = 2; return tc; } return -1; }
      const h = H[j * cols + i], y = oy + dy * t; if (t > 0 && h > 0 && y < h) { this.q = j * cols + i; this.n = lado; this.s = lado === 0 ? -si : -sj; return t < max ? t : -1; }
      const t1 = Math.min(tx, tz); if (dy < 0) { const tt = (h - oy) / dy; if (tt > t && tt <= t1 && (h > 0 || tt >= 0)) { this.q = h > 0 ? j * cols + i : -1; this.n = 2; return tt < max ? tt : -1; } }
      if (t1 > max) return -1; if (dy > 0 && oy + dy * t1 > this.teto) return -1;
      t = t1; if (tx < tz) { i += si; tx += ax; lado = 0; } else { j += sj; tz += az; lado = 1; }
    }
    return -1;
  }
  calcula() {
    const { nx, nz, w2, d2, cel, cols, H } = this, N = nx * nz * CAMADAS, dir = []; this.teto = Math.max(...H);
    for (let k = 0; k < RAIOS; k++) { const y = 1 - (2 * k + 1) / RAIOS, r = Math.sqrt(1 - y * y), a = k * 2.399963; dir.push([Math.cos(a) * r, y, Math.sin(a) * r, ...this.ceu(Math.cos(a) * r, y, Math.sin(a) * r)]); }
    // Céu aberto, para saber quanto do reflexo do céu cada ponto perdeu
    let c0 = 0, c1 = 0; for (const d of dir) { const l = d[1] > 0 ? d[3] * 0.2126 + d[4] * 0.7152 + d[5] * 0.0722 : 0; c0 += l; c1 += l * d[1]; } this.aberto = [(c0 / RAIOS) * Math.PI, (c1 / RAIOS) * 2 * Math.PI];
    const [sx, sy, sz] = this.sol, SC = this.solCor, PI = Math.PI, valido = new Uint8Array(N); let ant = null, E = null; const O = [0, 0, 0];
    const em = (x, y, z) => { const i = Math.min(nx - 1, Math.max(0, Math.floor((x + w2) / cel))), j = Math.min(nz - 1, Math.max(0, Math.floor((z + d2) / cel))), k = Math.min(CAMADAS - 1, Math.max(0, Math.round((y - Y0) / PASSO_Y))); return ((j * CAMADAS + k) * nx + i) * 12; };
    for (let v = 0; v < 3; v++) {
      E = new Float32Array(N * 12);
      for (let j = 0; j < nz; j++) for (let k = 0; k < CAMADAS; k++) for (let i = 0; i < nx; i++) {
        const x = (i + 0.5) * cel - w2, z = (j + 0.5) * cel - d2, y = Y0 + k * PASSO_Y, o = (j * CAMADAS + k) * nx + i; if (y < H[j * cols + i]) continue; valido[o] = 1;
        for (const [dx, dy, dz, r, g, b] of dir) {
          const t = this.traca(x, y, z, dx, dy, dz); let R = r, G = g, B = b;
          if (t >= 0) {
            const px = x + dx * t, py = y + dy * t, pz = z + dz * t, q = this.q, n = this.n, s = this.s, nxx = n === 0 ? s : 0, ny = n === 2 ? 1 : 0, nzz = n === 1 ? s : 0, C = q < 0 ? this.chao : this.cor[q]; R = G = B = 0;
            const nl = nxx * sx + ny * sy + nzz * sz; if (nl > 0 && this.traca(px + nxx * 0.03, py + ny * 0.03, pz + nzz * 0.03, sx, sy, sz) < 0) { R = SC[0] * nl; G = SC[1] * nl; B = SC[2] * nl; }
            for (const l of this.lampadas) { const ax = l.x - px, ay = l.y - py, az = l.z - pz, d = Math.hypot(ax, ay, az), c = (ax * nxx + ay * ny + az * nzz) / d; if (d > l.alcance || c <= 0) continue; const f = Math.max(0, 1 - (d / l.alcance) ** 4), e = (l.forca * c * f * f) / Math.max(d ** l.queda, 0.01); if (e > 0.02 && this.traca(px + nxx * 0.03, py + ny * 0.03, pz + nzz * 0.03, ax / d, ay / d, az / d, d) < 0) { R += l.cor[0] * e; G += l.cor[1] * e; B += l.cor[2] * e; } }
            if (ant) { const e = em(px + nxx * 0.9, py + ny * 0.3, pz + nzz * 0.9); for (let c = 0; c < 3; c++) O[c] = Math.max(0, ant[e + c * 4] + ant[e + c * 4 + 1] * nxx + ant[e + c * 4 + 2] * ny + ant[e + c * 4 + 3] * nzz); R += O[0]; G += O[1]; B += O[2]; }
            R *= C[0] / PI; G *= C[1] / PI; B *= C[2] / PI;
          }
          const e = o * 12; for (let c = 0; c < 3; c++) { const L = c === 0 ? R : c === 1 ? G : B; E[e + c * 4] += L * PI / RAIOS; E[e + c * 4 + 1] += (L * dx * 2 * PI) / RAIOS; E[e + c * 4 + 2] += (L * dy * 2 * PI) / RAIOS; E[e + c * 4 + 3] += (L * dz * 2 * PI) / RAIOS; }
        }
      }
      // Pontos dentro de parede copiam os vizinhos de fora, para a mistura não puxar preto
      let V = valido; for (let p = 0; p < 2; p++) { const V2 = V.slice(); for (let j = 0; j < nz; j++) for (let k = 0; k < CAMADAS; k++) for (let i = 0; i < nx; i++) { const o = (j * CAMADAS + k) * nx + i; if (V[o]) continue; let n = 0; const s = new Float32Array(12); for (const [a, b, c] of VIZ) { const I = i + a, J = j + b, K = k + c; if (I < 0 || J < 0 || K < 0 || I >= nx || J >= nz || K >= CAMADAS) continue; const w = (J * CAMADAS + K) * nx + I; if (!V[w]) continue; for (let q = 0; q < 12; q++) s[q] += E[w * 12 + q]; n++; } if (n) { for (let q = 0; q < 12; q++) E[o * 12 + q] = s[q] / n; V2[o] = 1; } } V = V2; }
      ant = E;
    }
    this.E = E;
  }
  /** Luz que chega num ponto, vinda de todos os lados: [r, g, b] médio. Serve para a arma na mão */
  media(p, out = [0, 0, 0]) { const { nx, nz, w2, d2, cel, E } = this, i = Math.min(nx - 1, Math.max(0, Math.floor((p.x + w2) / cel))), j = Math.min(nz - 1, Math.max(0, Math.floor((p.z + d2) / cel))), k = Math.min(CAMADAS - 1, Math.max(0, Math.round((p.y - Y0) / PASSO_Y))), o = ((j * CAMADAS + k) * nx + i) * 12; for (let c = 0; c < 3; c++) out[c] = E[o + c * 4]; return out; }
  liga() { [U.rbR.value, U.rbG.value, U.rbB.value] = this.tex; U.rbMin.value.set(-this.w2, Y0 - PASSO_Y / 2, -this.d2); U.rbInv.value.set(1 / (this.nx * this.cel), 1 / (CAMADAS * PASSO_Y), 1 / (this.nz * this.cel)); U.rbCeu.value.set(...this.aberto); U.rbK.value = 1; }
  /** Cai junto quando as lâmpadas enfraquecem: 1 = como foi calculada */
  forca(k) { if (U.rbR.value === this.tex[0]) U.rbK.value = k; }
  solta() { for (const t of this.tex) t.dispose(); if (U.rbR.value === this.tex[0]) desliga(); }
}
const VIZ = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0]];
export const desliga = () => { U.rbK.value = 0; };
export const religa = () => { if (U.rbR.value) U.rbK.value = 1; };
