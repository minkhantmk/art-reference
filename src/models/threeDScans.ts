// Three D Scans (https://threedscans.com): free scans of sculpture from
// museum collections. Its WordPress API allows cross-origin requests, so the
// catalogue can be listed here, but the download files don't, so the app
// can't fetch a scan itself: you download the zip and open it (see
// scan/importScan.ts). Needs an internet connection.
const API = 'https://threedscans.com/wp-json/wp/v2'

/** A scan in the Three D Scans catalogue. */
export type ThreeDScan = {
  id: number
  name: string
  /** The scan's page on threedscans.com. */
  pageUrl: string
  /** The zipped STL or OBJ; a few scans have more than one. */
  downloads: { label: string; url: string }[]
  /** A small turntable preview, if the scan has one. */
  thumbnailUrl: string | null
}

type ApiPost = { id: number; title: { rendered: string }; link: string }
type ApiFile = { post: number; source_url: string }
type ApiImage = { post: number; media_details?: { sizes?: { thumbnail?: { source_url: string } } } }

/** Every page of a WordPress list, fetched in parallel after the first. */
async function getAll<T>(query: string): Promise<T[]> {
  const page = async (n: number) => {
    let response: Response
    try {
      response = await fetch(`${API}/${query}&per_page=100&page=${n}`)
    } catch (error) {
      throw new Error("Couldn't reach Three D Scans. Check your internet connection.", { cause: error })
    }
    if (!response.ok) throw new Error(`Three D Scans answered ${response.status}.`)
    return { items: (await response.json()) as T[], pages: Number(response.headers.get('X-WP-TotalPages') ?? 1) }
  }
  const first = await page(1)
  const rest = await Promise.all(Array.from({ length: first.pages - 1 }, (_, i) => page(i + 2)))
  return [first, ...rest].flatMap((p) => p.items)
}

/** Titles arrive as HTML, e.g. "Venus &#038; Cupid". */
function htmlToText(html: string) {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent ?? html
}

// Fetched once per session; a failed fetch is forgotten so opening again retries.
let catalogue: Promise<ThreeDScan[]> | null = null

/** Every scan with a download, newest first. */
export function fetchThreeDScans(): Promise<ThreeDScan[]> {
  catalogue ??= Promise.all([
    getAll<ApiPost>('posts?_fields=id,title,link'),
    getAll<ApiFile>('media?mime_type=application/zip&_fields=post,source_url'),
    // Each scan has a turntable GIF; WordPress keeps a 150 px copy of it.
    getAll<ApiImage>('media?mime_type=image/gif&_fields=post,media_details'),
  ])
    .then(([posts, files, images]) => {
      const thumbnails = new Map<number, string>()
      for (const image of images) {
        const url = image.media_details?.sizes?.thumbnail?.source_url
        if (url && !thumbnails.has(image.post)) thumbnails.set(image.post, url)
      }
      return posts.flatMap((post): ThreeDScan[] => {
        const downloads = files
          .filter((file) => file.post === post.id)
          .map((file) => ({ label: fileLabel(file.source_url), url: file.source_url }))
        if (downloads.length === 0) return []
        return [
          {
            id: post.id,
            name: htmlToText(post.title.rendered),
            pageUrl: post.link,
            downloads,
            thumbnailUrl: thumbnails.get(post.id) ?? null,
          },
        ]
      })
    })
    .catch((error: unknown) => {
      catalogue = null
      throw error
    })
  return catalogue
}

/** "Siren-1.stl.zip" → "STL", for the download button. */
function fileLabel(url: string) {
  const match = /\.(stl|obj)\b/i.exec(url.split('/').pop() ?? '')
  return match ? match[1].toUpperCase() : 'zip'
}
