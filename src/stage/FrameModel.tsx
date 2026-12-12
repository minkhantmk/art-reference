import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import type * as THREE from 'three'
import type { ViewState } from '../state/viewState'
import type { StageFit } from './fitToStage'

type Controls = { target: THREE.Vector3; update: () => void }

/**
 * Points the orbit at a newly shown model's middle, or, for the model that
 * was on stage before a reload, puts the camera back where it was.
 */
export function FrameModel({ fit, saved }: { fit: StageFit; saved: ViewState['camera'] }) {
  const get = useThree((state) => state.get)
  const controls = useThree((state) => state.controls) as unknown as Controls | null

  useLayoutEffect(() => {
    if (!controls) return
    if (saved) {
      get().camera.position.set(...saved.position)
      controls.target.set(...saved.target)
    } else {
      controls.target.set(0, fit.height / 2, 0)
    }
    controls.update()
  }, [get, controls, fit, saved])

  return null
}
