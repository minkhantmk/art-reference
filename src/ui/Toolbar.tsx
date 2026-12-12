import { useRef, type ReactNode } from 'react'
import { BASIC_SHAPES, type BasicShape } from '../models/basicShapes'
import { OPENABLE_FILES } from '../models/loadLocalModel'
import type { StageModel } from '../models/model'
import type { LocalModelRecord } from '../storage/localModels'

type Props = {
  model: StageModel
  status: { loading: boolean; error: string | null }
  onPickShape: (shape: BasicShape) => void
  onPickFigure: () => void
  onOpenFile: (file: File) => void
  /** Local models kept in this browser, most recently opened first. */
  recent: LocalModelRecord[]
  onOpenRecent: (id: string) => void
  onDeleteRecent: (id: string) => void
  onFindModels: () => void
  /** Turns the local model on stage a quarter turn, for files that arrive lying down. */
  onTurnModel: () => void
  /** Model-specific controls under the status line, e.g. its animations. */
  children?: ReactNode
}

export function Toolbar(props: Props) {
  const { model, status, onPickShape, onPickFigure, onOpenFile, onFindModels, onTurnModel, children } = props
  const { recent, onOpenRecent, onDeleteRecent } = props
  const fileInput = useRef<HTMLInputElement>(null)

  return (
    <div className="panel toolbar">
      <div className="panel-row">
        <button
          type="button"
          aria-pressed={model.ref?.kind === 'built-in' && model.ref.name === 'figure'}
          title="A human figure with body sliders (MakeHuman, CC0)"
          onClick={onPickFigure}
        >
          Figure
        </button>
        {BASIC_SHAPES.map((shape) => (
          <button
            key={shape}
            className="shape-button"
            type="button"
            aria-pressed={model.source === 'built-in' && model.name === shape}
            onClick={() => onPickShape(shape)}
          >
            {shape}
          </button>
        ))}
        {/* The picker is for iPad and phone, where you can't drag files in. */}
        <button type="button" onClick={() => fileInput.current?.click()}>
          Open model…
        </button>
        {recent.length > 0 && (
          <RecentModels models={recent} onOpen={onOpenRecent} onDelete={onDeleteRecent} />
        )}
        <button type="button" onClick={onFindModels}>
          Find models…
        </button>
        <input
          ref={fileInput}
          type="file"
          accept={OPENABLE_FILES}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onOpenFile(file)
            event.target.value = '' // so picking the same file again still fires
          }}
        />
      </div>
      <div className="toolbar-status">
        {status.loading
          ? 'Loading…'
          : model.source === 'local'
            ? [model.name, model.note].filter(Boolean).join(' · ')
            : model.source === 'poly-haven'
              ? `${model.name} (Poly Haven, CC0)`
            : model.figure
              ? 'Figure (MakeHuman, CC0)'
              : 'Drop a .glb, .stl, .obj or a zipped scan anywhere to load it'}
        {!status.loading && model.ref?.kind === 'local' && (
          <button
            type="button"
            className="small-button"
            title="Turn the model a quarter turn forward, for files that arrive lying down"
            onClick={onTurnModel}
          >
            Rotate 90°
          </button>
        )}
      </div>
      {children}
      {status.error && <div className="toolbar-error">{status.error}</div>}
    </div>
  )
}

type RecentProps = {
  models: LocalModelRecord[]
  onOpen: (id: string) => void
  onDelete: (id: string) => void
}

/** Reopen or delete a local model kept in this browser. */
function RecentModels({ models, onOpen, onDelete }: RecentProps) {
  const menu = useRef<HTMLDetailsElement>(null)
  const close = () => menu.current?.removeAttribute('open')
  return (
    <details ref={menu} className="recent-models">
      <summary>Recent</summary>
      <ul>
        {models.map((record) => (
          <li key={record.id}>
            <button
              type="button"
              className="recent-open"
              title={`Opened ${new Date(record.updatedAt).toLocaleString()}`}
              onClick={() => {
                close()
                onOpen(record.id)
              }}
            >
              {record.name}
              <span className="recent-size">{formatSize(record.size)}</span>
            </button>
            <button
              type="button"
              className="small-button"
              aria-label={`Delete ${record.name} from this browser`}
              title="Delete from this browser"
              onClick={() => {
                if (window.confirm(`Delete ${record.name} from this browser?`)) onDelete(record.id)
              }}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}

function formatSize(bytes: number) {
  return bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`
}
