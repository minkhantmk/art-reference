import * as THREE from 'three'

export type AnimationState = {
  clips: readonly { name: string; duration: number }[]
  clipIndex: number
  playing: boolean
  /** Seconds into the current clip. */
  time: number
}

/**
 * Plays or scrubs the poses and animations stored in a model file (Posing A).
 * One per model. A plain store rather than React state, so playback doesn't
 * re-render the app every frame; the controls subscribe to it.
 *
 * A model starts paused on the first frame of its first clip: it's a pose to
 * draw from, not a game character.
 */
export function createAnimationPlayer(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
  const mixer = new THREE.AnimationMixer(root)
  const listeners = new Set<() => void>()
  let action: THREE.AnimationAction | null = null
  let state: AnimationState = {
    clips: clips.map((clip) => ({ name: clip.name || 'Untitled', duration: clip.duration })),
    clipIndex: 0,
    playing: false,
    time: 0,
  }
  // Playback updates the controls at most this often, not every frame.
  const NOTIFY_EVERY = 1 / 15
  let sinceNotify = 0

  const set = (next: Partial<AnimationState>) => {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  const showClip = (index: number, time: number) => {
    action?.stop()
    action = mixer.clipAction(clips[index])
    action.play()
    action.time = time
    mixer.update(0) // apply the pose now, even while paused
    root.updateMatrixWorld(true)
  }

  // Posed straight away, so fitting the model to the stage measures this pose.
  if (clips.length > 0) showClip(0, 0)

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    selectClip(index: number, time = 0) {
      if (!clips[index]) return
      const clamped = THREE.MathUtils.clamp(time, 0, clips[index].duration)
      showClip(index, clamped)
      set({ clipIndex: index, time: clamped })
    },
    setPlaying(playing: boolean) {
      if (!action) return
      set({ playing })
    },
    seek(time: number) {
      if (!action) return
      action.time = THREE.MathUtils.clamp(time, 0, clips[state.clipIndex].duration)
      mixer.update(0)
      set({ time: action.time })
    },
    /** Called every frame from inside the canvas. */
    update(delta: number) {
      if (!action || !state.playing) return
      mixer.update(delta)
      sinceNotify += delta
      if (sinceNotify >= NOTIFY_EVERY) {
        sinceNotify = 0
        set({ time: action.time })
      }
    },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(root)
      listeners.clear()
    },
  }
}

export type AnimationPlayer = ReturnType<typeof createAnimationPlayer>
