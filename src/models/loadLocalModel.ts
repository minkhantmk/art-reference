import * as THREE from 'three'
import { readLocalModel, saveLocalModel } from '../storage/localModels'
import { createGltfLoader } from './gltfLoader'
import { enableShadows, type StageModel } from './model'

const loader = createGltfLoader()

/** Files imported as scans (see scan/importScan.ts) rather than opened as glTF. */
const SCAN_FILE = /\.(stl|obj|zip)$/i

/** What "Open model…" accepts. */
export const OPENABLE_FILES = '.glb,.gltf,.stl,.obj,.zip,model/gltf-binary,model/gltf+json'

/**
 * Reads a GLB (or a self-contained .gltf) from disk into a local model, and
 * keeps a copy in this browser so it survives a reload. Draco and meshopt
 * mesh compression are supported; KTX2 textures aren't yet. A scan (STL or
 * OBJ, or a zip with one inside) is turned into a GLB first, and that's what
 * is kept. If the browser can't store it, the model still shows, with a
 * warning.
 */
export async function openLocalFile(file: File): Promise<StageModel> {
  let name = file.name
  let buffer: ArrayBuffer
  let note: string | null = null
  if (/\.(glb|gltf)$/i.test(file.name)) {
    buffer = await file.arrayBuffer()
  } else if (SCAN_FILE.test(file.name)) {
    // Loaded lazily: the simplifier only downloads when a scan is opened.
    const { importScan } = await import('./scan/importScan')
    ;({ name, buffer, note } = await importScan(file))
  } else {
    throw new Error(`${file.name} isn't a model this app can open (.glb, .gltf, .stl, .obj, or a .zip with one inside).`)
  }
  // Parsed first, so nothing that fails to load is stored.
  const model = await parseLocalModel(name, buffer, 0)
  try {
    const record = await saveLocalModel(name, buffer)
    // The same file opened again keeps the turns it was given.
    model.root.rotation.x = turnAngle(record.turns ?? 0)
    return { ...model, ref: { kind: 'local', id: record.id }, note: note ?? undefined }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return { ...model, note: note ?? undefined, warning: `Loaded, but couldn't keep it in this browser: ${reason}` }
  }
}

/** Loads a local model kept in this browser. */
export async function openStoredModel(id: string): Promise<StageModel> {
  const { record, buffer } = await readLocalModel(id)
  const model = await parseLocalModel(record.name, buffer, record.turns ?? 0)
  return { ...model, ref: { kind: 'local', id } }
}

/** Forward about X, the way a Z-up file is stood up. */
const turnAngle = (turns: number) => (-turns * Math.PI) / 2

async function parseLocalModel(name: string, buffer: ArrayBuffer, turns: number): Promise<StageModel> {
  try {
    // A copy, because the same bytes are stored afterwards and a decoder
    // worker could otherwise take ownership of them.
    const gltf = await loader.parseAsync(buffer.slice(0), '')
    enableShadows(gltf.scene)
    // Turned in a wrapper, so the file's own transforms stay as they are.
    const root = new THREE.Group()
    root.rotation.x = turnAngle(turns)
    root.add(gltf.scene)
    return { source: 'local', name, root, animations: gltf.animations, ref: null }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Couldn't load ${name}: ${reason}. A .gltf with separate texture files won't load; export it as a single .glb.`,
      { cause: error },
    )
  }
}
