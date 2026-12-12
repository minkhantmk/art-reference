/**
 * A pose of the figure: for each joint that isn't at rest, its rotation from
 * the rest pose in degrees, about the joint's own X, Y and Z axes (Euler XYZ).
 * Bones follow MakeHuman's (Blender's) convention: local Y runs along the
 * bone, so X and Z bend it and Y twists it.
 */
export type Pose = Record<string, [number, number, number]>

export const REST_POSE: Pose = {}

/** Joints you can't pick by clicking pick their parent instead (fingers pick the hand). */
export function pickableJoint(bone: string): string {
  const side = /_([lr])$/.exec(bone)?.[1]
  if (side && /^(thumb|index|middle|ring|pinky)_/.test(bone)) return `hand_${side}`
  if (side && bone.startsWith('ball_')) return `foot_${side}`
  if (bone === 'Root') return 'pelvis'
  return bone
}

const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const
/** Most a finger joint bends when the hand is a fist; the thumb bends less. */
const CURL_DEGREES = { thumb: 30, other: 85 }

/** The finger joints of one hand, base to tip. */
export function fingerJoints(side: 'l' | 'r') {
  return FINGERS.flatMap((finger) => [1, 2, 3].map((n) => ({ finger, bone: `${finger}_0${n}_${side}` })))
}

/** How curled a hand is, 0 (open) to 1 (fist), read from its index finger. */
export function handCurl(pose: Pose, side: 'l' | 'r') {
  return Math.min(1, Math.max(0, (pose[`index_02_${side}`]?.[0] ?? 0) / CURL_DEGREES.other))
}

/** Curls every finger of one hand by the same amount. */
export function withHandCurl(pose: Pose, side: 'l' | 'r', curl: number): Pose {
  const next = { ...pose }
  for (const { finger, bone } of fingerJoints(side)) {
    const degrees = Math.round(curl * (finger === 'thumb' ? CURL_DEGREES.thumb : CURL_DEGREES.other))
    if (degrees === 0) delete next[bone]
    else next[bone] = [degrees, 0, 0]
  }
  return next
}

/** e.g. `upperarm_l:0,0,70;calf_r:90,0,0`. */
export function encodePose(pose: Pose): string {
  return Object.entries(pose)
    .map(([bone, angles]) => `${bone}:${angles.join(',')}`)
    .join(';')
}

export function decodePose(text: string): Pose {
  const pose: Pose = {}
  for (const part of text.split(';')) {
    const [bone, angles = ''] = part.split(':')
    const numbers = angles.split(',').map(Number)
    if (/^[A-Za-z0-9_]+$/.test(bone) && numbers.length === 3 && numbers.every(Number.isFinite)) {
      pose[bone] = numbers.map((n) => ((((n + 180) % 360) + 360) % 360) - 180) as [number, number, number]
    }
  }
  return pose
}

/** A joint's name for people, e.g. "Left forearm". MakeHuman's left is the figure's own left. */
export function jointLabel(bone: string): string {
  const side = /_([lr])$/.exec(bone)?.[1]
  const base = side ? bone.slice(0, -2) : bone
  const names: Record<string, string> = {
    pelvis: 'Hips',
    spine_01: 'Lower back',
    spine_02: 'Middle back',
    spine_03: 'Chest',
    neck_01: 'Neck',
    head: 'Head',
    clavicle: 'Shoulder',
    upperarm: 'Upper arm',
    lowerarm: 'Forearm',
    hand: 'Hand',
    thigh: 'Thigh',
    calf: 'Lower leg',
    foot: 'Foot',
  }
  const name = names[base] ?? base
  if (!side) return name
  return `${side === 'l' ? 'Left' : 'Right'} ${name.toLowerCase()}`
}
