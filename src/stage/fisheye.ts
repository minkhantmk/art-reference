import type * as THREE from 'three'

/**
 * Fisheye: the same focal length through fisheye glass. It uses the common
 * real-lens mapping (equisolid, r = 2f·sin(θ/2)) instead of the camera's
 * rectilinear one (r = f·tanθ), so the middle of the picture stays the same
 * size and the edges show more of the scene, with straight lines bowed.
 *
 * A fisheye sees wider than one rectilinear render can hold, so the scene is
 * rendered wider than the lens (up to MAX_RENDER_HALF_ANGLE from the centre)
 * and bent from that. Whatever lies beyond shows the background: at short
 * focal lengths that gives the round picture of a circular fisheye.
 */
const MAX_RENDER_HALF_ANGLE = (80 * Math.PI) / 180

/** Whether the fisheye sees beyond what's rendered, so its picture ends inside the frame. */
export function fisheyeIsCapped(tanCorner: number) {
  return 2 * Math.asin(Math.min(1, tanCorner / 2)) > MAX_RENDER_HALF_ANGLE
}

/** tan of half the frame's diagonal field of view, as the camera's lens sets it. */
export function tanHalfDiagonal(camera: THREE.PerspectiveCamera) {
  return Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(camera.aspect, 1)
}

/**
 * How wide to render for the fisheye: tan of the half-diagonal angle. That's
 * the angle the fisheye sees at the frame's corner, capped.
 */
export function renderTanHalfDiagonal(tanCorner: number) {
  const cornerAngle = 2 * Math.asin(Math.min(1, tanCorner / 2))
  return Math.tan(Math.min(cornerAngle, MAX_RENDER_HALF_ANGLE))
}

/**
 * Maps a point on the fisheye picture to where it is in the camera's normal
 * (rectilinear) view, both in normalised device coordinates. The result can
 * fall outside -1..1 (beyond the normal frame); null if the point is outside
 * what the fisheye shows. Used for clicks, so they hit what you see.
 */
export function fisheyeToCamera(point: THREE.Vector2, aspect: number, tanCorner: number) {
  const diagonal = Math.hypot(aspect, 1)
  const qx = (point.x * aspect) / diagonal
  const qy = point.y / diagonal
  const r = Math.hypot(qx, qy)
  if (r < 1e-6) return point
  const s = (r * tanCorner) / 2
  if (s >= 1) return null
  const theta = 2 * Math.asin(s)
  if (Math.tan(theta) > renderTanHalfDiagonal(tanCorner) + 1e-6) return null
  const scale = Math.tan(theta) / tanCorner / r
  return point.set((qx * scale * diagonal) / aspect, qy * scale * diagonal)
}

export const fisheyeShader = {
  name: 'FisheyeShader',
  uniforms: {
    tDiffuse: { value: null },
    aspect: { value: 1 },
    /** tan of the lens's half-diagonal angle. */
    tanCorner: { value: 1 },
    /** tan of the half-diagonal angle the scene was rendered at. */
    tanRender: { value: 1 },
    /** 1 when the render was capped, so the picture ends inside the frame. */
    fadeEdge: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float aspect;
    uniform float tanCorner;
    uniform float tanRender;
    uniform float fadeEdge;
    varying vec2 vUv;

    void main() {
      float diagonal = length(vec2(aspect, 1.0));
      vec2 q = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0) / diagonal;
      float r = length(q);
      float s = r * tanCorner / 2.0;
      // Outside what the fisheye shows: empty, so the background shows.
      if (s >= 1.0) { gl_FragColor = vec4(0.0); return; }
      float t = tan(2.0 * asin(s));
      if (t > tanRender * 1.0001) { gl_FragColor = vec4(0.0); return; }
      vec2 source = r > 1e-6 ? q * (t / tanRender / r) : vec2(0.0);
      vec4 colour = texture2D(tDiffuse, source * diagonal / vec2(aspect, 1.0) * 0.5 + 0.5);
      // Where the picture ends inside the frame (a round fisheye), fade the
      // last sliver: there a few render pixels stretch across many screen
      // pixels and streak.
      float fromCentre = 2.0 * asin(s) / atan(tanRender);
      gl_FragColor = colour * (1.0 - fadeEdge * smoothstep(0.97, 1.0, fromCentre));
    }
  `,
}
