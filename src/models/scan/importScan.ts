import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import type { ScanRequest, ScanResult } from './scanWorker'

/**
 * Turns a scan file (STL, OBJ, or a zip with one inside, as Three D Scans
 * hands them out) into a GLB: simplified, standing up, with smooth normals and
 * a plain grey material. From then on it's a local model like any other, so
 * what's stored in the browser is the small GLB, not the big download.
 */
export async function importScan(file: File): Promise<{ name: string; buffer: ArrayBuffer; note: string | null }> {
  const buffer = await file.arrayBuffer()
  const result = await runWorker({ name: file.name, buffer }, [buffer])
  if (!result.ok) throw new Error(`Couldn't open ${file.name}: ${result.message}`)

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(result.positions, 3))
  geometry.setIndex(new THREE.BufferAttribute(result.indices, 1))
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xb8b2aa, roughness: 0.8 }))
  mesh.name = result.name

  const glb = (await new GLTFExporter().parseAsync(mesh, { binary: true })) as ArrayBuffer
  geometry.dispose()
  mesh.material.dispose()

  const kept = result.indices.length / 3
  const note =
    kept < result.originalTriangles
      ? `Simplified from ${formatCount(result.originalTriangles)} to ${formatCount(kept)} triangles.`
      : null
  return { name: `${result.name}.glb`, buffer: glb, note }
}

function runWorker(request: ScanRequest, transfer: Transferable[]): Promise<ScanResult> {
  const worker = new Worker(new URL('./scanWorker.ts', import.meta.url), { type: 'module' })
  return new Promise<ScanResult>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<ScanResult>) => resolve(event.data)
    // Usually the browser running out of memory on a very large scan.
    worker.onerror = (event) => {
      event.preventDefault()
      reject(new Error(`Couldn't open ${request.name}: ${event.message || 'the browser ran out of memory'}.`))
    }
    worker.postMessage(request, transfer)
  }).finally(() => worker.terminate())
}

function formatCount(n: number) {
  return n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : `${Math.round(n / 1e3)}k`
}
