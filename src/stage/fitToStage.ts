import * as THREE from 'three'

/** Every model is scaled so its largest side is this many units. */
export const STAGE_SIZE = 2

export type StageFit = { scale: number; position: THREE.Vector3; height: number }

/**
 * How to place a model so it's STAGE_SIZE across, centred, and standing on
 * the ground (y = 0). Models arrive in any unit (mm, cm, m), so this is what
 * lets one set of lights, grid and camera work for all of them. Apply it to a
 * wrapper group, so the model's own transforms stay untouched.
 */
export function fitToStage(root: THREE.Object3D): StageFit {
  const box = new THREE.Box3().setFromObject(root)
  // Measure in the model's own frame, even if it already sits in a fitted group.
  if (root.parent) {
    root.parent.updateWorldMatrix(true, false)
    box.applyMatrix4(root.parent.matrixWorld.clone().invert())
  }
  if (box.isEmpty()) return { scale: 1, position: new THREE.Vector3(), height: STAGE_SIZE }

  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const scale = STAGE_SIZE / Math.max(size.x, size.y, size.z)
  return {
    scale,
    position: new THREE.Vector3(-center.x * scale, -box.min.y * scale, -center.z * scale),
    height: size.y * scale,
  }
}
