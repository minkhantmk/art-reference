import type { KeyLightDirection } from '../stage/keyLight'
import { NOTAN_THRESHOLD_DEFAULT, VALUE_MODES, type ValueMode } from '../stage/valueMode'
import { LensControl } from './LensControl'
import { LightBall } from './LightBall'

type Props = {
  focalLength: number
  onFocalLengthChange: (mm: number) => void
  clay: boolean
  onClayChange: (on: boolean) => void
  keyLight: KeyLightDirection
  onKeyLightChange: (light: KeyLightDirection) => void
  valueMode: ValueMode
  onValueModeChange: (mode: ValueMode) => void
  squint: boolean
  onSquintChange: (on: boolean) => void
  notanThreshold: number
  onNotanThresholdChange: (threshold: number) => void
  mirrored: boolean
  onMirroredChange: (on: boolean) => void
}

/** How the model is viewed: key light, lens, surface and study modes. */
export function ViewPanel(props: Props) {
  const { focalLength, onFocalLengthChange, clay, onClayChange, keyLight, onKeyLightChange } = props
  const { valueMode, onValueModeChange, notanThreshold, onNotanThresholdChange } = props
  const { squint, onSquintChange, mirrored, onMirroredChange } = props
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
      <div className="panel-row value-steps" role="group" aria-label="Value mode (V)">
        <span className="lens-label">Values</span>
        {VALUE_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={valueMode === mode}
            title={VALUE_MODE_TITLES[typeof mode === 'number' ? 'steps' : mode]}
            onClick={() => onValueModeChange(mode)}
          >
            {mode === 'off' ? 'Off' : mode === 'grey' ? 'Grey' : mode}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={squint}
          title="Blur the view like half-closed eyes, to see the big masses (Q)"
          onClick={() => onSquintChange(!squint)}
        >
          Squint
        </button>
      </div>
      {valueMode === 2 && (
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

const VALUE_MODE_TITLES = {
  off: 'Show the model in colour (V cycles value modes)',
  grey: 'Show only lightness, as smooth greyscale (V cycles value modes)',
  steps: 'Group the image into flat value steps (V cycles value modes)',
}
