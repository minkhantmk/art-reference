import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { enableShadows, type StageModel } from './model'

/**
 * Reads a GLB (or a self-contained .gltf) from disk into a local model.
 * Kept in memory only for now; storing it in IndexedDB comes with saving
 * (see docs/adr/0002-local-models-in-browser-storage.md).
 *
 * No Draco/meshopt decoders: drei fetches them from a CDN, which would break
 * the offline goal. Such files fail with the loader's own message.
 */
export async function loadLocalModel(file: File): Promise<StageModel> {
  if (!/\.(glb|gltf)$/i.test(file.name)) {
    throw new Error(`${file.name} isn't a .glb or .gltf file.`)
  }
  const buffer = await file.arrayBuffer()
  try {
    const gltf = await new GLTFLoader().parseAsync(buffer, '')
    enableShadows(gltf.scene)
    return { source: 'local', name: file.name, root: gltf.scene }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Couldn't load ${file.name}: ${reason}. A .gltf with separate texture files won't load; export it as a single .glb.`,
      { cause: error },
    )
  }
}
