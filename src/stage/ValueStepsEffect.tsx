import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { valueStepsShader } from './valueSteps'

/**
 * Renders the scene through the value-steps filter. Mount it only while
 * value steps are on: while mounted it takes over rendering from R3F, and
 * unmounting hands it back, so normal rendering is untouched when it's off.
 */
export function ValueStepsEffect({ steps, threshold }: { steps: number; threshold: number }) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)

  const filter = useMemo(() => createValueStepsFilter(gl, scene, camera), [gl, scene, camera])
  useEffect(() => () => filter.dispose(), [filter])
  useEffect(() => filter.setSize(size.width, size.height), [filter, size])
  useEffect(() => filter.setSteps(steps), [filter, steps])
  useEffect(() => filter.setThreshold(threshold), [filter, threshold])

  // Priority 1 turns off R3F's own render while this is mounted.
  useFrame((_, delta) => filter.render(delta), 1)

  return null
}

function createValueStepsFilter(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  // 4× multisampling keeps model edges as smooth as the normal canvas.
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(gl, target)
  // Cleared to transparent, so the filter can tell the model from empty space.
  composer.addPass(new RenderPass(scene, camera, undefined, new THREE.Color(0, 0, 0), 0))
  composer.addPass(new OutputPass()) // tone mapping and sRGB, as on screen
  const pass = new ShaderPass(valueStepsShader)
  composer.addPass(pass)

  return {
    setSteps(steps: number) {
      pass.uniforms.steps.value = steps
    },
    setThreshold(threshold: number) {
      pass.uniforms.threshold.value = threshold
    },
    setSize(width: number, height: number) {
      composer.setPixelRatio(gl.getPixelRatio())
      composer.setSize(width, height)
    },
    render(delta: number) {
      // The scene's own background would fill the alpha the filter relies on.
      const background = scene.background
      scene.background = null
      composer.render(delta)
      scene.background = background
    },
    dispose() {
      pass.dispose()
      composer.dispose()
    },
  }
}
