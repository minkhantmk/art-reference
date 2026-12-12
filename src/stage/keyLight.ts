import * as THREE from 'three'

/**
 * Where the key light comes from, fixed to the world (orbiting walks you
 * around a lit model). Angles in degrees: `around` is 0 in front (+z) and
 * grows towards +x; `height` is 0 at the horizon, 90 straight above and
 * negative below.
 */
export type KeyLightDirection = { around: number; height: number }

/** Front-right and high: a classic three-quarter light. */
export const KEY_LIGHT_DEFAULT: KeyLightDirection = { around: 45, height: 50 }

/**
 * Classic portrait lights, aimed relative to the model's front (+z, the glTF
 * convention), so the pattern lands on a face whatever side you orbit to.
 * Picking one only moves the light; you can keep adjusting from there.
 */
export const LIGHT_PRESETS = [
  { name: 'Butterfly', light: { around: 0, height: 45 } },
  { name: 'Loop', light: { around: 35, height: 35 } },
  { name: 'Rembrandt', light: { around: 50, height: 45 } },
  { name: 'Split', light: { around: 90, height: 5 } },
  { name: 'Rim', light: { around: 150, height: 25 } },
] as const satisfies readonly { name: string; light: KeyLightDirection }[]

export function sameLight(a: KeyLightDirection, b: KeyLightDirection) {
  return Math.round(a.around) === Math.round(b.around) && Math.round(a.height) === Math.round(b.height)
}

/**
 * Shadow softness, 0 (crisp, a bare bulb) to 100 (a big softbox). Only the
 * cast shadows soften; the terminator on the form comes from shading.
 */
export const SHADOW_SOFTNESS = { min: 0, max: 100, initial: 30 }

/** Blur radius in shadow-map texels for a softness. Squared, so the slider's low end is finer. */
export function shadowRadius(softness: number) {
  return 1 + (softness / 100) ** 2 * 48
}

/** Unit vector pointing from the model towards the light. */
export function toVector({ around, height }: KeyLightDirection): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(around)
  const h = THREE.MathUtils.degToRad(height)
  return new THREE.Vector3(Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h))
}

export function fromVector(vector: THREE.Vector3): KeyLightDirection {
  const v = vector.clone().normalize()
  const around = THREE.MathUtils.radToDeg(Math.atan2(v.x, v.z))
  return {
    around: (around + 360) % 360,
    height: THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(v.y, -1, 1))),
  }
}
