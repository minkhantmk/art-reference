import { readLocalModel, saveLocalModel } from '../storage/localModels'
import { createGltfLoader } from './gltfLoader'
import { enableShadows, type StageModel } from './model'

const loader = createGltfLoader()

/**
 * Reads a GLB (or a self-contained .gltf) from disk into a local model, and
 * keeps a copy in this browser so it survives a reload. Draco and meshopt
 * mesh compression are supported; KTX2 textures aren't yet. If the browser
 * can't store it, the model still shows, with a warning.
 */
export async function openLocalFile(file: File): Promise<StageModel> {
  if (!/\.(glb|gltf)$/i.test(file.name)) {
    throw new Error(`${file.name} isn't a .glb or .gltf file.`)
  }
  const buffer = await file.arrayBuffer()
  // Parsed first, so nothing that fails to load is stored.
  const model = await parseLocalModel(file.name, buffer)
  try {
    const record = await saveLocalModel(file.name, buffer)
    return { ...model, ref: { kind: 'local', id: record.id } }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return { ...model, warning: `Loaded, but couldn't keep it in this browser: ${reason}` }
  }
}

/** Loads a local model kept in this browser. */
export async function openStoredModel(id: string): Promise<StageModel> {
  const { record, buffer } = await readLocalModel(id)
  const model = await parseLocalModel(record.name, buffer)
  return { ...model, ref: { kind: 'local', id } }
}

async function parseLocalModel(name: string, buffer: ArrayBuffer): Promise<StageModel> {
  try {
    // A copy, because the same bytes are stored afterwards and a decoder
    // worker could otherwise take ownership of them.
    const gltf = await loader.parseAsync(buffer.slice(0), '')
    enableShadows(gltf.scene)
    return { source: 'local', name, root: gltf.scene, animations: gltf.animations, ref: null }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Couldn't load ${name}: ${reason}. A .gltf with separate texture files won't load; export it as a single .glb.`,
      { cause: error },
    )
  }
}
