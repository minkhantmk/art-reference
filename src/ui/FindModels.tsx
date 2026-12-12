import { useEffect, useMemo, useRef, useState } from 'react'
import { MODEL_SOURCES } from '../models/modelSources'
import {
  fetchPolyHavenModels,
  TEXTURE_RESOLUTIONS,
  type PolyHavenModel,
  type TextureResolution,
} from '../models/polyHaven'
import { ThreeDScansSection } from './ThreeDScansSection'

type Props = {
  onClose: () => void
  onPickPolyHaven: (model: PolyHavenModel, resolution: TextureResolution) => void
  /** Opens a downloaded scan (Three D Scans). */
  onOpenFile: (file: File) => void
}

type Catalogue =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; models: PolyHavenModel[] }

const NO_MODELS: PolyHavenModel[] = []

// Collections ("collection: the_shed") are themed sets, not kinds of object.
const isKind = (category: string) => !category.startsWith('collection:')

/** The "Find models" dialog: Poly Haven and Three D Scans browsed in place, plus links to other sources. */
export function FindModels({ onClose, onPickPolyHaven, onOpenFile }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [catalogue, setCatalogue] = useState<Catalogue>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  // Smaller textures on touch devices, which are usually the iPad or phone.
  const [resolution, setResolution] = useState<TextureResolution>(() =>
    matchMedia('(pointer: coarse)').matches ? '1k' : '2k',
  )

  useEffect(() => {
    // StrictMode runs this twice in dev; older Safari throws on a second showModal.
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  useEffect(() => {
    let current = true
    fetchPolyHavenModels().then(
      (models) => current && setCatalogue({ state: 'ready', models }),
      (error: unknown) =>
        current &&
        setCatalogue({
          state: 'error',
          message: error instanceof Error ? error.message : String(error),
        }),
    )
    return () => {
      current = false
    }
  }, [attempt])

  const models = catalogue.state === 'ready' ? catalogue.models : NO_MODELS

  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const model of models) {
      for (const c of model.categories.filter(isKind)) counts.set(c, (counts.get(c) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [models])

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return models.filter((model) => {
      if (category !== 'all' && !model.categories.includes(category)) return false
      const text = [model.name, ...model.tags, ...model.categories].join(' ').toLowerCase()
      return words.every((word) => text.includes(word))
    })
  }, [models, query, category])

  return (
    <dialog
      ref={dialog}
      className="find-models"
      aria-labelledby="find-models-title"
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
    >
      <div className="find-models-body">
        <header className="find-models-header">
          <h2 id="find-models-title">Find models</h2>
          <button type="button" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </header>

        <section>
          <h3>
            Poly Haven <span className="license-badge">CC0</span>
          </h3>
          <p className="find-models-note">Tap a model to load it. Needs an internet connection.</p>
          <div className="panel-row find-models-filters">
            <input
              type="search"
              placeholder="Search, e.g. apple, vase, skull"
              aria-label="Search Poly Haven models"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <select
              aria-label="Category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">All categories</option>
              {categories.map(([name, count]) => (
                <option key={name} value={name}>
                  {name} ({count})
                </option>
              ))}
            </select>
            <select
              aria-label="Texture size"
              value={resolution}
              onChange={(event) => setResolution(event.target.value as TextureResolution)}
            >
              {TEXTURE_RESOLUTIONS.map((r) => (
                <option key={r} value={r}>
                  {r} textures
                </option>
              ))}
            </select>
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
          {catalogue.state === 'ready' && shown.length === 0 && (
            <p className="find-models-note">No models match.</p>
          )}
          <ul className="model-grid">
            {shown.map((model) => (
              <li key={model.id}>
                <button
                  type="button"
                  title={`${model.name}, ${model.polycount.toLocaleString()} triangles`}
                  onClick={() => {
                    onPickPolyHaven(model, resolution)
                    dialog.current?.close()
                  }}
                >
                  <img src={model.thumbnailUrl} alt="" loading="lazy" width={96} height={96} />
                  <span>{model.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <ThreeDScansSection
            onOpenFile={(file) => {
              onOpenFile(file)
              dialog.current?.close()
            }}
          />
        </section>

        <section>
          <h3>More sources</h3>
          <p className="find-models-note">
            These open in a new tab. Download a model there, then load it here with "Open model…".
            .glb, .stl and .obj open directly (a zip with one inside is fine); convert other formats
            to .glb first (in Blender: File → Export → glTF 2.0, format glTF Binary).
          </p>
          <ul className="source-list">
            {MODEL_SOURCES.map((source) => (
              <li key={source.name}>
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.name}
                </a>{' '}
                <span className="license-badge">{source.license}</span>
                <div>{source.goodFor}</div>
                <div className="find-models-note">{source.format}</div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </dialog>
  )
}
