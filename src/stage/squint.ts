import * as THREE from 'three'

/**
 * Squint blur strength: the Gaussian's sigma as a share of the view's height,
 * so it looks the same on a phone and a large monitor. About what
 * half-closed eyes do at arm's length from a laptop screen.
 */
export const SQUINT_SIGMA = 0.008

/** Taps on each side of the centre; their spacing stretches to cover 3 sigma. */
const TAPS = 12

/**
 * One direction of a separable Gaussian blur (run once across, once down).
 * It blurs the image before the value filter, still with its alpha, so the
 * model's edges soften into the background the way they do when you squint.
 */
export const blurShader = {
  name: 'SquintBlurShader',
  uniforms: {
    tDiffuse: { value: null },
    /** One texel in the blur's direction, e.g. (1 / width, 0). */
    direction: { value: new THREE.Vector2(1, 0) },
    /** Sigma in texels. */
    sigma: { value: 4 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #define TAPS ${TAPS}
    uniform sampler2D tDiffuse;
    uniform vec2 direction;
    uniform float sigma;
    varying vec2 vUv;

    void main() {
      float spacing = max(1.0, sigma * 3.0 / float(TAPS));
      vec4 sum = texture2D(tDiffuse, vUv);
      float total = 1.0;
      for (int i = 1; i <= TAPS; i++) {
        float offset = float(i) * spacing;
        float weight = exp(-0.5 * offset * offset / (sigma * sigma));
        vec2 shift = direction * offset;
        sum += (texture2D(tDiffuse, vUv + shift) + texture2D(tDiffuse, vUv - shift)) * weight;
        total += 2.0 * weight;
      }
      gl_FragColor = sum / total;
    }
  `,
}
