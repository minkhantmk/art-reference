import * as THREE from 'three'
import { CLAY } from './clay'
import { enableShadows, type StageModel } from './model'

export const BASIC_SHAPES = ['cube', 'sphere', 'cylinder', 'cone', 'torus'] as const
export type BasicShape = (typeof BASIC_SHAPES)[number]

const geometries: Record<BasicShape, () => THREE.BufferGeometry> = {
  cube: () => new THREE.BoxGeometry(1, 1, 1),
  sphere: () => new THREE.SphereGeometry(1, 64, 64),
  cylinder: () => new THREE.CylinderGeometry(1, 1, 2, 64),
  cone: () => new THREE.ConeGeometry(1, 2, 64),
  torus: () => new THREE.TorusGeometry(1, 0.4, 48, 96),
}

/** A built-in basic shape, generated in code (nothing to license). */
export function createBasicShape(shape: BasicShape): StageModel {
  // Basic shapes are already clay, so the clay toggle doesn't change them.
  const mesh = new THREE.Mesh(geometries[shape](), new THREE.MeshStandardMaterial(CLAY))
  enableShadows(mesh)
  return { source: 'built-in', name: shape, root: mesh, animations: [], ref: { kind: 'shape', shape } }
}
