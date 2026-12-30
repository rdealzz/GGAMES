import * as THREE from 'three';

// Versão leve dos materiais, para placa fraca. É outro programa, não um "se" no meio do mesmo: placa integrada
// reserva espaço pela conta inteira, mesmo a parte que não roda. Quem escreve shader próprio separa as duas com `#ifdef LEVE`.
// Ligar: LEVE.on = true antes de compilar. Trocar com o jogo aberto: ver `Troca`. Importar depois de atmosfera.js e sol.js.
export const LEVE = { on: false };
const D = Symbol('defines'), L = Symbol('leve');
Object.defineProperty(THREE.MeshStandardMaterial.prototype, 'defines', { configurable: true, get() { return LEVE.on && this[D] ? (this[L] ??= { ...this[D], LEVE: '' }) : this[D]; }, set(v) { this[D] = v; this[L] = null; } });

const C = THREE.ShaderChunk, troca = (nome, de, por) => { if (!C[nome].includes(de)) return console.error('leve.js: trecho não encontrado em ' + nome); C[nome] = C[nome].replace(de, por); };
C.common = `#if defined( LEVE ) && defined( USE_CLEARCOAT )
#undef USE_CLEARCOAT
#define LEVE_VERNIZ
#endif
` + C.common;
// Luz: difusa simples, um brilho aproximado (o mesmo dos jogos de celular) e o reflexo do céu sem tabela
C.lights_physical_pars_fragment += /* glsl */ `
#ifdef LEVE
void RE_Direct_Leve( const in IncidentLight dl, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight r ) {
  vec3 E = saturate( dot( N, dl.direction ) ) * dl.color, H = normalize( dl.direction + V ); float nh = saturate( dot( N, H ) ), lh = saturate( dot( dl.direction, H ) ), a = m.roughness * m.roughness, a2 = max( a * a, 2e-4 ), d = nh * nh * ( a2 - 1. ) + 1.;
  r.directDiffuse += E * m.diffuseContribution * RECIPROCAL_PI;
  r.directSpecular += E * m.specularColorBlended * min( RECIPROCAL_PI * a2 / ( d * d * max( .1, lh * lh ) * ( a * 4. + 2. ) ), 60. );
}
void RE_IndirectDiffuse_Leve( const in vec3 E, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight r ) { r.indirectDiffuse += E * RECIPROCAL_PI * m.diffuseContribution; }
void RE_IndirectSpecular_Leve( const in vec3 radiance, const in vec3 ccR, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight r ) {
  vec4 q = m.roughness * vec4( -1., -.0275, -.572, .022 ) + vec4( 1., .0425, 1.04, -.04 ); float k = min( q.x * q.x, exp2( -9.28 * saturate( dot( N, V ) ) ) ) * q.x + q.y; vec2 AB = vec2( -1.04, 1.04 ) * k + q.zw;
  r.indirectSpecular += radiance * ( m.specularColorBlended * AB.x + AB.y );
}
#undef RE_Direct
#undef RE_IndirectDiffuse
#undef RE_IndirectSpecular
#define RE_Direct RE_Direct_Leve
#define RE_IndirectDiffuse RE_IndirectDiffuse_Leve
#define RE_IndirectSpecular RE_IndirectSpecular_Leve
#endif
`;
troca('lights_fragment_begin', '#ifdef STANDARD', '#if defined( STANDARD ) && ! defined( LEVE )');
// Luz de poste e clarão: fora do alcance a conta é pulada (vale para todos); no leve, só a parte difusa
troca('lights_fragment_begin', 'getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight );\nif ( directLight.visible ) {\n#ifdef LEVE\nreflectedLight.directDiffuse += saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * diffuseColor.rgb * RECIPROCAL_PI;\n#else');
troca('lights_fragment_begin', 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n#endif\n}');

/**
 * Troca as cenas entre a versão cheia e a leve sem parar o jogo: pede os programas novos alguns por quadro, espera a placa
 * terminar, e só então troca. `cenas()` devolve [raiz, câmera, cena das luzes][]: tudo que pode aparecer, à vista ou não.
 */
export class Troca {
  constructor(renderer, cenas) { Object.assign(this, { r: renderer, cenas, fila: null, vez: 0 }); }
  /** Todos os materiais voltam a ser conferidos; o programa que já existe é só religado */
  marca() { const S = new Set(); for (const [raiz] of this.cenas()) raiz.traverse((o) => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial && !S.has(m)) { S.add(m); m.needsUpdate = true; } }); }
  /** Já, sem esperar: para antes de compilar uma partida */
  agora(on) { this.fila = null; if (LEVE.on === on) return; LEVE.on = on; this.marca(); }
  /** Chamar a cada quadro com o que se quer. `alvo`: onde a cena é desenhada, porque o programa depende dele. Usa até 15% do quadro */
  passo(on, alvo, dt = 0.016) {
    if (LEVE.on === on) { this.fila = null; return; }
    if (!this.fila || this.quer !== on) { // uma peça por programa: o mesmo material muda se a peça tem ossos, cópias ou cor por cópia
      this.quer = on; this.vez = 0; this.fila = []; const S = new Set();
      for (const [raiz, cam, cena] of this.cenas()) raiz.traverse((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial) { const k = [m.uuid, !!o.isInstancedMesh, !!o.instanceColor, !!o.isSkinnedMesh, !!o.geometry.morphAttributes?.position].join(); if (!S.has(k)) { S.add(k); this.fila.push([o, m, cam, cena]); } } });
    }
    const { r, fila } = this, t = performance.now(), antes = r.getRenderTarget();
    if (this.vez < fila.length) {
      LEVE.on = on; r.setRenderTarget(alvo);
      try { while (this.vez < fila.length && performance.now() - t < Math.max(3, dt * 150)) { const [o, m, cam, cena] = fila[this.vez++]; m.needsUpdate = true; const so = new THREE.Mesh(o.geometry, m); let q = so; if (o.isInstancedMesh || o.isSkinnedMesh) { q = o; } r.compile(q, cam, cena); m.needsUpdate = true; } } finally { LEVE.on = !on; r.setRenderTarget(antes); }
      this.fim = t + 20000; return;
    }
    if (t < this.fim && !r.info.programs.every((p) => p.isReady())) return;
    this.agora(on);
  }
}
