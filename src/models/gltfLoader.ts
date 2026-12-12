import type { LoadingManager } from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
// Bundled from three's own copy (not drei's CDN default), so the decoder
// matches the installed three version and works offline. Vite emits these as
// assets; they're fetched only the first time a Draco-compressed file loads.
import dracoWasmUrl from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url'
import dracoWrapperUrl from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url'

// One Draco loader for the whole session, so its decoder workers are reused.
const dracoLoader = new DRACOLoader().setDecoderPath({ js: dracoWrapperUrl, wasm: dracoWasmUrl })

/**
 * A glTF loader with Draco and meshopt support. Pass a manager to redirect
 * the file's external buffers and textures (see polyHaven.ts).
 */
export function createGltfLoader(manager?: LoadingManager) {
  return new GLTFLoader(manager).setDRACOLoader(dracoLoader).setMeshoptDecoder(MeshoptDecoder)
}
