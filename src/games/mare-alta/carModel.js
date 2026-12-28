import { dorme } from '../../shared/shell.js';
import * as THREE from 'three';
import { loadMeshes, noBlur } from '../../shared/malha.js';
import { refletir, valoresSonda } from '../../shared/reflexo.js';
const URLS = import.meta.glob('../../assets/malhas/carro-*.bin', { eager: true, query: '?url', import: 'default' });
import { FORMAS } from './formas.js';
import { buildMoto, loadMotos, soltarMotos, visualMoto } from './motoModel.js';
import { ATLAS, pintar } from './pintura.js';
import { buildAsa } from './aerofolio.js';
import { Espelhos } from './espelhos.js';
import { letreiro } from './letreiro.js';
import { RODAS, buildWheel, wheelMaterial } from './rodas.js';

// A malha guarda só metade do carro; aqui ela é espelhada.
function mirror(g, so) {
  const { position: P, normal: N } = g.attributes, n = P.count, todo = g.index.array, map = new Uint32Array(n);
  let extra = 0; for (let i = 0; i < n; i++) map[i] = Math.abs(P.getX(i)) < 1e-4 ? i : n + extra++;
  const t = n + extra, pos = new Float32Array(t * 3), nor = new Int16Array(t * 3), sf = new Uint8Array(t * 2), idx = new (t > 65535 ? Uint32Array : Uint16Array)(todo.length * 2);
  for (let i = 0; i < n; i++) for (const [k, s] of [[i, 1], [map[i], -1]]) {
    pos.set([P.array[i * 3] * s, P.array[i * 3 + 1], P.array[i * 3 + 2]], k * 3);
    nor.set([N.array[i * 3] * (map[i] === i ? 0 : s), N.array[i * 3 + 1], N.array[i * 3 + 2]], k * 3);
    sf.set([g.userData.mat[i], g.userData.ao[i]], k * 2);
  }
  // Escape de um lado só: a boca não é copiada
  const I = todo, tira = (v) => so && [3, 4].includes(g.userData.mat[v] >> 5) && so(P.getX(v), P.getY(v), P.getZ(v)); idx.set(I); let fim = I.length;
  for (let i = 0; i < I.length; i += 3) if (!tira(I[i])) { idx.set([map[I[i]], map[I[i + 2]], map[I[i + 1]]], fim); fim += 3; }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); o.setAttribute('sf', new THREE.BufferAttribute(sf, 2));
  o.setIndex(new THREE.BufferAttribute(fim < idx.length ? idx.slice(0, fim) : idx, 1)); o.computeBoundingSphere();
  return o;
}

const bodies = {};
export async function loadCars(ids = Object.keys(FORMAS)) {
  await Promise.all([loadMotos(), ...ids.filter((id) => !bodies[id]).map(async (id) => {
    const raw = await loadMeshes(URLS[`../../assets/malhas/carro-${id}.bin`]), out = {};
    const c = FORMAS[id], so = c.escLado && ((x, y, z) => Math.abs(y - c.escY) < 0.08 && z < -c.wb / 2 - 0.5 && x > Math.min(...c.escX) - 0.06 && x < Math.max(...c.escX) + 0.06);
    for (const k in raw) { out[k] = mirror(raw[k], so); raw[k].dispose(); }
    bodies[id] = out;
  })]);
}

export const RUA = valoresSonda(); // reflexo da rua em volta do carro do jogador
// Pintura automotiva: base (fosca ou metálica) + verniz, e os desenhos de pintura.js por cima.
// Retângulo da caçamba (centro em z, meio comprimento, meia largura, raio): por dentro é revestimento, não tinta
const bau = (c) => { const v = new THREE.Vector4(); if (c.picape) { const { p, r } = c.cortes[0], z = p.map((q) => q[1]), a = Math.min(...z), b = Math.max(...z); v.set((a + b) / 2, (b - a) / 2, Math.max(...p.map((q) => q[0])), r); } return v; };
function paintMaterial(c, tex, spec) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035 });
  const zf = c.wb / 2, u = (m.userData.u = {
    tA: { value: tex.map }, tB: { value: tex.props }, uTinta: { value: new THREE.Color() }, uMet: { value: 0.5 }, uAsp: { value: 0.4 }, uVerniz: { value: 1 }, uPerola: { value: 0 }, uFreio: { value: 0 }, uFarol: { value: 1 }, uCam: { value: new THREE.Vector3() }, uVidro: { value: 1 }, uCab: { value: new THREE.Vector4(...(c.banco || [-0.3, 0.7]), c.cab.y - 0.03, c.piso || 0) }, uTam: { value: new THREE.Vector4(c.k || 1, c.picape ? 1.45 : 1, c.picape ? c.cab.y + 0.03 : 9, c.picape ? 1 : 0) }, uBau: { value: bau(c) }, uFriso: { value: new THREE.Vector3(0.008, 0.008, 0.009) }, uFrisoQ: { value: new THREE.Vector2(0.14, 0) }, uCeu: { value: new THREE.Color(0.75, 0.85, 0.95) }, uPlaca: { value: new THREE.Vector2(...(c.placaF || [0.4, 0.3])) },
    uRoda: { value: new THREE.Vector4(zf, -zf, c.R + (c.vao ?? 0.05) + 0.004, (c.Rt || c.R) + (c.vao ?? 0.05) + 0.004) }, uRy: { value: new THREE.Vector2(c.R, c.Rt || c.R) },
  });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 sf;varying vec3 vP;varying vec3 vO;varying float vAo;varying float vF;flat varying float vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vO=normal;vAo=sf.y/255.;vM=floor(sf.x/32.);vF=mod(sf.x,32.)/31.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP;varying vec3 vO;varying float vAo;varying float vF;flat varying float vM;
      uniform sampler2D tA,tB;uniform vec3 uTinta;uniform float uMet,uAsp,uVerniz,uPerola,uFreio,uFarol,uVidro;uniform vec3 uCam,uCeu;uniform vec4 uCab;uniform vec2 uPlaca;uniform vec4 uRoda,uTam,uBau;uniform vec2 uRy,uFrisoQ;uniform vec3 uFriso;
      const vec2 AT=vec2(${ATLAS.w.toFixed(2)},${ATLAS.h.toFixed(2)});
      vec3 gC;float gR,gM,gK,gV,gH;vec3 gE;
      // Interior: bancos, painel e volante desenhados por raio, só onde há vidro
      float rb(vec3 p,vec3 h,float r){vec3 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
      vec2 cab(vec3 p){ float ya=p.y; p.y-=uCab.w; vec3 q=vec3(abs(p.x)-.37,p.y,p.z-uCab.x); float c=.956,s=.292; vec3 b=vec3(q.x,(q.y-.78)*c-q.z*s,(q.y-.78)*s+q.z*c);
        float seat=min(rb(b,vec3(.235-.06*max(b.y,0.)/.3,.33,.075+.03*smoothstep(.12,.22,abs(b.x))),.06),rb(b-vec3(0.,.42,.0),vec3(.12,.085,.05),.045)); seat=min(seat,rb(q-vec3(0.,.5,.3),vec3(.25,.1,.27),.08));
        float back=rb(vec3(p.x,p.y-.78,p.z-uCab.x+.86),vec3(.58,.24,.1),.08);
        p.y=ya; float dash=min(rb(vec3(p.x,p.y-uCab.z+.1,p.z-uCab.y-.05),vec3(.78,.12,.24),.08),rb(vec3(p.x,p.y-uCab.z+.02,p.z-uCab.y+.16),vec3(.2,.075,.012),.01));
        vec3 w=vec3(p.x-.37,p.y-uCab.z-.01,p.z-uCab.y+.4); w=vec3(w.x,w.y*.94-w.z*.34,w.y*.34+w.z*.94); float wheel=min(length(vec2(length(w.xy)-.17,w.z))-.016,max(rb(w,vec3(.16,.035,.012),.01),length(w.xy)-.17));
        float mir=length((p-vec3(0.,uCab.z+.31,uCab.y-.42))*vec3(1.,3.,3.))-.12;
        vec2 r=vec2(seat,1.); if(back<r.x)r=vec2(back,1.); if(dash<r.x)r=vec2(dash,2.); if(wheel<r.x)r=vec2(wheel,3.); if(mir<r.x)r=vec2(mir,3.); return r; }
      vec3 dentro(vec3 o,vec3 d){ float t=.03;vec2 r=vec2(1.);vec3 p=o;bool hit=false; for(int i=0;i<30;i++){p=o+d*t;r=cab(p);if(r.x<.004){hit=true;break;}t+=r.x*.95;if(t>3.2)break;}
        if(hit){ vec2 e=vec2(.012,0.); vec3 n=normalize(vec3(cab(p+e.xyy).x,cab(p+e.yxy).x,cab(p+e.yyx).x)-r.x+1e-5); float l=.12+.55*max(n.y,0.)+.2*abs(n.x)+.12*max(n.z,0.); l*=smoothstep(.35,1.25,p.y-uCab.w);
          vec3 a=r.y<1.5?vec3(.05,.052,.056):r.y<2.5?vec3(.03):vec3(.045); if(r.y<1.5){float st=smoothstep(.02,.008,abs(abs(abs(p.x)-.37)-.16)); a=mix(a,vec3(.16,.02,.02),st*.7);} return a*l*uCeu*1.6; }
        // Sem nada no caminho: aparece o outro lado pela janela, ou o assoalho escuro
        float xw=d.x!=0.?(sign(d.x)*.74-o.x)/d.x:9., zw=d.z>0.?(uCab.y+.35-o.z)/d.z:(uCab.x-mix(1.35,1.02,uTam.w)-o.z)/d.z; float tx=min(xw,zw);
        float yx=o.y+d.y*tx; return mix(vec3(.006),uCeu*.42,smoothstep(uCab.z-.01,uCab.z+.03,yx)*smoothstep(uCab.z+.34,uCab.z+.29,yx+abs(d.y)*.02)); }
      void put(vec2 p,vec4 lim,float w){ if(w<=0.)return; p=clamp(p,lim.xy,lim.zw)/AT; vec4 a=texture2D(tA,p)*w; vec3 b=texture2D(tB,p).rgb;
        gC=gC*(1.-a.a)+a.rgb; gH=max(gH,a.a); gR=mix(gR,b.r,a.a); gM*=1.-a.a; float vi=step(uCab.z-.05,vP.y)*b.g*a.a; gV=gV*(1.-a.a)+vi; gE=gE*(1.-a.a)+vec3(1.,.96,.88)*(b.g*a.a-vi)*uFarol*7.+vec3(1.,.035,.015)*b.b*a.a*(1.2+uFreio*7.); }`)
      .replace('#include <color_fragment>', `
      { vec3 N=normalize(vO); gC=uTinta;gR=uAsp;gM=uMet;gE=vec3(0.);gK=uVerniz;
        if(uPerola>.5){float f=1.-abs(dot(normalize(vP-uCam),N));gC=mix(gC,gC.brg*1.25+.03,f*f*.9);}gV=0.;gH=0.;
        if(vM<.5){
          float ax=abs(vP.x),bau=0.,poco=smoothstep(.04,.2,vF); if(uTam.w>.5){ vec2 q=abs(vP.xz-vec2(0.,uBau.x))-uBau.zy+uBau.w; bau=smoothstep(.02,.012,length(max(q,0.))+min(max(q.x,q.y),0.)-uBau.w)*step(.7,vP.y); poco=max(poco,bau); } gC=mix(gC,vec3(.006),poco);gR=mix(gR,mix(.35,.95,bau),poco);gM*=1.-poco;gK*=1.-poco;
          vec3 S=vP/uTam.x; float sx=ax/uTam.x,livre=uTam.w>.5&&vP.z<uCab.x-1.&&vP.y<uCab.z?1.-poco:1.;
          put(vec2(S.z+2.55,1.5+sx),vec4(.01,1.51,5.08,2.53),smoothstep(.12,.3,N.y)*smoothstep(.55,.66,vP.y)*livre);
          put(vec2(S.z+2.55,1.5-S.y),vec4(.01,.01,5.08,1.49),(uTam.w>.5?step(-.02,N.x*vP.x):1.)*smoothstep(.2,.42,abs(N.x))*mix(smoothstep(-.03,.03,abs(N.x)+N.z),1.,step(uRoda.y-.1,vP.z))*livre);
          put(vec2(6.15+S.x,1.5-S.y),vec4(5.12,.01,7.18,1.49),smoothstep(.02,.16,N.z+vF)*step(uRoda.x+.12,vP.z)*step(vP.y,uTam.y));
          put(vec2(6.15-S.x,3.-S.y),vec4(5.12,1.51,7.18,2.99),smoothstep(.02,.16,vF-N.z)*max(smoothstep(-.03,.03,-N.z-abs(N.x)),step(.2,vF))*max(step(vP.z,uRoda.y-.12),step(uTam.z,vP.y))*livre);
          float d=min(length(vec2(vP.z-uRoda.x,vP.y-uRy.x))-uRoda.z,length(vec2(vP.z-uRoda.y,vP.y-uRy.y))-uRoda.w), aa=fwidth(d);
          float in_=max(1.-smoothstep(-aa,aa,d),smoothstep(-.55,-.75,N.y)*smoothstep(.4,.3,vP.y-uCab.w));
          gC=mix(gC,vec3(.006),in_);gR=mix(gR,.9,in_);gM*=1.-in_;gK*=1.-in_;gE*=1.-in_;
          if(gV>.02){ float fuma=mix(.62,.3,smoothstep(uCab.x-.05,uCab.x-.15,vP.z)); vec3 it=uVidro>.5?dentro(vP,normalize(vP-uCam)):vec3(.02)*uCeu; gE+=it*gV*fuma*vec3(.82,1.,.95); }
        }
        else if(vM<1.5){}
        else if(vM<2.5){gC=vec3(.008);gR=.14;gM=0.;}
        else if(vM<3.5){gC=vec3(.012);gR=.65;gM=0.;gK=.1;}
        else if(vM<4.5){gC=vec3(.5,.5,.52);gR=.24;gM=1.;gK=0.;}
        else if(vM>6.5){gC=uFriso;gR=uFrisoQ.x;gM=uFrisoQ.y;gK=1.-uFrisoQ.y;}
        else if(vM>5.5){ vec2 q=vec2(vP.x/uPlaca.y+.5,.5-(vP.y-uPlaca.x)/(uPlaca.y*.29)); gC=texture2D(tA,(vec2(.1,2.7)+clamp(q,.01,.99)*vec2(.6,.18))/AT).rgb*step(.3,N.z)+.02;gR=.45;gM=0.;gK=.3; }
        else {vec3 w=abs(N);vec2 q=(w.y>w.x&&w.y>w.z?vP.xz:w.x>w.z?vP.zy:vP.xy)*70.; vec2 i=floor(q); float t=mod(i.x+i.y,2.),fd=clamp(1.4-length(fwidth(q))*1.6,0.,1.); gC=mix(vec3(.011),mix(vec3(.006),vec3(.022),t)*(.7+.6*abs(sin((t>.5?q.x:q.y)*3.14159))),fd);gR=.3;gM=.2;}
        diffuseColor.rgb=gC; }`)
      // Frestas e bordas ganham relevo: a luz pega na quina
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float px=length(fwidth(vP)); if(px<.012&&vM<.5){ vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); float h=-gH*.0008*smoothstep(.012,.003,px); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1); vec3 g=sign(dt)*(dFdx(h)*r1+dFdy(h)*r2); normal=normalize(abs(dt)*normal-g); } }`)
      // Verniz com a ondulação fina de carro pintado, e por baixo os flocos de alumínio da tinta metálica, que piscam ao sol
      .replace('#include <clearcoat_normal_fragment_begin>', `vec3 clearcoatNormal=normal;
      if(vM<.5&&gV<.4){ float px=length(fwidth(vP)); vec3 q=vP*310.; clearcoatNormal=normalize(normal+sin(q.yzx*1.7+sin(q.zxy*2.3+sin(q*1.1)*1.5)*1.7)*.0042*(1.-smoothstep(.002,.007,px)));
        float fl=smoothstep(.25,.6,gM)*uVerniz; if(fl>0.){ float e=max(log2(px*1.15/.0004),0.),e0=floor(e); vec3 a=vec3(0.); for(int i=0;i<2;i++){ float o=e0+float(i); vec3 c=floor(vP/(.0004*exp2(o)))+o*17.; c=fract(c*vec3(.1031,.1030,.0973)); c+=dot(c,c.yxz+33.33); vec3 h=fract((c.xxy+c.yxx)*c.zyx)-.5; a+=h*h*h*4.*(i==0?1.-fract(e):fract(e))/(1.+o*.55); } normal=normalize(normal+a*fl*.4); } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat=gK;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vAo;reflectedLight.indirectSpecular*=mix(vAo*vAo,1.,.15);clearcoatSpecularIndirect*=smoothstep(.12,.75,vAo);');
  };
  m.customProgramCacheKey = () => 'lataria';
  return noBlur(refletir(m, RUA));
}

const SO_SOMBRA = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), pneus = new Map();
const pneu = (R, W) => { const k = R + '/' + W; if (!pneus.has(k)) pneus.set(k, new THREE.CylinderGeometry(R, R, W * 0.94, 24).rotateZ(Math.PI / 2)); return pneus.get(k); };
const letras = new Map(); // letreiros em relevo, por carro
const letrasDe = (id) => { if (!letras.has(id)) letras.set(id, (FORMAS[id].letras || []).map((d) => [letreiro(id, d), d])); return letras.get(id); };
const inv = new THREE.Matrix4(), wheelCache = new Map(), asaCache = new Map();
let shadowTex = null;
function contact() { // sombra de contato: segura o carro no chão
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 128); g.filter = 'blur(9px)'; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(17, 17, 30, 94, 10); g.fill();
    shadowTex = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: shadowTex, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
}

// Ao sair do jogo: as malhas ficam guardadas para abrir rápido na próxima vez, mas largam a placa de vídeo antiga
export function soltarCarros() {
  soltarMotos(); for (const l of letras.values()) for (const [g] of l) g.dispose(); letras.clear();
  for (const b of Object.values(bodies)) for (const g of Object.values(b)) g.dispose?.();
  for (const q of wheelCache.values()) for (const g of [q.spin, q.stat, q.spinL, q.statL]) g.dispose(); for (const g of asaCache.values()) g?.dispose();
  wheelCache.clear(); asaCache.clear(); shadowTex?.dispose(); shadowTex = null; wheelMaterial().dispose();
}

// Tudo que a oficina muda na aparência. `kit`: original, pista, largo ou total (largo + pista)
export const visualPadrao = (spec) => (spec.moto ? visualMoto(spec) : { cor: spec.color, acabamento: 'fabrica', kit: 'original', asa: spec.asa || (FORMAS[spec.id].pato ? 'pato' : 'nenhum'), roda: 'original', corRoda: null, pinca: null, altura: 0, cambagem: 0 });
export const ACABAMENTOS = [{ id: 'fabrica', nome: 'De fábrica' }, { id: 'solido', nome: 'Sólida' }, { id: 'metalica', nome: 'Metálica' }, { id: 'perolada', nome: 'Perolada' }, { id: 'cromada', nome: 'Cromada' }, { id: 'fosca', nome: 'Fosca' }];
const TINTA = { solido: [0, 0.5, 1], metalica: [0.75, 0.36, 1], perolada: [0.35, 0.3, 1], cromada: [1, 0.12, 0.6], fosca: [0.1, 0.62, 0] };

export function buildCar(spec, look = {}, { px = 284, still = true, perto = 30 } = {}) {
  if (spec.moto) return buildMoto(spec, look, { px, perto: Math.min(perto, 22) });
  const c = FORMAS[spec.id], group = dorme(new THREE.Group()), shell = new THREE.Group();
  group.add(shell);
  const cores = (cor) => ({ ...spec, ...spec.porCor?.[cor] }), tex = pintar(spec.id, px, cores(look.cor || spec.color).faixa), paint = paintMaterial(c, tex, spec), u = paint.userData.u;
  const lod = new THREE.LOD(), near = new THREE.Group(), far = new THREE.Group(), B = bodies[spec.id];
  // Sombra: a malha leve basta. Ela só existe no passe de sombra (na tela desenha zero triângulos)
  const vulto = (g) => { const q = new THREE.BufferGeometry(); q.index = g.index; q.attributes = g.attributes; g.boundingSphere || g.computeBoundingSphere(); q.boundingSphere = g.boundingSphere; q.setDrawRange(0, 0); const m = new THREE.Mesh(q, SO_SOMBRA); m.castShadow = true; m.onBeforeShadow = () => q.setDrawRange(0, Infinity); m.onAfterShadow = () => q.setDrawRange(0, 0); return m; };
  const part = (g, to) => { const m = new THREE.Mesh(g, paint); m.receiveShadow = true; m.onBeforeRender = (r, s, cam) => u.uCam.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv.copy(m.matrixWorld).invert()); to.add(m); return m; };
  part(B.corpo, near); part(B.longe, far);
  const kits = { original: part(B.original, near), pista: part(B.pista, near), largo: part(B.largo, near), pato: part(B.pato, near) };
  const asa = [part(new THREE.BufferGeometry(), near), part(new THREE.BufferGeometry(), far)];
  for (const m of asa) m.castShadow = true;
  lod.addLevel(near, 0, 0.08); lod.addLevel(far, perto, 0.08); shell.add(lod, vulto(B.longe));
  lod.update = function (cam) { THREE.LOD.prototype.update.call(this, cam); const l = this.getCurrentLevel(); if (l !== api.nivel) { api.nivel = l; for (const w of wheels) w.troca(l); } };
  lod.userData.versao = (l) => { for (const w of wheels) w.troca(l ?? api.nivel); };
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(c.picape ? 3.85 : 3.5, c.picape ? c.wb + 4 : 6.4).rotateX(-Math.PI / 2), contact()); blob.position.y = 0.012; blob.renderOrder = 1; group.add(blob);

  const espelhos = new Espelhos(spec.id, near), placas = letrasDe(spec.id).map(([g, d]) => { const m = new THREE.Mesh(g, noBlur(new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.4 }))); m.userData.cor = d.cor; m.receiveShadow = true; near.add(m); return m; });
  const wheels = [], wm = still ? noBlur(wheelMaterial()) : wheelMaterial();
  const discMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.6, transparent: true, opacity: 0, depthWrite: false });
  for (const front of [true, false]) for (const side of [1, -1]) {
    const R = front ? c.R : c.Rt || c.R, W = front ? c.tw : c.twt || c.tw;
    const pivot = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group(), a = new THREE.Mesh(undefined, wm), b = new THREE.Mesh(undefined, wm); a.receiveShadow = true; pivot.add(vulto(pneu(R, W)));
    const disc = new THREE.Mesh(new THREE.RingGeometry(R * 0.14, R * 0.69 * ((spec.roda.aroK || 0.755) / 0.755), 40).rotateY((side * Math.PI) / 2), discMat); disc.position.x = side * W * 0.34; disc.visible = false;
    spin.add(a); tilt.add(spin, b, disc); pivot.add(tilt); group.add(pivot);
    wheels.push({ troca(l) { if (this.q) { a.geometry = l ? this.q.spinL : this.q.spin; b.geometry = l ? this.q.statL : this.q.stat; } }, pivot, tilt, spin, a, b, disc, front, side, R, W, face: (front ? c.face : c.faceT || c.face) - 0.012 });
  }
  const api = {
    group, shell, wheels, paint, blob, kits, espelhos, lod, nivel: 0, look: null, altura: 0,
    setLook(novo) {
      const l = (api.look = { ...visualPadrao(spec), ...novo }), t = TINTA[l.acabamento] || [cores(l.cor).metal ?? 0.45, 0, 1];
      u.uTinta.value.set(l.cor); u.uMet.value = t[0]; u.uAsp.value = t[1] || 0.5 - 0.2 * t[0]; u.uVerniz.value = t[2]; u.uPerola.value = l.acabamento === 'perolada' ? 1 : 0;
      // Friso, letreiro, desenho e rodas podem mudar com a cor de fábrica
      const F = cores(l.cor), [fc, fq, fm] = F.friso || ['#17181a', 0.14, 0], q = pintar(spec.id, px, F.faixa); u.uFriso.value.setFromColor(new THREE.Color(fc)); u.uFrisoQ.value.set(fq, fm); u.tA.value = q.map; u.tB.value = q.props;
      for (const m of placas) { const a = F.letra && m.userData.cor === 'friso' ? F.letra : m.userData.cor === 'friso' ? [fc, fq, fm] : [m.userData.cor, 0.42, 0.1]; m.material.color.set(a[0]); m.material.roughness = a[1]; m.material.metalness = a[2]; }
      const largo = l.kit === 'largo' || l.kit === 'total', pista = l.kit === 'pista' || l.kit === 'total';
      kits.original.visible = !pista; kits.pista.visible = pista; kits.largo.visible = largo; kits.pato.visible = l.asa === 'pato' || l.asa === 'completa';
      const key = spec.id + l.asa; if (!asaCache.has(key)) asaCache.set(key, buildAsa(spec.id, l.asa));
      const g = asaCache.get(key); for (const m of asa) { m.visible = !!g; if (g) m.geometry = g; }
      const estilo = { ...(RODAS[l.roda] || { ...spec.roda, ...F.roda }), aroK: spec.roda.aroK, terra: spec.roda.terra }; if (l.corRoda) estilo.cor = estilo.aro = l.corRoda; estilo.pinca = l.pinca || spec.roda.pinca;
      discMat.color.set(estilo.cor).multiplyScalar(0.6);
      for (const w of wheels) {
        const extra = largo ? (w.front ? 0.045 : 0.06) : 0, W = w.W + extra * 0.8, k = [w.R, W, w.side, JSON.stringify(estilo)].join();
        if (!wheelCache.has(k)) { const c = buildWheel(w.R, W, estilo, w.side), l = buildWheel(w.R, W, estilo, w.side, 0.35); wheelCache.set(k, { ...c, spinL: l.spin, statL: l.stat }); }
        w.q = wheelCache.get(k); w.troca(api.nivel);
        w.pivot.position.set(w.side * (w.face + extra - W / 2), w.R, w.front ? c.wb / 2 : -c.wb / 2);
        w.tilt.rotation.z = w.side * ((l.cambagem || 0) * Math.PI) / 180;
      }
      api.altura = l.altura || 0;
    },
    setColor(k) { api.setLook({ ...api.look, cor: k }); },
    detail(v) { u.uVidro.value = v ? 1 : 0; },
    brake(v) { u.uFreio.value += (v - u.uFreio.value) * 0.35; },
    // Rodas viram um borrão quando giram rápido demais para a tela acompanhar
    blurWheels(v) { const o = Math.min(0.9, Math.max(0, (Math.abs(v) - 9) / 22)); discMat.opacity = o; for (const w of wheels) w.disc.visible = o > 0.01; },
    dispose() { paint.dispose(); for (const m of placas) m.material.dispose(); discMat.dispose(); blob.material.dispose(); blob.geometry.dispose(); for (const w of wheels) w.disc.geometry.dispose(); },
  };
  api.setLook(typeof look === 'string' ? { cor: look } : look);
  return api;
}
