/**
 * Shape-only parsers for scan files (STL and OBJ). They keep positions and
 * triangles only: scans are drawn in clay, so colours, UVs and normals are
 * dropped (normals are recomputed after simplifying). Written for size rather
 * than completeness: a 160 MB OBJ is read straight from its bytes, without
 * turning it into one huge string first.
 */

/** Triangles as positions plus, if the file shares vertices, indices into them. */
export type RawMesh = { positions: Float32Array; indices: Uint32Array | null }

/** A typed array that grows as values are pushed. */
class Grower<T extends Float32Array | Uint32Array> {
  length = 0
  data: T
  constructor(data: T) {
    this.data = data
  }
  push(value: number) {
    if (this.length === this.data.length) {
      const bigger = new (this.data.constructor as new (n: number) => T)(this.data.length * 2)
      bigger.set(this.data)
      this.data = bigger
    }
    this.data[this.length++] = value
  }
  done(): T {
    return this.data.slice(0, this.length) as T
  }
}

export function parseStl(buffer: ArrayBuffer): RawMesh {
  const view = new DataView(buffer)
  const count = buffer.byteLength >= 84 ? view.getUint32(80, true) : -1
  // Binary STL is exactly 84 bytes plus 50 per triangle; some binary files
  // still start with "solid", so the size decides, not the header.
  if (count >= 0 && buffer.byteLength === 84 + count * 50) {
    const positions = new Float32Array(count * 9)
    for (let i = 0; i < count; i++) {
      const at = 84 + i * 50 + 12 // skip the face normal
      for (let j = 0; j < 9; j++) positions[i * 9 + j] = view.getFloat32(at + j * 4, true)
    }
    return { positions, indices: null }
  }
  const text = new TextDecoder().decode(buffer)
  const values: number[] = []
  for (const match of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) {
    values.push(Number(match[1]), Number(match[2]), Number(match[3]))
  }
  if (values.length === 0 || values.length % 9 !== 0) throw new Error("This STL file has no triangles that can be read.")
  return { positions: new Float32Array(values), indices: null }
}

const NEWLINE = 10
const SPACE = 32
const TAB = 9
const RETURN = 13

export function parseObj(buffer: ArrayBuffer): RawMesh {
  const bytes = new Uint8Array(buffer)
  const end = bytes.length
  const positions = new Grower(new Float32Array(1 << 20))
  const indices = new Grower(new Uint32Array(1 << 20))
  const face: number[] = []
  let at = 0

  const isGap = (byte: number) => byte === SPACE || byte === TAB || byte === RETURN
  const skipGaps = () => {
    while (at < end && isGap(bytes[at])) at++
  }
  const skipLine = () => {
    while (at < end && bytes[at] !== NEWLINE) at++
    at++
  }

  /** A decimal number like -12.5e-3, read from the bytes. */
  const readNumber = () => {
    skipGaps()
    let sign = 1
    if (bytes[at] === 45 /* - */) {
      sign = -1
      at++
    } else if (bytes[at] === 43 /* + */) at++
    let value = 0
    let digits = 0
    while (at < end && bytes[at] >= 48 && bytes[at] <= 57) {
      value = value * 10 + bytes[at++] - 48
      digits++
    }
    if (bytes[at] === 46 /* . */) {
      at++
      let scale = 0.1
      while (at < end && bytes[at] >= 48 && bytes[at] <= 57) {
        value += (bytes[at++] - 48) * scale
        scale *= 0.1
        digits++
      }
    }
    if (digits === 0) return NaN
    if (bytes[at] === 101 || bytes[at] === 69 /* e E */) {
      at++
      const exponent = readNumber()
      value *= 10 ** exponent
    }
    return sign * value
  }

  while (at < end) {
    skipGaps()
    const first = bytes[at]
    const second = bytes[at + 1]
    if (first === 118 /* v */ && (second === SPACE || second === TAB)) {
      at++
      for (let axis = 0; axis < 3; axis++) {
        const value = readNumber()
        if (Number.isNaN(value)) throw new Error('This OBJ file has a vertex that can\'t be read.')
        positions.push(value)
      }
    } else if (first === 102 /* f */ && (second === SPACE || second === TAB)) {
      at++
      face.length = 0
      const vertexCount = positions.length / 3
      for (;;) {
        skipGaps()
        if (at >= end || bytes[at] === NEWLINE) break
        const index = readNumber()
        if (Number.isNaN(index)) break
        // 1-based, or negative to count back from the latest vertex.
        face.push(index < 0 ? vertexCount + index : index - 1)
        // Skip "/uv/normal" after the position index.
        while (at < end && !isGap(bytes[at]) && bytes[at] !== NEWLINE) at++
      }
      for (let i = 1; i + 1 < face.length; i++) {
        indices.push(face[0])
        indices.push(face[i])
        indices.push(face[i + 1])
      }
    }
    skipLine()
  }

  const result = { positions: positions.done(), indices: indices.done() }
  const vertexCount = result.positions.length / 3
  if (result.indices.length === 0) throw new Error('This OBJ file has no faces.')
  if (result.indices.some((index) => index >= vertexCount)) throw new Error('This OBJ file has a face that points at a missing vertex.')
  return result
}
