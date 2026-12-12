import * as THREE from 'three'

/**
 * How far each joint of the figure can turn from its rest pose, in degrees,
 * about its own axes: X and Z swing the bone (bend), Y twists it along its
 * length. Ranges are written for the figure's left side and centre bones; the
 * right side is the mirror image (same X, Y and Z ranges negated).
 *
 * Taken from human range-of-motion tables and loosened a little for
 * dramatic poses. The rest pose is MakeHuman's A-pose (arms about 45° down,
 * legs slightly apart), so ranges are measured from there, not from
 * anatomical position. A range of [0, 0] locks that axis: its ring is hidden.
 */
type Range = readonly [number, number]
export type JointLimit = { x: Range; y: Range; z: Range }

const LOCKED: Range = [0, 0]
const hinge = (max: number, min = 0): JointLimit => ({ x: [min, max], y: LOCKED, z: LOCKED })

const LEFT: Record<string, JointLimit> = {
  // Spine: three segments share the bend, so each gets about a third.
  spine_01: { x: [-15, 30], y: [-15, 15], z: [-15, 15] },
  spine_02: { x: [-15, 30], y: [-15, 15], z: [-15, 15] },
  spine_03: { x: [-10, 25], y: [-15, 15], z: [-12, 12] },
  neck_01: { x: [-35, 40], y: [-40, 40], z: [-25, 25] },
  head: { x: [-30, 30], y: [-40, 40], z: [-20, 20] },
  // Collarbone: mostly up and down (Z), a little forward and back.
  clavicle_l: { x: [-20, 20], y: [-10, 10], z: [-10, 35] },
  // Shoulder: Z- lowers the arm to the side, Z+ raises it overhead; X+ swings it forward.
  upperarm_l: { x: [-70, 160], y: [-90, 90], z: [-40, 135] },
  // Elbow: bends one way only; the forearm's twist (turning the palm) lives here too.
  lowerarm_l: { x: [0, 150], y: [-80, 80], z: LOCKED },
  hand_l: { x: [-75, 75], y: LOCKED, z: [-30, 30] },
  // Hip: X- lifts the leg forward, X+ takes it back; Z+ brings it inward.
  thigh_l: { x: [-125, 30], y: [-45, 45], z: [-50, 25] },
  calf_l: hinge(150),
  foot_l: { x: [-30, 50], y: [-15, 15], z: [-25, 25] },
  ball_l: hinge(40, -40),
  thumb_01_l: { x: [-50, 50], y: [-50, 50], z: [-50, 50] },
  thumb_02_l: { x: [-50, 50], y: [-30, 30], z: [-50, 50] },
  thumb_03_l: { x: [-50, 80], y: LOCKED, z: [-50, 50] },
}
for (const finger of ['index', 'middle', 'ring', 'pinky']) {
  LEFT[`${finger}_01_l`] = { x: [-10, 95], y: LOCKED, z: [-15, 15] }
  LEFT[`${finger}_02_l`] = hinge(105)
  LEFT[`${finger}_03_l`] = hinge(90)
}

const LIMITS: Record<string, JointLimit> = { ...LEFT }
for (const [name, limit] of Object.entries(LEFT)) {
  if (!name.endsWith('_l')) continue
  const flip = ([a, b]: Range): Range => [-b, -a]
  LIMITS[name.slice(0, -1) + 'r'] = { x: limit.x, y: flip(limit.y), z: flip(limit.z) }
}

/** A joint's limit, or undefined if it turns freely (the hips orient the whole body). */
export function jointLimit(bone: string): JointLimit | undefined {
  return LIMITS[bone]
}

/** Which rotation rings to show: an axis locked to [0, 0] can't turn. */
export function turnableAxes(bone: string) {
  const limit = LIMITS[bone]
  const open = (range: Range | undefined) => !range || range[0] !== range[1]
  return { x: open(limit?.x), y: open(limit?.y), z: open(limit?.z) }
}

const degrees = Math.PI / 180
const twist = new THREE.Quaternion()
const swing = new THREE.Quaternion()
const axis = new THREE.Vector3()

/**
 * Clamps a joint's turn from rest (a quaternion, changed in place) to its
 * limit. The turn is split into a twist along the bone (Y) and a swing that
 * bends it (X and Z), each clamped, then put back together. This stays stable
 * for big shoulder and hip moves, where clamping Euler angles flips.
 */
export function clampTurn(turn: THREE.Quaternion, limit: JointLimit): THREE.Quaternion {
  // turn = swing × twist, with twist about Y.
  twist.set(0, turn.y, 0, turn.w)
  if (twist.lengthSq() < 1e-12) twist.identity()
  else twist.normalize()
  swing.copy(turn).multiply(twist.clone().invert())

  let twistAngle = 2 * Math.atan2(twist.y, twist.w)
  if (twistAngle > Math.PI) twistAngle -= 2 * Math.PI
  if (twistAngle < -Math.PI) twistAngle += 2 * Math.PI

  // The swing as a rotation vector in the X–Z plane.
  if (swing.w < 0) swing.set(-swing.x, -swing.y, -swing.z, -swing.w)
  const halfSin = Math.hypot(swing.x, swing.z)
  const angle = 2 * Math.atan2(halfSin, swing.w)
  let x = halfSin > 1e-9 ? (swing.x / halfSin) * angle : 0
  let z = halfSin > 1e-9 ? (swing.z / halfSin) * angle : 0

  const clamp = (value: number, [min, max]: Range) => Math.min(max * degrees, Math.max(min * degrees, value))
  x = clamp(x, limit.x)
  z = clamp(z, limit.z)
  twistAngle = clamp(twistAngle, limit.y)

  const swingAngle = Math.hypot(x, z)
  if (swingAngle > 1e-9) swing.setFromAxisAngle(axis.set(x / swingAngle, 0, z / swingAngle), swingAngle)
  else swing.identity()
  twist.setFromAxisAngle(axis.set(0, 1, 0), twistAngle)
  return turn.copy(swing).multiply(twist)
}

const euler = new THREE.Euler()
const turnScratch = new THREE.Quaternion()

/** A pose with every joint clamped to its limit (angles in degrees, Euler XYZ, as stored). */
export function clampPose<P extends Record<string, [number, number, number]>>(pose: P): P {
  const next: Record<string, [number, number, number]> = {}
  for (const [bone, angles] of Object.entries(pose)) {
    const limit = LIMITS[bone]
    if (!limit) {
      next[bone] = angles
      continue
    }
    euler.set(angles[0] * degrees, angles[1] * degrees, angles[2] * degrees, 'XYZ')
    clampTurn(turnScratch.setFromEuler(euler), limit)
    euler.setFromQuaternion(turnScratch, 'XYZ')
    const clamped = [euler.x, euler.y, euler.z].map((a) => Math.round(a / degrees) || 0) as [number, number, number]
    if (clamped.some((a) => a !== 0)) next[bone] = clamped
  }
  return next as P
}
