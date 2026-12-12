import { OrbitControls } from '@react-three/drei'
import { Canvas, events as pointerEvents, type RootState } from '@react-three/fiber'
import * as THREE from 'three'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createBasicShape, type BasicShape } from './models/basicShapes'
import { createAnimationPlayer } from './models/animationPlayer'
import { loadFigure } from './models/figure'
import { setClay } from './models/clay'
import { openLocalFile, openStoredModel } from './models/loadLocalModel'
import { createEmptyModel, disposeModel, type StageModel } from './models/model'
import type { ModelRef } from './models/modelRef'
import { loadPolyHavenModel } from './models/polyHaven'
import { fitToStage } from './stage/fitToStage'
import { fisheyeToCamera, tanHalfDiagonal } from './stage/fisheye'
import { FrameModel } from './stage/FrameModel'
import { PoseGizmo } from './stage/PoseGizmo'
import type { Pose } from './models/figurePose'
import { clampPose } from './models/jointLimits'
import { shadowRadius, toVector } from './stage/keyLight'
import { Lens } from './stage/Lens'
import { RunAnimation } from './stage/RunAnimation'
import { TrackCameraOrientation } from './stage/TrackCameraOrientation'
import { TrackpadPan } from './stage/TrackpadPan'
import { StudyEffect } from './stage/StudyEffect'
import { nextValueMode } from './stage/valueMode'
import { readStartingView, writeView, type ViewState } from './state/viewState'
import { deleteLocalModel, listLocalModels, turnLocalModel, type LocalModelRecord } from './storage/localModels'
import { AnimationControls } from './ui/AnimationControls'
import { FigureControls } from './ui/FigureControls'
import { PoseControls } from './ui/PoseControls'
import { FindModels } from './ui/FindModels'
import { Toolbar } from './ui/Toolbar'
import { ViewPanel } from './ui/ViewPanel'

// MVP in progress: built-in basic shapes and the figure, local GLB models (drag in or pick)
// and Poly Haven models (Find models…), a key light and a fill, orbit controls,
// a focal-length slider, the clay toggle, a movable key light, value modes,
// squint and mirror.
export default function App() {
  // The view from the URL or from last time. A shape shows at once; any other
  // model loads after mount, on a blank stage until it arrives.
  const [start] = useState(() => {
    const view = readStartingView()
    const restoredView = { camera: view.camera, animation: view.animation }
    const ref = view.model
    const model = ref?.kind === 'shape' ? createBasicShape(ref.shape) : ref ? createEmptyModel() : createBasicShape('sphere')
    return { view, model: { ...model, restoredView } }
  })
  const [model, setModel] = useState<StageModel>(start.model)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [findingModels, setFindingModels] = useState(false)
  // Kept when the model changes: the lens suits the kind of drawing, not the model.
  const [focalLength, setFocalLength] = useState(start.view.focalLength)
  // Also kept across models: switching models while studying form stays in clay.
  const [clay, setClayOn] = useState(start.view.clay)
  // Fixed to the world and kept across models, like a studio light.
  const [keyLight, setKeyLight] = useState(start.view.keyLight)
  const [shadowSoftness, setShadowSoftness] = useState(start.view.shadowSoftness)
  // Also kept across models.
  const [valueMode, setValueMode] = useState(start.view.valueMode)
  // Blurs the view like half-closed eyes (Q), on top of any value mode.
  const [squint, setSquint] = useState(start.view.squint)
  const [notanThreshold, setNotanThreshold] = useState(start.view.notanThreshold)
  // Mirrors the picture left to right (M), to match a canvas you've flipped.
  const [mirrored, setMirrored] = useState(start.view.mirrored)
  // Bends the picture like a fisheye lens (F); clicks are bent to match.
  const [fisheye, setFisheye] = useState(start.view.fisheye)
  const fisheyeRef = useRef(fisheye)
  useEffect(() => {
    fisheyeRef.current = fisheye
  }, [fisheye])
  const [background, setBackground] = useState(start.view.background)
  // The figure's body sliders, kept while other models are on stage.
  const [body, setBody] = useState(start.view.body)
  // The figure's pose, also kept while other models are on stage.
  const [pose, setPoseState] = useState(start.view.pose)
  // Joint limits on, or off for any angle.
  const [limits, setLimitsState] = useState(start.view.limits)
  // Poses from the controls (presets, mirror, reset joint) are kept within the limits.
  const setPose = useCallback((next: Pose) => setPoseState(limits ? clampPose(next) : next), [limits])
  const setLimits = useCallback((on: boolean) => {
    setLimitsState(on)
    if (on) setPoseState((current) => clampPose(current))
  }, [])
  // The joint whose rotation rings are showing.
  const [joint, setJoint] = useState<string | null>(null)
  // Hands and feet are dragged to a point (Move) unless you switch to their rings (Rotate).
  const [moveEnds, setMoveEnds] = useState(true)
  // Set while a ring is dragged, so letting go doesn't count as a click on
  // empty space (which hides the rings).
  const draggingRing = useRef(false)
  // Local models kept in this browser, most recently opened first.
  const [recent, setRecent] = useState<LocalModelRecord[]>([])
  const keyLightPosition = useMemo(() => toVector(keyLight).multiplyScalar(10), [keyLight])
  // Before the fit: the player poses the model on its first frame, and the fit
  // should measure that pose.
  const player = useMemo(() => createAnimationPlayer(model.root, model.animations), [model])
  const fit = useMemo(() => fitToStage(model.root), [model.root])
  const playerRef = useRef(player)
  useEffect(() => {
    playerRef.current = player
  }, [player])

  // Once a new model is on screen, free the old one's GPU memory. Not an
  // effect cleanup: StrictMode runs those on mount, on a model still in use.
  const shown = useRef({ model, player })
  useEffect(() => {
    if (shown.current.model === model) return
    shown.current.player.dispose()
    disposeModel(shown.current.model.root)
    shown.current = { model, player }
  }, [model, player])

  // Before paint, so a new model never flashes its own textures while clay is on.
  useLayoutEffect(() => setClay(model.root, clay), [model.root, clay])
  // Also before paint, so the figure never flashes its default body or pose.
  useLayoutEffect(() => model.figure?.setShape(body), [model.figure, body])
  useLayoutEffect(() => {
    model.figure?.setLimits(limits)
    model.figure?.setPose(pose)
  }, [model.figure, body, pose, limits])
  // A new model has no joint picked.
  const [jointModel, setJointModel] = useState(model)
  if (jointModel !== model) {
    setJointModel(model)
    setJoint(null)
  }

  // C toggles clay, V cycles value modes, Q squints, M mirrors the view and
  // Space plays the animation, unless you're typing (e.g. searching in Find
  // models).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement
      // Nor while a dialog (Find models) is open: clay would change behind it.
      if (target.closest('input, textarea, select, dialog, [contenteditable="true"]')) return
      const key = event.key.toLowerCase()
      // Space plays or pauses the model's animation, unless a button has focus
      // (Space already clicks it).
      if (key === ' ' && !target.closest('button')) {
        event.preventDefault()
        const { playing, clips } = playerRef.current.get()
        if (clips.length > 0) playerRef.current.setPlaying(!playing)
      }
      if (key === 'c') setClayOn((on) => !on)
      if (key === 'v') setValueMode(nextValueMode)
      if (key === 'q') setSquint((on) => !on)
      if (key === 'm') setMirrored((on) => !on)
      if (key === 'f') setFisheye((on) => !on)
      if (key === 'escape') setJoint(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const showModel = useCallback((next: StageModel) => {
    setModel(next)
    setError(next.warning ?? null)
  }, [])

  const refreshRecent = useCallback(() => {
    listLocalModels().then(setRecent, () => setRecent([]))
  }, [])
  useEffect(refreshRecent, [refreshRecent])

  // A newer load replaces an older one that's still loading.
  // Each load gets an abort signal; starting another load or picking a shape
  // aborts it, cancelling its downloads (Poly Haven). An aborted load's
  // result, if it still arrives, is discarded.
  const currentLoad = useRef<AbortController | null>(null)
  const runLoad = useCallback(
    async (loadModel: (signal: AbortSignal) => Promise<StageModel>) => {
      currentLoad.current?.abort()
      const load = new AbortController()
      currentLoad.current = load
      setLoading(true)
      setError(null)
      try {
        const next = await loadModel(load.signal)
        if (!load.signal.aborted) showModel(next)
        else disposeModel(next.root)
      } catch (err) {
        if (!load.signal.aborted) setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (!load.signal.aborted) setLoading(false)
      }
    },
    [showModel],
  )
  const openFile = useCallback(
    (file: File) => runLoad(() => openLocalFile(file)).then(refreshRecent),
    [runLoad, refreshRecent],
  )
  const openRecent = useCallback(
    (id: string) => runLoad(() => openStoredModel(id)).then(refreshRecent),
    [runLoad, refreshRecent],
  )
  // Stored with the model, then reopened so the camera reframes it standing up.
  const turnModel = useCallback(() => {
    const ref = model.ref
    if (ref?.kind !== 'local') return
    void runLoad(async () => {
      await turnLocalModel(ref.id)
      return openStoredModel(ref.id)
    })
  }, [model.ref, runLoad])
  const deleteRecent = useCallback(
    (id: string) => {
      deleteLocalModel(id).then(refreshRecent, (err: unknown) => setError(String(err)))
    },
    [refreshRecent],
  )

  // After a reload, reopen the model that was on stage (a shape is already
  // there). If it can't be, fall back to the sphere and say why.
  useEffect(() => {
    const ref = start.view.model
    if (!ref || ref.kind === 'shape') return
    // Loading an outside resource is what this effect is for; runLoad's
    // "loading" flag is part of that.
    // oxlint-disable-next-line react/set-state-in-effect
    void runLoad(async (signal) => {
      try {
        return { ...(await loadModelRef(ref, signal)), restoredView: start.model.restoredView }
      } catch (err) {
        if (signal.aborted) throw err
        const reason = err instanceof Error ? err.message : String(err)
        return { ...createBasicShape('sphere'), warning: `Couldn't reopen the last model: ${reason}` }
      }
    }).then(refreshRecent)
  }, [start, runLoad, refreshRecent])

  // Put the saved pose back on the reopened model.
  useEffect(() => {
    const saved = model.restoredView?.animation
    if (!saved) return
    const index = player.get().clips.findIndex((clip) => clip.name === saved.clip)
    if (index >= 0) player.selectClip(index, saved.time)
  }, [model, player])

  // Keep the view in the URL and this browser's storage, shortly after it
  // stops changing (orbiting, playing an animation).
  const getThree = useRef<(() => RootState) | null>(null)
  const currentView = useRef<() => ViewState | null>(() => null)
  useEffect(() => {
    currentView.current = () => {
      // Not while the stage is still blank, waiting for the reopened model.
      if (model === start.model && model.ref === null) return null
      const three = getThree.current?.()
      const controls = three?.controls as unknown as { target: THREE.Vector3 } | null
      const { clips, clipIndex, time } = player.get()
      return {
        model: model.ref,
        camera:
          three && controls
            ? { position: three.camera.position.toArray(), target: controls.target.toArray() }
            : null,
        focalLength,
        clay,
        keyLight,
        shadowSoftness,
        valueMode,
        notanThreshold,
        squint,
        mirrored,
        fisheye,
        background,
        body,
        pose,
        limits,
        animation: clips.length > 0 ? { clip: clips[clipIndex].name, time } : null,
      }
    }
  })
  const saveSoon = useMemo(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const saveNow = () => {
      clearTimeout(timer)
      const view = currentView.current()
      if (view) writeView(view)
    }
    // Long enough for orbit damping to settle after you let go.
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(saveNow, 600)
    }
    return { later, now: saveNow }
  }, [])
  useEffect(
    () => saveSoon.later(),
    [saveSoon, model, focalLength, clay, keyLight, shadowSoftness, valueMode, notanThreshold, squint, mirrored, fisheye, background, body, pose, limits],
  )
  useEffect(() => player.subscribe(saveSoon.later), [player, saveSoon])
  useEffect(() => {
    window.addEventListener('pagehide', saveSoon.now)
    return () => window.removeEventListener('pagehide', saveSoon.now)
  }, [saveSoon])

  const pickShape = useCallback(
    (shape: BasicShape) => {
      currentLoad.current?.abort() // a shape picked mid-load wins over the load
      setLoading(false)
      showModel(createBasicShape(shape))
    },
    [showModel],
  )

  const pickFigure = useCallback(() => void runLoad(loadFigure), [runLoad])

  // Drag and drop anywhere on the page.
  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      setDragging(true)
    }
    const onDragLeave = (event: DragEvent) => {
      // relatedTarget is null only when the drag leaves the window.
      if (event.relatedTarget === null) setDragging(false)
    }
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      setDragging(false)
      const file = event.dataTransfer?.files[0]
      if (file) void openFile(file)
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [openFile])

  return (
    <>
      {/* Far enough back that a fitted model fills about 60% of a 50 mm frame. */}
      {/* Mirror flips only the picture: dragging still moves the scene in its
          unflipped direction, so orbiting looks reversed while mirrored. */}
      {/* PCF, with more taps than three's own (see stage/softShadows.ts). */}
      <Canvas
        shadows="percentage"
        camera={{ position: [4.2, 2.5, 5.6] }}
        onCreated={(state) => {
          getThree.current = state.get
        }}
        events={(store) => {
          const manager = pointerEvents(store)
          return {
            ...manager,
            // With the fisheye on, aim each click through the same bend as the picture.
            compute(event, state) {
              manager.compute?.(event, state, undefined)
              if (!fisheyeRef.current || !(state.camera instanceof THREE.PerspectiveCamera)) return
              // Outside the fisheye's picture, aim far off to the side so nothing is hit.
              if (!fisheyeToCamera(state.pointer, state.camera.aspect, tanHalfDiagonal(state.camera))) state.pointer.set(1e6, 1e6)
              state.raycaster.setFromCamera(state.pointer, state.camera)
            },
          }
        }}
        onPointerMissed={(event) => {
          // A click on empty space hides the rings; letting go of a ring isn't one.
          if (!draggingRing.current && event.type === 'click') setJoint(null)
        }}
        style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
      >
        <Lens focalLength={focalLength} />
        <TrackCameraOrientation />
        <color attach="background" args={[background]} />

        {/* Key light: warm, casts the shadows that define the form. Aimed at the
            origin; the normal bias stops shadow speckles when it rakes low. The
            shadow camera hugs the fitted model, so the map's detail goes there. */}
        <directionalLight
          position={keyLightPosition}
          shadow-normalBias={0.02}
          shadow-radius={shadowRadius(shadowSoftness)}
          shadow-camera-left={-4}
          shadow-camera-right={4}
          shadow-camera-top={4}
          shadow-camera-bottom={-4}
          shadow-camera-near={1}
          shadow-camera-far={25}
          intensity={2.5}
          color="#fff1dc"
          castShadow
          shadow-mapSize={[2048, 2048]}
        />
        {/* Fill: weak and cool, lifts the shadow side. */}
        <hemisphereLight args={['#c9dcff', '#3a3530', 0.4]} />

        <RunAnimation player={player} />
        <group
          scale={fit.scale}
          position={fit.position}
          onClick={(event) => {
            // Only the figure's joints can be picked, and not at the end of an orbit drag.
            if (!model.figure || event.delta > 4 || !event.face) return
            event.stopPropagation()
            setJoint(model.figure.jointAt(event.face))
          }}
        >
          <primitive object={model.root} />
        </group>
        {model.figure && joint && (
          <PoseGizmo
            figure={model.figure}
            joint={joint}
            limits={limits}
            move={moveEnds}
            onDragStart={() => {
              draggingRing.current = true
            }}
            onDragEnd={() => {
              setPose(model.figure?.readPose() ?? pose)
              // The click that ends the drag fires after this.
              setTimeout(() => {
                draggingRing.current = false
              })
            }}
          />
        )}

        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[20, 20]} />
          <shadowMaterial opacity={0.35} />
        </mesh>
        {(valueMode !== 'off' || squint || fisheye) && (
          <StudyEffect
            valueMode={valueMode}
            threshold={notanThreshold}
            squint={squint}
            fisheye={fisheye}
            background={background}
          />
        )}

        <OrbitControls makeDefault onEnd={saveSoon.later} />
        <TrackpadPan onEnd={saveSoon.later} />
        <FrameModel fit={fit} saved={model.restoredView?.camera ?? null} />
      </Canvas>

      <Toolbar
        model={model}
        status={{ loading, error }}
        onPickShape={pickShape}
        onPickFigure={pickFigure}
        onOpenFile={(file) => void openFile(file)}
        recent={recent}
        onOpenRecent={(id) => void openRecent(id)}
        onDeleteRecent={deleteRecent}
        onFindModels={() => setFindingModels(true)}
        onTurnModel={turnModel}
      >
        {model.figure && <FigureControls body={body} onChange={setBody} />}
        {model.figure && <PoseControls figure={model.figure} pose={pose} onPoseChange={setPose} joint={joint} onJointChange={setJoint} limits={limits} onLimitsChange={setLimits} move={moveEnds} onMoveChange={setMoveEnds} />}
        <AnimationControls player={player} />
      </Toolbar>
      <ViewPanel
        focalLength={focalLength}
        onFocalLengthChange={setFocalLength}
        clay={clay}
        onClayChange={setClayOn}
        keyLight={keyLight}
        onKeyLightChange={setKeyLight}
        shadowSoftness={shadowSoftness}
        onShadowSoftnessChange={setShadowSoftness}
        valueMode={valueMode}
        onValueModeChange={setValueMode}
        squint={squint}
        onSquintChange={setSquint}
        notanThreshold={notanThreshold}
        onNotanThresholdChange={setNotanThreshold}
        mirrored={mirrored}
        onMirroredChange={setMirrored}
        fisheye={fisheye}
        onFisheyeChange={setFisheye}
        background={background}
        onBackgroundChange={setBackground}
      />
      {findingModels && (
        <FindModels
          onClose={() => setFindingModels(false)}
          onPickPolyHaven={(picked, resolution) =>
            void runLoad((signal) => loadPolyHavenModel(picked, resolution, signal))
          }
          onOpenFile={(file) => void openFile(file)}
        />
      )}
      {dragging && <div className="drop-overlay">Drop to load the model</div>}
    </>
  )
}

/** Loads the model a saved view refers to. */
function loadModelRef(ref: ModelRef, signal: AbortSignal): Promise<StageModel> {
  switch (ref.kind) {
    case 'shape':
      return Promise.resolve(createBasicShape(ref.shape))
    case 'built-in':
      return loadFigure(signal)
    case 'local':
      return openStoredModel(ref.id)
    case 'poly-haven':
      return loadPolyHavenModel(ref, ref.resolution, signal)
  }
}
