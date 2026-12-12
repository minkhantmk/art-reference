import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'

/** Full-frame convention: 36 mm of film across the frame's longer side. */
const FILM_GAUGE_MM = 36

type Controls = { target: THREE.Vector3; update: () => void }

/**
 * Sets the camera's focal length. A change of lens also dollies the camera
 * along its line of sight, so the model keeps its size on screen and only the
 * perspective changes (a dolly zoom). Resizing the window only updates the lens.
 */
export function Lens({ focalLength }: { focalLength: number }) {
  const get = useThree((state) => state.get)
  const size = useThree((state) => state.size) // re-applies the lens on resize
  const applied = useRef<number | null>(null)

  useLayoutEffect(() => {
    const { camera, controls } = get()
    if (!(camera instanceof THREE.PerspectiveCamera)) return
    const oldHalfFov = THREE.MathUtils.degToRad(camera.fov / 2)

    // Set the aspect here too, so the lens doesn't depend on whether R3F's own
    // resize handling ran first.
    camera.aspect = size.width / size.height
    camera.filmGauge = FILM_GAUGE_MM
    camera.setFocalLength(focalLength)

    const lensChanged = applied.current !== null && applied.current !== focalLength
    applied.current = focalLength
    if (!lensChanged || !controls) return

    const orbit = controls as unknown as Controls
    const newHalfFov = THREE.MathUtils.degToRad(camera.fov / 2)
    const offset = camera.position.clone().sub(orbit.target)
    offset.multiplyScalar(Math.tan(oldHalfFov) / Math.tan(newHalfFov))
    camera.position.copy(orbit.target).add(offset)
    orbit.update()
  }, [get, size, focalLength])

  return null
}
