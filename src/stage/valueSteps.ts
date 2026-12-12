import * as THREE from 'three'

/** Value steps: 0 is off; otherwise the number of flat lightness groups. */
export const VALUE_STEPS = [0, 2, 3, 5] as const
export type ValueSteps = (typeof VALUE_STEPS)[number]

/**
 * In 2 steps (notan), the lightness (L*, 0–100) where black flips to white.
 * Moving it puts the split on the line between light and shadow for models
 * that are mostly dark or mostly pale. Other step counts split evenly.
 */
export const NOTAN_THRESHOLD_DEFAULT = 50

export function nextValueSteps(current: ValueSteps): ValueSteps {
  return VALUE_STEPS[(VALUE_STEPS.indexOf(current) + 1) % VALUE_STEPS.length]
}

/**
 * The background while value steps are on: a muted blue that no grey step can
 * match, so the model's silhouette always reads against it. sRGB, 0–1.
 */
export const VALUE_BACKGROUND = [0x46 / 255, 0x61 / 255, 0x7d / 255] as const

/**
 * Groups each pixel's lightness into `steps` flat bands. It runs after the
 * output pass, so it sees the same display-ready colours you'd see without
 * it. Lightness is CIELAB L* (0–100), so equal bands look evenly spaced, and
 * each band is drawn as its point on a black-to-white value scale (2 steps:
 * black and white; 5 steps: 0, 25, 50, 75, 100).
 *
 * The scene is rendered onto a transparent background, so alpha says how much
 * of a pixel is model. Empty pixels show the background colour, edges blend
 * into it, and floor shadows (black at partial alpha) darken it.
 */
export const valueStepsShader = {
  name: 'ValueStepsShader',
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
      float y = dot(vec3(toLinear(srgb.r), toLinear(srgb.g), toLinear(srgb.b)),
                    vec3(0.2126, 0.7152, 0.0722));
      float l = lightness(y);
      float band = steps == 2.0
        ? step(threshold, l)
        : min(floor(l / 100.0 * steps), steps - 1.0);
      float grey = toSrgb(luminance(band / (steps - 1.0) * 100.0));
      gl_FragColor = vec4(mix(background, vec3(grey), coverage), 1.0);
    }
  `,
}
