import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
// Bundled from three's own copy (not drei's CDN default), so the decoder
// matches the installed three version and works offline. Vite emits these as
// assets; they're fetched only the first time a Draco-compressed file loads.
import dracoWasmUrl from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url'
import dracoWrapperUrl from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url'
import { enableShadows, type StageModel } from './model'

// One loader for the whole session, so its decoder workers are reused.
const loader = new GLTFLoader()
  .setDRACOLoader(new DRACOLoader().setDecoderPath({ js: dracoWrapperUrl, wasm: dracoWasmUrl }))
  .setMeshoptDecoder(MeshoptDecoder)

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
    return { source: 'local', name: file.name, root: gltf.scene }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Couldn't load ${file.name}: ${reason}. A .gltf with separate texture files won't load; export it as a single .glb.`,
      { cause: error },
    )
  }
}
