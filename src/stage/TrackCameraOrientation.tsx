import { useFrame } from '@react-three/fiber'
import { cameraOrientation } from './cameraOrientation'

/** Publishes the camera's orientation each frame it changes. */
export function TrackCameraOrientation() {
  useFrame(({ camera }) => cameraOrientation.set(camera.quaternion))
  return null
}
