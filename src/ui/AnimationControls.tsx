import { useSyncExternalStore } from 'react'
import type { AnimationPlayer } from '../models/animationPlayer'

/**
 * Pick, play or scrub the model's own poses and animations. Shown only when
 * the file has any (e.g. Mixamo or Magic Poser exports).
 */
export function AnimationControls({ player }: { player: AnimationPlayer }) {
  const state = useSyncExternalStore(player.subscribe, player.get)
  if (state.clips.length === 0) return null
  const clip = state.clips[state.clipIndex]

  return (
    <div className="panel-row animation-controls">
      {state.clips.length > 1 && (
        <select
          aria-label="Animation"
          value={state.clipIndex}
          onChange={(event) => player.selectClip(Number(event.target.value))}
        >
          {state.clips.map((c, index) => (
            <option key={index} value={index}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        aria-pressed={state.playing}
        title="Play or pause the animation (Space)"
        onClick={() => player.setPlaying(!state.playing)}
      >
        {state.playing ? 'Pause' : 'Play'}
      </button>
      <label className="slider-control">
        <input
          type="range"
          min={0}
          max={clip.duration}
          step="any"
          value={state.time}
          aria-label="Animation time"
          title="Scrub to a pose"
          onChange={(event) => {
            player.setPlaying(false)
            player.seek(Number(event.target.value))
          }}
        />
        <output className="lens-value">
          {state.time.toFixed(1)} / {clip.duration.toFixed(1)} s
        </output>
      </label>
    </div>
  )
}
