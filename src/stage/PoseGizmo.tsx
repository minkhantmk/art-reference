import { TransformControls } from '@react-three/drei'
import type { FigureRig } from '../models/figure'

type Props = {
  figure: FigureRig
  joint: string
  /** While dragging: the rings moved the joint. */
  onDrag?: () => void
  onDragStart: () => void
  onDragEnd: () => void
}

/**
 * Rotation rings on the picked joint, in the joint's own axes. drei pauses
 * the orbit controls while a ring is dragged. The body is put back on the
 * floor as it moves, so a bent leg lifts the hips instead of sinking the foot.
 */
export function PoseGizmo({ figure, joint, onDrag, onDragStart, onDragEnd }: Props) {
  const bone = figure.bone(joint)
  if (!bone) return null
  return (
    <TransformControls
      object={bone}
      mode="rotate"
      space="local"
      size={0.7}
      onMouseDown={onDragStart}
      onMouseUp={onDragEnd}
      onObjectChange={() => {
        figure.ground()
        onDrag?.()
      }}
    />
  )
}
