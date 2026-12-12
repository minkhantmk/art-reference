import { LensControl } from './LensControl'

type Props = {
  focalLength: number
  onFocalLengthChange: (mm: number) => void
  clay: boolean
  onClayChange: (on: boolean) => void
}

/** How the model is viewed: lens and surface. Value steps will join it. */
export function ViewPanel({ focalLength, onFocalLengthChange, clay, onClayChange }: Props) {
  return (
    <div className="panel view-panel">
      <LensControl focalLength={focalLength} onChange={onFocalLengthChange} />
      <div className="panel-row">
        <button
          type="button"
          aria-pressed={clay}
          title="Swap the model's textures for plain grey clay (C)"
          onClick={() => onClayChange(!clay)}
        >
          Clay
        </button>
      </div>
    </div>
  )
}
