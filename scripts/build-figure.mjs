// Builds public/figure.glb, the built-in figure, from MakeHuman's CC0 data in
// the MPFB2 repository: the base mesh, the young-adult body-shape targets, the
// game-engine skeleton and its skin weights. No Blender needed.
//
//   node scripts/build-figure.mjs
//
// Downloads go to .cache/mpfb2/<commit>/ (not committed). See PLAN.md for why
// the figure is built this way.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { Matrix4, Quaternion, Vector3 } from 'three'

// Pinned, so a rebuild gives the same file.
const MPFB2_COMMIT = '3dd4b202ab5c2f1ac47e391d89302e0258ca3803'
const SOURCE = `https://raw.githubusercontent.com/makehumancommunity/mpfb2/${MPFB2_COMMIT}`
const DATA = 'src/mpfb/data'
const SCALE = 0.1 // MakeHuman units are decimetres

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const cache = join(repo, '.cache', 'mpfb2', MPFB2_COMMIT)
const out = join(repo, 'public', 'figure.glb')

const RACES = ['african', 'asian', 'caucasian']
const GENDERS = ['female', 'male']
const LEVELS = ['min', 'average', 'max']

// ---- Download (cached) ----
async function fetchFile(path) {
  const file = join(cache, path.replace(/\.gz$/, ''))
  if (existsSync(file)) return readFileSync(file, 'utf8')
  const response = await fetch(`${SOURCE}/${path}`)
  if (!response.ok) throw new Error(`${response.status} for ${path}`)
  let bytes = Buffer.from(await response.arrayBuffer())
  if (path.endsWith('.gz')) bytes = gunzipSync(bytes)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, bytes)
  return bytes.toString('utf8')
}

const licence = await fetchFile('LICENSE.ASSETS.md')
if (!licence.includes('CC0 1.0 Universal')) throw new Error('MPFB2 asset licence is no longer CC0; stop and check.')

// ---- Base mesh ----
const verts = []
const groups = new Map() // OBJ group -> vertex indices
const bodyFaces = []
let group = ''
for (const line of (await fetchFile(`${DATA}/3dobjs/base.obj`)).split('\n')) {
  const p = line.trim().split(/\s+/)
  if (p[0] === 'v') verts.push([+p[1], +p[2], +p[3]])
  else if (p[0] === 'g') group = p[1]
  else if (p[0] === 'f') {
    const face = p.slice(1).map((s) => parseInt(s, 10) - 1)
    if (group === 'body') bodyFaces.push(face)
    if (!groups.has(group)) groups.set(group, new Set())
    for (const v of face) groups.get(group).add(v)
  }
}
const V = verts.length

// ---- Body-shape targets, dense over every OBJ vertex (body and helpers) ----
async function loadTarget(name) {
  const delta = new Float32Array(V * 3)
  for (const line of (await fetchFile(`${DATA}/targets/macrodetails/${name}.target.gz`)).split('\n')) {
    const p = line.trim().split(/\s+/)
    if (p.length === 4 && !line.startsWith('#')) delta.set([+p[1], +p[2], +p[3]], +p[0] * 3)
  }
  return delta
}
const targets = []
for (const gender of GENDERS) {
  // MakeHuman's default mixes its three ethnicity bases equally.
  const delta = new Float32Array(V * 3)
  for (const race of RACES) {
    const t = await loadTarget(`${race}-${gender}-young`)
    for (let i = 0; i < delta.length; i++) delta[i] += t[i] / RACES.length
  }
  targets.push({ name: `${gender}-young`, kind: 'gender', gender, delta })
}
for (const gender of GENDERS) {
  for (const muscle of LEVELS) {
    for (const weight of LEVELS) {
      if (muscle === 'average' && weight === 'average') continue // empty in the data
      const name = `universal-${gender}-young-${muscle}muscle-${weight}weight`
      targets.push({ name, kind: 'universal', gender, muscle, weight, delta: await loadTarget(name) })
    }
  }
}

// MakeHuman's own mixing for sliders 0..1; the app has the same formula (src/models/figure.ts).
function levelWeights(x) {
  const min = Math.max(0, 1 - x * 2)
  const max = Math.max(0, x * 2 - 1)
  return { min, average: 1 - min - max, max }
}
function targetWeights({ sex, muscle, weight }) {
  const g = { female: 1 - sex, male: sex }
  const m = levelWeights(muscle)
  const w = levelWeights(weight)
  return targets.map((t) => (t.kind === 'gender' ? g[t.gender] : g[t.gender] * m[t.muscle] * w[t.weight]))
}
const DEFAULT_BODY = { sex: 0.5, muscle: 0.5, weight: 0.5 }
const defaultWeights = targetWeights(DEFAULT_BODY)

// The default body (MakeHuman's own default), in metres.
const shape = new Float32Array(V * 3)
verts.forEach((v, i) => shape.set(v, i * 3))
targets.forEach((t, k) => {
  const w = defaultWeights[k]
  if (w) for (let i = 0; i < shape.length; i++) shape[i] += w * t.delta[i]
})
for (let i = 0; i < shape.length; i++) shape[i] *= SCALE

// ---- Skeleton ----
const rig = JSON.parse(await fetchFile(`${DATA}/rigs/standard/rig.game_engine.json`))
const skinWeights = JSON.parse(await fetchFile(`${DATA}/rigs/standard/weights.game_engine.json`))
if (skinWeights.license !== 'CC0') throw new Error(`Skin weights licence is ${skinWeights.license}; stop and check.`)

function vertexIds(spec) {
  if (spec.strategy === 'CUBE') return [...(groups.get(spec.cube_name) ?? [])]
  if (spec.strategy === 'MEAN') return spec.vertex_indices
  if (spec.strategy === 'VERTEX') return [spec.vertex_index]
  throw new Error(`Unknown joint strategy ${spec.strategy}`)
}
function meanOf(ids, array, scale = 1) {
  if (!ids.length) throw new Error('A joint has no vertices')
  const p = [0, 0, 0]
  for (const i of ids) for (let j = 0; j < 3; j++) p[j] += (array[i * 3 + j] * scale) / ids.length
  return p
}

// Keep the feet on the floor whatever the sliders do: every target is measured
// from the ground cube, so the app never has to refit the stage (which would
// reset the camera mid-drag).
const groundIds = [...groups.get('joint-ground')]
for (const t of targets) {
  const g = meanOf(groundIds, t.delta)
  for (let i = 0; i < V; i++) for (let j = 0; j < 3; j++) t.delta[i * 3 + j] -= g[j]
}

const names = []
const visit = (name) => {
  names.push(name)
  for (const [child, bone] of Object.entries(rig)) if (bone.parent === name) visit(child)
}
for (const [name, bone] of Object.entries(rig)) if (!bone.parent) visit(name)
const boneIndex = new Map(names.map((n, i) => [n, i]))

// Blender's bone matrix from its head-to-tail direction and roll (Blender's
// vec_roll_to_mat3), in Blender's Z-up space. Bones keep Blender's convention:
// local Y runs along the bone.
function vecRollToMatrix(direction, roll) {
  const up = new Vector3(0, 1, 0)
  const axis = new Vector3().crossVectors(up, direction)
  const bend = new Matrix4()
  if (axis.lengthSq() > 1e-10) bend.makeRotationAxis(axis.normalize(), up.angleTo(direction))
  else if (up.dot(direction) < 0) bend.makeScale(-1, -1, -1)
  return new Matrix4().makeRotationAxis(direction, roll).multiply(bend)
}
const toBlender = (p) => new Vector3(p[0], -p[2], p[1]) // three (Y-up) to Blender (Z-up)
const fromBlender = new Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1)

const bones = names.map((name) => {
  const bone = rig[name]
  const head = meanOf(vertexIds(bone.head), shape)
  const tail = meanOf(vertexIds(bone.tail), shape)
  const direction = toBlender(tail).sub(toBlender(head)).normalize()
  const world = fromBlender.clone().multiply(vecRollToMatrix(direction, bone.roll)).setPosition(...head)
  return { name, parent: bone.parent ? boneIndex.get(bone.parent) : -1, head, world }
})

// Check against MPFB2's own joint positions for its default body (Blender
// space, metres). The root sits on the ground cube here; MPFB2 stores it at 0.
for (const bone of bones) {
  const stored = rig[bone.name].head.default_position
  if (!stored || rig[bone.name].head.cube_name === 'joint-ground') continue
  const off = toBlender(bone.head).distanceTo(new Vector3(...stored))
  if (off > 0.001) throw new Error(`${bone.name} is ${(off * 100).toFixed(1)} cm from MPFB2's position`)
}

// Where each joint moves per target, so the app can move joints with the sliders.
const jointDeltas = targets.map((t) =>
  names.flatMap((name) => meanOf(vertexIds(rig[name].head), t.delta, SCALE).map((x) => Number(x.toFixed(5)))),
)

// ---- Body geometry ----
const used = [...new Set(bodyFaces.flat())].sort((a, b) => a - b)
const remap = new Map(used.map((v, i) => [v, i]))
const n = used.length
const triangles = []
for (const face of bodyFaces) {
  for (let k = 1; k + 1 < face.length; k++) triangles.push(remap.get(face[0]), remap.get(face[k]), remap.get(face[k + 1]))
}
const positions = new Float32Array(n * 3)
used.forEach((src, i) => positions.set(shape.subarray(src * 3, src * 3 + 3), i * 3))

// Smooth normals, area-weighted, as three's computeVertexNormals makes them.
const normals = new Float32Array(n * 3)
for (let k = 0; k < triangles.length; k += 3) {
  const [a, b, c] = [triangles[k] * 3, triangles[k + 1] * 3, triangles[k + 2] * 3]
  const u = [0, 1, 2].map((j) => positions[b + j] - positions[a + j])
  const v = [0, 1, 2].map((j) => positions[c + j] - positions[a + j])
  const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  for (const i of [a, b, c]) for (let j = 0; j < 3; j++) normals[i + j] += cross[j]
}
for (let i = 0; i < normals.length; i += 3) {
  const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1
  for (let j = 0; j < 3; j++) normals[i + j] /= length
}

// Skin weights: three skins with at most four bones per point, so keep the
// four strongest, renormalised.
const influences = Array.from({ length: n }, () => [])
for (const [bone, list] of Object.entries(skinWeights.weights)) {
  const b = boneIndex.get(bone)
  if (b === undefined) continue
  for (const [v, w] of list) {
    const i = remap.get(v)
    if (i !== undefined) influences[i].push([b, w])
  }
}
const joints = new Uint8Array(n * 4)
const weights = new Float32Array(n * 4)
let trimmed = 0
influences.forEach((list, i) => {
  list.sort((a, b) => b[1] - a[1])
  if (list.length > 4) trimmed++
  const top = list.slice(0, 4)
  const sum = top.reduce((s, [, w]) => s + w, 0)
  if (!sum) throw new Error(`Body vertex ${used[i]} has no skin weight`)
  top.forEach(([b, w], k) => {
    joints[i * 4 + k] = b
    weights[i * 4 + k] = w / sum
  })
})

// Body-shape targets as sparse morph targets, relative to the default body.
const morphs = targets.map((t) => {
  const indices = []
  const values = []
  used.forEach((src, i) => {
    const d = [0, 1, 2].map((j) => t.delta[src * 3 + j] * SCALE)
    if (d.some((x) => Math.abs(x) > 1e-7)) {
      indices.push(i)
      values.push(...d)
    }
  })
  return { indices: Uint16Array.from(indices), values: Float32Array.from(values) }
})

// Rest pose, local to each bone's parent.
const restLocal = bones.map((bone) => {
  const parentWorld = bone.parent >= 0 ? bones[bone.parent].world : new Matrix4()
  const t = new Vector3()
  const q = new Quaternion()
  parentWorld.clone().invert().multiply(bone.world).decompose(t, q, new Vector3())
  return { t, q }
})

// ---- GLB ----
const chunks = []
let byteLength = 0
const bufferViews = []
const accessors = []
function addView(typed, target) {
  const pad = (4 - (byteLength % 4)) % 4
  if (pad) {
    chunks.push(Buffer.alloc(pad))
    byteLength += pad
  }
  const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength)
  bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, ...(target ? { target } : {}) })
  chunks.push(bytes)
  byteLength += bytes.length
  return bufferViews.length - 1
}
const COMPONENTS = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }
function addAccessor(typed, componentType, type, extra = {}, target) {
  accessors.push({ bufferView: addView(typed, target), componentType, count: typed.length / COMPONENTS[type], type, ...extra })
  return accessors.length - 1
}
function bounds(array) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < array.length; i++) {
    min[i % 3] = Math.min(min[i % 3], array[i])
    max[i % 3] = Math.max(max[i % 3], array[i])
  }
  return array.length ? { min, max } : { min: [0, 0, 0], max: [0, 0, 0] }
}

const FLOAT = 5126
const position = addAccessor(positions, FLOAT, 'VEC3', bounds(positions), 34962)
const normal = addAccessor(normals, FLOAT, 'VEC3', {}, 34962)
const joint = addAccessor(joints, 5121, 'VEC4', {}, 34962)
const weight = addAccessor(weights, FLOAT, 'VEC4', {}, 34962)
const index = addAccessor(Uint16Array.from(triangles), 5123, 'SCALAR', {}, 34963)
const morphTargets = morphs.map((m) => {
  const indices = addView(m.indices)
  const values = addView(m.values)
  accessors.push({
    componentType: FLOAT,
    count: n,
    type: 'VEC3',
    ...bounds(m.values),
    sparse: { count: m.indices.length, indices: { bufferView: indices, componentType: 5123 }, values: { bufferView: values } },
  })
  return { POSITION: accessors.length - 1 }
})
const inverseBinds = new Float32Array(bones.length * 16)
bones.forEach((bone, i) => inverseBinds.set(bone.world.clone().invert().elements, i * 16))
const inverseBind = addAccessor(inverseBinds, FLOAT, 'MAT4')

const FIRST_BONE = 1 // node 0 is the mesh
const nodes = [{ name: 'Figure', mesh: 0, skin: 0 }]
bones.forEach((bone, i) => nodes.push({ name: bone.name, translation: restLocal[i].t.toArray(), rotation: restLocal[i].q.toArray() }))
bones.forEach((bone, i) => {
  if (bone.parent < 0) return
  const parent = nodes[FIRST_BONE + bone.parent]
  ;(parent.children ??= []).push(FIRST_BONE + i)
})
const rootBone = FIRST_BONE + bones.findIndex((bone) => bone.parent < 0)

const gltf = {
  asset: {
    version: '2.0',
    generator: 'art-reference scripts/build-figure.mjs',
    copyright: `MakeHuman assets from MPFB2 ${MPFB2_COMMIT.slice(0, 7)}, CC0 1.0`,
  },
  scene: 0,
  scenes: [{ nodes: [0, rootBone] }],
  nodes,
  meshes: [
    {
      name: 'Figure',
      primitives: [
        { attributes: { POSITION: position, NORMAL: normal, JOINTS_0: joint, WEIGHTS_0: weight }, indices: index, material: 0, targets: morphTargets },
      ],
      weights: targets.map(() => 0),
      extras: {
        targetNames: targets.map((t) => t.name),
        // Read by src/models/figure.ts.
        makehuman: {
          defaultBody: DEFAULT_BODY,
          targets: targets.map(({ name, kind, gender, muscle, weight }) => ({ name, kind, gender, muscle, weight })),
          bones: names,
          jointDeltas,
        },
      },
    },
  ],
  skins: [{ joints: bones.map((_, i) => FIRST_BONE + i), inverseBindMatrices: inverseBind, skeleton: rootBone }],
  materials: [{ name: 'Skin', pbrMetallicRoughness: { baseColorFactor: [0.8, 0.68, 0.6, 1], metallicFactor: 0, roughnessFactor: 0.65 } }],
  buffers: [{ byteLength }],
  bufferViews,
  accessors,
}

const pad4 = (bytes, fill) => Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, fill)])
const json = pad4(Buffer.from(JSON.stringify(gltf)), 0x20)
const bin = pad4(Buffer.concat(chunks), 0)
const chunk = (bytes, type) => {
  const header = Buffer.alloc(8)
  header.writeUInt32LE(bytes.length, 0)
  header.writeUInt32LE(type, 4)
  return Buffer.concat([header, bytes])
}
const header = Buffer.alloc(12)
header.writeUInt32LE(0x46546c67, 0) // glTF
header.writeUInt32LE(2, 4)
header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8)
writeFileSync(out, Buffer.concat([header, chunk(json, 0x4e4f534a), chunk(bin, 0x004e4942)]))

console.log(`${bones.length} bones, ${n} points, ${triangles.length / 3} triangles, ${targets.length} body-shape targets`)
console.log(`${trimmed} points trimmed to four bones; joints within 1 mm of MPFB2`)
console.log(`wrote public/figure.glb (${((12 + 16 + json.length + bin.length) / 1e6).toFixed(2)} MB)`)
