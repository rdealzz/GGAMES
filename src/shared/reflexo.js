import * as THREE from 'three';

// Reflexo do lugar de verdade: uma câmera de seis lados fotografa a rua em volta, um pedaço por quadro.
// A lataria, os vidros e o metal da arma leem essa foto em vez do céu genérico, e pegam dela também a luz rebatida das paredes.
const ORDEM = [0, 4, 1, 5, 3, 0, 4, 1, 5, 2]; // o céu muda pouco: entra uma vez a cada dez
// Os valores vivem fora da classe: o material fica guardado entre partidas e continua lendo do mesmo lugar
export const valoresSonda = () => ({ sonda: { value: null }, sondaP: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, -9999, 0)) }, sondaQ: { value: new THREE.Matrix3() }, sondaC: { value: new THREE.Vector3() }, sondaK: { value: new THREE.Vector4(0, 8, 14, 0) } });
export class Sonda {
  constructor(renderer, u, { lado = 256, perto = 0.25, longe = 220, rua = 14 } = {}) {
    this.r = renderer; this.n = 0; this.vez = 0; this.cheia = false;
    this.vazio = new THREE.WebGLCubeRenderTarget(1); this.rt = new THREE.WebGLCubeRenderTarget(lado, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cam = new THREE.CubeCamera(perto, longe, this.rt); this.cam.coordinateSystem = renderer.coordinateSystem; this.cam.updateCoordinateSystem();
    // P: de onde cada lado foi fotografado. Q e C: levam da cena da peça para o mundo. K: força, último nível, distância das fachadas, altura do chão
    this.u = u; u.sonda.value = this.rt.texture; u.sondaK.value.set(0, Math.log2(lado), rua, 0);
  }
  /** Atualiza `lados` lados a partir de `pos` (0,5 = um lado a cada dois quadros). `some`: objetos que não aparecem no próprio reflexo */
  passo(cena, pos, chao, lados = 1, some = [], sol = null) {
    if (import.meta.env.DEV && window.__cego) { if (!window.__sonda) return; window.__sonda = 0; this.cheia = false; }
    const r = this.r, sm = r.shadowMap.autoUpdate, alvo = r.getRenderTarget(), auto = r.autoClear, era = some.map((o) => o.visible);
    if (!this.cheia) lados = ORDEM.length;
    else { this.vez += lados; lados = Math.floor(this.vez); this.vez -= lados; if (!lados) return; }
    const filtro = sol?.shadow.radius; if (sol) sol.shadow.radius = 1; // na foto a sombra sai com uma leitura só: ninguém vê a borda dela no reflexo
    this.u.sondaK.value.w = chao; this.cam.position.copy(pos); this.cam.updateMatrixWorld();
    this.u.sonda.value = this.vazio.texture; this.u.sondaK.value.x = 0; // quem aparece na foto não pode ler a própria foto
    some.forEach((o) => { o.visible = false; }); r.autoClear = true;
    for (let i = 0; i < lados; i++) {
      const f = ORDEM[this.n++ % ORDEM.length];
      r.shadowMap.autoUpdate = !this.cheia && i === 0; // a sombra do quadro anterior serve
      this.rt.texture.generateMipmaps = i === lados - 1;
      r.setRenderTarget(this.rt, f); r.render(cena, this.cam.children[f]); this.u.sondaP.value[f].copy(pos);
    }
    if (sol) sol.shadow.radius = filtro;
    this.cheia = true; this.u.sonda.value = this.rt.texture; this.u.sondaK.value.x = 1; r.shadowMap.autoUpdate = sm; r.autoClear = auto; r.setRenderTarget(alvo); some.forEach((o, i) => { o.visible = era[i]; });
  }
  dispose() { this.rt.dispose(); this.vazio.dispose(); this.u.sonda.value = null; this.u.sondaK.value.x = 0; }
}

const LER = `
uniform samplerCube sonda;uniform vec3 sondaP[6];uniform mat3 sondaQ;uniform vec3 sondaC;uniform vec4 sondaK;
// Raio d saindo da peça: acha onde ele bate (chão ou fachada) e olha esse ponto a partir de onde a foto foi tirada
vec4 sondaRaio(vec3 d,float nivel){
  d=sondaQ*d; vec3 a=abs(d),w=sondaQ*(cameraPosition-vViewPosition*mat3(viewMatrix))+sondaC; int f=a.x>=a.y&&a.x>=a.z?(d.x>0.?0:1):a.y>=a.z?(d.y>0.?2:3):(d.z>0.?4:5);
  float t=mix(sondaK.z,500.,smoothstep(.4,.85,d.y)); if(d.y<0.)t=min(t,max(w.y-sondaK.w,.02)/-d.y);
  vec3 o=w-sondaP[f]; float longe=1.-smoothstep(14.,30.,length(o)); return vec4(clamp(textureLod(sonda,o+d*t,nivel).rgb,vec3(0.),vec3(40.)),longe*sondaK.x); }
`;
const lugar = (s) => s.replace('#include <envmap_physical_pars_fragment>', '#ifdef LEVE\n' + THREE.ShaderChunk.envmap_physical_pars_fragment + '\n#else\n' + LER + THREE.ShaderChunk.envmap_physical_pars_fragment
  .replace('return PI * envMapColor.rgb * envMapIntensity;', `
    vec3 lt=normalize(cross(worldNormal,abs(worldNormal.y)<.9?vec3(0,1,0):vec3(1,0,0))),lb=cross(worldNormal,lt); float ln=sondaK.y-2.; vec4 q=sondaRaio(worldNormal,ln)*.32; for(int i=0;i<4;i++){vec3 v=i<2?lt:lb;q+=sondaRaio(normalize(worldNormal+v*(i%2==0?1.1:-1.1)),ln)*.17;}
    return PI*mix(envMapColor.rgb,q.rgb,q.a)*envMapIntensity;`)
  .replace('return envMapColor.rgb * envMapIntensity;', `
    float nv=clamp(sondaK.y+1.2*log2(max(roughness*roughness,.0008))*.62,0.,sondaK.y-1.); vec4 q=sondaRaio(reflectVec,nv);
    return mix(envMapColor.rgb,q.rgb,q.a)*envMapIntensity;`) + '\n#endif'); // placa fraca: só o céu do mapa, sem a foto da rua
/** Faz um material (com brilho físico) refletir a sonda */
export function refletir(m, u) {
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => { antes?.call(m, s, r); Object.assign(s.uniforms, u); s.fragmentShader = lugar(s.fragmentShader); };
  m.customProgramCacheKey = () => 'sonda' + chave();
  return m;
}
