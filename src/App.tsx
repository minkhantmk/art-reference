import { Grid, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createBasicShape, type BasicShape } from './models/basicShapes'
import { createAnimationPlayer } from './models/animationPlayer'
import { setClay } from './models/clay'
import { loadLocalModel } from './models/loadLocalModel'
import { disposeModel, type StageModel } from './models/model'
import { loadPolyHavenModel } from './models/polyHaven'
import { fitToStage } from './stage/fitToStage'
import { KEY_LIGHT_DEFAULT, SHADOW_SOFTNESS, shadowRadius, toVector } from './stage/keyLight'
import { Lens } from './stage/Lens'
import { RunAnimation } from './stage/RunAnimation'
import { TrackCameraOrientation } from './stage/TrackCameraOrientation'
import { StudyEffect } from './stage/StudyEffect'
import { NOTAN_THRESHOLD_DEFAULT, nextValueMode, type ValueMode } from './stage/valueMode'
import { FOCAL_LENGTH } from './stage/focalLength'
import { AnimationControls } from './ui/AnimationControls'
import { FindModels } from './ui/FindModels'
import { Toolbar } from './ui/Toolbar'
import { ViewPanel } from './ui/ViewPanel'

// MVP in progress: built-in basic shapes, local GLB models (drag in or pick)
// and Poly Haven models (Find models…), a key light and a fill, orbit controls,
// a focal-length slider, the clay toggle, a movable key light, value modes,
// squint and mirror.
export default function App() {
  const [model, setModel] = useState<StageModel>(() => createBasicShape('sphere'))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [findingModels, setFindingModels] = useState(false)
  // Kept when the model changes: the lens suits the kind of drawing, not the model.
  const [focalLength, setFocalLength] = useState(FOCAL_LENGTH.initial)
  // Also kept across models: switching models while studying form stays in clay.
  const [clay, setClayOn] = useState(false)
  // Fixed to the world and kept across models, like a studio light.
  const [keyLight, setKeyLight] = useState(KEY_LIGHT_DEFAULT)
  const [shadowSoftness, setShadowSoftness] = useState(SHADOW_SOFTNESS.initial)
  // Also kept across models.
  const [valueMode, setValueMode] = useState<ValueMode>('off')
  // Blurs the view like half-closed eyes (Q), on top of any value mode.
  const [squint, setSquint] = useState(false)
  const [notanThreshold, setNotanThreshold] = useState(NOTAN_THRESHOLD_DEFAULT)
  // Mirrors the picture left to right (M), to match a canvas you've flipped.
  const [mirrored, setMirrored] = useState(false)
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
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const showModel = useCallback((next: StageModel) => {
    setModel(next)
    setError(null)
  }, [])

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
  const openFile = useCallback((file: File) => runLoad(() => loadLocalModel(file)), [runLoad])

  const pickShape = useCallback(
    (shape: BasicShape) => {
      currentLoad.current?.abort() // a shape picked mid-load wins over the load
      setLoading(false)
      showModel(createBasicShape(shape))
    },
    [showModel],
  )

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
        style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
      >
        <Lens focalLength={focalLength} />
        <TrackCameraOrientation />
        <color attach="background" args={['#2a2a2a']} />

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
        <group scale={fit.scale} position={fit.position}>
          <primitive object={model.root} />
        </group>

        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[20, 20]} />
          <shadowMaterial opacity={0.35} />
        </mesh>
        {/* Hidden in value modes: its lines would show up as stray bands. */}
        {valueMode === 'off' && (
          <Grid
            args={[20, 20]}
            cellColor="#444"
            sectionColor="#555"
            fadeDistance={80}
            infiniteGrid
          />
        )}
        {(valueMode !== 'off' || squint) && (
          <StudyEffect valueMode={valueMode} threshold={notanThreshold} squint={squint} />
        )}

        <OrbitControls makeDefault target={[0, fit.height / 2, 0]} />
      </Canvas>

      <Toolbar
        model={model}
        status={{ loading, error }}
        onPickShape={pickShape}
        onOpenFile={(file) => void openFile(file)}
        onFindModels={() => setFindingModels(true)}
      >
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
      />
      {findingModels && (
        <FindModels
          onClose={() => setFindingModels(false)}
          onPickPolyHaven={(picked, resolution) =>
            void runLoad((signal) => loadPolyHavenModel(picked, resolution, signal))
          }
        />
      )}
      {dragging && <div className="drop-overlay">Drop to load the model</div>}
    </>
  )
}
