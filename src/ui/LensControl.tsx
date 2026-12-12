import { FOCAL_LENGTH, FOCAL_LENGTH_PRESETS } from '../stage/focalLength'

// The slider moves along log(mm), so the wide-to-portrait range, where the
// look changes most, gets most of the slider's travel.
const toSlider = (mm: number) => Math.log(mm)
const fromSlider = (value: number) => Math.round(Math.exp(value))

type Props = {
  focalLength: number
  onChange: (mm: number) => void
  fisheye: boolean
  onFisheyeChange: (on: boolean) => void
}

export function LensControl({ focalLength, onChange, fisheye, onFisheyeChange }: Props) {
  return (
    <div className="lens-control">
      <label>
        <span className="lens-label">Focal length</span>
        <input
          type="range"
          min={toSlider(FOCAL_LENGTH.min)}
          max={toSlider(FOCAL_LENGTH.max)}
          step="any"
          value={toSlider(focalLength)}
          onChange={(event) => onChange(fromSlider(Number(event.target.value)))}
        />
        <output className="lens-value">{focalLength} mm</output>
      </label>
      <div className="panel-row">
        {FOCAL_LENGTH_PRESETS.map((mm) => (
          <button
            key={mm}
            type="button"
            aria-pressed={focalLength === mm}
            onClick={() => onChange(mm)}
          >
            {mm} mm
          </button>
        ))}
        <button
          type="button"
          aria-pressed={fisheye}
          title="Bend the view like a fisheye lens; stronger the wider the lens (F)"
          onClick={() => onFisheyeChange(!fisheye)}
        >
          Fisheye
        </button>
      </div>
    </div>
  )
}
