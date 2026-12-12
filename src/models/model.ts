import * as THREE from 'three'
import { allMaterials } from './clay'
import type { ViewState } from '../state/viewState'
import type { FigureRig } from './figure'
import type { ModelRef } from './modelRef'

/** What's on the stage: a built-in, local or Poly Haven model, as a three.js object. */
export type StageModel = {
  source: 'built-in' | 'local' | 'poly-haven'
  name: string
  root: THREE.Object3D
  /** Poses and animations stored in the file; empty for most models. */
  animations: THREE.AnimationClip[]
  /** How to load it again after a reload; null if it can't be (e.g. storage failed). */
  ref: ModelRef | null
  /** The built-in figure's body sliders and skeleton; only the figure has them. */
  figure?: FigureRig
  /** Shown once it's on stage, e.g. it loaded but couldn't be stored. */
  warning?: string
  /** Shown beside its name, e.g. how much an imported scan was simplified. */
  note?: string
  /** For the model reopened after a reload: the camera and pose it was left with. */
  restoredView?: Pick<ViewState, 'camera' | 'animation'>
}

/** A blank stage, shown while a saved model loads after a reload. */
export function createEmptyModel(): StageModel {
  return { source: 'built-in', name: '', root: new THREE.Group(), animations: [], ref: null }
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
