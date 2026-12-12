import { useFrame } from '@react-three/fiber'
import type { AnimationPlayer } from '../models/animationPlayer'

/** Advances the model's animation each frame while it's playing. */
export function RunAnimation({ player }: { player: AnimationPlayer }) {
  useFrame((_, delta) => player.update(delta))
  return null
}
