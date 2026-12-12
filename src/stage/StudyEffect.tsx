import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { fisheyeIsCapped, fisheyeShader, renderTanHalfDiagonal, tanHalfDiagonal } from './fisheye'
import { blurShader, SQUINT_SIGMA } from './squint'
import { toSrgb } from './background'
import { stepsUniform, valueShader, type ValueMode } from './valueMode'

type Props = { valueMode: ValueMode; threshold: number; squint: boolean; fisheye: boolean; background: string }

/**
 * Renders the scene through the filters: fisheye, squint blur, then the value
 * mode. Mount it only while one of them is on: while mounted it takes over
 * rendering from R3F, and unmounting hands it back, so normal rendering is
 * untouched when both are off.
 */
export function StudyEffect({ valueMode, threshold, squint, fisheye, background }: Props) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)

  const filter = useMemo(() => createStudyFilter(gl, scene, camera), [gl, scene, camera])
  useEffect(() => () => filter.dispose(), [filter])
  useEffect(() => filter.setSize(size.width, size.height), [filter, size])
  useEffect(() => filter.setValueMode(valueMode), [filter, valueMode])
  useEffect(() => filter.setThreshold(threshold), [filter, threshold])
  useEffect(() => filter.setSquint(squint), [filter, squint])
  useEffect(() => filter.setFisheye(fisheye), [filter, fisheye])
  useEffect(() => filter.setBackground(background), [filter, background])

  // Priority 1 turns off R3F's own render while this is mounted.
  useFrame((_, delta) => filter.render(delta), 1)

  return null
}

function createStudyFilter(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  // 4× multisampling keeps model edges as smooth as the normal canvas.
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(gl, target)
  // Cleared to transparent, so the filters can tell the model from empty space.
  composer.addPass(new RenderPass(scene, camera, undefined, new THREE.Color(0, 0, 0), 0))
  composer.addPass(new OutputPass()) // tone mapping and sRGB, as on screen
  const fisheye = new ShaderPass(fisheyeShader)
  fisheye.enabled = false
  composer.addPass(fisheye)
  const blurAcross = new ShaderPass(blurShader)
  const blurDown = new ShaderPass(blurShader)
  composer.addPass(blurAcross)
  composer.addPass(blurDown)
  const values = new ShaderPass(valueShader)
  composer.addPass(values)

  let height = 1
  let cssSize = { width: 1, height: 1 }
  let pixelRatio = 0
  // The fisheye renders wider than the lens, which spreads the middle over
  // fewer pixels; render more so it stays sharp, up to twice the CSS
  // resolution (more costs too much memory).
  const wantedPixelRatio = () => {
    const screen = gl.getPixelRatio()
    if (!fisheye.enabled || !(camera instanceof THREE.PerspectiveCamera)) return screen
    const tanCorner = tanHalfDiagonal(camera)
    const extra = renderTanHalfDiagonal(tanCorner) / tanCorner
    // In quarter steps, so dragging the lens slider doesn't reallocate every frame.
    return Math.max(screen, Math.min(2, Math.round(screen * extra * 4) / 4))
  }
  const resize = () => {
    pixelRatio = wantedPixelRatio()
    composer.setPixelRatio(pixelRatio)
    composer.setSize(cssSize.width, cssSize.height)
    const pixelWidth = Math.round(cssSize.width * pixelRatio)
    height = Math.round(cssSize.height * pixelRatio)
    blurAcross.uniforms.direction.value.set(1 / pixelWidth, 0)
    blurDown.uniforms.direction.value.set(0, 1 / height)
    updateBlur()
  }
  const updateBlur = () => {
    const sigma = Math.max(1, SQUINT_SIGMA * height)
    blurAcross.uniforms.sigma.value = sigma
    blurDown.uniforms.sigma.value = sigma
  }

  return {
    setValueMode(mode: ValueMode) {
      values.uniforms.steps.value = stepsUniform(mode)
    },
    setBackground(color: string) {
      values.uniforms.background.value.set(...toSrgb(color))
    },
    setThreshold(threshold: number) {
      values.uniforms.threshold.value = threshold
    },
    setSquint(on: boolean) {
      blurAcross.enabled = on
      blurDown.enabled = on
    },
    setFisheye(on: boolean) {
      fisheye.enabled = on
    },
    setSize(width: number, cssHeight: number) {
      cssSize = { width, height: cssHeight }
      resize()
    },
    render(delta: number) {
      if (wantedPixelRatio() !== pixelRatio) resize()
      // The lens changes outside React (the focal-length dolly), so follow it
      // here. For the fisheye, render wider than the lens for this frame only.
      let lensFov: number | null = null
      if (fisheye.enabled && camera instanceof THREE.PerspectiveCamera) {
        const tanCorner = tanHalfDiagonal(camera)
        const tanRender = renderTanHalfDiagonal(tanCorner)
        fisheye.uniforms.aspect.value = camera.aspect
        fisheye.uniforms.tanCorner.value = tanCorner
        fisheye.uniforms.tanRender.value = tanRender
        fisheye.uniforms.fadeEdge.value = fisheyeIsCapped(tanCorner) ? 1 : 0
        lensFov = camera.fov
        camera.fov = (Math.atan(tanRender / Math.hypot(camera.aspect, 1)) * 360) / Math.PI
        camera.updateProjectionMatrix()
      }
      // The scene's own background would fill the alpha the filters rely on.
      const background = scene.background
      scene.background = null
      composer.render(delta)
      scene.background = background
      if (lensFov !== null && camera instanceof THREE.PerspectiveCamera) {
        camera.fov = lensFov
        camera.updateProjectionMatrix()
      }
    },
    dispose() {
      for (const pass of [fisheye, blurAcross, blurDown, values]) pass.dispose()
      composer.dispose()
    },
  }
}
