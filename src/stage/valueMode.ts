import * as THREE from 'three'

/**
 * Value mode: off, smooth greyscale, or that many flat value steps
 * (2 is notan). See GLOSSARY.md.
 */
export const VALUE_MODES = ['off', 'grey', 2, 3, 5] as const
export type ValueMode = (typeof VALUE_MODES)[number]

/**
 * In 2 steps (notan), the lightness (L*, 0–100) where black flips to white.
 * Moving it puts the split on the line between light and shadow for models
 * that are mostly dark or mostly pale. Other step counts split evenly.
 */
export const NOTAN_THRESHOLD_DEFAULT = 50

export function nextValueMode(current: ValueMode): ValueMode {
  return VALUE_MODES[(VALUE_MODES.indexOf(current) + 1) % VALUE_MODES.length]
}

/** The shader's `steps` uniform: 0 passes colour through, 1 is smooth grey. */
export function stepsUniform(mode: ValueMode): number {
  return mode === 'off' ? 0 : mode === 'grey' ? 1 : mode
}

/** The normal background, sRGB 0–1 (matches the canvas's own background). */
export const NORMAL_BACKGROUND = [0x2a / 255, 0x2a / 255, 0x2a / 255] as const

/**
 * The background in any value mode: a muted blue that no grey can match, so
 * the model's silhouette always reads against it. sRGB, 0–1.
 */
export const VALUE_BACKGROUND = [0x46 / 255, 0x61 / 255, 0x7d / 255] as const

/**
 * Shows each pixel's lightness: smooth (steps 1) or grouped into `steps` flat
 * bands. It runs after the output pass, so it sees the same display-ready
 * colours you'd see without it. Lightness is CIELAB L* (0–100), so equal
 * bands look evenly spaced, and each band is drawn as its point on a
 * black-to-white value scale (2 steps: black and white; 5 steps: 0, 25, 50,
 * 75, 100). With steps 0 the colour passes through untouched (squint alone).
 *
 * The scene is rendered onto a transparent background, so alpha says how much
 * of a pixel is model. Empty pixels show the background colour, edges blend
 * into it, and floor shadows (black at partial alpha) darken it.
 */
export const valueShader = {
  name: 'ValueShader',
  uniforms: {
    tDiffuse: { value: null },
    steps: { value: 2 },
    threshold: { value: NOTAN_THRESHOLD_DEFAULT },
    background: { value: new THREE.Vector3(...VALUE_BACKGROUND) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float steps;
    uniform float threshold;
    uniform vec3 background;
    varying vec2 vUv;

    float toLinear(float c) {
      return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4);
    }
    float toSrgb(float c) {
      return c <= 0.0031308 ? c * 12.92 : 1.055 * pow(c, 1.0 / 2.4) - 0.055;
    }
    float lightness(float y) {
      return y > 0.008856 ? 116.0 * pow(y, 1.0 / 3.0) - 16.0 : 903.3 * y;
    }
    float luminance(float l) {
      return l > 8.0 ? pow((l + 16.0) / 116.0, 3.0) : l / 903.3;
    }

    void main() {
      vec4 source = texture2D(tDiffuse, vUv);
      float coverage = clamp(source.a, 0.0, 1.0);
      // Edge pixels were blended with the transparent clear; undo that first.
      vec3 srgb = coverage > 0.001 ? clamp(source.rgb / coverage, 0.0, 1.0) : vec3(0.0);
      vec3 shown = srgb;
      if (steps > 0.5) {
        float y = dot(vec3(toLinear(srgb.r), toLinear(srgb.g), toLinear(srgb.b)),
                      vec3(0.2126, 0.7152, 0.0722));
        float l = lightness(y);
        float band = steps < 1.5 ? l
          : steps == 2.0 ? step(threshold, l) * 100.0
          : min(floor(l / 100.0 * steps), steps - 1.0) / (steps - 1.0) * 100.0;
        shown = vec3(toSrgb(luminance(band)));
      }
      gl_FragColor = vec4(mix(background, shown, coverage), 1.0);
    }
  `,
}
