import * as THREE from 'three'

/** The clay surface: a neutral, matte, mid-light grey. */
export const CLAY = { color: '#b8b8b8', roughness: 0.9, metalness: 0 }

type MeshMaterial = THREE.Material | THREE.Material[]
type Surfaces = { own: MeshMaterial; clay: MeshMaterial }

// Each mesh's own material and its clay version, so toggling back restores
// the model exactly. A WeakMap, so a disposed model leaves nothing behind.
const surfaces = new WeakMap<THREE.Mesh, Surfaces>()

/** Swaps every mesh in the model between its own material and clay. */
export function setClay(root: THREE.Object3D, on: boolean) {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    let entry = surfaces.get(child)
    if (!entry) {
      if (!on) return
      const own = child.material as MeshMaterial
      entry = { own, clay: Array.isArray(own) ? own.map(toClay) : toClay(own) }
      surfaces.set(child, entry)
    }
    child.material = on ? entry.clay : entry.own
  })
}

/** Every material the mesh has used, own and clay, for disposal. */
export function allMaterials(mesh: THREE.Mesh): THREE.Material[] {
  const entry = surfaces.get(mesh)
  const sets = entry ? [entry.own, entry.clay] : [mesh.material as MeshMaterial]
  return sets.flatMap((set) => (Array.isArray(set) ? set : [set]))
}

/**
 * The clay version of one material. Keeps what describes form (normal map,
 * flat shading, which sides render) and the cut-out shape of alpha-tested or
 * transparent parts; drops colour, roughness, metalness and emission.
 */
function toClay(own: THREE.Material): THREE.Material {
  const clay = new THREE.MeshStandardMaterial({ ...CLAY, side: own.side })
  if (!(own instanceof THREE.MeshStandardMaterial)) return clay

  clay.flatShading = own.flatShading
  if (own.normalMap) {
    clay.normalMap = own.normalMap
    clay.normalMapType = own.normalMapType
    clay.normalScale.copy(own.normalScale)
  }

  const cutOut = own.map && (own.alphaTest > 0 || own.transparent)
  if (cutOut) {
    // Leaves, hair cards, fences: their shape is the texture's alpha. Keep
    // the map but use only its alpha, so the colour doesn't come back.
    clay.map = own.map
    clay.alphaTest = own.alphaTest
    clay.transparent = own.transparent
    clay.depthWrite = own.depthWrite
    clay.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#ifdef USE_MAP\n  diffuseColor.a *= texture2D( map, vMapUv ).a;\n#endif',
      )
    }
    clay.customProgramCacheKey = () => 'clay-alpha-only'
  }
  return clay
}
