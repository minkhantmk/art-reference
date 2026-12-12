import { BODY_SLIDERS, DEFAULT_BODY, type BodyShape } from '../models/figure'

const LABELS: Record<(typeof BODY_SLIDERS)[number], string> = { sex: 'Sex', muscle: 'Muscle', weight: 'Weight' }
const TITLES: Record<(typeof BODY_SLIDERS)[number], string> = {
  sex: 'From female to male. Double-click resets.',
  muscle: 'From least to most muscle. Double-click resets.',
  weight: 'From lean to heavy. Double-click resets.',
}

function describe(key: (typeof BODY_SLIDERS)[number], percent: number) {
  if (key === 'sex') return percent === 0 ? 'Female' : percent === 100 ? 'Male' : `${percent}% male`
  return percent === 50 ? 'Average' : `${percent}%`
}

/** The built-in figure's body sliders. Shown only while the figure is on stage. */
export function FigureControls({ body, onChange }: { body: BodyShape; onChange: (body: BodyShape) => void }) {
  return (
    <div className="panel-row figure-controls">
      {BODY_SLIDERS.map((key) => {
        const percent = Math.round(body[key] * 100)
        return (
          <label key={key} className="slider-control">
            <span className="lens-label">{LABELS[key]}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={percent}
              title={TITLES[key]}
              onChange={(event) => onChange({ ...body, [key]: Number(event.target.value) / 100 })}
              onDoubleClick={() => onChange({ ...body, [key]: DEFAULT_BODY[key] })}
            />
            <output className="lens-value">{describe(key, percent)}</output>
          </label>
        )
      })}
    </div>
  )
}
