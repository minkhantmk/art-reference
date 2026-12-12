import * as THREE from 'three'

/**
 * PCF shadow taps per pixel. three's own PCF takes 5, which turns grainy once
 * the shadow radius is widened for soft light. Variance shadow maps blur
 * smoothly but leak light through a model's own shadows when blurred (a torus
 * stopped shadowing its inner ring), and self-shadows are what you draw from.
 */
const SAMPLES = 32

// three's five-tap PCF sum in getShadow(), for directional and spot lights.
const FIVE_TAPS = /shadow = \(\s*(?:texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \) \)\s*\+?\s*){5}\) \* 0\.2;/

const MANY_TAPS = /* glsl */ `shadow = 0.0;
				for ( int i = 0; i < ${SAMPLES}; i ++ ) {
					shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, ${SAMPLES}, phi ) * radius, shadowCoord.z ) );
				}
				shadow /= float( ${SAMPLES} );`

/**
 * Swaps three's PCF shadow lookup for one with more taps. Call it once,
 * before the first render. If a three upgrade changes the chunk, it warns and
 * leaves three's own (grainier) version in place.
 */
export function installSmootherShadows() {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment
  if (chunk.includes(`vogelDiskSample( i, ${SAMPLES}, phi )`)) return
  if (!FIVE_TAPS.test(chunk)) {
    console.warn('softShadows: three changed its PCF shadow code; soft shadows will look grainy.')
    return
  }
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(FIVE_TAPS, MANY_TAPS)
}
