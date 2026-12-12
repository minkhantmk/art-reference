/**
 * Just enough of a zip reader to pull one file out of a scan download, using
 * the browser's own inflater (DecompressionStream), so no library is needed.
 * Sizes come from the central directory, because zips written by macOS put
 * them after the data instead of in each file's header.
 */

export type ZipEntry = { name: string; method: number; compressedSize: number; size: number; headerOffset: number }

const END_OF_DIRECTORY = 0x06054b50
const DIRECTORY_ENTRY = 0x02014b50
const LOCAL_HEADER = 0x04034b50

export function isZip(buffer: ArrayBuffer) {
  return buffer.byteLength >= 4 && new DataView(buffer).getUint32(0, true) === LOCAL_HEADER
}

/** The files in a zip, folders and macOS's `__MACOSX` copies left out. */
export function listZip(buffer: ArrayBuffer): ZipEntry[] {
  const view = new DataView(buffer)
  // The end record is in the last 22 bytes plus up to 64 KB of comment.
  let end = -1
  for (let at = buffer.byteLength - 22; at >= Math.max(0, buffer.byteLength - 22 - 0xffff); at--) {
    if (view.getUint32(at, true) === END_OF_DIRECTORY) {
      end = at
      break
    }
  }
  if (end < 0) throw new Error("This zip looks damaged (it has no file list). Try downloading it again.")

  const count = view.getUint16(end + 10, true)
  let at = view.getUint32(end + 16, true)
  if (at === 0xffffffff) throw new Error('This zip is over 4 GB, which is too big to open here.')
  const decoder = new TextDecoder()
  const entries: ZipEntry[] = []
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== DIRECTORY_ENTRY) throw new Error('This zip looks damaged. Try downloading it again.')
    const nameLength = view.getUint16(at + 28, true)
    const extraLength = view.getUint16(at + 30, true)
    const commentLength = view.getUint16(at + 32, true)
    const name = decoder.decode(new Uint8Array(buffer, at + 46, nameLength))
    const entry: ZipEntry = {
      name,
      method: view.getUint16(at + 10, true),
      compressedSize: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      headerOffset: view.getUint32(at + 42, true),
    }
    if (entry.size === 0xffffffff || entry.compressedSize === 0xffffffff) {
      throw new Error('This zip is over 4 GB, which is too big to open here.')
    }
    if (!name.endsWith('/') && !name.startsWith('__MACOSX/')) entries.push(entry)
    at += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

/** One file's bytes, inflated if it was compressed. */
export async function readZipEntry(buffer: ArrayBuffer, entry: ZipEntry): Promise<ArrayBuffer> {
  const view = new DataView(buffer)
  const header = entry.headerOffset
  if (view.getUint32(header, true) !== LOCAL_HEADER) throw new Error('This zip looks damaged. Try downloading it again.')
  const start = header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true)
  const data = new Uint8Array(buffer, start, entry.compressedSize)
  if (entry.method === 0) return data.slice().buffer
  if (entry.method !== 8) throw new Error(`${entry.name} is compressed in a way this app can't open (method ${entry.method}).`)
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Response(stream).arrayBuffer()
}
