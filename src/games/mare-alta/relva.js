import * as THREE from 'three';
import { rng } from '../../shared/util.js';
import { HALF, N, STEP } from './mapa.js';
import { LUZ_FOLHA, ruido } from './obra.js';

// Capim em volta da câmera. É um canteiro só, que se repete e anda junto com quem joga: cada moita
// lê do mapa a altura do chão e se ali nasce capim. Longe, encolhe até sumir no gramado pintado.
const Q = 8, TOTAL = 34000, LAMINAS = 7, M = N + 1;

// Posição e cor da lâmina
const LAMINA = /* glsl */ `        vec2 gq=gp+gd2*(.03+.13*g2+gh*gh*(.35+.5*g2)*alto)+gs*position.x*(.010+.006*g1+gz*.00045)*step(.001,gt)+gv*gh*gh*(alto*2.4);
        transformed=vec3(gq.x,gy-.02+gh*alto,gq.y);
        // Mesma cor do gramado do terreno, para as lâminas nascerem dele
        vec3 gk=mix(vec3(.060,.120,.024),vec3(.215,.245,.060),smoothstep(.25,.72,gx.r*.62+gr.r*.42));gk=mix(gk,vec3(.27,.22,.09),smoothstep(.6,.78,gr.g*.5+gx.r*.5)*.5+.22*step(.86,g2));
        vCor=gk*(.40+.72*gh)*(.78+.44*g1);`;

function moita() { // punhado de lâminas; x = de que lado da lâmina, y = altura (0 a 1), z = qual lâmina
  const p = [], idx = [];
  for (let l = 0; l < LAMINAS; l++) {
    const k = p.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [-0.72, 0.5], [0.72, 0.5], [0, 1]]) p.push(x, y, l);
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  return [p, idx];
}

export class Relva {
  constructor(world) {
    const r = rng(63), lugar = new Float32Array(TOTAL * 4), [p, idx] = moita(), g = (this.g = new THREE.InstancedBufferGeometry());
    for (let i = 0; i < TOTAL * 4; i++) lugar[i] = r();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('lugar', new THREE.InstancedBufferAttribute(lugar, 4)); g.setIndex(idx);
    // Onde nasce: só no mato, longe de rua, calçada, quadra e lote. Vizinho sem capim também corta, para não vazar pela borda
    const veta = new Uint8Array(M * M), masc = new Uint8Array(M * M * 4);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = j * M + i, x = i * STEP - HALF, z = j * STEP - HALF; if (world.H[k] < 1 || world.quadraEm(x, z) || world.calcadao(x, z) || (world.D[k] > 0.4 && world.piso(x, z) !== null) || world.clareiras.some((c) => x > c[0] && x < c[1] && z > c[2] && z < c[3])) veta[k] = 1; }
    // Na beira da rua quem corta é a distância exata até o asfalto (canal G), então o capim chega até ela
    for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) { const k = j * M + i, D = world.D[k]; if (veta[k]) continue; const cheio = D > 9 || !(veta[k - 1] || veta[k + 1] || veta[k - M] || veta[k + M]); masc[k * 4] = !cheio ? 0 : D < 4 ? Math.max(130, world.solo[k * 4 + 1]) : world.solo[k * 4 + 1]; masc[k * 4 + 1] = Math.min(255, Math.max(0, D + 4) * 18); masc[k * 4 + 3] = 255; }
    // Quadros de 32 m com algum capim: longe deles o canteiro nem é desenhado
    this.tem = new Uint8Array((N / Q) ** 2); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (masc[(j * M + i) * 4] > 60) this.tem[Math.floor(j / Q) * (N / Q) + Math.floor(i / Q)] = 1;
    const tM = (this.tM = new THREE.DataTexture(masc, M, M)); tM.magFilter = tM.minFilter = THREE.LinearFilter; tM.needsUpdate = true;
    const tH = (this.tH = new THREE.DataTexture(world.H, M, M, THREE.RedFormat, THREE.FloatType)); tH.needsUpdate = true;
    const u = (this.u = { uH: { value: tH }, uM: { value: tM }, ruido: { value: ruido() }, vento: world.vento, uC: { value: new THREE.Vector3() }, uR: { value: 40 } });
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */ `#include <common>
        attribute vec4 lugar;uniform sampler2D uM,ruido;uniform highp sampler2D uH;uniform float vento,uR;uniform vec3 uC;varying vec3 vCor;
        float al(ivec2 i){return texelFetch(uH,clamp(i,ivec2(0),ivec2(${N})),0).r;}`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
        // Três anéis: um terço das moitas fica bem perto, um terço a meia distância e o resto vai até o fim
        float gR=uR*(lugar.z<.34?.30:lugar.z<.67?.58:1.);vec2 gp=lugar.xy*gR*2.;gp+=floor((uC.xz-gp)/(gR*2.)+.5)*gR*2.;
        // Atrás da câmera ou depois do fim: a lâmina some antes das contas caras (olhando para baixo a folga cresce)
        vec3 objectNormal=vec3(0.,1.,0.);vec3 transformed=vec3(gp.x,-50.,gp.y);vCor=vec3(0.);vec2 gc0=gp-uC.xz;
        vec3 gfr=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
        if(dot(gc0,gc0)<gR*gR&&dot(gc0,gfr.xz)>-5.-abs(gfr.y)*48.){
        vec2 gf=clamp((gp+${HALF}.)/${STEP}.,0.,${N}.-.001);ivec2 gi=ivec2(gf);vec2 gu=gf-vec2(gi);
        float gb=al(gi+ivec2(1,0)),gc=al(gi+ivec2(0,1)),ga=al(gi),gd=al(gi+ivec2(1,1)); // mesma dobra dos triângulos do terreno
        float gy=gu.x+gu.y<1.?ga+(gb-ga)*gu.x+(gc-ga)*gu.y:gd+(gc-gd)*(1.-gu.x)+(gb-gd)*(1.-gu.y);
        vec2 gm=texture2D(uM,(gf+.5)/${M}.).rg;float gz=distance(gp,uC.xz);
        vec3 gr=textureLod(ruido,gp*.052,1.).rgb,gx=textureLod(ruido,gp*.0061,0.).rgb;
        float gb1=gm.g*14.17-4.; // metros até o asfalto
        float gt=smoothstep(.22,.55,gm.r)*smoothstep(.35,.9,gb1+(lugar.w-.5)*.8)*(1.-smoothstep(.60,1.,gz/gR))*step(length(gp),${HALF}.*2.);
        float gl=position.z,g1=fract(lugar.z*7.31+gl*.618),g2=fract(lugar.w*5.17+gl*.377),ang=(lugar.z*29.+gl/${LAMINAS}.)*6.2832+g1;
        float alto=(.13+.17*lugar.w+.20*smoothstep(.45,.75,gr.r)*(.4+.6*g2))*(.55+.45*g1)*mix(.42,1.,smoothstep(.5,7.,gb1))*gt;
        vec2 gd2=vec2(cos(ang),sin(ang)),gs=vec2(-gd2.y,gd2.x);float gh=position.y;
        vec2 gv=(sin(vento*1.6+gp.x*.21+gp.y*.17)*.6+sin(vento*3.7+gp.x*.9+g1*6.)*.25)*vec2(.09,.055);
        objectNormal=normalize(vec3(-(gb-ga+gd-gc)*.5/${STEP}.+gd2.x*.28*gh,1.,-(gc-ga+gd-gb)*.5/${STEP}.+gd2.y*.28*gh));
        ${LAMINA}}`)
        .replace('#include <begin_vertex>', '');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCor;').replace('#include <color_fragment>', 'diffuseColor.rgb=vCor;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);') // luz igual dos dois lados da lâmina
        .replace('#include <lights_physical_pars_fragment>', LUZ_FOLHA).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90=.25;');
    };
    this.malha = new THREE.Mesh(g, mat); this.malha.frustumCulled = false; this.malha.receiveShadow = true; this.malha.matrixAutoUpdate = false; this.malha.visible = false; world.fixo.add(this.malha);
  }
  /** `k` de 0 (sem capim) a 1 */
  nivel(k) { this.k = k; this.u.uR.value = 22 + 26 * k; this.g.instanceCount = Math.round(TOTAL * k); }
  update(cam) {
    let v = false; const R = this.u.uR.value, L = N / Q, c = (a) => Math.min(L - 1, Math.max(0, Math.floor((a + HALF) / (STEP * Q)))), i1 = c(cam.x + R), j1 = c(cam.z + R);
    if (this.k > 0) for (let j = c(cam.z - R); j <= j1 && !v; j++) for (let i = c(cam.x - R); i <= i1; i++) if (this.tem[j * L + i]) { v = true; break; }
    this.malha.visible = v; if (v) this.u.uC.value.copy(cam);
  }
  soltar() { this.tH.dispose(); this.tM.dispose(); }
}
