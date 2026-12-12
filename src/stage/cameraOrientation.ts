import * as THREE from 'three'

/**
 * The camera's current orientation, readable outside the canvas (the light
 * ball draws the light as the camera sees it). A plain store rather than
 * React state, so orbiting doesn't re-render the app every frame.
 */
const quaternion = new THREE.Quaternion()
const listeners = new Set<() => void>()

export const cameraOrientation = {
  get: () => quaternion,
  set(next: THREE.Quaternion) {
    if (quaternion.equals(next)) return
    quaternion.copy(next)
    for (const listener of listeners) listener()
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}
