import { TransformControls } from '@react-three/drei'
import type { FigureRig } from '../models/figure'
import { turnableAxes } from '../models/jointLimits'

type Props = {
  figure: FigureRig
  joint: string
  /** With limits on, only the rings a joint can turn on show (a hinge shows one). */
  limits: boolean
  /** While dragging: the rings moved the joint. */
  onDrag?: () => void
  onDragStart: () => void
  onDragEnd: () => void
}

/**
 * Rotation rings on the picked joint, in the joint's own axes. drei pauses
 * the orbit controls while a ring is dragged. The joint stops at its limit,
 * and the body is put back on the floor as it moves, so a bent leg lifts the
 * hips instead of sinking the foot.
 */
export function PoseGizmo({ figure, joint, limits, onDrag, onDragStart, onDragEnd }: Props) {
  const bone = figure.bone(joint)
  if (!bone) return null
  const axes = limits ? turnableAxes(joint) : { x: true, y: true, z: true }
  return (
    <TransformControls
      object={bone}
      mode="rotate"
      space="local"
      size={0.7}
      showX={axes.x}
      showY={axes.y}
      showZ={axes.z}
      onMouseDown={onDragStart}
      onMouseUp={onDragEnd}
      onObjectChange={() => {
        // Clamped to the joint's limit, the shoulders follow, feet back on the floor.
        figure.jointMoved(joint)
        onDrag?.()
      }}
    />
  )
}
