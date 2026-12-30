import * as THREE from 'three';

// Texturas comprimidas na própria placa. As imagens do jogo chegam em WebP ou nascem de uma conta: nos dois casos viram RGBA de 4 bytes por ponto.
// Aqui a placa refaz cada bloco de 4x4 pontos no formato BC7 (modo 6: duas cores com alfa e 16 degraus entre elas), que ela lê direto, a 1 byte por ponto.
// É um quarto da memória e da leitura por ponto desenhado. Quem não tem BC7 (celular) fica com a textura como estava.
const VS = '#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);}';
const FS = (lista, srgb) => `#version 300 es
precision highp float;precision highp int;precision highp ${lista ? 'sampler2DArray' : 'sampler2D'};
uniform ${lista ? 'sampler2DArray' : 'sampler2D'} t;uniform int nivel,fatia;out uvec4 o;vec4 P[16];
vec4 le(ivec2 p){vec4 c=texelFetch(t,${lista ? 'ivec3(p,fatia)' : 'p'},nivel);${srgb ? 'c.rgb=mix(c.rgb*12.92,1.055*pow(max(c.rgb,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c.rgb));' : ''}return c*255.;}
// Para cada ponto, o degrau mais perto entre as duas cores. Devolve o erro somado
float degraus(vec4 a,vec4 b,out int I[16]){vec4 d=b-a;float l=dot(d,d),e=0.;for(int i=0;i<16;i++){float k=l>0.?clamp(dot(P[i]-a,d)/l,0.,1.):0.;int q=int(k*15.+.5);float w=float((q*64+7)/15)/64.;vec4 r=P[i]-(a+d*w);e+=dot(r,r);I[i]=q;}return e;}
// Cada ponta da reta tem 7 bits por canal e mais um, dividido entre os quatro
vec4 ponta(vec4 c,out uvec4 q,out uint p){vec4 m=vec4(0.);float me=1e9;for(uint k=0u;k<2u;k++){vec4 n=clamp(floor((c-float(k))*.5+.5),0.,127.),v=n*2.+float(k),d=v-c;float e=dot(d,d);if(e<me){me=e;m=v;q=uvec4(n);p=k;}}return m;}
void main(){
  ivec2 b=ivec2(gl_FragCoord.xy)*4,T=textureSize(t,nivel).xy-1;vec4 m=vec4(0.);for(int i=0;i<16;i++){P[i]=le(min(b+ivec2(i&3,i>>2),T));m+=P[i];}m/=16.;
  mat4 C=mat4(0.);for(int i=0;i<16;i++){vec4 d=P[i]-m;C+=outerProduct(d,d);}
  vec4 v=C[0];float s=C[0][0];for(int k=1;k<4;k++)if(C[k][k]>s){s=C[k][k];v=C[k];} // a direção em que as cores do bloco mais se espalham
  for(int k=0;k<6;k++){v=C*v;float l=length(v);v=l>1e-6?v/l:vec4(0.);}
  float x0=1e9,x1=-1e9;for(int i=0;i<16;i++){float d=dot(P[i]-m,v);x0=min(x0,d);x1=max(x1,d);}
  vec4 A=clamp(m+v*x0,0.,255.),B=clamp(m+v*x1,0.,255.);uvec4 qa,qb,ra,rb;uint pa,pb,sa,sb;int I[16],J[16];vec4 ea=ponta(A,qa,pa),eb=ponta(B,qb,pb);float erro=degraus(ea,eb,I);
  for(int k=0;k<2;k++){ // com os degraus escolhidos, quais seriam as melhores pontas (mínimos quadrados)
    float aa=0.,ab=0.,bb=0.;vec4 X=vec4(0.),Y=vec4(0.);for(int i=0;i<16;i++){float w=float((I[i]*64+7)/15)/64.,u=1.-w;aa+=u*u;ab+=u*w;bb+=w*w;X+=u*P[i];Y+=w*P[i];}
    float D=aa*bb-ab*ab;if(abs(D)<1e-4)break;vec4 na=clamp((X*bb-Y*ab)/D,0.,255.),nb=clamp((Y*aa-X*ab)/D,0.,255.);ea=ponta(na,ra,sa);eb=ponta(nb,rb,sb);float e=degraus(ea,eb,J);if(e>=erro)break;erro=e;I=J;qa=ra;qb=rb;pa=sa;pb=sb;
  }
  if(I[0]>7){uvec4 z=qa;qa=qb;qb=z;uint y=pa;pa=pb;pb=y;for(int i=0;i<16;i++)I[i]=15-I[i];} // o primeiro degrau só tem 3 bits
  o=uvec4(64u|qa.r<<7|qb.r<<14|qa.g<<21|(qb.g&15u)<<28,qb.g>>4|qa.b<<3|qb.b<<10|qa.a<<17|qb.a<<24|pa<<31,pb|uint(I[0])<<1,0u);
  for(int i=1;i<8;i++)o.z|=uint(I[i])<<(4*i);for(int i=8;i<16;i++)o.w|=uint(I[i])<<(4*(i-8));
}`;

const GL = { [THREE.RepeatWrapping]: 0x2901, [THREE.ClampToEdgeWrapping]: 0x812f, [THREE.MirroredRepeatWrapping]: 0x8370, [THREE.LinearFilter]: 0x2601, [THREE.NearestFilter]: 0x2600, [THREE.LinearMipmapLinearFilter]: 0x2703 };
const casa = new WeakMap(); // o que se aproveita entre uma chamada e outra, por placa
/** Troca as texturas (2D ou em fatias, já na placa ou por enviar) por versões comprimidas. Sem suporte, não faz nada. Devolve quantas trocou */
export function compacta(renderer, texturas) {
  const gl = renderer.getContext(), X = renderer.extensions.get('EXT_texture_compression_bptc'); if (!X) return 0;
  if (!casa.has(gl)) casa.set(gl, { prog: {}, fb: gl.createFramebuffer(), vao: gl.createVertexArray() }); const { prog, fb, vao } = casa.get(gl), alvo = gl.createTexture(), pbo = gl.createBuffer(), sh = (tipo, f) => { const s = gl.createShader(tipo); gl.shaderSource(s, f); gl.compileShader(s); return s; }; let feitas = 0, lado = [0, 0];
  const programa = (lista, srgb) => (prog[lista + '' + srgb] ??= (() => { const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, VS), b = sh(gl.FRAGMENT_SHADER, FS(lista, srgb)); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); gl.deleteShader(a); gl.deleteShader(b); return gl.getProgramParameter(p, gl.LINK_STATUS) ? { p, t: gl.getUniformLocation(p, 't'), n: gl.getUniformLocation(p, 'nivel'), f: gl.getUniformLocation(p, 'fatia') } : (console.warn(gl.getProgramInfoLog(p)), { p: null }); })());
  const estado = () => { gl.bindVertexArray(vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true); gl.activeTexture(gl.TEXTURE0); };
  for (const t of texturas) {
    let pr = renderer.properties.get(t); if (!t || t.isData3DTexture || pr.compacta) continue; if (!pr.__webglTexture) { renderer.initTexture(t); pr = renderer.properties.get(t); }
    const lista = !!t.isDataArrayTexture, L = t.image.width, A = t.image.height, F = lista ? t.image.depth : 1, srgb = t.colorSpace === THREE.SRGBColorSpace, G = programa(lista, srgb), tipo = lista ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, antiga = pr.__webglTexture; if (!G.p || !antiga || L % 4 || A % 4) continue;
    estado(); const nova = gl.createTexture(), formato = srgb ? X.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : X.COMPRESSED_RGBA_BPTC_UNORM_EXT, N = Math.floor(Math.log2(Math.max(L, A))) + 1;
    const an = renderer.extensions.get('EXT_texture_filter_anisotropic'), jeito = [[gl.TEXTURE_WRAP_S, GL[t.wrapS]], [gl.TEXTURE_WRAP_T, GL[t.wrapT]], [gl.TEXTURE_MIN_FILTER, GL[t.minFilter]], [gl.TEXTURE_MAG_FILTER, GL[t.magFilter]]]; // perguntar à placa como estava a antiga faria o jogo esperar por ela
    gl.bindTexture(tipo, nova); lista ? gl.texStorage3D(tipo, N, formato, L, A, F) : gl.texStorage2D(tipo, N, formato, L, A); for (const [k, v] of jeito) gl.texParameteri(tipo, k, v); if (an) gl.texParameterf(tipo, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(t.anisotropy, renderer.capabilities.getMaxAnisotropy()));
    const a = Math.ceil(L / 4), b = Math.ceil(A / 4); if (a > lado[0] || b > lado[1]) { lado = [Math.max(a, lado[0]), Math.max(b, lado[1])]; gl.bindTexture(gl.TEXTURE_2D, alvo); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32UI, lado[0], lado[1], 0, gl.RGBA_INTEGER, gl.UNSIGNED_INT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, lado[0] * lado[1] * 16, gl.STREAM_COPY); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, alvo, 0); gl.useProgram(G.p); gl.uniform1i(G.t, 0); gl.pixelStorei(gl.PACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (let f = 0; f < F; f++) for (let n = 0; n < N; n++) {
      const w = Math.max(1, L >> n), h = Math.max(1, A >> n), bw = Math.ceil(w / 4), bh = Math.ceil(h / 4); gl.bindTexture(tipo, antiga); gl.uniform1i(G.n, n); gl.uniform1i(G.f, f); gl.viewport(0, 0, bw, bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.readPixels(0, 0, bw, bh, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); // da imagem para um buffer e dele para a textura: nada passa pelo processador
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, pbo); gl.bindTexture(tipo, nova); lista ? gl.compressedTexSubImage3D(tipo, n, 0, 0, f, w, h, 1, formato, bw * bh * 16, 0) : gl.compressedTexSubImage2D(tipo, n, 0, 0, w, h, formato, bw * bh * 16, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    }
    pr.__webglTexture = nova; pr.compacta = true; gl.deleteTexture(antiga); feitas++;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteTexture(alvo); gl.deleteBuffer(pbo); renderer.resetState(); return feitas;
}
