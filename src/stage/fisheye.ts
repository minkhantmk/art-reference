import * as THREE from 'three'

/**
 * Fisheye: the same focal length through fisheye glass. It uses the common
 * real-lens mapping (equisolid, r = 2f·sin(θ/2)) instead of the camera's
 * rectilinear one (r = f·tanθ), so the middle of the picture stays the same
 * size and the edges show more of the scene, with straight lines bowed.
 *
 * The fisheye sees up to MAX_ANGLE from the centre; whatever lies beyond shows
 * the background: at short focal lengths that gives the round picture of a
 * circular fisheye.
 *
 * One rectilinear render can't hold that much without starving the middle of
 * pixels (at 12 mm the middle got a third of the screen's), so the scene is
 * rendered as up to five views around the camera, like a cubemap without its
 * back face: a front view, plus four side views when the fisheye sees wide.
 * Each view gets as many pixels as the fisheye picture needs from it.
 */
const MAX_ANGLE = (80 * Math.PI) / 180

/** All the views together stay within this many pixels (each costs 40 bytes with 4× multisampling). */
const PIXEL_BUDGET = 8_000_000

/** tan of half the frame's diagonal field of view, as the camera's lens sets it. */
export function tanHalfDiagonal(camera: THREE.PerspectiveCamera) {
  return Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(camera.aspect, 1)
}

/** The angle from the centre the fisheye shows at the frame's corner. */
function cornerAngle(tanCorner: number) {
  return 2 * Math.asin(Math.min(1, tanCorner / 2))
}

/** The widest angle from the centre the fisheye picture shows. */
function maxAngle(tanCorner: number) {
  return Math.min(cornerAngle(tanCorner), MAX_ANGLE)
}

/** Whether the fisheye sees less than the frame's corner, so its picture ends inside the frame. */
export function fisheyeIsCapped(tanCorner: number) {
  return cornerAngle(tanCorner) > MAX_ANGLE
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
  if (theta > maxAngle(tanCorner) + 1e-6) return null
  const scale = Math.tan(theta) / tanCorner / r
  return point.set((qx * scale * diagonal) / aspect, qy * scale * diagonal)
}

/** One view's size in pixels. */
type ViewSize = { width: number; height: number }

/**
 * Which views to render and how big. In camera space (x right, y up, looking
 * down -z): the front view covers |x/-z| ≤ frontTan.x and |y/-z| ≤ frontTan.y.
 * Each side view looks out along ±x or ±y with the camera's forward as its up:
 * across it runs u in -1..1, up it runs v (forward over outward) in
 * sideV.min..sideV.max, meeting the front view at v = 1.
 */
export type FisheyeLayout = {
  maxAngle: number
  frontTan: { x: number; y: number }
  front: ViewSize
  /** null when the front view holds the whole picture. */
  side: (ViewSize & { vMin: number; vMax: number }) | null
}

/**
 * Lays out the views for a frame of the given size in device pixels. Each
 * view's size follows the most pixels the fisheye picture spreads one unit of
 * it over (sampled across the view), so the picture never magnifies it.
 */
export function fisheyeLayout(aspect: number, tanCorner: number, pixelWidth: number, pixelHeight: number, maxSize: number): FisheyeLayout {
  const diagonal = Math.hypot(aspect, 1)
  const angle = maxAngle(tanCorner)
  // How far out the picture reaches (1 = the frame's corner).
  const rMax = Math.min(1, (2 * Math.sin(angle / 2)) / tanCorner)

  // Where a direction lands on screen, in device pixels from the centre;
  // null if the fisheye doesn't show it.
  const toScreen = (x: number, y: number, z: number): [number, number] | null => {
    const length = Math.hypot(x, y, z)
    const theta = Math.acos(-z / length)
    if (theta > angle + 1e-4) return null
    const sideways = Math.hypot(x, y)
    const r = (2 * Math.sin(theta / 2)) / tanCorner
    const px = sideways < 1e-9 ? 0 : (((x / sideways) * r * diagonal) / aspect)
    const py = sideways < 1e-9 ? 0 : (y / sideways) * r * diagonal
    if (Math.abs(px) > 1.0001 || Math.abs(py) > 1.0001) return null
    return [(px * pixelWidth) / 2, (py * pixelHeight) / 2]
  }

  // The size a view needs: its extent along each axis times the most screen
  // pixels one unit of it covers anywhere the picture shows it.
  const N = 25
  const viewSize = (dir: (a: number, b: number) => [number, number, number], a0: number, a1: number, b0: number, b1: number) => {
    let perA = 0
    let perB = 0
    const h = 1e-4
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const a = a0 + ((a1 - a0) * i) / (N - 1)
        const b = b0 + ((b1 - b0) * j) / (N - 1)
        const p = toScreen(...dir(a, b))
        if (!p) continue
        const pa = toScreen(...dir(a + h, b)) ?? toScreen(...dir(a - h, b))
        const pb = toScreen(...dir(a, b + h)) ?? toScreen(...dir(a, b - h))
        if (pa) perA = Math.max(perA, Math.hypot(pa[0] - p[0], pa[1] - p[1]) / h)
        if (pb) perB = Math.max(perB, Math.hypot(pb[0] - p[0], pb[1] - p[1]) / h)
      }
    }
    return { width: Math.max(1, (a1 - a0) * perA), height: Math.max(1, (b1 - b0) * perB) }
  }

  // Front view alone: as wide as the picture reaches along x and along y.
  // Along an edge the reach grows with the distance from the centre, so it's
  // widest where the edge meets the picture's end.
  const tanAt = (r: number) => Math.tan(2 * Math.asin((r * tanCorner) / 2))
  const alone = {
    x: (tanAt(rMax) * Math.min(rMax, aspect / diagonal)) / rMax,
    y: (tanAt(rMax) * Math.min(rMax, 1 / diagonal)) / rMax,
  }
  const frontAlone = viewSize((a, b) => [a, b, -1], -alone.x, alone.x, -alone.y, alone.y)

  // Front view plus four sides: the front out to 45°, the sides beyond.
  const vMin = 1 / Math.tan(angle)
  const frontBox = viewSize((a, b) => [a, b, -1], -1, 1, -1, 1)
  const sideX = viewSize((u, v) => [1, u, -v], -1, 1, vMin, 1)
  const sideY = viewSize((u, v) => [-u, 1, -v], -1, 1, vMin, 1)
  const side = { width: Math.max(sideX.width, sideY.width), height: Math.max(sideX.height, sideY.height) }

  const pixels = (v: ViewSize) => v.width * v.height
  const box = vMin < 1 && pixels(frontBox) + 4 * pixels(side) < pixels(frontAlone)
  const front = box ? frontBox : frontAlone
  const total = pixels(front) + (box ? 4 * pixels(side) : 0)
  let scale = Math.min(1, Math.sqrt(PIXEL_BUDGET / total))
  for (const v of box ? [front, side] : [front]) scale = Math.min(scale, maxSize / v.width, maxSize / v.height)
  const fit = (v: ViewSize) => ({ width: Math.max(1, Math.ceil(v.width * scale)), height: Math.max(1, Math.ceil(v.height * scale)) })

  return {
    maxAngle: angle,
    frontTan: box ? { x: 1, y: 1 } : alone,
    front: fit(front),
    side: box ? { ...fit(side), vMin, vMax: 1 } : null,
  }
}

/** Side views in shader order: looking along +x, -x, +y, -y. Columns: right, up, back. */
const SIDE_BASES: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
  [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)],
  [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0)],
  [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0)],
  [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)],
]

/**
 * The fisheye's views of the scene: renders them for the camera each frame
 * and hands their textures to the fisheye shader.
 */
export function createFisheyeViews() {
  const targets = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }))
  const cameras = Array.from({ length: 5 }, () => new THREE.PerspectiveCamera())
  const turns = SIDE_BASES.map(([right, up, back]) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back)))
  const position = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const clearColour = new THREE.Color()

  // Reallocate only when a view needs more pixels or wastes a lot, so
  // dragging the lens slider doesn't reallocate every frame.
  const fit = (target: THREE.WebGLRenderTarget, width: number, height: number) => {
    const roomy = (have: number, want: number) => have >= want && have <= want * 1.4 + 64
    if (roomy(target.width, width) && roomy(target.height, height)) return
    target.setSize(Math.ceil((width * 1.15) / 32) * 32, Math.ceil((height * 1.15) / 32) * 32)
  }

  const project = (camera: THREE.PerspectiveCamera, from: THREE.PerspectiveCamera, left: number, right: number, top: number, bottom: number) => {
    const n = from.near
    camera.near = from.near
    camera.far = from.far
    camera.layers.mask = from.layers.mask
    camera.projectionMatrix.makePerspective(left * n, right * n, top * n, bottom * n, n, from.far)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }

  return {
    /** Renders the views; the shader's uniforms follow. */
    render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, layout: FisheyeLayout, uniforms: Record<string, THREE.IUniform>) {
      fit(targets[0], layout.front.width, layout.front.height)
      const side = layout.side
      for (const target of targets.slice(1)) {
        if (side) fit(target, side.width, side.height)
        else if (target.width > 1) target.setSize(1, 1) // free the memory
      }

      camera.updateMatrixWorld()
      camera.matrixWorld.decompose(position, rotation, scale)
      const { x, y } = layout.frontTan
      project(cameras[0], camera, -x, x, y, -y)
      cameras[0].position.copy(position)
      cameras[0].quaternion.copy(rotation)
      if (side) {
        for (let i = 0; i < 4; i++) {
          const view = cameras[i + 1]
          project(view, camera, -1, 1, side.vMax, side.vMin)
          view.position.copy(position)
          view.quaternion.copy(rotation).multiply(turns[i])
        }
      }

      const previousTarget = gl.getRenderTarget()
      const previousAlpha = gl.getClearAlpha()
      gl.getClearColor(clearColour)
      const autoClear = gl.autoClear
      gl.autoClear = false
      // Cleared to transparent, so the filters can tell the model from empty space.
      gl.setClearColor(0x000000, 0)
      for (let i = 0; i < (side ? 5 : 1); i++) {
        gl.setRenderTarget(targets[i])
        gl.clear()
        gl.render(scene, cameras[i])
      }
      gl.setRenderTarget(previousTarget)
      gl.setClearColor(clearColour, previousAlpha)
      gl.autoClear = autoClear

      uniforms.tFront.value = targets[0].texture
      uniforms.tRight.value = targets[1].texture
      uniforms.tLeft.value = targets[2].texture
      uniforms.tUp.value = targets[3].texture
      uniforms.tDown.value = targets[4].texture
      uniforms.frontTan.value.set(x, y)
      uniforms.useSides.value = side ? 1 : 0
      uniforms.sideV.value.set(side?.vMin ?? 0, side?.vMax ?? 1)
      uniforms.maxAngle.value = layout.maxAngle
    },
    dispose() {
      for (const target of targets) target.dispose()
    },
  }
}

export const fisheyeShader = {
  name: 'FisheyeShader',
  uniforms: {
    tFront: { value: null },
    tRight: { value: null },
    tLeft: { value: null },
    tUp: { value: null },
    tDown: { value: null },
    aspect: { value: 1 },
    /** tan of the lens's half-diagonal angle. */
    tanCorner: { value: 1 },
    /** The widest angle from the centre the picture shows. */
    maxAngle: { value: 1 },
    /** Half the front view's width and height, as tan of the angle. */
    frontTan: { value: new THREE.Vector2(1, 1) },
    /** 1 when the side views are rendered. */
    useSides: { value: 0 },
    /** The side views' range up from their outer edge to where they meet the front. */
    sideV: { value: new THREE.Vector2(0, 1) },
    /** 1 when the picture ends inside the frame (a round fisheye). */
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
    uniform sampler2D tFront;
    uniform sampler2D tRight;
    uniform sampler2D tLeft;
    uniform sampler2D tUp;
    uniform sampler2D tDown;
    uniform float aspect;
    uniform float tanCorner;
    uniform float maxAngle;
    uniform vec2 frontTan;
    uniform float useSides;
    uniform vec2 sideV;
    uniform float fadeEdge;
    varying vec2 vUv;

    void main() {
      float diagonal = length(vec2(aspect, 1.0));
      vec2 q = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0) / diagonal;
      float r = length(q);
      float s = r * tanCorner / 2.0;
      // Outside what the fisheye shows: empty, so the background shows.
      if (s >= 1.0) { gl_FragColor = vec4(0.0); return; }
      float theta = 2.0 * asin(s);
      if (theta > maxAngle * 1.0001) { gl_FragColor = vec4(0.0); return; }

      // The direction this pixel looks in: sideways part, and forward part.
      vec2 across = r > 1e-6 ? q / r * sin(theta) : vec2(0.0);
      float forward = cos(theta);
      vec2 onFront = across / forward / frontTan;
      vec4 colour;
      if (useSides < 0.5 || max(abs(onFront.x), abs(onFront.y)) <= 1.0) {
        colour = texture2D(tFront, onFront * 0.5 + 0.5);
      } else if (abs(across.x) >= abs(across.y)) {
        float out_ = abs(across.x);
        vec2 uv = vec2(across.y * sign(across.x) / out_ * 0.5 + 0.5, (forward / out_ - sideV.x) / (sideV.y - sideV.x));
        colour = across.x > 0.0 ? texture2D(tRight, uv) : texture2D(tLeft, uv);
      } else {
        float out_ = abs(across.y);
        vec2 uv = vec2(-across.x * sign(across.y) / out_ * 0.5 + 0.5, (forward / out_ - sideV.x) / (sideV.y - sideV.x));
        colour = across.y > 0.0 ? texture2D(tUp, uv) : texture2D(tDown, uv);
      }
      // Where the picture ends inside the frame (a round fisheye), fade the
      // last sliver, so its edge isn't a hard aliased circle.
      gl_FragColor = colour * (1.0 - fadeEdge * smoothstep(0.97, 1.0, theta / maxAngle));
    }
  `,
}
