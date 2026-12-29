import * as THREE from 'three';
import { SIZE } from './mapa.js';

// Hora do dia e tempo: cor do céu e do sol, postes, faróis, janelas acesas e pista molhada.
// Tudo é valor de uniform: trocar de hora não recompila nenhum material.
export const SUN = new THREE.Vector3(0.6, 0.47, 0.64).normalize(); // direção da luz principal: sol ou lua
const v3 = (...a) => ({ value: new THREE.Vector3(...a) }), v4 = () => ({ value: new THREE.Vector4() });
/** Cores do céu, lidas por céu, mar e ambiente. cArr: clarão rente ao horizonte do lado do sol; cNs, cNu, cNq: nuvem na sombra, na luz e perto do sol; cDia: quanto há de luz do dia */
export const CORES_CEU = { cHor: v3(), cZen: v3(), cBri: v4(), cArr: v4(), cNs: v3(), cNu: v3(), cNq: v3(), cSol: v3(), cNev: v3(), cDia: { value: 1 }, noite: { value: 0 } };
export const CEU = /* glsl */ `
  uniform vec3 cHor,cZen,cNs,cNu,cNq,cSol,cNev;uniform vec4 cBri,cArr;uniform float cDia,noite;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.1+3.1;a*=.5;}return v;}
  vec3 ceu(vec3 v,vec3 sun){float y=max(v.y,0.),s=max(dot(v,sun),0.);
    vec3 c=mix(cHor,cZen,pow(smoothstep(0.,.72,y),.52));
    if(cArr.w>0.){float a=.5+.5*dot(normalize(v.xz+1e-5),normalize(sun.xz));c=mix(c,cArr.rgb,cArr.w*exp(-y*(7.-4.2*a))*(.10+.90*a*a*a));}
    c=mix(c,cBri.rgb,pow(s,6.)*cBri.w*(1.-smoothstep(0.,.8,y)*.5));return c;}`;

// postes, faróis e janelas: quanto cada um está aceso. dia: luz difusa que não vem de lâmpada
const HORAS = {
  dia: { sol: [0.6, 0.47, 0.64], luz: 0xffd9a6, forca: 5.6, amb: [0x8fc0ee, 0xa8865a, 0.55], nev: [0x86a4b4, 0.00052], env: 0.85, dia: 1, noite: 0, postes: 0, farois: 0, janelas: 0, look: { exposure: 0.84, contrast: 1.21, bloom: 0.05, adapt: 0.35 }, tint: [1.03, 1, 0.965],
    cHor: [0.6, 0.72, 0.78], cZen: [0.055, 0.2, 0.5], cBri: [1, 0.72, 0.44, 0.42], cArr: [0, 0, 0, 0], cNs: [0.42, 0.49, 0.6], cNu: [1.25, 1.2, 1.12], cNq: [1.7, 1.4, 1.05], cSol: [1, 0.82, 0.55], cNev: [0.36, 0.5, 0.58] },
  tarde: { sol: [-0.5, 0.17, 0.85], luz: 0xff9148, forca: 4.4, amb: [0x8a90cf, 0x7a5648, 0.5], nev: [0x8d7484, 0.00062], env: 0.9, dia: 0.42, noite: 0.12, postes: 0.4, farois: 0.45, janelas: 0.62, look: { exposure: 1, contrast: 1.2, bloom: 0.065, adapt: 0.4 }, tint: [1.03, 0.99, 0.97],
    cHor: [0.32, 0.26, 0.36], cZen: [0.05, 0.095, 0.27], cBri: [1.5, 0.62, 0.22, 0.6], cArr: [1.35, 0.5, 0.17, 0.92], cNs: [0.2, 0.17, 0.28], cNu: [0.95, 0.46, 0.34], cNq: [2, 0.85, 0.35], cSol: [1, 0.5, 0.2], cNev: [0.42, 0.34, 0.38] },
  noite: { sol: [-0.42, 0.62, 0.56], luz: 0x9db9ff, forca: 0.62, amb: [0x33487a, 0x201c22, 0.4], nev: [0x0d1626, 0.0007], env: 1, dia: 0.05, noite: 1, postes: 1, farois: 1, janelas: 1, look: { exposure: 1.12, contrast: 1.16, bloom: 0.09, adapt: 0.3 }, tint: [1.01, 1, 1],
    cHor: [0.034, 0.048, 0.086], cZen: [0.004, 0.0085, 0.026], cBri: [0.12, 0.16, 0.27, 0.5], cArr: [0, 0, 0, 0], cNs: [0.012, 0.016, 0.03], cNu: [0.05, 0.062, 0.095], cNq: [0.2, 0.24, 0.34], cSol: [0.09, 0.115, 0.17], cNev: [0.018, 0.028, 0.05] },
};
/** O que aparece no menu */
export const TEMPOS = [['auto', 'Automático'], ['dia', 'Dia'], ['dia+', 'Dia, depois da chuva'], ['tarde', 'Pôr do sol'], ['tarde+', 'Pôr do sol, depois da chuva'], ['noite', 'Noite'], ['noite+', 'Noite, depois da chuva']];
/** No automático, cada corrida e cada entrada no jogo pega a próxima */
const CICLO = ['dia+', 'dia', 'tarde', 'noite+', 'tarde+', 'noite']; // a primeira entrada cai no segundo: de dia
export const horaDe = (id, volta = 0) => { const v = id && id !== 'auto' && TEMPOS.some((t) => t[0] === id) ? id : CICLO[volta % CICLO.length]; return { nome: v.replace('+', ''), molhado: v.endsWith('+') }; };

// ── Luz dos postes e dos faróis ──
// O chão inteiro tem um mapa de quanta luz de poste chega ali e de que lado ela vem. Assim centenas de postes custam uma leitura.
// Só o brilho em coisa lisa (lataria, vidro, pista molhada) usa a posição exata dos dez postes mais perto.
const LADO = 1280, ALCANCE = 27, VAO = 20, PERTO = 10, FAROIS = 4;
const nU = new Float32Array(12), nP = new Float32Array(PERTO * 4), nF = new Float32Array(FAROIS * 8); // matriz solta: todos os materiais leem a mesma
nU.set([0, 0, 0, 0, 1, 0.66, 0.36, 0, 1, 0, 0, 0]);
/** [postes, faróis, molhado, quantos postes perto] [cor da lâmpada, janelas] [luz do dia, segundos, -, -] */
export const AGORA = nU;
let mapa = null, guardado = null;
const PARS = /* glsl */ `
#ifdef STANDARD
uniform vec4 nU[3],nP[${PERTO}],nF[${FAROIS * 2}];uniform sampler2D nT;
#endif
`;
const CONTA = /* glsl */ `
#if defined( STANDARD ) && defined( RE_Direct )
#ifdef AGUA
reflectedLight.directSpecular*=AGUA; // sol e lua batendo na poça: o disco já está no céu refletido
#endif
if(nU[0].x+nU[0].y>.001){
  vec3 wP=cameraPosition-vViewPosition*mat3(viewMatrix);IncidentLight lz;lz.visible=true;
  #ifdef USE_CLEARCOAT
  bool liso=true;
  #else
  bool liso=material.roughness<.5;
  #endif
  if(nU[0].x>.001){
    vec4 q=texture2D(nT,wP.xz/${SIZE}.+.5);float al=q.a*160.-8.-wP.y,E=q.r*q.r*4.*nU[0].x;
    if(E>.0008){
      vec3 cor=nU[1].rgb*E,L=vec3((q.g*2.-1.)*${VAO}.,max(al,.4),(q.b*2.-1.)*${VAO}.);
      lz.direction=normalize((viewMatrix*vec4(L,0.)).xyz);lz.color=cor*smoothstep(-.3,1.4,al);
      if(liso)reflectedLight.directDiffuse+=lz.color*saturate(dot(geometryNormal,lz.direction))*BRDF_Lambert(material.diffuseColor);
      else RE_Direct(lz,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
      reflectedLight.indirectDiffuse+=cor*.16*exp(min(al,0.)*.14)*BRDF_Lambert(material.diffuseColor); // rebatida da rua: sobe pela parede acima do poste
    }
    if(liso){
      vec3 N=geometryNormal*mat3(viewMatrix),V=geometryViewDir*mat3(viewMatrix);PhysicalMaterial mm=material;mm.roughness=max(mm.roughness,.11);
      #ifdef USE_CLEARCOAT
      vec3 Nc=geometryClearcoatNormal*mat3(viewMatrix);mm.clearcoatRoughness=max(mm.clearcoatRoughness,.09);
      #endif
      for(int i=0;i<${PERTO};i++){if(float(i)>=nU[0].w)break;vec3 l=nP[i].xyz-wP;float d2=dot(l,l);l*=inversesqrt(d2);vec3 c=nU[1].rgb*nU[0].x*nP[i].w*150./(d2+12.);float nl=saturate(dot(N,l));
        reflectedLight.directSpecular+=c*nl*BRDF_GGX(l,V,N,mm);
        #ifdef USE_CLEARCOAT
        clearcoatSpecularDirect+=c*saturate(dot(Nc,l))*BRDF_GGX_Clearcoat(l,V,Nc,mm);
        #endif
      }
    }
  }
  if(nU[0].y>.001)for(int i=0;i<${FAROIS};i++){vec4 a=nF[i*2],b=nF[i*2+1];if(a.w<=0.)break;
    vec3 v=wP-a.xyz;float z=dot(v,b.xyz);if(z<.12||z>85.)continue;
    vec3 dr=normalize(vec3(b.z,0.,-b.x)),up=cross(b.xyz,dr);float x=max(abs(dot(v,dr))-b.w,0.)/z,y=dot(v,up)/z;if(x>1.1||y>.3)continue;
    // Facho baixo: corte seco em cima, mancha forte logo abaixo do horizonte, abas largas
    float I=exp(-x*x*5.5)*smoothstep(.016,-.010,y)*(.34+1.5*exp(-(y+.036)*(y+.036)*420.)*exp(-x*x*12.))+.018*exp(-(x*x+y*y)*16.);
    I*=a.w*nU[0].y*30./(1.+z*z*.007)*smoothstep(85.,45.,z);if(I<.002)continue;
    // Carro no caminho barra o facho: cada um é uma elipse no chão
    for(int j=0;j<${FAROIS};j++){if(j==i||nF[j*2].w<=0.)continue;vec2 d=nF[j*2+1].xz,c=nF[j*2].xz-d*2.05,l=vec2(d.y,-d.x),p=a.xz-c,q=wP.xz-c;p=vec2(dot(p,d)/2.35,dot(p,l)/.98);q=vec2(dot(q,d)/2.35,dot(q,l)/.98)-p;
      float t=clamp(-dot(p,q)/max(dot(q,q),1e-4),0.,1.);I*=1.-smoothstep(1.02,.80,length(p+q*t))*smoothstep(.95,.55,mix(a.y,wP.y,t)-nF[j*2].y);}
    lz.color=vec3(1.,.93,.80)*I;vec3 s0=reflectedLight.directSpecular;
    lz.direction=normalize((viewMatrix*vec4(up*.34*z-v,0.)).xyz);RE_Direct(lz,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
    vec3 s1=(reflectedLight.directSpecular-s0)*mix(1.,.30,nU[0].z);reflectedLight.directSpecular=s0+s1/(1.+s1*.55); // o clarão no asfalto molhado cresce sem estourar
  }
}
#endif
`;
/** Ensina os materiais deste jogo a receber poste e farol. Chamar antes de compilar qualquer um; `desligar` desfaz ao sair */
export function ligar() {
  if (guardado) return; const C = THREE.ShaderChunk, U = THREE.ShaderLib.physical.uniforms;
  mapa = new THREE.DataTexture(new Uint8Array(LADO * LADO * 4), LADO, LADO); mapa.minFilter = mapa.magFilter = THREE.LinearFilter; mapa.needsUpdate = true; mapa.isTexture = false; // assim o three passa esta mesma textura a cada material, em vez de copiar
  guardado = [C.lights_pars_begin, C.lights_fragment_begin]; C.lights_pars_begin += PARS; C.lights_fragment_begin += CONTA;
  Object.assign(U, { nU: { value: nU }, nP: { value: nP }, nF: { value: nF }, nT: { value: mapa } });
}
export function desligar() {
  if (!guardado) return; const C = THREE.ShaderChunk, U = THREE.ShaderLib.physical.uniforms; [C.lights_pars_begin, C.lights_fragment_begin] = guardado; guardado = null;
  for (const k of ['nU', 'nP', 'nF', 'nT']) delete U[k]; mapa.dispose(); mapa = null; nU[0] = nU[1] = nU[2] = 0;
}
/** Desenha no mapa a luz de cada poste: {x, y, z, k}. y é a altura da lâmpada */
export function assarPostes(lista) {
  const px = SIZE / LADO, n = LADO * LADO, E = new Float32Array(n), X = new Float32Array(n), Z = new Float32Array(n), Y = new Float32Array(n), d = mapa.image.data, r = Math.ceil(ALCANCE / px);
  for (const l of lista) {
    const ci = (l.x + SIZE / 2) / px, cj = (l.z + SIZE / 2) / px, h = l.h || 7.5;
    for (let j = Math.max(0, Math.floor(cj - r)); j <= Math.min(LADO - 1, cj + r); j++) for (let i = Math.max(0, Math.floor(ci - r)); i <= Math.min(LADO - 1, ci + r); i++) {
      const dx = l.x - ((i + 0.5) * px - SIZE / 2), dz = l.z - ((j + 0.5) * px - SIZE / 2), q = Math.hypot(dx, dz); if (q > ALCANCE) continue;
      const abre = Math.min(2.1, Math.sqrt(1 + (q / h) ** 2)), some = 1 - (q / ALCANCE) ** 2, e = ((l.k * 150) / (h * h + q * q + 8)) * abre * some * some, k = j * LADO + i; E[k] += e; X[k] += dx * e; Z[k] += dz * e; Y[k] += l.y * e;
    }
  }
  const b = (v) => Math.max(0, Math.min(255, v * 255));
  for (let k = 0; k < n; k++) { const e = E[k]; if (e < 1e-4) { d[k * 4] = 0; d[k * 4 + 1] = d[k * 4 + 2] = 128; continue; } d.set([b(Math.sqrt(Math.min(e, 4) / 4)), b(X[k] / e / VAO * 0.5 + 0.5), b(Z[k] / e / VAO * 0.5 + 0.5), b((Y[k] / e + 8) / 160)], k * 4); }
  // Onde não há luz, a altura e o lado copiam os do vizinho: sem isto a borda do clarão piscaria entre dois postes de alturas diferentes
  for (let p = 0; p < 2; p++) for (let j = 1; j < LADO - 1; j++) for (let i = 1; i < LADO - 1; i++) { const k = (j * LADO + i) * 4; if (d[k] || d[k + 3]) continue; for (const o of [-4, 4, -LADO * 4, LADO * 4]) if (d[k + o + 3]) { d[k + 1] = d[k + o + 1]; d[k + 2] = d[k + o + 2]; d[k + 3] = d[k + o + 3]; break; } }
  mapa.needsUpdate = true;
}

export class Hora {
  constructor(world, post) { Object.assign(this, { world, post, nome: 'dia', molhado: false, halos: [], conta: 0, F: HORAS.dia }); this.postes = world.luzes.filter((l) => !l.loja); }
  /** Troca a hora. Refaz o céu que a lataria reflete e a sombra de longe */
  muda({ nome, molhado }, renderer) {
    const H = (this.F = HORAS[nome] || HORAS.dia), w = this.world, C = CORES_CEU; Object.assign(this, { nome, molhado });
    SUN.set(...H.sol).normalize(); w.sun.position.copy(SUN); w.sun.color.set(H.luz); w.sun.intensity = H.forca; w.amb.color.set(H.amb[0]); w.amb.groundColor.set(H.amb[1]); w.amb.intensity = H.amb[2];
    w.scene.fog.color.set(H.nev[0]); w.scene.fog.density = H.nev[1] * (molhado ? 1.25 : 1);
    for (const k in C) if (Array.isArray(H[k])) C[k].value.set(...H[k]); C.cDia.value = H.dia; C.noite.value = H.noite;
    nU[0] = H.postes; nU[1] = H.farois; nU[2] = molhado ? 1 : 0; nU[7] = H.janelas; nU[8] = H.dia;
    Object.assign(this.post.look, H.look); this.post.look.tint.setRGB(...H.tint); this.post.sol = SUN; this.post.final.uniforms.solCor.value.setRGB(...H.cSol);
    if (w.solLonge.feita) w.solLonge.feita = null; w.environment(renderer, H.env); this.conta = 0;
  }
  get acesa() { return this.F.postes > 0; }
  /** Postes mais perto da câmera e faróis dos carros em volta. `carros`: corpos, o do jogador primeiro */
  passo(t, cam, carros, nivel) {
    nU[9] = t; cam.updateMatrixWorld(); if (!this.acesa) { if (this.conta !== -1) this.post.luz.postes(cam, []); this.conta = -1; return; }
    if (this.conta-- <= 0) {
      this.conta = 7; const p = cam.position, e = cam.matrixWorld.elements, n = nivel > 2 ? PERTO : nivel > 0 ? 6 : 4;
      // O que está na frente vale mais que o que ficou para trás
      const l = []; for (const q of this.postes) { const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > 190) continue; const f = -(dx * e[8] + dz * e[10]) / (d || 1); l.push({ q, d: d * (f > 0.2 ? 1 : 1.9) + (f > 0.2 ? 0 : 12) }); }
      l.sort((a, b) => a.d - b.d); const fim = l[n]?.d ?? 190; this.perto = l.slice(0, n).map((a) => ({ q: a.q, k: Math.min(1, (fim - a.d) / 14) })); nU[3] = this.perto.length;
      this.halos = this.perto.slice(0, 6).map((a) => ({ p: new THREE.Vector3(a.q.x, a.q.y - 0.1, a.q.z), c: COR.setRGB(nU[4], nU[5], nU[6]), k: 0.03 * this.F.postes * a.k * (this.molhado ? 1.5 : 1) }));
    }
    this.perto.forEach((a, i) => nP.set([a.q.x, a.q.y, a.q.z, a.k * a.q.k], i * 4)); this.post.luz.postes(cam, this.halos);
    const p = cam.position, F = carros.filter((c) => c && c.farol !== false).map((c, i) => ({ c, d: i ? Math.hypot(c.pos.x - p.x, c.pos.z - p.z) : -1 })).filter((a) => a.d < 95).sort((a, b) => a.d - b.d).slice(0, nivel > 1 ? FAROIS : 1); nF.fill(0);
    F.forEach(({ c, d }, i) => { const g = c.model.group, f = FR.set(0, 0, 1).applyQuaternion(g.quaternion), L = (c.spec.moto ? 0.75 : 2.05), k = d < 0 ? 1 : Math.min(1, (95 - d) / 25); nF.set([c.pos.x + f.x * L, c.pos.y + (c.spec.moto ? 0.85 : 0.66), c.pos.z + f.z * L, k, f.x, f.y, f.z, c.spec.moto ? 0.05 : 0.62], i * 8); });
  }
}
const COR = new THREE.Color(), FR = new THREE.Vector3();
