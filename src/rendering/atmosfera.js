import * as THREE from 'three';

// Ajustes nos trechos de shader do three que valem para todos os materiais dos dois jogos.
// Este arquivo precisa ser importado antes de qualquer material ser compilado (shell.js faz isso).
const C = THREE.ShaderChunk;

// ── Névoa ──
// Mede a distância de verdade (não só a profundidade), é mais densa perto do nível do mar
// e pega a cor do sol quando se olha na direção dele.
C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  vec3 nCor = fogColor;
  #ifdef STANDARD
    float nDist = length( vViewPosition ), nAlt = 1.;
    vec3 nDir = - vViewPosition / max( nDist, 1e-4 );
    #if NUM_SUN_LIGHTS > 0
      float nSol = max( dot( nDir, sunLights[ 0 ].direction ), 0. );
      vec3 nLuz = sunLights[ 0 ].color; nLuz /= max( max( nLuz.r, max( nLuz.g, nLuz.b ) ), 1e-3 );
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

/**
 * Relevo fino sem blocos. Calcular a inclinação com dFdx dá o mesmo valor para cada 2x2 pixels e a imagem
 * parece ter metade da resolução; aqui ela vem pronta de uma textura (ver `inclinacao` em mare-alta/obra.js).
 * `g` é a inclinação em metros por metro, no mundo.
 */
export const RELEVO = /* glsl */ `
vec3 relevo( vec3 n, vec3 g ) { vec3 q = ( viewMatrix * vec4( g, 0. ) ).xyz; return normalize( n - ( q - dot( q, n ) * n ) ); }
`;
// Ponto cuja conta deu inválida sai escuro. Solto, um só deles se espalha pelo reflexo e pelo clarão e estoura a lataria inteira de branco
THREE.ShaderChunk.opaque_fragment += '\nif(any(isnan(gl_FragColor.rgb))||any(isinf(gl_FragColor.rgb)))gl_FragColor.rgb=vec3(0.);\n';
