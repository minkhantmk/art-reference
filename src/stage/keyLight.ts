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
