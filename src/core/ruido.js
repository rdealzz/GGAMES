import * as THREE from 'three';

// Ruído em blocos lisos, o grão de tecido, couro, metal e pele. Antes cada ponto sorteava os oito cantos do bloco por conta, até
// vinte vezes por pixel; agora os sorteios já vêm prontos numa caixa de 32 x 32 x 32 e a placa mistura os oito numa leitura só.
const N = 32;
let t = null;
export const caixaRuido = { get value() {
  if (t) return t;
  const d = new Uint8Array(N ** 3); let s = 1234567; for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = s >>> 24; }
  t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
} };
/** Trecho de shader com a função `nome(vec3)`, de 0 a 1. O material precisa do uniform: `s.uniforms.caixaR = caixaRuido` */
export const ruido3 = (nome = 'nn') => `uniform highp sampler3D caixaR;float ${nome}(vec3 x){vec3 i=floor(x),f=x-i;return texture(caixaR,(i+f*f*(3.-2.*f)+.5)/${N}.).r;}`;
