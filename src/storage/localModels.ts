/**
 * Local models kept in this browser's IndexedDB (see
 * docs/adr/0002-local-models-in-browser-storage.md). Metadata and file bytes
 * sit in separate stores, so listing models never reads the files. Every
 * model has a permanent ID, a content hash (the same file is stored once) and
 * an "updated at" time, so a cloud sync can be added later.
 */

const DB_NAME = 'art-reference'
const DB_VERSION = 1
const MODELS = 'models'
const FILES = 'modelFiles'

/** A stored local model's details, without its bytes. */
export type LocalModelRecord = {
  id: string
  name: string
  /** SHA-256 of the file, hex; empty where the browser can't hash. */
  hash: string
  size: number
  /** Milliseconds since 1970: when it was stored or last opened. */
  updatedAt: number
  /** Quarter turns about the X axis from "Rotate 90°", for files that arrive lying down. Missing means 0. */
  turns?: number
  version: 1
}

let db: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  db ??= new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error("This browser can't store models."))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const models = request.result.createObjectStore(MODELS, { keyPath: 'id' })
      models.createIndex('hash', 'hash')
      request.result.createObjectStore(FILES)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error("Couldn't open the model store."))
  }).catch((error: unknown) => {
    db = null // let a later call retry
    throw error
  })
  return db
}

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Model store request failed.'))
  })
}

function committed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = transaction.onerror = () =>
      reject(transaction.error ?? new Error('Model store write failed.'))
  })
}

async function sha256(buffer: ArrayBuffer): Promise<string> {
  // crypto.subtle only exists on https and localhost.
  if (!globalThis.crypto?.subtle) return ''
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function newId(): string {
  // randomUUID, like crypto.subtle, only exists on https and localhost.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Keeps a model file in the browser and returns its record. A file that's
 * already stored (same hash) isn't stored again; it keeps its ID and is
 * marked as just opened.
 */
export async function saveLocalModel(name: string, buffer: ArrayBuffer): Promise<LocalModelRecord> {
  const database = await openDb()
  const hash = await sha256(buffer)
  if (hash) {
    const existing = await done<LocalModelRecord | undefined>(
      database.transaction(MODELS).objectStore(MODELS).index('hash').get(hash),
    )
    if (existing) return touch({ ...existing, name })
  }
  // Ask the browser not to clear storage under pressure (Safari's 7-day rule
  // still applies unless the site is installed). Best effort.
  void navigator.storage?.persist?.()

  const record: LocalModelRecord = { id: newId(), name, hash, size: buffer.byteLength, updatedAt: Date.now(), version: 1 }
  const transaction = database.transaction([MODELS, FILES], 'readwrite')
  transaction.objectStore(MODELS).put(record)
  transaction.objectStore(FILES).put(buffer, record.id)
  await committed(transaction)
  return record
}

async function touch(record: LocalModelRecord): Promise<LocalModelRecord> {
  const updated = { ...record, updatedAt: Date.now() }
  const transaction = (await openDb()).transaction(MODELS, 'readwrite')
  transaction.objectStore(MODELS).put(updated)
  await committed(transaction)
  return updated
}

/** A stored model's record and bytes; marks it as just opened. */
export async function readLocalModel(id: string): Promise<{ record: LocalModelRecord; buffer: ArrayBuffer }> {
  const transaction = (await openDb()).transaction([MODELS, FILES])
  const [record, buffer] = await Promise.all([
    done<LocalModelRecord | undefined>(transaction.objectStore(MODELS).get(id)),
    done<ArrayBuffer | undefined>(transaction.objectStore(FILES).get(id)),
  ])
  if (!record || !buffer) throw new Error("That local model isn't stored in this browser any more.")
  return { record: await touch(record), buffer }
}

/** Turns a stored model another quarter turn about X; returns how many it has now (0–3). */
export async function turnLocalModel(id: string): Promise<number> {
  const database = await openDb()
  const record = await done<LocalModelRecord | undefined>(database.transaction(MODELS).objectStore(MODELS).get(id))
  if (!record) throw new Error("That local model isn't stored in this browser any more.")
  const turns = ((record.turns ?? 0) + 1) % 4
  const transaction = database.transaction(MODELS, 'readwrite')
  transaction.objectStore(MODELS).put({ ...record, turns })
  await committed(transaction)
  return turns
}

/** Every stored local model, most recently opened first. */
export async function listLocalModels(): Promise<LocalModelRecord[]> {
  const records = await done<LocalModelRecord[]>((await openDb()).transaction(MODELS).objectStore(MODELS).getAll())
  return records.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function deleteLocalModel(id: string): Promise<void> {
  const transaction = (await openDb()).transaction([MODELS, FILES], 'readwrite')
  transaction.objectStore(MODELS).delete(id)
  transaction.objectStore(FILES).delete(id)
  await committed(transaction)
}
