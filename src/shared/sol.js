import * as THREE from 'three';

// Sol com dois mapas de sombra lado a lado: um de perto, com detalhe de centímetro em volta do jogador,
// e um de longe para a rua inteira. A sombra nasce nítida no contato e fica macia conforme quem a faz está longe.
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), O = new THREE.Vector3(), CIMA = new THREE.Vector3(0, 1, 0), G = new THREE.Matrix4();

class SombraSol extends THREE.LightShadow {
  constructor() {
    super(new THREE.OrthographicCamera(-5, 5, 5, -5, 0.5, 500));
    this.isSunLightShadow = true;
    this._cams = [0, 1].map(() => new THREE.OrthographicCamera()); this._mats = [0, 1].map(() => new THREE.Matrix4()); this._frus = [0, 1].map(() => new THREE.Frustum());
    this._cascadeData = [0, 1].map(() => new THREE.Vector4());
    this._viewportCount = 2; this._frameExtents.set(2, 1); this._viewports = [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(1, 0, 1, 1)];
    this.radius = 8; // aqui é o número de amostras do filtro: valor, não outro programa
  }
  getCamera(i = 0) { return this._cams[i]; }
  getMatrix(i = 0) { return this._mats[i]; }
  getFrustum(i = 0) { return this._frus[i]; }
  updateMatrices(luz) {
    Z.setFromMatrixPosition(luz.matrixWorld).normalize(); G.lookAt(Z, O.set(0, 0, 0), CIMA); G.extractBasis(X, Y, Z);
    [luz.longe, luz.perto].forEach((q, i) => {
      // A luz anda de pixel em pixel do mapa: a borda das sombras não treme quando o jogador se move
      const px = (q.raio * 2) / this.mapSize.x, a = q.centro.dot(X), b = q.centro.dot(Y), c = this._cams[i], fim = q.alcance + q.raio * 1.5 + 8;
      c.position.copy(q.centro).addScaledVector(X, Math.round(a / px) * px - a).addScaledVector(Y, Math.round(b / px) * px - b).addScaledVector(Z, q.alcance);
      c.quaternion.setFromRotationMatrix(G); c.left = c.bottom = -q.raio; c.right = c.top = q.raio; c.near = 0.5; c.far = fim; c.updateProjectionMatrix(); c.updateMatrixWorld();
      this._updateMatrix(c, this._mats[i], this._frus[i], this._viewports[i]);
      this._cascadeData[i].set(q.normal, q.folga / (fim - 0.5), 1 / (fim - 0.5), 0.25 / q.raio); // afastamento pela normal, folga, metro → profundidade, metro → textura
    });
  }
}

export class Sol extends THREE.Light {
  constructor(cor, forca) {
    super(cor, forca);
    this.isSunLight = true; this.type = 'SunLight'; this.castShadow = true;
    this.longe = { centro: new THREE.Vector3(), raio: 85, alcance: 260, normal: 0.07, folga: 0.16 };
    this.perto = { centro: new THREE.Vector3(), raio: 12, alcance: 200, normal: 0.016, folga: 0.014 };
    this.shadow = new SombraSol();
  }
  dispose() { this.shadow.dispose(); this.shadow.map = null; }
}

const troca = (nome, de, ate, novo) => {
  const t = THREE.ShaderChunk[nome], a = t.indexOf(de), r = a < 0 ? -1 : t.slice(a).search(ate), b = a + r;
  if (r < 0) return console.error('sol.js: trecho não encontrado em ' + nome);
  THREE.ShaderChunk[nome] = t.slice(0, a) + novo + t.slice(b);
};
// Cinco amostras deixavam a sombra em pontinhos; doze, com o mesmo giro por pixel, já saem lisas
troca('shadowmap_pars_fragment', 'shadow = (\n', ';', `if(shadowIntensity<=0.)return 1.;
#ifdef LEVE
vec2 q0=radius*vec2(.6,.25),q1=vec2(-q0.y,q0.x);shadow=.25*(texture(shadowMap,vec3(shadowCoord.xy+q0,shadowCoord.z))+texture(shadowMap,vec3(shadowCoord.xy-q0,shadowCoord.z))+texture(shadowMap,vec3(shadowCoord.xy+q1,shadowCoord.z))+texture(shadowMap,vec3(shadowCoord.xy-q1,shadowCoord.z)));
#else
shadow=0.;for(int i=0;i<12;i++)shadow+=texture(shadowMap,vec3(shadowCoord.xy+vogelDiskSample(i,12,phi)*radius,shadowCoord.z));shadow/=12.;
#endif
`);
troca('shadowmap_pars_fragment', 'float getSunShadow(', /#endif\s+#if NUM_POINT_LIGHT_SHADOWS > 0\s+#if/, `
    #if defined( SHADOWMAP_TYPE_PCF )
    // Distância de quem faz a sombra: seis comparações recuadas, cada uma mais aberta. Dela sai o tamanho da penumbra
    float solMapa(sampler2DShadow m,vec3 q,vec4 C,float menor,float n,float phi){
      #ifdef LEVE
      q.z-=C.y; if(q.z>=1.)return 1.; vec2 o=vec2(C.w,C.w*2.)*menor*.7; return .5*(texture(m,vec3(q.xy+o,q.z))+texture(m,vec3(q.xy-o,q.z)));
      #endif
      q.z-=C.y; if(q.z>=1.)return 1.; vec2 k=vec2(C.w,C.w*2.); float r=menor;
      if(n>5.5){ float d=0.,o=.25,ant=0.; for(int i=0;i<6;i++){ d+=(1.-texture(m,vec3(q.xy+vogelDiskSample(i,6,phi+1.)*k*(menor+o*.013),q.z-o*C.z)))*(o-ant)*1.5; ant=o;o*=2.3; } r=clamp(d*.018,menor,.55); }
      float s=0.,t=0.; for(int i=0;i<16;i++){ if(float(i)>=n)break; s+=texture(m,vec3(q.xy+vogelDiskSample(i,int(n),phi)*k*r,q.z)); t+=1.; }
      return s/t; }
    // Mapa parado, para o que passa da borda dos outros dois (ver Longe): refeito só de vez em quando
    float solLonge(float phi){
      #ifdef SOMBRA_LONGE
      vec3 q=vDirectionalShadowCoord[0].xyz;q.z+=directionalLightShadows[0].shadowBias; vec2 f=abs(q.xy*2.-1.); float d=max(f.x,f.y); if(d>=.995||q.z>=1.)return 1.;
      #ifdef LEVE
      return mix(texture(directionalShadowMap[0],q),1.,smoothstep(.9,.995,d));
      #endif
      float s=0.;for(int i=0;i<4;i++)s+=texture(directionalShadowMap[0],vec3(q.xy+vogelDiskSample(i,4,phi)*1.3/directionalLightShadows[0].shadowMapSize,q.z)); return mix(s*.25,1.,smoothstep(.9,.995,d));
      #else
      return 1.;
      #endif
    }
    float getSunShadow(sampler2DShadow m,SunLightShadow S,int id){
      int o=id*SUN_LIGHT_CASCADES; vec3 w=vSunShadowWorldPosition.xyz,N=vSunShadowWorldNormal; float phi=interleavedGradientNoise(gl_FragCoord.xy)*PI2,s=1.;
      vec4 A=sunShadowCascade[o],B=sunShadowCascade[o+1]; vec3 b=(sunShadowMatrix[o+1]*vec4(w+N*B.x,1.)).xyz; vec2 e=abs(vec2(b.x*4.-3.,b.y*2.-1.)); float p=1.-smoothstep(.84,.97,max(e.x,e.y));
      if(p<1.){ vec3 a=(sunShadowMatrix[o]*vec4(w+N*A.x,1.)).xyz; vec2 f=abs(vec2(a.x*4.-1.,a.y*2.-1.)); float dentro=max(f.x,f.y); float g=smoothstep(.9,.995,dentro); if(g>0.)s=solLonge(phi); if(g<1.)s=mix(solMapa(m,a,A,.6/(A.w*S.shadowMapSize.x),S.shadowRadius,phi),s,g); }
      if(p>0.)s=mix(s,solMapa(m,b,B,.9/(B.w*S.shadowMapSize.x),S.shadowRadius,phi),p);
      return mix(1.,s,S.shadowIntensity); }
    #else
    float getSunShadow(sampler2D m,SunLightShadow S,int id){return 1.;}
    #endif
	`);
// Com sol e uma luz direcional com sombra na mesma cena, a direcional é o mesmo sol visto de longe: não ilumina, só empresta o mapa
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace('uniform bool receiveShadow;', 'uniform bool receiveShadow;\n#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0 && NUM_DIR_LIGHT_SHADOWS == 1\n#define SOMBRA_LONGE\n#endif');
{
  const t = THREE.ShaderChunk.lights_fragment_begin, i = t.indexOf('directionalLight = directionalLights[ i ];'), f = t.indexOf('RE_Direct( directLight', i), fim = t.indexOf(';', f) + 1;
  if (i < 0 || f < 0) console.error('sol.js: trecho não encontrado em lights_fragment_begin');
  else THREE.ShaderChunk.lights_fragment_begin = `${t.slice(0, i)}\n\t\t#if ! defined( SOMBRA_LONGE )\n\t\t${t.slice(i, fim)}\n\t\t#endif\n${t.slice(fim)}`;
}

/** Sombra do que não sai do lugar, até centenas de metros. Só se refaz quando o jogador anda bastante */
export class Longe extends THREE.DirectionalLight {
  constructor(sol, raio = 420, refaz = 45) {
    super(0xffffff, 0); Object.assign(this, { sol, raio, refaz, feita: null }); this.castShadow = true;
    const s = this.shadow; s.mapSize.set(2048, 2048); s.autoUpdate = false; Object.assign(s.camera, { left: -raio, right: raio, top: raio, bottom: -raio, near: 1, far: 1500 }); s.bias = -0.0006; s.normalBias = 0.5;
    s.camera.layers.set(1); // só entra o que for marcado em `marca`
  }
  marca(raiz) { raiz.traverse((o) => o.layers.enable(1)); }
  segue(foco) {
    if (this.feita && this.feita.distanceToSquared(foco) < this.refaz * this.refaz) return; (this.feita ??= new THREE.Vector3()).copy(foco);
    this.target.position.copy(foco); this.position.copy(this.sol.position).normalize().multiplyScalar(750).add(foco); this.shadow.needsUpdate = true;
  }
}
