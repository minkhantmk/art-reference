import { useCallback, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { cameraOrientation } from '../stage/cameraOrientation'
import { KEY_LIGHT_DEFAULT, fromVector, toVector, type KeyLightDirection } from '../stage/keyLight'

// Layout in CSS px. The ball is the half of the world facing the camera; the
// ring around it is the half behind the model (rim and back light).
const SIZE = 120
const BALL = 40
const RING = 56
const CENTER = SIZE / 2
const MAX_BEHIND = THREE.MathUtils.degToRad(175) // straight behind is a single point; stop short of it
const NUDGE = 5 // degrees per arrow key

type Props = {
  light: KeyLightDirection
  onChange: (light: KeyLightDirection) => void
  /** The view is mirrored, so the ball is too: it shows the light as you see it. */
  mirrored: boolean
}

/**
 * A shaded ball showing the key light as the camera sees it. Drag the bright
 * spot to where you want the highlight; drag past the edge to put the light
 * behind the model. Double-click resets; arrow keys nudge.
 */
export function LightBall({ light, onChange, mirrored }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const lightRef = useRef(light)

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    const pixels = Math.round(SIZE * dpr)
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels

    const toCamera = cameraOrientation.get().clone().invert()
    const l = toVector(lightRef.current).applyQuaternion(toCamera)
    drawShading(ctx, pixels, dpr, l)

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.strokeStyle = 'rgb(255 255 255 / 0.18)'
    ctx.setLineDash([3, 4])
    ctx.beginPath()
    ctx.arc(CENTER, CENTER, RING, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])

    const { x, y, behind } = ballPosition(l)
    ctx.beginPath()
    ctx.arc(CENTER + x, CENTER - y, 5, 0, Math.PI * 2)
    ctx.lineWidth = 2
    ctx.strokeStyle = behind ? '#ffd27a' : '#222'
    ctx.fillStyle = '#ffd27a'
    if (!behind) ctx.fill()
    ctx.stroke()
  }, [])

  useEffect(() => {
    lightRef.current = light
    draw()
  }, [light, draw])
  useEffect(() => cameraOrientation.subscribe(draw), [draw])

  const setFromPointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const fromCentre = event.clientX - rect.left - rect.width / 2
    const x = mirrored ? -fromCentre : fromCentre
    const y = rect.height / 2 - (event.clientY - rect.top)
    const inCamera = directionAt(x * (SIZE / rect.width), y * (SIZE / rect.height))
    onChange(fromVector(inCamera.applyQuaternion(cameraOrientation.get())))
  }

  const nudge = (event: React.KeyboardEvent) => {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-NUDGE, 0],
      ArrowRight: [NUDGE, 0],
      ArrowUp: [0, NUDGE],
      ArrowDown: [0, -NUDGE],
    }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    onChange({
      around: (light.around + step[0] + 360) % 360,
      height: THREE.MathUtils.clamp(light.height + step[1], -90, 90),
    })
  }

  return (
    <div className="light-ball">
      <canvas
        ref={canvasRef}
        style={{ width: SIZE, height: SIZE, transform: mirrored ? 'scaleX(-1)' : undefined }}
        tabIndex={0}
        role="slider"
        aria-label="Key light direction"
        aria-valuetext={describe(light)}
        title="Drag to move the key light; past the edge puts it behind. Double-click resets."
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          setFromPointer(event)
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) setFromPointer(event)
        }}
        onDoubleClick={() => onChange(KEY_LIGHT_DEFAULT)}
        onKeyDown={nudge}
      />
      <span className="light-ball-readout">{describe(light)}</span>
    </div>
  )
}

function describe({ around, height }: KeyLightDirection) {
  return `Around ${Math.round(around)}° · Height ${Math.round(height)}°`
}

/** Camera-space light direction for a point on the widget (px from centre, y up). */
function directionAt(x: number, y: number): THREE.Vector3 {
  const r = Math.hypot(x, y) / BALL
  if (r <= 1) return new THREE.Vector3(x / BALL, y / BALL, Math.sqrt(1 - r * r))
  // In the ring: 90° (the ball's edge) to MAX_BEHIND (the ring's outer edge).
  const t = Math.min((r - 1) / (RING / BALL - 1), 1)
  const angle = Math.PI / 2 + t * (MAX_BEHIND - Math.PI / 2)
  const flat = Math.hypot(x, y)
  return new THREE.Vector3((x / flat) * Math.sin(angle), (y / flat) * Math.sin(angle), Math.cos(angle))
}

/** Where a camera-space light direction sits on the widget: the inverse of directionAt. */
function ballPosition(l: THREE.Vector3) {
  const flat = Math.hypot(l.x, l.y)
  if (l.z >= 0) return { x: l.x * BALL, y: l.y * BALL, behind: false }
  const angle = Math.min(Math.acos(THREE.MathUtils.clamp(l.z, -1, 1)), MAX_BEHIND)
  const r = BALL + ((angle - Math.PI / 2) / (MAX_BEHIND - Math.PI / 2)) * (RING - BALL)
  // Straight behind has no direction on screen; show it at the top of the ring.
  const [dx, dy] = flat < 1e-6 ? [0, 1] : [l.x / flat, l.y / flat]
  return { x: dx * r, y: dy * r, behind: true }
}

/** Lambert-shades the ball for light direction l (camera space), plus a weak fill. */
function drawShading(ctx: CanvasRenderingContext2D, pixels: number, dpr: number, l: THREE.Vector3) {
  const image = ctx.createImageData(pixels, pixels)
  const radius = BALL * dpr
  const center = pixels / 2
  for (let py = 0; py < pixels; py++) {
    for (let px = 0; px < pixels; px++) {
      const x = (px + 0.5 - center) / radius
      const y = (center - py - 0.5) / radius
      const rr = x * x + y * y
      if (rr > 1) continue
      const z = Math.sqrt(1 - rr)
      const key = Math.max(0, x * l.x + y * l.y + z * l.z)
      const fill = 0.08 * (0.5 + 0.5 * y)
      const value = Math.min(1, 0.04 + fill + 0.85 * key)
      const grey = Math.round(255 * Math.pow(value, 1 / 2.2))
      const i = (py * pixels + px) * 4
      image.data[i] = image.data[i + 1] = image.data[i + 2] = grey
      // Soften the silhouette over the last pixel.
      image.data[i + 3] = Math.round(255 * Math.min(1, (1 - Math.sqrt(rr)) * radius))
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.putImageData(image, 0, 0)
}
