import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { blurShader, SQUINT_SIGMA } from './squint'
import { toSrgb } from './background'
import { stepsUniform, valueShader, type ValueMode } from './valueMode'

type Props = { valueMode: ValueMode; threshold: number; squint: boolean; background: string }

/**
 * Renders the scene through the study filters: squint blur, then the value
 * mode. Mount it only while one of them is on: while mounted it takes over
 * rendering from R3F, and unmounting hands it back, so normal rendering is
 * untouched when both are off.
 */
export function StudyEffect({ valueMode, threshold, squint, background }: Props) {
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
  const blurAcross = new ShaderPass(blurShader)
  const blurDown = new ShaderPass(blurShader)
  composer.addPass(blurAcross)
  composer.addPass(blurDown)
  const values = new ShaderPass(valueShader)
  composer.addPass(values)

  let height = 1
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
    setSize(width: number, cssHeight: number) {
      composer.setPixelRatio(gl.getPixelRatio())
      composer.setSize(width, cssHeight)
      const pixelWidth = Math.round(width * gl.getPixelRatio())
      height = Math.round(cssHeight * gl.getPixelRatio())
      blurAcross.uniforms.direction.value.set(1 / pixelWidth, 0)
      blurDown.uniforms.direction.value.set(0, 1 / height)
      updateBlur()
    },
    render(delta: number) {
      // The scene's own background would fill the alpha the filters rely on.
      const background = scene.background
      scene.background = null
      composer.render(delta)
      scene.background = background
    },
    dispose() {
      for (const pass of [blurAcross, blurDown, values]) pass.dispose()
      composer.dispose()
    },
  }
}
