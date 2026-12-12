import { createGltfLoader } from './gltfLoader'
import { enableShadows, type StageModel } from './model'

const loader = createGltfLoader()

/**
 * Reads a GLB (or a self-contained .gltf) from disk into a local model.
 * Draco and meshopt mesh compression are supported; KTX2 textures aren't yet.
 * Kept in memory only for now; storing it in IndexedDB comes with saving
 * (see docs/adr/0002-local-models-in-browser-storage.md).
 */
export async function loadLocalModel(file: File): Promise<StageModel> {
  if (!/\.(glb|gltf)$/i.test(file.name)) {
    throw new Error(`${file.name} isn't a .glb or .gltf file.`)
  }
  const buffer = await file.arrayBuffer()
  try {
    const gltf = await loader.parseAsync(buffer, '')
    enableShadows(gltf.scene)
    return { source: 'local', name: file.name, root: gltf.scene, animations: gltf.animations }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Couldn't load ${file.name}: ${reason}. A .gltf with separate texture files won't load; export it as a single .glb.`,
      { cause: error },
    )
  }
}
