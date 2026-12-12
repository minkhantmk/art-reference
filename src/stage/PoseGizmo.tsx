import { TransformControls } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { isReachable, type FigureRig } from '../models/figure'
import { turnableAxes } from '../models/jointLimits'

type Props = {
  figure: FigureRig
  joint: string
  /** With limits on, only the rings a joint can turn on show (a hinge shows one). */
  limits: boolean
  /** For a hand or foot: drag it to a point (the arm or leg follows) instead of turning it. */
  move: boolean
  /** While dragging: the rings moved the joint. */
  onDrag?: () => void
  onDragStart: () => void
  onDragEnd: () => void
}

/**
 * Rotation rings on the picked joint, in the joint's own axes, or for a hand
 * or foot in Move, arrows that drag it and bend the arm or leg to follow.
 * drei pauses the orbit controls while either is dragged. Joints stop at
 * their limits, and the body is put back on the floor as it moves, so a bent
 * leg lifts the hips instead of sinking the foot.
 */
export function PoseGizmo({ figure, joint, limits, move, onDrag, onDragStart, onDragEnd }: Props) {
  const bone = figure.bone(joint)
  // What the arrows drag: a point in the world that the hand or foot reaches for.
  const target = useMemo(() => new THREE.Object3D(), [])
  const dragging = useRef(false)
  const moving = move && isReachable(joint)
  // Between drags the arrows sit on the joint, wherever posing or grounding put it.
  useFrame(() => {
    if (moving && bone && !dragging.current) bone.getWorldPosition(target.position)
  })
  if (!bone) return null

  if (moving) {
    return (
      <>
        <primitive object={target} />
        <TransformControls
          object={target}
          mode="translate"
          space="world"
          size={0.7}
          onMouseDown={() => {
            dragging.current = true
            onDragStart()
          }}
          onMouseUp={() => {
            dragging.current = false
            onDragEnd()
          }}
          onObjectChange={() => {
            if (!dragging.current) return
            figure.reachTo(joint, target.position)
            onDrag?.()
          }}
        />
      </>
    )
  }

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
