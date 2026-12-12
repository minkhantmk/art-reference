import * as THREE from 'three'
import { createGltfLoader } from './gltfLoader'
import { enableShadows, type StageModel } from './model'

/**
 * The figure's body sliders, each 0 to 1 (0.5 is MakeHuman's default):
 * sex from female to male, muscle and weight from least to most.
 */
export type BodyShape = { sex: number; muscle: number; weight: number }
export const BODY_SLIDERS = ['sex', 'muscle', 'weight'] as const
export const DEFAULT_BODY: BodyShape = { sex: 0.5, muscle: 0.5, weight: 0.5 }

/** Reshapes the figure's mesh and skeleton for new slider values. */
export type FigureBody = { setShape(shape: BodyShape): void }

type Level = 'min' | 'average' | 'max'
type TargetInfo = { name: string; kind: 'gender' | 'universal'; gender: 'female' | 'male'; muscle?: Level; weight?: Level }
/** What scripts/build-figure.mjs stores in the mesh's extras. */
type FigureData = { targets: TargetInfo[]; bones: string[]; jointDeltas: number[][] }

// Built by scripts/build-figure.mjs from MakeHuman's CC0 data.
const FIGURE_URL = `${import.meta.env.BASE_URL}figure.glb`

/** The built-in MakeHuman figure, standing in its rest pose with the default body. */
export async function loadFigure(signal?: AbortSignal): Promise<StageModel> {
  const response = await fetch(FIGURE_URL, { signal })
  if (!response.ok) throw new Error(`Couldn't load the figure (${response.status}).`)
  const gltf = await createGltfLoader().parseAsync(await response.arrayBuffer(), '')

  const meshes: THREE.SkinnedMesh[] = []
  gltf.scene.traverse((child) => {
    if (child instanceof THREE.SkinnedMesh) meshes.push(child)
  })
  const [mesh] = meshes
  if (!mesh) throw new Error('The figure file has no skinned mesh.')
  enableShadows(gltf.scene)

  return {
    source: 'built-in',
    name: 'figure',
    root: gltf.scene,
    animations: [],
    ref: { kind: 'built-in', name: 'figure' },
    body: createFigureBody(mesh),
  }
}

// MakeHuman's own mixing: how much of each min/average/max target a 0..1 slider gives.
function levelWeights(x: number): Record<Level, number> {
  const min = Math.max(0, 1 - x * 2)
  const max = Math.max(0, x * 2 - 1)
  return { min, average: 1 - min - max, max }
}

function targetWeights(targets: TargetInfo[], { sex, muscle, weight }: BodyShape) {
  const gender = { female: 1 - sex, male: sex }
  const m = levelWeights(muscle)
  const w = levelWeights(weight)
  return targets.map((t) =>
    t.kind === 'gender' ? gender[t.gender] : gender[t.gender] * m[t.muscle ?? 'average'] * w[t.weight ?? 'average'],
  )
}

/**
 * Sliders reshape the mesh on the CPU, once per change, rather than as GPU
 * morph targets every frame: the normals and the joints have to move with the
 * body anyway. Joints are moved by the offsets the build script stored, and
 * the skin is rebound to them, so the skeleton fits whatever body is showing.
 * The body files are measured from the floor, so the feet stay on the ground.
 */
function createFigureBody(mesh: THREE.SkinnedMesh): FigureBody {
  const data = mesh.userData.makehuman as FigureData | undefined
  const geometry = mesh.geometry
  const morphs = geometry.morphAttributes.position
  if (!data || !morphs || morphs.length !== data.targets.length) {
    throw new Error('The figure file is missing its body-shape data.')
  }
  // The loader's morph targets become plain arrays; the GPU never morphs.
  const deltas = morphs.map((attribute) => attribute.array as Float32Array)
  geometry.morphAttributes = {}
  mesh.morphTargetInfluences = undefined
  mesh.morphTargetDictionary = undefined
  // Posing will move the body away from its rest bounds.
  mesh.frustumCulled = false

  const position = geometry.getAttribute('position') as THREE.BufferAttribute
  const base = Float32Array.from(position.array)
  const defaultWeights = targetWeights(data.targets, DEFAULT_BODY)

  // Rest pose of each bone, in the figure's own frame.
  const { bones, boneInverses } = mesh.skeleton
  const rest = boneInverses.map((inverse) => {
    const head = new THREE.Vector3()
    const rotation = new THREE.Quaternion()
    inverse.clone().invert().decompose(head, rotation, new THREE.Vector3())
    return { head, rotation }
  })
  const parents = bones.map((bone) => bones.indexOf(bone.parent as THREE.Bone))
  if (data.bones.some((name, i) => bones[i]?.name !== name)) {
    throw new Error("The figure's skeleton doesn't match its body-shape data.")
  }

  const heads = rest.map(() => new THREE.Vector3())
  const local = new THREE.Vector3()
  const inverseParent = new THREE.Quaternion()
  const one = new THREE.Vector3(1, 1, 1)

  return {
    setShape(shape) {
      const change = targetWeights(data.targets, shape).map((w, k) => w - defaultWeights[k])
      const array = position.array as Float32Array
      array.set(base)
      change.forEach((w, k) => {
        if (Math.abs(w) < 1e-6) return
        const delta = deltas[k]
        for (let i = 0; i < array.length; i++) array[i] += w * delta[i]
      })
      position.needsUpdate = true
      geometry.computeVertexNormals()

      rest.forEach(({ head }, i) => {
        heads[i].copy(head)
        change.forEach((w, k) => {
          if (Math.abs(w) < 1e-6) return
          const d = data.jointDeltas[k]
          heads[i].x += w * d[i * 3]
          heads[i].y += w * d[i * 3 + 1]
          heads[i].z += w * d[i * 3 + 2]
        })
      })
      bones.forEach((bone, i) => {
        // Bind the skin to the moved joint, in its rest orientation.
        boneInverses[i].compose(heads[i], rest[i].rotation, one).invert()
        // And put the bone there, relative to its parent; its rotation (the pose) stays.
        const parent = parents[i]
        if (parent < 0) bone.position.copy(heads[i])
        else {
          inverseParent.copy(rest[parent].rotation).invert()
          bone.position.copy(local.subVectors(heads[i], heads[parent]).applyQuaternion(inverseParent))
        }
      })
    },
  }
}
