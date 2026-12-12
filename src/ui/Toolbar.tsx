import { useRef, type ReactNode } from 'react'
import { BASIC_SHAPES, type BasicShape } from '../models/basicShapes'
import type { StageModel } from '../models/model'

type Props = {
  model: StageModel
  status: { loading: boolean; error: string | null }
  onPickShape: (shape: BasicShape) => void
  onOpenFile: (file: File) => void
  onFindModels: () => void
  /** Model-specific controls under the status line, e.g. its animations. */
  children?: ReactNode
}

export function Toolbar({ model, status, onPickShape, onOpenFile, onFindModels, children }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)

  return (
    <div className="panel toolbar">
      <div className="panel-row">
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
        <button type="button" onClick={onFindModels}>
          Find models…
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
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
            ? model.name
            : model.source === 'poly-haven'
              ? `${model.name} (Poly Haven, CC0)`
              : 'Drop a .glb file anywhere to load it'}
      </div>
      {children}
      {status.error && <div className="toolbar-error">{status.error}</div>}
    </div>
  )
}
