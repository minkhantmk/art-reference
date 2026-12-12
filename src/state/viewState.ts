import { BACKGROUND_DEFAULT, parseBackground } from '../stage/background'
import { FOCAL_LENGTH } from '../stage/focalLength'
import { KEY_LIGHT_DEFAULT, SHADOW_SOFTNESS, type KeyLightDirection } from '../stage/keyLight'
import { NOTAN_THRESHOLD_DEFAULT, VALUE_MODES, type ValueMode } from '../stage/valueMode'
import { BODY_SLIDERS, DEFAULT_BODY, type BodyShape } from '../models/figure'
import { decodePose, encodePose, REST_POSE, type Pose } from '../models/figurePose'
import { decodeModelRef, encodeModelRef, type ModelRef } from '../models/modelRef'

type Vec3 = [number, number, number]

/**
 * Everything about the current view that survives a reload: the model, the
 * camera, light, lens and study modes. It lives in the URL (`#/?…`), so a
 * setup can be bookmarked, and a copy in localStorage, so opening the bare
 * address picks up where you left off. A URL with state wins over the copy.
 */
export type ViewState = {
  model: ModelRef | null
  camera: { position: Vec3; target: Vec3 } | null
  focalLength: number
  clay: boolean
  keyLight: KeyLightDirection
  shadowSoftness: number
  valueMode: ValueMode
  notanThreshold: number
  squint: boolean
  mirrored: boolean
  /** Bend the picture like a fisheye lens; strength follows the focal length. */
  fisheye: boolean
  /** The flat background colour, `#rrggbb`. */
  background: string
  /** The figure's body sliders; kept across models, so the figure comes back as you left it. */
  body: BodyShape
  /** The figure's pose; kept across models like the body. */
  pose: Pose
  /** Joint limits on, or off for any angle ("Any angle"). */
  limits: boolean
  /** The pose: a clip of the model's own animations, by name, and a time in seconds. */
  animation: { clip: string; time: number } | null
}

export const DEFAULT_VIEW: ViewState = {
  model: { kind: 'shape', shape: 'sphere' },
  camera: null,
  focalLength: FOCAL_LENGTH.initial,
  clay: false,
  keyLight: KEY_LIGHT_DEFAULT,
  shadowSoftness: SHADOW_SOFTNESS.initial,
  valueMode: 'off',
  notanThreshold: NOTAN_THRESHOLD_DEFAULT,
  squint: false,
  mirrored: false,
  fisheye: false,
  background: BACKGROUND_DEFAULT,
  body: DEFAULT_BODY,
  pose: REST_POSE,
  limits: true,
  animation: null,
}

const STORAGE_KEY = 'art-reference:view'
const round = (n: number, places = 3) => Number(n.toFixed(places))

/** The query part of the URL, without defaults, so a plain view keeps a short URL. */
export function toQuery(view: ViewState): string {
  const q = new URLSearchParams()
  if (view.model) {
    q.set('m', encodeModelRef(view.model))
    if (view.model.kind === 'poly-haven') q.set('name', view.model.name)
  }
  if (view.camera) q.set('cam', [...view.camera.position, ...view.camera.target].map((n) => round(n)).join(','))
  if (view.focalLength !== DEFAULT_VIEW.focalLength) q.set('lens', String(view.focalLength))
  if (view.clay) q.set('clay', '1')
  if (view.keyLight.around !== KEY_LIGHT_DEFAULT.around || view.keyLight.height !== KEY_LIGHT_DEFAULT.height) {
    q.set('light', `${round(view.keyLight.around, 1)},${round(view.keyLight.height, 1)}`)
  }
  if (view.shadowSoftness !== DEFAULT_VIEW.shadowSoftness) q.set('soft', String(view.shadowSoftness))
  if (view.valueMode !== 'off') q.set('values', String(view.valueMode))
  if (view.notanThreshold !== NOTAN_THRESHOLD_DEFAULT) q.set('split', String(view.notanThreshold))
  if (view.squint) q.set('squint', '1')
  if (view.mirrored) q.set('mirror', '1')
  if (view.fisheye) q.set('fish', '1')
  if (view.background !== BACKGROUND_DEFAULT) q.set('bg', view.background.slice(1))
  if (BODY_SLIDERS.some((key) => view.body[key] !== DEFAULT_BODY[key])) {
    q.set('body', BODY_SLIDERS.map((key) => Math.round(view.body[key] * 100)).join(','))
  }
  if (Object.keys(view.pose).length > 0) q.set('pose', encodePose(view.pose))
  if (!view.limits) q.set('limits', 'off')
  if (view.animation) {
    q.set('clip', view.animation.clip)
    q.set('at', String(round(view.animation.time, 2)))
  }
  return q.toString()
}

/** Reads a query back. Anything missing or malformed falls back to the default. */
export function fromQuery(query: string): ViewState {
  const q = new URLSearchParams(query)
  const numbers = (key: string, count: number) => {
    const parts = (q.get(key) ?? '').split(',').map(Number)
    return parts.length === count && parts.every(Number.isFinite) ? parts : null
  }
  const number = (key: string, min: number, max: number, fallback: number) => {
    const n = Number(q.get(key))
    return q.has(key) && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
  }

  const m = q.get('m')
  const cam = numbers('cam', 6)
  const light = numbers('light', 2)
  const body = numbers('body', 3)?.map((n) => Math.min(1, Math.max(0, n / 100)))
  const values = VALUE_MODES.find((mode) => String(mode) === q.get('values'))
  const clip = q.get('clip')
  return {
    model: m ? decodeModelRef(m, q.get('name')) : DEFAULT_VIEW.model,
    camera: cam ? { position: [cam[0], cam[1], cam[2]], target: [cam[3], cam[4], cam[5]] } : null,
    focalLength: Math.round(number('lens', FOCAL_LENGTH.min, FOCAL_LENGTH.max, FOCAL_LENGTH.initial)),
    clay: q.get('clay') === '1',
    keyLight: light ? { around: ((light[0] % 360) + 360) % 360, height: Math.min(90, Math.max(-90, light[1])) } : KEY_LIGHT_DEFAULT,
    shadowSoftness: Math.round(number('soft', SHADOW_SOFTNESS.min, SHADOW_SOFTNESS.max, SHADOW_SOFTNESS.initial)),
    valueMode: values ?? 'off',
    notanThreshold: Math.round(number('split', 0, 100, NOTAN_THRESHOLD_DEFAULT)),
    squint: q.get('squint') === '1',
    mirrored: q.get('mirror') === '1',
    fisheye: q.get('fish') === '1',
    background: parseBackground(q.get('bg') ?? '') ?? BACKGROUND_DEFAULT,
    body: body ? { sex: body[0], muscle: body[1], weight: body[2] } : DEFAULT_BODY,
    pose: decodePose(q.get('pose') ?? ''),
    limits: q.get('limits') !== 'off',
    animation: clip ? { clip, time: number('at', 0, Infinity, 0) } : null,
  }
}

/** The query in the URL's hash (`#/?…`), or null if there isn't one. */
function queryFromHash(): string | null {
  const match = /^#\/?\?(.+)$/.exec(window.location.hash)
  return match ? match[1] : null
}

/** The view to start with: the URL's, else the last one in this browser, else the default. */
export function readStartingView(): ViewState {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(STORAGE_KEY)
  } catch {
    // Storage blocked (e.g. some private modes): start fresh.
  }
  const query = queryFromHash() ?? saved
  return query ? fromQuery(query) : DEFAULT_VIEW
}

/** Puts the view in the URL (without a history entry) and in this browser's storage. */
export function writeView(view: ViewState) {
  const query = toQuery(view)
  const url = `${window.location.pathname}${window.location.search}#/?${query}`
  if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    history.replaceState(history.state, '', url)
  }
  try {
    localStorage.setItem(STORAGE_KEY, query)
  } catch {
    // Storage full or blocked: the URL still has it.
  }
}
