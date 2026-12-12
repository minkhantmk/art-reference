import type { KeyLightDirection } from '../stage/keyLight'
import { NOTAN_THRESHOLD_DEFAULT, VALUE_STEPS, type ValueSteps } from '../stage/valueSteps'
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
  notanThreshold: number
  onNotanThresholdChange: (threshold: number) => void
  mirrored: boolean
  onMirroredChange: (on: boolean) => void
}

/** How the model is viewed: key light, lens, surface and value steps. */
export function ViewPanel(props: Props) {
  const { focalLength, onFocalLengthChange, clay, onClayChange, keyLight, onKeyLightChange } = props
  const { valueSteps, onValueStepsChange, notanThreshold, onNotanThresholdChange } = props
  const { mirrored, onMirroredChange } = props
  return (
    <div className="panel view-panel">
      <LightBall light={keyLight} onChange={onKeyLightChange} mirrored={mirrored} />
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
        <button
          type="button"
          aria-pressed={mirrored}
          title="Flip the view left to right, to match a flipped canvas (M)"
          onClick={() => onMirroredChange(!mirrored)}
        >
          Mirror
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
      {valueSteps === 2 && (
        <label className="threshold-control">
          <span className="lens-label">Threshold</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={notanThreshold}
            title="Lightness where black turns white. Double-click resets to 50%."
            onChange={(event) => onNotanThresholdChange(Number(event.target.value))}
            onDoubleClick={() => onNotanThresholdChange(NOTAN_THRESHOLD_DEFAULT)}
          />
          <output className="lens-value">{notanThreshold}%</output>
        </label>
      )}
    </div>
  )
}
