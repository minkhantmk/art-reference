import type { KeyLightDirection } from '../stage/keyLight'
import { VALUE_STEPS, type ValueSteps } from '../stage/valueSteps'
import { LensControl } from './LensControl'
import { LightBall } from './LightBall'

type Props = {
  focalLength: number
  onFocalLengthChange: (mm: number) => void
  clay: boolean
  onClayChange: (on: boolean) => void
  keyLight: KeyLightDirection
  onKeyLightChange: (light: KeyLightDirection) => void
  valueSteps: ValueSteps
  onValueStepsChange: (steps: ValueSteps) => void
}

/** How the model is viewed: key light, lens, surface and value steps. */
export function ViewPanel(props: Props) {
  const { focalLength, onFocalLengthChange, clay, onClayChange, keyLight, onKeyLightChange } = props
  const { valueSteps, onValueStepsChange } = props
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
      <div className="panel-row value-steps" role="group" aria-label="Value steps (V)">
        <span className="lens-label">Values</span>
        {VALUE_STEPS.map((steps) => (
          <button
            key={steps}
            type="button"
            aria-pressed={valueSteps === steps}
            title="Group the image into flat value steps (V cycles)"
            onClick={() => onValueStepsChange(steps)}
          >
            {steps === 0 ? 'Off' : steps}
          </button>
        ))}
      </div>
    </div>
  )
}
