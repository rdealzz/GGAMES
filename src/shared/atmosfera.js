import * as THREE from 'three';

// Ajustes nos trechos de shader do three que valem para todos os materiais dos dois jogos.
// Este arquivo precisa ser importado antes de qualquer material ser compilado (shell.js faz isso).
const C = THREE.ShaderChunk;
const troca = (nome, de, para) => { if (!C[nome].includes(de)) throw new Error(`Trecho de shader mudou no three: ${nome}`); C[nome] = C[nome].replace(de, para); };

// ── Névoa ──
// Mede a distância de verdade (não só a profundidade), é mais densa perto do nível do mar
// e pega a cor do sol quando se olha na direção dele.
C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  vec3 nCor = fogColor;
  #ifdef STANDARD
    float nDist = length( vViewPosition ), nAlt = 1.;
    vec3 nDir = - vViewPosition / max( nDist, 1e-4 );
    #if NUM_DIR_LIGHTS > 0
      float nSol = max( dot( nDir, directionalLights[ 0 ].direction ), 0. );
      vec3 nLuz = directionalLights[ 0 ].color; nLuz /= max( max( nLuz.r, max( nLuz.g, nLuz.b ) ), 1e-3 );
      nCor = mix( nCor, nLuz * dot( nCor, vec3( .2126, .7152, .0722 ) ) * 1.55, .75 * pow( nSol, 5. ) );
    #endif
  #else
    float nDist = vFogDepth, nAlt = 1.;
  #endif
  #ifdef FOG_EXP2
    #ifdef STANDARD
      float nY = ( vec4( - vViewPosition, 0. ) * viewMatrix ).y / 260., nY0 = exp( - max( cameraPosition.y, 0. ) / 260. );
      nAlt = 1.35 * nY0 * ( abs( nY ) < 1e-3 ? 1. : ( 1. - exp( - nY ) ) / nY );
    #endif
    float nOt = fogDensity * nDist * nAlt;
    float fogFactor = 1. - exp( - nOt * nOt );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, nDist );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, nCor, fogFactor );
#endif
`;

// ── Sombra em dois alcances ──
// Quando a cena tem duas luzes direcionais com sombra, a segunda é a mesma luz vista de longe:
// não ilumina nada, só empresta o mapa de sombra dela para o que passa da borda da primeira.
troca('lights_pars_begin', 'uniform bool receiveShadow;', 'uniform bool receiveShadow;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2\n#define SOMBRA_LONGE\n#endif');
const SOMBRA = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/;
if (!SOMBRA.test(C.lights_fragment_begin)) throw new Error('Trecho de shader mudou no three: sombra direcional');
C.lights_fragment_begin = C.lights_fragment_begin.replace(SOMBRA, (velho) => /* glsl */ `
		#ifdef SOMBRA_LONGE
		if ( receiveShadow ) {
			vec2 sB = abs( vDirectionalShadowCoord[ 0 ].xy - .5 );
			float sK = smoothstep( .43, .495, max( sB.x, sB.y ) ), sP = 1., sL = 1.;
			if ( sK < 1. ) sP = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
			if ( sK > 0. ) sL = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
			directLight.color *= mix( sP, sL, sK );
		}
		#else
		${velho}
		#endif`);
{ // a luz de longe não passa pela conta de iluminação
  const i = C.lights_fragment_begin.indexOf('directionalLight = directionalLights[ i ];'), f = C.lights_fragment_begin.indexOf('RE_Direct( directLight', i), fim = C.lights_fragment_begin.indexOf(';', f) + 1;
  if (i < 0 || f < 0) throw new Error('Trecho de shader mudou no three: luz direcional');
  C.lights_fragment_begin = `${C.lights_fragment_begin.slice(0, i)}\n\t\t#if ! defined( SOMBRA_LONGE ) || UNROLLED_LOOP_INDEX != 1\n\t\t${C.lights_fragment_begin.slice(i, fim)}\n\t\t#endif\n${C.lights_fragment_begin.slice(fim)}`;
}

/**
 * Relevo fino sem blocos. Calcular a inclinação com dFdx dá o mesmo valor para cada 2x2 pixels e a imagem
 * parece ter metade da resolução; aqui ela vem pronta de uma textura (ver `inclinacao` em mare-alta/obra.js).
 * `g` é a inclinação em metros por metro, no mundo.
 */
export const RELEVO = /* glsl */ `
vec3 relevo( vec3 n, vec3 g ) { vec3 q = ( viewMatrix * vec4( g, 0. ) ).xyz; return normalize( n - ( q - dot( q, n ) * n ) ); }
`;
