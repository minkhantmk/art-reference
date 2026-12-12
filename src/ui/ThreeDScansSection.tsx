import { useEffect, useMemo, useRef, useState } from 'react'
import { OPENABLE_FILES } from '../models/loadLocalModel'
import { fetchThreeDScans, type ThreeDScan } from '../models/threeDScans'

type Props = {
  /** Opens a downloaded scan; the dialog closes. */
  onOpenFile: (file: File) => void
}

type Catalogue =
  | { state: 'closed' }
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; scans: ThreeDScan[] }

/**
 * Three D Scans, browsed in "Find models". Its site doesn't let other sites
 * fetch the files, so a scan is downloaded in the usual way and then opened
 * here; it's simplified and kept in this browser like any local model. The
 * catalogue loads only once the section is opened.
 */
export function ThreeDScansSection({ onOpenFile }: Props) {
  const [catalogue, setCatalogue] = useState<Catalogue>({ state: 'closed' })
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (catalogue.state !== 'loading') return
    let current = true
    fetchThreeDScans().then(
      (scans) => current && setCatalogue({ state: 'ready', scans }),
      (error: unknown) =>
        current && setCatalogue({ state: 'error', message: error instanceof Error ? error.message : String(error) }),
    )
    return () => {
      current = false
    }
  }, [catalogue.state, attempt])

  const shown = useMemo(() => {
    if (catalogue.state !== 'ready') return []
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return catalogue.scans.filter((scan) => words.every((word) => scan.name.toLowerCase().includes(word)))
  }, [catalogue, query])

  return (
    <details
      className="scan-section"
      onToggle={(event) => {
        if (event.currentTarget.open && catalogue.state === 'closed') setCatalogue({ state: 'loading' })
      }}
    >
      <summary>
        <h3>
          Three D Scans <span className="license-badge">Free to use</span>
        </h3>
      </summary>
      <p className="find-models-note">
        Sculpture scans from museum collections. Their site doesn't let the app download a scan for
        you: download the zip, then open it here (or drop it anywhere). It's simplified to at most
        500k triangles, stood upright, and kept in this browser. Shape only, no colour.
      </p>
      <div className="panel-row find-models-filters">
        <input
          type="search"
          placeholder="Search, e.g. venus, bust, lion"
          aria-label="Search Three D Scans"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="button" onClick={() => fileInput.current?.click()}>
          Open downloaded scan…
        </button>
        <input
          ref={fileInput}
          type="file"
          accept={OPENABLE_FILES}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onOpenFile(file)
            event.target.value = ''
          }}
        />
      </div>

      {catalogue.state === 'loading' && <p className="find-models-note">Loading catalogue…</p>}
      {catalogue.state === 'error' && (
        <div className="toolbar-error">
          {catalogue.message}{' '}
          <button
            type="button"
            onClick={() => {
              setCatalogue({ state: 'loading' })
              setAttempt((n) => n + 1)
            }}
          >
            Retry
          </button>
        </div>
      )}
      {catalogue.state === 'ready' && shown.length === 0 && <p className="find-models-note">No scans match.</p>}
      <ul className="model-grid scan-grid">
        {shown.map((scan) => (
          <li key={scan.id}>
            <a className="scan-card" href={scan.pageUrl} target="_blank" rel="noreferrer" title="Open its page on threedscans.com">
              {scan.thumbnailUrl ? (
                <img src={scan.thumbnailUrl} alt="" loading="lazy" width={96} height={96} />
              ) : (
                <span className="scan-no-thumbnail" />
              )}
              <span>{scan.name}</span>
            </a>
            <div className="scan-downloads">
              {scan.downloads.map((download) => (
                <a key={download.url} className="button-link" href={download.url} download>
                  Download {download.label}
                </a>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </details>
  )
}
