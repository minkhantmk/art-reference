import { FIGURE_POSES } from '../models/figurePoses'
import { isReachable, type FigureRig } from '../models/figure'
import { handCurl, jointLabel, REST_POSE, withHandCurl, type Pose } from '../models/figurePose'

type Props = {
  figure: FigureRig
  pose: Pose
  onPoseChange: (pose: Pose) => void
  /** The joint whose rings are showing, if any. */
  joint: string | null
  onJointChange: (joint: string | null) => void
  /** Joint limits on; off lets every joint turn any way. */
  limits: boolean
  onLimitsChange: (on: boolean) => void
  /** Hands and feet: drag to a point (true) or turn with rings. */
  move: boolean
  onMoveChange: (move: boolean) => void
}

/** Preset poses and the picked joint's controls. Shown only while the figure is on stage. */
export function PoseControls({ figure, pose, onPoseChange, joint, onJointChange, limits, onLimitsChange, move, onMoveChange }: Props) {
  const side = joint ? (/_([lr])$/.exec(joint)?.[1] as 'l' | 'r' | undefined) : undefined
  const isHand = joint?.startsWith('hand_') && side
  const preset = FIGURE_POSES.findIndex((p) => samePose(p.pose, pose))

  return (
    <div className="panel-row pose-controls">
      <select
        aria-label="Preset pose"
        value={preset}
        onChange={(event) => {
          const index = Number(event.target.value)
          if (index >= 0) onPoseChange(FIGURE_POSES[index].pose)
        }}
      >
        <option value={-1} disabled>
          {preset < 0 ? 'Custom pose' : 'Poses'}
        </option>
        {FIGURE_POSES.map((p, index) => (
          <option key={p.name} value={index}>
            {p.name}
          </option>
        ))}
      </select>
      <button type="button" title="Back to the rest pose" onClick={() => onPoseChange(REST_POSE)}>
        Reset pose
      </button>
      <button
        type="button"
        className="small-button"
        aria-pressed={!limits}
        title="Let every joint turn any way, past its natural range"
        onClick={() => onLimitsChange(!limits)}
      >
        Any angle
      </button>
      {joint ? (
        <>
          <span className="pose-joint">{jointLabel(joint)}</span>
          {isReachable(joint) && (
            <div className="panel-row" role="group" aria-label="Drag or turn">
              <button
                type="button"
                className="small-button"
                aria-pressed={move}
                title="Drag the hand or foot to a point; the arm or leg bends to follow"
                onClick={() => onMoveChange(true)}
              >
                Move
              </button>
              <button
                type="button"
                className="small-button"
                aria-pressed={!move}
                title="Turn the hand or foot with rings"
                onClick={() => onMoveChange(false)}
              >
                Rotate
              </button>
            </div>
          )}
          <button
            type="button"
            className="small-button"
            title="Straighten this joint"
            onClick={() => {
              const next = { ...pose }
              delete next[joint]
              onPoseChange(next)
            }}
          >
            Reset joint
          </button>
          {side && (
            <button
              type="button"
              className="small-button"
              title={`Copy this side's pose onto the ${side === 'l' ? 'right' : 'left'}`}
              onClick={() => onPoseChange(figure.mirrorPose(pose, side))}
            >
              Mirror to {side === 'l' ? 'right' : 'left'}
            </button>
          )}
          {isHand && (
            <label className="slider-control">
              <span className="lens-label">Curl</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(handCurl(pose, side) * 100)}
                title="Open hand to fist. Double-click opens it."
                onChange={(event) => onPoseChange(withHandCurl(pose, side, Number(event.target.value) / 100))}
                onDoubleClick={() => onPoseChange(withHandCurl(pose, side, 0))}
              />
            </label>
          )}
          <button type="button" className="small-button" title="Hide the rings (Esc)" onClick={() => onJointChange(null)}>
            Done
          </button>
        </>
      ) : (
        <span className="pose-hint">Click a body part to bend it, or a hand or foot to drag it</span>
      )}
    </div>
  )
}

function samePose(a: Pose, b: Pose) {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => b[k] && a[k].every((v, i) => v === b[k][i]))
}
