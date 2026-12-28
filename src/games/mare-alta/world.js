import * as THREE from 'three';
import { parado } from '../../shared/shell.js';
import { clamp, fbm, rng, smoothstep } from '../../shared/util.js';
import { HALF, Mapa, N, SIZE, STEP, costa, inland, pedraEm, rawHeight } from './mapa.js';
import { RELEVO } from '../../shared/atmosfera.js';
import { matagal, plantar } from './natureza.js';
import { inclinacao, materialObra, ruido } from './obra.js';
import { Relva } from './relva.js';
import { construir } from './cidade.js';

export { SIZE, HALF, inland };
export const SUN = new THREE.Vector3(0.6, 0.47, 0.64).normalize();
const LX = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(), LY = SUN.clone().cross(LX), foco = new THREE.Vector3();
// Alcance dos dois mapas de sombra, em metros para cada lado: o de perto anda com quem joga; o de longe só é refeito de vez em quando
const PERTO = 62, LONGE = 420, REFAZ = 45;
const CEU = `
  float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.1+3.1;a*=.5;}return v;}
  vec3 ceu(vec3 v,vec3 sun){float y=max(v.y,0.),s=max(dot(v,sun),0.);
    vec3 c=mix(vec3(.60,.72,.78),vec3(.055,.20,.50),pow(smoothstep(0.,.72,y),.52));
    c=mix(c,vec3(1.,.72,.44),pow(s,6.)*.42*(1.-smoothstep(0.,.8,y)*.5));return c;}`;

export class World extends Mapa {
  constructor(scene) {
    super();
    this.scene = scene;
    scene.add((this.fixo = parado()));
    this.limite = HALF - 24;
    this.random = rng(77);
    this.canteiros = []; // onde a cidade pede árvore, coqueiro ou moita
    this.lugares = {}; // largada, oficina, casas à venda…
    this.matObra = materialObra();
    construir(this); // antes do terreno: os lotes de encosta aplainam o chão
    this.terreno();
    this.ceu();
    this.mar();
    Object.assign(this, plantar(this));
    this.relva = new Relva(this);
    // A sombra de longe só se refaz de tempos em tempos: nela entra o que já existe aqui e não sai do lugar. Carro e gente vêm depois e ficam de fora, senão a sombra deles ficaria para trás
    this.solLonge.shadow.camera.layers.set(1); this.scene.traverse((o) => o.layers.enable(1));
  }

  // ── Terreno em pedaços, com menos triângulos longe ──
  terreno() {
    const M = N + 1, H = this.H, Q = 32, P = N / Q, W = Q + 1;
    const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.ruido = { value: ruido() }; s.uniforms.incl = { value: inclinacao() };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 solo;attribute vec4 mata;varying float vMa;varying vec4 vSo;varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSo=solo;vW=position;vMa=mata.x;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSo;varying vec3 vW;varying float vMa;uniform sampler2D ruido,incl;' + RELEVO)
        .replace('#include <color_fragment>', `
          float dz=length(vViewPosition),pt=1.-smoothstep(14.,70.,dz),md=1.-smoothstep(120.,520.,dz);
          vec3 a=texture2D(ruido,vW.xz*.55).rgb,b=texture2D(ruido,vW.xz*.052).rgb,c=texture2D(ruido,vW.xz*.0061).rgb,f=texture2D(ruido,vW.xz*2.6).rgb;
          vec4 w=vSo;w+=(b.r-.5)*.5*vec4(-1.,1.,.4,.5)*step(.02,w)*step(w,vec4(.98));w=pow(max(w,0.),vec4(1.7));w/=dot(w,vec4(1.));
          float on=sin(vW.z*4.2+vW.x*.9+b.r*9.+a.g*1.6);
          vec3 areia=mix(vec3(.60,.43,.24),vec3(.76,.60,.38),b.r*.7+c.r*.45)*(.86+.2*a.g+.16*(f.b-.5)*pt)*(1.+.05*on*pt);
          float mol=smoothstep(.95,.18,vW.y+(b.g-.5)*.25);areia*=mix(vec3(1.),vec3(.50,.47,.45),mol);
          vec3 mato=mix(vec3(.055,.115,.022),vec3(.20,.235,.055),smoothstep(.25,.72,c.r*.62+b.r*.42))*(.5+.55*a.r+.42*(f.g-.4)*pt+.3*a.g);mato=mix(mato,mato*vec3(.42,.55,.5),vMa);mato=mix(mato,vec3(.21,.17,.07)*(.6+.6*a.g),smoothstep(.6,.78,b.g*.5+c.r*.5)*.5*(1.-vMa));
          vec3 terra=mix(vec3(.20,.105,.06),vec3(.34,.21,.13),b.r)*(.7+.45*a.g+.2*f.b*pt);
          float esc=texture2D(ruido,vec2((vW.x+vW.z)*.031,vW.y*.0035)).r;
          vec3 rocha=mix(vec3(.12,.105,.095),vec3(.36,.32,.28),smoothstep(.3,.68,esc*.75+a.r*.3))*(.72+.4*a.g+.16*f.b*pt);rocha=mix(rocha,vec3(.10,.14,.04),smoothstep(.62,.75,c.g*.5+b.r*.5)*.6);
          diffuseColor.rgb=areia*w.x+mato*w.y+terra*w.z+rocha*w.w;
          float AL=(on*.012*w.x*(1.-mol)+a.r*.05*w.y+a.r*.22*w.w)*pt+(b.r*.55*(w.w+w.y*.5))*md;
          vec4 dF=texture2D(incl,vW.xz*2.6)*2.-1.,dA=texture2D(incl,vW.xz*.55)*2.-1.;vec2 GR=dF.zw*(.20*w.x*(1.-mol)+.35*w.z)+dF.xy*.75*w.y+dA.xy*(.25*w.x*(1.-mol)+.8*w.z+1.1*w.w);float RG=mix(1.,.28,mol*w.x);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=RG;')
        .replace('#include <normal_fragment_maps>', '{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float de=dot(sx,r1);normal=normalize((abs(de)+1e-7)*normal-sign(de)*(dFdx(AL)*r1+dFdy(AL)*r2));normal=relevo(normal,vec3(GR.x,0.,GR.y));}');
    };
    const cor = (this.solo = new Uint8Array(M * M * 4)), nor = new Int8Array(M * M * 4), ma4 = new Uint8Array(M * M * 4), at = (i, j) => H[clamp(j, 0, N) * M + clamp(i, 0, N)];
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const k = j * M + i, x = i * STEP - HALF, z = j * STEP - HALF, dx = (at(i + 1, j) - at(i - 1, j)) / (2 * STEP), dz = (at(i, j + 1) - at(i, j - 1)) / (2 * STEP), l = Math.hypot(dx, 1, dz), s = inland(x, z), inc = Math.hypot(dx, dz), D = this.D[k];
      nor.set([(-dx / l) * 127, (1 / l) * 127, (-dz / l) * 127, 0], k * 4);
      const ar = 1 - smoothstep(64, 82, s + (fbm(x / 21, z / 21, 2) - 0.5) * 18), pe = Math.max(smoothstep(0.02, 0.2, pedraEm(x, z)), smoothstep(0.75, 1.1, inc)), te = Math.max(smoothstep(0.3, 0.5, inc) * (1 - smoothstep(14, 34, D)), (1 - smoothstep(0.6, 3.2, D)) * 0.8, 0.5 * smoothstep(0.6, 0.72, fbm(x / 40 + 30, z / 40, 3))) * (1 - ar);
      const w = [ar * (1 - pe), (1 - ar) * (1 - pe) * (1 - te), te * (1 - pe), pe]; cor.set(w.map((v) => v * 255), k * 4); ma4[k * 4] = matagal(x, z) * 255;
    }
    // Índices compartilhados: cheio, metade e um quarto; saia nas bordas esconde as emendas
    const saia = []; for (let i = 0; i < W; i++) saia.push(i); for (let i = 1; i < W; i++) saia.push(i * W + Q); for (let i = Q - 1; i >= 0; i--) saia.push(Q * W + i); for (let i = Q - 1; i > 0; i--) saia.push(i * W);
    const indice = (p) => { const o = []; for (let j = 0; j < Q; j += p) for (let i = 0; i < Q; i += p) { const a = j * W + i, b = a + p, c = a + p * W, d = c + p; o.push(a, c, b, b, c, d); } const n = saia.length, V = W * W; for (let i = 0; i < n; i += p) { const a = saia[i], b = saia[(i + p) % n], c = V + i, d = V + ((i + p) % n); o.push(a, b, c, b, d, c); } return new THREE.BufferAttribute(new Uint16Array(o), 1); };
    const idx = [1, 2, 4].map(indice);
    this.chunks = [];
    for (let cj = 0; cj < P; cj++) for (let ci = 0; ci < P; ci++) {
      const n = W * W + saia.length, pos = new Float32Array(n * 3), nn = new Int8Array(n * 4), so = new Uint8Array(n * 4), mm = new Uint8Array(n * 4); let mi = 1e9, ma = -1e9;
      const poe = (v, i, j, d) => { const k = j * M + i, y = H[k]; pos.set([i * STEP - HALF, y - d, j * STEP - HALF], v * 3); nn.set(nor.subarray(k * 4, k * 4 + 4), v * 4); so.set(cor.subarray(k * 4, k * 4 + 4), v * 4); mm[v * 4] = ma4[k * 4]; mi = Math.min(mi, y); ma = Math.max(ma, y); };
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) poe(j * W + i, ci * Q + i, cj * Q + j, 0);
      saia.forEach((q, i) => poe(W * W + i, ci * Q + (q % W), cj * Q + Math.floor(q / W), 5));
      if (ma < -9) continue;
      const x = (ci + 0.5) * Q * STEP - HALF, z = (cj + 0.5) * Q * STEP - HALF, at3 = [['position', new THREE.BufferAttribute(pos, 3)], ['normal', new THREE.BufferAttribute(nn, 4, true)], ['solo', new THREE.BufferAttribute(so, 4, true)], ['mata', new THREE.BufferAttribute(mm, 4, true)]];
      const gs = idx.map((ix) => { const g = new THREE.BufferGeometry(); for (const [k, a] of at3) g.setAttribute(k, a); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, (mi + ma) / 2, z), Math.hypot(Q * STEP * 0.71, (ma - mi) / 2 + 5)); return g; }), m = new THREE.Mesh(gs[2], mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 5; this.fixo.add(m);
      this.chunks.push({ x, z, m, gs, bloco: (ci >> 2) * 99 + (cj >> 2) });
    }
    // Longe, cada 16 pedaços viram uma malha só: bem menos ordens para a placa de vídeo
    this.blocos = [...new Set(this.chunks.map((c) => c.bloco))].map((b) => {
      const cs = this.chunks.filter((c) => c.bloco === b), nome = ['position', 'normal', 'solo', 'mata'], ind = [], v = nome.map(() => []); let base = 0;
      for (const c of cs) { const g = c.gs[2], mapa = new Map(); for (const k of g.index.array) { if (!mapa.has(k)) { mapa.set(k, base++); nome.forEach((q, i) => { const a = g.attributes[q], n = a.itemSize; for (let e = 0; e < n; e++) v[i].push(a.array[k * n + e]); }); } ind.push(mapa.get(k)); } }
      const g = new THREE.BufferGeometry(); nome.forEach((q, i) => { const a = cs[0].gs[2].attributes[q]; g.setAttribute(q, new THREE.BufferAttribute(new a.array.constructor(v[i]), a.itemSize, a.normalized)); }); g.setIndex(ind); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 5; this.fixo.add(m); return { cs, m };
    });
    // Continuação grosseira para além do mapa: horizonte com serra
    const L = 5200, n = 104, g = new THREE.PlaneGeometry(L, L, n, n).rotateX(-Math.PI / 2), p = g.attributes.position, so = new Uint8Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), fora = Math.max(Math.abs(x), Math.abs(z)) - HALF, s = inland(clamp(x, -HALF, HALF), z); let y = fora < 20 ? -40 : rawHeight(x, z) - 6 + (s > 60 ? smoothstep(0, 1100, fora) * 190 * fbm(x / 520 + 9, z / 520 + 9, 4) : 0); if (s < 0) y = -20; p.setY(i, y); so.set([0, 230, 0, 25], i * 4); }
    g.setAttribute('solo', new THREE.BufferAttribute(so, 4, true)); g.setAttribute('mata', new THREE.BufferAttribute(new Uint8Array(p.count * 4).fill(210), 4, true)); g.computeVertexNormals();
    const longe = new THREE.Mesh(g, mat); longe.renderOrder = 6; this.fixo.add(longe);
  }

  ceu() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN } },
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 d;uniform vec3 sun;${CEU}
        void main(){vec3 v=normalize(d),c=ceu(v,sun);float s=max(dot(v,sun),0.);
          if(v.y>.005){vec2 q=v.xz/(v.y+.14);float f=fb(q*.95+4.),k=smoothstep(.50,.76,f)*smoothstep(.01,.16,v.y),lu=smoothstep(.0,.22,f-fb(q*.95+4.+sun.xz*.16));
            float ci=smoothstep(.55,.9,fb(q*vec2(.55,2.1)+11.))*.32*smoothstep(.1,.4,v.y);
            c=mix(c,vec3(.95,.96,1.),ci);c=mix(c,mix(vec3(.42,.49,.60),mix(vec3(1.25,1.2,1.12),vec3(1.7,1.4,1.05),s),lu),k*.93);}
          c+=vec3(1.,.82,.55)*(pow(s,2600.)*110.+pow(s,90.)*.55+pow(s,10.)*.14);gl_FragColor=vec4(c,1.);}`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
    sky.frustumCulled = false; sky.renderOrder = 10; // por último: o céu é caro e quase sempre está meio tapado
    this.fixo.add(sky);
    this.scene.fog = new THREE.FogExp2(0x86a4b4, 0.00052);
    this.sun = new THREE.DirectionalLight(0xffd9a6, 5.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const caixa = (l, r) => Object.assign(l.shadow.camera, { left: -r, right: r, top: r, bottom: -r });
    Object.assign(caixa(this.sun, PERTO), { near: 1, far: 520 });
    this.sun.shadow.bias = -0.0003; this.sun.shadow.normalBias = 0.045; this.sun.shadow.radius = 1.5;
    // Mesma luz, vista de longe: não ilumina, só dá sombra ao que passa da borda da de cima (ver atmosfera.js)
    const l = (this.solLonge = new THREE.DirectionalLight(0xffffff, 0)); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.autoUpdate = false;
    Object.assign(caixa(l, LONGE), { near: 1, far: 1500 }); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.5; l.shadow.radius = 1.3;
    this.scene.add(this.sun, this.sun.target, l, l.target, new THREE.HemisphereLight(0x8fc0ee, 0xa8865a, 0.55));
  }

  environment(renderer) { // reflexos na lataria e nos vidros
    const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { sun: { value: SUN } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 sun;${CEU} void main(){vec3 v=normalize(d);float a=atan(v.x,v.z);vec3 c=ceu(v,sun);
        float p=.035+.05*n(vec2(a*5.,1.))+.09*step(.62,n(vec2(floor(a*9.),3.)))*n(vec2(floor(a*9.),8.));
        vec3 ch=mix(vec3(.17,.15,.12),vec3(.07,.065,.06),smoothstep(0.,-.7,v.y));vec3 hz=mix(vec3(.10,.10,.08),vec3(.35,.28,.2),step(.5,n(vec2(floor(a*9.),5.)))*.7);
        c=mix(c,hz,smoothstep(p+.012,p-.004,v.y));c=mix(c,ch,smoothstep(.012,-.02,v.y));float k=smoothstep(.52,.74,fb(v.xz/(max(v.y,0.)+.16)+4.))*smoothstep(.08,.25,v.y);c=mix(c,vec3(1.25),k*.8);
        c+=vec3(1.,.85,.6)*pow(max(dot(v,sun),0.),420.)*60.;gl_FragColor=vec4(c,1.);}` })));
    this.scene.environment = pm.fromScene(s).texture;
    this.scene.environmentIntensity = 0.85;
    pm.dispose();
  }

  mar() {
    const M = N + 1, data = new Uint8Array(M * M);
    for (let k = 0; k < M * M; k++) data[k] = clamp(((this.H[k] + 14) / 16) * 255, 0, 255);
    const depth = new THREE.DataTexture(data, M, M, THREE.RedFormat);
    depth.minFilter = depth.magFilter = THREE.LinearFilter; depth.unpackAlignment = 1; depth.needsUpdate = true;
    this.seaTime = { value: 0 };
    const mat = new THREE.ShaderMaterial({
      transparent: true, fog: false,
      uniforms: { t: this.seaTime, depth: { value: depth }, sun: { value: SUN }, ruido: { value: ruido() } },
      vertexShader: 'varying vec3 w; void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `varying vec3 w;uniform float t;uniform sampler2D depth,ruido;uniform vec3 sun;${CEU}
        float wv(vec2 p){return texture2D(ruido,p*.0085+t*vec2(.0022,.0040)).r*2.3+texture2D(ruido,p*.031-t*vec2(.006,.003)).r*.8+texture2D(ruido,p*.105+t*vec2(.010,-.012)).g*.26+texture2D(ruido,p*.33+t*.03).g*.07;}
        void main(){vec2 uv=(w.xz+${HALF}.)/${SIZE}.;float hh=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?-14.:texture2D(depth,uv).r*16.-14.;
          float dist=distance(cameraPosition,w),lod=1./(1.+dist*.0035),e=.35+dist*.004,a=wv(w.xz);
          vec3 nn=normalize(vec3((a-wv(w.xz+vec2(e,0.)))*lod/e*.62,1.,(a-wv(w.xz+vec2(0.,e)))*lod/e*.62)),v=normalize(cameraPosition-w);
          float fr=.02+.98*pow(1.-max(dot(nn,v),0.),5.),dp=max(-hh,0.);
          vec3 c=mix(vec3(.055,.36,.34),vec3(.004,.045,.11),smoothstep(.2,8.,dp));c+=vec3(.02,.13,.10)*pow(max(dot(v,-normalize(vec3(sun.x,-.25,sun.z))),0.),3.)*(a-1.2);
          vec3 r=reflect(-v,nn);r.y=abs(r.y);c=mix(c,ceu(r,sun),fr);
          float sp=max(dot(r,sun),0.);c+=vec3(1.,.82,.55)*(pow(sp,900.)*26.+pow(sp,140.)*1.4);
          float on=fract(dp*.62+t*.115+fb(w.xz*.022)*1.1),es=fb(w.xz*.55+t*.25);
          float foam=smoothstep(.70,.98,on)*smoothstep(2.3,.25,dp)*smoothstep(.34,.62,es);
          foam=max(foam,smoothstep(.26,.0,dp+.13*sin(t*.75+fb(w.xz*.05)*7.))*smoothstep(.15,.5,es));
          c=mix(c,vec3(.86,.88,.86),foam*.95);float al=max(smoothstep(0.,1.1,dp)*.93+.10,foam);
          c=mix(c,vec3(.36,.50,.58),1.-exp(-dist*dist*.00000022));gl_FragColor=vec4(c,mix(al,1.,smoothstep(500.,1300.,dist)));}`,
    });
    const g = new THREE.PlaneGeometry(9000, 5200).rotateX(-Math.PI / 2).translate(0, 0, 2600 + 560);
    this.fixo.add(new THREE.Mesh(g, mat));
  }

  // Mapa visto de cima: serve para o minimapa e para o celular
  mapImage(px = 1024) {
    const c = document.createElement('canvas'); c.width = c.height = px;
    const x = c.getContext('2d'), img = x.createImageData(px, px), M = N + 1, k = px / SIZE, pal = [[233, 214, 170], [139, 166, 102], [176, 141, 102], [150, 142, 133]];
    for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
      const gi = Math.min(N - 1, Math.floor((i / px) * M)), gj = Math.min(N - 1, Math.floor((j / px) * M)), q = gj * M + gi, o = (j * px + i) * 4, y = this.H[q];
      if (y < 0) { const p = clamp(-y / 9, 0, 1); img.data.set([92 - 50 * p, 176 - 56 * p, 190 - 30 * p, 255], o); continue; }
      const lz = clamp(1 + (this.H[q + 1] - y) * -0.09 + (this.H[q + M] - y) * -0.09, 0.62, 1.3); for (let n = 0; n < 3; n++) img.data[o + n] = [0, 1, 2, 3].reduce((s, w) => s + (this.solo[q * 4 + w] / 255) * pal[w][n], 0) * lz; img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0); x.scale(k, k); x.translate(HALF, HALF); x.lineJoin = x.lineCap = 'round';
    for (const q of this.quadras) { x.fillStyle = q.praca ? '#9dbb74' : '#dcd4c4'; x.beginPath(); x.moveTo(q.x0, q.z0); x.lineTo(q.x1, q.z0); x.lineTo(q.x1, this.fundoQuadra(q, q.x1)); x.lineTo(q.x0, this.fundoQuadra(q, q.x0)); x.fill(); }
    x.fillStyle = '#b3a894'; for (const p of this.plantas || []) { x.save(); x.translate(p.x, p.z); x.rotate(-p.ry); x.fillRect(-p.w / 2, -p.d / 2, p.w, p.d); x.restore(); }
    for (const pass of [0, 1]) for (const r of this.ruas) { x.beginPath(); r.pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p.x, p.z)); x.lineWidth = r.half * 2 + (pass ? 0 : 5); x.strokeStyle = pass ? (r.tipo === 15 ? '#f2b63c' : '#ffffff') : '#6f675a'; x.stroke(); }
    return c;
  }

  update(t, focus, dt = 0) {
    this.seaTime.value = t; this.vento.value = t;
    // A luz anda de pixel em pixel do mapa de sombra: a borda das sombras não treme quando o carro se move
    const poe = (l, raio, longe) => { const px = (raio * 2) / l.shadow.mapSize.x, f = foco.copy(focus), a = f.dot(LX), b = f.dot(LY); f.addScaledVector(LX, Math.round(a / px) * px - a).addScaledVector(LY, Math.round(b / px) * px - b); l.position.copy(f).addScaledVector(SUN, longe); l.target.position.copy(f); };
    poe(this.sun, PERTO, 260);
    const L = this.solLonge; if (!this.feitaEm || this.feitaEm.distanceToSquared(focus) > REFAZ * REFAZ) { (this.feitaEm ??= new THREE.Vector3()).copy(focus); poe(L, LONGE, 750); L.shadow.needsUpdate = true; }
    const v = this.visto ??= { x: 1e9, z: 0, a: 0 }, vx = focus.x - v.x, vz = focus.z - v.z; if (vx * vx + vz * vz < 6 && v.a === this.bosque.alcance) return; // detalhe por distância só muda quando se anda
    v.x = focus.x; v.z = focus.z; v.a = this.bosque.alcance;
    for (const c of this.chunks) { const d = Math.hypot(c.x - focus.x, c.z - focus.z), l = d < 270 ? 0 : d < 620 ? 1 : 2; c.l = l; c.m.geometry = c.gs[l]; }
    for (const b of this.blocos) { const v = b.cs.every((c) => c.l === 2); b.m.visible = v; for (const c of b.cs) c.m.visible = !v; }
    for (const { g, n } of this.cortes) { const s = g.boundingSphere, d = Math.hypot(s.center.x - focus.x, s.center.z - focus.z) - s.radius; g.setDrawRange(0, n[d < 170 ? 2 : d < 420 ? 1 : 0]); }
    this.bosque.update(focus);
  }
}
