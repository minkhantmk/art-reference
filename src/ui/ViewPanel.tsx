import type { KeyLightDirection } from '../stage/keyLight'
import { LensControl } from './LensControl'
import { LightBall } from './LightBall'

type Props = {
  focalLength: number
  onFocalLengthChange: (mm: number) => void
  clay: boolean
  onClayChange: (on: boolean) => void
  keyLight: KeyLightDirection
  onKeyLightChange: (light: KeyLightDirection) => void
}

/** How the model is viewed: key light, lens and surface. Value steps will join it. */
export function ViewPanel(props: Props) {
  const { focalLength, onFocalLengthChange, clay, onClayChange, keyLight, onKeyLightChange } = props
  return (
    <div className="panel view-panel">
      <LightBall light={keyLight} onChange={onKeyLightChange} />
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
