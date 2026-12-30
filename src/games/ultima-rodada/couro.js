import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from '../../shared/util.js';
import { caixaRuido, ruido3 } from '../../shared/ruido.js';

// Materiais da mão em primeira pessoa: pele (foto + poros, pelos e veias) e luva (pintura de luvas.js + grão de couro ou pano).
// Todo o relevo nasce da pose de montagem, então acompanha o dedo quando ele dobra.

// Relevo que se repete sem emenda. RG = inclinação, B = altura, A = segunda altura (poro, trama)
function relevo(n, altura) {
  const H = new Float32Array(n * n), H2 = new Float32Array(n * n), D = new Uint8Array(n * n * 4);
  altura(H, H2, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, a = H[j * n + ((i + 1) % n)] - H[j * n + ((i + n - 1) % n)], b = H[((j + 1) % n) * n + i] - H[((j + n - 1) % n) * n + i];
    D[k * 4] = Math.max(0, Math.min(255, 128 + a * 300)); D[k * 4 + 1] = Math.max(0, Math.min(255, 128 + b * 300)); D[k * 4 + 2] = Math.max(0, Math.min(255, H[k] * 255)); D[k * 4 + 3] = Math.max(0, Math.min(255, H2[k] * 255));
  }
  const t = new THREE.DataTexture(D, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
// Células irregulares: a distância entre as duas sementes mais perto desenha a rachadura do couro e as linhas da pele
function celulas(n, q, semente, estica = 1) {
  const r = rng(semente), S = new Float32Array(q * q * 3), o = new Float32Array(n * n * 2); for (let i = 0; i < S.length; i++) S[i] = r();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / n) * q, y = (j / n) * q, cx = Math.floor(x), cy = Math.floor(y); let a = 9, b = 9, id = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const k = (((cy + v + q) % q) * q + ((cx + u + q) % q)) * 3, dx = cx + u + S[k] - x, dy = (cy + v + S[k + 1] - y) * estica, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; id = S[k + 2]; } else if (d < b) b = d; }
    o[(j * n + i) * 2] = b - a; o[(j * n + i) * 2 + 1] = id;
  }
  return o;
}
const passo = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let T = null;
function texturas() {
  if (T) return T;
  const couro = relevo(512, (H, H2, n) => { const A = celulas(n, 23, 5), B = celulas(n, 47, 9), C = celulas(n, 7, 3, 1.6); for (let k = 0; k < H.length; k++) { const a = passo(0.02, 0.34, A[k * 2]), b = passo(0, 0.4, B[k * 2]), c = passo(0, 0.07, C[k * 2]); H[k] = (a * (0.62 + 0.3 * A[k * 2 + 1]) + b * 0.16) * (0.72 + 0.28 * c); H2[k] = B[k * 2 + 1]; } });
  const pele = relevo(512, (H, H2, n) => { const A = celulas(n, 31, 11, 1.25), B = celulas(n, 64, 17), r = rng(4); for (let k = 0; k < H.length; k++) H[k] = passo(0, 0.42, A[k * 2]) * 0.5 + passo(0, 0.5, B[k * 2]) * 0.28 + 0.1 * A[k * 2 + 1];
    for (let q = 0; q < 420; q++) { const x = r() * n, y = r() * n, R = 2.2 + r() * 1.8; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const d = Math.hypot(i, j) / R; if (d < 1) { const k = ((((y + j) | 0) + n) % n) * n + ((((x + i) | 0) + n) % n); H[k] -= (1 - d * d) * 0.3; H2[k] = Math.max(H2[k], 1 - d); } } } });
  const pano = relevo(256, (H, H2, n) => { const f = 16, r = rng(8), fio = Array.from({ length: 64 }, () => 0.75 + 0.5 * r()); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i / n) * f, v = (j / n) * f, a = Math.floor(u), b = Math.floor(v), cima = (a + b) % 4 < 2, w = cima ? Math.sin((u - a) * Math.PI) * fio[a] : Math.sin((v - b) * Math.PI) * fio[b + 16]; H[j * n + i] = 0.25 + 0.45 * w; H2[j * n + i] = cima ? fio[a] - 0.5 : fio[b + 16] - 0.5; } });
  // Pelos do braço e a tatuagem, desenhados no braço aberto
  const cv = (w, h, f, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); f(x, w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const pelos = cv(1024, 1024, (x, n) => { x.fillStyle = '#000'; x.fillRect(0, 0, n, n); const r = rng(21); x.lineCap = 'round'; for (let i = 0; i < 230; i++) { const a = r() * n, b = r() * n, l = 70 + r() * 130, s = -0.35 + (r() - 0.5) * 0.7, c = (r() - 0.5) * 60; for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { if (a + dx < -220 || a + dx > n + 220 || b + dy < -220 || b + dy > n + 220) continue; for (let k = 0; k < 6; k++) { const t0 = k / 6, t1 = (k + 1) / 6, P = (t) => [a + dx + Math.sin(s) * l * t + c * t * t, b + dy - Math.cos(s) * l * t]; x.strokeStyle = `rgba(255,255,255,${(0.95 - t0 * 0.75) * (0.55 + 0.45 * ((i * 37) % 10) / 10)})`; x.lineWidth = 2.6 * (1 - t0 * 0.75); x.beginPath(); x.moveTo(...P(t0)); x.lineTo(...P(t1)); x.stroke(); } } } }, true);
  return (T = { couro, pele, pano, pelos });
}
const RUIDO = `
${ruido3('nn')}
// Textura pelos três lados: devolve a inclinação no espaço da peça e guarda a altura
float gH,gB;vec3 tres(sampler2D t,vec3 p,vec3 w,float k){vec4 a=texture2D(t,p.zy*k),b=texture2D(t,p.xz*k),c=texture2D(t,p.xy*k);gH=a.b*w.x+b.b*w.y+c.b*w.z;gB=a.a*w.x+b.a*w.y+c.a*w.z;a.rg=a.rg*2.-1.;b.rg=b.rg*2.-1.;c.rg=c.rg*2.-1.;return vec3(0.,a.g,a.r)*w.x+vec3(b.r,0.,b.g)*w.y+vec3(c.r,c.g,0.)*w.z;}
`;

const VERT = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 plano,extra;varying vec4 vP,vE;varying vec3 vR,vN,vJ0,vJ1,vJ2;').replace('#include <begin_vertex>', `#include <begin_vertex>
  vP=plano;vE=extra;vR=position;vN=normal; mat3 J=mat3(modelViewMatrix);
  #ifdef USE_SKINNING
  J=J*mat3(skinMatrix);
  #endif
  vJ0=J[0];vJ1=J[1];vJ2=J[2];`); };
const COMUM = `#include <common>
  varying vec4 vP,vE;varying vec3 vR,vN,vJ0,vJ1,vJ2;uniform float lado;uniform vec4 quadro;${RUIDO}
  float R,gA,oc,PE;vec3 gG;float linha(float d,float l){return exp(-d*d/(l*l));}`;
// gG = inclinação do grão no espaço da mão; gA = altura contínua, em metros
const RELEVO = `vec3 g=vJ0*gG.x+vJ1*gG.y+vJ2*gG.z; g/=max(length(vJ0),1e-5); g-=normal*dot(g,normal); normal=normalize(normal-g);
  vec3 q=-vViewPosition,dx=dFdx(q),dy=dFdy(q),r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1); normal=normalize(abs(det)*normal-sign(det)*(dFdx(gA)*r1+dFdy(gA)*r2));`;
const OCLUI = '{reflectedLight.indirectDiffuse*=mix(vec3(oc),pow(vec3(oc),vec3(.62,1.02,1.16)),PE);reflectedLight.indirectSpecular*=oc*oc;}', SEM_BORRAO = '#include <dithering_fragment>\ngl_FragColor.a=2.;';

// A luz do céu vem mais de cima e da esquerda de quem joga: um lado da mão clareia e o outro escurece, em qualquer mapa
const CONTRASTE = `{ float k=dot(normal,normalize(vec3(-.42,.80,.42))),q=smoothstep(-.85,.95,k); reflectedLight.indirectDiffuse*=mix(.34,1.42,q)*mix(SOMBRA,LUZ,smoothstep(-.4,.5,k)); }`;

// Como a luz bate na pele. O sol entra na carne e se espalha: o vermelho anda uns 3 mm, o verde 1, o azul quase nada. Por isso a virada
// da sombra fica vermelha, o relevo fino some no vermelho e o dedo contra o sol acende. Por cima, dois brilhos: o fosco da pele e o fino do óleo
const PELE_LUZ = `#include <lights_physical_pars_fragment>
  vec3 gN;float gDedo,gUnha,gCav,gSom=1.;
  float brilho(vec3 N,vec3 V,vec3 L,float r,float f0){ float a=r*r; vec3 H=normalize(V+L); float vh=saturate(dot(V,H)); return D_GGX(a,saturate(dot(N,H)))*V_GGX_SmithCorrelated(a,saturate(dot(N,L)),saturate(dot(N,V)))*(f0+(1.-f0)*pow(1.-vh,5.)); }
  void RE_Pele(const in IncidentLight dl,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 cc,const in PhysicalMaterial m,inout ReflectedLight r){
    vec3 L=dl.direction,W=mix(vec3(.17,.065,.03),vec3(.50,.20,.09),gDedo)*(1.-gUnha*.7); float kn=dot(N,L),kg=dot(gN,L);
    vec3 k=mix(vec3(kg),vec3(kn),vec3(.45,.75,.95)),f=pow(clamp((k+W)/(1.+W),0.,1.),1.+W)*(2.+W)/(2.+2.*W);
    float s=mix(gSom,1.,smoothstep(.10,-.06,kg)*.75); vec3 S=pow(vec3(s),vec3(.55,.92,1.))*dl.color; // a borda da sombra da arma também sangra
    r.directDiffuse+=S*f*m.diffuseContribution*RECIPROCAL_PI;
    r.directDiffuse+=dl.color*mix(gSom,1.,.4)*pow(saturate(dot(V,-normalize(L+gN*.4))),3.)*gDedo*(1.-gUnha)*vec3(.20,.030,.010); // dedo contra a luz
    float e=mix(brilho(N,V,L,m.roughness,.028)*.80+brilho(normalize(mix(gN,N,.7)),V,L,m.roughness*.56,.028)*.34,brilho(N,V,L,m.roughness,.045),gUnha);
    r.directSpecular+=dl.color*gSom*saturate(kn)*e*gCav; }
  #ifndef LEVE
  #undef RE_Direct
  #define RE_Direct RE_Pele
  #endif`;
const PELE_SOMBRA = THREE.ShaderChunk.lights_fragment_begin.replace('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', 'gSom = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap');

/** Tom da pele, multiplicado pela foto */
export const TOM = { value: new THREE.Vector3(0.545, 0.5, 0.445) };
/** Pele de verdade: cor e relevo de tools/mao_pele.py, poros e pelos por cima, unha com brilho e luz que entra na carne */
export function materialPele(lado, { cor, relevo }, quadro) {
  const t = texturas(), m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { caixaR: caixaRuido, tMao: { value: cor }, tRel: { value: relevo }, tPele: { value: t.pele }, tPelos: { value: t.pelos }, tom: TOM, lado: { value: lado }, quadro: { value: new THREE.Vector4(quadro.x0, quadro.z0, quadro.w, quadro.h) } }); VERT(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', COMUM + `
      uniform sampler2D tMao,tRel,tPele,tPelos;uniform vec3 tom;vec2 dR;float UN;
      float unha(vec2 p,vec2 c,vec2 r){vec2 d=(p-c)/r;return smoothstep(1.06,.94,length(d));}`)
      .replace('#include <color_fragment>', `{ vec3 n0=normalize(vN),w=pow(abs(n0),vec3(4.));w/=w.x+w.y+w.z; vec3 p=vR; float dor=smoothstep(-.28,.28,vE.x),k=step(0.,vE.x);
        vec2 e=vec2(.5,1.)/quadro.zw,a=(vP.xy-quadro.xy)*e,b=(vP.zw-quadro.xy)*e+vec2(.5,0.),ax=dFdx(a),ay=dFdy(a),bx=dFdx(b),by=dFdy(b); vec3 C=mix(textureGrad(tMao,b,bx,by).rgb,textureGrad(tMao,a,ax,ay).rgb,dor);
        vec2 u=mix(b,a,k),ux=mix(bx,ax,k),uy=mix(by,ay,k); float h0=textureGrad(tRel,u,ux,uy).r; 
        #ifndef LEVE
        dR=vec2(textureGrad(tRel,u+ux,ux,uy).r,textureGrad(tRel,u+uy,ux,uy).r)-h0; dR*=.0026*smoothstep(.0,.35,abs(vE.x)); // 1 = 3,4 mm de relevo
        #endif
        
        #ifdef LEVE
        float s1=nn(p*26.); UN=0.; C=mix(C,C*C*1.45,.45)*tom*mix(vec3(1.14,1.17,1.24),vec3(1.),dor*.8+(1.-dor)*.2); C*=.88+.14*s1; C*=mix(.80,1.06,smoothstep(.40,.66,h0));
        oc=1.-smoothstep(.03,.40,vE.y)*.60; C*=mix(vec3(1.),vec3(.84,.62,.56),smoothstep(.05,.42,vE.y)); if(vE.z>-.02){float s=smoothstep(-.0065,0.,vE.z);C*=1.-.40*s;oc*=1.-.55*s;}
        R=.44+.16*s1+(.5-h0)*.5; gG=vec3(0.); gA=0.; PE=1.; diffuseColor.rgb=C;
        #else
        float px=length(fwidth(p)),fino=1.-smoothstep(.00025,.0011,px),braco=smoothstep(.02,.09,p.z); vec2 d=vP.xy;
        UN=max(max(max(unha(d,vec2(-.0563,-.1660),vec2(.0062,.0068)),unha(d,vec2(-.0121,-.1826),vec2(.0064,.0070))),max(unha(d,vec2(.0254,-.1730),vec2(.0060,.0066)),unha(d,vec2(.0487,-.1394),vec2(.0050,.0056)))),unha(d,vec2(-.0915,-.0775),vec2(.0076,.0082)))*smoothstep(.2,.45,vE.x);
        vec3 g=tres(tPele,p,w,34.);float h=gH,poro=gB,s1=nn(p*26.),s2=nn(p*75.),s3=nn(p*9.+4.);
        C=mix(C,C*C*1.45,.45*(1.-UN*.6))*tom*mix(vec3(1.14,1.17,1.24),vec3(1.),dor*(.6+.4*braco)+(1.-dor)*braco*.45); // sol nas costas da mão, palma mais clara
        C=mix(C,C*vec3(1.10,.86,.82),smoothstep(.45,.85,s2*.55+s3*.45)*.45*(1.-UN)); C*=.93+.14*s1; // sangue mais perto da superfície
        C*=1.-(1.-h)*.16*(1.-UN); C*=1.-.24*poro*fino*(1.-UN); C*=mix(.80,1.06,smoothstep(.40,.66,h0)); // fundo dos vincos e dos poros
        float pl=texture2D(tPelos,d*vec2(17.,-17.)+vec2(.37,.1)).r*dor*(smoothstep(.02,.10,p.z)*(.55+.6*s1)+.12*smoothstep(-.02,-.06,p.z)*step(-.13,p.z)); gA=pl*.00010*fino; C=mix(C,vec3(.040,.022,.014),clamp(pl,0.,1.)*.72);
        oc=1.-smoothstep(.03,.40,vE.y)*.60; C*=mix(vec3(1.),vec3(.84,.62,.56),smoothstep(.05,.42,vE.y)); if(vE.z>-.02){float s=smoothstep(-.0065,0.,vE.z);C*=1.-.40*s;oc*=1.-.55*s;} // sombra na borda da luva
        R=.47-.10*h+.16*s1+(.5-h0)*.5; R=mix(R,.36,smoothstep(.55,.9,s2)*.4*(1.-braco*.5)); R=mix(R,.20,UN); gG=g*mix(.27,.02,UN)*fino; PE=1.-UN*.5; diffuseColor.rgb=C;
        #endif
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(R,.05,1.);').replace('#include <normal_fragment_maps>', `\n#ifndef LEVE\n{${RELEVO.replace('dFdx(gA)', '(dFdx(gA)+dR.x)').replace('dFdy(gA)', '(dFdy(gA)+dR.y)')}}\n#endif\n`)
      .replace('#include <lights_physical_pars_fragment>', PELE_LUZ).replace('#include <lights_fragment_begin>', 'gN=nonPerturbedNormal;gUnha=UN;gCav=oc;gDedo=max(smoothstep(-.085,-.115,vP.w),smoothstep(-.050,-.066,vP.x)*step(vP.y,-.02));\n' + PELE_SOMBRA)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${CONTRASTE.replace('SOMBRA', 'vec3(.96,.80,.76)').replace('LUZ', 'vec3(1.02,1.,.985)')}
        { float fr=pow(1.-saturate(dot(normal,geometryViewDir)),3.5); reflectedLight.indirectSpecular+=reflectedLight.indirectDiffuse*fr*.55*(.4+.6*saturate(dot(normal,vec3(-.3,.9,.2))))*oc; } // óleo e penugem na contraluz`)
      .replace('#include <aomap_fragment>', OCLUI).replace('#include <dithering_fragment>', SEM_BORRAO);
  };
  m.customProgramCacheKey = () => 'pele4'; return m;
}

/** Luva: cor e relevo pintados em luvas.js, grão de pano ou couro por cima. `U` guarda as texturas, trocadas quando muda a luva */
export function materialLuva(lado, U, quadro) {
  const t = texturas(), m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { caixaR: caixaRuido, tCor: U.cor, tFino: U.fino, tCouro: { value: t.couro }, tPano: { value: t.pano }, lado: { value: lado }, quadro: { value: new THREE.Vector4(quadro.x0, quadro.z0, quadro.w, quadro.h) } }); VERT(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', COMUM + 'uniform sampler2D tCor,tFino,tCouro,tPano;vec2 uX,uY;vec4 F;')
      .replace('#include <color_fragment>', `{ vec3 n0=normalize(vN),w=pow(abs(n0),vec3(4.));w/=w.x+w.y+w.z; vec3 p=vR; float k=step(0.,vE.x),dor=smoothstep(-.07,.07,vE.x);
        vec2 ax=dFdx(vP.xy),ay=dFdy(vP.xy),bx=dFdx(vP.zw),by=dFdy(vP.zw),e=vec2(.5,1.)/quadro.zw,a=(vP.xy-quadro.xy)*e,b=(vP.zw-quadro.xy)*e+vec2(.5,0.); uX=mix(bx,ax,k);uY=mix(by,ay,k);
        vec3 C=mix(textureGrad(tCor,b,bx*e,by*e).rgb,textureGrad(tCor,a,ax*e,ay*e).rgb,dor); F=textureGrad(tFino,mix(b,a,k),uX*e,uY*e);
        
        #ifdef LEVE
        float gr=F.a,co=smoothstep(.55,.95,gr),s1=nn(p*34.),fundo=smoothstep(.02,.36,vE.y),gasto=smoothstep(.10,.42,-vE.y)*.68,ba=smoothstep(.0009,0.,vE.z);
        C*=.86+.26*s1; C=mix(C,C*1.35+vec3(.016,.014,.012),gasto*.42*(.4+co*.6)); C*=1.-.38*fundo; R=F.b*(.90+.20*s1); R=mix(R,R*.80,gasto*co); oc=(1.-.45*fundo)*(1.-.55*ba); C*=1.-.35*ba; PE=0.; gG=vec3(0.); gA=0.; diffuseColor.rgb=C;
        #else
        float px=length(fwidth(p)),fino=1.-smoothstep(.00025,.0011,px),s1=nn(p*34.),s2=nn(p*120.),gr=F.a,co=smoothstep(.55,.95,gr),pa=smoothstep(.45,.05,gr),ca=1.-co-pa;
        vec3 g=tres(tCouro,p,w,46.);float h=gH; vec3 g2=tres(tPano,p,w,150.);float h2=gH,f2=gB; gA=0.;
        gG=(g*(co*.20+ca*.07)+g2*pa*.34)*fino; C*=1.+(co*(h-.55)*.38+pa*(h2-.42)*.75+pa*(f2-.4)*.3+ca*(nn(p*850.)-.5)*.42)*mix(.35,1.,fino);
        C*=.86+.26*s1; float fundo=smoothstep(.02,.36,vE.y),gasto=smoothstep(.10,.42,-vE.y)*(.35+.65*s2);
        C=mix(C,C*1.35+vec3(.016,.014,.012),gasto*.42*(.4+co*.6)); C*=1.-.38*fundo; C=mix(C,C*vec3(.74,.68,.60),smoothstep(.55,.85,nn(p*17.+9.)*.7+s2*.3)*.35); // suor e poeira
        R=F.b*(.90+.20*s1); R=mix(R,R*.80,gasto*co); float ba=smoothstep(.0009,0.,vE.z); oc=(1.-.45*fundo)*(1.-.55*ba); C*=1.-.35*ba; PE=0.; diffuseColor.rgb=C;
        #endif
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(R,.05,1.);').replace('#include <normal_fragment_maps>', `{
        #ifdef LEVE
        vec3 q=-vViewPosition,dx=dFdx(q),dy=dFdy(q);
        #else
        ${RELEVO}
        #endif
        vec3 a1=cross(dy,normal),a0=cross(normal,dx),T=a1*uX.x+a0*uY.x,B=a1*uX.y+a0*uY.y;float de=max(dot(T,T),dot(B,B));if(de>0.){vec2 i=(F.rg*2.-1.)*1.6;float z=inversesqrt(de);normal=normalize(normal-(T*i.x+B*i.y)*z);} }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${CONTRASTE.replace('SOMBRA', 'vec3(.92,.96,1.04)').replace('LUZ', 'vec3(1.)')}
        { float fr=pow(1.-saturate(dot(normal,geometryViewDir)),4.); reflectedLight.indirectDiffuse*=1.+fr*(1.-smoothstep(.4,.9,F.a))*.9; } // penugem do pano na contraluz`)
      .replace('#include <aomap_fragment>', OCLUI).replace('#include <dithering_fragment>', SEM_BORRAO);
  };
  m.customProgramCacheKey = () => 'luva2'; return m;
}

// Relógio do braço esquerdo: a pulseira segue a pele e o mostrador traz a hora de verdade
let hora = null;
export function relogio(pele) {
  if (hora) return hora;
  const Z = 0.093, P = pele.pos, N = 72, raio = new Float32Array(N); let cx = 0, cy = 0, c = 0;
  for (let i = 0; i < pele.n; i++) if (Math.abs(P[i * 3 + 2] - Z) < 0.012) { cx += P[i * 3]; cy += P[i * 3 + 1]; c++; } cx /= c; cy /= c;
  for (let i = 0; i < pele.n; i++) if (Math.abs(P[i * 3 + 2] - Z) < 0.012) { const x = P[i * 3] - cx, y = P[i * 3 + 1] - cy, a = (Math.atan2(y, x) / (Math.PI * 2) + 1) * N, r = Math.hypot(x, y); for (let k = -4; k <= 4; k++) { const q = ((Math.round(a) + k) % N + N) % N; raio[q] = Math.max(raio[q], r * Math.cos((k / N) * 6.283)); } }
  for (let k = 0; k < 3; k++) { const o = raio.slice(); for (let i = 0; i < N; i++) raio[i] = o[(i + N - 1) % N] * 0.25 + o[i] * 0.5 + o[(i + 1) % N] * 0.25; }
  const perfil = [[-10, -0.6], [-10.6, 0.9], [-9.6, 2.2], [-4, 2.7], [4, 2.7], [9.6, 2.2], [10.6, 0.9], [10, -0.6]], pos = [], idx = [], M = perfil.length;
  for (let i = 0; i < N; i++) for (const [z, r] of perfil) { const a = (i / N) * Math.PI * 2, R = raio[i] + r / 1000; pos.push(cx + Math.cos(a) * R, cy + Math.sin(a) * R, Z + z / 1000); }
  for (let i = 0; i < N; i++) for (let k = 0; k < M - 1; k++) { const a = i * M + k, b = ((i + 1) % N) * M + k; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const fosco = (o) => { const f = o.onBeforeCompile; o.onBeforeCompile = (s, r) => { f?.call(o, s, r); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', SEM_BORRAO); }; return o; }, borracha = fosco(new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.72, side: THREE.DoubleSide })), caixa = fosco(new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.42 })), aco = fosco(new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 0.3, metalness: 1 }));
  const o = new THREE.Group(), grupo = new THREE.Group(), topo = cy + raio[(N * 3) / 4] + 0.0015, bloco = (w, h, d, r, mat, y) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat); m.position.set(cx, y, Z); o.add(m); return m; }; grupo.add(new THREE.Mesh(g, borracha), o); 
  bloco(0.036, 0.0085, 0.04, 0.0036, caixa, topo + 0.003); bloco(0.0315, 0.0024, 0.0335, 0.0011, aco, topo + 0.0076); for (const [x, z] of [[1, 0.011], [1, -0.011], [-1, 0.011], [-1, -0.011]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.003, 16).rotateZ(Math.PI / 2), aco); b.position.set(cx + x * 0.0184, topo + 0.0032, Z + z); o.add(b); }
  const tela = document.createElement('canvas'); tela.width = 256; tela.height = 216; const x = tela.getContext('2d'), tx = new THREE.CanvasTexture(tela); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; let antes = '';
  const f = new THREE.Mesh(new THREE.PlaneGeometry(0.0268, 0.0226), fosco(new THREE.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.12, metalness: 0 }))); f.rotation.set(-Math.PI / 2, 0, Math.PI / 2, 'YXZ'); f.position.set(cx, topo + 0.0089, Z); o.add(f);
  o.acerta = () => { const d = new Date(), s = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); if (s === antes) return; antes = s; x.fillStyle = '#8f9a86'; x.fillRect(0, 0, 256, 216); x.fillStyle = '#10140f'; x.fillRect(0, 0, 256, 34); x.fillStyle = '#b9c4ae'; x.font = "700 22px Arial"; x.textAlign = 'center'; x.fillText('MARÉ · 200 M', 128, 25); x.fillStyle = '#151a13'; x.font = "italic 800 88px 'Archivo Variable', Arial"; x.fillText(s, 128, 134); x.font = "700 30px Arial"; x.fillText(['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'][d.getDay()] + '  ' + d.getDate() + '/' + (d.getMonth() + 1), 128, 188); tx.needsUpdate = true; };
  o.position.set(cx * 2, cy * 2, 0); o.rotation.z = Math.PI; // visor do lado de dentro do pulso, como quem usa arma longa
  grupo.acerta = o.acerta; o.acerta(); return (hora = grupo);
}
