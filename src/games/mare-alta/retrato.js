import * as THREE from 'three';
import { SUN } from './hora.js';
import { LUZ_FOLHA } from './obra.js';

// Árvore de longe é uma imagem: ao carregar, a árvore de perto é fotografada de 12 lados (cor e direção da
// superfície). Lá longe só vai um quadrado virado para quem olha, com a foto daquele lado, e a luz da hora bate nele.
const LADOS = 12, COL = 4, LIN = 3;

const VERT = /* glsl */ `
uniform vec4 rM;uniform vec3 rF;flat varying vec3 rI;flat varying mat3 rV;varying vec2 rU;`;
const PONTO = /* glsl */ `
  mat3 rm=mat3(instanceMatrix);vec3 ib=instanceMatrix[3].xyz;float ie=length(rm[1]);
  #ifdef SOMBRA
  vec3 dv=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); // na sombra, quem olha é o sol
  #else
  vec3 dv=cameraPosition-ib;
  #endif
  vec3 ld=dv*rm;ld.y=0.;ld=normalize(ld+vec3(1e-5,0.,0.));float an=mod(atan(ld.x,ld.z)*${(LADOS / (Math.PI * 2)).toFixed(6)}+${LADOS}.,${LADOS}.);
  rI=vec3(floor(an),mod(floor(an)+1.,${LADOS}.),smoothstep(.2,.8,fract(an)));rV=mat3(viewMatrix)*rm/ie;rU=vec2(position.x*.5+.5,position.y);
  vec3 transformed=vec3(ld.z*position.x*rM.x,rM.y+position.y*rM.z,-ld.x*position.x*rM.x);
  if(distance(ib.xz,rF.xz)<rM.w)transformed=vec3(0.); // aqui já está a árvore de verdade`;
const FRAG = /* glsl */ `
uniform sampler2D rC,rD;uniform vec2 rT;flat varying vec3 rI;flat varying mat3 rV;varying vec2 rU;`;
const FOTO = /* glsl */ `
  vec2 ru=clamp(rU,.002,.998),pa=(vec2(mod(rI.x,${COL}.),floor(rI.x/${COL}.))+ru)/vec2(${COL}.,${LIN}.),pb=(vec2(mod(rI.y,${COL}.),floor(rI.y/${COL}.))+ru)/vec2(${COL}.,${LIN}.);
  vec4 rc=mix(texture2D(rC,pa),texture2D(rC,pb),rI.z);vec2 rx=dFdx(rU*rT),ry=dFdy(rU*rT);
  diffuseColor.a=rc.a*(1.+max(0.,.5*log2(max(dot(rx,rx),dot(ry,ry))))*.16);`;

const quadrado = () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)).setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)).setIndex([0, 1, 2, 0, 2, 3]);

export class Retrato {
  constructor(partes, px = 224) { // partes: [{ geo, mat }]
    let r = 0, y0 = 1e9, y1 = -1e9; for (const { geo } of partes) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); } }
    r *= 1.03; y0 -= 0.05; const h = (y1 - y0) * 1.03, py = Math.round((px * h) / (r * 2)); Object.assign(this, { partes, r, y0, h, px, py });
    const alvo = () => { const t = new THREE.WebGLRenderTarget(px * COL, py * LIN, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); t.texture.anisotropy = 4; return t; };
    this.cor = alvo(); this.dir = alvo();
    const u = (this.u = { rM: { value: new THREE.Vector4(r, y0, h, 0) }, rF: { value: new THREE.Vector3() }, rC: { value: this.cor.texture }, rD: { value: this.dir.texture }, rT: { value: new THREE.Vector2(px, py) }, rS: { value: SUN } });
    this.geo = quadrado(); this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, y0 + h / 2, 0), Math.hypot(r, h / 2));
    const m = (this.mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true, roughness: 0.8, metalness: 0, envMapIntensity: 0.55 })); m.userData.tinge = true;
    m.customProgramCacheKey = () => 'retrato';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 rS;' + VERT).replace('#include <begin_vertex>', PONTO)
        // Quem consulta a sombra é um ponto à frente da copa: no meio dela, a foto faria sombra em si mesma
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#ifdef USE_SHADOWMAP\nworldPosition.xyz+=normalize(rS)*rM.x*ie*1.05;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
        .replace('#include <map_fragment>', FOTO + 'rc.rgb/=max(rc.a,.02);diffuseColor.rgb*=rc.rgb*rc.rgb;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nvec4 rn=mix(texture2D(rD,pa),texture2D(rD,pb),rI.z);normal=normalize(rV*(rn.xyz/max(rn.a,.02)*2.-1.+vec3(0.,1e-4,0.)));')
        .replace('#include <lights_physical_pars_fragment>', LUZ_FOLHA).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90=.3;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse+=diffuseColor.rgb*.13*nU[2].x;');
    };
    const d = (this.sombra = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.42 })); d.customProgramCacheKey = () => 'retrato-sombra';
    d.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#define SOMBRA\n#include <common>' + VERT).replace('#include <begin_vertex>', PONTO);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <map_fragment>', FOTO).replace('#include <alphatest_fragment>', 'if(diffuseColor.a<.42)discard;');
    };
  }
  fotografa(r) {
    const { px, py, r: R, y0, h } = this, cena = new THREE.Scene(), cam = new THREE.OrthographicCamera(-R, R, h / 2, -h / 2, 0.1, R * 4 + 10), modo = { value: 0 }, mats = [];
    for (const { geo, mat } of this.partes) {
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexColors: !!mat.vertexColors, alphaToCoverage: true, uniforms: { mapa: { value: mat.map }, tinta: { value: mat.color }, corte: { value: mat.alphaTest || 0 }, modo },
        vertexShader: 'varying vec2 u;varying vec3 n,c;void main(){u=uv;n=normal;\n#ifdef USE_COLOR\nc=color;\n#else\nc=vec3(1.);\n#endif\ngl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'varying vec2 u;varying vec3 n,c;uniform sampler2D mapa;uniform vec3 tinta;uniform float corte,modo;void main(){vec4 t=texture2D(mapa,u);float a=corte>0.?smoothstep(corte-.12,corte+.12,t.a):1.;if(a<.02)discard;gl_FragColor=vec4((modo<.5?sqrt(clamp(t.rgb*tinta*c,0.,1.)):normalize(n)*.5+.5)*a,a);}' });
      mats.push(m); const o = new THREE.Mesh(geo, m); o.frustumCulled = false; cena.add(o);
    }
    const antes = [r.getRenderTarget(), r.autoClear, r.getClearAlpha(), r.getClearColor(new THREE.Color())]; r.autoClear = false;
    for (const [i, t] of [this.cor, this.dir].entries()) {
      modo.value = i; t.scissorTest = false; t.viewport.set(0, 0, t.width, t.height); r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(); // a cor vai pesada pela transparência, para a borda não puxar para o preto do fundo
      for (let k = 0; k < LADOS; k++) { const a = (k / LADOS) * Math.PI * 2, X = (k % COL) * px, Y = Math.floor(k / COL) * py; t.viewport.set(X, Y, px, py); t.scissor.set(X, Y, px, py); t.scissorTest = true; r.setRenderTarget(t); cam.position.set(Math.sin(a) * (R * 2 + 2), y0 + h / 2, Math.cos(a) * (R * 2 + 2)); cam.lookAt(0, y0 + h / 2, 0); r.render(cena, cam); }
      t.scissorTest = false; t.viewport.set(0, 0, t.width, t.height); r.setRenderTarget(t);
    }
    r.setRenderTarget(antes[0]); r.autoClear = antes[1]; r.setClearColor(antes[3], antes[2]); mats.forEach((m) => m.dispose());
  }
  soltar() { this.cor.dispose(); this.dir.dispose(); this.geo.dispose(); this.mat.dispose(); this.sombra.dispose(); }
}
