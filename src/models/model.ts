import * as THREE from 'three'
import { allMaterials } from './clay'

/** What's on the stage: a built-in, local or Poly Haven model, as a three.js object. */
export type StageModel = {
  source: 'built-in' | 'local' | 'poly-haven'
  name: string
  root: THREE.Object3D
  /** Poses and animations stored in the file; empty for most models. */
  animations: THREE.AnimationClip[]
}

/** Turns on shadows for every mesh, so any model takes the key light the same way. */
export function enableShadows(root: THREE.Object3D) {
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true
      child.receiveShadow = true
    }
  })
}

/** Frees the GPU memory of a model that's no longer on the stage. */
export function disposeModel(root: THREE.Object3D) {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    child.geometry.dispose()
    // Both its own materials and its clay versions, whichever is showing.
    for (const material of allMaterials(child)) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose()
      }
      material.dispose()
    }
  })
}
