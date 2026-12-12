import * as THREE from 'three'
import { pickableJoint, type Pose } from './figurePose'
import { clampTurn, jointLimit } from './jointLimits'
import { createGltfLoader } from './gltfLoader'
import { enableShadows, type StageModel } from './model'

/**
 * The figure's body sliders, each 0 to 1 (0.5 is MakeHuman's default):
 * sex from female to male, muscle and weight from least to most.
 */
export type BodyShape = { sex: number; muscle: number; weight: number }
export const BODY_SLIDERS = ['sex', 'muscle', 'weight'] as const
export const DEFAULT_BODY: BodyShape = { sex: 0.5, muscle: 0.5, weight: 0.5 }

/** The loaded figure's body and skeleton. */
export type FigureRig = {
  /** Reshapes the mesh and moves the joints for new slider values. */
  setShape(shape: BodyShape): void
  setPose(pose: Pose): void
  /** The pose the bones are in now, e.g. after dragging a joint's rings. */
  readPose(): Pose
  /** The joint a click on this triangle picks: the bone with most skin weight on it. */
  jointAt(face: { a: number; b: number; c: number }): string | null
  bone(name: string): THREE.Bone | undefined
  /** The pose with one side's joints copied onto the other, mirrored across the body's centre. */
  mirrorPose(pose: Pose, from: 'l' | 'r'): Pose
  /** After a joint's rings moved it: clamp it, let the shoulders follow, put the feet back on the floor. */
  jointMoved(name: string): void
  /** Joint limits on (the default) or off ("Any angle"). Applies from the next pose or move. */
  setLimits(on: boolean): void
  /**
   * Moves a hand or foot (`hand_l`, `foot_r`, …) towards a point in world
   * space by bending its arm or leg (two-bone IK). The elbow or knee stays in
   * its bend plane, the hand or foot keeps its orientation, and the joints
   * keep to their limits; then the feet go back on the floor.
   */
  reachTo(name: string, target: THREE.Vector3): void
}

/** Joints that can be dragged to a point: the end of an arm or leg. */
export const isReachable = (joint: string) => /^(hand|foot)_[lr]$/.test(joint)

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
    figure: createFigureRig(mesh),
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
function createFigureRig(mesh: THREE.SkinnedMesh): FigureRig {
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
  const byName = new Map(bones.map((bone) => [bone.name, bone]))
  const root = parents.indexOf(-1)
  // Rest rotations, local to each parent; a pose is a rotation on top of these.
  const restLocal = bones.map((bone) => bone.quaternion.clone())
  // Where the soles are in the rest pose. The body files are measured from the
  // floor, so this holds for every body.
  let floor = Infinity
  for (let i = 1; i < base.length; i += 3) floor = Math.min(floor, base[i])

  const skinIndex = geometry.getAttribute('skinIndex')
  const skinWeight = geometry.getAttribute('skinWeight')
  const vertex = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const degrees = Math.PI / 180
  const indexOf = new Map(bones.map((bone, i) => [bone.name, i]))
  let limitsOn = true

  // The collarbones lift automatically as an arm goes overhead (in a real body
  // the shoulder blade turns with the arm). That lift sits between the rest
  // rotation and your own turn, so a stored pose holds only what you set.
  const autoTurn = bones.map(() => new THREE.Quaternion())
  const userTurn = (i: number, target = new THREE.Quaternion()) =>
    target.copy(restLocal[i]).multiply(autoTurn[i]).invert().multiply(bones[i].quaternion)
  const setUserTurn = (i: number, user: THREE.Quaternion) =>
    bones[i].quaternion.copy(restLocal[i]).multiply(autoTurn[i]).multiply(user)

  function clampBone(i: number) {
    const limit = limitsOn ? jointLimit(bones[i].name) : undefined
    if (limit) setUserTurn(i, clampTurn(userTurn(i), limit))
  }

  const SHOULDER_FOLLOW = { from: 60 * degrees, share: 0.4, most: 30 * degrees }
  const chestDown = new THREE.Vector3()
  const armDirection = new THREE.Vector3()
  const chestRotation = new THREE.Quaternion()
  const armRotation = new THREE.Quaternion()
  function followShoulders() {
    for (const side of ['l', 'r'] as const) {
      const c = indexOf.get(`clavicle_${side}`)
      const a = indexOf.get(`upperarm_${side}`)
      if (c === undefined || a === undefined) continue
      const chest = parents[c]
      // Measure the arm with the collarbone at your own turn only.
      const user = userTurn(c)
      autoTurn[c].identity()
      setUserTurn(c, user)
      bones[a].updateWorldMatrix(true, false)
      bones[chest].getWorldQuaternion(chestRotation)
      bones[a].getWorldQuaternion(armRotation)
      // The arm's direction in the chest's frame, against the chest's own down.
      armDirection.set(0, 1, 0).applyQuaternion(chestRotation.clone().invert().multiply(armRotation))
      chestDown.set(0, -1, 0).applyQuaternion(rest[chest].rotation.clone().invert())
      const elevation = armDirection.angleTo(chestDown)
      const lift = Math.min(SHOULDER_FOLLOW.most, Math.max(0, elevation - SHOULDER_FOLLOW.from) * SHOULDER_FOLLOW.share)
      // Left collarbones lift about +Z, right ones about -Z (mirror images).
      autoTurn[c].setFromAxisAngle(new THREE.Vector3(0, 0, side === 'l' ? 1 : -1), lift)
      setUserTurn(c, user)
    }
  }

  // Scratch space for reachTo.
  const ik = {
    a: new THREE.Vector3(),
    b: new THREE.Vector3(),
    c: new THREE.Vector3(),
    u: new THREE.Vector3(),
    v: new THREE.Vector3(),
    axis: new THREE.Vector3(),
    along: new THREE.Vector3(),
    across: new THREE.Vector3(),
    to: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    world: new THREE.Quaternion(),
    end: new THREE.Quaternion(),
  }
  const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

  /** One pass of two-bone IK: bend the middle joint to the right reach, then swing the chain at its root. */
  function reachOnce(upper: number, lower: number, end: number, target: THREE.Vector3) {
    const { a, b, c, u, v, axis, along, across, to, q, world } = ik
    bones[end].updateWorldMatrix(true, false)
    bones[upper].getWorldPosition(a)
    bones[lower].getWorldPosition(b)
    bones[end].getWorldPosition(c)
    const upperLength = a.distanceTo(b)
    const lowerLength = b.distanceTo(c)
    const reach = Math.min(
      (upperLength + lowerLength) * 0.999,
      Math.max(Math.abs(upperLength - lowerLength) * 1.001, a.distanceTo(target)),
    )

    // The middle joint bends about its own X axis (elbow and knee are hinges).
    // Turning it by φ about that axis puts the end at distance `reach` when
    // u·v(φ) = s, which has two solutions: take the one that bends the natural way.
    bones[upper].getWorldQuaternion(world)
    axis.set(1, 0, 0).applyQuaternion(world.multiply(restLocal[lower])).normalize()
    u.subVectors(b, a)
    v.subVectors(c, b)
    along.copy(axis).multiplyScalar(axis.dot(v))
    across.subVectors(v, along)
    const p = u.dot(across)
    const r = u.dot(to.crossVectors(axis, across))
    const s = (reach * reach - u.lengthSq() - v.lengthSq()) / 2 - u.dot(along)
    const size = Math.hypot(p, r)
    if (size > 1e-9) {
      const middle = Math.atan2(r, p)
      const spread = Math.acos(Math.min(1, Math.max(-1, s / size)))
      euler.setFromQuaternion(userTurn(lower, q), 'XYZ')
      const range = jointLimit(bones[lower].name)?.x ?? [0, 150]
      const outside = (phi: number) => {
        const x = wrap(euler.x + phi) / degrees
        return Math.max(0, range[0] - x, x - range[1])
      }
      const [phi] = [wrap(middle + spread), wrap(middle - spread)].sort(
        (m, n) => outside(m) - outside(n) || Math.abs(m) - Math.abs(n),
      )
      // Turning about the joint's rest X axis comes before its own turn.
      setUserTurn(lower, turn.setFromAxisAngle(along.set(1, 0, 0), phi).multiply(q))
      clampBone(lower)
    }

    // Swing the whole limb at its root so the end points at the target.
    bones[end].updateWorldMatrix(true, false)
    bones[end].getWorldPosition(c)
    q.setFromUnitVectors(u.subVectors(c, a).normalize(), v.subVectors(target, a).normalize())
    bones[upper].getWorldQuaternion(world).premultiply(q)
    bones[parents[upper]].getWorldQuaternion(ik.end)
    bones[upper].quaternion.copy(ik.end.invert().multiply(world))
    clampBone(upper)
  }

  function ground() {
    mesh.parent?.updateWorldMatrix(true, true)
    const box = new THREE.Box3()
    for (let i = 0; i < position.count; i++) box.expandByPoint(mesh.getVertexPosition(i, vertex))
    const lift = floor - box.min.y
    bones[root].position.y += lift
    // Also refresh the bounds clicks are tested against, which posing changes.
    box.translate(new THREE.Vector3(0, lift, 0))
    mesh.boundingBox = box
    mesh.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
  }

  return {
    jointMoved(name) {
      const i = indexOf.get(name)
      if (i === undefined) return
      clampBone(i)
      if (name.startsWith('upperarm_') || name.startsWith('clavicle_')) followShoulders()
      ground()
    },

    setLimits(on) {
      limitsOn = on
    },

    reachTo(name, target) {
      const end = indexOf.get(name)
      if (end === undefined || !isReachable(name)) return
      const lower = parents[end]
      const upper = parents[lower]
      if (lower < 0 || upper < 0) return
      bones[end].updateWorldMatrix(true, false)
      const endRotation = bones[end].getWorldQuaternion(new THREE.Quaternion())
      const arm = name.startsWith('hand_')
      // The shoulder follow moves the arm's root, so solve again after it.
      for (let pass = 0; pass < (arm ? 3 : 1); pass++) {
        reachOnce(upper, lower, end, target)
        if (arm) followShoulders()
      }
      // The hand or foot keeps the orientation it had in the world.
      bones[lower].updateWorldMatrix(true, false)
      bones[lower].getWorldQuaternion(ik.world)
      bones[end].quaternion.copy(ik.world.invert().multiply(endRotation))
      clampBone(end)
      ground()
    },

    bone: (name) => byName.get(name),

    mirrorPose(pose, from) {
      const to = from === 'l' ? 'r' : 'l'
      const next: Pose = {}
      for (const [name, angles] of Object.entries(pose)) if (!name.endsWith(`_${to}`)) next[name] = angles
      const index = new Map(bones.map((bone, i) => [bone.name, i]))
      for (const [name, angles] of Object.entries(pose)) {
        if (!name.endsWith(`_${from}`)) continue
        const target = name.slice(0, -1) + to
        const a = index.get(name)
        const b = index.get(target)
        if (a === undefined || b === undefined) continue
        // The turn in the figure's frame, reflected across its centre plane
        // (x to -x), then expressed in the other bone's own axes.
        euler.set(angles[0] * degrees, angles[1] * degrees, angles[2] * degrees, 'XYZ')
        const world = rest[a].rotation.clone().multiply(turn.setFromEuler(euler)).multiply(rest[a].rotation.clone().invert())
        world.set(world.x, -world.y, -world.z, world.w)
        const local = rest[b].rotation.clone().invert().multiply(world).multiply(rest[b].rotation)
        euler.setFromQuaternion(local, 'XYZ')
        const mirrored = [euler.x, euler.y, euler.z].map((v) => Math.round(v / degrees) || 0) as [number, number, number]
        if (mirrored.some((v) => v !== 0)) next[target] = mirrored
      }
      return next
    },

    setPose(pose) {
      bones.forEach((bone, i) => {
        const angles = pose[bone.name]
        autoTurn[i].identity()
        turn.identity()
        if (angles) turn.setFromEuler(euler.set(angles[0] * degrees, angles[1] * degrees, angles[2] * degrees, 'XYZ'))
        setUserTurn(i, turn)
        clampBone(i)
      })
      followShoulders()
      ground()
    },

    readPose() {
      const pose: Pose = {}
      bones.forEach((bone, i) => {
        userTurn(i, turn)
        euler.setFromQuaternion(turn, 'XYZ')
        const angles = [euler.x, euler.y, euler.z].map((a) => Math.round(a / degrees) || 0) as [number, number, number]
        if (angles.some((a) => a !== 0)) pose[bone.name] = angles
      })
      return pose
    },

    jointAt(face) {
      const totals = new Map<number, number>()
      for (const v of [face.a, face.b, face.c]) {
        for (let k = 0; k < 4; k++) {
          const b = skinIndex.getComponent(v, k)
          totals.set(b, (totals.get(b) ?? 0) + skinWeight.getComponent(v, k))
        }
      }
      const [best] = [...totals].sort((x, y) => y[1] - x[1])
      return best ? pickableJoint(bones[best[0]].name) : null
    },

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
      ground()
    },
  }
}
