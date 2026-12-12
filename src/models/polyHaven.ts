import { LoadingManager } from 'three'
import { createGltfLoader } from './gltfLoader'
import { enableShadows, type StageModel } from './model'

// Poly Haven's public API (https://api.polyhaven.com). Everything on it is
// CC0, and both the API and its file host allow cross-origin requests, so the
// static site can load models straight from it. Needs an internet connection.
const API = 'https://api.polyhaven.com'

/** A model in Poly Haven's catalogue. */
export type PolyHavenModel = {
  id: string
  name: string
  categories: string[]
  tags: string[]
  polycount: number
  downloads: number
  thumbnailUrl: string
}

/** Texture size to download: 1k suits iPad and phone, 2k a laptop. 4k is left out. */
export const TEXTURE_RESOLUTIONS = ['1k', '2k'] as const
export type TextureResolution = (typeof TEXTURE_RESOLUTIONS)[number]

type ApiAsset = {
  name: string
  categories: string[]
  tags: string[]
  polycount?: number
  download_count?: number
  thumbnail_url: string
}

type ApiFile = { url: string }
type ApiFiles = {
  gltf?: Record<string, { gltf?: ApiFile & { include?: Record<string, ApiFile> } }>
}

/** Fetches from Poly Haven, turning network failures and error statuses into readable errors. */
async function fetchOk(url: string, signal?: AbortSignal): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error("Couldn't reach Poly Haven. Check your internet connection.", { cause: error })
  }
  if (!response.ok) throw new Error(`Poly Haven answered ${response.status} for ${url}.`)
  return response
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  return (await (await fetchOk(url, signal)).json()) as T
}

// Fetched once per session; a failed fetch is forgotten so opening again retries.
let catalogue: Promise<PolyHavenModel[]> | null = null

/** Every Poly Haven model, most downloaded first. */
export function fetchPolyHavenModels(): Promise<PolyHavenModel[]> {
  catalogue ??= getJson<Record<string, ApiAsset>>(`${API}/assets?type=models`)
    .then((assets) =>
      Object.entries(assets)
        .map(([id, asset]) => ({
          id,
          name: asset.name,
          categories: asset.categories,
          tags: asset.tags,
          polycount: asset.polycount ?? 0,
          downloads: asset.download_count ?? 0,
          // The listing's default is 256 px; the grid shows them at about 120.
          thumbnailUrl: asset.thumbnail_url.replace('width=256&height=256', 'width=192&height=192'),
        }))
        .sort((a, b) => b.downloads - a.downloads),
    )
    .catch((error: unknown) => {
      catalogue = null
      throw error
    })
  return catalogue
}

/**
 * Loads a Poly Haven model as glTF. Its .gltf names its buffer and textures by
 * relative path, but they sit in other folders on the file host, so a URL
 * modifier maps each path to the download URL the API gives for it.
 * Aborting the signal cancels every download, including buffers and textures.
 */
export async function loadPolyHavenModel(
  model: Pick<PolyHavenModel, 'id' | 'name'>,
  resolution: TextureResolution,
  signal?: AbortSignal,
): Promise<StageModel> {
  const files = await getJson<ApiFiles>(`${API}/files/${encodeURIComponent(model.id)}`, signal)
  const entry = files.gltf?.[resolution]?.gltf
  if (!entry) throw new Error(`${model.name} has no ${resolution} glTF download on Poly Haven.`)

  const include = entry.include ?? {}
  const manager = new LoadingManager()
  manager.setURLModifier((url) => (include[url] ?? include[decodeURIComponent(url)])?.url ?? url)
  // The glTF loader's file and image requests all listen to the manager's signal.
  signal?.addEventListener('abort', () => manager.abort(), { once: true })

  // Fetched outside the try below: its errors are already readable. A missing
  // file answers 404 with a JSON body, which would otherwise reach the glTF
  // parser and fail with a misleading "unsupported asset" message.
  const gltfJson = await (await fetchOk(entry.url, signal)).text()
  try {
    // An empty path leaves relative URIs as they are, so they match `include`'s keys.
    const gltf = await createGltfLoader(manager).parseAsync(gltfJson, '')
    enableShadows(gltf.scene)
    return {
      source: 'poly-haven',
      name: model.name,
      root: gltf.scene,
      animations: gltf.animations,
      ref: { kind: 'poly-haven', id: model.id, name: model.name, resolution },
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(`Couldn't load ${model.name} from Poly Haven: ${reason}`, { cause: error })
  }
}
