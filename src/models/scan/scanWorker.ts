/**
 * Turns a scan file (STL or OBJ, or a zip holding one) into one indexed
 * mesh small enough to draw from on an iPad. It runs in a worker so a
 * multi-million-triangle file doesn't freeze the page.
 */
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { parseObj, parseStl, type RawMesh } from './parseMesh'
import { isZip, listZip, readZipEntry } from './zip'

/** Scans with more triangles than this are simplified down to it. */
const MAX_TRIANGLES = 500_000

export type ScanRequest = { name: string; buffer: ArrayBuffer }
export type ScanResult =
  | { ok: true; name: string; positions: Float32Array; indices: Uint32Array; originalTriangles: number }
  | { ok: false; message: string }

const SCAN_MESH = /\.(stl|obj)$/i

const scope = self as unknown as {
  onmessage: (event: MessageEvent<ScanRequest>) => void
  postMessage: (message: ScanResult, transfer: Transferable[]) => void
}

scope.onmessage = async ({ data }) => {
  try {
    const result = await prepareScan(data)
    scope.postMessage(result, [result.positions.buffer, result.indices.buffer])
  } catch (error) {
    scope.postMessage({ ok: false, message: error instanceof Error ? error.message : String(error) }, [])
  }
}

async function prepareScan({ name, buffer }: ScanRequest): Promise<ScanResult & { ok: true }> {
  let fileName = name
  let bytes = buffer
  if (isZip(buffer)) {
    const entries = listZip(buffer).filter((entry) => SCAN_MESH.test(entry.name))
    if (entries.length === 0) throw new Error(`${name} has no .stl or .obj file inside.`)
    // If there are several (e.g. high and low detail), take the biggest.
    const entry = entries.reduce((a, b) => (b.size > a.size ? b : a))
    fileName = entry.name.split('/').pop() ?? entry.name
    bytes = await readZipEntry(buffer, entry)
  }
  const raw: RawMesh = /\.obj$/i.test(fileName) ? parseObj(bytes) : parseStl(bytes)

  await MeshoptSimplifier.ready
  // STL repeats every corner per triangle; join corners at the same spot so
  // the surface is connected (needed for smooth shading and simplifying).
  let indices = raw.indices ?? MeshoptSimplifier.generatePositionRemap(raw.positions, 3)
  const originalTriangles = indices.length / 3

  if (originalTriangles > MAX_TRIANGLES) {
    // No error limit (1 = the scan's whole size), so the triangle target
    // always decides; the simplifier still removes the least visible detail
    // first. (Not 'Prune': with no error limit it removes every part.)
    ;[indices] = MeshoptSimplifier.simplify(indices, raw.positions, 3, MAX_TRIANGLES * 3, 1)
  }

  // Keep only the vertices still in use, renumbered from 0.
  const [remap, used] = MeshoptSimplifier.compactMesh(indices)
  const positions = new Float32Array(used * 3)
  for (let old = 0; old < remap.length; old++) {
    const next = remap[old]
    if (next === 0xffffffff) continue
    positions[next * 3] = raw.positions[old * 3]
    positions[next * 3 + 1] = raw.positions[old * 3 + 1]
    positions[next * 3 + 2] = raw.positions[old * 3 + 2]
  }

  standUpright(positions)
  return { ok: true, name: fileName.replace(SCAN_MESH, ''), positions, indices, originalTriangles }
}

/**
 * Scanning tools usually write Z-up, three.js is Y-up. A sculpture is
 * nearly always taller than it is deep, so if it's taller along Z than Y,
 * it's turned to stand on Y. "Rotate 90°" fixes the cases this gets wrong.
 */
function standUpright(positions: Float32Array) {
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (let i = 0; i < positions.length; i += 3) {
    const y = positions[i + 1]
    const z = positions[i + 2]
    if (y < minY) minY = y
    if (y > maxY) maxY = y
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  if (maxZ - minZ <= maxY - minY) return
  // A quarter turn about X: Z up becomes Y up, Y forward becomes -Z.
  for (let i = 0; i < positions.length; i += 3) {
    const y = positions[i + 1]
    positions[i + 1] = positions[i + 2]
    positions[i + 2] = -y
  }
}
