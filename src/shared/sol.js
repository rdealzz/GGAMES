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
troca('shadowmap_pars_fragment', 'shadow = (\n', ';', `shadow=0.;for(int i=0;i<12;i++)shadow+=texture(shadowMap,vec3(shadowCoord.xy+vogelDiskSample(i,12,phi)*radius,shadowCoord.z));shadow/=12.`);
troca('shadowmap_pars_fragment', 'float getSunShadow(', /#endif\s+#if NUM_POINT_LIGHT_SHADOWS > 0\s+#if/, `
    #if defined( SHADOWMAP_TYPE_PCF )
    // Distância de quem faz a sombra: seis comparações recuadas, cada uma mais aberta. Dela sai o tamanho da penumbra
    float solMapa(sampler2DShadow m,vec3 q,vec4 C,float menor,float n,float phi){
      q.z-=C.y; if(q.z>=1.)return 1.; vec2 k=vec2(C.w,C.w*2.); float r=menor;
      if(n>5.5){ float d=0.,o=.25,ant=0.; for(int i=0;i<6;i++){ d+=(1.-texture(m,vec3(q.xy+vogelDiskSample(i,6,phi+1.)*k*(menor+o*.013),q.z-o*C.z)))*(o-ant)*1.5; ant=o;o*=2.3; } r=clamp(d*.018,menor,.55); }
      float s=0.,t=0.; for(int i=0;i<16;i++){ if(float(i)>=n)break; s+=texture(m,vec3(q.xy+vogelDiskSample(i,int(n),phi)*k*r,q.z)); t+=1.; }
      return s/t; }
    float getSunShadow(sampler2DShadow m,SunLightShadow S,int id){
      int o=id*SUN_LIGHT_CASCADES; vec3 w=vSunShadowWorldPosition.xyz,N=vSunShadowWorldNormal; float phi=interleavedGradientNoise(gl_FragCoord.xy)*PI2,s=1.;
      vec4 A=sunShadowCascade[o],B=sunShadowCascade[o+1]; vec3 b=(sunShadowMatrix[o+1]*vec4(w+N*B.x,1.)).xyz; vec2 e=abs(vec2(b.x*4.-3.,b.y*2.-1.)); float p=1.-smoothstep(.84,.97,max(e.x,e.y));
      if(p<1.){ vec3 a=(sunShadowMatrix[o]*vec4(w+N*A.x,1.)).xyz; vec2 f=abs(vec2(a.x*4.-1.,a.y*2.-1.)); float dentro=max(f.x,f.y); if(dentro<.995)s=mix(solMapa(m,a,A,.6/(A.w*S.shadowMapSize.x),S.shadowRadius,phi),1.,smoothstep(.9,.995,dentro)); }
      if(p>0.)s=mix(s,solMapa(m,b,B,.9/(B.w*S.shadowMapSize.x),S.shadowRadius,phi),p);
      return mix(1.,s,S.shadowIntensity); }
    #else
    float getSunShadow(sampler2D m,SunLightShadow S,int id){return 1.;}
    #endif
	`);
