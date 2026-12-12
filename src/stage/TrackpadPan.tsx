import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import * as THREE from 'three'

type Controls = THREE.EventDispatcher & { target: THREE.Vector3; update: () => void }

/**
 * Guesses whether a wheel event came from a trackpad's two-finger scroll
 * rather than a mouse wheel. Browsers don't say, so this uses the usual tell:
 * Chrome and Safari give the old `wheelDeltaY` as exactly -3 × `deltaY` for a
 * trackpad and steps of 120 for a wheel; Firefox reports wheels in lines.
 * Any sideways scroll counts as a trackpad too.
 */
function isTrackpadScroll(event: WheelEvent): boolean {
  if (event.deltaX !== 0) return true
  const legacy = (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY
  if (legacy) return legacy === -3 * event.deltaY
  return event.deltaMode === WheelEvent.DOM_DELTA_PIXEL
}

const right = new THREE.Vector3()
const up = new THREE.Vector3()

/**
 * Two-finger scroll on a trackpad pans, like scrolling a page: the model moves
 * with your fingers (with natural scrolling). Pinch zooms, because the
 * browser sends it as a wheel event with Ctrl held, which the orbit controls
 * already dolly on. A mouse wheel still zooms. Runs in the capture phase, so
 * the orbit controls never see a scroll it pans.
 */
export function TrackpadPan({ onEnd }: { onEnd: () => void }) {
  const controls = useThree((state) => state.controls) as unknown as Controls | null
  const camera = useThree((state) => state.camera)
  const element = useThree((state) => state.events.connected ?? state.gl.domElement) as HTMLElement

  useEffect(() => {
    if (!controls) return
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || !(event.target instanceof Node) || !element.contains(event.target)) return
      if (!isTrackpadScroll(event)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!(camera instanceof THREE.PerspectiveCamera)) return

      // The same scale as the orbit controls' own drag pan: one pixel of
      // scroll moves the scene one pixel at the target's depth.
      const distance = camera.position.distanceTo(controls.target)
      const perPixel = (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / element.clientHeight
      right.setFromMatrixColumn(camera.matrix, 0).multiplyScalar(event.deltaX * perPixel)
      up.setFromMatrixColumn(camera.matrix, 1).multiplyScalar(-event.deltaY * perPixel)
      const offset = right.add(up)
      camera.position.add(offset)
      controls.target.add(offset)
      controls.update()
      onEnd()
    }
    window.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => window.removeEventListener('wheel', onWheel, { capture: true })
  }, [controls, camera, element, onEnd])

  return null
}
