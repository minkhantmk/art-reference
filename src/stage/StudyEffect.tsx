import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { createFisheyeViews, fisheyeIsCapped, fisheyeLayout, fisheyeShader, tanHalfDiagonal, type FisheyeLayout } from './fisheye'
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
  const renderPass = new RenderPass(scene, camera, undefined, new THREE.Color(0, 0, 0), 0)
  composer.addPass(renderPass)
  // The fisheye renders its own views of the scene in place of the render
  // pass, and bends them before tone mapping, like the plain render.
  const fisheye = new ShaderPass(fisheyeShader)
  fisheye.enabled = false
  composer.addPass(fisheye)
  const fisheyeViews = createFisheyeViews()
  composer.addPass(new OutputPass()) // tone mapping and sRGB, as on screen
  const blurAcross = new ShaderPass(blurShader)
  const blurDown = new ShaderPass(blurShader)
  composer.addPass(blurAcross)
  composer.addPass(blurDown)
  const values = new ShaderPass(valueShader)
  composer.addPass(values)

  let width = 1
  let height = 1
  const resize = (cssWidth: number, cssHeight: number) => {
    const pixelRatio = gl.getPixelRatio()
    composer.setPixelRatio(pixelRatio)
    composer.setSize(cssWidth, cssHeight)
    width = Math.round(cssWidth * pixelRatio)
    height = Math.round(cssHeight * pixelRatio)
    blurAcross.uniforms.direction.value.set(1 / width, 0)
    blurDown.uniforms.direction.value.set(0, 1 / height)
    updateBlur()
  }
  const updateBlur = () => {
    const sigma = Math.max(1, SQUINT_SIGMA * height)
    blurAcross.uniforms.sigma.value = sigma
    blurDown.uniforms.sigma.value = sigma
  }

  // The layout only changes with the lens or the frame, so keep it until they do.
  let layout: FisheyeLayout | null = null
  let layoutKey = ''
  const fisheyeLayoutFor = (lens: THREE.PerspectiveCamera, tanCorner: number) => {
    const key = `${lens.aspect},${tanCorner},${width},${height}`
    if (key !== layoutKey || !layout) {
      layout = fisheyeLayout(lens.aspect, tanCorner, width, height, gl.capabilities.maxTextureSize)
      layoutKey = key
    }
    return layout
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
      fisheye.enabled = on && camera instanceof THREE.PerspectiveCamera
      renderPass.enabled = !fisheye.enabled
    },
    setSize(cssWidth: number, cssHeight: number) {
      resize(cssWidth, cssHeight)
    },
    render(delta: number) {
      // The scene's own background would fill the alpha the filters rely on.
      const background = scene.background
      scene.background = null
      // The lens changes outside React (the focal-length dolly), so follow it here.
      if (fisheye.enabled && camera instanceof THREE.PerspectiveCamera) {
        const tanCorner = tanHalfDiagonal(camera)
        fisheye.uniforms.aspect.value = camera.aspect
        fisheye.uniforms.tanCorner.value = tanCorner
        fisheye.uniforms.fadeEdge.value = fisheyeIsCapped(tanCorner) ? 1 : 0
        fisheyeViews.render(gl, scene, camera, fisheyeLayoutFor(camera, tanCorner), fisheye.uniforms)
      }
      composer.render(delta)
      scene.background = background
    },
    dispose() {
      for (const pass of [fisheye, blurAcross, blurDown, values]) pass.dispose()
      fisheyeViews.dispose()
      composer.dispose()
    },
  }
}
